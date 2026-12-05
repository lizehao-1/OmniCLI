import { open } from 'node:fs/promises';

import type { FetchHistoryOptions, FetchHistoryResult, IProviderSessions, NormalizedMessage } from '@/shared/index.js';
import {
  createNormalizedMessage,
  normalizeProviderTimestamp,
  readJsonRecord,
  readObjectRecord,
  readOptionalString,
  resolveAgyTranscriptPath,
  sliceTailPage,
} from '@/shared/index.js';

function userRequest(content: string): string {
  const request = /<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/.exec(content);
  return (request ? request[1] : content.replace(/<(ADDITIONAL_METADATA|SYSTEM_MESSAGE)>[\s\S]*?<\/\1>/g, '')).trim();
}

// Lifecycle, result summaries and usage belong to the runtime. Only step updates
// produce incremental transcript rows; the CLI also echoes the user's prompt.
function normalizeLiveStep(raw: unknown, sessionId: string | null): NormalizedMessage[] {
  const step = readObjectRecord(raw);
  if (!step || step.step_type === 'user_input') return [];
  const base = { sessionId, provider: 'agy' as const };
  const messages: NormalizedMessage[] = [];
  if (typeof step.thinking_delta === 'string' && step.thinking_delta) {
    messages.push(createNormalizedMessage({ ...base, kind: 'thinking', content: step.thinking_delta }));
  }
  if (typeof step.text_delta === 'string' && step.text_delta) {
    messages.push(createNormalizedMessage({ ...base, kind: 'stream_delta', content: step.text_delta }));
  }

  const call = readObjectRecord(step.tool_use) ?? readObjectRecord(step.tool_call);
  const fallbackId = Number.isSafeInteger(step.step_index) ? `${sessionId}_tc_${step.step_index}_0` : undefined;
  if (call) {
    messages.push(createNormalizedMessage({ ...base, kind: 'tool_use',
      toolName: readOptionalString(call.name) ?? readOptionalString(call.tool_name) ?? 'Tool',
      toolId: readOptionalString(call.id) ?? readOptionalString(call.tool_call_id) ?? fallbackId,
      toolInput: call.input ?? call.arguments ?? call.args ?? {},
    }));
  }
  const result = readObjectRecord(step.tool_result);
  if (result || typeof step.tool_result === 'string') {
    const output = result ? result.content ?? result.output ?? result.result ?? '' : step.tool_result;
    messages.push(createNormalizedMessage({ ...base, kind: 'tool_result',
      toolId: readOptionalString(result?.tool_use_id) ?? readOptionalString(result?.tool_call_id)
        ?? readOptionalString(result?.id) ?? readOptionalString(call?.id) ?? fallbackId,
      content: typeof output === 'string' ? output : JSON.stringify(output),
      isError: result?.is_error === true,
    }));
  }
  return messages;
}

/** The AGY provider uses this facet for live steps and read-only CLI history. */
export class AgySessionsProvider implements IProviderSessions {
  constructor(private readonly brainDir?: string) {}

  normalizeMessage(raw: unknown, sessionId: string | null): NormalizedMessage[] {
    const step = readObjectRecord(raw);
    if (step?.event === 'step_update') return normalizeLiveStep(step.step_update, sessionId);
    if (!step || !Number.isSafeInteger(step.step_index)) return [];

    const index = step.step_index;
    let timestamp: string;
    try {
      timestamp = normalizeProviderTimestamp(step.created_at);
    } catch (error) {
      // An out-of-range numeric date in one step must not hide subsequent steps.
      if (error instanceof RangeError) return [];
      throw error;
    }
    const base = { sessionId, provider: 'agy' as const, timestamp };
    const prefix = `${sessionId}_step_${index}`;
    if (step.source === 'USER_EXPLICIT' && step.type === 'USER_INPUT' && typeof step.content === 'string') {
      const content = userRequest(step.content);
      return content ? [createNormalizedMessage({ ...base, id: `${prefix}_user`, kind: 'text', role: 'user', content })] : [];
    }

    if (step.source === 'SYSTEM' && step.type === 'ERROR_MESSAGE' && step.error) {
      const error = readOptionalString(step.error) ?? readOptionalString(readObjectRecord(step.error)?.message);
      const content = error?.split(/\r?\n/, 1)[0].slice(0, 500) || 'AGY reported an error.';
      return [createNormalizedMessage({ ...base, id: `${prefix}_error`, kind: 'text', role: 'assistant', content })];
    }

    if (step.source !== 'MODEL' || step.type !== 'PLANNER_RESPONSE') return [];

    const messages: NormalizedMessage[] = [];
    if (typeof step.thinking === 'string' && step.thinking.trim()) {
      messages.push(createNormalizedMessage({ ...base, id: `${prefix}_thinking`, kind: 'thinking', content: step.thinking }));
    }
    if (typeof step.content === 'string' && step.content.trim()) {
      messages.push(createNormalizedMessage({ ...base, id: `${prefix}_text`, kind: 'text', role: 'assistant', content: step.content }));
    }
    if (Array.isArray(step.tool_calls)) {
      for (const [i, rawCall] of step.tool_calls.entries()) {
        const call = readObjectRecord(rawCall);
        if (!call) continue;
        messages.push(createNormalizedMessage({
          ...base,
          id: `${prefix}_tool_${i}`,
          kind: 'tool_use',
          toolName: readOptionalString(call.name) ?? readOptionalString(call.tool_name) ?? 'Tool',
          toolId: readOptionalString(call.id) ?? `${sessionId}_tc_${index}_${i}`,
          toolInput: call.arguments || call.args || call.input || {},
        }));
      }
    }
    return messages;
  }

  async fetchHistory(sessionId: string, options: FetchHistoryOptions = {}): Promise<FetchHistoryResult> {
    const { limit = null, offset = 0, providerSessionId = sessionId } = options;
    const transcript = await resolveAgyTranscriptPath(providerSessionId, this.brainDir);
    const messages: NormalizedMessage[] = [];
    if (transcript) {
      const file = await open(transcript, 'r');
      try {
        for await (const line of file.readLines()) {
          const step = readJsonRecord(line);
          if (step) {
            for (const message of this.normalizeMessage(step, sessionId)) messages.push(message);
          }
        }
      } finally {
        await file.close();
      }
    }
    const { page, hasMore } = sliceTailPage(messages, limit, offset);
    return { messages: page, total: messages.length, hasMore, offset, limit };
  }
}
