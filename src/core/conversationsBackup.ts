/**
 * The conversations in a backup: `topic-memory.db`, the messages and the search over them.
 *
 * Every snapshot holds them, on this computer and in the protected copy on the owner's own second one.
 */
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { SafeFsExecutor } from './SafeFsExecutor.js';

export const CONVERSATIONS = 'topic-memory.db';
/** The database with what SQLite keeps beside it. A copy that somebody left there under another name is none of these. */
export const CONVERSATION_FILES: readonly string[] = [CONVERSATIONS, `${CONVERSATIONS}-wal`, `${CONVERSATIONS}-shm`];
const WAIT_MS = 5_000;

/** Whether the file starts the way every SQLite database does. */
function isDatabase(file: string): boolean {
  const start = Buffer.alloc(16);
  const fd = fs.openSync(file, 'r');
  try { fs.readSync(fd, start, 0, 16, 0); } finally { fs.closeSync(fd); }
  return start.toString('latin1') === 'SQLite format 3\0';
}

/**
 * Runs `copy` while no program can write to the database at `file`, so that the file and its log are of one
 * moment. For a copy made beside a running server (the command line). A database that stays busy is an error: no
 * backup is better than half a one. A file that is no database is copied as it is and never opened: SQLite would
 * remove the log beside it when it closes the file.
 */
export function whileNobodyWrites<T>(file: string, copy: () => T): T {
  if (!isDatabase(file)) return copy();
  let db: Database.Database | null = null;
  try {
    db = new Database(file, { fileMustExist: true, timeout: WAIT_MS });
    db.exec('BEGIN IMMEDIATE');
  } catch (error) {
    db?.close();
    if (String((error as { code?: unknown }).code).startsWith('SQLITE_BUSY')) throw new Error('the conversations are being written to; make the backup again in a moment', { cause: error });
    return copy(); // @silent-fallback-ok — not readable as a database: the file goes into the backup as it is
  }
  try { return copy(); } finally { db.exec('ROLLBACK'); db.close(); }
}

/** The rows of `ours` that the open database lacks, in their own order. Columns only one side knows are left out. */
function addMissing(db: Database.Database, ours: string): void {
  db.prepare('ATTACH ? AS ours').run(ours);
  const columns = (schema: string, table: string) => (db.pragma(`${schema}.table_info(${table})`) as Array<{ name: string }>).map((c) => c.name);
  const both = (table: string) => { const here = columns('main', table); return columns('ours', table).filter((c) => here.includes(c)); };
  db.transaction(() => {
    const m = both('messages').filter((c) => c !== 'id').join(', ');
    db.exec(`INSERT OR IGNORE INTO main.messages (${m}) SELECT ${m} FROM ours.messages ORDER BY id`);
    const join = (table: string, onBoth: (c: string[]) => string) => { const c = both(table); if (c.length) db.exec(`INSERT INTO main.${table} (${c.join(', ')}) SELECT ${c.join(', ')} FROM ours.${table} WHERE true ON CONFLICT(topic_id) DO UPDATE SET ${onBoth(c)}`); };
    // The summary over more messages stays whole: a short one from a fresh home says nothing of the time before.
    join('topic_summaries', (c) => `${c.map((x) => `${x} = excluded.${x}`).join(', ')} WHERE excluded.message_count_at_summary > topic_summaries.message_count_at_summary`);
    // A fresh home does not know the name of a conversation until somebody says it.
    join('topic_meta', () => 'topic_name = COALESCE(excluded.topic_name, topic_meta.topic_name), last_activity = MAX(excluded.last_activity, topic_meta.last_activity)');
    db.exec('UPDATE main.topic_meta SET message_count = (SELECT COUNT(*) FROM main.messages m WHERE m.topic_id = main.topic_meta.topic_id)');
  })();
  db.exec('DETACH ours');
}

/** Opens a database that can be read as conversations, else null. */
function openConversations(file: string): Database.Database | null {
  let db: Database.Database | null = null;
  try {
    db = new Database(file, { fileMustExist: true, timeout: WAIT_MS });
    db.prepare('SELECT message_id FROM messages LIMIT 1').get();
    if (db.pragma('quick_check', { simple: true }) === 'ok') return db;
  } catch { /* @silent-fallback-ok — damaged or no conversations: the caller says so or replaces it */ }
  db?.close();
  return null;
}

/**
 * Brings the conversations of a snapshot back and keeps every message this home has beyond them, so nothing newer
 * is written over. The snapshot is the base, because its row numbers are what the saved conversation layers name.
 * Returns a sentence when the snapshot's conversations cannot be read; the ones here then stay as they are.
 */
export function restoreConversations(snapshotDir: string, stateDir: string): string | null {
  const from = path.join(snapshotDir, CONVERSATIONS); const to = path.join(stateDir, CONVERSATIONS); const next = `${to}.restoring`;
  const clear = (...files: string[]) => { for (const f of files) SafeFsExecutor.safeRmSync(f, { force: true, operation: 'src/core/conversationsBackup.ts:restore' }); };
  const beside = (f: string) => [`${f}-wal`, `${f}-shm`];
  clear(next, ...beside(next));
  try {
    // Built beside the target: opening the snapshot itself would change it.
    fs.copyFileSync(from, next);
    if (fs.existsSync(`${from}-wal`)) fs.copyFileSync(`${from}-wal`, `${next}-wal`);
    const db = openConversations(next);
    if (!db) return 'The conversations in this backup cannot be read. The ones on this computer were left as they are.';
    try {
      const ours = fs.existsSync(to) ? openConversations(to) : null;
      ours?.close();
      if (ours) addMissing(db, to);
      db.pragma('journal_mode = DELETE'); // one file, no log left beside it
    } finally { db.close(); }
    // A log of the replaced file would be played into the restored one. The snapshot made before every restore holds both.
    clear(...beside(to));
    fs.renameSync(next, to); /* state-registry: derived-topic-memory */
    return null;
  } finally { clear(next, ...beside(next)); }
}
