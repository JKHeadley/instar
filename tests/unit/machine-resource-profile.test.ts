/**
 * Unit tests for machineResourceProfile (docs/specs/resource-aware-placement.md §1).
 * Both sides of every boundary: size floor, override, unknown size, fresh vs stale
 * load, headroom line, pending heavy work, and the signal-only command classifier.
 */
import { describe, it, expect } from 'vitest';
import {
  profileOf, freshLoadPerCore, placementLoad, heavyHeadroom, heavyFit, effectivePending,
  inferWorkWeight, PendingHeavyWork, HEAVY_WORK_FLOOR, LOAD_REFERENCE_CORES, PENDING_HEAVY_TTL_MS,
  staleAdmittingLoadPerCore, LOAD_REPORT_STALE_OK_MS,
} from '../../src/core/machineResourceProfile.js';
import type { MachineCapacity } from '../../src/core/types.js';

const GIB = 1024 ** 3;
const NOW = Date.parse('2026-11-07T03:00:00.000Z');

function row(over: Partial<MachineCapacity> & { cores?: number | null; memGiB?: number | null; lpc?: number | null; reportAgeMs?: number } = {}): MachineCapacity {
  const { cores = 16, memGiB = 64, lpc, reportAgeMs = 10_000, ...rest } = over;
  return {
    machineId: 'm_x',
    online: true,
    clockSkewStatus: 'ok',
    routerReceivedAt: new Date(NOW - 5_000).toISOString(),
    loadReport: {
      bootId: 'b', seq: 1, sampleAgeMs: 0, platform: 'darwin',
      cores, totalMemBytes: memGiB === null ? null : memGiB * GIB,
      loadPerCore: lpc ?? null, cpuIdlePct: 50, memAvailablePct: 50, memPressureNative: 'normal',
      eventLoopLagP99Ms: 5, sessionsActive: 1, sessionsMax: 10, spawnCapSaturated: false,
      testRunnerSaturated: false, verdict: 'ok', uptimeS: 1000,
    },
    loadReportAgeMs: reportAgeMs,
    loadVerdict: 'ok',
    ...rest,
  } as MachineCapacity;
}

describe('profileOf — size floor and override', () => {
  it('a 16-core / 64 GB machine is heavy-capable (meets-floor)', () => {
    const p = profileOf(row());
    expect(p).toMatchObject({ heavyCapable: true, reason: 'meets-floor', cores: 16, memGiB: 64, source: 'load-report' });
  });
  it('the 10-core / 16 GB Mini is not (below-floor)', () => {
    expect(profileOf(row({ cores: 10, memGiB: 16 }))).toMatchObject({ heavyCapable: false, reason: 'below-floor' });
  });
  it('boundary: exactly 12 cores and 32 GiB qualifies; 11 cores or 31 GiB does not', () => {
    expect(profileOf(row({ cores: HEAVY_WORK_FLOOR.minCores, memGiB: HEAVY_WORK_FLOOR.minMemGiB })).heavyCapable).toBe(true);
    expect(profileOf(row({ cores: 11, memGiB: 64 })).heavyCapable).toBe(false);
    expect(profileOf(row({ cores: 16, memGiB: 31 })).heavyCapable).toBe(false);
  });
  it('registry hardware wins over the load report when both exist', () => {
    const p = profileOf(row({ cores: 4, memGiB: 8, hardware: { platform: 'darwin', arch: 'arm64', cpuModel: 'M4 Max', cpuCores: 16, totalMemBytes: 64 * GIB, hostname: 'h' } as MachineCapacity['hardware'] }));
    expect(p).toMatchObject({ source: 'hardware', cores: 16, heavyCapable: true });
  });
  it('unknown size is never heavy-capable', () => {
    expect(profileOf(row({ cores: null, memGiB: null }))).toMatchObject({ heavyCapable: false, reason: 'size-unknown', source: 'unknown' });
    expect(profileOf({ machineId: 'm', online: true, clockSkewStatus: 'ok' } as MachineCapacity).reason).toBe('size-unknown');
  });
  it('a stale report still describes size (size is static)', () => {
    expect(profileOf(row({ reportAgeMs: 10 * 60_000 })).heavyCapable).toBe(true);
  });
  it('override allow lifts the floor; override deny removes a big machine', () => {
    const mini = row({ cores: 10, memGiB: 16 });
    mini.loadReport!.heavyWork = 'allow';
    expect(profileOf(mini)).toMatchObject({ heavyCapable: true, reason: 'override-allow', override: 'allow' });
    const studio = row();
    studio.loadReport!.heavyWork = 'deny';
    expect(profileOf(studio)).toMatchObject({ heavyCapable: false, reason: 'override-deny' });
  });
});

describe('fresh per-core load — never from stale evidence', () => {
  it('uses a fresh report loadPerCore', () => {
    expect(freshLoadPerCore(row({ lpc: 0.7 }), NOW)).toBeCloseTo(0.7);
  });
  it('falls back to loadAvg/cores only with a fresh receipt', () => {
    expect(freshLoadPerCore(row({ reportAgeMs: 120_000, loadAvg: 8 }), NOW)).toBeCloseTo(0.5);
    expect(freshLoadPerCore(row({ reportAgeMs: 120_000, loadAvg: 8, routerReceivedAt: new Date(NOW - 120_000).toISOString() }), NOW)).toBeNull();
  });
  it('rejects a negative or non-finite load average (never reads as idle)', () => {
    expect(freshLoadPerCore(row({ reportAgeMs: 120_000, loadAvg: -3 }), NOW)).toBeNull();
    expect(freshLoadPerCore(row({ reportAgeMs: 120_000, loadAvg: Number.NaN }), NOW)).toBeNull();
  });
  it('an offline row has no fresh load', () => {
    expect(freshLoadPerCore(row({ reportAgeMs: 120_000, loadAvg: 2, online: false }), NOW)).toBeNull();
  });
});

describe('placementLoad — per-core at an 8-core reference scale', () => {
  it('per-core × 8: a 16-core machine at load 16 scores like an 8-core machine at load 8', () => {
    expect(placementLoad(row({ lpc: 1.0 }), 0, NOW)).toBeCloseTo(LOAD_REFERENCE_CORES);
  });
  it('without cores, a fresh raw load average is used as-is (today\'s value)', () => {
    const r = row({ cores: null, memGiB: null, reportAgeMs: 120_000, loadAvg: 5 });
    expect(placementLoad(r, 0, NOW)).toBe(5);
  });
  it('unmeasured → null', () => {
    expect(placementLoad(row({ reportAgeMs: 120_000 }), 0, NOW)).toBeNull();
  });
  it('pending heavy work adds per-core load', () => {
    expect(placementLoad(row({ lpc: 0.5 }), 1, NOW)).toBeCloseTo(8);
  });
});

describe('heavyHeadroom / heavyFit', () => {
  it('headroom at or below 1.0 per core; busy above it', () => {
    expect(heavyHeadroom(row({ lpc: 1.0 }), 0, NOW)).toBe('headroom');
    expect(heavyHeadroom(row({ lpc: 1.01 }), 0, NOW)).toBe('busy');
  });
  it('a fresh saturated or impaired verdict is busy whatever the number', () => {
    expect(heavyHeadroom(row({ lpc: 0.1, loadVerdict: 'saturated' }), 0, NOW)).toBe('busy');
    expect(heavyHeadroom(row({ lpc: 0.1, loadVerdict: 'impaired' }), 0, NOW)).toBe('busy');
  });
  it('no fresh load → load-unknown, and heavyFit refuses it', () => {
    const r = row({ reportAgeMs: 120_000 });
    expect(heavyHeadroom(r, 0, NOW)).toBe('load-unknown');
    expect(heavyFit(r, 0, NOW)).toMatchObject({ eligible: false, reason: 'load-unknown' });
  });
  it('pending items push a machine over the line', () => {
    expect(heavyFit(row({ lpc: 0.6 }), 0, NOW).eligible).toBe(true);
    expect(heavyFit(row({ lpc: 0.6 }), 1, NOW)).toMatchObject({ eligible: false, reason: 'machine-busy' });
  });
  it('a small idle machine is refused as too small; override allow admits it', () => {
    const mini = row({ cores: 10, memGiB: 16, lpc: 0.1 });
    expect(heavyFit(mini, 0, NOW)).toMatchObject({ eligible: false, reason: 'machine-too-small' });
    mini.loadReport!.heavyWork = 'allow';
    expect(heavyFit(mini, 0, NOW)).toMatchObject({ eligible: true, reason: 'fits' });
  });
  it('override allow does not admit a busy machine', () => {
    const mini = row({ cores: 10, memGiB: 16, lpc: 1.6 });
    mini.loadReport!.heavyWork = 'allow';
    expect(heavyFit(mini, 0, NOW)).toMatchObject({ eligible: false, reason: 'machine-busy' });
  });
});

describe('effectivePending', () => {
  it('takes the larger of the decider reservation and the fresh advertised count', () => {
    const r = row();
    r.loadReport!.heavyPending = 2;
    expect(effectivePending(r, 1)).toBe(2);
    expect(effectivePending(r, 3)).toBe(3);
  });
  it('ignores the advertised count from a stale report', () => {
    const r = row({ reportAgeMs: 120_000 });
    r.loadReport!.heavyPending = 5;
    expect(effectivePending(r, 0)).toBe(0);
  });
});

describe('PendingHeavyWork', () => {
  it('counts per machine, releases on a definite failure, and expires', () => {
    let t = 0;
    const p = new PendingHeavyWork(() => t);
    const a = p.record('m_a');
    p.record('m_a');
    p.record('m_b');
    expect(p.count('m_a')).toBe(2);
    p.release(a);
    expect(p.count('m_a')).toBe(1);
    t = PENDING_HEAVY_TTL_MS + 1;
    expect(p.count('m_a')).toBe(0);
    expect(p.count('m_b')).toBe(0);
  });
  it('is bounded', () => {
    const p = new PendingHeavyWork(() => 0, 3);
    for (let i = 0; i < 10; i++) p.record('m_a');
    expect(p.count('m_a')).toBe(3);
  });
});

describe('inferWorkWeight — signal only', () => {
  it.each([
    ['xcodebuild -scheme Instar build', 'xcodebuild'],
    ['xcrun simctl boot "iPhone 17"', 'simctl'],
    ['npm test', 'package test run'],
    ['pnpm run test:all', 'package test run'],
    ['npx vitest run', 'vitest (whole suite)'],
    ['npm run build', 'package build'],
    ['tsc -b', 'tsc --build'],
    ['cargo build --release', 'cargo build'],
    ['./gradlew assembleDebug', 'gradle'],
  ])('heavy: %s', (cmd, label) => {
    expect(inferWorkWeight(cmd)).toEqual({ weight: 'heavy', matched: label });
  });
  it.each([
    'npx vitest run tests/unit/machine-resource-profile.test.ts',
    'git status',
    'curl -s http://localhost:4042/health',
    'ls -la',
  ])('not heavy: %s', (cmd) => {
    expect(inferWorkWeight(cmd)).toEqual({ weight: 'standard', matched: null });
  });
  it('returns only the label, never the input, and handles non-strings', () => {
    const r = inferWorkWeight('SECRET=abc npm test');
    expect(JSON.stringify(r)).not.toContain('SECRET');
    expect(inferWorkWeight(undefined as unknown as string)).toEqual({ weight: 'standard', matched: null });
  });
});

describe('stale-but-admitting reading (CMT-2082): a missed heartbeat is not an unknown machine', () => {
  // A REGISTRY-shaped stale row: MachinePoolRegistry rewrites the row verdict to 'unknown' once the
  // report is past the fresh bound and keeps the report itself; the receipt is old too, so the
  // loadAvg fallback is off and only the report's own content can admit.
  type RV = 'ok' | 'elevated' | 'saturated' | 'impaired' | 'unknown';
  const stale = (reportAgeMs: number, reportVerdict: RV, lpc = 0.4, extra: Record<string, unknown> = {}) => {
    const r = row({ lpc, reportAgeMs, loadVerdict: 'unknown', routerReceivedAt: new Date(NOW - reportAgeMs).toISOString(), loadAvg: undefined as never });
    return { ...r, loadReport: { ...r.loadReport!, verdict: reportVerdict, ...extra } } as MachineCapacity;
  };

  // Only the Local Verify peer seam passes this option; every other caller stays fresh-only.
  const PEER = { staleAdmitting: true } as const;

  it('without the peer-seam option a stale-but-admitting row stays load-unknown (session placement unchanged)', () => {
    const r = stale(89_000, 'ok');
    expect(heavyHeadroom(r, 0, NOW)).toBe('load-unknown');
    expect(heavyFit(r, 0, NOW)).toMatchObject({ eligible: false, reason: 'load-unknown', loadPerCore: null });
    expect(heavyFit(r, 0, NOW, 0, { staleAdmitting: false })).toMatchObject({ eligible: false, reason: 'load-unknown' });
  });

  it('the bound is two minutes, beside the one-minute fresh bound', () => {
    expect(LOAD_REPORT_STALE_OK_MS).toBe(120_000);
  });

  it('a registry-shaped 89 s row (row verdict unknown, report verdict ok) admits, and heavyFit says load-stale-ok', () => {
    const r = stale(89_000, 'ok');
    expect(r.loadVerdict).toBe('unknown');
    expect(freshLoadPerCore(r, NOW)).toBeNull();
    expect(staleAdmittingLoadPerCore(r, NOW)).toBe(0.4);
    expect(heavyHeadroom(r, 0, NOW, 0, PEER)).toBe('headroom');
    expect(heavyFit(r, 0, NOW, 0, PEER)).toMatchObject({ eligible: true, reason: 'load-stale-ok', loadPerCore: 0.4 });
  });

  it('both edges: exactly 60 s is still fresh (fits); 60.001 s and exactly 120 s admit stale; 120.001 s is unknown', () => {
    expect(heavyFit(stale(60_000, 'ok'), 0, NOW, 0, PEER)).toMatchObject({ eligible: true, reason: 'fits' });
    expect(staleAdmittingLoadPerCore(stale(60_000, 'ok'), NOW)).toBeNull();
    expect(heavyFit(stale(60_001, 'ok'), 0, NOW, 0, PEER)).toMatchObject({ eligible: true, reason: 'load-stale-ok' });
    expect(heavyFit(stale(120_000, 'ok'), 0, NOW, 0, PEER)).toMatchObject({ eligible: true, reason: 'load-stale-ok' });
    expect(heavyFit(stale(120_001, 'ok'), 0, NOW, 0, PEER)).toMatchObject({ eligible: false, reason: 'load-unknown' });
    expect(heavyFit(stale(150_000, 'ok'), 0, NOW, 0, PEER)).toMatchObject({ eligible: false, reason: 'load-unknown' });
  });

  it('an elevated report admits when the number fits; a stale busy number is busy', () => {
    expect(heavyFit(stale(89_000, 'elevated'), 0, NOW, 0, PEER)).toMatchObject({ eligible: true, reason: 'load-stale-ok' });
    expect(heavyFit(stale(89_000, 'elevated', 1.4), 0, NOW, 0, PEER)).toMatchObject({ eligible: false, reason: 'machine-busy' });
  });

  it("the report's own saturated, impaired or unknown verdict never admits (the row verdict is unknown either way)", () => {
    for (const v of ['saturated', 'impaired', 'unknown'] as const) {
      expect(staleAdmittingLoadPerCore(stale(89_000, v), NOW)).toBeNull();
      expect(heavyFit(stale(89_000, v), 0, NOW, 0, PEER)).toMatchObject({ eligible: false, reason: 'load-unknown' });
    }
    // A fresh saturated row is busy as before (the pre-existing row-verdict line).
    expect(heavyFit(row({ lpc: 0.4, loadVerdict: 'saturated' }), 0, NOW, 0, PEER)).toMatchObject({ eligible: false, reason: 'machine-busy' });
  });

  it("the same stale report's refusals ride with its number: short of memory, refusing work, heavy work pending", () => {
    expect(staleAdmittingLoadPerCore(stale(89_000, 'ok', 0.4, { memoryPressured: true }), NOW)).toBeNull();
    expect(staleAdmittingLoadPerCore(stale(89_000, 'ok', 0.4, { admissionEnforced: true, acceptingWork: false }), NOW)).toBeNull();
    expect(staleAdmittingLoadPerCore(stale(89_000, 'ok', 0.4, { heavyPending: 1 }), NOW)).toBeNull();
    // Not enforced, or no pending: the number still admits.
    expect(staleAdmittingLoadPerCore(stale(89_000, 'ok', 0.4, { admissionEnforced: false, acceptingWork: false }), NOW)).toBe(0.4);
    expect(staleAdmittingLoadPerCore(stale(89_000, 'ok', 0.4, { heavyPending: 0, memoryPressured: false }), NOW)).toBe(0.4);
    for (const extra of [{ memoryPressured: true }, { admissionEnforced: true, acceptingWork: false }, { heavyPending: 2 }]) {
      expect(heavyFit(stale(89_000, 'ok', 0.4, extra), 0, NOW, 0, PEER)).toMatchObject({ eligible: false, reason: 'load-unknown' });
    }
  });

  it('fresh first: a fresh reading reads fits and the stale read is never a second source', () => {
    expect(heavyFit(row({ lpc: 0.4 }), 0, NOW, 0, PEER)).toMatchObject({ eligible: true, reason: 'fits' });
    expect(staleAdmittingLoadPerCore(row({ lpc: 0.4 }), NOW)).toBeNull();
  });

  it('an offline row never admits on a stale reading', () => {
    expect(staleAdmittingLoadPerCore({ ...stale(89_000, 'ok'), online: false }, NOW)).toBeNull();
    expect(heavyFit({ ...stale(89_000, 'ok'), online: false }, 0, NOW, 0, PEER).eligible).toBe(false);
  });
});
