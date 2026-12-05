import assert from 'node:assert/strict';
import { access, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import Database from 'better-sqlite3';

import { closeConnection, initializeDatabase, sessionsDb } from '@/modules/database/index.js';
import { AgySessionSynchronizer } from '@/modules/providers/list/agy/agy-session-synchronizer.provider.js';

test('missing or unreadable AGY summaries are ignored without creating a DB', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'agy-missing-'));
  t.after(() => rm(root, { force: true, recursive: true }));
  const dbPath = path.join(root, 'conversation_summaries.db');
  const sync = new AgySessionSynchronizer(root);
  assert.equal(await sync.synchronize(), 0);
  await assert.rejects(access(dbPath), { code: 'ENOENT' });
  await writeFile(dbPath, 'not SQLite');
  assert.equal(await sync.synchronize(), 0);
});

test('AGY indexes only transcript-backed root conversations, incrementally or by file', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'agy-index-'));
  const previous = process.env.DATABASE_PATH;
  closeConnection();
  process.env.DATABASE_PATH = path.join(root, 'app.db');
  t.after(async () => {
    closeConnection();
    if (previous === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = previous;
    await rm(root, { recursive: true, force: true });
  });
  await initializeDatabase();

  const db = new Database(path.join(root, 'conversation_summaries.db'));
  try {
    db.exec(`CREATE TABLE conversation_summaries (conversation_id TEXT PRIMARY KEY, title TEXT,
      preview TEXT, workspace_uris TEXT, last_modified_time DATETIME, parent_conversation_id TEXT,
      nesting_depth INTEGER, step_count INTEGER)`);
    const insert = db.prepare('INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    const workspaces = JSON.stringify(['file:///C:/Users/me/AppData/Local/Temp/bridge', 'file:///G:/my%20repo']);
    const recent = '2026-06-12 19:00:00.1250000-05:00';
    insert.run('recent', '  Indexed   title ', 'ignored preview', workspaces, recent, '', 0, 4);
    insert.run('older', ' ', '\n  First preview line\nSecond line', '["file:///tmp/bridge"]',
      '2026-06-13 02:00:00+04:00', null, null, 2);
    insert.run('child', 'Child', '', workspaces, recent, 'recent', 0, 4);
    insert.run('nested', 'Nested', '', workspaces, recent, '', 1, 4);
    insert.run('orphan', 'Orphan', '', workspaces, recent, '', 0, 0);
    insert.run('../bad', 'Unsafe id', '', workspaces, recent, '', 0, 0);
  } finally {
    db.close();
  }
  const transcript = (id: string, file: string) => path.join(root, 'brain', id, '.system_generated', 'logs', file);
  for (const id of ['recent', 'older', 'child', 'nested']) {
    const file = transcript(id, id === 'older' ? 'transcript.jsonl' : 'transcript_full.jsonl');
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, '{}\n');
  }

  const sync = new AgySessionSynchronizer(root);
  assert.equal(await sync.synchronize(new Date('2026-06-13T00:00:00.125Z')), 1);
  const indexed = sessionsDb.getSessionById('recent');
  assert.equal(indexed?.provider, 'agy');
  assert.equal(indexed?.project_path, path.win32.normalize('G:/my repo'));
  assert.equal(indexed?.custom_name, 'Indexed title');
  assert.equal(indexed?.updated_at, '2026-06-13T00:00:00.125Z');
  assert.equal(indexed?.jsonl_path, null);
  assert.ok(!sessionsDb.getSessionById('older'));

  const olderPath = transcript('older', 'transcript.jsonl');
  assert.equal(await sync.synchronizeFile(olderPath.replace(`${path.sep}brain${path.sep}`, `${path.sep}elsewhere${path.sep}`)), null);
  assert.equal(await sync.synchronizeFile(transcript('older', 'debug.jsonl')), null);
  assert.equal(await sync.synchronizeFile(transcript('child', 'transcript_full.jsonl')), null);
  assert.equal(await sync.synchronizeFile(olderPath), 'older');
  const older = sessionsDb.getSessionById('older');
  assert.equal(older?.custom_name, 'First preview line');
  assert.equal(older?.project_path, os.homedir());
  assert.equal(older?.jsonl_path, null);
  const project = path.resolve('chat-workspace');
  sessionsDb.createAppSession('app-agy', 'agy', project, 'From chat');
  sessionsDb.assignProviderSessionId('app-agy', 'older');
  assert.equal(await sync.synchronizeFile(olderPath), 'app-agy');
  const bound = sessionsDb.getSessionById('app-agy');
  assert.equal(bound?.project_path, project);
  assert.equal(bound?.jsonl_path, null);
  assert.equal(bound?.custom_name, 'From chat');
  assert.equal(await sync.synchronize(), 2);
});
