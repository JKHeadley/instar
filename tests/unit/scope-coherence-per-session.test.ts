/**
 * Unit — scope-coherence counter per session (docs/specs/scope-coherence-per-session.md).
 *
 * The rules module (key rule, id contract, machine resolver, pure step), the
 * server store (reset, detail, summary, the hourly sweep and retired-peer
 * removal) and the per-session migration.
 * Credit: outside pull request #133 (brianjones).
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  SCOPE_COHERENCE_LIMITS as L,
  applyToolEvent,
  isValidSessionId,
  resolveMachineDir,
  resolveSessionId,
  sessionKey,
  type CollectorState,
} from '../../src/core/scopeCoherenceRules.js';
import { ScopeCoherenceStore, writeJsonAtomic } from '../../src/core/ScopeCoherenceStore.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { BOUNDARY_IDS } from '../fixtures/scopeCoherenceBoundaryIds.js';


let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-ps-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/scope-coherence-per-session.test.ts:afterEach' }); });

function setMtime(f: string, msAgo: number): void {
  const t = new Date(Date.now() - msAgo);
  fs.utimesSync(f, t, t);
}

describe('rules: key rule and id contract', () => {
  it('the hook session_id wins over INSTAR_SESSION_ID; the fallback applies only without it', () => {
    expect(resolveSessionId('child', 'parent')).toBe('child');
    expect(resolveSessionId(undefined, 'parent')).toBe('parent');
    expect(resolveSessionId('', 'parent')).toBe('parent');
    expect(resolveSessionId(undefined, '')).toBeNull();
  });

  it('measures the id in UTF-8 bytes: 1,024 is tracked, 1,025 is not', () => {
    expect(Buffer.byteLength(BOUNDARY_IDS.emoji1024, 'utf8')).toBe(1024);
    expect(isValidSessionId(BOUNDARY_IDS.emoji1024)).toBe(true);
    expect(isValidSessionId(BOUNDARY_IDS.over)).toBe(false);
    expect(resolveSessionId(BOUNDARY_IDS.over, undefined)).toBeNull();
  });

  it('the key is the first 32 hex of SHA-256 over the UTF-8 bytes', () => {
    const expected = crypto.createHash('sha256').update(Buffer.from(BOUNDARY_IDS.mixed, 'utf8')).digest('hex').slice(0, 32);
    expect(sessionKey(BOUNDARY_IDS.mixed)).toBe(expected);
    expect(sessionKey('../../etc/passwd')).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe('rules: machine directory resolver', () => {
  it('missing identity -> local', () => {
    expect(resolveMachineDir(dir)).toEqual({ resolver: 'local', machine: 'local' });
  });
  it('valid id -> its own directory', () => {
    fs.mkdirSync(path.join(dir, 'machine'));
    fs.writeFileSync(path.join(dir, 'machine', 'identity.json'), JSON.stringify({ machineId: 'm_0123456789abcdef0123456789abcdef' }));
    expect(resolveMachineDir(dir)).toEqual({ resolver: 'ok', machine: 'm_0123456789abcdef0123456789abcdef' });
  });
  it.each([['../x'], ['local'], [''], ['a/b']])('id %j is invalid -> skip', (id) => {
    fs.mkdirSync(path.join(dir, 'machine'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'machine', 'identity.json'), JSON.stringify({ machineId: id }));
    expect(resolveMachineDir(dir)).toEqual({ resolver: 'id-invalid', machine: null });
  });
  it('unreadable identity -> skip', () => {
    fs.mkdirSync(path.join(dir, 'machine'));
    fs.writeFileSync(path.join(dir, 'machine', 'identity.json'), 'not json');
    expect(resolveMachineDir(dir).machine).toBeNull();
  });
});

describe('rules: pure step', () => {
  const now = '2026-11-29T12:00:00.000Z';
  it('a non-document read with no file writes nothing; a document read with no file writes nothing', () => {
    expect(applyToolEvent(null, 'Read', { file_path: 'src/a.ts' }, now)).toEqual({ state: null, changed: false });
    expect(applyToolEvent(null, 'Read', { file_path: 'docs/x.md' }, now)).toEqual({ state: null, changed: false });
  });
  it('an ordinary read with a file does not change it; a document read does', () => {
    const s = applyToolEvent(null, 'Edit', {}, now).state as CollectorState;
    expect(applyToolEvent(s, 'Read', { file_path: 'src/a.ts' }, now).changed).toBe(false);
    expect(applyToolEvent(s, 'Read', { file_path: 'docs/x.md' }, now).changed).toBe(true);
  });
  it('caps stored paths at 512 characters and trims files over 4 KB', () => {
    let s = applyToolEvent(null, 'Edit', {}, now).state as CollectorState;
    const long = 'docs/' + 'p'.repeat(2000);
    s = applyToolEvent(s, 'Read', { file_path: long }, now).state as CollectorState;
    expect(s.sessionDocsRead[0].length).toBe(L.maxPathChars);
    for (let i = 0; i < 20; i++) s = applyToolEvent(s, 'Read', { file_path: `docs/${i}-${'q'.repeat(480)}` }, now).state as CollectorState;
    expect(Buffer.byteLength(JSON.stringify(s, null, 2), 'utf8')).toBeLessThanOrEqual(L.maxFileBytes);
  });
});

describe('store: atomic writes', () => {
  it('two overlapping writes use separate temporary files and leave a valid file', () => {
    const f = path.join(dir, 'x.json');
    writeJsonAtomic(f, { a: 1 });
    writeJsonAtomic(f, { a: 2 });
    expect(JSON.parse(fs.readFileSync(f, 'utf-8'))).toEqual({ a: 2 });
    expect(fs.readdirSync(dir).filter(n => n.includes('.tmp-'))).toEqual([]);
  });
});

describe('store: sweep', () => {
  const k = (n: number) => sessionKey(`s${n}`);
  let store: ScopeCoherenceStore;
  let local: string;
  const logs: string[] = [];
  beforeEach(() => {
    store = new ScopeCoherenceStore({ instarDir: dir, log: (m) => logs.push(m) });
    local = path.join(dir, 'state', 'scope-coherence', 'local');
    fs.mkdirSync(local, { recursive: true });
  });
  const put = (name: string, msAgo: number, body: object = { version: 2, implementationDepth: 1, lastActivity: new Date().toISOString() }) => {
    const f = path.join(local, name);
    fs.writeFileSync(f, JSON.stringify(body));
    setMtime(f, msAgo);
    return f;
  };

  it('removes sessions idle 48 hours as a unit (both files), and keeps fresh ones', async () => {
    const oldC = put(`${k(1)}.json`, 49 * 3600e3);
    const oldK = put(`${k(1)}.checkpoint.json`, 49 * 3600e3);
    const fresh = put(`${k(2)}.json`, 60e3);
    await store.sweep();
    expect(fs.existsSync(oldC)).toBe(false);
    expect(fs.existsSync(oldK)).toBe(false);
    expect(fs.existsSync(fresh)).toBe(true);
  });

  it('a session is aged by the newer of its two files (a recent checkpoint keeps it)', async () => {
    const c = put(`${k(3)}.json`, 49 * 3600e3);
    put(`${k(3)}.checkpoint.json`, 60e3);
    await store.sweep();
    expect(fs.existsSync(c)).toBe(true);
  });

  it('ignores a future lastActivity inside the file (ages by modification time)', async () => {
    const c = put(`${k(4)}.json`, 49 * 3600e3, { version: 2, implementationDepth: 1, lastActivity: '2099-01-01T00:00:00Z' });
    await store.sweep();
    expect(fs.existsSync(c)).toBe(false);
  });

  it('removes temporary files of both kinds older than an hour', async () => {
    const t1 = put(`${k(5)}.json.tmp-1-abc`, 2 * 3600e3);
    const t2 = put(`${k(5)}.checkpoint.json.tmp-1-abc`, 2 * 3600e3);
    const young = put(`${k(6)}.json.tmp-1-abc`, 60e3);
    await store.sweep();
    expect(fs.existsSync(t1)).toBe(false);
    expect(fs.existsSync(t2)).toBe(false);
    expect(fs.existsSync(young)).toBe(true);
  });

  it('removes an orphan checkpoint older than an hour (an interrupted eviction finishes)', async () => {
    const orphan = put(`${k(7)}.checkpoint.json`, 2 * 3600e3);
    await store.sweep();
    expect(fs.existsSync(orphan)).toBe(false);
  });

  it('keeps the checkpoint when the collector deletion fails', async () => {
    put(`${k(8)}.json`, 49 * 3600e3);
    const cp = put(`${k(8)}.checkpoint.json`, 49 * 3600e3);
    const orig = SafeFsExecutor.safeUnlinkSync;
    (SafeFsExecutor as unknown as { safeUnlinkSync: typeof orig }).safeUnlinkSync = (t, o) => {
      if (t.endsWith(`${k(8)}.json`)) throw Object.assign(new Error('EACCES'), { code: 'EACCES' });
      return orig(t, o);
    };
    try { await store.sweep(); } finally { (SafeFsExecutor as unknown as { safeUnlinkSync: typeof orig }).safeUnlinkSync = orig; }
    expect(fs.existsSync(cp)).toBe(true);
    expect(store.counters.sweepErrors).toBeGreaterThan(0);
  });

  it('never deletes a file outside the name filter, and skips symlinks', async () => {
    const other = put('notes.txt', 49 * 3600e3);
    const target = path.join(dir, 'outside.json');
    fs.writeFileSync(target, '{}');
    fs.symlinkSync(target, path.join(local, `${k(9)}.json`));
    await store.sweep();
    expect(fs.existsSync(other)).toBe(true);
    expect(fs.existsSync(target)).toBe(true);
  });

  it('evicts the oldest beyond 1,000 sessions, and the record route then refuses a new session at the cap', async () => {
    for (let i = 0; i < L.sessionCap + 2; i++) put(`${k(1000 + i)}.json`, (L.sessionCap + 2 - i) * 1000);
    await store.sweep();
    expect(fs.readdirSync(local).filter(n => n.endsWith('.json')).length).toBe(L.sessionCap);
    const { ScopeCoherenceTracker } = await import('../../src/core/ScopeCoherenceTracker.js');
    const tracker = new ScopeCoherenceTracker({ baseDir: dir }, undefined, { store });
    expect(tracker.recordAction('brand-new', 'Edit', {})).toEqual({ ok: false, reason: 'session-cap' });
  });

  it('a second sweep while one is running is skipped (no overlap)', async () => {
    const first = store.sweep();
    expect(await store.sweep()).toBe(false);
    await first;
  });
});

describe('store: the hourly sweep timer', () => {
  afterEach(() => { vi.useRealTimers(); delete process.env.INSTAR_SCOPE_SWEEP_UNDER_TEST; });

  it('under the test runner, start() does nothing unless a test opts in; with no state dir it never starts', () => {
    vi.useFakeTimers();
    const store = new ScopeCoherenceStore({ instarDir: dir, log: () => {} });
    const spy = vi.spyOn(store, 'sweep').mockResolvedValue(true);
    store.start();
    vi.advanceTimersByTime(2 * L.sweepIntervalMs);
    expect(spy).not.toHaveBeenCalled();
    process.env.INSTAR_SCOPE_SWEEP_UNDER_TEST = '1';
    const noDir = new ScopeCoherenceStore({ instarDir: '', log: () => {} });
    const spy2 = vi.spyOn(noDir, 'sweep').mockResolvedValue(true);
    noDir.start();
    vi.advanceTimersByTime(2 * L.sweepIntervalMs);
    expect(spy2).not.toHaveBeenCalled();
  });

  it('fires once at start and then every hour with no request at all, and stop() ends it', () => {
    vi.useFakeTimers();
    process.env.INSTAR_SCOPE_SWEEP_UNDER_TEST = '1';
    const store = new ScopeCoherenceStore({ instarDir: dir, log: () => {} });
    const spy = vi.spyOn(store, 'sweep').mockResolvedValue(true);
    store.start();
    expect(spy).toHaveBeenCalledTimes(1); // start-up sweep
    vi.advanceTimersByTime(L.sweepIntervalMs - 1);
    expect(spy).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(spy).toHaveBeenCalledTimes(2); // first hourly tick
    vi.advanceTimersByTime(L.sweepIntervalMs);
    expect(spy).toHaveBeenCalledTimes(3);
    store.stop();
    vi.advanceTimersByTime(3 * L.sweepIntervalMs);
    expect(spy).toHaveBeenCalledTimes(3);
  });

  it('counts an eviction only when the sweep really removed a collector file', async () => {
    const local = path.join(dir, 'state', 'scope-coherence', 'local');
    fs.mkdirSync(local, { recursive: true });
    const orphan = path.join(local, `${sessionKey('orphan')}.checkpoint.json`);
    fs.writeFileSync(orphan, '{}');
    setMtime(orphan, 2 * 3600e3);
    const old = path.join(local, `${sessionKey('old')}.json`);
    fs.writeFileSync(old, '{}');
    setMtime(old, 49 * 3600e3);
    const store = new ScopeCoherenceStore({ instarDir: dir, log: () => {} });
    await store.sweep();
    expect(fs.existsSync(orphan)).toBe(false);
    expect(fs.existsSync(old)).toBe(false);
    expect(store.counters.evictions).toBe(1); // the orphan checkpoint is cleanup, not an eviction
  });
});

describe('store: peer directories', () => {
  const SELF = 'm_' + 'a'.repeat(32);
  const PEER = 'm_' + 'b'.repeat(32);
  let store: ScopeCoherenceStore;
  let peerDir: string;
  const writeRegistry = (machines: Record<string, object> | null, raw?: string) => {
    fs.mkdirSync(path.join(dir, 'machines'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'machines', 'registry.json'), raw ?? JSON.stringify({ version: 1, machines }));
  };
  beforeEach(() => {
    fs.mkdirSync(path.join(dir, 'machine'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'machine', 'identity.json'), JSON.stringify({ machineId: SELF }));
    store = new ScopeCoherenceStore({ instarDir: dir, log: () => {} });
    peerDir = path.join(dir, 'state', 'scope-coherence', PEER);
    fs.mkdirSync(peerDir, { recursive: true });
    const f = path.join(peerDir, `${sessionKey('p')}.json`);
    fs.writeFileSync(f, '{}');
    setMtime(f, 8 * 24 * 3600e3);
  });

  it('is never swept by age while the peer is active, even after 8 days', async () => {
    writeRegistry({ [SELF]: { status: 'active' }, [PEER]: { status: 'active' } });
    await store.sweep();
    expect(fs.readdirSync(peerDir).length).toBe(1);
  });

  it('is removed once the registry marks the peer revoked and its files are 7 days idle', async () => {
    writeRegistry({ [SELF]: { status: 'active' }, [PEER]: { status: 'revoked', revokedAt: '2026-11-01T00:00:00Z' } });
    await store.sweep();
    expect(fs.existsSync(peerDir)).toBe(false);
  });

  it.each([
    ['missing registry', null, undefined],
    ['corrupt registry', null, '{bad'],
    ['empty registry', {}, undefined],
  ])('%s removes nothing', async (_label, machines, raw) => {
    if (machines !== null || raw !== undefined) writeRegistry(machines as Record<string, object>, raw);
    await store.sweep();
    expect(fs.existsSync(peerDir)).toBe(true);
  });

  it('an absent peer entry removes nothing', async () => {
    writeRegistry({ [SELF]: { status: 'active' } });
    await store.sweep();
    expect(fs.existsSync(peerDir)).toBe(true);
  });

  it('a stale registry still showing a rejoined peer revoked deletes nothing while the peer keeps writing', async () => {
    writeRegistry({ [SELF]: { status: 'active' }, [PEER]: { status: 'revoked', revokedAt: '2026-11-01T00:00:00Z' } });
    fs.writeFileSync(path.join(peerDir, `${sessionKey('q')}.json`), '{}'); // fresh write
    await store.sweep();
    await store.sweep();
    expect(fs.readdirSync(peerDir).length).toBe(2);
  });

  it('a retired peer directory holding a foreign file is kept with a skip reason, without a failed delete', async () => {
    writeRegistry({ [SELF]: { status: 'active' }, [PEER]: { status: 'revoked', revokedAt: '2026-11-01T00:00:00Z' } });
    const foreign = path.join(peerDir, 'keep-me.txt');
    fs.writeFileSync(foreign, 'x');
    setMtime(foreign, 8 * 24 * 3600e3);
    await store.sweep();
    expect(fs.existsSync(foreign)).toBe(true);
    expect(store.counters.skipReasons['kept: holds other files']).toBe(1);
    expect(store.counters.sweepErrors).toBe(0);
  });

  it('a leftover local/ is swept by age only after pairing, never read for counts', async () => {
    writeRegistry({ [SELF]: { status: 'active' } });
    const localDir = path.join(dir, 'state', 'scope-coherence', 'local');
    fs.mkdirSync(localDir, { recursive: true });
    const fresh = path.join(localDir, `${sessionKey('old-local')}.json`);
    fs.writeFileSync(fresh, JSON.stringify({ version: 2, implementationDepth: 30, lastActivity: new Date().toISOString() }));
    expect(store.detail(store.resolve().machine, 'old-local').exists).toBe(false);
    setMtime(fresh, 49 * 3600e3);
    await store.sweep();
    expect(fs.existsSync(fresh)).toBe(false);
  });
});

describe('migration: migrateScopeCoherencePerSession', () => {
  const run = () => {
    const m = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4040, hasTelegram: false, projectName: 'scope-mig' });
    const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
    m.migrateScopeCoherencePerSession(result);
    return result;
  };
  const stateRoot = () => path.join(dir, '.instar', 'state');

  it('moves the legacy flat file aside, resets its modification time, and creates the root', () => {
    fs.mkdirSync(stateRoot(), { recursive: true });
    const shared = path.join(stateRoot(), 'scope-coherence.json');
    fs.writeFileSync(shared, JSON.stringify({ implementationDepth: 40 }));
    setMtime(shared, 30 * 24 * 3600e3);
    const r = run();
    expect(r.errors).toEqual([]);
    const legacy = path.join(stateRoot(), 'scope-coherence.legacy-v1.json');
    expect(fs.existsSync(shared)).toBe(false);
    expect(fs.existsSync(legacy)).toBe(true);
    expect(Date.now() - fs.statSync(legacy).mtimeMs).toBeLessThan(60_000);
    expect(fs.existsSync(path.join(stateRoot(), 'scope-coherence'))).toBe(true);
  });

  it('when both exist, removes the newer shared file and keeps the legacy copy', () => {
    fs.mkdirSync(stateRoot(), { recursive: true });
    fs.writeFileSync(path.join(stateRoot(), 'scope-coherence.legacy-v1.json'), '{"keep":true}');
    fs.writeFileSync(path.join(stateRoot(), 'scope-coherence.json'), '{"new":true}');
    run();
    expect(fs.existsSync(path.join(stateRoot(), 'scope-coherence.json'))).toBe(false);
    expect(JSON.parse(fs.readFileSync(path.join(stateRoot(), 'scope-coherence.legacy-v1.json'), 'utf-8'))).toEqual({ keep: true });
  });

  it('a second run changes nothing', () => {
    fs.mkdirSync(stateRoot(), { recursive: true });
    fs.writeFileSync(path.join(stateRoot(), 'scope-coherence.json'), '{}');
    run();
    const second = run();
    expect(second.upgraded).toEqual([]);
    expect(second.errors).toEqual([]);
  });

  it('writes a move record with the move, and removes the legacy copy (and record) once it is older than 7 days', () => {
    fs.mkdirSync(stateRoot(), { recursive: true });
    fs.writeFileSync(path.join(stateRoot(), 'scope-coherence.json'), '{}');
    run();
    const legacy = path.join(stateRoot(), 'scope-coherence.legacy-v1.json');
    const record = path.join(stateRoot(), 'scope-coherence.legacy-v1.moved.json');
    expect(fs.existsSync(record)).toBe(true);
    setMtime(legacy, 8 * 24 * 3600e3);
    run();
    expect(fs.existsSync(legacy)).toBe(false);
    expect(fs.existsSync(record)).toBe(false);
  });

  it('an old legacy copy with no move record gets its clock restarted, not deleted', () => {
    fs.mkdirSync(stateRoot(), { recursive: true });
    const legacy = path.join(stateRoot(), 'scope-coherence.legacy-v1.json');
    fs.writeFileSync(legacy, '{"kept":true}');
    setMtime(legacy, 30 * 24 * 3600e3);
    const r = run();
    expect(r.errors).toEqual([]);
    expect(fs.existsSync(legacy)).toBe(true);
    expect(Date.now() - fs.statSync(legacy).mtimeMs).toBeLessThan(60_000);
    expect(fs.existsSync(path.join(stateRoot(), 'scope-coherence.legacy-v1.moved.json'))).toBe(true);
    expect(run().upgraded).toEqual([]); // and the next run leaves it alone
  });
});
