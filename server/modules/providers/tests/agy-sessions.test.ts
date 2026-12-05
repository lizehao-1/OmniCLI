import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';

import { AgySessionsProvider } from '@/modules/providers/list/agy/agy-sessions.provider.js';

async function fixture(t: TestContext) {
  const brain = await mkdtemp(path.join(os.tmpdir(), 'agy-history-'));
  t.after(() => rm(brain, { recursive: true, force: true }));
  const logs = path.join(brain, 'cli-id', '.system_generated', 'logs');
  await mkdir(logs, { recursive: true });
  const provider = new AgySessionsProvider(brain);
  return { logs, provider };
}

const createdAt = '2026-06-13T01:02:03.000Z';

test('AGY live updates preserve whitespace and associate tool results with calls', () => {
  const provider = new AgySessionsProvider();
  const normalize = (step_update: unknown) => provider.normalizeMessage({ event: 'step_update', step_update }, 'app');
  assert.deepEqual(normalize({ step_type: 'user_input', text_delta: 'already in chat' }), []);
  assert.deepEqual(normalize(null), []);
  const messages = normalize({ step_index: 1, thinking_delta: 'Considering', text_delta: '\n',
    tool_call: { id: 'one', name: 'List', arguments: { path: '.' } },
    tool_result: { tool_call_id: 'one', output: ['a', 'b'] },
  });
  assert.deepEqual(messages.map((msg) => msg.kind), ['thinking', 'stream_delta', 'tool_use', 'tool_result']);
  assert.ok(messages.every((msg) => msg.sessionId === 'app' && msg.provider === 'agy'));
  assert.equal(messages[1].content, '\n');
  assert.deepEqual([messages[2].toolId, messages[2].toolName, messages[2].toolInput], ['one', 'List', { path: '.' }]);
  assert.deepEqual([messages[3].toolId, messages[3].content], ['one', '["a","b"]']);
});
const userStep = (step_index: number, content: string) => JSON.stringify({
  source: 'USER_EXPLICIT', type: 'USER_INPUT', step_index, created_at: createdAt, content,
});

test('AGY history uses the full transcript and normalizes visible steps with stable app IDs', async (t) => {
  const { logs, provider } = await fixture(t);
  await writeFile(path.join(logs, 'transcript.jsonl'), userStep(0, 'fallback should not be merged'));
  await writeFile(path.join(logs, 'transcript_full.jsonl'), [
    userStep(0, 'prefix\n<USER_REQUEST>\nFirst line\nsecond line\n</USER_REQUEST>\nsuffix'),
    '{malformed',
    'null',
    userStep(1, '<SYSTEM_MESSAGE>system\ntext</SYSTEM_MESSAGE>Only this<ADDITIONAL_METADATA>metadata</ADDITIONAL_METADATA>'),
    JSON.stringify({ source: 'MODEL', type: 'PLANNER_RESPONSE', step_index: 2, created_at: createdAt,
      thinking: 'Thought', content: 'Answer', tool_calls: [
        { name: 'Read', arguments: { path: 'one' }, id: 'original' },
        { tool_name: 'List', args: { path: 'two' } },
        {},
      ] }),
    JSON.stringify({ source: 'SYSTEM', type: 'CHECKPOINT', step_index: 3, content: 'checkpoint' }),
    JSON.stringify({ source: 'SYSTEM', type: 'GENERIC', step_index: 4, content: 'raw output' }),
    JSON.stringify({ source: 'SYSTEM', type: 'SYSTEM_MESSAGE', step_index: 5, content: 'internal' }),
    JSON.stringify({ source: 'SYSTEM', type: 'ERROR_MESSAGE', step_index: 6, created_at: createdAt,
      error: { message: 'Unavailable\nstack trace' } }),
  ].join('\r\n'));

  const { messages, total, limit, offset, hasMore } = await provider.fetchHistory('app', { providerSessionId: 'cli-id', limit: null });
  assert.deepEqual({ total, limit, offset, hasMore }, { total: 8, limit: null, offset: 0, hasMore: false });
  assert.ok(messages.every((msg) => msg.provider === 'agy' && msg.sessionId === 'app' && msg.timestamp === createdAt));
  assert.deepEqual(messages.map((msg) => [msg.id, msg.kind, msg.role, msg.content]), [
    ['app_step_0_user', 'text', 'user', 'First line\nsecond line'],
    ['app_step_1_user', 'text', 'user', 'Only this'],
    ['app_step_2_thinking', 'thinking', undefined, 'Thought'],
    ['app_step_2_text', 'text', 'assistant', 'Answer'],
    ['app_step_2_tool_0', 'tool_use', undefined, undefined],
    ['app_step_2_tool_1', 'tool_use', undefined, undefined],
    ['app_step_2_tool_2', 'tool_use', undefined, undefined],
    ['app_step_6_error', 'text', 'assistant', 'Unavailable'],
  ]);
  assert.deepEqual(messages.slice(4, 7).map((msg) => [msg.toolName, msg.toolInput, msg.toolId]), [
    ['Read', { path: 'one' }, 'original'], ['List', { path: 'two' }, 'app_tc_2_1'], ['Tool', {}, 'app_tc_2_2'],
  ]);
});

test('AGY falls back to transcript.jsonl and paginates from the tail, including empty pages', async (t) => {
  const { logs, provider } = await fixture(t);
  await writeFile(path.join(logs, 'transcript.jsonl'), [0, 1, 2, 3].map((i) => userStep(i, `prompt ${i}`)).join('\n'));
  const page = await provider.fetchHistory('cli-id', { limit: 2, offset: 1 });
  assert.deepEqual(page.messages.map((msg) => msg.content), ['prompt 1', 'prompt 2']);
  assert.deepEqual([page.total, page.hasMore, page.limit, page.offset], [4, true, 2, 1]);
  assert.deepEqual(await provider.fetchHistory('cli-id', { limit: 0 }), {
    messages: [], total: 4, hasMore: true, offset: 0, limit: 0,
  });
  assert.deepEqual(await provider.fetchHistory('missing', { limit: 2 }), {
    messages: [], total: 0, hasMore: false, offset: 0, limit: 2,
  });
});

test('AGY rejects traversal through native or app session IDs before reading history', async (t) => {
  const { provider } = await fixture(t);
  await assert.rejects(provider.fetchHistory('app', { providerSessionId: '../other' }), /invalid/i);
  await assert.rejects(provider.fetchHistory('..\\other'), /invalid/i);
});
