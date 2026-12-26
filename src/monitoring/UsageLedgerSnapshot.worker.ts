/**
 * Writes the usage ledger's backup copy away from the server's thread, with its own read-only connection
 * (docs/specs/unified-usage-ledger.md, Stores). One read transaction, so checkpoints and rollups agree.
 */
import { parentPort, workerData } from 'node:worker_threads';
import Database from 'better-sqlite3';

export interface UsageSnapshotInput { dbPath: string; target: string; ddl: string[]; meta: Record<string, string> }

if (!parentPort) throw new Error('The usage ledger copy requires a worker');
const { dbPath, target, ddl, meta } = workerData as UsageSnapshotInput;
const live = new Database(dbPath, { readonly: true, fileMustExist: true });
const snap = new Database(target);
try {
  snap.pragma('journal_mode = OFF'); // a half-written copy is never used, so it needs no journal file beside it
  for (const statement of ddl) snap.exec(statement);
  const copy = (table: string, where = ''): void => {
    let insert: Database.Statement | undefined;
    for (const row of live.prepare(`SELECT * FROM ${table} ${where}`).iterate() as IterableIterator<Record<string, unknown>>) {
      const cols = Object.keys(row);
      insert ??= snap.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(c => '@' + c).join(', ')})`);
      insert.run(row);
    }
  };
  live.transaction(() => snap.transaction(() => {
    copy('rollup_day');
    copy('session_bindings');
    copy('checkpoints');
    copy('pairs', `WHERE state != 'settled'`);
    const put = snap.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
    for (const [key, value] of Object.entries(meta)) put.run(key, value);
  })())();
} finally {
  snap.close();
  live.close();
}
parentPort.postMessage('written');
