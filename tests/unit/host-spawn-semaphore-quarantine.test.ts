import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { HOLDER_STALE_MS, HostSpawnSemaphore } from '../../src/core/hostSpawnSemaphore.js';

/**
 * docs/specs/host-wide-spawn-cap.md D1.1 — a corrupt holders file is never an empty file:
 * quarantine (marker FIRST, then rename), the recount barrier, participants, re-assert.
 */

const GiB = 1024 ** 3;
let dir: string;
let holdersPath: string;
let capsPath: string;
let markerPath: string;
let t: number;
const alive = new Set<number>();
const audits: Record<string, unknown>[] = [];

function sem(pid: number, cap: number) {
  alive.add(pid);
  return new HostSpawnSemaphore({
    holdersPath, cap, now: () => t, hostname: () => 'host.local', pidAlive: (p) => alive.has(p), isPathHostLocal: () => true,
    interactivePriority: { enabled: false, ri: 0, rb: 0 },
    sharedCap: { agentId: `agent${pid}`, instarVersion: '1.3.2147', source: 'config', pid, bootId: `boot${pid}xxxxxxxx`, startedAt: t - 1000, totalMemBytes: 128 * GiB, heartbeatMs: 60_000, audit: (r) => audits.push(r) },
  });
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spawn-q-'));
  holdersPath = path.join(dir, 'host-spawn-holders.json');
  capsPath = path.join(dir, 'host-spawn-caps.json');
  markerPath = path.join(dir, 'host-spawn-recount.json');
  t = 1_764_300_000_000;
  alive.clear();
  audits.length = 0;
});
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/host-spawn-semaphore-quarantine.test.ts:cleanup' }); });

describe('HostSpawnSemaphore — quarantine and recount barrier (D1.1)', () => {
  it('the incident shape: owner A holds every slot and pauses, B meets a corrupt file — B is refused until A re-asserts', () => {
    const a = sem(100, 4);
    const b = sem(200, 4);
    a.declare(); b.declare();
    for (let i = 0; i < 4; i++) expect(a.acquire(`a-${i}`)).toBe(true);
    fs.writeFileSync(holdersPath, '{ corrupt');
    // B's attempt quarantines the file and is refused; the marker lists both live declarers.
    expect(b.tryAcquire('b-1')).toEqual({ ok: false, reason: 'holders-unreadable' });
    t += 1;
    const marker = JSON.parse(fs.readFileSync(markerPath, 'utf-8'));
    expect(marker.participants.map((p: { pid: number }) => p.pid).sort()).toEqual([100, 200]);
    expect(audits.some((r) => r.event === 'spawn-cap-file-quarantined')).toBe(true);
    // The fresh (absent) file would admit a full cap — the barrier refuses while A has not re-asserted.
    expect(b.tryAcquire('b-2')).toEqual({ ok: false, reason: 'recount' });
    // Deleting the caps file during the window changes nothing: the barrier lives in the marker.
    SafeFsExecutor.safeUnlinkSync(capsPath, { operation: 'tests/unit/host-spawn-semaphore-quarantine.test.ts:fixture' });
    b.declare();
    expect(b.tryAcquire('b-3')).toEqual({ ok: false, reason: 'recount' });
    // A's next lock entry re-asserts its four holders and its row: the window closes, and the
    // fresh file now carries A's four slots, so B is at the cap for the right reason.
    expect(a.tryAcquire('a-more')).toEqual({ ok: false, reason: 'cap-full' });
    expect(fs.existsSync(markerPath)).toBe(false);
    expect(JSON.parse(fs.readFileSync(holdersPath, 'utf-8')).holders).toHaveLength(4);
    expect(b.tryAcquire('b-4')).toEqual({ ok: false, reason: 'cap-full' });
    expect(audits.some((r) => r.event === 'spawn-cap-recount-closed')).toBe(true);
  });

  it('a participant that died closes its part of the barrier only after the holders stale bound (its children can outlive it)', () => {
    const a = sem(100, 2);
    const b = sem(200, 2);
    a.declare(); b.declare();
    expect(a.acquire('a-0')).toBe(true);
    fs.writeFileSync(holdersPath, 'garbage');
    expect(b.tryAcquire('b-1').reason).toBe('holders-unreadable');
    t += 1;
    expect(b.tryAcquire('b-2').reason).toBe('recount');
    alive.delete(100);
    // Dead, but its `claude -p` child may still be running: the charge stays until the stale bound.
    expect(b.tryAcquire('b-3').reason).toBe('recount');
    t += HOLDER_STALE_MS - 1000;
    expect(b.tryAcquire('b-4').reason).toBe('recount');
    t += 1000;
    expect(b.tryAcquire('b-5')).toEqual({ ok: true });
  });

  it('the marker is written BEFORE the rename, and an unreadable marker is an open window rewritten fresh', () => {
    const a = sem(100, 2);
    a.declare();
    fs.writeFileSync(holdersPath, '{ corrupt');
    expect(a.tryAcquire('x').reason).toBe('holders-unreadable');
    expect(fs.existsSync(markerPath)).toBe(true);
    fs.writeFileSync(markerPath, 'not json either');
    // The next lock entry reads an open window, rewrites it fresh, and (being the only participant) closes it at once.
    expect(a.tryAcquire('y')).toEqual({ ok: true });
    expect(fs.existsSync(markerPath)).toBe(false);
  });

  it('keeps at most three quarantined copies', () => {
    const a = sem(100, 2);
    for (let i = 0; i < 5; i++) {
      t += 1000;
      fs.writeFileSync(holdersPath, `corrupt-${i}`);
      a.tryAcquire(`x-${i}`);
      try { SafeFsExecutor.safeUnlinkSync(markerPath, { operation: 'tests/unit/host-spawn-semaphore-quarantine.test.ts:fixture' }); } catch { /* may already be closed */ }
    }
    const copies = fs.readdirSync(dir).filter((f) => f.startsWith('host-spawn-holders.json.corrupt-'));
    expect(copies.length).toBeLessThanOrEqual(3);
  });

  it('a semaphore without declarations (the recovery slot) refuses after its quarantine until the holders stale bound passes', () => {
    const slotPath = path.join(dir, 'host-recovery-slot.json');
    const slot = new HostSpawnSemaphore({ holdersPath: slotPath, cap: 1, now: () => t, hostname: () => 'host.local', pidAlive: () => true, isPathHostLocal: () => true });
    expect(slot.acquire('owner')).toBe(true);
    fs.writeFileSync(slotPath, '{ corrupt');
    expect(slot.tryAcquire('contender').reason).toBe('holders-unreadable');
    expect(slot.tryAcquire('contender').reason).toBe('recount');
    expect(slot.peek().cap).toBe(1);
    t += HOLDER_STALE_MS;
    // The window closed by the stale bound; the owner (this process) re-asserted its slot, so the contender meets a full cap.
    expect(slot.tryAcquire('contender')).toEqual({ ok: false, reason: 'cap-full' });
    slot.release('owner');
    expect(slot.tryAcquire('contender')).toEqual({ ok: true });
  });
});
