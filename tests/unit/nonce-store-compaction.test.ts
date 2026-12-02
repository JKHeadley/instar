/**
 * NonceStore.prune() compacts the nonce journal crash-safely (Identity's review of #4164):
 * the survivors go to a new file, fsynced, then renamed over the old one. A crash or I/O
 * failure at any step must leave the old journal whole, so an unexpired nonce, whether
 * accepted or a refused reservation, is never lost to a compaction.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NonceStore } from '../../src/core/NonceStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dirs: string[] = [];
const fresh = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nonce-compact-')); dirs.push(d); return d; };
afterEach(() => {
  vi.restoreAllMocks();
  while (dirs.length) SafeFsExecutor.safeRmSync(dirs.pop()!, { recursive: true, force: true, operation: 'tests/unit/nonce-store-compaction.test.ts' });
});

const now = Date.now();
const entry = (nonce: string, ageMs: number) => JSON.stringify({ nonce, timestamp: now - ageMs });
function seeded(dir: string, extra: Partial<ConstructorParameters<typeof NonceStore>[1]> = {}) {
  fs.mkdirSync(dir, { recursive: true });
  // Two expired entries, two unexpired: one accepted, one refused reservation.
  fs.writeFileSync(path.join(dir, 'nonces.jsonl'), [entry('old-1', 10 * 60_000), entry('live-accepted', 5_000), entry('old-2', 9 * 60_000), entry('live-refused', 1_000)].join('\n') + '\n');
  return new NonceStore(dir, { pruneIntervalMs: 24 * 60 * 60_000, ...extra });
}
const file = (dir: string) => fs.readFileSync(path.join(dir, 'nonces.jsonl'), 'utf-8');

describe('NonceStore.prune compacts crash-safely', () => {
  it('keeps unexpired entries, drops expired ones, and never truncates the journal in place', () => {
    const dir = fresh();
    const store = seeded(dir);
    const inPlace = vi.spyOn(fs, 'writeFileSync');
    store.initialize(); // runs a prune
    store.prune();
    const left = file(dir).trim().split('\n').map((l) => JSON.parse(l).nonce);
    expect(left).toEqual(['live-accepted', 'live-refused']);
    expect(inPlace.mock.calls.filter((c) => String(c[0]).endsWith('nonces.jsonl'))).toHaveLength(0);
    expect(fs.readdirSync(dir).filter((n) => n.includes('.compact.tmp'))).toEqual([]);
    store.destroy();
  });

  it('a failing compaction (injected) leaves the old journal and the in-memory set as they were', () => {
    const dir = fresh();
    const store = seeded(dir, { replaceDurably: () => { throw Object.assign(new Error('EIO'), { code: 'EIO' }); } });
    const original = file(dir);
    store.initialize();
    store.prune();
    expect(file(dir)).toBe(original);
    // Both unexpired nonces are still known: a held copy is refused as a reused nonce.
    for (const n of ['live-accepted', 'live-refused']) {
      const r = store.validate(now, n, 1, 'peer-a');
      expect(r.valid).toBe(false);
      if (!r.valid) expect(r.code).toBe('nonce');
    }
    store.destroy();
  });

  it('a crash between writing the new file and the rename (rename fails) leaves the old journal whole and no temp file', () => {
    const dir = fresh();
    const store = seeded(dir);
    const original = file(dir);
    vi.spyOn(fs, 'renameSync').mockImplementation(() => { throw Object.assign(new Error('simulated crash'), { code: 'EIO' }); });
    store.initialize();
    store.prune();
    expect(file(dir)).toBe(original);
    expect(fs.readdirSync(dir).filter((n) => n.includes('.compact.tmp'))).toEqual([]);
    store.destroy();
  });

  it('a reservation recorded after a failed compaction is still on disk for the next start', () => {
    const dir = fresh();
    let fail = true;
    const store = seeded(dir, { replaceDurably: (p, c) => { if (fail) throw new Error('EIO'); fs.writeFileSync(p, c); } });
    store.initialize();
    expect(store.recordRefusedNonceDurably('later-refused')).toBe(true);
    fail = false;
    store.prune();
    const restarted = new NonceStore(dir, { pruneIntervalMs: 24 * 60 * 60_000 });
    restarted.initialize();
    const r = restarted.validate(now, 'later-refused', 1, 'peer-a');
    expect(r.valid).toBe(false);
    if (!r.valid) expect(r.code).toBe('nonce');
    store.destroy(); restarted.destroy();
  });

  it('a short write is completed, never synced and published as a truncated journal', () => {
    const dir = fresh();
    const store = seeded(dir);
    const real = fs.writeSync.bind(fs) as (...a: unknown[]) => number;
    let first = true;
    vi.spyOn(fs, 'writeSync').mockImplementation(((fd: number, buf: Buffer, off: number, len: number) => {
      // The first call writes only part of what was asked.
      if (first && Buffer.isBuffer(buf)) { first = false; return real(fd, buf, off, Math.max(1, Math.floor(len / 3))); }
      return real(fd, buf, off, len);
    }) as never);
    store.initialize();
    store.prune();
    const left = file(dir).trim().split('\n').map((l) => JSON.parse(l).nonce);
    expect(left).toEqual(['live-accepted', 'live-refused']);
    store.destroy();
  });

  it('a write that makes no progress fails: the compaction keeps the old journal and a refused record is not treated as durable', () => {
    const dir = fresh();
    const store = seeded(dir);
    const original = file(dir);
    vi.spyOn(fs, 'writeSync').mockImplementation((() => 0) as never);
    store.initialize();
    store.prune();
    expect(file(dir)).toBe(original);
    expect(fs.readdirSync(dir).filter((n) => n.includes('.compact.tmp'))).toEqual([]);
    expect(store.recordRefusedNonceDurably('never-durable')).toBe(false);
    store.destroy();
  });

  it('a real I/O failure of the directory sync is not swallowed: the in-memory set is kept and the journal is the compacted one', () => {
    const dir = fresh();
    const store = seeded(dir);
    store.initialize();
    const realFsync = fs.fsyncSync.bind(fs);
    let calls = 0;
    // The temp file's fsync succeeds; the directory's fails with EIO.
    vi.spyOn(fs, 'fsyncSync').mockImplementation(((fd: number) => { calls++; if (calls === 2) throw Object.assign(new Error('EIO'), { code: 'EIO' }); return realFsync(fd); }) as never);
    fs.appendFileSync(path.join(dir, 'nonces.jsonl'), entry('old-3', 10 * 60_000) + '\n');
    store.prune();
    expect(calls).toBe(2);
    expect(file(dir)).not.toContain('old-3');
    // The unexpired nonces are still refused.
    const r = store.validate(now, 'live-accepted', 1, 'peer-a');
    expect(r.valid).toBe(false);
    // The rename may not be durable: a refused record does not count as durable, so no refusal
    // is signed, until a directory sync succeeds.
    calls = 99; // let later fsyncs succeed except we make the next directory sync fail too
    let dirFails = true;
    vi.spyOn(fs, 'fsyncSync').mockImplementation(((fd: number) => realFsync(fd)) as never);
    const syncDirSpy = (store as unknown as { syncDirImpl: (d: string) => void });
    const realSyncDir = syncDirSpy.syncDirImpl;
    (store as unknown as { syncDirImpl: (d: string) => void }).syncDirImpl = (d) => { if (dirFails) throw Object.assign(new Error('EIO'), { code: 'EIO' }); realSyncDir(d); };
    expect(store.recordRefusedNonceDurably('while-not-durable')).toBe(false);
    dirFails = false;
    expect(store.recordRefusedNonceDurably('after-dir-sync')).toBe(true);
    store.destroy();
  });

  it('an unsupported directory sync (EINVAL) is ignored and the compaction completes', () => {
    const dir = fresh();
    const store = seeded(dir);
    store.initialize();
    const realFsync = fs.fsyncSync.bind(fs);
    let calls = 0;
    vi.spyOn(fs, 'fsyncSync').mockImplementation(((fd: number) => { calls++; if (calls === 2) throw Object.assign(new Error('EINVAL'), { code: 'EINVAL' }); return realFsync(fd); }) as never);
    fs.appendFileSync(path.join(dir, 'nonces.jsonl'), entry('old-4', 10 * 60_000) + '\n');
    store.prune();
    expect(file(dir)).not.toContain('old-4');
    store.destroy();
  });

  it('a torn append (a prefix written, then a failure) never swallows the next record: it survives a reload', () => {
    const dir = fresh();
    const store = seeded(dir);
    store.initialize();
    const real = fs.writeSync.bind(fs) as (...a: unknown[]) => number;
    let torn = true;
    vi.spyOn(fs, 'writeSync').mockImplementation(((fd: number, buf: Buffer, off: number, len: number) => {
      // The first durable append writes half its bytes, then the disk fails.
      if (torn && Buffer.isBuffer(buf)) { torn = false; real(fd, buf, off, Math.floor(len / 2)); throw Object.assign(new Error('EIO'), { code: 'EIO' }); }
      return real(fd, buf, off, len);
    }) as never);
    expect(store.recordRefusedNonceDurably('torn-one')).toBe(false);
    expect(store.recordRefusedNonceDurably('after-torn')).toBe(true);
    vi.restoreAllMocks();
    const restarted = new NonceStore(dir, { pruneIntervalMs: 24 * 60 * 60_000 });
    restarted.initialize();
    const r = restarted.validate(now, 'after-torn', 1, 'peer-a');
    expect(r.valid).toBe(false);
    if (!r.valid) expect(r.code).toBe('nonce');
    store.destroy(); restarted.destroy();
  });

  it('an accepted nonce appended after a torn line also survives a reload', () => {
    const dir = fresh();
    const store = seeded(dir);
    store.initialize();
    fs.appendFileSync(path.join(dir, 'nonces.jsonl'), '{"nonce":"half-writ'); // a torn earlier line, no newline
    expect(store.validate(now, 'accepted-after-torn', 99, 'peer-b').valid).toBe(true);
    const restarted = new NonceStore(dir, { pruneIntervalMs: 24 * 60 * 60_000 });
    restarted.initialize();
    const r = restarted.validate(now, 'accepted-after-torn', 100, 'peer-b');
    expect(r.valid).toBe(false);
    if (!r.valid) expect(r.code).toBe('nonce');
    store.destroy(); restarted.destroy();
  });

  it('an unreadable journal (not merely missing) fails closed instead of being treated as empty', () => {
    const dir = fresh();
    seeded(dir);
    const store = new NonceStore(dir, { pruneIntervalMs: 24 * 60 * 60_000 });
    const real = fs.readFileSync.bind(fs) as (...a: unknown[]) => unknown;
    vi.spyOn(fs, 'readFileSync').mockImplementation(((p: unknown, ...rest: unknown[]) => {
      if (String(p).endsWith('nonces.jsonl')) throw Object.assign(new Error('EIO'), { code: 'EIO' });
      return real(p, ...rest);
    }) as never);
    expect(() => store.initialize()).toThrow(/EIO/);
    expect(() => store.validate(now, 'live-accepted', 1, 'peer-a')).toThrow();
    store.destroy();
  });

  it('a symlinked journal is refused at start', () => {
    const dir = fresh();
    fs.mkdirSync(dir, { recursive: true });
    const target = path.join(dir, 'elsewhere.jsonl');
    fs.writeFileSync(target, entry('x', 1_000) + '\n');
    fs.symlinkSync(target, path.join(dir, 'nonces.jsonl'));
    const store = new NonceStore(dir, { pruneIntervalMs: 24 * 60 * 60_000 });
    expect(() => store.initialize()).toThrow(/symbolic link/);
    store.destroy();
  });

  it('a torn line whose nonce string is whole keeps that nonce on load and through prune', () => {
    const dir = fresh();
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'nonces.jsonl'), entry('ok-1', 1_000) + '\n{"nonce":"torn-but-whole","timest\n');
    const store = new NonceStore(dir, { pruneIntervalMs: 24 * 60 * 60_000 });
    store.initialize();
    store.prune();
    for (const n of ['ok-1', 'torn-but-whole']) {
      const r = store.validate(now, n, 1, 'peer-a');
      expect(r.valid).toBe(false);
    }
    expect(file(dir)).toContain('torn-but-whole');
    store.destroy();
  });

  it('prune keeps an in-window nonce that is only in memory, and writes it back to the journal', () => {
    const dir = fresh();
    const store = seeded(dir);
    store.initialize();
    const spy = vi.spyOn(fs, 'appendFileSync').mockImplementation((() => { throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }); }) as never);
    expect(() => store.validate(now, 'memory-only', 5, 'peer-c')).toThrow(/ENOSPC/);
    spy.mockRestore();
    store.prune();
    expect(store.validate(now, 'memory-only', 6, 'peer-c').valid).toBe(false);
    expect(file(dir)).toContain('memory-only');
    store.destroy();
  });

  it('a close failure after a successful fsync still counts the record as durable', () => {
    const dir = fresh();
    const store = seeded(dir);
    store.initialize();
    const realClose = fs.closeSync.bind(fs) as (fd: number) => void;
    let failNext = true;
    vi.spyOn(fs, 'closeSync').mockImplementation(((fd: number) => { realClose(fd); if (failNext) { failNext = false; throw Object.assign(new Error('EIO'), { code: 'EIO' }); } }) as never);
    expect(store.recordRefusedNonceDurably('close-failed')).toBe(true);
    store.destroy();
  });

  it('stale compaction temp files are swept at start, and retention outlasts the replay window', () => {
    const dir = fresh();
    const store0 = seeded(dir);
    void store0;
    const stale = path.join(dir, 'nonces.jsonl.12345.abc.compact.tmp');
    fs.writeFileSync(stale, 'junk');
    const store = new NonceStore(dir, { pruneIntervalMs: 24 * 60 * 60_000, nonceMaxAgeMs: 1_000 });
    store.initialize();
    expect(fs.existsSync(stale)).toBe(false);
    // nonceMaxAgeMs 1 s is clamped to at least 2 x 30 s + 5 s: a 50 s old entry survives prune.
    expect(store.validate(now, 'live-accepted', 1, 'peer-a').valid).toBe(false);
    store.destroy();
  });
});

