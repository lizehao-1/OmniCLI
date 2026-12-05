import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

import { sessionsDb } from '@/modules/database/index.js';
import {
  createCompleteMessage, createNormalizedMessage, readJsonRecord,
  readObjectRecord, readOptionalString, resolveAgyExecutable,
} from '@/shared/index.js';
import type { AnyRecord, IProviderRuntime, ProviderRuntimeContext, ProviderRuntimeWriter } from '@/shared/index.js';

const launch = (args: string[], cwd: string) => spawn(resolveAgyExecutable(), args, {
  cwd, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
});

type AgyProcess = Pick<ReturnType<typeof launch>, 'stdout' | 'stderr' | 'kill' | 'exitCode' | 'signalCode'> & {
  once(event: 'close', listener: (code: number | null) => void): unknown;
  once(event: 'error', listener: (error: Error) => void): unknown;
};
type Turn = { child?: AgyProcess; aborted: boolean; nativeId?: string };

function buildArgs(prompt: string, resume: string | null, model: string | undefined, options: AnyRecord) {
  const args = ['--output-format', 'stream-json'];
  if (resume) args.push('--resume', resume);
  if (model && model !== 'auto') args.push('--model', model);
  const effort = readOptionalString(options.effort);
  if (effort && effort !== 'default') args.push('--effort', effort);
  if (options.toolsSettings?.skipPermissions === true || options.permissionMode === 'bypassPermissions') {
    args.push('--dangerously-skip-permissions');
  } else {
    const mode = options.permissionMode;
    args.push('--mode', mode === 'plan' ? 'plan' : mode === 'acceptEdits' ? 'accept-edits' : 'auto');
  }
  // --print owns its argument, including leading dashes and shell metacharacters.
  return prompt.startsWith('-') ? [...args, `--print=${prompt}`] : [...args, '--print', prompt];
}

function tokenBudget(raw: unknown) {
  const usage = readObjectRecord(raw);
  if (!usage) return null;
  const count = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : 0;
  const inputTokens = count(usage.input_tokens);
  const outputTokens = count(usage.output_tokens);
  return {
    used: count(usage.total_tokens) || inputTokens + outputTokens,
    inputTokens, outputTokens, cacheReadTokens: count(usage.cache_read_tokens),
    thinkingTokens: count(usage.thinking_tokens),
  };
}

/** AGY's provider owns one instance; tests inject a subprocess and a session store. */
export class AgyRuntime implements IProviderRuntime {
  private readonly turns = new Map<string, Turn>();

  constructor(
    private readonly spawnTurn: (args: string[], cwd: string) => AgyProcess = launch,
    private readonly saveSession = (id: string, cwd: string) => {
      // AGY owns its transcript directory. UI deletes must never unlink those files.
      sessionsDb.createSession(id, 'agy', cwd, undefined, undefined, undefined, null);
    },
  ) {}

  getActiveSessions() { return [...this.turns.keys()]; }

  private findTurn(id: string) {
    return this.turns.get(id) ?? [...this.turns.values()].find((turn) => turn.nativeId === id);
  }

  isSessionActive(id: string) { return Boolean(this.findTurn(id)); }

  abort(id: string) {
    const turn = this.findTurn(id);
    if (!turn || turn.aborted) return false;
    if (turn.child && !turn.child.kill('SIGKILL')) return false;
    turn.aborted = true;
    // A queued send may start as soon as chat.abort acknowledges the stop.
    for (const [key, value] of this.turns) if (value === turn) this.turns.delete(key);
    return true;
  }

  async run(command: string, options: AnyRecord, writer: ProviderRuntimeWriter, context: ProviderRuntimeContext) {
    const appId = readOptionalString(options.sessionId);
    const cwd = readOptionalString(options.cwd) ?? readOptionalString(options.projectPath) ?? process.cwd();
    const turn: Turn = { aborted: false };
    if (appId) {
      if (this.turns.has(appId)) throw new Error('An AGY turn is already running for this session.');
      this.turns.set(appId, turn);
    }
    const envelope = () => ({ provider: 'agy' as const, sessionId: turn.nativeId ?? appId });
    let exitCode = 1;
    try {
      const resume = context.resolveProviderSessionId(appId);
      const model = await context.resolveResumeModel(appId, options.model);
      if (turn.aborted) return;
      const child = this.spawnTurn(buildArgs(command, resume, model, options), cwd);
      turn.child = child;
      const closed = new Promise<number | null>((resolve, reject) => {
        child.once('close', resolve);
        child.once('error', reject);
      });
      let stderr = '';
      child.stderr.setEncoding('utf8').on('data', (text: string) => { stderr = (stderr + text).slice(-2048); });
      const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
      let streamed = false;
      let budget: ReturnType<typeof tokenBudget> = null;
      let response: string | undefined;
      const read = async () => {
        for await (const line of lines) {
          if (turn.aborted || !line.trim()) continue;
          const frame = readJsonRecord(line);
          if (!frame) throw new Error('AGY produced invalid stream-json output.');
          const payload = readObjectRecord(frame[frame.event]);
          const nativeId = readOptionalString(frame.conversation_id) ?? readOptionalString(payload?.conversation_id);
          if (!turn.nativeId && nativeId) {
            turn.nativeId = nativeId;
            if (!appId) this.turns.set(nativeId, turn);
            // The chat writer binds the app row before the native-id upsert.
            writer.setSessionId?.(nativeId);
            if (!resume) writer.send(createNormalizedMessage({ ...envelope(), kind: 'session_created', newSessionId: nativeId }));
            this.saveSession(nativeId, cwd);
          }
          if (frame.event === 'error' || (frame.event === 'result' && payload?.status && payload.status !== 'SUCCESS')) {
            const reason = payload?.message ?? payload?.error?.message ?? payload?.error ?? frame.message ?? frame.error;
            throw new Error(readOptionalString(reason) ?? `AGY reported ${payload?.status ?? 'an error'}.`);
          }
          if (frame.event === 'step_update') {
            for (const message of context.normalizeMessage(frame, envelope().sessionId ?? null)) {
              writer.send(message);
              if (message.kind === 'stream_delta') streamed = true;
            }
            budget = tokenBudget(payload?.usage) ?? budget;
          } else if (frame.event === 'result') {
            response = typeof payload?.response === 'string' ? payload.response : undefined;
            budget = tokenBudget(payload?.usage) ?? budget;
          }
        }
      };
      let code: number | null;
      try {
        [code] = await Promise.all([closed, read()]);
      } catch (error) {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
        await closed.catch(() => undefined);
        throw error;
      } finally {
        lines.close();
      }
      if (turn.aborted) return; // chat.abort emits its own terminal event.
      if (code !== 0) {
        exitCode = code ?? 1;
        throw new Error(`AGY ${code === null ? 'was terminated' : `exited with code ${code}`}${stderr.trim() ? `: ${stderr.trim()}` : '.'}`);
      }
      if (streamed) writer.send(createNormalizedMessage({ ...envelope(), kind: 'stream_end' }));
      else if (response) writer.send(createNormalizedMessage({ ...envelope(), kind: 'text', role: 'assistant', content: response }));
      if (budget) writer.send(createNormalizedMessage({ ...envelope(), kind: 'status', text: 'token_budget', tokenBudget: budget }));
      writer.send(createCompleteMessage({ ...envelope(), exitCode: 0 }));
    } catch (error) {
      if (turn.aborted) return;
      const content = error instanceof Error ? error.message : String(error);
      writer.send(createNormalizedMessage({ ...envelope(), kind: 'error', content }));
      writer.send(createCompleteMessage({ ...envelope(), exitCode }));
      throw error;
    } finally {
      const key = appId ?? turn.nativeId;
      if (key && this.turns.get(key) === turn) this.turns.delete(key);
    }
  }
}

/** Runtime registered by AgyProvider for chat dispatch and abort. */
export const agyRuntime = new AgyRuntime();
