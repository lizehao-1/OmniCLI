import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { resolveAgyExecutable } from '../index.js';

test('AGY resolves only native executables from absolute PATH entries on Windows', async (t) => {
  if (process.platform !== 'win32') {
    assert.equal(resolveAgyExecutable(), 'agy');
    return;
  }
  const bin = await mkdtemp(path.join(os.tmpdir(), 'agy-bin-'));
  const original = process.env.PATH;
  t.after(async () => {
    if (original === undefined) delete process.env.PATH;
    else process.env.PATH = original;
    await rm(bin, { recursive: true, force: true });
  });
  process.env.PATH = `.;relative;C:drive-relative;"${bin}"`;
  await writeFile(path.join(bin, 'agy.cmd'), '');
  assert.throws(resolveAgyExecutable, /not found/);
  await writeFile(path.join(bin, 'agy.EXE'), '');
  assert.equal(resolveAgyExecutable(), path.join(bin, 'agy.exe'));
});
