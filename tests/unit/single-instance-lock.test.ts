/**
 * Unit tests for SingleInstanceLock (fork-bomb prevention P2).
 *
 * Spec: docs/specs/forkbomb-prevention-simple.md §P2/§D-LOCK.
 *
 * Covers:
 *   - a free lock is acquired.
 *   - a LIVE same-host holder is refused after the bounded handoff grace
 *     (duplicate-flood guard).
 *   - a clean restart HANDS OFF: a same-host holder that releases during the
 *     grace lets the incoming instance acquire (no refusal).
 *   - a FOREIGN-host lock is NEVER reclaimed (refuse-loud).
 *   - a DEAD same-host holder is reclaimed (host-local) but NOT when the FS
 *     can't be confirmed local (fail-closed).
 *   - INSTAR_ALLOW_SECOND_INSTANCE=1 bypasses the lock.
 *   - release only removes OUR OWN lock (never a successor's).
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  SingleInstanceLock,
  readPidStartedAt,
  readSelfStartedAt,
  installReleaseHandlers,
  PID_START_MISMATCH_MS,
} from '../../src/core/SingleInstanceLock.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { fixturePid } from '../helpers/fixturePid.js';

function makeStateDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'single-inst-'));
}

const HOST = 'lock-host';

interface Overrides {
  alivePids?: Set<number>;
  hostname?: string;
  hostLocal?: boolean;
  handoffGraceMs?: number;
  env?: NodeJS.ProcessEnv;
  now?: () => number;
  autoHealStaleHostRename?: boolean;
  staleHostRenameMs?: number;
  pidStartedAt?: (pid: number) => number | null;
  selfStartedAt?: () => number | null;
  hostKey?: string;
}

function makeLock(stateDir: string, o: Overrides = {}): SingleInstanceLock {
  const alive = o.alivePids ?? new Set<number>([process.pid]);
  return new SingleInstanceLock({
    stateDir,
    hostname: () => o.hostname ?? HOST,
    pidAlive: (pid) => alive.has(pid),
    isStateDirHostLocal: () => o.hostLocal ?? true,
    handoffGraceMs: o.handoffGraceMs ?? 100,
    pollIntervalMs: 10,
    sleep: async () => {},
    env: o.env ?? {},
    now: o.now,
    autoHealStaleHostRename: o.autoHealStaleHostRename,
    staleHostRenameMs: o.staleHostRenameMs,
    ...(o.pidStartedAt ? { pidStartedAt: o.pidStartedAt } : {}),
    ...(o.selfStartedAt ? { selfStartedAt: o.selfStartedAt } : {}),
    ...(o.hostKey ? { hostKey: o.hostKey } : {}),
    log: () => {},
  });
}

function seedLock(
  stateDir: string,
  rec: { pid: number; hostname: string; heartbeat?: number; startedAt?: number; hostKey?: string },
): void {
  const localDir = path.join(stateDir, 'local');
  fs.mkdirSync(localDir, { recursive: true });
  fs.writeFileSync(
    path.join(localDir, 'server-instance.lock'),
    JSON.stringify({ heartbeat: Date.now(), ...rec }),
  );
}

describe('SingleInstanceLock', () => {
  let dir: string;
  beforeEach(() => { dir = makeStateDir(); });
  afterEach(() => {
    try { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/single-instance-lock.test.ts:afterEach' }); } catch { /* ignore */ }
  });

  // ── PID-REUSE GUARD ───────────────────────────────────────────────
  //
  // The 2026-10-12 `inspec` wedge: a host that recycles its whole pid space
  // every 5-11 minutes keeps handing the dead holder's pid to unrelated live
  // processes, so `pidAlive()` answers "still running" indefinitely and the
  // server refuses to boot. 42 consecutive spawns were refused across ~3.5h
  // (and ~35h over the preceding weekend) before a pid happened to be free.

  it('reclaims a lock whose pid is ALIVE but is a REUSED pid (start time far from the record)', async () => {
    const holderStart = 1_000_000_000_000;
    seedLock(dir, { pid: fixturePid(12345), hostname: HOST, startedAt: holderStart });
    const lock = makeLock(dir, {
      alivePids: new Set([process.pid, fixturePid(12345)]),
      handoffGraceMs: 50,
      // The live pid 12345 is some OTHER process, started 10 minutes later —
      // well past the skew, which is the shape pid reuse always has.
      pidStartedAt: () => holderStart + PID_START_MISMATCH_MS + 480_000,
      selfStartedAt: () => holderStart + 900_000,
    });
    const r = await lock.acquire();
    expect(r.acquired).toBe(true);
    const rec = JSON.parse(fs.readFileSync(path.join(dir, 'local', 'server-instance.lock'), 'utf-8'));
    expect(rec.pid).toBe(process.pid);
  });

  it('still refuses when the live pid start time MATCHES the record (the genuine holder)', async () => {
    const holderStart = 1_000_000_000_000;
    seedLock(dir, { pid: fixturePid(12345), hostname: HOST, startedAt: holderStart });
    const lock = makeLock(dir, {
      alivePids: new Set([process.pid, fixturePid(12345)]),
      handoffGraceMs: 50,
      pidStartedAt: () => holderStart + 500, // within tolerance
      selfStartedAt: () => holderStart + 900_000,
    });
    const r = await lock.acquire();
    expect(r.acquired).toBe(false);
    expect(r.reason).toBe('duplicate-live-instance');
  });

  it('never evicts a holder whose observed start is EARLIER than the record (one-sided test)', async () => {
    // A clock step between write and probe can make a genuine holder read as
    // started "before" its own record. That direction has no detection value
    // (a reused pid is always newer) and must never reclaim.
    const holderStart = 1_000_000_000_000;
    seedLock(dir, { pid: fixturePid(12345), hostname: HOST, startedAt: holderStart });
    const lock = makeLock(dir, {
      alivePids: new Set([process.pid, fixturePid(12345)]),
      handoffGraceMs: 50,
      pidStartedAt: () => holderStart - 3_600_000, // an hour "earlier"
    });
    const r = await lock.acquire();
    expect(r.acquired).toBe(false);
    expect(r.reason).toBe('duplicate-live-instance');
  });

  it('treats a start inside the skew window as the genuine holder', async () => {
    const holderStart = 1_000_000_000_000;
    seedLock(dir, { pid: fixturePid(12345), hostname: HOST, startedAt: holderStart });
    const lock = makeLock(dir, {
      alivePids: new Set([process.pid, fixturePid(12345)]),
      handoffGraceMs: 50,
      pidStartedAt: () => holderStart + PID_START_MISMATCH_MS - 1,
    });
    const r = await lock.acquire();
    expect(r.acquired).toBe(false);
  });

  it('probes a pid\'s start time at most once per acquire(), not once per poll', async () => {
    const holderStart = 1_000_000_000_000;
    seedLock(dir, { pid: fixturePid(12345), hostname: HOST, startedAt: holderStart });
    let probes = 0;
    const lock = makeLock(dir, {
      alivePids: new Set([process.pid, fixturePid(12345)]),
      handoffGraceMs: 200, // ~20 polls at pollIntervalMs 10
      pidStartedAt: () => { probes++; return holderStart; },
    });
    await lock.acquire();
    expect(probes).toBe(1);
  });

  it('writes a legacy (pid-only) record when its own start time is unreadable', async () => {
    const lock = makeLock(dir, { selfStartedAt: () => null });
    await lock.acquire();
    const rec = JSON.parse(fs.readFileSync(path.join(dir, 'local', 'server-instance.lock'), 'utf-8'));
    expect(rec.startedAt).toBeUndefined();
  });

  it('keeps the pid-only verdict when the candidate start time cannot be read (conservative)', async () => {
    seedLock(dir, { pid: fixturePid(12345), hostname: HOST, startedAt: 1_000_000_000_000 });
    const lock = makeLock(dir, {
      alivePids: new Set([process.pid, fixturePid(12345)]),
      handoffGraceMs: 50,
      pidStartedAt: () => null, // ps failed / process vanished mid-probe
    });
    const r = await lock.acquire();
    expect(r.acquired).toBe(false);
    expect(r.reason).toBe('duplicate-live-instance');
  });

  it('keeps the pid-only verdict for a legacy record with no startedAt (backward compatible)', async () => {
    seedLock(dir, { pid: fixturePid(12345), hostname: HOST }); // written by an older build
    let probed = false;
    const lock = makeLock(dir, {
      alivePids: new Set([process.pid, fixturePid(12345)]),
      handoffGraceMs: 50,
      pidStartedAt: () => { probed = true; return 1; },
    });
    const r = await lock.acquire();
    expect(r.acquired).toBe(false);
    expect(r.reason).toBe('duplicate-live-instance');
    expect(probed).toBe(false); // nothing to compare against — never probed
  });

  it('records our own startedAt so the next boot can detect a reused pid', async () => {
    const lock = makeLock(dir, { selfStartedAt: () => 1_700_000_000_123 });
    await lock.acquire();
    const rec = JSON.parse(fs.readFileSync(path.join(dir, 'local', 'server-instance.lock'), 'utf-8'));
    expect(rec.startedAt).toBe(1_700_000_000_000); // rounded to ps's 1s resolution
  });

  it('preserves startedAt across a heartbeat refresh', async () => {
    const lock = makeLock(dir, { selfStartedAt: () => 1_700_000_000_000 });
    await lock.acquire();
    lock.heartbeat();
    const rec = JSON.parse(fs.readFileSync(path.join(dir, 'local', 'server-instance.lock'), 'utf-8'));
    expect(rec.startedAt).toBe(1_700_000_000_000);
  });

  it('a reused pid is also treated as dead by the single-host-rename auto-heal', async () => {
    const holderStart = 1_000_000_000_000;
    const now = holderStart + 10_000_000;
    seedLock(dir, { pid: fixturePid(12345), hostname: 'old-host-name', heartbeat: holderStart, startedAt: holderStart });
    const lock = makeLock(dir, {
      alivePids: new Set([process.pid, fixturePid(12345)]),
      handoffGraceMs: 50,
      autoHealStaleHostRename: true,
      staleHostRenameMs: 1000,
      now: () => now,
      pidStartedAt: () => holderStart + PID_START_MISMATCH_MS + 480_000,
      selfStartedAt: () => now,
    });
    const r = await lock.acquire();
    expect(r.acquired).toBe(true);
  });

  describe('readPidStartedAt / readSelfStartedAt (the real ps read)', () => {
    it('agree with each other for THIS process to within the 1s lstart resolution', () => {
      const viaPid = readPidStartedAt(process.pid);
      const viaSelf = readSelfStartedAt();
      expect(viaPid).not.toBeNull();
      expect(viaSelf).not.toBeNull();
      // Both are the same `ps -o lstart=` read of the same process; they are not
      // allowed to disagree by more than the 1s print resolution — a looser bound
      // here would hide a systematic write/read bias behind the guard's own skew.
      expect(Math.abs((viaPid as number) - (viaSelf as number))).toBeLessThanOrEqual(1000);
      // And both are a sane recent instant (this process started in the last day).
      expect(Date.now() - (viaSelf as number)).toBeLessThan(86_400_000);
    });

    it('returns null for an invalid or dead pid', () => {
      expect(readPidStartedAt(0)).toBeNull();
      expect(readPidStartedAt(-1)).toBeNull();
      expect(readPidStartedAt(999_999, () => false)).toBeNull();
    });
  });

  it('DEFAULTS round trip: a second lock over the same state dir reads the real holder as LIVE', async () => {
    // No start-time overrides on either side — this exercises the real
    // write (readSelfStartedAt) and read (readPidStartedAt) derivations together.
    const first = new SingleInstanceLock({
      stateDir: dir, hostname: () => HOST, isStateDirHostLocal: () => true,
      handoffGraceMs: 50, pollIntervalMs: 10, sleep: async () => {}, env: {}, log: () => {},
    });
    expect((await first.acquire()).acquired).toBe(true);
    const rec = JSON.parse(fs.readFileSync(path.join(dir, 'local', 'server-instance.lock'), 'utf-8'));
    expect(typeof rec.startedAt).toBe('number');
    const second = new SingleInstanceLock({
      stateDir: dir, hostname: () => HOST, isStateDirHostLocal: () => true,
      handoffGraceMs: 50, pollIntervalMs: 10, sleep: async () => {}, env: {}, log: () => {},
    });
    const r = await second.acquire();
    expect(r.acquired).toBe(false); // the holder (this very process) is genuinely live
    expect(r.reason).toBe('duplicate-live-instance');
    first.release();
  });

  it('acquires a free lock', async () => {
    const lock = makeLock(dir);
    const r = await lock.acquire();
    expect(r.acquired).toBe(true);
    expect(fs.existsSync(path.join(dir, 'local', 'server-instance.lock'))).toBe(true);
  });

  it('refuses a LIVE same-host duplicate after the handoff grace', async () => {
    // A live holder pid (12345) that is NOT this process and never releases.
    seedLock(dir, { pid: fixturePid(12345), hostname: HOST });
    const lock = makeLock(dir, { alivePids: new Set([process.pid, fixturePid(12345)]), handoffGraceMs: 50 });
    const r = await lock.acquire();
    expect(r.acquired).toBe(false);
    expect(r.reason).toBe('duplicate-live-instance');
  });

  it('HANDS OFF on a clean restart: a holder that releases during the grace lets us in', async () => {
    const lockFile = path.join(dir, 'local', 'server-instance.lock');
    seedLock(dir, { pid: fixturePid(12345), hostname: HOST });
    let pollCount = 0;
    const lock = new SingleInstanceLock({
      stateDir: dir,
      hostname: () => HOST,
      pidAlive: (pid) => pid === process.pid || pid === fixturePid(12345),
      isStateDirHostLocal: () => true,
      handoffGraceMs: 1000,
      pollIntervalMs: 10,
      // On the 2nd poll, the outgoing instance "exits" → its exit handler frees the lock.
      sleep: async () => { if (++pollCount === 2) { try { SafeFsExecutor.safeUnlinkSync(lockFile, { operation: 'tests/unit/single-instance-lock.test.ts:simulate-handoff-release' }); } catch { /* */ } } },
      env: {},
      log: () => {},
    });
    const r = await lock.acquire();
    expect(r.acquired).toBe(true); // handed off, not refused
  });

  it('NEVER reclaims a FOREIGN-host lock (refuse-loud)', async () => {
    seedLock(dir, { pid: 999999, hostname: 'OTHER-HOST' });
    const lock = makeLock(dir, { hostname: HOST });
    const r = await lock.acquire();
    expect(r.acquired).toBe(false);
    expect(r.reason).toBe('foreign-host-conflict');
  });

  it('reclaims a DEAD same-host holder when the FS is host-local', async () => {
    seedLock(dir, { pid: fixturePid(4040), hostname: HOST }); // 4040 not in alive set → dead
    const lock = makeLock(dir, { alivePids: new Set([process.pid]), hostLocal: true });
    const r = await lock.acquire();
    expect(r.acquired).toBe(true);
  });

  it('refuses to reclaim a DEAD same-host holder when the FS is NOT confirmed local (fail-closed)', async () => {
    seedLock(dir, { pid: fixturePid(4040), hostname: HOST });
    const lock = makeLock(dir, { alivePids: new Set([process.pid]), hostLocal: false });
    const r = await lock.acquire();
    expect(r.acquired).toBe(false);
    expect(r.reason).toBe('foreign-host-conflict');
  });

  it('INSTAR_ALLOW_SECOND_INSTANCE=1 bypasses the lock', async () => {
    seedLock(dir, { pid: fixturePid(12345), hostname: HOST });
    const lock = makeLock(dir, {
      alivePids: new Set([process.pid, fixturePid(12345)]),
      env: { INSTAR_ALLOW_SECOND_INSTANCE: '1' },
    });
    const r = await lock.acquire();
    expect(r.acquired).toBe(true);
    expect(r.overridden).toBe(true);
  });

  it('release removes only OUR lock, never a successor\'s', async () => {
    const lock = makeLock(dir);
    await lock.acquire();
    const lockFile = path.join(dir, 'local', 'server-instance.lock');
    // A successor overwrites the lock with its own pid+host.
    fs.writeFileSync(lockFile, JSON.stringify({ pid: fixturePid(777777), hostname: HOST, heartbeat: Date.now() }));
    lock.release();
    // Our release must NOT have deleted the successor's lock.
    expect(fs.existsSync(lockFile)).toBe(true);
    expect(JSON.parse(fs.readFileSync(lockFile, 'utf-8')).pid).toBe(fixturePid(777777));
  });

  // ── Single-host RENAME auto-heal (2026-07-08 os.hostname() flap wedge) ──
  // A dead-holder lock stamped with THIS host's OLD name (mac.lan ↔
  // Justins-MacBook-Pro-99) looks FOREIGN after a flap and wedged every boot.
  // Reclaim it IFF provably a rename (flag on + dead pid + host-local + stale hb);
  // fail-closed on every other combination (never widen the shared-volume refuse).
  describe('single-host rename auto-heal', () => {
    const STALE_MS = 300_000;
    const staleHb = (): number => Date.now() - (STALE_MS + 60_000);

    it('(a) reclaims a FOREIGN-name lock that is a single-host rename (dead + host-local + stale hb + flag on)', async () => {
      seedLock(dir, { pid: fixturePid(987654), hostname: 'Justins-MacBook-Pro-99.local', heartbeat: staleHb() });
      const lock = makeLock(dir, {
        hostname: 'mac.lan', alivePids: new Set([process.pid]), hostLocal: true,
        autoHealStaleHostRename: true, staleHostRenameMs: STALE_MS,
      });
      const r = await lock.acquire();
      expect(r.acquired).toBe(true);
    });

    it('(b) refuses when the FOREIGN holder pid is still ALIVE', async () => {
      seedLock(dir, { pid: fixturePid(987654), hostname: 'old-name', heartbeat: staleHb() });
      const lock = makeLock(dir, {
        hostname: 'mac.lan', alivePids: new Set([process.pid, fixturePid(987654)]), hostLocal: true,
        autoHealStaleHostRename: true, staleHostRenameMs: STALE_MS,
      });
      const r = await lock.acquire();
      expect(r.acquired).toBe(false);
      expect(r.reason).toBe('foreign-host-conflict');
    });

    it('(c) refuses (fail-closed) when the FS is NOT host-local — a possible shared volume', async () => {
      seedLock(dir, { pid: fixturePid(987654), hostname: 'old-name', heartbeat: staleHb() });
      const lock = makeLock(dir, {
        hostname: 'mac.lan', alivePids: new Set([process.pid]), hostLocal: false,
        autoHealStaleHostRename: true, staleHostRenameMs: STALE_MS,
      });
      const r = await lock.acquire();
      expect(r.acquired).toBe(false);
      expect(r.reason).toBe('foreign-host-conflict');
    });

    it('(d) refuses when the FOREIGN holder heartbeat is FRESH (not provably stale)', async () => {
      seedLock(dir, { pid: fixturePid(987654), hostname: 'old-name', heartbeat: Date.now() });
      const lock = makeLock(dir, {
        hostname: 'mac.lan', alivePids: new Set([process.pid]), hostLocal: true,
        autoHealStaleHostRename: true, staleHostRenameMs: STALE_MS,
      });
      const r = await lock.acquire();
      expect(r.acquired).toBe(false);
      expect(r.reason).toBe('foreign-host-conflict');
    });

    it('(e) refuses when the heartbeat is 0/absent (cannot confirm staleness)', async () => {
      seedLock(dir, { pid: fixturePid(987654), hostname: 'old-name', heartbeat: 0 });
      const lock = makeLock(dir, {
        hostname: 'mac.lan', alivePids: new Set([process.pid]), hostLocal: true,
        autoHealStaleHostRename: true, staleHostRenameMs: STALE_MS,
      });
      const r = await lock.acquire();
      expect(r.acquired).toBe(false);
      expect(r.reason).toBe('foreign-host-conflict');
    });

    it('(f) refuses when the flag is OFF, even if dead + host-local + stale (gate respected)', async () => {
      seedLock(dir, { pid: fixturePid(987654), hostname: 'old-name', heartbeat: staleHb() });
      const lock = makeLock(dir, {
        hostname: 'mac.lan', alivePids: new Set([process.pid]), hostLocal: true,
        autoHealStaleHostRename: false, staleHostRenameMs: STALE_MS,
      });
      const r = await lock.acquire();
      expect(r.acquired).toBe(false);
      expect(r.reason).toBe('foreign-host-conflict');
    });

    it('(g) still refuses a genuine FOREIGN-host live lock (shared-volume hazard unchanged)', async () => {
      seedLock(dir, { pid: fixturePid(987654), hostname: 'OTHER-REAL-HOST', heartbeat: Date.now() });
      const lock = makeLock(dir, {
        hostname: 'mac.lan', alivePids: new Set([process.pid, fixturePid(987654)]), hostLocal: false,
        autoHealStaleHostRename: true, staleHostRenameMs: STALE_MS,
      });
      const r = await lock.acquire();
      expect(r.acquired).toBe(false);
      expect(r.reason).toBe('foreign-host-conflict');
    });
  });

  // ── MACHINE KEY (CMT-2885) ─────────────────────────────────────────
  //
  // A Mac's hostname follows its DHCP name, and the rename auto-heal above is
  // off on the fleet, so after an unclean stop a renamed host refused its own
  // server's boot. A lock carrying this machine's key (readHostKey, the same
  // key as the revival queue's lock) is ours whatever hostname it names.
  describe('machine key', () => {
    const KEY = 'a'.repeat(64);
    const OTHER_KEY = 'b'.repeat(64);

    it('reclaims a dead lock with our key under an old hostname, with the auto-heal OFF', async () => {
      seedLock(dir, { pid: fixturePid(987654), hostname: 'Justins-MacBook-Pro-99.local', heartbeat: Date.now(), hostKey: KEY });
      const lock = makeLock(dir, { hostname: 'mac.lan', hostKey: KEY, hostLocal: true, autoHealStaleHostRename: false });
      const r = await lock.acquire();
      expect(r.acquired).toBe(true);
      const rec = JSON.parse(fs.readFileSync(path.join(dir, 'local', 'server-instance.lock'), 'utf-8'));
      expect(rec).toMatchObject({ pid: process.pid, hostname: 'mac.lan', hostKey: KEY });
    });

    it('never takes a LIVE holder that carries our key: same-host duplicate guard after the grace', async () => {
      seedLock(dir, { pid: fixturePid(987654), hostname: 'old-name', heartbeat: Date.now(), hostKey: KEY });
      const lock = makeLock(dir, { hostname: 'mac.lan', hostKey: KEY, alivePids: new Set([process.pid, fixturePid(987654)]) });
      const r = await lock.acquire();
      expect(r.acquired).toBe(false);
      expect(r.reason).toBe('duplicate-live-instance');
    });

    it('still refuses to reclaim a dead holder with our key when the disk is not confirmed local', async () => {
      seedLock(dir, { pid: fixturePid(987654), hostname: 'old-name', heartbeat: Date.now(), hostKey: KEY });
      const lock = makeLock(dir, { hostname: 'mac.lan', hostKey: KEY, hostLocal: false });
      const r = await lock.acquire();
      expect(r.acquired).toBe(false);
      expect(r.reason).toBe('foreign-host-conflict');
    });

    it('a lock with ANOTHER machine key under another name is still foreign', async () => {
      seedLock(dir, { pid: fixturePid(987654), hostname: 'other-mac', heartbeat: Date.now(), hostKey: OTHER_KEY });
      const lock = makeLock(dir, { hostname: 'mac.lan', hostKey: KEY, autoHealStaleHostRename: false });
      const r = await lock.acquire();
      expect(r.acquired).toBe(false);
      expect(r.reason).toBe('foreign-host-conflict');
    });

    it('a lock with no key (older build) or our own key unreadable keeps the hostname rules', async () => {
      seedLock(dir, { pid: fixturePid(987654), hostname: 'old-name', heartbeat: Date.now() });
      const noRecKey = await makeLock(dir, { hostname: 'mac.lan', hostKey: KEY, autoHealStaleHostRename: false }).acquire();
      expect(noRecKey.reason).toBe('foreign-host-conflict');
      seedLock(dir, { pid: fixturePid(987654), hostname: 'old-name', heartbeat: Date.now(), hostKey: KEY });
      const noOwnKey = await makeLock(dir, { hostname: 'mac.lan', autoHealStaleHostRename: false }).acquire();
      expect(noOwnKey.reason).toBe('foreign-host-conflict');
    });

    it('a malformed key in the record reads as no key', async () => {
      seedLock(dir, { pid: fixturePid(987654), hostname: 'old-name', heartbeat: Date.now(), hostKey: 'not-a-key' });
      const r = await makeLock(dir, { hostname: 'mac.lan', hostKey: 'not-a-key', autoHealStaleHostRename: false }).acquire();
      expect(r.reason).toBe('foreign-host-conflict');
    });

    it('keeps the key across a heartbeat refresh', async () => {
      const lock = makeLock(dir, { hostKey: KEY });
      expect((await lock.acquire()).acquired).toBe(true);
      lock.heartbeat();
      const rec = JSON.parse(fs.readFileSync(path.join(dir, 'local', 'server-instance.lock'), 'utf-8'));
      expect(rec.hostKey).toBe(KEY);
      lock.release();
    });
  });

  // 27 December 2026: a server that hung in its start took the lock's listener for its shutdown,
  // so an ordinary end signal freed the lock and left the process running.
  it('a signal during the start ends the process; once the graceful shutdown listens it only frees the lock', () => {
    const before = { SIGTERM: process.listeners('SIGTERM'), SIGINT: process.listeners('SIGINT'), exit: process.listeners('exit') } as Record<string, unknown[]>;
    const added = (event: string) => process.listeners(event as 'SIGTERM').filter((l) => !before[event].includes(l)) as Array<(signal: string) => void>;
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    const lock = makeLock(dir);
    const release = vi.spyOn(lock, 'release').mockImplementation(() => undefined as never);
    const shutdownTakesOver = installReleaseHandlers(lock);
    try {
      added('SIGTERM')[0]('SIGTERM');
      expect(exit).toHaveBeenLastCalledWith(143);
      added('SIGINT')[0]('SIGINT');
      expect(exit).toHaveBeenLastCalledWith(130);
      shutdownTakesOver();
      added('SIGTERM')[0]('SIGTERM');
      expect(exit).toHaveBeenCalledTimes(2);
      expect(release).toHaveBeenCalledTimes(3);
    } finally {
      exit.mockRestore();
      for (const event of Object.keys(before)) for (const l of added(event)) process.off(event, l);
    }
  });
});
