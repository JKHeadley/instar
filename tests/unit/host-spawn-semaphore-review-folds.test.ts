import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  HOLDER_STALE_MS, HostSpawnSemaphore, _resetHostSpawnSemaphoreForTest, getHostSpawnSemaphore, sharedCapEnvOff,
} from '../../src/core/hostSpawnSemaphore.js';

/**
 * docs/specs/host-wide-spawn-cap.md — the second-pass review's folds (PR A of CMT-2076):
 *  1. a heartbeat tick re-appends the holders BEFORE it stamps the re-assert (never admission above the real count);
 *  2. an unreadable ceiling file never fails upward (last known value; floor 4 on a cold start; copied aside, left in place);
 *  3. the lazy getter applies the shared number (a helper/CLI process declares with source `default`);
 *  5. an unreadable caps file is quarantined and self-healed, with the last-known-good max bridging until peers re-declare;
 *  6. release / heartbeatAll / declare never throw on a corrupt holders file;
 *  7. pressure samples: tier change reported, same-tier samples kept at the sampler cadence;
 *  8. refusal counters + debounced audit rows; the env kill switch.
 */

const GiB = 1024 ** 3;
let dir: string;
let holdersPath: string;
let capsPath: string;
let ceilingPath: string;
let t: number;
const alive = new Set<number>();
const audits: Record<string, unknown>[] = [];

function sem(pid: number, cap: number, extra: Record<string, unknown> = {}) {
  alive.add(pid);
  return new HostSpawnSemaphore({
    holdersPath, cap, now: () => t, hostname: () => 'host.local', pidAlive: (p) => alive.has(p), isPathHostLocal: () => true,
    interactivePriority: { enabled: false, ri: 0, rb: 0 },
    sharedCap: { agentId: `agent${pid}`, instarVersion: '1.3.2147', source: 'config', pid, bootId: `boot${pid}xxxxxxxx`, startedAt: t - 1000, totalMemBytes: 128 * GiB, heartbeatMs: 60_000, audit: (r) => audits.push(r), ...extra },
  });
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spawn-folds-'));
  holdersPath = path.join(dir, 'host-spawn-holders.json');
  capsPath = path.join(dir, 'host-spawn-caps.json');
  ceilingPath = path.join(dir, 'host-spawn-ceiling.json');
  t = 1_764_300_000_000;
  alive.clear();
  audits.length = 0;
});
afterEach(() => {
  _resetHostSpawnSemaphoreForTest();
  vi.restoreAllMocks();
  delete process.env['INSTAR_HOST_SPAWN_SHARED_CAP'];
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/host-spawn-semaphore-review-folds.test.ts:cleanup' });
});

describe('1. a heartbeat tick is a real re-assert', () => {
  it('owner A holds 4/4 and only HEARTBEATS after the quarantine: the file carries its four slots again and B stays at the cap', () => {
    const a = sem(100, 4);
    const b = sem(200, 4);
    a.declare(); b.declare();
    for (let i = 0; i < 4; i++) expect(a.acquire(`a-${i}`)).toBe(true);
    fs.writeFileSync(holdersPath, '{ corrupt');
    expect(b.tryAcquire('b-1').reason).toBe('holders-unreadable');
    t += 1;
    expect(b.tryAcquire('b-2').reason).toBe('recount');
    // The 60 s timer fires on A: heartbeatAll(ownGrants()) — the path the first review found admitting 5 against 4.
    t += 60_000;
    a.heartbeatAll(a.ownGrants());
    expect(JSON.parse(fs.readFileSync(holdersPath, 'utf-8')).holders).toHaveLength(4);
    // The window closed on A's re-assert; B now meets a FULL cap, never a fresh empty file.
    expect(b.tryAcquire('b-3')).toEqual({ ok: false, reason: 'cap-full' });
    const live = JSON.parse(fs.readFileSync(holdersPath, 'utf-8')).holders as Array<{ pid: number }>;
    expect(live.filter((h) => h.pid === 100)).toHaveLength(4);
  });

  it('a re-asserted holder keeps the lane it was admitted under', () => {
    const a = new HostSpawnSemaphore({
      holdersPath, cap: 4, now: () => t, hostname: () => 'host.local', pidAlive: () => true, isPathHostLocal: () => true,
      interactivePriority: { enabled: true, ri: 1, rb: 1 },
      sharedCap: { agentId: 'a', instarVersion: '1.3.2147', source: 'config', pid: 100, bootId: 'boot100xxxxxxxx', totalMemBytes: 128 * GiB },
    });
    expect(a.acquire('reply', 'interactive')).toBe(true);
    SafeFsExecutor.safeUnlinkSync(holdersPath, { operation: 'tests/unit/host-spawn-semaphore-review-folds.test.ts:fixture' }); // a deleted file: the next lock entry re-appends
    a.heartbeatAll(a.ownGrants());
    const live = JSON.parse(fs.readFileSync(holdersPath, 'utf-8')).holders as Array<{ id: string; lane?: string }>;
    expect(live).toEqual([expect.objectContaining({ id: 'reply', lane: 'interactive' })]);
  });
});

describe('2. an unreadable operator ceiling never fails upward', () => {
  it('cold start: a present but unreadable ceiling file runs at the FLOOR (4), says so, and is copied aside but left in place', () => {
    fs.writeFileSync(ceilingPath, '{ not json');
    const a = sem(100, 14);
    a.declare();
    const v = a.sharedView()!;
    expect(v.effectiveCap).toBe(4);
    expect(v.ceiling).toBe(4);
    expect(v.ceilingSource).toBe('floor-unreadable');
    expect(v.effectiveCapSource).toBe('ceiling-unreadable');
    expect(v.ceilingUnreadable).toBe(true);
    expect(a.operatorCeiling()).toMatchObject({ operatorCeiling: 4, unreadable: true });
    expect(fs.existsSync(ceilingPath)).toBe(true); // left in place: a rename would read as "no override" for the next cold process
    expect(fs.readdirSync(dir).some((f) => f.startsWith('host-spawn-ceiling.json.corrupt-'))).toBe(true);
    expect(audits.some((r) => r.event === 'spawn-cap-file-quarantined' && r.file === 'ceiling')).toBe(true);
    // A SECOND cold process meets the same file and the same floor.
    const b = sem(200, 14);
    b.declare();
    expect(b.sharedView()!.effectiveCap).toBe(4);
  });

  it('warm: the LAST KNOWN ceiling stays in force when the file turns unreadable; an operator write restores it', () => {
    const a = sem(100, 14);
    a.declare();
    expect(a.setOperatorCeiling(10, { by: 'operator', agentId: 'console' })).toEqual({ ok: true, operatorCeiling: 10 });
    expect(a.sharedView()!.effectiveCap).toBe(10);
    fs.writeFileSync(ceilingPath, 'garbage');
    const v = a.sharedView()!;
    expect(v.effectiveCap).toBe(10); // not 14 (fail upward), not 4 (this process has a last known value)
    expect(v.ceilingUnreadable).toBe(true);
    expect(v.effectiveCapSource).toBe('ceiling-unreadable');
    expect(a.operatorCeiling()).toMatchObject({ operatorCeiling: 10, unreadable: true });
    // An operator clear overwrites the quarantined file (nothing valid to compare against).
    expect(a.setOperatorCeiling(null, { by: 'operator', agentId: 'console' })).toEqual({ ok: true, operatorCeiling: null });
    expect(a.sharedView()!.effectiveCap).toBe(14);
    expect(a.sharedView()!.ceilingUnreadable).toBe(false);
  });

  it('a confirmed-absent file is "no override", and a last-known "no override" stays one', () => {
    const a = sem(100, 14);
    a.declare();
    expect(a.sharedView()!.operatorCeiling).toBeNull();
    fs.writeFileSync(ceilingPath, '{ corrupt');
    expect(a.sharedView()!.effectiveCap).toBe(14);
    expect(a.sharedView()!.ceilingUnreadable).toBe(true);
  });
});

describe('3. the lazy getter applies the shared number', () => {
  it('a process that never ran configure declares with source `default` and enforces the shared cap', () => {
    vi.spyOn(os, 'homedir').mockReturnValue(dir);
    _resetHostSpawnSemaphoreForTest();
    const home = path.join(dir, '.instar');
    fs.mkdirSync(home, { recursive: true });
    // A peer (the server of another agent) declared 14 on this host.
    const peer = new HostSpawnSemaphore({
      holdersPath: path.join(home, 'host-spawn-holders.json'), cap: 14, isPathHostLocal: () => true, pidAlive: () => true,
      sharedCap: { agentId: 'echo', instarVersion: '1.3.2147', source: 'config', pid: process.ppid, bootId: 'peerbootxxxx', totalMemBytes: 128 * GiB },
    });
    peer.declare();
    const lazy = getHostSpawnSemaphore();
    expect(lazy.getOwnCap()).toBe(8);
    expect(lazy.sharedView()).not.toBeNull();
    expect(lazy.sharedView()!.effectiveCap).toBe(14);
    expect(lazy.acquire('helper-1')).toBe(true);
    const rows = JSON.parse(fs.readFileSync(path.join(home, 'host-spawn-caps.json'), 'utf-8')).declarations as Array<{ pid: number; source: string; enforces: string; agentId: string }>;
    const mine = rows.find((r) => r.pid === process.pid)!;
    expect(mine).toMatchObject({ source: 'default', enforces: 'shared' });
    expect(mine.agentId).toMatch(/^[a-z0-9][a-z0-9_.-]{0,63}$/);
    lazy.release('helper-1');
  });

  it('INSTAR_HOST_SPAWN_SHARED_CAP=off is the env kill switch: own value, `own:kill-switch`', () => {
    vi.spyOn(os, 'homedir').mockReturnValue(dir);
    process.env['INSTAR_HOST_SPAWN_SHARED_CAP'] = 'off';
    expect(sharedCapEnvOff()).toBe(true);
    _resetHostSpawnSemaphoreForTest();
    const lazy = getHostSpawnSemaphore();
    expect(lazy.sharedView()!.effectiveCapSource).toBe('own:kill-switch');
    expect(lazy.sharedView()!.effectiveCap).toBe(8);
  });
});

describe('5. an unreadable caps file is quarantined and self-healed; last-known-good bridges the heal', () => {
  it('heals with the own row only, keeps the peers\' max for two heartbeats, then follows the file', () => {
    const a = sem(100, 14);
    const b = sem(200, 8);
    a.declare(); b.declare();
    expect(b.sharedView()!.effectiveCap).toBe(14);
    fs.writeFileSync(capsPath, '{ corrupt caps');
    t += 1000;
    b.declare(); // lock held: quarantine + heal
    expect(fs.readdirSync(dir).some((f) => f.startsWith('host-spawn-caps.json.corrupt-'))).toBe(true);
    expect(audits.some((r) => r.event === 'spawn-cap-file-quarantined' && r.file === 'caps')).toBe(true);
    const rows = JSON.parse(fs.readFileSync(capsPath, 'utf-8')).declarations as Array<{ pid: number }>;
    expect(rows.map((r) => r.pid)).toEqual([200]); // own row only
    // The bridge: A has not re-declared yet, but the host's number does not fall to B's 8.
    expect(b.sharedView()!.effectiveCap).toBe(14);
    expect(b.sharedView()!.effectiveCapSource).toBe('last-known-good');
    expect(b.tryAcquire('b-1')).toEqual({ ok: true });
    // A's next heartbeat re-declares: the file carries 14 again, no bridge needed.
    a.heartbeatAll(a.ownGrants());
    expect(b.sharedView()!.effectiveCapSource).toBe('declarations');
    expect(b.sharedView()!.effectiveCap).toBe(14);
  });

  it('after the bridge window with no peer re-declaration, the file alone counts (own value)', () => {
    const a = sem(100, 14);
    const b = sem(200, 8);
    a.declare(); b.declare();
    expect(b.sharedView()!.effectiveCap).toBe(14);
    fs.writeFileSync(capsPath, 'garbage');
    b.declare();
    t += 2 * 60_000 + 1;
    alive.delete(100); // A really is gone
    expect(b.sharedView()!.effectiveCap).toBe(8);
    expect(b.sharedView()!.effectiveCapSource).toBe('declarations');
  });
});

describe('6. no throw on a corrupt holders file from release / heartbeatAll / declare', () => {
  it('each quarantines and returns; the next acquire is the recount barrier', () => {
    const a = sem(100, 4);
    a.declare();
    expect(a.acquire('a-0')).toBe(true);
    fs.writeFileSync(holdersPath, '{ corrupt');
    expect(() => a.release('a-0')).not.toThrow();
    fs.writeFileSync(holdersPath, '{ corrupt');
    expect(() => a.heartbeatAll(a.ownGrants())).not.toThrow();
    fs.writeFileSync(holdersPath, '{ corrupt');
    expect(() => a.declare()).not.toThrow();
    expect(audits.filter((r) => r.event === 'spawn-cap-file-quarantined' && r.file === 'holders').length).toBeGreaterThanOrEqual(1);
  });
});

describe('7. pressure samples', () => {
  it('reports a tier change (so the caller pushes the row at once) and keeps same-tier samples at the sampler cadence', () => {
    const a = sem(100, 8);
    expect(a.notePressureSample('normal')).toBe(false); // first sample: nothing to compare
    t += 15_000;
    expect(a.notePressureSample('normal')).toBe(false);
    t += 15_000;
    expect(a.notePressureSample('warn')).toBe(true); // tier changed
    t += 14_000; // sampler jitter below 15 s
    expect(a.notePressureSample('warn')).toBe(false); // kept (returned false = no tier change), not dropped
    t += 14_000;
    a.notePressureSample('warn');
    a.declare();
    const row = (JSON.parse(fs.readFileSync(capsPath, 'utf-8')).declarations as Array<{ pressure?: Array<{ tier: string }> }>)[0];
    expect(row.pressure!.filter((p) => p.tier === 'warn').length).toBeGreaterThanOrEqual(3); // the 2-of-3 quorum has its samples
    expect(a.sharedView()!.pressureTier).toBe('warn');
  });
});

describe('8. refusals are counted and audited (debounced)', () => {
  it('counts by lane and reason; one audit row per key per 60 s', () => {
    const a = sem(100, 2);
    const b = sem(200, 2);
    a.declare(); b.declare();
    expect(a.acquire('a-0')).toBe(true);
    expect(a.acquire('a-1')).toBe(true);
    for (let i = 0; i < 5; i++) expect(b.tryAcquire(`b-${i}`).reason).toBe('cap-full');
    expect(b.refusedCounts()).toEqual({ 'background:cap-full': 5 });
    expect(audits.filter((r) => r.event === 'spawn-cap-refused').length).toBe(1);
    t += 60_000;
    expect(b.tryAcquire('b-x', 'interactive').reason).toBe('cap-full');
    expect(b.refusedCounts()).toEqual({ 'background:cap-full': 5, 'interactive:cap-full': 1 });
    expect(audits.filter((r) => r.event === 'spawn-cap-refused').length).toBe(2);
  });
});

describe('dead participant settle rule (spec D1.1)', () => {
  it('a dead participant\'s charge stays until the holders stale bound since its last heartbeat', () => {
    const a = sem(100, 2);
    const b = sem(200, 2);
    a.declare(); b.declare();
    expect(a.acquire('a-0')).toBe(true);
    fs.writeFileSync(holdersPath, 'garbage');
    expect(b.tryAcquire('b-1').reason).toBe('holders-unreadable');
    t += 1;
    alive.delete(100);
    expect(b.tryAcquire('b-2').reason).toBe('recount');
    t += HOLDER_STALE_MS;
    expect(b.tryAcquire('b-3')).toEqual({ ok: true });
  });
});

describe('round 2 folds', () => {
  it('1b. the owner\'s next lock entry is an ACQUIRE: its lost holders are written before the recount refusal, never admitting above the cap', () => {
    const a = sem(100, 4);
    const b = sem(200, 4);
    a.declare(); b.declare();
    for (let i = 0; i < 4; i++) expect(a.acquire(`a-${i}`)).toBe(true);
    fs.writeFileSync(holdersPath, '{ corrupt');
    expect(b.tryAcquire('b-1').reason).toBe('holders-unreadable'); // marker written; B has not stamped
    t += 1;
    // A's next entry is an acquire: refused `recount` (B not yet re-asserted) BUT the file carries A's four again.
    expect(a.tryAcquire('a-more').reason).toBe('recount');
    expect(JSON.parse(fs.readFileSync(holdersPath, 'utf-8')).holders).toHaveLength(4);
    // B's next entry re-asserts (nothing to add), closes the window, and meets a FULL cap.
    expect(b.tryAcquire('b-2')).toEqual({ ok: false, reason: 'cap-full' });
    expect(b.tryAcquire('b-3')).toEqual({ ok: false, reason: 'cap-full' });
    expect(JSON.parse(fs.readFileSync(holdersPath, 'utf-8')).holders).toHaveLength(4);
  });

  it('2. the kill switch holds in the unreadable-caps branch: own value, `own:kill-switch`, never the last-known-good max', () => {
    const a = sem(100, 14);
    const k = sem(200, 6, { enforces: 'own' });
    a.declare(); k.declare();
    expect(k.sharedView()).toMatchObject({ effectiveCap: 6, effectiveCapSource: 'own:kill-switch' });
    fs.writeFileSync(capsPath, '{ corrupt');
    const v = k.sharedView()!; // lock-free: unreadable path, no heal
    expect(v.effectiveCap).toBe(6);
    expect(v.effectiveCapSource).toBe('own:kill-switch');
  });

  it('3. a failed caps heal backs off 1 / 2 / 4 minutes instead of retrying on every acquire', () => {
    const a = sem(100, 8);
    a.declare();
    // Make the caps path a DIRECTORY: readFileSync throws EISDIR (unreadable), rename onto a non-empty dir fails.
    SafeFsExecutor.safeUnlinkSync(capsPath, { operation: 'tests/unit/host-spawn-semaphore-review-folds.test.ts:fixture' });
    fs.mkdirSync(capsPath);
    fs.writeFileSync(path.join(capsPath, 'x'), 'x');
    const renames: number[] = [];
    const orig = fs.renameSync;
    const spy = vi.spyOn(fs, 'renameSync').mockImplementation((from: fs.PathLike, to: fs.PathLike) => {
      if (String(from) === capsPath) { renames.push(t); const e = new Error('EPERM') as NodeJS.ErrnoException; e.code = 'EPERM'; throw e; }
      return orig(from, to);
    });
    try {
      for (let i = 0; i < 5; i++) { a.tryAcquire(`x-${i}`); t += 1000; } // five acquires in five seconds: ONE heal attempt
      expect(renames).toHaveLength(1);
      t += 60_000; a.tryAcquire('y'); // after 1 min: second attempt
      expect(renames).toHaveLength(2);
      t += 60_000; a.tryAcquire('y2'); // 1 min later: still inside the 2-min backoff
      expect(renames).toHaveLength(2);
      t += 60_000; a.tryAcquire('y3'); // 2 min after the second: third attempt
      expect(renames).toHaveLength(3);
      expect(audits.some((r) => r.event === 'spawn-cap-declarations-heal-failed')).toBe(true);
      expect(a.sharedView()!.effectiveCapSource).toMatch(/last-known-good|own:unreadable/);
    } finally {
      spy.mockRestore();
    }
  });

  it('4. a fresh marker written over an unreadable marker file lists this process, so it never closes on an empty participant list', () => {
    const a = sem(100, 2);
    const b = sem(200, 2);
    a.declare(); b.declare();
    expect(a.acquire('a-0')).toBe(true);
    fs.writeFileSync(holdersPath, '{ corrupt');
    expect(b.tryAcquire('b-1').reason).toBe('holders-unreadable');
    const markerPath = path.join(dir, 'host-spawn-recount.json');
    fs.writeFileSync(markerPath, 'not json');
    // Drop B's own row from the caps file: the rows alone would name only A as a participant.
    const caps = JSON.parse(fs.readFileSync(capsPath, 'utf-8'));
    caps.declarations = caps.declarations.filter((r: { pid: number }) => r.pid !== 200);
    fs.writeFileSync(capsPath, JSON.stringify(caps));
    t += 1;
    // B meets the unreadable marker, rewrites it fresh WITH itself as a participant, and is still refused:
    // it just re-asserted, but A (which really holds a slot) has not.
    expect(b.tryAcquire('b-2').reason).toBe('recount');
    const m = JSON.parse(fs.readFileSync(markerPath, 'utf-8'));
    expect(m.participants.map((p: { pid: number }) => p.pid).sort()).toEqual([100, 200]);
    // B's row was stamped in the same millisecond the fresh window opened (strict `>`), so B re-asserts once
    // more a moment later; then A's entry re-asserts its slot, the window closes, and B meets a full cap.
    t += 1;
    expect(b.tryAcquire('b-2b').reason).toBe('recount');
    t += 1;
    expect(a.tryAcquire('a-1')).toEqual({ ok: true }); // A's second slot of cap 2: its first was re-asserted, never lost
    expect(fs.existsSync(markerPath)).toBe(false);
    expect(JSON.parse(fs.readFileSync(holdersPath, 'utf-8')).holders).toHaveLength(2);
    expect(b.tryAcquire('b-3')).toEqual({ ok: false, reason: 'cap-full' });
  });
});
