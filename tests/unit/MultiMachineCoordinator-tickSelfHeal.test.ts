/**
 * multi-machine-lease-self-heal F1 — tick self-heal unit tests.
 *
 * Covers the PRIMARY fix (F1a bounded await — a hung tick-path call can never
 * wedge the loop) and the BACKSTOP (F1b monotonic watchdog — re-arms a stalled
 * tick, resets a STUCK reentrancy guard but NOT a legitimately-slow live one,
 * and self-disarms if it fires too often). White-box where needed; the watchdog
 * decision is the load-bearing both-sides-of-boundary semantics.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { MultiMachineCoordinator } from '../../src/core/MultiMachineCoordinator.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { FencedLease, type LeaseCrypto } from '../../src/core/FencedLease.js';
import { LeaseCoordinator, type LeaseTransport } from '../../src/core/LeaseCoordinator.js';
import { LocalLeaseStore } from '../../src/core/LocalLeaseStore.js';

function genKey() {
  return crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}
const KEYS: Record<string, { publicKey: string; privateKey: string }> = { A: genKey(), m_studio: genKey() };
function crypt(self: string): LeaseCrypto {
  return {
    selfMachineId: self,
    sign: (c) => crypto.sign(null, Buffer.from(c), KEYS[self].privateKey).toString('base64'),
    verify: (c, sig, holder) => {
      const pub = KEYS[holder]?.publicKey;
      if (!pub) return false;
      try { return crypto.verify(null, Buffer.from(c), pub, Buffer.from(sig, 'base64')); } catch { return false; }
    },
  };
}
const TTL = 60_000;
function tempDir(): string { return fs.mkdtempSync(path.join(os.tmpdir(), 'mmc-selfheal-')); }
function seedIdentity(stateDir: string, machineId: string) {
  const identity = {
    machineId, signingPublicKey: 'k1', encryptionPublicKey: 'k2',
    name: 'machine-a', platform: 'test', createdAt: new Date().toISOString(), capabilities: ['sessions'],
  };
  fs.mkdirSync(path.join(stateDir, 'machine'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'machine', 'identity.json'), JSON.stringify(identity));
  return identity;
}

function makeCoord(dir: string, leaseSelfHeal: Record<string, unknown>, clock = { now: 2_000 }, observed: LeaseTransport['observed'] = () => ({ lease: null, lastNonceByHolder: {} }), more: Record<string, unknown> = {}) {
  const machineId = `m_${crypto.randomBytes(8).toString('hex')}`;
  const identity = seedIdentity(dir, machineId);
  const mgr = new MachineIdentityManager(dir);
  mgr.registerMachine(identity as any, 'awake');
  const tunnel: LeaseTransport = {
    broadcast: async () => true,
    observed,
    isReachable: () => true,
    pullAllPeers: async () => {},
  };
  const lc = new LeaseCoordinator({
    lease: new FencedLease(crypt('A'), { leaseTtlMs: TTL, failoverThresholdMs: 15 * 60_000 }),
    store: new LocalLeaseStore({ filePath: path.join(dir, 'lease-local.json') }),
    tunnel,
    presumedDeadHolders: () => new Set(),
    now: () => clock.now,
    ...more,
  });
  const state = new StateManager(dir);
  const coord = new MultiMachineCoordinator(state, {
    stateDir: dir,
    multiMachine: { leaseSelfHeal } as any,
  });
  coord.start();
  coord.attachLeaseCoordinator(lc);
  return coord;
}

describe('MultiMachineCoordinator F1 — tick self-heal', () => {
  let dir: string;
  beforeEach(() => { dir = tempDir(); });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tickSelfHeal:afterEach' });
  });

  it('F1a withTickTimeout: a never-settling call REJECTS after awaitTimeoutMs', async () => {
    const coord = makeCoord(dir, { tickWatchdog: { awaitTimeoutMs: 40 } });
    const hung = new Promise<void>(() => { /* never resolves */ });
    await expect((coord as any).withTickTimeout('hung', () => hung)).rejects.toThrow(/timeout/);
    coord.stop();
  });

  it('F1a withTickTimeout: a fast call RESOLVES with its value (no false timeout)', async () => {
    const coord = makeCoord(dir, { tickWatchdog: { awaitTimeoutMs: 1000 } });
    await expect((coord as any).withTickTimeout('ok', async () => 42)).resolves.toBe(42);
    coord.stop();
  });

  it('F1b watchdog: re-arms on a STALLED tick and clears a STUCK guard (old in-flight)', () => {
    const coord = makeCoord(dir, { tickWatchdog: { staleFactorMissedTicks: 2, maxReArmsPerHour: 6 } });
    const c = coord as any;
    // Stub the monotonic clock to a fixed large value. monoNowMs() =
    // process.hrtime.bigint()/1e6 is offset from an ARBITRARY monotonic epoch, so
    // on a freshly-booted CI runner the raw value can be SMALLER than the stale
    // threshold — then an absolute `lastTickRunMonoMs = 1` would NOT register as
    // stale and the watchdog would no-op (the 2026-06-20 CI flake: green on a
    // long-up runner, red on a fresh one). Pinning now() makes the ancient `1`
    // reliably stale (and positive) on every runner.
    c.monoNowMs = () => 1_000_000_000;
    // Simulate: main loop stalled (lastTickRunMonoMs ancient) AND a guard stuck
    // with an ANCIENT in-flight start (a tick that never reached its finally).
    c.lastTickRunMonoMs = 1;       // ancient ⇒ stale
    c.leaseTicking = true;
    c.leaseTickStartMonoMs = 1;    // ancient ⇒ stuck, not slow-but-live
    c.runTickWatchdog();
    expect(c.leaseTicking).toBe(false);                 // stuck guard cleared
    expect(c.watchdogReArmTimes.length).toBe(1);        // re-armed once
    coord.stop();
  });

  it('F1b watchdog: does NOT preempt a legitimately-slow LIVE tick (recent in-flight)', () => {
    const coord = makeCoord(dir, { tickWatchdog: { staleFactorMissedTicks: 2 } });
    const c = coord as any;
    c.monoNowMs = () => 1_000_000_000; // pin monotonic clock (see re-arms test note)
    c.lastTickRunMonoMs = 1;                 // main loop looks stalled
    c.leaseTicking = true;
    c.leaseTickStartMonoMs = c.monoNowMs();  // but THIS tick just started ⇒ slow-but-live
    c.runTickWatchdog();
    expect(c.leaseTicking).toBe(true);       // guard NOT reset — live tick protected
    coord.stop();
  });

  it('F1b watchdog: a FRESH tick is a no-op (no re-arm)', () => {
    const coord = makeCoord(dir, { tickWatchdog: { staleFactorMissedTicks: 2 } });
    const c = coord as any;
    c.lastTickRunMonoMs = c.monoNowMs();  // fresh ⇒ healthy
    c.runTickWatchdog();
    expect(c.watchdogReArmTimes.length).toBe(0);
    coord.stop();
  });

  it('F1b watchdog: an UNINITIALIZED first-tick watermark is unknown, not a stall', () => {
    const coord = makeCoord(dir, { tickWatchdog: { staleFactorMissedTicks: 2 } });
    const c = coord as any;
    c.monoNowMs = () => 1_000_000_000;
    c.lastTickRunMonoMs = 0;
    c.heartbeatMonitorArmedMonoMs = 1_000_000_000;
    c.runTickWatchdog();
    expect(c.watchdogReArmTimes.length).toBe(0);
    coord.stop();
  });

  it('F1b watchdog: a timer armed but missing its FIRST callback eventually becomes stale', () => {
    const coord = makeCoord(dir, { tickWatchdog: { staleFactorMissedTicks: 2 } });
    const c = coord as any;
    c.monoNowMs = () => 1_000_000_000;
    c.lastTickRunMonoMs = 0;
    c.heartbeatMonitorArmedMonoMs = 1;
    c.runTickWatchdog();
    expect(c.watchdogReArmTimes).toHaveLength(1);
    coord.stop();
  });

  it('F1b watchdog: SELF-DISARMS after maxReArmsPerHour re-arms', () => {
    const coord = makeCoord(dir, { tickWatchdog: { staleFactorMissedTicks: 2, maxReArmsPerHour: 3 } });
    const c = coord as any;
    c.monoNowMs = () => 1_000_000_000; // pin monotonic clock (see re-arms test note)
    for (let i = 0; i < 5; i++) {
      c.lastTickRunMonoMs = 1; // re-stale before each fire (re-arm resets it to now)
      c.runTickWatchdog();
    }
    expect(c.watchdogDisarmed).toBe(true);
    coord.stop();
  });

  it('F1b watchdog: disabled flag (read live) makes it a no-op', () => {
    const coord = makeCoord(dir, { tickWatchdog: { enabled: false, staleFactorMissedTicks: 2 } });
    const c = coord as any;
    c.monoNowMs = () => 1_000_000_000; // pin monotonic clock (see re-arms test note)
    c.lastTickRunMonoMs = 1;
    c.leaseTicking = true;
    c.leaseTickStartMonoMs = 1;
    c.runTickWatchdog();
    expect(c.leaseTicking).toBe(true);            // untouched — watchdog off
    expect(c.watchdogReArmTimes.length).toBe(0);
    coord.stop();
  });

  describe('F4 — preferred-awake deferral (opt-in)', () => {
    it('does not attempt a competing claim when the preferred captain has a verified epoch 23813 lease', async () => {
      const preferred = 'm_studio';
      const clock = { now: 2_000 };
      const expiresAt = clock.now + TTL;
      const captain = new FencedLease(crypt(preferred), { leaseTtlMs: TTL, failoverThresholdMs: 15 * 60_000 });
      const signed = captain.signLease(23813, new Date(clock.now).toISOString(), new Date(expiresAt).toISOString(), 1);
      const coord = makeCoord(dir, { preferredAwakeMachineId: preferred }, clock,
        () => ({ lease: signed, lastNonceByHolder: { [preferred]: signed.nonce } }));
      const coordinator = coord as unknown as { leaseCoordinator: LeaseCoordinator; tickLease(): Promise<void> };
      const lease = coordinator.leaseCoordinator;
      const acquire = vi.spyOn(lease, 'acquireIfEligible').mockResolvedValue(false);
      try {
        expect(lease.currentEpoch()).toBe(23813);
        expect(lease.isHolderHealthy(preferred)).toBe(true);
        await coordinator.tickLease();
        expect(acquire).not.toHaveBeenCalled();

        clock.now = expiresAt + 1;
        await coordinator.tickLease();
        expect(acquire).toHaveBeenCalledOnce();
      } finally {
        coord.stop();
      }
    });

    it('F4 off (no preferredAwakeMachineId) ⇒ never defers', () => {
      const coord = makeCoord(dir, {});
      const c = coord as any;
      c.leaseCoordinator.isHolderHealthy = () => true;
      expect(c.shouldDeferToPreferred()).toBe(false);
      coord.stop();
    });

    it('WE are the preferred machine ⇒ never defer', () => {
      const coord = makeCoord(dir, {});
      const c = coord as any;
      // point the preference at OURSELF
      c.config.multiMachine.leaseSelfHeal = { preferredAwakeMachineId: c._identity.machineId };
      c.leaseCoordinator.isHolderHealthy = () => true;
      expect(c.shouldDeferToPreferred()).toBe(false);
      coord.stop();
    });

    it('non-preferred + preferred peer HEALTHY ⇒ defer; UNHEALTHY ⇒ acquire', () => {
      const coord = makeCoord(dir, {});
      const c = coord as any;
      c.config.multiMachine.leaseSelfHeal = { preferredAwakeMachineId: 'm_preferred_peer' };
      c.leaseCoordinator.isHolderHealthy = (id: string) => id === 'm_preferred_peer'; // healthy
      expect(c.shouldDeferToPreferred()).toBe(true);
      c.leaseCoordinator.isHolderHealthy = () => false; // preferred down ⇒ no stranding
      expect(c.shouldDeferToPreferred()).toBe(false);
      coord.stop();
    });
  });

  describe('a machine that cannot answer, through the ticks', () => {
    const START = Date.parse('2026-01-01T00:00:00Z');
    const studio = new FencedLease(crypt('m_studio'), { leaseTtlMs: TTL, failoverThresholdMs: 15 * 60_000 });
    const build = async (more: Record<string, unknown> = {}) => {
      const mod = await import('../../src/core/readierFirst.js').catch(() => null) as any; // absent before this change: nothing holds back
      const clock = { now: START };
      const seen = { lease: studio.signLease(4, new Date(START - 5 * TTL).toISOString(), new Date(START - TTL).toISOString(), 5) };
      const readierFirst = mod && new mod.ReadierFirst({
        lacks: () => ['owner'], others: () => [{ machineId: 'C', name: 'Gamma', ready: 'yes', reasons: [] }], ordinaryWaitMs: () => TTL, log: () => {},
      }, () => clock.now);
      const coord = makeCoord(dir, { preferredAwakeMachineId: 'm_studio' }, clock,
        () => ({ lease: seen.lease, lastNonceByHolder: { m_studio: seen.lease.nonce } }), { monotonicNow: () => clock.now, readierFirst, ...more });
      const c = coord as any;
      const settle = async () => { while (c.leaseTicking) await new Promise((r) => setImmediate(r)); };
      const tick = async (): Promise<boolean> => { await settle(); await c.tickLease(); return c.leaseCoordinator.holdsLease(); };
      const leads = (epoch: number, nonce: number) => { seen.lease = studio.signLease(epoch, new Date(clock.now).toISOString(), new Date(clock.now + TTL).toISOString(), nonce); };
      return { coord, clock, tick, leads };
    };

    for (const [how, epoch] of [['claims anew', 5], ['only renews', 4]] as const) {
      it(`waits again in the next gap when the preferred machine ${how} in between, and the limit still ends each wait`, async () => {
        const w = await build();
        try {
          expect(await w.tick()).toBe(false);
          w.clock.now += TTL;
          w.leads(epoch, 9);
          expect(await w.tick()).toBe(false); // defers to the preferred machine, no claim is asked for
          w.clock.now += 4 * TTL;             // the second gap, long after the first wait would have ended
          expect(await w.tick()).toBe(false);
          w.clock.now += TTL;
          expect(await w.tick()).toBe(false);
          w.clock.now += TTL;
          expect(await w.tick()).toBe(true);
        } finally { w.coord.stop(); }
      });
    }

    it('does not report that it may lead while one of the live rules refuses it', async () => {
      const rule = { eligible: true, held: false };
      const w = await build({ isLeaseEligible: () => rule.eligible, acquireHeldBack: () => rule.held });
      const c = w.coord as any;
      try {
        expect(c.mayTakeLead).toBe(true);
        rule.eligible = false;
        expect(c.mayTakeLead).toBe(false);
        rule.eligible = true; rule.held = true;
        expect(c.mayTakeLead).toBe(false);
        rule.held = false;
        c.setLeaseHold(() => true);
        expect(c.mayTakeLead).toBe(false);
        c.setLeaseHold(() => false);
        expect(c.mayTakeLead).toBe(true);
      } finally { w.coord.stop(); }
    });
  });

  describe('F6 — lease-tick stall surfaces to the user (Degradation Is an Event)', () => {
    it('surfaces the FIRST re-arm of a stall episode, deduped per episode, re-surfaces after a real tick', () => {
      const coord = makeCoord(dir, { tickWatchdog: { staleFactorMissedTicks: 2, maxReArmsPerHour: 6 } });
      const c = coord as any;
      c.monoNowMs = () => 1_000_000_000;
      const reportSpy = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
      const leaseTickReports = () =>
        reportSpy.mock.calls.filter((a) => (a[0] as { feature?: string })?.feature === 'MultiMachine.leaseTick').length;
      try {
        // Episode 1: a stall → the FIRST re-arm surfaces once (the 2026-06-25 gap).
        c.lastTickRunMonoMs = 1;
        c.runTickWatchdog();
        expect(leaseTickReports()).toBe(1);
        // Same episode: another re-arm does NOT re-surface (per-episode dedup, no flood).
        c.lastTickRunMonoMs = 1;
        c.runTickWatchdog();
        expect(leaseTickReports()).toBe(1);
        // A real tick resumes ⇒ episode over (the dedup flag resets).
        c.checkHeartbeatAndAct();
        expect(c.leaseStallSurfaced).toBe(false);
        // Episode 2: a NEW stall surfaces AGAIN (not suppressed forever).
        c.lastTickRunMonoMs = 1;
        c.runTickWatchdog();
        expect(leaseTickReports()).toBe(2);
      } finally {
        reportSpy.mockRestore();
        coord.stop();
      }
    });
  });
});
