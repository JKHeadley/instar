import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { LeaseLapseRecorder, LEASE_LAPSE_QUIET_CLOSE_MS, LEASE_LAPSE_LOG_MAX_BYTES } from '../../src/core/LeaseLapseRecorder.js';
import { classifyLeaseWireError } from '../../src/core/leaseWireErrorClass.js';
import type { LeaseLapseState } from '../../src/core/LeaseCoordinator.js';

function state(over: Partial<LeaseLapseState> = {}): LeaseLapseState {
  return {
    holds: false, verdict: 'suspended', epoch: 7, ownVerifiedLeaseAtEpoch: true, foreignVerifiedHolder: null,
    higherEpochEvidence: false, relinquishedSinceConfirm: false, ownEpochAcquisitions: 1, ownAcquiredEpochs: [7],
    lastRecoveryPath: null, msSinceConfirmedRenewal: 70_000, ttlMs: 60_000, ...over,
  };
}

function rig(opts: { eventLoop?: boolean } = {}) {
  const lines: Array<Record<string, unknown>> = [];
  let now = 1_800_000_000_000;
  let mono = 50_000;
  let s: LeaseLapseState | null = state();
  let rotationChecks = 0;
  const rec = new LeaseLapseRecorder({
    filePath: '/dev/null',
    machineId: () => 'm_self',
    readState: () => s,
    lastTransitionReason: () => 'lease-tick',
    eventLoopWindowSince: () => (opts.eventLoop === false ? null : (since: number) => ({ status: 'ok' as const, maxMs: 74_000, maxWindowP99Ms: 900, ringStartAt: since - 1, lastWindowEndAt: now - 2_000, unsampledFromMs: null })),
    renewTimerMaxGapSince: () => 74_000,
    media: () => ({ peers: [{ peer: 'm_mini', lastOkAt: now - 80_000, consecutiveFailures: 9, lastErrorClass: 'timeout' }], git: { lastOkAt: null, lastErrorClass: 'refused' } }),
    monoNow: () => mono,
    now: () => now,
    store: { appendObject: (o) => lines.push(o as Record<string, unknown>), checkRotationNow: () => { rotationChecks++; return false; } },
  });
  return {
    rec, lines,
    advance: (ms: number) => { now += ms; mono += ms; },
    setState: (v: LeaseLapseState | null) => { s = v; },
    rotationChecks: () => rotationChecks,
  };
}

describe('LeaseLapseRecorder', () => {
  it('writes a boot line with a fresh per-process id and checks rotation at construction', () => {
    const r = rig();
    expect(r.lines[0]).toMatchObject({ kind: 'boot', schemaVersion: 1, machineId: 'm_self' });
    expect(r.lines[0].processId).toBe(r.rec.processId);
    expect(r.rotationChecks()).toBe(1);
    expect(rig().rec.processId).not.toBe(r.rec.processId);
  });

  it('opens one episode with measurements at the first lapse edge', () => {
    const r = rig();
    r.rec.onHoldingEdge(true); // establishes the holding clock pair
    r.advance(30_000);
    r.rec.onHoldingEdge(false);
    const open = r.lines.find((l) => l.kind === 'open')!;
    expect(open).toMatchObject({ epoch: 7, verdict: 'suspended', transitionReason: 'lease-tick', msSinceConfirmedRenewal: 70_000, ttlMs: 60_000 });
    expect(open.eventLoop).toMatchObject({ status: 'ok', maxMs: 74_000, maxWindowP99Ms: 900 });
    expect(open.renewTimer).toEqual({ maxGapMs: 74_000 });
    expect((open.media as { peers: unknown[] }).peers).toHaveLength(1);
    expect(open.clockDeltaMs).toBe(0);
    expect(r.lines.filter((l) => l.kind === 'open')).toHaveLength(1);
  });

  it('records an unmeasurable event loop as disabled, never as a calm zero', () => {
    const r = rig({ eventLoop: false });
    r.rec.onHoldingEdge(false);
    expect(r.lines.find((l) => l.kind === 'open')!.eventLoop).toEqual({ status: 'disabled' });
  });

  it('appends a durable edge line for each later edge and bumps the counts', () => {
    const r = rig();
    r.rec.onHoldingEdge(false);
    r.rec.onHoldingEdge(true);
    r.rec.onHoldingEdge(false);
    const edges = r.lines.filter((l) => l.kind === 'edge');
    expect(edges.map((e) => e.edge)).toEqual(['hold', 'lapse']);
    for (const e of edges) expect(JSON.stringify(e).length).toBeLessThan(260);
  });

  it('closes after 5 quiet minutes of holding with one resolved line carrying bounded samples', () => {
    const r = rig();
    r.rec.onHoldingEdge(false);
    for (let i = 0; i < 30; i++) r.rec.onAcquireAttempt(false);
    r.rec.onAcquireAttempt(true);
    r.rec.onDeferral({ phase: 'start', at: 1, epochAtDefer: 7, ingress: { ok: true, entries: [] } });
    r.rec.onDeferral({ phase: 'end', at: 2, epochAtDefer: 7, resolution: 'reacquired', restart: false, missingEpochCount: 0, pausedMs: 120_000, episodePausedMs: 120_000, recoveryPath: 'new-epoch-acquire', ownAcquiredEpochs: [7, 8] });
    r.setState(state({ holds: true, epoch: 8 }));
    r.rec.onHoldingEdge(true);
    r.advance(LEASE_LAPSE_QUIET_CLOSE_MS - 1);
    r.rec.tick();
    expect(r.lines.some((l) => l.kind === 'resolved')).toBe(false);
    r.advance(2);
    r.rec.tick();
    const resolved = r.lines.filter((l) => l.kind === 'resolved');
    expect(resolved).toHaveLength(1);
    expect(resolved[0]).toMatchObject({ restart: 'deferred', resolution: 'reacquired', recoveryPath: 'new-epoch-acquire', ownAcquiredEpochs: [7, 8], episodePausedMs: 120_000 });
    const attempts = resolved[0].acquireAttempts as { first: unknown[]; last: unknown[]; total: number };
    expect(attempts.total).toBe(31);
    expect(attempts.first).toHaveLength(10);
    expect(attempts.last).toHaveLength(10);
    expect(resolved[0].acquireAttemptOutcomeCounts).toEqual({ acquired: 1, failed: 30 });
    expect(resolved[0].ingressGate).toEqual({ ok: true, entries: [] });
    expect(r.rec.hasOpenEpisode()).toBe(false);
  });

  it('closes immediately when the deferral ends with a restart, and records a throttled decision', () => {
    const r = rig();
    r.rec.onHoldingEdge(false);
    r.rec.onDeferral({ phase: 'end', at: 2, epochAtDefer: 7, resolution: 'failover-restart', restart: true });
    expect(r.lines.filter((l) => l.kind === 'resolved')).toHaveLength(1);
    expect(r.lines.at(-1)).toMatchObject({ restart: 'immediate', resolution: 'failover-restart' });

    const t = rig();
    t.rec.onHoldingEdge(false);
    t.rec.noteRoleRestartDecision('too-soon');
    expect(t.lines.at(-1)).toMatchObject({ kind: 'resolved', restart: 'throttled' });
  });

  it('keeps a flapping episode bounded: exact outcome counts with head/tail samples', () => {
    const r = rig();
    r.rec.onHoldingEdge(false);
    for (let i = 0; i < 40; i++) {
      r.rec.onDeferral({ phase: 'end', at: i, epochAtDefer: 7, resolution: 'reacquired', restart: false });
      r.rec.onHoldingEdge(true);
      r.rec.onHoldingEdge(false);
    }
    r.setState(state({ holds: true }));
    r.rec.onHoldingEdge(true);
    r.advance(LEASE_LAPSE_QUIET_CLOSE_MS + 1);
    r.rec.tick();
    const resolved = r.lines.find((l) => l.kind === 'resolved')!;
    expect(resolved.deferralOutcomeCounts).toEqual({ reacquired: 40 });
    const samples = resolved.deferralOutcomeSamples as { first: unknown[]; last: unknown[]; total: number };
    expect(samples).toMatchObject({ total: 40 });
    expect(samples.first).toHaveLength(5);
    expect(samples.last).toHaveLength(5);
    expect(JSON.stringify(resolved).length).toBeLessThan(4_000);
  });

  it('a failing store never throws into the caller', () => {
    const rec = new LeaseLapseRecorder({
      filePath: '/dev/null', machineId: () => 'm', readState: () => state(), monoNow: () => 0,
      store: { appendObject: () => { throw new Error('disk full'); }, checkRotationNow: () => false },
    });
    expect(() => { rec.onHoldingEdge(false); rec.tick(); rec.onAcquireAttempt(false); }).not.toThrow();
  });

  it('writes through JsonlStore with segments under the 1 MiB read cap', () => {
    expect(LEASE_LAPSE_LOG_MAX_BYTES + 8 * 1024 + 4_096).toBeLessThan(1_048_576);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lease-lapse-'));
    const file = path.join(dir, 'logs', 'lease-lapse.jsonl');
    const rec = new LeaseLapseRecorder({ filePath: file, machineId: () => 'm', readState: () => state(), monoNow: () => 0 });
    rec.onHoldingEdge(false);
    const written = fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    expect(written.map((l) => l.kind)).toEqual(['boot', 'open']);
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/lease-lapse-recorder.test.ts:cleanup' });
  });
});

describe('classifyLeaseWireError', () => {
  it('maps raw errors to enumerated classes and never echoes text', () => {
    expect(classifyLeaseWireError('The operation was aborted due to timeout')).toBe('timeout');
    expect(classifyLeaseWireError('connect ECONNREFUSED 100.77.16.98:4042')).toBe('refused');
    expect(classifyLeaseWireError('status 503')).toBe('http-5xx');
    expect(classifyLeaseWireError('status 403')).toBe('http-4xx');
    expect(classifyLeaseWireError('unconfirmed')).toBe('unverified');
    expect(classifyLeaseWireError('self signed certificate')).toBe('tls');
    expect(classifyLeaseWireError('https://echo-studio.example/x?token=abc weird')).toBe('other');
  });
});
