import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { HostSpawnSemaphore, type SharedCapDeps } from '../../src/core/hostSpawnSemaphore.js';

/**
 * docs/specs/host-wide-spawn-cap.md D1 — two processes on one host, one holders file, one
 * caps file. "Process" here = one HostSpawnSemaphore with its own pid/bootId; pid liveness is
 * injected so a dead peer can be simulated.
 */

const GiB = 1024 ** 3;
let dir: string;
let holdersPath: string;
let t: number;
const alive = new Set<number>();
const audits: Record<string, unknown>[] = [];

function sem(over: { pid: number; cap: number; source?: SharedCapDeps['source']; ri?: number; rb?: number; enabled?: boolean; agentId?: string; totalMem?: number; pressureRead?: () => 'normal' | 'warn' | 'critical' | null; enforces?: 'shared' | 'own'; bootId?: string }) {
  alive.add(over.pid);
  return new HostSpawnSemaphore({
    holdersPath, cap: over.cap, now: () => t, hostname: () => 'host.local',
    pidAlive: (pid) => alive.has(pid), isPathHostLocal: () => true,
    interactivePriority: over.enabled === false ? { enabled: false, ri: 0, rb: 0 } : { enabled: true, ri: over.ri ?? 2, rb: over.rb ?? 2 },
    sharedCap: {
      agentId: over.agentId ?? `agent${over.pid}`, instarVersion: '1.3.2147', source: over.source ?? 'config', enforces: over.enforces,
      pid: over.pid, bootId: over.bootId ?? `boot${over.pid}xxxxxxxx`, startedAt: t - 1000, totalMemBytes: over.totalMem ?? 128 * GiB,
      heartbeatMs: 60_000, reserveShare: 0.5, pressureRead: over.pressureRead, audit: (row) => audits.push(row),
    },
  });
}

/** Fill `n` background slots on `s` under ids prefixed `p`. */
function fill(s: HostSpawnSemaphore, p: string, n: number): number {
  let ok = 0;
  for (let i = 0; i < n; i++) if (s.acquire(`${p}-${i}`, 'background')) ok++;
  return ok;
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spawn-shared-'));
  holdersPath = path.join(dir, 'host-spawn-holders.json');
  t = 1_764_300_000_000;
  alive.clear();
  audits.length = 0;
});
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/host-spawn-semaphore-shared-cap.test.ts:cleanup' }); });

describe('HostSpawnSemaphore — shared cap (D1)', () => {
  it('the incident: a cap-8 process beside a cap-14 process sees 14, and the 9th slot is admitted', () => {
    const luna = sem({ pid: 100, cap: 8 });
    const echo = sem({ pid: 200, cap: 14 });
    echo.declare();
    luna.declare();
    expect(fill(echo, 'e', 8)).toBe(8); // echo holds 8 → luna alone would be at its own cap
    expect(luna.getCap()).toBe(14);
    expect(luna.acquire('luna-reply', 'interactive')).toBe(true);
    expect(luna.status().shared?.effectiveCap).toBe(14);
    expect(luna.status().shared?.setBy).toEqual({ agentId: 'agent200', pid: 200 });
  });

  it('declares on the first ADMITTED acquire, never on a refusal', () => {
    const a = sem({ pid: 100, cap: 2, enabled: false }); // reservation off: both slots are background
    const capsPath = path.join(dir, 'host-spawn-caps.json');
    expect(fs.existsSync(capsPath)).toBe(false);
    expect(fill(a, 'a', 2)).toBe(2);
    expect(fs.existsSync(capsPath)).toBe(true);
    const rows = JSON.parse(fs.readFileSync(capsPath, 'utf-8')).declarations;
    expect(rows).toHaveLength(1);
    // Declared at the FIRST admit (one holder then); the timer refreshes `liveHolders`.
    expect(rows[0]).toMatchObject({ pid: 100, cap: 2, source: 'config', enforces: 'shared', liveHolders: 1 });
    a.heartbeatAll(a.ownGrants());
    expect(JSON.parse(fs.readFileSync(capsPath, 'utf-8')).declarations[0].liveHolders).toBe(2);
    const before = fs.statSync(capsPath).mtimeMs;
    t += 5;
    expect(a.acquire('a-refused')).toBe(false); // full: no caps write
    expect(fs.statSync(capsPath).mtimeMs).toBe(before);
  });

  it('a default-source helper never sets the number: configured 3 + default 8 → 3', () => {
    const tuned = sem({ pid: 100, cap: 3, enabled: false });
    const helper = sem({ pid: 200, cap: 8, source: 'default', enabled: false });
    tuned.declare();
    helper.declare();
    expect(helper.getCap()).toBe(3);
    expect(fill(helper, 'h', 8)).toBe(3);
    expect(tuned.acquire('t-1')).toBe(false);
    expect(tuned.tryAcquire('t-1').reason).toBe('cap-full');
  });

  it('the ceiling bounds the max: a 140 request on a 16 GB host counts as 20, request visible', () => {
    const big = sem({ pid: 100, cap: 140, totalMem: 16 * GiB });
    const small = sem({ pid: 200, cap: 8, totalMem: 16 * GiB });
    big.declare();
    small.declare();
    const v = small.sharedView()!;
    expect(v.effectiveCap).toBe(20);
    expect(v.effectiveCapSource).toBe('ceiling-bound');
    expect(v.aboveCeiling).toEqual([{ pid: 100, requested: 140, counted: 20 }]);
    expect(audits.some((r) => r.event === 'spawn-cap-declaration-above-ceiling')).toBe(true);
  });

  it('a dead peer leaves the max at once; a stale-live peer with holders stays in', () => {
    const peer = sem({ pid: 100, cap: 14 });
    const me = sem({ pid: 200, cap: 8 });
    peer.declare();
    me.declare();
    expect(me.getCap()).toBe(14);
    alive.delete(100);
    expect(me.sharedView()!.effectiveCap).toBe(8);
    // Back alive but past its lease while holding slots: its number still counts.
    alive.add(100);
    expect(fill(peer, 'p', 3)).toBe(3);
    t += 6 * 60_000; // lease is 5 × 60 s
    expect(me.sharedView()!.effectiveCap).toBe(14);
    // Release its slots and it is excluded until it heartbeats again.
    for (let i = 0; i < 3; i++) peer.release(`p-${i}`);
    expect(me.sharedView()!.effectiveCap).toBe(8);
    expect(me.sharedView()!.staleLiveDeclarations).toBe(1);
    peer.heartbeatAll([]);
    expect(me.sharedView()!.effectiveCap).toBe(14);
  });

  it('reserves are host-wide: one process with the reservation OFF still honours its peer\'s 2/2', () => {
    const off = sem({ pid: 100, cap: 14, enabled: false });
    const on = sem({ pid: 200, cap: 14, ri: 2, rb: 2 });
    on.declare();
    off.declare();
    expect(off.interactivePriorityEnabled()).toBe(true);
    expect(fill(off, 'bg', 14)).toBe(12); // cap − ri = 12 background slots
    expect(off.tryAcquire('bg-more').reason).toBe('lane-ceiling');
    expect(off.acquire('reply', 'interactive')).toBe(true);
  });

  it('own 3 / effective 14 and own 14 / effective 3: the reserve follows the effective cap', () => {
    const a = sem({ pid: 100, cap: 3, ri: 2, rb: 2 });
    const b = sem({ pid: 200, cap: 14, ri: 2, rb: 2 });
    a.declare(); b.declare();
    expect(a.status().interactivePriority).toEqual({ enabled: true, ri: 2, rb: 2 });
    alive.delete(200);
    // Peer gone: effective cap 3, so 2/2 clamps to 1/0 at the half-cap operating point.
    expect(a.status().interactivePriority).toEqual({ enabled: true, ri: 1, rb: 0 });
  });

  it('pressure: warn freezes background admission; a reply is never refused by pressure alone', () => {
    let tier: 'normal' | 'warn' | 'critical' = 'normal';
    const server = sem({ pid: 100, cap: 14, pressureRead: () => tier });
    const helper = sem({ pid: 200, cap: 14 });
    server.declare();
    helper.declare();
    expect(fill(helper, 'h', 4)).toBe(4);
    tier = 'warn';
    server.heartbeatAll([]); t += 15_001; server.heartbeatAll([]); // two warn samples → quorum
    expect(helper.sharedView()!.pressureTier).toBe('warn');
    expect(helper.tryAcquire('h-more')).toEqual({ ok: false, reason: 'pressure-frozen' });
    expect(helper.acquire('reply-1', 'interactive')).toBe(true);
    expect(helper.acquire('reply-2', 'interactive')).toBe(true);
    expect(helper.acquire('reply-3', 'interactive')).toBe(true); // ordinary predicate, not "up to ri"
  });

  it('a newer file version is read-only: no write, the row is still read', () => {
    const capsPath = path.join(dir, 'host-spawn-caps.json');
    const me = sem({ pid: 200, cap: 8 });
    const row = { agentId: 'future', pid: 100, bootId: 'futureboot12', hostname: 'host.local', instarVersion: '9.9.9', cap: 20, source: 'config', enforces: 'shared', ceiling: 64, liveHolders: 0, startedAt: t, declaredAt: t, heartbeat: t, expiresAt: t + 300_000, holdersAssertedAt: t, laterField: true };
    fs.writeFileSync(capsPath, JSON.stringify({ version: 2, recountSince: null, declarations: [row] }));
    alive.add(100);
    const before = fs.readFileSync(capsPath, 'utf-8');
    me.declare();
    expect(fs.readFileSync(capsPath, 'utf-8')).toBe(before);
    expect(me.getCap()).toBe(20);
  });

  it('an unreadable caps file keeps the last known good shared max, never an empty set', () => {
    const capsPath = path.join(dir, 'host-spawn-caps.json');
    const peer = sem({ pid: 100, cap: 14 });
    const me = sem({ pid: 200, cap: 8 });
    peer.declare(); me.declare();
    expect(me.getCap()).toBe(14);
    fs.writeFileSync(capsPath, '{ not json');
    const v = me.sharedView()!;
    expect(v.effectiveCap).toBe(14);
    expect(v.effectiveCapSource).toBe('last-known-good');
    t += 11 * 60_000;
    expect(me.sharedView()!.effectiveCapSource).toBe('own:unreadable');
    expect(me.sharedView()!.effectiveCap).toBe(8);
  });

  it('peek() is lock-free and reports the effective cap with the own cap beside it', () => {
    const peer = sem({ pid: 100, cap: 14 });
    const me = sem({ pid: 200, cap: 8 });
    peer.declare(); me.declare();
    expect(me.peek()).toMatchObject({ cap: 14, ownCap: 8, liveHolders: 0 });
  });

  it('a kill-switched process reports own:kill-switch and is counted as a self-enforcer', () => {
    const killed = sem({ pid: 100, cap: 14, enforces: 'own' });
    killed.declare();
    expect(killed.sharedView()!.effectiveCapSource).toBe('own:kill-switch');
  });

  it('a semaphore built without sharedCap is byte-identical to today (no caps file, own cap)', () => {
    const plain = new HostSpawnSemaphore({ holdersPath, cap: 3, now: () => t, hostname: () => 'host.local', pidAlive: () => true, isPathHostLocal: () => true });
    expect(fill(plain, 'x', 5)).toBe(3);
    expect(fs.existsSync(path.join(dir, 'host-spawn-caps.json'))).toBe(false);
    expect(plain.peek()).toEqual({ cap: 3, liveHolders: 3, ownCap: 3 });
    expect(plain.sharedView()).toBeNull();
  });
});

describe('HostSpawnSemaphore — certification (D1.4): the number never changes, the label does', () => {
  it('a holder written by a process with no declaration relabels the host `shared:uncertified` and the reservation `partial`', () => {
    const luna = sem({ pid: 100, cap: 8 });
    const echo = sem({ pid: 200, cap: 14 });
    echo.declare(); luna.declare();
    expect(luna.status().shared?.effectiveCapSource).toBe('declarations');
    expect(luna.status().shared?.certification.certified).toBe(true);
    expect(luna.status().shared?.reservationState).toBe('full');
    // An older-version process on the same host: it holds a slot but never declares. Its pid is alive
    // (a dead holder, however fresh its heartbeat, is not a process to certify).
    alive.add(process.pid);
    const legacy = new HostSpawnSemaphore({ holdersPath: path.join(dir, 'host-spawn-holders.json'), cap: 8, pidAlive: () => true, isPathHostLocal: () => true, hostname: () => 'host.local' });
    expect(legacy.acquire('legacy-1')).toBe(true);
    const v = luna.status().shared!;
    expect(v.effectiveCap).toBe(14); // the VALUE is unchanged
    expect(v.effectiveCapSource).toBe('shared:uncertified');
    expect(v.certification.certified).toBe(false);
    expect(v.certification.undeclaredHolderPids).toEqual([process.pid]);
    expect(v.reservationState).toBe('partial');
    legacy.release('legacy-1');
    expect(luna.status().shared?.effectiveCapSource).toBe('declarations');
  });

  it('a holder whose pid is GONE on this host (heartbeat still fresh) is not certified against: the host stays certified', () => {
    const luna = sem({ pid: 100, cap: 8 });
    const echo = sem({ pid: 200, cap: 14 });
    echo.declare(); luna.declare();
    alive.add(process.pid);
    const legacy = new HostSpawnSemaphore({ holdersPath: path.join(dir, 'host-spawn-holders.json'), cap: 8, pidAlive: () => true, isPathHostLocal: () => true, hostname: () => 'host.local' });
    expect(legacy.acquire('legacy-dead')).toBe(true);
    expect(luna.status().shared?.effectiveCapSource).toBe('shared:uncertified');
    alive.delete(process.pid); // the process died; its row's heartbeat is still fresh, so pruneDead keeps the holder
    const v = luna.status().shared!;
    expect(v.certification.certified).toBe(true);
    expect(v.certification.undeclaredHolderPids).toEqual([]);
    expect(v.effectiveCapSource).toBe('declarations');
    expect(v.reservationState).toBe('full');
  });

  it('a kill-switched peer fails certification but the kill-switched process keeps its own label', () => {
    const a = sem({ pid: 100, cap: 14 });
    const k = sem({ pid: 200, cap: 6, enforces: 'own' });
    a.declare(); k.declare();
    expect(a.status().shared?.effectiveCapSource).toBe('shared:uncertified');
    expect(a.status().shared?.certification.ownEnforcerPids).toEqual([200]);
    expect(k.status().shared?.effectiveCapSource).toBe('own:kill-switch');
  });
});
