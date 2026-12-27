import { parentPort, workerData } from 'node:worker_threads';
import Database from 'better-sqlite3';

export interface SqliteReadInput { dbPath: string; queries: Array<{ sql: string; params: Record<string, unknown> }> }

if (!parentPort) throw new Error('Usage ledger read requires a worker');
const input = workerData as SqliteReadInput;
let db: Database.Database | undefined;
try {
  db = new Database(input.dbPath, { readonly: true, fileMustExist: true });
  db.pragma('busy_timeout = 5000');
  const rows = input.queries.map(q => db!.prepare(q.sql).all(q.params));
  parentPort.postMessage({ rows });
} catch (error) { parentPort.postMessage({ failed: true, code: (error as NodeJS.ErrnoException).code ?? 'EIO' }); }
finally { db?.close(); }
