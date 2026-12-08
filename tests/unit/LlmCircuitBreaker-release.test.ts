/**
 * The state-neutral release (docs/specs/internal-call-pool-login.md §2.2): a fold call that never
 * reached a provider, or whose one pool account is out of usage, says nothing about the shared
 * rate limit. The wrapper gives its slot back without closing a half-open breaker and without
 * tripping a closed one.
 */
import { describe, it, expect } from 'vitest';
import { LlmCircuitBreaker } from '../../src/core/LlmCircuitBreaker.js';
import { CircuitBreakingIntelligenceProvider } from '../../src/core/CircuitBreakingIntelligenceProvider.js';
import { AccountUsageLimitedError, NoEligibleLoginError } from '../../src/core/internalCallLogin.js';
import type { IntelligenceProvider } from '../../src/core/types.js';

function makeBreaker(openMs = 1000) {
  let nowMs = 1_000_000;
  const breaker = new LlmCircuitBreaker({ openMs, now: () => nowMs, log: () => {} });
  return { breaker, advance: (ms: number) => { nowMs += ms; } };
}

describe('LlmCircuitBreaker.release()', () => {
  it('on a closed breaker: no state change', () => {
    const { breaker } = makeBreaker();
    breaker.release();
    expect(breaker.acquire().allow).toBe(true);
    expect(breaker.status().state).toBe('closed');
  });

  it('on a half-open breaker: frees the probe slot, stays half-open (never counts as a recovery)', () => {
    const { breaker, advance } = makeBreaker();
    breaker.onRateLimited('rate limit', undefined);
    advance(1001);
    const probe = breaker.acquire();
    expect(probe.probe).toBe(true);
    expect(breaker.acquire().allow).toBe(false); // slot taken
    let recovered = 0;
    breaker.onRecover(() => { recovered++; });
    breaker.release();
    expect(breaker.status().state).toBe('half-open');
    expect(recovered).toBe(0);
    expect(breaker.acquire().probe).toBe(true); // the slot is free again
  });

  it('on an open breaker: untouched', () => {
    const { breaker } = makeBreaker();
    breaker.onRateLimited('rate limit', undefined);
    breaker.release();
    expect(breaker.status().state).toBe('open');
    expect(breaker.acquire().allow).toBe(false);
  });
});

describe('CircuitBreakingIntelligenceProvider with the two neutral errors', () => {
  function wrap(err: Error, breaker: LlmCircuitBreaker) {
    const inner: IntelligenceProvider = { evaluate: async () => { throw err; } } as unknown as IntelligenceProvider;
    return new CircuitBreakingIntelligenceProvider(inner, breaker);
  }

  it('NoEligibleLoginError passes through unchanged and a closed breaker stays closed', async () => {
    const { breaker } = makeBreaker();
    const p = wrap(new NoEligibleLoginError('no-usable-account'), breaker);
    const err = await p.evaluate('q').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(NoEligibleLoginError);
    expect(breaker.status().state).toBe('closed');
  });

  it('AccountUsageLimitedError never trips the breaker, though its text mentions usage', async () => {
    const { breaker } = makeBreaker();
    const p = wrap(new AccountUsageLimitedError(), breaker);
    const err = await p.evaluate('q').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AccountUsageLimitedError);
    expect(breaker.status().state).toBe('closed');
  });

  it('a refusal during the half-open probe keeps the breaker half-open and frees the probe slot', async () => {
    const { breaker, advance } = makeBreaker();
    breaker.onRateLimited('rate limit', undefined);
    advance(1001);
    const p = wrap(new NoEligibleLoginError('all-cooling-down'), breaker);
    await p.evaluate('q').catch(() => {});
    expect(breaker.status().state).toBe('half-open');
    expect(breaker.acquire().probe).toBe(true);
  });

  it('the reverse case is accepted: a breaker opened by rate limits still refuses a fold call', async () => {
    const { breaker } = makeBreaker();
    breaker.onRateLimited('rate limit', undefined);
    const p = wrap(new NoEligibleLoginError('no-usable-account'), breaker);
    await expect(p.evaluate('q')).rejects.toThrow(/circuit/i);
  });
});

describe('what the two neutral errors record in the per-feature metrics', () => {
  it('a refusal before any child is a shed row (no round-trip), never an error of the feature; an account-scoped usage limit stays an error', async () => {
    const { setFeatureMetricsRecorder } = await import('../../src/core/CircuitBreakingIntelligenceProvider.js');
    const rows: Array<{ feature: string; outcome: string; errorClass?: string }> = [];
    setFeatureMetricsRecorder({ record: (e) => { rows.push({ feature: e.feature, outcome: e.outcome, errorClass: (e as { errorClass?: string }).errorClass }); } });
    try {
      const { breaker } = makeBreaker();
      const inner = (err: Error): IntelligenceProvider => ({ evaluate: async () => { throw err; } } as unknown as IntelligenceProvider);
      await new CircuitBreakingIntelligenceProvider(inner(new NoEligibleLoginError('all-cooling-down')), breaker).evaluate('q', { attribution: { component: 'FoldAudit' } } as never).catch(() => {});
      await new CircuitBreakingIntelligenceProvider(inner(new AccountUsageLimitedError()), breaker).evaluate('q', { attribution: { component: 'FoldGrade' } } as never).catch(() => {});
      expect(rows.map((r) => [r.feature, r.outcome])).toEqual([['FoldAudit', 'shed'], ['FoldGrade', 'error']]);
      expect(rows.filter((r) => r.outcome === 'error')).toHaveLength(1);
      expect(breaker.status().state).toBe('closed');
    } finally {
      setFeatureMetricsRecorder(null);
    }
  });
});
