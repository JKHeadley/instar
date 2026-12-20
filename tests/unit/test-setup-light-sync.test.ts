/**
 * Guard for tests/setup/light-sync.cjs, which tests/vitest-setup.ts loads: in tests, a store that asks for a disk
 * sync on every commit gets SQLite's lighter setting, reads of the setting stay true, and the real setting is one
 * environment value away.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
import fs from 'node:fs';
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

describe('useRealCommitSync', () => {
  useRealCommitSync();

  it('gives a whole group the real setting', () => {
    expect(readBack(path.join(dir, 'group.db'), 'FULL')).toEqual([FULL, FULL]);
  });
});
