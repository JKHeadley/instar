/**
 * Unit tests — Burn-detection Phase 5 (runbook snooze honoring + wiring).
 *
 * Covers the remaining Phase 5 deliverables from docs/specs/token-burn-detection-and-self-heal.md:
 *   - Runbook honours snooze state (alert-only-snoozed outcome)
 *   - Subscriber wiring: registers as a feature='token-burn-detection' healer
 */

import { describe, it, expect } from 'vitest';

import { LlmRateGate } from '../../src/monitoring/LlmRateGate.js';
import { BurnThrottleRunbook } from '../../src/monitoring/BurnThrottleRunbook.js';
import { registerBurnDetectionSubscriber, BURN_DETECTION_FEATURE } from '../../src/monitoring/BurnDetectionSubscriber.js';
import type { DegradationEvent } from '../../src/monitoring/DegradationReporter.js';

function makeBurnEvent(opts: { attributionKey: string }): DegradationEvent {
  return {
    feature: 'token-burn-detection',
    primary: `attribution_key ${opts.attributionKey} sustained spend within thresholds`,
    fallback: 'signal-only',
    reason: `${opts.attributionKey} consumed 73.0% of 24h spend (threshold 25%)`,
    impact: 'Projected 3,000,000,000 tokens in next 24h at current rate.',
    timestamp: '2026-05-15T23:00:00Z',
    reported: false,
    alerted: false,
  };
}

// ── Runbook honours snoozed state ──────────────────────────────────

describe('BurnThrottleRunbook — Phase 5 snooze honoring', () => {
  it('returns alert-only-snoozed when the key is currently snoozed', () => {
    const gate = new LlmRateGate({ now: () => 1 });
    const messages: string[] = [];
    const snoozed = new Set(['InputDetector::aa']);
    const runbook = new BurnThrottleRunbook({
      gate,
      sendTelegram: (_, m) => messages.push(m),
      isSnoozed: (k) => snoozed.has(k),
      now: () => 1,
    });
    const out = runbook.handle(makeBurnEvent({ attributionKey: 'InputDetector::aa' }));
    expect(out.kind).toBe('alert-only-snoozed');
    expect(gate.shouldFire('InputDetector::aa')).toBe(true); // not throttled
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatch(/snoozed/i);
  });

  it('still throttles when key is NOT snoozed (default behavior unchanged)', () => {
    const gate = new LlmRateGate({ now: () => 1 });
    const runbook = new BurnThrottleRunbook({
      gate,
      sendTelegram: () => {},
      isSnoozed: () => false,
      now: () => 1,
    });
    const out = runbook.handle(makeBurnEvent({ attributionKey: 'InputDetector::aa' }));
    expect(out.kind).toBe('throttle-installed');
  });
});

// ── Subscriber wiring ───────────────────────────────────────────────

describe('registerBurnDetectionSubscriber', () => {
  it('registers the runbook as a healer for token-burn-detection feature', async () => {
    const gate = new LlmRateGate({ now: () => 1 });
    const runbook = new BurnThrottleRunbook({ gate, sendTelegram: () => {}, now: () => 1 });

    const registered = new Map<string, Function>();
    const fakeReporter = {
      registerHealer: (feature: string, healer: Function) => { registered.set(feature, healer); },
    };

    let lastOutcome: any = null;
    registerBurnDetectionSubscriber(fakeReporter as any, runbook, (o) => { lastOutcome = o; });
    expect(registered.has(BURN_DETECTION_FEATURE)).toBe(true);

    const healer = registered.get(BURN_DETECTION_FEATURE)!;
    const result = await healer(makeBurnEvent({ attributionKey: 'InputDetector::xx' }));
    expect(result).toBe(true); // throttle-installed → healer "succeeded"
    expect(lastOutcome.kind).toBe('throttle-installed');
    expect(gate.shouldFire('InputDetector::xx')).toBe(false);
  });

  it('healer returns false for alert-only outcomes (the action was an alert, not a heal)', async () => {
    const gate = new LlmRateGate({ now: () => 1 });
    const runbook = new BurnThrottleRunbook({ gate, sendTelegram: () => {}, config: { autoThrottle: false }, now: () => 1 });

    const registered = new Map<string, Function>();
    const fakeReporter = {
      registerHealer: (feature: string, h: Function) => { registered.set(feature, h); },
    };
    registerBurnDetectionSubscriber(fakeReporter as any, runbook);
    const healer = registered.get(BURN_DETECTION_FEATURE)!;
    const result = await healer(makeBurnEvent({ attributionKey: 'X::y' }));
    expect(result).toBe(false);
  });
});
