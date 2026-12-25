/**
 * Stop-gate time budget + long-open breaker alarm (CMT-2817), Tier 1.
 *
 * The M5 ran six days with the stop-check breaker open: its only real verdict
 * took 1948 ms against a fixed 2000 ms client budget, and the half-open probe
 * ran under the same 2000 ms, so the breaker could never close. These tests pin
 * the fix: one derived, configurable budget (default 14000 ms), a probe that
 * gets the full budget, the CMT-1006 per-call widening still only lengthening,
 * the precise fail-open kind for every outcome, bounded short-circuit logging,
 * and ONE alarm per long-open breaker episode.
 *
 * Fake timers and injected clocks only — no real multi-second sleeps.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  UnjustifiedStopGate,
  MAX_CALL_TIMEOUT_MS,
  DEFAULT_STOP_GATE_TIME_BUDGET_MS,
  MAX_STOP_GATE_TIME_BUDGET_MS,
  MIN_STOP_GATE_TIME_BUDGET_MS,
  deriveStopGateTimeBudget,
  resolveStopGateTimeBudget,
  stopGateFailOpenKind,
  isStopGateShortCircuit,
  type EvaluateInput,
  type StopGateLongOpenBreaker,
} from '../../src/core/UnjustifiedStopGate.js';
import { StopGateShortCircuitCoalescer, stopGateTimeOptionsFromConfig } from '../../src/server/stopGateFailOpen.js';
import { buildInstarCodexHookGroups, STOP_GATE_ROUTER_CODEX_TIMEOUT_MS } from '../../src/core/installCodexHooks.js';
import type { IntelligenceProvider } from '../../src/core/types.js';

const INPUT: EvaluateInput = {
  evidenceMetadata: { artifacts: [], signals: {}, sessionStartTs: 1 },
  untrustedContent: { stopReason: 'done', recentTurns: [] },
};
const ALLOW = JSON.stringify({ decision: 'allow', rule: 'U_LEGIT_COMPLETION', evidence_pointer: {}, rationale: 'complete' });

function clock(start = 10_000_000) {
  let value = start;
  return { now: () => value, advance: (ms: number) => { value += ms; } };
}

afterEach(() => { vi.useRealTimers(); });

describe('stop-gate time budget — derivation', () => {
  it('defaults to 14000 ms and derives client, LLM and hook numbers from it', () => {
    expect(DEFAULT_STOP_GATE_TIME_BUDGET_MS).toBe(14_000);
    expect(deriveStopGateTimeBudget(undefined)).toEqual({
      timeBudgetMs: 14_000, clientTimeoutMs: 14_000, llmTimeoutMs: 13_600, hookTimeoutMs: 14_500,
    });
  });

  it('a configured budget drives every derived number', () => {
    expect(resolveStopGateTimeBudget({ monitoring: { unjustifiedStopGate: { timeBudgetMs: 6_000 } } })).toEqual({
      timeBudgetMs: 6_000, clientTimeoutMs: 6_000, llmTimeoutMs: 5_600, hookTimeoutMs: 6_500,
    });
  });

  it('invalid values use the default; out-of-range positive values are clamped', () => {
    for (const bad of [null, 'nine', Number.NaN, Number.POSITIVE_INFINITY, 0, -5, {}]) {
      expect(deriveStopGateTimeBudget(bad).timeBudgetMs).toBe(DEFAULT_STOP_GATE_TIME_BUDGET_MS);
    }
    expect(deriveStopGateTimeBudget(10).timeBudgetMs).toBe(MIN_STOP_GATE_TIME_BUDGET_MS);
    expect(deriveStopGateTimeBudget(10 * MAX_STOP_GATE_TIME_BUDGET_MS).timeBudgetMs).toBe(MAX_STOP_GATE_TIME_BUDGET_MS);
    expect(deriveStopGateTimeBudget(7_500.9).timeBudgetMs).toBe(7_500);
    expect(resolveStopGateTimeBudget({}).timeBudgetMs).toBe(DEFAULT_STOP_GATE_TIME_BUDGET_MS);
    expect(resolveStopGateTimeBudget({ monitoring: { unjustifiedStopGate: { timeBudgetMs: 'x' } } }).timeBudgetMs).toBe(14_000);
  });

  it('server.ts options come from the same resolution', () => {
    const opts = stopGateTimeOptionsFromConfig({ monitoring: { unjustifiedStopGate: { timeBudgetMs: 5_000 } } });
    expect(opts).toMatchObject({ clientTimeoutMs: 5_000, llmTimeoutMs: 4_600 });
    expect(typeof opts.onBreakerLongOpen).toBe('function');
  });

  it('an unconfigured gate runs on the new default, not the old 2000/1400 numbers', () => {
    const gate = new UnjustifiedStopGate({ intelligence: { evaluate: async () => ALLOW } });
    expect(gate.timeBudget()).toMatchObject({
      timeBudgetMs: 14_000, clientTimeoutMs: 14_000, llmTimeoutMs: 13_600, hookTimeoutMs: 14_500,
    });
  });
});

describe('stop-gate time budget — Codex hook parity', () => {
  it('the Codex Stop registration outlasts the longest hook wait (hot read + max budget + margin)', () => {
    const stop = buildInstarCodexHookGroups('/tmp/proj').Stop[0].hooks;
    const router = stop.find((h) => h.command.includes('stop-gate-router.js'))!;
    expect(router.timeout).toBe(STOP_GATE_ROUTER_CODEX_TIMEOUT_MS);
    expect(router.timeout!).toBeGreaterThan(1_500 + deriveStopGateTimeBudget(MAX_STOP_GATE_TIME_BUDGET_MS).hookTimeoutMs);
    expect(stop.indexOf(router)).toBe(0); // still first in the chain
  });
});

describe('stop-gate time budget — CMT-1006 widening still only lengthens', () => {
  const effective = (gate: UnjustifiedStopGate, n: number) =>
    (gate as unknown as { effectiveTimeoutMs(n: number): number }).effectiveTimeoutMs(n);

  it('a shorter request is clamped up to the derived default; a longer one is honored up to the cap', () => {
    const gate = new UnjustifiedStopGate({ intelligence: { evaluate: async () => ALLOW } });
    expect(effective(gate, 5)).toBe(14_000);
    expect(effective(gate, 13_999)).toBe(14_000);
    expect(effective(gate, 30_000)).toBe(30_000);
    expect(effective(gate, 10 * MAX_CALL_TIMEOUT_MS)).toBe(MAX_CALL_TIMEOUT_MS);
  });

  it('a configured budget is the floor the widening starts from', () => {
    const gate = new UnjustifiedStopGate({ intelligence: { evaluate: async () => ALLOW }, clientTimeoutMs: 12_000 });
    expect(effective(gate, 9_000)).toBe(12_000);
    expect(effective(gate, Number.NaN)).toBe(12_000);
  });
});

describe('stop-gate time budget — a half-open probe gets the full budget', () => {
  function downThenSlow(delayMs: number): { provider: IntelligenceProvider; calls: () => number } {
    let n = 0;
    return {
      provider: {
        evaluate: () => {
          n += 1;
          if (n === 1) return Promise.reject(new Error('provider down'));
          return new Promise<string>((resolve) => setTimeout(() => resolve(ALLOW), delayMs));
        },
      },
      calls: () => n,
    };
  }

  it('a probe whose valid verdict takes 3 s closes the breaker under the default budget', async () => {
    vi.useFakeTimers();
    const { provider, calls } = downThenSlow(3_000);
    const gate = new UnjustifiedStopGate({ intelligence: provider, breakerThreshold: 1, breakerCooldownMs: 60_000 });
    const opening = await gate.evaluate(INPUT);
    expect(!opening.ok && opening.failure.kind).toBe('breakerOpen');
    expect(gate.breakerState().open).toBe(true);

    await vi.advanceTimersByTimeAsync(60_001); // cooldown elapses -> half-open probe admitted
    const probe = gate.evaluate(INPUT);
    await vi.advanceTimersByTimeAsync(3_000);
    const outcome = await probe;
    expect(outcome.ok).toBe(true);
    expect(calls()).toBe(2);
    expect(gate.breakerState()).toMatchObject({ open: false, consecutiveFailures: 0, firstOpenedAt: 0 });
  });

  it('the same probe under the old 2000 ms budget times out and reopens (the M5 failure)', async () => {
    vi.useFakeTimers();
    const { provider } = downThenSlow(3_000);
    const gate = new UnjustifiedStopGate({ intelligence: provider, clientTimeoutMs: 2_000, breakerThreshold: 1, breakerCooldownMs: 60_000 });
    await gate.evaluate(INPUT);
    await vi.advanceTimersByTimeAsync(60_001);
    const probe = gate.evaluate(INPUT);
    await vi.advanceTimersByTimeAsync(2_000);
    const outcome = await probe;
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.failure).toMatchObject({ kind: 'breakerOpen', breakerPhase: 'reopened', cause: 'timeout' });
      // The probe's row names the real cause, not a bare breakerOpen.
      expect(stopGateFailOpenKind(outcome.failure)).toBe('timeout');
    }
    expect(gate.breakerState().open).toBe(true);
    await vi.advanceTimersByTimeAsync(1_000); // let the abandoned provider call settle
  });
});

describe('stop-gate fail-open kinds — one precise kind per outcome', () => {
  it('maps every gate failure to the kind its log row carries', () => {
    expect(stopGateFailOpenKind({ kind: 'timeout' })).toBe('timeout');
    expect(stopGateFailOpenKind({ kind: 'llmUnavailable' })).toBe('llmUnavailable');
    expect(stopGateFailOpenKind({ kind: 'malformed' })).toBe('malformed');
    expect(stopGateFailOpenKind({ kind: 'invalidRule' })).toBe('invalidRule');
    expect(stopGateFailOpenKind({ kind: 'missingPointer' })).toBe('missingPointer');
    expect(stopGateFailOpenKind({ kind: 'breakerOpen', breakerPhase: 'open' })).toBe('breakerOpen');
    expect(stopGateFailOpenKind({ kind: 'breakerOpen' })).toBe('breakerOpen');
    expect(stopGateFailOpenKind({ kind: 'breakerOpen', breakerPhase: 'probe-leased' })).toBe('probeLeased');
    expect(stopGateFailOpenKind({ kind: 'breakerOpen', breakerPhase: 'reopened', cause: 'llmUnavailable' })).toBe('llmUnavailable');
    expect(isStopGateShortCircuit({ kind: 'breakerOpen', breakerPhase: 'open' })).toBe(true);
    expect(isStopGateShortCircuit({ kind: 'breakerOpen', breakerPhase: 'probe-leased' })).toBe(true);
    expect(isStopGateShortCircuit({ kind: 'breakerOpen', breakerPhase: 'reopened' })).toBe(false);
    expect(isStopGateShortCircuit({ kind: 'timeout' })).toBe(false);
  });

  it('the gate tags each breaker path with its phase', async () => {
    const c = clock();
    const gate = new UnjustifiedStopGate({
      intelligence: { evaluate: async () => { throw new Error('down'); } },
      breakerThreshold: 1, breakerCooldownMs: 60_000, now: c.now,
    });
    const opening = await gate.evaluate(INPUT);
    expect(!opening.ok && opening.failure).toMatchObject({ kind: 'breakerOpen', breakerPhase: 'reopened', cause: 'llmUnavailable' });
    const shortCircuit = await gate.evaluate(INPUT);
    expect(!shortCircuit.ok && shortCircuit.failure).toMatchObject({ kind: 'breakerOpen', breakerPhase: 'open', latencyMs: 0 });
  });

  it('a concurrent caller during the half-open probe is tagged probe-leased', async () => {
    const c = clock();
    let release: (v: string) => void = () => {};
    let n = 0;
    const gate = new UnjustifiedStopGate({
      intelligence: {
        evaluate: () => {
          n += 1;
          if (n === 1) return Promise.reject(new Error('down'));
          return new Promise<string>((resolve) => { release = resolve; });
        },
      },
      breakerThreshold: 1, breakerCooldownMs: 60_000, now: c.now,
    });
    await gate.evaluate(INPUT);
    c.advance(60_001);
    const probe = gate.evaluate(INPUT); // holds the single lease
    const second = await gate.evaluate(INPUT);
    expect(!second.ok && second.failure).toMatchObject({ kind: 'breakerOpen', breakerPhase: 'probe-leased' });
    release(ALLOW);
    expect((await probe).ok).toBe(true);
  });
});

describe('stop-gate short-circuit logging — bounded while the breaker is open', () => {
  it('writes at most one row per cooldown window and carries the coalesced count', () => {
    const c = new StopGateShortCircuitCoalescer(() => 60_000);
    let rows = 0;
    for (let i = 0; i < 500; i++) if (c.admit(1_000 + i).record) rows += 1; // 500 stops inside one window
    expect(rows).toBe(1);
    expect(c.pending()).toBe(499);
    const next = c.admit(1_000 + 60_000);
    expect(next).toEqual({ record: true, coalesced: 499 });
    expect(c.pending()).toBe(0);
  });

  it('a new breaker episode starts fresh: its first short-circuit writes a row and counts do not span episodes', () => {
    const c = new StopGateShortCircuitCoalescer(() => 60_000);
    expect(c.admit(1_000, 500).record).toBe(true);
    for (let i = 0; i < 5; i++) expect(c.admit(1_001 + i, 500).record).toBe(false);
    expect(c.pending()).toBe(5);
    // Breaker closed and a new episode opened inside the same cooldown window.
    expect(c.admit(2_000, 1_900)).toEqual({ record: true, coalesced: 0 });
    expect(c.pending()).toBe(0);
    expect(c.admit(2_001, 1_900).record).toBe(false);
  });

  it('over a long-open breaker the row count is bounded by elapsed / cooldown', () => {
    const c = new StopGateShortCircuitCoalescer(() => 5 * 60_000);
    let rows = 0;
    // One stop every 2 s for 6 h.
    for (let t = 0; t < 6 * 3_600_000; t += 2_000) if (c.admit(t).record) rows += 1;
    expect(rows).toBe((6 * 3_600_000) / (5 * 60_000));
  });
});

describe('stop-gate long-open breaker alarm — once per episode, after 1 h', () => {
  function openGate(onBreakerLongOpen: (i: StopGateLongOpenBreaker) => void, c = clock()) {
    const gate = new UnjustifiedStopGate({
      intelligence: { evaluate: async () => { throw new Error('timeout-ish'); } },
      breakerThreshold: 1, breakerCooldownMs: 5 * 60_000, now: c.now, onBreakerLongOpen,
      breakerKey: 'route-m5',
    });
    return { gate, c };
  }

  it('does not fire before 1 h, fires once after, and not again in the same episode', async () => {
    const alarms: StopGateLongOpenBreaker[] = [];
    const { gate, c } = openGate((i) => alarms.push(i));
    await gate.evaluate(INPUT); // opens at t0
    const openedAt = gate.breakerState().firstOpenedAt;
    expect(openedAt).toBeGreaterThan(0);

    c.advance(59 * 60_000);
    await gate.evaluate(INPUT);
    c.advance(60_000); // exactly 1 h: still not "more than 1 h"
    await gate.evaluate(INPUT);
    expect(alarms).toHaveLength(0);

    c.advance(1);
    await gate.evaluate(INPUT);
    expect(alarms).toHaveLength(1);
    expect(alarms[0]).toMatchObject({ breakerKey: 'route-m5', openSince: openedAt, lastFailureKind: 'llmUnavailable' });
    expect(alarms[0].openForMs).toBe(60 * 60_000 + 1);

    for (let i = 0; i < 20; i++) { c.advance(10 * 60_000); await gate.evaluate(INPUT); }
    expect(alarms).toHaveLength(1);
  });

  it('a new episode after the breaker closed can alarm again', async () => {
    const alarms: StopGateLongOpenBreaker[] = [];
    let down = true;
    const c = clock();
    const gate = new UnjustifiedStopGate({
      intelligence: { evaluate: async () => { if (down) throw new Error('down'); return ALLOW; } },
      breakerThreshold: 1, breakerCooldownMs: 5 * 60_000, now: c.now, onBreakerLongOpen: (i) => alarms.push(i),
    });
    await gate.evaluate(INPUT);
    c.advance(61 * 60_000);
    await gate.evaluate(INPUT); // alarm 1 (and the half-open probe fails again)
    expect(alarms).toHaveLength(1);

    down = false;
    c.advance(6 * 60_000);
    expect((await gate.evaluate(INPUT)).ok).toBe(true); // probe closes the episode
    expect(gate.breakerState().firstOpenedAt).toBe(0);

    down = true;
    await gate.evaluate(INPUT); // episode 2 opens
    c.advance(61 * 60_000);
    await gate.evaluate(INPUT);
    expect(alarms).toHaveLength(2);
    expect(alarms[1].openSince).toBeGreaterThan(alarms[0].openSince);
  });

  it('an alarm callback that throws never changes the fail-open outcome', async () => {
    const { gate, c } = openGate(() => { throw new Error('reporter down'); });
    await gate.evaluate(INPUT);
    c.advance(2 * 60 * 60_000);
    const outcome = await gate.evaluate(INPUT);
    expect(outcome.ok).toBe(false);
  });
});
