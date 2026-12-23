/**
 * Guard for tests/setup/light-sync.cjs, which tests/vitest-setup.ts loads: in tests, a store that asks for a disk
 * sync on every commit gets SQLite's lighter setting, reads of the setting stay true, and the real setting is one
 * environment value away. The same for a flush of a file.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
import fs, { fsyncSync as namedFsyncSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { InboundDeliveryStore } from '../../src/core/InboundDeliveryStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { useRealCommitSync } from '../helpers/realCommitSync.js';

const NORMAL = 1;
const FULL = 2;
let dir: string;
beforeAll(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-light-sync-')); });
// Each case picks its own mode, so this file also passes in a run that has INSTAR_TEST_FULL_SYNC=1.
beforeEach(() => { vi.stubEnv('INSTAR_TEST_FULL_SYNC', ''); });
afterEach(() => { vi.unstubAllEnvs(); });
afterAll(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/test-setup-light-sync.test.ts:cleanup' }); });

/** Opens a WAL database, asks for `setting`, and reads it back both ways: the library's helper and plain SQL. */
function readBack(file: string, setting: string): unknown[] {
  const db = new Database(file);
  try {
    db.pragma('journal_mode = WAL');
    db.pragma(`synchronous = ${setting}`);
    return [db.pragma('synchronous', { simple: true }), db.prepare('PRAGMA synchronous').pluck().get()];
  } finally {
    db.close();
  }
}

/** The same in a worker thread that gets an empty environment; answers the setting and the worker's env size. */
function readBackInWorker(file: string): Promise<unknown> {
  const source = `
    const { parentPort, workerData } = require('node:worker_threads');
    const Database = require(workerData.library);
    const db = new Database(workerData.file);
    db.pragma('journal_mode = WAL');
    db.pragma('synchronous = FULL');
    parentPort.postMessage([db.pragma('synchronous', { simple: true }), Object.keys(process.env).length]);
    db.close();`;
  const library = createRequire(import.meta.url).resolve('better-sqlite3');
  return new Promise((resolve, reject) => {
    const worker = new Worker(source, { eval: true, env: {}, execArgv: [], workerData: { file, library } });
    let answer: unknown;
    worker.once('message', (value) => { answer = value; });
    worker.once('error', reject);
    worker.once('exit', () => resolve(answer));
  });
}

describe('test databases skip the sync on every commit', () => {
  it.each(['FULL', 'full', '2', 'EXTRA'])('a request for %s sets NORMAL, and both reads say so', (setting) => {
    expect(readBack(path.join(dir, `asks-${setting}.db`), setting)).toEqual([NORMAL, NORMAL]);
  });

  it('INSTAR_TEST_FULL_SYNC=1 gives the real setting, and both reads say so', () => {
    vi.stubEnv('INSTAR_TEST_FULL_SYNC', '1');
    expect(readBack(path.join(dir, 'opt-out.db'), 'FULL')).toEqual([FULL, FULL]);
  });

  it('every other setting is passed on as asked', () => {
    expect(readBack(path.join(dir, 'off.db'), 'OFF')).toEqual([0, 0]);
    expect(readBack(path.join(dir, 'normal.db'), 'NORMAL')).toEqual([NORMAL, NORMAL]);
  });

  it('the store that refuses to open without FULL keeps it', () => {
    const store = InboundDeliveryStore.open(dir);
    try {
      expect(store.startupReadiness().synchronous).toBe(FULL);
    } finally {
      store.close();
    }
  });

  it('a worker thread gets the lighter setting too, and its environment is left alone', async () => {
    expect(await readBackInWorker(path.join(dir, 'worker.db'))).toEqual([NORMAL, 0]);
  });

  it('a worker thread started under the opt-out gets the real setting without being told', async () => {
    vi.stubEnv('INSTAR_TEST_FULL_SYNC', '1');
    expect(await readBackInWorker(path.join(dir, 'worker-opt-out.db'))).toEqual([FULL, 0]);
  });
});

type Flush = (fd: number) => unknown;
const viaCallback = (flush: typeof fs.fsync): Flush => (fd) => new Promise<void>((resolve, reject) => {
  flush(fd, (err) => (err ? reject(err) : resolve()));
});
const FLUSHES: [string, Flush][] = [
  ['fsyncSync', (fd) => fs.fsyncSync(fd)],
  ['fdatasyncSync', (fd) => fs.fdatasyncSync(fd)],
  ['fsyncSync by name', (fd) => namedFsyncSync(fd)],
  ['fsync', viaCallback(fs.fsync)],
  ['fdatasync', viaCallback(fs.fdatasync as typeof fs.fsync)],
];
/** Runs once with the light flush and once with the real one; a flush that fails gives its error. */
async function lightAndReal(run: () => unknown): Promise<unknown[]> {
  const out: unknown[] = [];
  for (const full of ['', '1']) {
    vi.stubEnv('INSTAR_TEST_FULL_SYNC', full);
    try { await run(); out.push('ok'); } catch (err) { out.push(String(err)); }
  }
  return out;
}

describe('a flush of a file does nothing in tests', () => {
  let file: string;
  beforeEach(() => { file = path.join(dir, 'flushed'); fs.writeFileSync(file, 'x'); });

  it.each(FLUSHES)('%s: fine for an open file, the real error for a closed one', async (_name, flush) => {
    const fd = fs.openSync(file, 'r+');
    expect(await lightAndReal(() => flush(fd))).toEqual(['ok', 'ok']);
    fs.closeSync(fd);
    const closed = await lightAndReal(() => flush(fd));
    expect(closed[0]).toMatch(/EBADF/);
    expect(closed[0]).toBe(closed[1]);
  });

  it.each(['sync', 'datasync'] as const)('an opened handle, %s: the same', async (name) => {
    const handle = await open(file, 'r+');
    expect(await lightAndReal(() => handle[name]())).toEqual(['ok', 'ok']);
    await handle.close();
    const closed = await lightAndReal(() => handle[name]());
    expect(closed[0]).toMatch(/EBADF|closed/);
    expect(closed[0]).toBe(closed[1]);
  });

  it('makes no real flush of a file, except under the opt-out; a pipe gets the real call and its error', () => {
    // A child counts the real calls below light-sync.cjs. Its standard input is a pipe.
    const source = `
      const fs = require('node:fs');
      (async () => {
        let real = 0;
        const count = (on, name) => { const f = on[name]; on[name] = function (...a) { real++; return f.apply(this, a); }; };
        const probe = await fs.promises.open(process.argv[1], 'r+');
        for (const name of ['fsyncSync', 'fdatasyncSync', 'fsync', 'fdatasync']) count(fs, name);
        for (const name of ['sync', 'datasync']) count(Object.getPrototypeOf(probe), name);
        require(process.argv[2]);
        const handle = await fs.promises.open(process.argv[1], 'r+');
        const out = [];
        for (const full of ['', '1']) {
          process.env.INSTAR_TEST_FULL_SYNC = full;
          real = 0;
          fs.fsyncSync(handle.fd); fs.fdatasyncSync(handle.fd); await handle.sync(); await handle.datasync();
          for (const name of ['fsync', 'fdatasync']) await new Promise((ok, no) => fs[name](handle.fd, (e) => (e ? no(e) : ok())));
          out.push(real);
          try { fs.fsyncSync(0); out.push('ok'); } catch (e) { out.push(e.syscall + ' refused'); }
        }
        await handle.close(); await probe.close();
        console.log(JSON.stringify(out));
      })();`;
    const lightSync = path.resolve(__dirname, '../setup/light-sync.cjs');
    const out = execFileSync(process.execPath, ['-e', source, file, lightSync], { input: 'x', encoding: 'utf8' });
    expect(JSON.parse(out)).toEqual([0, 'fsync refused', 6, 'fsync refused']);
  });

  it('a test that breaks or counts flushes puts its own on top, and gets the light one back', () => {
    const light = fs.fsyncSync;
    const fd = fs.openSync(file, 'r+');
    try {
      const spy = vi.spyOn(fs, 'fsyncSync').mockImplementation(() => { throw new Error('drive full'); });
      expect(() => fs.fsyncSync(fd)).toThrow('drive full');
      expect(spy).toHaveBeenCalledTimes(1);
      spy.mockRestore();
      expect(fs.fsyncSync).toBe(light);
    } finally { fs.closeSync(fd); }
  });
});

describe('useRealCommitSync', () => {
  useRealCommitSync();

  it('gives a whole group the real setting', () => {
    expect(readBack(path.join(dir, 'group.db'), 'FULL')).toEqual([FULL, FULL]);
  });
});
