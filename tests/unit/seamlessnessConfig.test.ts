/**
 * Tier-1 unit tests for seamlessness config resolution + invariant validation.
 * Spec §9 (Tunability). Both sides of every invariant boundary are covered.
 */

import { describe, it, expect } from 'vitest';
import {
  resolveSeamlessnessConfig,
  validateSeamlessnessInvariants,
  assertSeamlessnessInvariants,
  SeamlessnessConfigError,
  SEAMLESSNESS_PROTOCOL_VERSION,
} from '../../src/core/seamlessnessConfig.js';
import { FencedLease, type LeaseRecord } from '../../src/core/FencedLease.js';
import type { MultiMachineConfig } from '../../src/core/types.js';

const baseMM = (over?: Partial<MultiMachineConfig>): MultiMachineConfig => ({
  enabled: true,
  autoFailover: true,
  failoverTimeoutMinutes: 15,
  autoFailoverConfirm: false,
  ...over,
});

describe('resolveSeamlessnessConfig', () => {
  it('applies sane defaults', () => {
    const c = resolveSeamlessnessConfig(baseMM());
    expect(c.ingressHeartbeatMs).toBe(30_000);
    expect(c.leaseTtlMs).toBe(180_000);
    expect(c.registrySyncDebounceMs).toBe(10_000);
    expect(c.liveTailTransport).toBe('tunnel');
    expect(c.liveTailMaxStalenessMs).toBe(5_000);
    expect(c.liveTailPushRateMs).toBe(5_000); // = staleness
    expect(c.handoffBar).toBe('near-instant');
    expect(c.protocolVersion).toBe(SEAMLESSNESS_PROTOCOL_VERSION);
  });

  // NOTE: this PR originally asserted `exactlyOnceIngress` defaults unconditionally true
  // (the 2026-05-28 flip). Main has since made the default STAGE-COUPLED — on only when the
  // session pool is actively routing — after the 2026-06-05 incident, and covers every case
  // in the 'exactlyOnceIngress default coupling' suite below. The original assertions were
  // dropped on rebase rather than reasserted: they contradicted the newer, deliberate default.

  it('auto-derives standbyPullIntervalMs under BOTH bounds (min of fo/4 and leaseTtl/2)', () => {
    const c = resolveSeamlessnessConfig(baseMM());
    expect(c.failoverThresholdMs).toBe(15 * 60_000);
    // Two heartbeats halved (30s) is the binding bound, not failover/4 (225s).
    expect(c.standbyPullIntervalMs).toBe(30_000);
    // And it actually satisfies the validated invariants:
    expect(c.standbyPullIntervalMs).toBeLessThan(c.leaseTtlMs);
    expect(c.standbyPullIntervalMs).toBeLessThan(c.failoverThresholdMs / 3);
  });

  it('leaseTtlMs follows an ingressHeartbeatMs widened past the default', () => {
    const c = resolveSeamlessnessConfig(baseMM({ ingressHeartbeatMs: 120_000 }));
    expect(c.leaseTtlMs).toBe(240_000);
  });

  it('a longer default lease moves no other cadence', () => {
    const c = resolveSeamlessnessConfig(baseMM());
    expect(c.standbyPullIntervalMs).toBe(30_000);
    expect(c.liveTailOutOfOrderTimeoutMs).toBe(60_000);
  });

  it('a lease somebody set stays, and the cadences still follow it', () => {
    const c = resolveSeamlessnessConfig(baseMM({ leaseTtlMs: 40_000 }));
    expect(c.leaseTtlMs).toBe(40_000);
    expect(c.standbyPullIntervalMs).toBe(20_000);
    expect(c.liveTailOutOfOrderTimeoutMs).toBe(40_000);
  });

  it.each([[1, 60_000], [2, 60_000], [4, 120_000], [6, 180_000], [60, 180_000]])(
    'with a failover after %i minutes the lease lasts %i ms', (failoverTimeoutMinutes, lease) => {
      expect(resolveSeamlessnessConfig(baseMM({ failoverTimeoutMinutes })).leaseTtlMs).toBe(lease);
    });

  it('leasePullIntervalMs defaults to 5s and honors an explicit override', () => {
    expect(resolveSeamlessnessConfig(baseMM()).leasePullIntervalMs).toBe(5_000);
    expect(resolveSeamlessnessConfig(baseMM({ leasePullIntervalMs: 2_000 })).leasePullIntervalMs).toBe(2_000);
  });

  it('explicit overrides win over defaults', () => {
    const c = resolveSeamlessnessConfig(baseMM({ liveTailTransport: 'git', liveTailMaxBytesPerTopic: 1024 }));
    expect(c.liveTailTransport).toBe('git');
    expect(c.liveTailMaxBytesPerTopic).toBe(1024);
  });
});

describe('who leads while a renewal is late', () => {
  const MISSED = 6; // the default of staleHolderTakeover
  const machine = (self: string, leaseTtlMs?: number) => {
    const { leaseTtlMs: ttl, failoverThresholdMs } = resolveSeamlessnessConfig(baseMM({ leaseTtlMs }));
    return new FencedLease({ selfMachineId: self, sign: () => `by-${self}`, verify: (_c, sig, holder) => sig === `by-${holder}` }, { leaseTtlMs: ttl, failoverThresholdMs });
  };
  /** Second by second after the last renewal: does the leader still lead, may the standby take the lead? */
  const silence = (leader: FencedLease, standby: FencedLease, seconds: number) => {
    const lease: LeaseRecord = leader.buildAcquisition(null, 0, 1);
    return Array.from({ length: seconds + 1 }, (_, s) => ({
      leads: leader.holdsValidLease(lease, lease.epoch, s * 1000),
      taken: standby.canAcquire(lease, new Set(), s * 1000, { monotonicNowMs: s * 1000, freshObservedMonoMs: 0, nonRenewalThresholdMs: standby.ttlMs * MISSED }).can,
    }));
  };

  it('a computer that is busy for two minutes costs nobody the lead', () => {
    const t = silence(machine('oak'), machine('pine'), 150);
    expect(t.every((x) => x.leads && !x.taken)).toBe(true);
  });

  it.each([['the new default leads, 60 s waits', undefined, 60_000, 180], ['60 s leads, the new default waits', 60_000, undefined, 60]])(
    '%s: never two leaders, and the lead is free right at its end', (_name, leading, waiting, end) => {
      const t = silence(machine('oak', leading), machine('pine', waiting), 400);
      expect(t.some((x) => x.leads && x.taken)).toBe(false);
      expect(t.findIndex((x) => x.taken)).toBe(end);
    });
});

describe('validateSeamlessnessInvariants', () => {
  it('default config is valid', () => {
    expect(validateSeamlessnessInvariants(resolveSeamlessnessConfig(baseMM()))).toEqual([]);
  });

  it('rejects standbyPullIntervalMs >= failoverThresholdMs/3', () => {
    // failoverThresholdMs = 900_000; /3 = 300_000. Set pull to 300_000 (boundary, must fail).
    const c = resolveSeamlessnessConfig(baseMM({ standbyPullIntervalMs: 300_000 }));
    const errs = validateSeamlessnessInvariants(c);
    expect(errs.some((e) => e.includes('failoverThresholdMs/3'))).toBe(true);
  });

  it('rejects standbyPullIntervalMs >= leaseTtlMs', () => {
    // pull must be < 40_000 AND < 300_000.
    const c = resolveSeamlessnessConfig(baseMM({ leaseTtlMs: 40_000, standbyPullIntervalMs: 50_000 }));
    const errs = validateSeamlessnessInvariants(c);
    expect(errs.some((e) => e.includes('leaseTtlMs'))).toBe(true);
  });

  it('rejects liveTailPushRateMs > liveTailMaxStalenessMs', () => {
    const c = resolveSeamlessnessConfig(baseMM({ liveTailPushRateMs: 10_000, liveTailMaxStalenessMs: 5_000 }));
    const errs = validateSeamlessnessInvariants(c);
    expect(errs.some((e) => e.includes('liveTailPushRateMs'))).toBe(true);
  });

  it('rejects non-positive cadences', () => {
    const c = resolveSeamlessnessConfig(baseMM({ ingressHeartbeatMs: 0 }));
    const errs = validateSeamlessnessInvariants(c);
    expect(errs.some((e) => e.includes('ingressHeartbeatMs'))).toBe(true);
  });

  it('rejects leasePullIntervalMs >= leaseTtlMs (anti-blinding bound)', () => {
    // leaseTtl default 180_000. A pull cadence at/over the TTL means a standby could
    // go a whole lease lifetime without actively pulling — defeats the purpose.
    const c = resolveSeamlessnessConfig(baseMM({ leasePullIntervalMs: 180_000 }));
    const errs = validateSeamlessnessInvariants(c);
    expect(errs.some((e) => e.includes('leasePullIntervalMs'))).toBe(true);
  });

  it('accepts a leasePullIntervalMs just under leaseTtlMs', () => {
    const c = resolveSeamlessnessConfig(baseMM({ leasePullIntervalMs: 179_999 }));
    expect(validateSeamlessnessInvariants(c)).toEqual([]);
  });

  it('rejects a non-positive leasePullIntervalMs', () => {
    const c = resolveSeamlessnessConfig(baseMM({ leasePullIntervalMs: 0 }));
    const errs = validateSeamlessnessInvariants(c);
    expect(errs.some((e) => e.includes('leasePullIntervalMs'))).toBe(true);
  });
});

describe('assertSeamlessnessInvariants', () => {
  it('returns the resolved config when valid', () => {
    const c = assertSeamlessnessInvariants(baseMM());
    expect(c.ingressHeartbeatMs).toBe(30_000);
  });

  it('throws SeamlessnessConfigError on a violating config', () => {
    expect(() => assertSeamlessnessInvariants(baseMM({ liveTailPushRateMs: 10_000, liveTailMaxStalenessMs: 5_000 }))).toThrow(
      SeamlessnessConfigError,
    );
  });
});

// ── exactlyOnceIngress ↔ session-pool stage coupling (2026-06-05) ────────
// Running a LIVE multi-machine pool without the ingress dedupe ledger is the
// incoherent configuration that let one "move to laptop" execute 4×. The
// default now follows the pool stage; an explicit value always wins.
describe('exactlyOnceIngress default coupling', () => {
  it('defaults OFF with no multiMachine config at all', () => {
    expect(resolveSeamlessnessConfig(undefined).exactlyOnceIngress).toBe(false);
  });

  it('defaults OFF while the pool ships dark/shadow', () => {
    expect(resolveSeamlessnessConfig({ sessionPool: { stage: 'dark' } } as never).exactlyOnceIngress).toBe(false);
    expect(resolveSeamlessnessConfig({ sessionPool: { stage: 'shadow' } } as never).exactlyOnceIngress).toBe(false);
  });

  it('defaults ON once the pool routes real traffic (live-transfer / rebalance)', () => {
    expect(resolveSeamlessnessConfig({ sessionPool: { stage: 'live-transfer' } } as never).exactlyOnceIngress).toBe(true);
    expect(resolveSeamlessnessConfig({ sessionPool: { stage: 'rebalance' } } as never).exactlyOnceIngress).toBe(true);
  });

  it('an explicit value always wins over the stage-derived default', () => {
    expect(resolveSeamlessnessConfig({ exactlyOnceIngress: false, sessionPool: { stage: 'live-transfer' } } as never).exactlyOnceIngress).toBe(false);
    expect(resolveSeamlessnessConfig({ exactlyOnceIngress: true, sessionPool: { stage: 'dark' } } as never).exactlyOnceIngress).toBe(true);
  });
});
