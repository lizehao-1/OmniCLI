import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { setImmediate as tick } from 'node:timers/promises';
import test from 'node:test';

import type { AnyRecord, NormalizedMessage, ProviderRuntimeContext } from '@/shared/index.js';

import { AgyRuntime } from '../list/agy/agy-runtime.provider.js';
import { AgySessionsProvider } from '../list/agy/agy-sessions.provider.js';

class FakeChild extends EventEmitter {
  stdout = new PassThrough();
  stderr = new PassThrough();
  exitCode: number | null = null;
  signalCode: NodeJS.Signals | null = null;

  finish(code: number | null = 0) {
    this.exitCode = code;
    this.stdout.end();
    this.stderr.end();
    this.emit('close', code, this.signalCode);
  }

  kill(signal: NodeJS.Signals | number = 'SIGTERM') {
    assert.equal(signal, 'SIGKILL');
    this.signalCode = signal;
    this.finish(null);
    return true;
  }

  frame(data: unknown) { this.stdout.write(JSON.stringify(data) + '\r\n'); }
}

function harness(resume: string | null = null) {
  const child = new FakeChild();
  const calls: Array<{ args: string[]; cwd: string }> = [];
  const captured: string[] = [];
  const messages: NormalizedMessage[] = [];
  const runtime = new AgyRuntime((args, cwd) => { calls.push({ args, cwd }); return child; },
    (id, cwd) => { captured.push(`persist:${id}:${cwd}`); });
  const sessions = new AgySessionsProvider();
  const context: ProviderRuntimeContext = {
    resolveProviderSessionId: () => resume,
    resolveResumeModel: async (_id, model) => model ?? undefined,
    normalizeMessage: (raw, id) => sessions.normalizeMessage(raw, id),
    isProviderInstalled: async () => true,
    getProviderModels: async () => ({ OPTIONS: [], DEFAULT: 'auto' }),
  };
  const run = (options: AnyRecord = {}, prompt = 'hello') => runtime.run(prompt,
    { sessionId: 'app', cwd: '/work', ...options }, {
      send: (msg) => messages.push(msg as NormalizedMessage),
      setSessionId: (id) => captured.push(`bind:${id}`),
    }, context);
  return { child, runtime, calls, messages, captured, run };
}

test('agy passes a literal prompt after all flags and maps every permission mode', async () => {
  const prompt = 'hello "quoted"\n$(ignored) & | %HOME%';
  for (const [options, mode] of [
    [{}, ['--mode', 'auto']],
    [{ permissionMode: 'acceptEdits' }, ['--mode', 'accept-edits']],
    [{ permissionMode: 'plan' }, ['--mode', 'plan']],
    [{ permissionMode: 'bypassPermissions' }, ['--dangerously-skip-permissions']],
    [{ permissionMode: 'plan', toolsSettings: { skipPermissions: true } }, ['--dangerously-skip-permissions']],
  ] as const) {
    const h = harness('native');
    const running = h.run({ model: 'chosen', effort: 'high', ...options }, prompt);
    await tick();
    assert.deepEqual(h.calls, [{ cwd: '/work', args: ['--output-format', 'stream-json', '--resume', 'native',
      '--model', 'chosen', '--effort', 'high', ...mode, '--print', prompt] }]);
    h.child.finish();
    await running;
  }
  const h = harness();
  const running = h.run({ model: 'auto', effort: 'default' }, '--help');
  await tick();
  assert.deepEqual(h.calls[0].args, ['--output-format', 'stream-json', '--mode', 'auto', '--print=--help']);
  h.child.finish();
  await running;
});

test('init binds before indexing; split NDJSON streams immediately, then finishes once without repeating the reply', async () => {
  const h = harness();
  const running = h.run();
  await tick();
  h.child.stdout.write('{"event":"init","conversation_id":');
  h.child.stdout.write('"native"}\r\n');
  h.child.frame({ event: 'step_update', step_update: { conversation_id: 'native', step_type: 'user_input' } });
  h.child.frame({ event: 'step_update', step_update: { step_type: 'agent_response', state: 'ACTIVE', text_delta: 'OK' } });
  await tick();
  assert.deepEqual(h.captured, ['bind:native', 'persist:native:/work']);
  assert.deepEqual(h.runtime.getActiveSessions(), ['app']);
  assert.equal(h.runtime.isSessionActive('native'), true);
  assert.deepEqual(h.messages.map(m => [m.kind, m.content]), [['session_created', undefined], ['stream_delta', 'OK']]);
  h.child.frame({ event: 'step_update', step_update: { step_type: 'agent_response', state: 'DONE', text_delta: '\n' } });
  const usage = { input_tokens: 20, cache_read_tokens: 5, output_tokens: 3, thinking_tokens: 1, total_tokens: 23 };
  h.child.stdout.write(JSON.stringify({ event: 'result', result: { status: 'SUCCESS', conversation_id: 'native', response: 'OK\n', usage } }));
  h.child.finish();
  await running;
  assert.deepEqual(h.messages.map(m => m.kind), ['session_created', 'stream_delta', 'stream_delta', 'stream_end', 'status', 'complete']);
  assert.deepEqual(h.messages.at(-2)?.tokenBudget, { used: 23, inputTokens: 20, outputTokens: 3, thinkingTokens: 1, cacheReadTokens: 5 });
  assert.equal(h.messages.at(-1)?.success, true);
  assert.deepEqual(h.runtime.getActiveSessions(), []);
});

test('result-only and step-only IDs bind without init; resumed turn does not announce a new session', async () => {
  for (const idEvent of ['result', 'step_update']) {
    const h = harness('native');
    const running = h.run();
    await tick();
    if (idEvent === 'step_update') h.child.frame({ event: idEvent, step_update: { conversation_id: 'native', thinking_delta: 'thought' } });
    h.child.frame({ event: 'result', result: { conversation_id: idEvent === 'result' ? 'native' : undefined, status: 'SUCCESS', response: 'answer' } });
    h.child.finish();
    await running;
    assert.deepEqual(h.captured, ['bind:native', 'persist:native:/work']);
    assert.deepEqual(h.messages.map(m => m.kind), idEvent === 'result' ? ['text', 'complete'] : ['thinking', 'text', 'complete']);
    assert.equal(h.messages.at(-2)?.content, 'answer');
  }
});

test('abort reserves the app id before spawn and kills an active child without a second terminal event', async () => {
  for (const started of [false, true]) {
    const h = harness();
    const running = h.run();
    if (started) await tick();
    assert.equal(h.runtime.isSessionActive('app'), true);
    assert.equal(h.runtime.abort('app'), true);
    await running;
    assert.equal(h.child.signalCode, started ? 'SIGKILL' : null);
    assert.equal(h.calls.length, started ? 1 : 0);
    assert.deepEqual(h.messages, []);
    assert.deepEqual(h.runtime.getActiveSessions(), []);
    assert.equal(h.runtime.abort('app'), false);
  }
});

test('spawn, malformed output, provider errors, failed results and nonzero exits reject with one failed completion', async () => {
  for (const cause of ['spawn', 'frame', 'error', 'result', 'exit']) {
    const h = harness();
    const running = h.run();
    await tick();
    if (cause === 'spawn') { h.child.emit('error', new Error('ENOENT')); h.child.finish(-2); }
    if (cause === 'frame') h.child.stdout.write('{bad json}\n');
    if (cause === 'error') h.child.frame({ event: 'error', error: { message: 'provider failure' } });
    if (cause === 'result') h.child.frame({ event: 'result', result: { status: 'FAILURE', error: 'model unavailable' } });
    if (cause === 'exit') { h.child.stderr.write('CLI failure'); h.child.finish(3); }
    await assert.rejects(running, /ENOENT|invalid stream-json|provider failure|model unavailable|code 3: CLI failure/);
    assert.deepEqual(h.messages.map(m => m.kind), ['error', 'complete']);
    assert.equal(h.messages.at(-1)?.success, false);
    assert.equal(h.messages.at(-1)?.exitCode, cause === 'exit' ? 3 : 1);
    assert.deepEqual(h.runtime.getActiveSessions(), []);
  }
});
