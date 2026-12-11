/**
 * CMT-3286 (b): the LLM circuit breaker opens per login, not per framework.
 *
 * A rate limit from one Codex login used to open the framework's breaker, so every Codex
 * call (every other login included) was shed for the open window. Now a limit that names
 * its login opens only that login's breaker; other logins keep running; a limit from an
 * unknown login still opens the framework breaker (the fallback).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LlmCircuitBreaker,
  LlmCircuitOpenError,
  RateLimitError,
  isLoginCircuitOpen,
  __resetLoginCircuitsForTest,
} from '../../src/core/LlmCircuitBreaker.js';
import { CircuitBreakingIntelligenceProvider } from '../../src/core/CircuitBreakingIntelligenceProvider.js';
import { _resetDecisionQualityForTest } from '../../src/core/decisionQualityTypes.js';
import type { IntelligenceOptions, IntelligenceProvider } from '../../src/core/types.js';

const OPEN_MS = 60_000;
const LIMIT = 'rate limit exceeded (429)';

function clockedBreaker() {
  const clock = { t: 1_000_000 };
  const breaker = new LlmCircuitBreaker({ openMs: OPEN_MS, now: () => clock.t, log: () => {} });
  return { clock, breaker };
}

/**
 * An inner provider that answers per login: logins in `limited` throw a rate limit,
 * others answer. It names the serving login through onModel, as the Codex provider does.
 * `reportLogin: false` names no login (an ambient call).
 */
function innerByLogin(limited: Set<string>, opts: { reportLogin?: boolean; error?: string } = {}) {
  const calls: Array<string | null> = [];
  const provider: IntelligenceProvider = {
    evaluate: vi.fn(async (_p: string, o?: IntelligenceOptions) => {
      const login = o?.accountOverride?.accountId ?? null;
      calls.push(login);
      if (opts.reportLogin !== false && login) o?.onModel?.({ model: 'gpt-x', framework: 'codex-cli', accountId: login });
      if (opts.error) throw new Error(opts.error);
      if (login && limited.has(login)) throw new Error(LIMIT);
      if (!login && limited.has('(ambient)')) throw new Error(LIMIT);
      return `answer-from-${login ?? 'ambient'}`;
    }),
  };
  return { provider, calls };
}

const on = (accountId: string): IntelligenceOptions => ({
  accountOverride: { accountId, configHome: `/slots/${accountId}` },
  attribution: { component: 'PerLoginBreakerTest' },
});

afterEach(() => {
  __resetLoginCircuitsForTest();
  _resetDecisionQualityForTest();
});

describe('LlmCircuitBreaker.forLogin (CMT-3286)', () => {
  it('a trip on one login opens that login only; the framework and other logins stay closed', () => {
    const { breaker } = clockedBreaker();
    breaker.forLogin('a').onRateLimited(LIMIT);
    expect(breaker.forLogin('a').acquire().allow).toBe(false);
    expect(breaker.forLogin('b').acquire().allow).toBe(true);
    expect(breaker.acquire().allow).toBe(true);
    expect(breaker.status().state).toBe('closed');
  });

  it('isLoginCircuitOpen reads true while the login is open and false once its window passes', () => {
    const { clock, breaker } = clockedBreaker();
    breaker.forLogin('a').onRateLimited(LIMIT);
    expect(isLoginCircuitOpen('a', clock.t)).toBe(true);
    expect(isLoginCircuitOpen('b', clock.t)).toBe(false);
    expect(isLoginCircuitOpen('a', clock.t + OPEN_MS - 1)).toBe(true);
    expect(isLoginCircuitOpen('a', clock.t + OPEN_MS)).toBe(false);
  });

  it('a login that answers again closes and leaves the open list', () => {
    const { clock, breaker } = clockedBreaker();
    const a = breaker.forLogin('a');
    a.onRateLimited(LIMIT);
    clock.t += OPEN_MS;
    expect(a.acquire()).toMatchObject({ allow: true, probe: true });
    a.onResolved();
    expect(a.status().state).toBe('closed');
    expect(isLoginCircuitOpen('a', clock.t)).toBe(false);
  });

  it('forLogin returns the same child each time, and configure reaches it', () => {
    const { clock, breaker } = clockedBreaker();
    expect(breaker.forLogin('a')).toBe(breaker.forLogin('a'));
    breaker.configure({ enabled: false });
    breaker.forLogin('a').onRateLimited(LIMIT);
    expect(breaker.forLogin('a').acquire().allow).toBe(true);
    expect(isLoginCircuitOpen('a', clock.t)).toBe(false);
  });

  it('reset clears every login child', () => {
    const { clock, breaker } = clockedBreaker();
    breaker.forLogin('a').onRateLimited(LIMIT);
    breaker.reset();
    expect(breaker.forLogin('a').acquire().allow).toBe(true);
    expect(isLoginCircuitOpen('a', clock.t)).toBe(false);
  });
});

describe('CircuitBreakingIntelligenceProvider per login (CMT-3286)', () => {
  it('THE POINT: a rate limit on login A sheds A only; login B and pooled calls still run', async () => {
    const { clock, breaker } = clockedBreaker();
    const { provider, calls } = innerByLogin(new Set(['a']));
    const wrapped = new CircuitBreakingIntelligenceProvider(provider, breaker);

    await expect(wrapped.evaluate('q', on('a'))).rejects.toBeInstanceOf(RateLimitError);
    expect(breaker.status().state).toBe('closed');
    expect(isLoginCircuitOpen('a', clock.t)).toBe(true);

    // The next call named to A is shed without a child: no repeated call into A.
    await expect(wrapped.evaluate('q', on('a'))).rejects.toBeInstanceOf(LlmCircuitOpenError);
    expect(calls).toEqual(['a']);

    // B and a pooled (unnamed) call are not paused by A's limit.
    await expect(wrapped.evaluate('q', on('b'))).resolves.toBe('answer-from-b');
    await expect(wrapped.evaluate('q', { attribution: { component: 'PerLoginBreakerTest' } })).resolves.toBe('answer-from-ambient');
    expect(calls).toEqual(['a', 'b', null]);
  });

  it('a login the provider reports (pooled pick, no override) is the one whose breaker opens', async () => {
    const { clock, breaker } = clockedBreaker();
    const provider: IntelligenceProvider = {
      evaluate: async (_p, o) => {
        o?.onModel?.({ model: 'gpt-x', framework: 'codex-cli', accountId: 'picked' });
        throw new Error(LIMIT);
      },
    };
    const wrapped = new CircuitBreakingIntelligenceProvider(provider, breaker);
    await expect(wrapped.evaluate('q', { attribution: { component: 'PerLoginBreakerTest' } })).rejects.toBeInstanceOf(RateLimitError);
    expect(breaker.status().state).toBe('closed');
    expect(isLoginCircuitOpen('picked', clock.t)).toBe(true);
  });

  it('a named login that the provider does not report still owns the trip', async () => {
    const { clock, breaker } = clockedBreaker();
    const { provider } = innerByLogin(new Set(['a']), { reportLogin: false });
    const wrapped = new CircuitBreakingIntelligenceProvider(provider, breaker);
    await expect(wrapped.evaluate('q', on('a'))).rejects.toBeInstanceOf(RateLimitError);
    expect(breaker.status().state).toBe('closed');
    expect(isLoginCircuitOpen('a', clock.t)).toBe(true);
  });

  it('FALLBACK: a rate limit from an unknown login opens the framework breaker, as before', async () => {
    const { clock, breaker } = clockedBreaker();
    const { provider, calls } = innerByLogin(new Set(['(ambient)']));
    const wrapped = new CircuitBreakingIntelligenceProvider(provider, breaker);
    await expect(wrapped.evaluate('q', { attribution: { component: 'PerLoginBreakerTest' } })).rejects.toBeInstanceOf(RateLimitError);
    expect(breaker.status().state).toBe('open');
    // Per-framework: every call is shed, named logins included.
    await expect(wrapped.evaluate('q', on('b'))).rejects.toBeInstanceOf(LlmCircuitOpenError);
    expect(calls).toEqual([null]);
    expect(isLoginCircuitOpen('b', clock.t)).toBe(false);
  });

  it('a timeout or other non-limit error on a login opens nothing', async () => {
    const { clock, breaker } = clockedBreaker();
    const { provider } = innerByLogin(new Set(), { error: 'Codex CLI error: timed out after 30000ms' });
    const wrapped = new CircuitBreakingIntelligenceProvider(provider, breaker);
    await expect(wrapped.evaluate('q', on('a'))).rejects.toThrow(/timed out/);
    expect(breaker.status().state).toBe('closed');
    expect(isLoginCircuitOpen('a', clock.t)).toBe(false);
    expect(breaker.forLogin('a').acquire().allow).toBe(true);
  });

  it('after the window, the next call on the login is its probe, and an answer closes it', async () => {
    const { clock, breaker } = clockedBreaker();
    const limited = new Set(['a']);
    const { provider, calls } = innerByLogin(limited);
    const wrapped = new CircuitBreakingIntelligenceProvider(provider, breaker);
    await expect(wrapped.evaluate('q', on('a'))).rejects.toBeInstanceOf(RateLimitError);
    clock.t += OPEN_MS;
    limited.delete('a');
    await expect(wrapped.evaluate('q', on('a'))).resolves.toBe('answer-from-a');
    expect(breaker.forLogin('a').status().state).toBe('closed');
    expect(isLoginCircuitOpen('a', clock.t)).toBe(false);
    expect(calls).toEqual(['a', 'a']);
  });

  it('a provider that reports a different login than the named one does not leave the named login shed', async () => {
    const { clock, breaker } = clockedBreaker();
    breaker.forLogin('a').onRateLimited(LIMIT);
    clock.t += OPEN_MS;
    const reports: Array<string | null> = [];
    const provider: IntelligenceProvider = {
      evaluate: async (_p, o) => {
        reports.push(o?.accountOverride?.accountId ?? null);
        o?.onModel?.({ model: 'gpt-x', framework: 'codex-cli', accountId: 'other' });
        return 'answer';
      },
    };
    const wrapped = new CircuitBreakingIntelligenceProvider(provider, breaker);
    // This call takes A's half-open probe; the provider names 'other' as the serving login.
    await expect(wrapped.evaluate('q', on('a'))).resolves.toBe('answer');
    expect(breaker.forLogin('a').status().state).toBe('closed');
    expect(isLoginCircuitOpen('a', clock.t)).toBe(false);
    // The next call named to A runs instead of being shed.
    await expect(wrapped.evaluate('q', on('a'))).resolves.toBe('answer');
    expect(reports).toEqual(['a', 'a']);
  });

  it('a rate limit reported on a different login gives the named login its probe back', async () => {
    const { clock, breaker } = clockedBreaker();
    breaker.forLogin('a').onRateLimited(LIMIT);
    clock.t += OPEN_MS;
    let reportOther = true;
    const reports: Array<string | null> = [];
    const provider: IntelligenceProvider = {
      evaluate: async (_p, o) => {
        reports.push(o?.accountOverride?.accountId ?? null);
        if (reportOther) {
          o?.onModel?.({ model: 'gpt-x', framework: 'codex-cli', accountId: 'other' });
          throw new Error(LIMIT);
        }
        return 'answer';
      },
    };
    const wrapped = new CircuitBreakingIntelligenceProvider(provider, breaker);
    // This call takes A's half-open probe; the limit is reported on 'other'.
    await expect(wrapped.evaluate('q', on('a'))).rejects.toBeInstanceOf(RateLimitError);
    expect(isLoginCircuitOpen('other', clock.t)).toBe(true);
    expect(breaker.status().state).toBe('closed');
    // A's probe slot went back: the next call named to A runs instead of being shed.
    reportOther = false;
    await expect(wrapped.evaluate('q', on('a'))).resolves.toBe('answer');
    expect(breaker.forLogin('a').status().state).toBe('closed');
    expect(reports).toEqual(['a', 'a']);
  });

  it('a shed on an open login gives the framework half-open probe back', async () => {
    const { clock, breaker } = clockedBreaker();
    // Open the framework (unknown login) and a login, then let only the framework window pass.
    breaker.onRateLimited(LIMIT);
    breaker.forLogin('a').onRateLimited(LIMIT);
    clock.t += OPEN_MS - 1;
    breaker.forLogin('a').onRateLimited(LIMIT); // re-opened later, so it is still open below
    clock.t += 1;
    const { provider, calls } = innerByLogin(new Set());
    const wrapped = new CircuitBreakingIntelligenceProvider(provider, breaker);
    await expect(wrapped.evaluate('q', on('a'))).rejects.toBeInstanceOf(LlmCircuitOpenError);
    expect(calls).toEqual([]);
    // The probe slot went back: the next call can take it and close the framework breaker.
    await expect(wrapped.evaluate('q', on('b'))).resolves.toBe('answer-from-b');
    expect(breaker.status().state).toBe('closed');
  });

  it('a breaker stand-in without per-login support keeps the per-framework trip', async () => {
    const stub = {
      acquire: () => ({ allow: true, probe: false, retryAfterMs: 0 }),
      acquireOrWait: vi.fn(async () => ({ allow: true, probe: false, retryAfterMs: 0 })),
      onResolved: vi.fn(),
      onRateLimited: vi.fn(),
      release: vi.fn(),
    };
    const { provider } = innerByLogin(new Set(['a']));
    const wrapped = new CircuitBreakingIntelligenceProvider(provider, stub as never);
    await expect(wrapped.evaluate('q', on('a'))).rejects.toBeInstanceOf(RateLimitError);
    expect(stub.onRateLimited).toHaveBeenCalledTimes(1);
  });
});
