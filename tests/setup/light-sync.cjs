'use strict';
// Test databases skip the disk sync on every commit.
//
// Stores that must survive a power cut open their database with `PRAGMA synchronous = FULL`: every commit then
// waits for the disk. In a test the database is thrown away at the end, and on a busy machine those waits were
// a large part of the suites that use such stores (2026-12-20, three runs of the same 65 tests: 676 to 2,329 such
// commits, 6 to 44 s).
//
// So in tests a request for FULL (or EXTRA) on a file database sets NORMAL, where a WAL database syncs at
// checkpoints only. Between the two, only a power cut or a crash of the whole machine can lose a commit, and a
// test causes neither: when just the process is killed, the operating system still holds what was written.
//
// Reads are never touched: a connection that runs NORMAL says NORMAL. Two ways to the real setting:
//   - a test that asserts the setting, or depends on the sync, sets INSTAR_TEST_FULL_SYNC=1 before it opens the
//     store (and puts the old value back). Set outside the run, it turns this file off for every test;
//   - KEEPS_FULL names the databases whose store reads the setting back and refuses to open without FULL.
//
// Loaded by tests/vitest-setup.ts. It reaches the test process and its worker threads (through execArgv, so a
// worker's env stays as the code set it). Child processes keep the real setting.
// Guard: tests/unit/test-setup-light-sync.test.ts.
const Module = require('node:module');
const path = require('node:path');
const workerThreads = require('node:worker_threads');

const INSTALLED = Symbol.for('instar.test.lightSync');
const ASKS_FULL = /^\s*synchronous\s*=\s*['"]?(full|2|extra|3)['"]?\s*;?\s*$/i;
const KEEPS_FULL = new Set(['inbound-delivery.sqlite']); // src/core/InboundDeliveryStore.ts, open()
const realSyncWanted = () => process.env.INSTAR_TEST_FULL_SYNC === '1';

function patchDatabase(Database) {
  const proto = Database.prototype;
  if (!proto || typeof proto.pragma !== 'function' || proto[INSTALLED]) return;
  Object.defineProperty(proto, INSTALLED, { value: true });
  const realPragma = proto.pragma;
  proto.pragma = function pragma(source, ...rest) {
    const lighten = typeof source === 'string' && ASKS_FULL.test(source)
      && !this.memory && !realSyncWanted() && !KEEPS_FULL.has(path.basename(this.name));
    return realPragma.call(this, lighten ? 'synchronous = NORMAL' : source, ...rest);
  };
}

if (!globalThis[INSTALLED]) {
  Object.defineProperty(globalThis, INSTALLED, { value: true });
  const realLoad = Module._load;
  Module._load = function load(request, ...rest) {
    const loaded = realLoad.call(this, request, ...rest);
    if (typeof loaded === 'function' && typeof request === 'string' && request.includes('better-sqlite3')) patchDatabase(loaded);
    return loaded;
  };
  const RealWorker = workerThreads.Worker;
  workerThreads.Worker = class Worker extends RealWorker {
    constructor(file, options) {
      // A worker started while the real setting is wanted does not load this file, whatever env it is given.
      if (realSyncWanted()) { super(file, options); return; }
      try {
        super(file, { ...options, execArgv: [...(options?.execArgv ?? process.execArgv), '--require', __filename] });
      } catch (error) {
        // A process flag that a worker may inherit but not be given by name: start it as the code asked.
        if (error?.code !== 'ERR_WORKER_INVALID_EXEC_ARGV') throw error;
        super(file, options);
      }
    }
  };
  Module.syncBuiltinESMExports();
}
