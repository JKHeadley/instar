/**
 * The lanes' shared dist/ build (tests/setup/distBuildLock.ts): built at most once
 * at a time, judged fresh only by a stamp written after a finished build, and never
 * adopted from a build that died midway. Every case runs on a throwaway root with a
 * fake build, so nothing here compiles.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { BUILDING, ensureDistBuiltOnce, scanSrc, withExclusiveLock } from '../setup/distBuildLock.js';

const OP = 'tests/unit/dist-build-lock.test.ts';
const OLD = new Date('2026-01-01T00:00:00Z');
const NEW = new Date('2026-06-01T00:00:00Z');

const roots: string[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) SafeFsExecutor.safeRmSync(r, { recursive: true, force: true, operation: OP });
});

/** A root with two src files (mtime OLD) and, unless told otherwise, a dist marker. */
function makeRoot(opts: { marker?: 'newer' | 'older' | 'absent' } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dist-build-lock-'));
  roots.push(root);
  const srcDir = path.join(root, 'src');
  fs.mkdirSync(path.join(srcDir, 'core'), { recursive: true });
  for (const f of ['a.ts', 'core/b.ts']) {
    fs.writeFileSync(path.join(srcDir, f), `export const x = '${f}';\n`);
    fs.utimesSync(path.join(srcDir, f), OLD, OLD);
  }
  const distMarker = path.join(root, 'dist', 'core', 'worker.js');
  const stateDir = path.join(root, 'state');
  const marker = opts.marker ?? 'newer';
  if (marker !== 'absent') {
    fs.mkdirSync(path.dirname(distMarker), { recursive: true });
    fs.writeFileSync(distMarker, 'built\n');
    const t = marker === 'newer' ? NEW : new Date('2025-01-01T00:00:00Z');
    fs.utimesSync(distMarker, t, t);
  }
  const builds: number[] = [];
  const build = () => {
    builds.push(Date.now());
    fs.mkdirSync(path.dirname(distMarker), { recursive: true });
    fs.writeFileSync(distMarker, 'built\n');
  };
  const stampPath = path.join(stateDir, 'stamp');
  const lockPath = path.join(stateDir, 'build.lock');
  const writeStamp = (v: string) => { fs.mkdirSync(stateDir, { recursive: true }); fs.writeFileSync(stampPath, v); };
  return { root, srcDir, distMarker, stateDir, stampPath, lockPath, builds, build, writeStamp };
}

describe('ensureDistBuiltOnce', () => {
  it('a stamp matching the sources means no build and no lock', () => {
    const r = makeRoot();
    r.writeStamp(scanSrc(r.srcDir).identity);
    // A lock held by a live process would make any lock attempt wait and time out.
    fs.writeFileSync(r.lockPath, '424242');
    const decision = ensureDistBuiltOnce({ ...r, isAlive: () => true, timeoutMs: 0, sleep: () => {} });
    expect(decision).toBe('fresh');
    expect(r.builds).toHaveLength(0);
  });

  it('a matching stamp with the dist marker gone builds', () => {
    const r = makeRoot({ marker: 'absent' });
    r.writeStamp(scanSrc(r.srcDir).identity);
    expect(ensureDistBuiltOnce(r)).toBe('built');
    expect(r.builds).toHaveLength(1);
  });

  it('a changed source builds, and the new stamp then answers fresh', () => {
    const r = makeRoot({ marker: 'older' });
    r.writeStamp(scanSrc(r.srcDir).identity);
    fs.writeFileSync(path.join(r.srcDir, 'a.ts'), 'export const x = 2;\n');
    expect(ensureDistBuiltOnce(r)).toBe('built');
    expect(fs.readFileSync(r.stampPath, 'utf-8')).toBe(scanSrc(r.srcDir).identity);
    expect(ensureDistBuiltOnce(r)).toBe('fresh');
    expect(r.builds).toHaveLength(1);
    expect(fs.existsSync(r.lockPath)).toBe(false);
  });

  it('no stamp and a dist newer than every source is adopted without a build', () => {
    const r = makeRoot({ marker: 'newer' });
    expect(ensureDistBuiltOnce(r)).toBe('adopted');
    expect(r.builds).toHaveLength(0);
    expect(fs.readFileSync(r.stampPath, 'utf-8')).toBe(scanSrc(r.srcDir).identity);
  });

  it('no stamp and a dist older than a source builds', () => {
    const r = makeRoot({ marker: 'older' });
    expect(ensureDistBuiltOnce(r)).toBe('built');
    expect(r.builds).toHaveLength(1);
  });

  it('a build that died midway is rebuilt, never adopted, even with a new-looking dist', () => {
    const r = makeRoot({ marker: 'newer' });
    r.writeStamp(BUILDING);
    expect(ensureDistBuiltOnce(r)).toBe('built');
    expect(r.builds).toHaveLength(1);
  });

  it('a failed build leaves the stamp saying building, so the next lane rebuilds', () => {
    const r = makeRoot({ marker: 'older' });
    r.writeStamp('an-older-identity');
    expect(() => ensureDistBuiltOnce({ ...r, build: () => { throw new Error('tsc failed'); } })).toThrow('tsc failed');
    expect(fs.readFileSync(r.stampPath, 'utf-8')).toBe(BUILDING);
    expect(fs.existsSync(r.lockPath)).toBe(false);
  });

  it('a second lane waits for the lock, then finds the fresh stamp and does not build', () => {
    const r = makeRoot({ marker: 'older' });
    fs.mkdirSync(r.stateDir, { recursive: true });
    fs.writeFileSync(r.lockPath, '424242'); // the other lane, alive and building
    r.writeStamp(BUILDING);
    let waits = 0;
    const decision = ensureDistBuiltOnce({
      ...r,
      isAlive: () => true,
      sleep: () => {
        waits += 1;
        // The other lane finishes: writes its stamp and releases the lock.
        r.writeStamp(scanSrc(r.srcDir).identity);
        SafeFsExecutor.safeUnlinkSync(r.lockPath, { operation: OP });
      },
    });
    expect(waits).toBe(1);
    expect(decision).toBe('fresh');
    expect(r.builds).toHaveLength(0);
  });
});

describe('withExclusiveLock', () => {
  it('takes over a lock left by a dead process', () => {
    const r = makeRoot();
    fs.mkdirSync(r.stateDir, { recursive: true });
    fs.writeFileSync(r.lockPath, '424242');
    let ran = false;
    withExclusiveLock(r.lockPath, { isAlive: () => false, timeoutMs: 0, sleep: () => {} }, () => {
      ran = true;
      expect(fs.readFileSync(r.lockPath, 'utf-8')).toBe(String(process.pid));
    });
    expect(ran).toBe(true);
    expect(fs.existsSync(r.lockPath)).toBe(false);
  });

  it('fails loudly instead of building beside a live holder past the deadline', () => {
    const r = makeRoot();
    fs.mkdirSync(r.stateDir, { recursive: true });
    fs.writeFileSync(r.lockPath, '424242');
    let ran = false;
    expect(() => withExclusiveLock(r.lockPath, { isAlive: () => true, timeoutMs: 0, sleep: () => {} }, () => { ran = true; }))
      .toThrow(/still held by a live process/);
    expect(ran).toBe(false);
    expect(fs.readFileSync(r.lockPath, 'utf-8')).toBe('424242');
  });

  it('a lock with no pid is stale only once it is over 30 seconds old', () => {
    const r = makeRoot();
    fs.mkdirSync(r.stateDir, { recursive: true });
    fs.writeFileSync(r.lockPath, '');
    expect(() => withExclusiveLock(r.lockPath, { timeoutMs: 0, sleep: () => {} }, () => {})).toThrow(/still held/);
    fs.utimesSync(r.lockPath, OLD, OLD);
    let ran = false;
    withExclusiveLock(r.lockPath, { timeoutMs: 0, sleep: () => {} }, () => { ran = true; });
    expect(ran).toBe(true);
  });
});
