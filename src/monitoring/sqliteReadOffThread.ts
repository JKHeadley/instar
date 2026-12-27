import fs from 'node:fs';
import { Worker } from 'node:worker_threads';
import type { SqliteReadInput } from './SqliteRead.worker.js';

export type SqliteQuery = SqliteReadInput['queries'][number];

/**
 * Reads one database file away from the server thread. One call starts one worker, however many queries it
 * carries; calls run one after the other, and the same question asked twice at once shares one answer.
 */
export class SqliteReadOffThread {
  private worker: Worker | null = null;
  private queue: Promise<void> = Promise.resolve();
  private readonly inFlight = new Map<string, Promise<unknown[][]>>();
  private closed = false;

  constructor(private readonly dbPath: string, private readonly label: string) {}

  read(queries: SqliteQuery[]): Promise<unknown[][]> {
    if (this.closed) return Promise.reject(this.closedError());
    const key = JSON.stringify(queries);
    const existing = this.inFlight.get(key);
    if (existing) return existing;
    const run = this.queue.then(() => this.runWorker({ dbPath: this.dbPath, queries }));
    this.queue = run.then(() => undefined, () => undefined);
    this.inFlight.set(key, run);
    void run.then(() => this.inFlight.delete(key), () => this.inFlight.delete(key));
    return run;
  }

  /** Ends a running read and refuses the waiting ones. */
  close(): void {
    this.closed = true;
    void this.worker?.terminate();
  }

  private closedError(): Error {
    return Object.assign(new Error(`${this.label} is closed`), { code: 'ERR_CLOSED' });
  }

  private runWorker(input: SqliteReadInput): Promise<unknown[][]> {
    return new Promise((resolve, reject) => {
      if (this.closed) { reject(this.closedError()); return; }
      const compiled = new URL('./SqliteRead.worker.js', import.meta.url);
      const url = fs.existsSync(compiled) ? compiled : new URL('../../dist/monitoring/SqliteRead.worker.js', import.meta.url);
      const worker = new Worker(url, { env: {}, execArgv: [], workerData: input, resourceLimits: { maxOldGenerationSizeMb: 256 } });
      this.worker = worker;
      // The first outcome wins; an error that comes after the answer is still heard, so it cannot end the server.
      worker.once('message', (m: { rows?: unknown[][]; code?: string }) => m.rows
        ? resolve(m.rows)
        : reject(Object.assign(new Error(`${this.label} read failed`), { code: m.code })));
      worker.on('error', reject);
      worker.once('exit', exitCode => {
        if (this.worker === worker) this.worker = null;
        reject(Object.assign(new Error(`${this.label} read ended without an answer`), { code: 'EIO', exitCode }));
      });
    });
  }
}
