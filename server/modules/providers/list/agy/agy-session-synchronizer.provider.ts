import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import Database from 'better-sqlite3';

import { sessionsDb } from '@/modules/database/index.js';
import { normalizeSessionName, resolveAgyTranscriptPath, type IProviderSessionSynchronizer } from '@/shared/index.js';

type SummaryRow = {
  conversation_id: string;
  title: string | null;
  preview: string | null;
  workspace_uris: string | null;
  updated_at: string | null;
};

function projectFromUris(serialized: string | null): string {
  let uris: unknown;
  try {
    uris = JSON.parse(serialized ?? '[]');
  } catch {
    return os.homedir();
  }

  for (const value of Array.isArray(uris) ? uris : []) {
    if (typeof value !== 'string') continue;
    try {
      const uri = new URL(value);
      if (uri.protocol !== 'file:' || uri.hostname) continue;
      const windows = /^\/[a-z]:\//i.test(uri.pathname);
      const project = fileURLToPath(uri, { windows });
      const normalized = project.replaceAll(path.win32.sep, '/');
      if (/^\/(?:private\/)?tmp(?:\/|$)/i.test(normalized)
        || (windows && /\/temp(?:\/|$)/i.test(normalized))) continue;
      const relative = path.relative(os.tmpdir(), project);
      if (relative === '' || (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`))) continue;
      return project;
    } catch {
      // One malformed URI must not mask a later usable workspace.
    }
  }
  return os.homedir();
}

/** Indexes AGY summaries for the providers module without acquiring ownership of AGY files. */
export class AgySessionSynchronizer implements IProviderSessionSynchronizer {
  constructor(private readonly cliHome = path.join(os.homedir(), '.gemini', 'antigravity-cli')) {}

  async synchronize(since?: Date): Promise<number> {
    let processed = 0;
    for (const row of this.readSummaries(since)) {
      if (await this.indexSummary(row)) processed++;
    }
    return processed;
  }

  async synchronizeFile(filePath: string): Promise<string | null> {
    const parts = path.relative(path.join(this.cliHome, 'brain'), filePath).split(path.sep);
    if (parts.length !== 4 || parts[1] !== '.system_generated' || parts[2] !== 'logs'
      || !['transcript_full.jsonl', 'transcript.jsonl'].includes(parts[3])) return null;
    const [row] = this.readSummaries(undefined, parts[0]);
    return row ? this.indexSummary(row) : null;
  }

  private readSummaries(since?: Date, sessionId?: string): SummaryRow[] {
    let db: Database.Database | undefined;
    try {
      db = new Database(path.join(this.cliHome, 'conversation_summaries.db'), {
        readonly: true, fileMustExist: true,
      });
      // The coarse date bound uses AGY's last_modified_time index. Include a day of
      // overlap for timezone offsets, then compare exact instants in SQLite.
      const filter = sessionId !== undefined ? 'AND conversation_id = ?' : since
        ? "AND last_modified_time >= date(?, '-1 day') AND julianday(last_modified_time) >= julianday(?)" : '';
      const params = sessionId !== undefined ? [sessionId] : since ? [since.toISOString(), since.toISOString()] : [];
      return db.prepare(`
        SELECT conversation_id, title, preview, workspace_uris,
               strftime('%Y-%m-%dT%H:%M:%fZ', last_modified_time) AS updated_at
        FROM conversation_summaries
        WHERE coalesce(trim(parent_conversation_id), '') = '' AND coalesce(nesting_depth, 0) <= 0
        ${filter}
      `).all(...params) as SummaryRow[];
    } catch {
      // The CLI is optional; absent, unreadable, and incomplete indexes have no usable summaries.
      return [];
    } finally {
      db?.close();
    }
  }

  private async indexSummary(row: SummaryRow): Promise<string | null> {
    const id = row.conversation_id;
    if (typeof id !== 'string' || !id || id !== id.trim()) return null;
    try {
      if (!await resolveAgyTranscriptPath(id, path.join(this.cliHome, 'brain'))) return null;
    } catch {
      // Ignore an invalid native id without interrupting other rows.
      return null;
    }
    const title = row.title?.trim() || row.preview?.trim().split(/\r?\n/, 1)[0];
    // The app already knows where its chat runs. A native summary can have
    // only a temporary workspace (or none), which must not move a resumed run.
    const bound = sessionsDb.getSessionByProviderSessionId(id);
    const project = bound?.provider === 'agy' && bound.session_id !== id && bound.project_path
      ? bound.project_path : projectFromUris(row.workspace_uris);
    // The summary has only a modification time. Never store a transcript path:
    // deleting an app session must not remove the underlying AGY conversation.
    return sessionsDb.createSession(id, 'agy', project,
      normalizeSessionName(title, 'Untitled AGY Session'), row.updated_at ?? undefined,
      row.updated_at ?? undefined, null);
  }
}
