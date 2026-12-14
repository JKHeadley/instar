/** Real Source/Native/W ACT with synthetic owner-stage component consent.
 * Read-only-held only: no NativeAdmin, SourceACK or feature activation proof. */
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import type { FileHandle } from 'node:fs/promises';
import os from 'node:os';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, vi } from 'vitest';
import { registerPagedHistoryPrivacyCases } from '../helpers/graph-source-paged-history-privacy.js';

// Multi-machine graph proof: takes longer than the push lane's 10 s default on slower Linux CI runners.
vi.setConfig({testTimeout:120_000});

// Speed: on macOS every real flush (fs.fsyncSync, fdatasyncSync, FileHandle.sync/datasync) is a full drive flush, and it
// grows with other test processes flushing at the same time (Mini, 14 Dec: this file 6.0 s alone and 14.3 s beside two
// other integration shards; 3.4 s and 4.5 s with this bypass). No case here proves crash durability (an in-process test
// cannot); fstat keeps a bad or closed descriptor failing as a real flush would. The bypass is a test-only spy, restored
// after every case and checked below, so it never outlives this file's cases; no production code changes.
const realFsync = fsSync.fsyncSync, realFdatasync = fsSync.fdatasyncSync;
let fileHandleProto: FileHandle | null = null;
let realSync: FileHandle['sync'] | null = null, realDatasync: FileHandle['datasync'] | null = null;
beforeAll(async () => {
  const probe = await fs.open(os.tmpdir(), 'r');
  fileHandleProto = Object.getPrototypeOf(probe) as FileHandle;
  await probe.close();
  realSync = fileHandleProto.sync; realDatasync = fileHandleProto.datasync;
});
beforeEach(() => {
  const descriptorOnly = (fd: number) => { fsSync.fstatSync(fd); };
  vi.spyOn(fsSync, 'fsyncSync').mockImplementation(descriptorOnly); vi.spyOn(fsSync, 'fdatasyncSync').mockImplementation(descriptorOnly);
  const handleOnly = async function (this: FileHandle) { await this.stat(); };
  vi.spyOn(fileHandleProto!, 'sync').mockImplementation(handleOnly); vi.spyOn(fileHandleProto!, 'datasync').mockImplementation(handleOnly);
});
afterEach(() => { vi.restoreAllMocks(); });
afterAll(() => {
  // The real flushes are back: nothing after this file's cases runs with the bypass.
  expect(fsSync.fsyncSync).toBe(realFsync);
  expect(fsSync.fdatasyncSync).toBe(realFdatasync);
  expect(fileHandleProto!.sync).toBe(realSync);
  expect(fileHandleProto!.datasync).toBe(realDatasync);
});

describe('actual Source paged historical read-only held import',()=>{
  registerPagedHistoryPrivacyCases(['detached-descendants', 'independent-process-deny']);
});
