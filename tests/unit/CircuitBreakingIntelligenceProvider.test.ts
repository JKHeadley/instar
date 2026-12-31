/**
 * Unit tests — CircuitBreakingIntelligenceProvider decorator.
 *
 * The key correctness property: when the breaker is open, the decorator MUST
 * NOT call the underlying provider (that is what stops the credit bleed — no
 * `claude -p` subprocess spawns). We assert that with a call-counting fake
 * inner provider, plus the trip/close/probe transitions and error typing.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  CircuitBreakingIntelligenceProvider,
  wrapIntelligenceWithCircuitBreaker,
} from '../../src/core/CircuitBreakingIntelligenceProvider.js';
import {
  LlmCircuitBreaker,
  LlmCircuitOpenError,
  RateLimitError,
} from '../../src/core/LlmCircuitBreaker.js';
import { classifyLlmError } from '../../src/core/llmErrorClass.js';
import type { IntelligenceProvider } from '../../src/core/types.js';

class FakeProvider implements IntelligenceProvider {
  calls = 0;
  constructor(private behavior: () => Promise<string>) {}
  async evaluate(): Promise<string> {
    this.calls += 1;
    return this.behavior();
  }
}

describe('CircuitBreakingIntelligenceProvider', () => {
  let nowMs: number;
  let breaker: LlmCircuitBreaker;

  beforeEach(() => {
    nowMs = 1_000_000;
    breaker = new LlmCircuitBreaker({ openMs: 1000, now: () => nowMs, log: () => {} });
  });

  // Synthetic failures at the shared provider boundary. No account is used.
  it.each([
    ['billing page', new Error('The billing page was not found')],
    ['unrelated HTTP failure', Object.assign(new Error('Usage limit settings missing'), { status: 404 })],
    ['echoed command', new Error('Command failed: tool --prompt quota check\nInvalid input')],
    ['process exit', Object.assign(new Error('Process failed'), { code: 429 })],
  ] as const)('keeps the next call available after %s', async (_, error) => {
    let first = true;
    const inner = new FakeProvider(async () => {
      if (first) { first = false; throw error; }
      return 'OK';
    });
    const provider = new CircuitBreakingIntelligenceProvider(inner, breaker);
    await expect(provider.evaluate('one')).rejects.toBe(error);
    await expect(provider.evaluate('two')).resolves.toBe('OK');
    expect(classifyLlmError(error)).not.toBe('rate-limit');
    expect(inner.calls).toBe(2);
  });

  it.each([
    ['HTTP 429', Object.assign(new Error('Unavailable'), { status: 429 })],
    ['HTTP 402', Object.assign(new Error('Unavailable'), { statusCode: 402 })],
    ['nested status', Object.assign(new Error('Unavailable'), { response: { status: 429 } })],
    ['typed limit', new RateLimitError('Unavailable')],
    ['billing hard limit', new Error('Billing hard limit has been reached')],
    ['billing error', new Error('billing_error')],
    ['HTTP 400 billing hard limit', Object.assign(new Error('billing_hard_limit_reached'), { status: 400 })],
    ['Claude Code', new Error('Claude AI usage limit reached')],
    ['Codex CLI', new Error('usage_limit_reached')],
    ['Gemini CLI', new Error('Quota exceeded for this model')],
    ['Pi CLI', new Error('429 Too Many Requests')],
    ['spending ceiling', new Error('spending limit reached for this billing period')],
  ] as const)('pauses the next call on a limit from %s', async (_, error) => {
    const inner = new FakeProvider(async () => { throw error; });
    const provider = new CircuitBreakingIntelligenceProvider(inner, breaker);
    await expect(provider.evaluate('one')).rejects.toBeInstanceOf(RateLimitError);
    await expect(provider.evaluate('two')).rejects.toBeInstanceOf(LlmCircuitOpenError);
    expect(classifyLlmError(error)).toBe('rate-limit');
    expect(inner.calls).toBe(1);
  });

  // A program that fails may print our own instructions back. Invented texts; no account is used.
  const SENT = 'Read the note.\nRule 4: never talk about quota.\nDoes the note mention a usage limit or a 429?';
  it.each([
    ['one rule', 'Tool error (exit 1): user: Rule 4: never talk about quota.'],
    ['a question', 'Tool error (exit 1): Does the note mention a usage limit or a 429?'],
    ['all of it, broken into other lines', 'Tool error (exit 1): Read the note. Rule 4: never talk\nabout quota. Does the note mention a usage limit or a 429?'],
  ])('keeps the next call available when the error only repeats %s that we sent', async (_, text) => {
    const error = new Error(text);
    const inner = new FakeProvider(async () => { throw error; });
    const provider = new CircuitBreakingIntelligenceProvider(inner, breaker);
    await expect(provider.evaluate(SENT)).rejects.toBe(error);
    expect(breaker.status().state).toBe('closed');
  });

  // The two refusals are what Codex really prints.
  it.each(['exceeded retry limit, last status: 429 Too Many Requests', 'You’ve hit your usage limit. Try again in 2 days.'])(
    'still pauses when the provider adds its own refusal to our words: %s', async (refusal) => {
      const inner = new FakeProvider(async () => { throw new Error(`Tool error (exit 1): ${SENT} ${refusal}`); });
      const provider = new CircuitBreakingIntelligenceProvider(inner, breaker);
      await expect(provider.evaluate(SENT)).rejects.toBeInstanceOf(RateLimitError);
      expect(breaker.status().state).toBe('open');
    });

  // What we send can hold the very words of a refusal, for example the text of a screen that shows one.
  const REFUSAL = 'You’ve hit your usage limit. Try again in 2 days.';
  const SCREEN = `Is this session stuck? Its screen says: ${REFUSAL}`;
  it('neither ends nor renews a pause when a refusal cannot be told from our own words', async () => {
    const inner = new FakeProvider(async () => { throw new Error(REFUSAL); });
    const provider = new CircuitBreakingIntelligenceProvider(inner, breaker);
    await expect(provider.evaluate('hi')).rejects.toBeInstanceOf(RateLimitError);
    nowMs += 1001;
    await expect(provider.evaluate(SCREEN)).rejects.toThrow(REFUSAL);
    expect(breaker.status().state).toBe('half-open');
    // The next call is asked at once, and its words settle it.
    await expect(provider.evaluate('hi')).rejects.toBeInstanceOf(RateLimitError);
    expect(breaker.status().state).toBe('open');
    expect(inner.calls).toBe(3);
  });

  it('leaves the pause of the login that served such a call as it is', async () => {
    const login = breaker.forLogin('login-a');
    login.onRateLimited('usage limit');
    const inner: IntelligenceProvider = {
      evaluate: async (_, options) => {
        options?.onModel?.({ model: 'model-a', accountId: 'login-a' });
        throw new Error(REFUSAL);
      },
    };
    await expect(new CircuitBreakingIntelligenceProvider(inner, breaker).evaluate(SCREEN)).rejects.toThrow(REFUSAL);
    expect(login.status().state).toBe('open');
  });

  it('still counts a time limit that comes with our own words', async () => {
    const onTimedOut = vi.spyOn(breaker, 'onTimedOut');
    const inner = new FakeProvider(async () => { vi.setSystemTime(Date.now() + 60_000); throw new Error(`Tool timed out. ${SENT}`); });
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      await expect(new CircuitBreakingIntelligenceProvider(inner, breaker).evaluate(SENT)).rejects.toThrow('timed out');
    } finally { vi.useRealTimers(); }
    expect(onTimedOut).toHaveBeenCalledTimes(1);
  });

  it('passes through when the breaker is closed', async () => {
    const inner = new FakeProvider(async () => 'OK');
    const provider = new CircuitBreakingIntelligenceProvider(inner, breaker);
    await expect(provider.evaluate('hi')).resolves.toBe('OK');
    expect(inner.calls).toBe(1);
  });

  it('trips the breaker and throws RateLimitError when the inner call hits a usage limit', async () => {
    const inner = new FakeProvider(async () => {
      throw new Error('Claude CLI error: 429 Too Many Requests — usage limit reached');
    });
    const provider = new CircuitBreakingIntelligenceProvider(inner, breaker);
    await expect(provider.evaluate('hi')).rejects.toBeInstanceOf(RateLimitError);
    expect(breaker.status().state).toBe('open');
    expect(inner.calls).toBe(1);
  });

  it('SHORT-CIRCUITS while open — does NOT call the inner provider (the actual fix)', async () => {
    const inner = new FakeProvider(async () => {
      throw new Error('429 rate limit');
    });
    const provider = new CircuitBreakingIntelligenceProvider(inner, breaker);

    // First call trips the breaker (1 inner call).
    await expect(provider.evaluate('a')).rejects.toBeInstanceOf(RateLimitError);
    expect(inner.calls).toBe(1);

    // Next several calls within the open window must NOT spawn the inner provider.
    for (let i = 0; i < 5; i++) {
      await expect(provider.evaluate('b')).rejects.toBeInstanceOf(LlmCircuitOpenError);
    }
    expect(inner.calls).toBe(1); // <-- zero additional subprocess spawns
  });

  it('admits one probe after the window and closes on a successful probe', async () => {
    let mode: 'limit' | 'ok' = 'limit';
    const inner = new FakeProvider(async () => {
      if (mode === 'limit') throw new Error('usage limit reached');
      return 'OK';
    });
    const provider = new CircuitBreakingIntelligenceProvider(inner, breaker);

    await expect(provider.evaluate('a')).rejects.toBeInstanceOf(RateLimitError); // opens
    nowMs += 1000; // window elapses
    mode = 'ok'; // provider recovered

    await expect(provider.evaluate('probe')).resolves.toBe('OK'); // probe succeeds → closes
    expect(breaker.status().state).toBe('closed');
    await expect(provider.evaluate('after')).resolves.toBe('OK');
  });

  it('re-throws a non-rate-limit error unchanged and keeps the breaker closed', async () => {
    const inner = new FakeProvider(async () => {
      throw new Error('Claude CLI error: Command failed: ETIMEDOUT');
    });
    const provider = new CircuitBreakingIntelligenceProvider(inner, breaker);
    await expect(provider.evaluate('hi')).rejects.toThrow('ETIMEDOUT');
    await expect(provider.evaluate('hi')).rejects.not.toBeInstanceOf(RateLimitError);
    expect(breaker.status().state).toBe('closed'); // unrelated error does not open
  });

  it('wrapIntelligenceWithCircuitBreaker is null-safe and never double-wraps', () => {
    expect(wrapIntelligenceWithCircuitBreaker(null)).toBeNull();
    expect(wrapIntelligenceWithCircuitBreaker(undefined)).toBeNull();
    const inner = new FakeProvider(async () => 'OK');
    const wrapped = wrapIntelligenceWithCircuitBreaker(inner);
    expect(wrapped).toBeInstanceOf(CircuitBreakingIntelligenceProvider);
    expect(wrapIntelligenceWithCircuitBreaker(wrapped)).toBe(wrapped); // idempotent
  });
});
