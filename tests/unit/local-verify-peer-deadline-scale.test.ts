import { describe, it, expect } from 'vitest';
import {
  DEADLINE_SCALE_MAX,
  DEADLINE_SCALE_MIN,
  BASE_PEER_MAX_RUN_MS,
  PEER_HOLD_POLL_MS,
  PEER_IMPORT_GRACE_MS,
  isValidDeadlineScale,
  peerAttemptHoldUntil,
  sameEffectiveLimits,
  scaledPeerLimits,
} from '../../src/localVerify/peerDeadlineScale.js';
import { LOCAL_VERIFY_DEADLINES, computePolicyHash } from '../../src/localVerify/policy.js';
import { PEER_LIMITS } from '../../src/localVerify/peer.js';

const MIN = 60_000;

describe('peer deadline scale (CMT-2085 D1)', () => {
  it('base run bound mirrors PEER_LIMITS.maxRunMs', () => {
    expect(BASE_PEER_MAX_RUN_MS).toBe(PEER_LIMITS.maxRunMs);
  });

  it('scale 1 is the identity on every field', () => {
    const l = scaledPeerLimits(1);
    expect(sameEffectiveLimits(l.deadlines, LOCAL_VERIFY_DEADLINES)).toBe(true);
    expect(l.maxRunMs).toBe(PEER_LIMITS.maxRunMs);
  });

  it('scale 2 doubles lanes, build, npm ci, total and run bound; not fetch or git', () => {
    const l = scaledPeerLimits(2);
    expect(l.deadlines.lanes).toEqual({
      unit: 2 * LOCAL_VERIFY_DEADLINES.lanes.unit,
      integration: 2 * LOCAL_VERIFY_DEADLINES.lanes.integration,
      e2e: 2 * LOCAL_VERIFY_DEADLINES.lanes.e2e,
    });
    expect(l.deadlines.buildLintMs).toBe(30 * MIN);
    expect(l.deadlines.npmCiMs).toBe(20 * MIN);
    expect(l.deadlines.totalActiveMs).toBe(240 * MIN);
    expect(l.maxRunMs).toBe(120 * MIN);
    expect(l.deadlines.fetchMs).toBe(LOCAL_VERIFY_DEADLINES.fetchMs);
    expect(l.deadlines.gitStepMs).toBe(LOCAL_VERIFY_DEADLINES.gitStepMs);
  });

  it('every field is non-decreasing over [1, 2] and no lane exceeds the total', () => {
    let prev = scaledPeerLimits(1);
    for (let s = 1.1; s <= 2.0001; s += 0.1) {
      const scale = Math.min(2, Math.round(s * 10) / 10);
      const cur = scaledPeerLimits(scale);
      for (const k of ['npmCiMs', 'buildLintMs', 'totalActiveMs', 'fetchMs', 'gitStepMs'] as const) {
        expect(cur.deadlines[k]).toBeGreaterThanOrEqual(prev.deadlines[k]);
      }
      for (const lane of Object.keys(cur.deadlines.lanes) as Array<keyof typeof cur.deadlines.lanes>) {
        expect(cur.deadlines.lanes[lane]).toBeGreaterThanOrEqual(prev.deadlines.lanes[lane]);
        expect(cur.deadlines.lanes[lane]).toBeLessThanOrEqual(cur.deadlines.totalActiveMs);
      }
      expect(cur.maxRunMs).toBeGreaterThanOrEqual(prev.maxRunMs);
      prev = cur;
    }
  });

  it('accepts only finite numbers in [1, 2]', () => {
    for (const ok of [1, 1.5, 2]) expect(isValidDeadlineScale(ok)).toBe(true);
    for (const bad of [0.5, 2.5, 0, -1, Number.NaN, Number.POSITIVE_INFINITY, '2', null, undefined]) {
      expect(isValidDeadlineScale(bad)).toBe(false);
    }
    expect(() => scaledPeerLimits(2.5)).toThrow(RangeError);
    expect(DEADLINE_SCALE_MIN).toBe(1);
    expect(DEADLINE_SCALE_MAX).toBe(2);
  });

  it('the per-attempt hold is run bound + 5 min import grace + one poll (126 min at scale 2)', () => {
    expect(PEER_IMPORT_GRACE_MS).toBe(5 * MIN);
    expect(PEER_HOLD_POLL_MS).toBe(MIN);
    expect(peerAttemptHoldUntil(0, 2)).toBe(126 * MIN);
    expect(peerAttemptHoldUntil(1000, 1)).toBe(1000 + 66 * MIN);
  });

  it('the policy hash does not depend on the scale', () => {
    const before = computePolicyHash();
    scaledPeerLimits(2);
    expect(computePolicyHash()).toBe(before);
  });

  it('sameEffectiveLimits detects a single differing lane', () => {
    const a = scaledPeerLimits(2).deadlines;
    const b = { ...a, lanes: { ...a.lanes, integration: a.lanes.integration + 1 } };
    expect(sameEffectiveLimits(a, b)).toBe(false);
  });
});

import { clampLoadReport, deriveLoadVerdict, loadReportSignals, windowedIdle } from '../../src/core/machineLoadReport.js';

describe('windowed processor idle (CMT-2085 D2)', () => {
  it('is the minimum of the last 3 non-null samples, absent under 2', () => {
    expect(windowedIdle([{ cpuIdlePct: null }])).toEqual({});
    expect(windowedIdle([{ cpuIdlePct: null }, { cpuIdlePct: 40 }])).toEqual({});
    expect(windowedIdle([{ cpuIdlePct: 50 }, { cpuIdlePct: 40 }])).toEqual({ cpuIdlePctWindow: 40 });
    expect(windowedIdle([{ cpuIdlePct: 5 }, { cpuIdlePct: 50 }, { cpuIdlePct: 60 }, { cpuIdlePct: 55 }])).toEqual({ cpuIdlePctWindow: 50 });
  });
  it('the receive clamp keeps a valid window, drops an invalid one, and is byte-identical without it', () => {
    const minimal = { bootId: 'b', seq: 1, sampleAgeMs: 0 };
    expect(clampLoadReport({ ...minimal, cpuIdlePctWindow: 33 })).toMatchObject({ cpuIdlePctWindow: 33 });
    expect(clampLoadReport({ ...minimal, cpuIdlePctWindow: 150 })).not.toHaveProperty('cpuIdlePctWindow');
    expect(clampLoadReport({ ...minimal, cpuIdlePctWindow: 'x' })).not.toHaveProperty('cpuIdlePctWindow');
    expect(clampLoadReport({ ...minimal })).not.toHaveProperty('cpuIdlePctWindow');
  });
});

import { PEER_RESTART_HOLD_MAX_MS, PEER_RESTART_HOLD_MS, peerEntryHoldBound } from '../../src/core/PlannedRestartVerifyGuard.js';

describe('per-attempt restart hold bound (CMT-2085 D1)', () => {
  it('the cap equals 2 x run bound + import grace + one poll, inside the 3 h request ceiling', () => {
    expect(PEER_RESTART_HOLD_MAX_MS).toBe(2 * PEER_LIMITS.maxRunMs + PEER_IMPORT_GRACE_MS + PEER_HOLD_POLL_MS);
    expect(PEER_RESTART_HOLD_MAX_MS).toBeLessThan(3 * 60 * MIN);
    expect(peerAttemptHoldUntil(0, 2)).toBe(PEER_RESTART_HOLD_MAX_MS);
  });
  it('an entry with holdUntil holds to it; without one keeps 61 min; never past the cap', () => {
    expect(peerEntryHoldBound(0, 126 * MIN)).toBe(126 * MIN);
    expect(peerEntryHoldBound(0, undefined)).toBe(PEER_RESTART_HOLD_MS);
    expect(peerEntryHoldBound(0, 999 * MIN)).toBe(PEER_RESTART_HOLD_MAX_MS);
    expect(peerEntryHoldBound(1000, 500)).toBe(1000 + PEER_RESTART_HOLD_MS);
    expect(peerEntryHoldBound(0, 'x')).toBe(PEER_RESTART_HOLD_MS);
  });
  it('the hold is at or above the scaled run bound + grace + poll for every scale in range', () => {
    for (let s = 1; s <= 2.0001; s += 0.1) {
      const scale = Math.min(2, Math.round(s * 10) / 10);
      const want = peerAttemptHoldUntil(0, scale);
      expect(peerEntryHoldBound(0, want)).toBe(want);
      expect(want).toBeGreaterThanOrEqual(scaledPeerLimits(scale).maxRunMs + 6 * MIN);
    }
  });
});

import { carrierScale } from '../../src/localVerify/peerDeadlineScale.js';
import { parsePeers } from '../../src/localVerify/peer.js';
import { PEER_BUSY_OVERRIDABLE, peerRecordScaleRefusal, receiptDeadlineMs, remoteRunBoundMs } from '../../src/localVerify/LocalVerifyService.js';
import { validateRecord } from '../../src/localVerify/record.js';

describe('carriers and coordinator reads (CMT-2085 D1)', () => {
  it('carrierScale reads a valid scale and treats absent or malformed as 1', () => {
    expect(carrierScale({ deadlineScale: 2 })).toBe(2);
    expect(carrierScale({ deadlineScale: 1.5 })).toBe(1.5);
    for (const bad of [undefined, 3, 0.5, Number.NaN, '2']) expect(carrierScale({ deadlineScale: bad })).toBe(1);
    expect(carrierScale(null)).toBe(1);
  });

  it('parsePeers carries a scale above 1 and busyLoadPerCore in range; out of range is ignored and named, the peer kept', () => {
    const peers = parsePeers([
      { machineId: 'a', url: 'http://a:4042', deadlineScale: 2, busyLoadPerCore: 2.5 },
      { machineId: 'b', url: 'http://b:4042', deadlineScale: 1 },
      { machineId: 'c', url: 'http://c:4042', deadlineScale: 3, busyLoadPerCore: 9 },
    ], 'self');
    expect(peers).toEqual([
      { machineId: 'a', url: 'http://a:4042', deadlineScale: 2, busyLoadPerCore: 2.5 },
      { machineId: 'b', url: 'http://b:4042' },
      { machineId: 'c', url: 'http://c:4042', ignoredFields: ['deadlineScale', 'busyLoadPerCore'] },
    ]);
  });

  it('the run bound follows the marker scale (60 min unscaled, 120 at scale 2)', () => {
    expect(remoteRunBoundMs({})).toBe(60 * MIN);
    expect(remoteRunBoundMs({ deadlineScale: 2 })).toBe(120 * MIN);
    expect(remoteRunBoundMs({ deadlineScale: 9 })).toBe(60 * MIN);
  });

  it('receipt deadline = max(sentAt + bound, doneObservedAt + 5 min)', () => {
    expect(receiptDeadlineMs({ sentAt: 0 })).toBe(60 * MIN);
    expect(receiptDeadlineMs({ sentAt: 0, doneObservedAt: 10 * MIN })).toBe(60 * MIN); // early result waits to the bound
    expect(receiptDeadlineMs({ sentAt: 0, doneObservedAt: 58 * MIN })).toBe(63 * MIN); // late result gets 5 min
    expect(receiptDeadlineMs({ sentAt: 0, deadlineScale: 2, doneObservedAt: 119 * MIN })).toBe(124 * MIN);
  });

  it('import check: matching limits pass; missing, differing scale or differing deadlines refuse', () => {
    const scaled = { effectiveLimits: { scale: 2, deadlines: scaledPeerLimits(2).deadlines } };
    expect(peerRecordScaleRefusal({}, {})).toBeNull();
    expect(peerRecordScaleRefusal(scaled, { deadlineScale: 2 })).toBeNull();
    expect(peerRecordScaleRefusal({}, { deadlineScale: 2 })).toBe('limits-missing');
    expect(peerRecordScaleRefusal(scaled, {})).toBe('scale-differs');
    expect(peerRecordScaleRefusal({ effectiveLimits: { scale: 1.5, deadlines: scaledPeerLimits(1.5).deadlines } }, { deadlineScale: 2 })).toBe('scale-differs');
    const off = scaledPeerLimits(2).deadlines;
    expect(peerRecordScaleRefusal({ effectiveLimits: { scale: 2, deadlines: { ...off, lanes: { ...off.lanes, unit: off.lanes.unit + 1 } } } }, { deadlineScale: 2 })).toBe('limits-differ');
    expect(peerRecordScaleRefusal({ effectiveLimits: { scale: 7, deadlines: off } }, { deadlineScale: 2 })).toBe('scale-out-of-range');
  });

  it('the record shape check accepts valid effectiveLimits and refuses a malformed one', () => {
    const base = { repo: 'x/y' } as Record<string, unknown>;
    const errs = (r: Record<string, unknown>) => { const v = validateRecord(r); return v.ok ? [] : v.errors; };
    expect(errs({ ...base, effectiveLimits: { scale: 2, deadlines: scaledPeerLimits(2).deadlines } })).not.toContain('effectiveLimits');
    expect(errs({ ...base, effectiveLimits: { scale: 3, deadlines: scaledPeerLimits(2).deadlines } })).toContain('effectiveLimits');
    expect(errs({ ...base, effectiveLimits: { scale: 2, deadlines: { fetchMs: 1 } } })).toContain('effectiveLimits');
  });
});

import { heavyFit, peerBusyReading, HEAVY_WORK_FLOOR } from '../../src/core/machineResourceProfile.js';
import type { MachineCapacity } from '../../src/core/types.js';

describe('processor-idle busy reading at the peer seam (CMT-2085 D2)', () => {
  const NOW = 1_800_000_000_000;
  // A big heavy-capable machine (16 cores, 64 GiB) with a fresh report.
  const cap = (o: { lpc: number; win?: number; verdict?: string; cores?: number }): MachineCapacity => ({
    machineId: 'm', online: true, clockSkewStatus: 'ok', routerReceivedAt: new Date(NOW - 5_000).toISOString(),
    loadVerdict: o.verdict ?? 'ok', loadReportAgeMs: 5_000,
    loadReport: {
      bootId: 'b', seq: 1, sampleAgeMs: 0, platform: 'darwin', cores: o.cores ?? 16, totalMemBytes: 64 * 1024 ** 3,
      loadPerCore: o.lpc, cpuIdlePct: 50, memAvailablePct: 50, memPressureNative: 'normal', eventLoopLagP99Ms: 5,
      sessionsActive: 1, sessionsMax: 10, spawnCapSaturated: false, testRunnerSaturated: false, verdict: o.verdict ?? 'ok', uptimeS: 1000,
      ...(o.win !== undefined ? { cpuIdlePctWindow: o.win } : {}),
    },
  } as unknown as MachineCapacity);
  const SEAM = { busyRule: 'cpu-first' } as const;

  it('the idle line is 20 points', () => { expect(HEAVY_WORK_FLOOR.minCpuIdlePct).toBe(20); });

  it('windowed idle 15 is busy whatever the load; idle 50 with load 4 per core has room (the Laptop case)', () => {
    expect(peerBusyReading(cap({ lpc: 0.1, win: 15 }), 0, NOW)).toBe('machine-busy-cpu');
    expect(peerBusyReading(cap({ lpc: 4, win: 50 }), 0, NOW)).toBe('room');
    expect(heavyFit(cap({ lpc: 4, win: 50 }), 0, NOW, 0, SEAM)).toMatchObject({ eligible: true, reason: 'fits' });
    expect(heavyFit(cap({ lpc: 0.1, win: 15 }), 0, NOW, 0, SEAM)).toMatchObject({ eligible: false, reason: 'machine-busy-cpu' });
  });

  it('one pending item charges 50 points on 16 and on 8 cores; extraLoadPerCore converts to points', () => {
    expect(peerBusyReading(cap({ lpc: 0.1, win: 69 }), 1, NOW)).toBe('machine-busy-cpu');
    expect(peerBusyReading(cap({ lpc: 0.1, win: 70 }), 1, NOW)).toBe('room');
    expect(peerBusyReading(cap({ lpc: 0.1, win: 70, cores: 8 }), 1, NOW)).toBe('room');
    expect(peerBusyReading(cap({ lpc: 0.1, win: 39 }), 0, NOW, 0.2)).toBe('machine-busy-cpu');
  });

  it('no window falls back to load average; busyLoadPerCore 4 admits 3.5 per core only there', () => {
    expect(peerBusyReading(cap({ lpc: 1.2 }), 0, NOW)).toBe('machine-busy');
    expect(peerBusyReading(cap({ lpc: 3.5 }), 0, NOW, 0, 4)).toBe('room');
    expect(peerBusyReading(cap({ lpc: 3.5, win: 10 }), 0, NOW, 0, 4)).toBe('machine-busy-cpu'); // never a waiver of the idle rule
    expect(peerBusyReading(cap({ lpc: 3.5 }), 0, NOW, 0, 9)).toBe('machine-busy'); // out of range: the floor
  });

  it('saturated and impaired refuse first with their own reason at the seam; elsewhere they stay machine-busy', () => {
    for (const v of ['saturated', 'impaired']) {
      expect(heavyFit(cap({ lpc: 0.1, win: 90, verdict: v }), 0, NOW, 0, SEAM)).toMatchObject({ eligible: false, reason: 'machine-saturated' });
      expect(heavyFit(cap({ lpc: 0.1, win: 90, verdict: v }), 0, NOW)).toMatchObject({ eligible: false, reason: 'machine-busy' });
    }
  });

  it('an unmeasured machine is load-unknown only while online with a report received in the last two minutes; otherwise machine-offline', () => {
    const row = (over: Partial<MachineCapacity>): MachineCapacity => ({ ...cap({ lpc: 0.1 }), loadVerdict: 'unknown', loadReportAgeMs: 10 * 60_000, ...over });
    const at = (ageMs: number) => new Date(NOW - ageMs).toISOString();
    const reason = (m: MachineCapacity, opts?: { busyRule: 'cpu-first' }) => heavyFit(m, 0, NOW, 0, opts).reason;
    expect(reason(row({ loadReportReceivedAt: at(5_000) }), SEAM)).toBe('load-unknown');
    expect(reason(row({ loadReportReceivedAt: at(120_000) }), SEAM)).toBe('load-unknown');
    expect(reason(row({ loadReportReceivedAt: at(120_001) }), SEAM)).toBe('machine-offline'); // still `online` by the 15-minute window
    expect(reason(row({ loadReportReceivedAt: at(5_000), online: false }), SEAM)).toBe('machine-offline');
    // A relayed heartbeat re-stamps the row but carries no report: still offline.
    expect(reason(row({ loadReportReceivedAt: at(600_000), routerReceivedAt: at(1_000) }), SEAM)).toBe('machine-offline');
    expect(reason(row({ loadReportReceivedAt: undefined }), SEAM)).toBe('machine-offline');
    expect(reason(row({ loadReportReceivedAt: 'nonsense' }), SEAM)).toBe('machine-offline');
    expect(reason(row({ loadReportReceivedAt: at(600_000), online: false }))).toBe('load-unknown'); // without the option: unchanged
    expect(PEER_BUSY_OVERRIDABLE.has('machine-offline')).toBe(false);
  });

  it('a report over 60 s old that carries idle 90 is never read as room; at exactly 60 s it still is', () => {
    const aged = (ms: number, over: Partial<MachineCapacity> = {}): MachineCapacity => ({ ...cap({ lpc: 0.1, win: 90 }), loadReportAgeMs: ms, loadReportReceivedAt: new Date(NOW - 5_000).toISOString(), ...over });
    expect(peerBusyReading(aged(60_000), 0, NOW)).toBe('room');
    expect(peerBusyReading(aged(60_001), 0, NOW)).toBe('load-unknown');
    expect(heavyFit(aged(60_001), 0, NOW, 0, SEAM)).toMatchObject({ eligible: false, reason: 'load-unknown' });
    // With a recent heartbeat load average it falls back to that, not to the stale idle 90.
    expect(peerBusyReading(aged(60_001, { loadAvg: 32 }), 0, NOW)).toBe('machine-busy');
  });

  it('boundaries: idle minus charge at 20 has room and 19.9 is busy; load equal to busyLoadPerCore has room and just over is busy', () => {
    expect(peerBusyReading(cap({ lpc: 0.1, win: 20 }), 0, NOW)).toBe('room');
    expect(peerBusyReading(cap({ lpc: 0.1, win: 19.9 }), 0, NOW)).toBe('machine-busy-cpu');
    expect(peerBusyReading(cap({ lpc: 0.1, win: 69.9 }), 1, NOW)).toBe('machine-busy-cpu');
    expect(peerBusyReading(cap({ lpc: 4 }), 0, NOW, 0, 4)).toBe('room');
    expect(peerBusyReading(cap({ lpc: 4.01 }), 0, NOW, 0, 4)).toBe('machine-busy');
  });

  it('loadReportSignals names the saturated signals of the latest sample (audit only), in step with the verdict table', () => {
    const r = (over: Record<string, unknown>) => ({ ...cap({ lpc: 0.1 }).loadReport!, ...over });
    expect(loadReportSignals(r({}))).toEqual([]);
    // Each name is the same predicate the verdict uses: alone it reads elevated, with load-high it reads saturated.
    const one: Array<[string, Record<string, unknown>]> = [
      ['cpu-idle-low', { cpuIdlePct: 1 }], ['load-high', { loadPerCore: 20 }], ['loop-lag-high', { eventLoopLagP99Ms: 400 }], ['memory-short', { memPressureNative: 'warn' }],
    ];
    const verdict = (over: Record<string, unknown>) => { const s = { atMs: 0, ...r(over) } as never; return deriveLoadVerdict([s, s], { inGrace: false }); };
    for (const [name, over] of one) {
      expect(loadReportSignals(r(over))).toEqual([name]);
      expect(verdict(over)).toBe('elevated');
      if (name !== 'load-high') expect(verdict({ ...over, loadPerCore: 20 })).toBe('saturated');
    }
    expect(loadReportSignals(r({ loadPerCore: 20, eventLoopLagP99Ms: 400 }))).toEqual(['load-high', 'loop-lag-high']);
    expect(loadReportSignals(r({ sessionsActive: 9, sessionsMax: 10 }))).toEqual(['sessions-full']);
    expect(loadReportSignals(r({ sessionsActive: 8, sessionsMax: 10 }))).toEqual([]);
    // Swap counts only with live paging, from the report's bytes: 12.5 % of 64 GiB.
    expect(loadReportSignals(r({ swapUsedBytes: 8 * 1024 ** 3, swapActive: true }))).toEqual(['memory-short']);
    expect(loadReportSignals(r({ swapUsedBytes: 8 * 1024 ** 3, swapActive: false }))).toEqual([]);
    expect(loadReportSignals(r({ swapUsedBytes: 1024 ** 3, swapActive: true }))).toEqual([]);
    expect(loadReportSignals(r({ loadPerCore: null, cpuIdlePct: null, eventLoopLagP99Ms: null, sessionsActive: null }))).toEqual([]);
  });

  it('without the option heavyFit is unchanged: a busy load average stays machine-busy even with a high idle window', () => {
    expect(heavyFit(cap({ lpc: 4, win: 50 }), 0, NOW)).toMatchObject({ eligible: false, reason: 'machine-busy' });
    expect(heavyFit(cap({ lpc: 0.1, win: 15 }), 0, NOW)).toMatchObject({ eligible: true, reason: 'fits' });
  });
});

import fs from 'node:fs';
import path from 'node:path';

describe('every run-bound, backstop and hold read is routed through the scale (CMT-2085 D1 grep pin)', () => {
  it('LocalVerifyService reads the constants only where the design allows', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'localVerify', 'LocalVerifyService.ts'), 'utf-8');
    const code = src.split('\n').filter((l) => !/^\s*(\*|\/\/)/.test(l)); // comments do not count
    const hits = (name: string) => code.filter((l) => l.includes(name)).map((l) => l.trim());
    // The arbitration expiry stays at the constant: an arbitration is scale 1 by rule.
    expect(hits('PEER_LIMITS.maxRunMs')).toEqual([expect.stringContaining('const expired = this.now() - a.sentAt > PEER_LIMITS.maxRunMs')]);
    // The backstop is read only inside remoteAttemptEnds, which a scaled attempt never enters.
    expect(hits('PEER_LIMITS.backstopMs')).toHaveLength(1);
    // Hold reads go through peerEntryHoldBound / peerAttemptHoldUntil.
    expect(hits('PEER_RESTART_HOLD_MS')).toEqual([]);
  });
});

describe('the server peer seam opts into the processor-idle rule (CMT-2085 D2 source pin)', () => {
  it('passes busyRule cpu-first to heavyFit; without it a saturated machine reads machine-busy, which the opt-in overrides', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'commands', 'server.ts'), 'utf-8');
    const at = src.indexOf('peerFit: (machineId');
    expect(at).toBeGreaterThan(0);
    expect(src.slice(at, at + 2400)).toMatch(/heavyFit\([^;]*busyRule: 'cpu-first'/);
    expect(src.slice(at, at + 2400)).toMatch(/verdict: cap\.loadVerdict \?\? null, signals: cap\.loadReport && cap\.loadVerdict !== 'unknown' \? loadReportSignals\(cap\.loadReport\) : null/);
  });
});
