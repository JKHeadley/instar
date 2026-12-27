/**
 * A provider that hangs. Two calls in a row run into their time limit and nothing is answered for a
 * minute: the breaker opens for one minute, calls go on at once with what they have, and one trial
 * call decides. Usage limits behave as before. All clocks are invented.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CircuitBreakingIntelligenceProvider } from '../../src/core/CircuitBreakingIntelligenceProvider.js';
import { IntelligenceRouter } from '../../src/core/IntelligenceRouter.js';
import {
  LlmCircuitBreaker, LlmCircuitOpenError, RateLimitError,
  __resetLlmCircuitBreakerSingleton, getLlmCircuitBreaker, llmCircuitAvailable,
} from '../../src/core/LlmCircuitBreaker.js';
import { classifyLlmError } from '../../src/core/llmErrorClass.js';
import type { IntelligenceOptions, IntelligenceProvider } from '../../src/core/types.js';

const LIMIT = 30_000;
const CALL: IntelligenceOptions = { attribution: { component: 'ExampleCheck' } };
type Step = { after: number; answer?: string; error?: string };

let breaker: LlmCircuitBreaker;
let next: Step;
let calls: number;
let provider: CircuitBreakingIntelligenceProvider;
let inner: IntelligenceProvider;

beforeEach(() => {
  vi.useFakeTimers({ now: 1_000_000_000 });
  calls = 0;
  next = { after: 1_000, answer: 'fine' };
  breaker = new LlmCircuitBreaker({ log: () => {} });
  inner = {
    evaluate: (_prompt, options) => {
      calls += 1;
      const step = next;
      return new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => (step.answer === undefined ? reject(new Error(step.error ?? `Codex CLI error: timed out after ${step.after}ms`)) : resolve(step.answer)), step.after);
        options?.signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new Error('Codex exec-json aborted')); });
      });
    },
  };
  provider = new CircuitBreakingIntelligenceProvider(inner, breaker);
});
afterEach(() => { vi.useRealTimers(); __resetLlmCircuitBreakerSingleton(); });

const HANG: Step = { after: LIMIT };
const GOOD: Step = { after: 1_000, answer: 'fine' };
/** Runs one call to its end and gives back its answer or its error. */
async function call(step: Step, options: IntelligenceOptions = CALL): Promise<unknown> {
  next = step;
  const done = provider.evaluate('q', options).catch((error: unknown) => error);
  await vi.advanceTimersByTimeAsync(step.after);
  return done;
}
async function stopAnswering(): Promise<void> {
  await call(HANG);
  await call(HANG);
  expect(breaker.status()).toMatchObject({ state: 'open', notAnswering: true, retryAfterMs: 60_000 });
}

describe('a provider that stops answering', () => {
  it('is left alone for a minute after two time limits in a row and a minute without an answer', async () => {
    await stopAnswering();
    const refused = await call(GOOD);
    expect(refused).toBeInstanceOf(LlmCircuitOpenError);
    expect((refused as LlmCircuitOpenError).message).toContain('not answering');
    expect(calls).toBe(2);
  });

  it('stays open to calls while one good answer came within the last minute', async () => {
    await call(HANG);
    await call(GOOD);
    await call(HANG);
    await call({ after: 20_000 });
    expect(breaker.status().state).toBe('closed');
    await call(HANG);
    expect(breaker.status().state).toBe('open');
  });

  it('needs two time limits in a row, however long nothing was asked', async () => {
    await vi.advanceTimersByTimeAsync(3_600_000);
    await call(HANG);
    expect(breaker.status().state).toBe('closed');
  });

  it('opens once for many calls that end together, and lets one trial call through', async () => {
    await vi.advanceTimersByTimeAsync(60_000);
    next = HANG;
    const many = Array.from({ length: 6 }, () => provider.evaluate('q', CALL).catch((error: unknown) => error));
    await vi.advanceTimersByTimeAsync(LIMIT);
    await Promise.all(many);
    expect(breaker.status().retryAfterMs).toBe(60_000);
    await vi.advanceTimersByTimeAsync(60_000);
    next = GOOD;
    const after = Array.from({ length: 5 }, () => provider.evaluate('q', CALL).catch((error: unknown) => error));
    expect(calls).toBe(7);
    await vi.advanceTimersByTimeAsync(1_000);
    const results = await Promise.all(after);
    expect(results.filter((r) => r === 'fine')).toHaveLength(1);
    expect(results.filter((r) => r instanceof LlmCircuitOpenError)).toHaveLength(4);
    expect(breaker.status()).toMatchObject({ state: 'closed', notAnswering: false });
    expect(await call(GOOD)).toBe('fine');
  });

  it('is left alone for another minute when the trial call hangs as well', async () => {
    await stopAnswering();
    await vi.advanceTimersByTimeAsync(60_000);
    await call(HANG);
    expect(breaker.status()).toMatchObject({ state: 'open', notAnswering: true, retryAfterMs: 60_000 });
  });

  it('is asked again at once when a call from before the pause is answered late', async () => {
    next = { after: 90_000, answer: 'late' };
    const late = provider.evaluate('q', CALL);
    await stopAnswering();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(await late).toBe('late');
    expect(breaker.status().state).toBe('closed');
  });

  it('is not judged by a late failure from before the pause', async () => {
    next = { after: 125_000 };
    const late = provider.evaluate('q', CALL).catch((error: unknown) => error);
    await stopAnswering();
    await vi.advanceTimersByTimeAsync(60_000);
    next = { after: 20_000, answer: 'fine' };
    const trial = provider.evaluate('q', CALL);
    await vi.advanceTimersByTimeAsync(5_000);
    await late;
    expect(breaker.status().state).toBe('half-open');
    expect(await call(GOOD)).toBeInstanceOf(LlmCircuitOpenError);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await trial).toBe('fine');
  });
});

describe('what says nothing about the provider', () => {
  it('a call that we end ourselves', async () => {
    await vi.advanceTimersByTimeAsync(60_000);
    for (let i = 0; i < 3; i++) {
      const ours = new AbortController();
      setTimeout(() => ours.abort(), 20_000);
      await call({ after: 20_000, answer: 'unused' }, { ...CALL, signal: ours.signal });
    }
    expect(breaker.status().state).toBe('closed');
  });

  it('a call that was given less than ten seconds', async () => {
    await vi.advanceTimersByTimeAsync(60_000);
    for (let i = 0; i < 4; i++) await call({ after: 5_000 });
    expect(breaker.status().state).toBe('closed');
  });

  it('a trial call that we end ourselves leaves the trial to the next call', async () => {
    await stopAnswering();
    await vi.advanceTimersByTimeAsync(60_000);
    const ours = new AbortController();
    setTimeout(() => ours.abort(), 500);
    await call({ after: 1_000, answer: 'unused' }, { ...CALL, signal: ours.signal });
    expect(breaker.status().state).toBe('half-open');
    expect(await call(GOOD)).toBe('fine');
    expect(breaker.status().state).toBe('closed');
  });
});

describe('the check of a person\'s stop', () => {
  const STOP: IntelligenceOptions = { ...CALL, alwaysAsk: true };

  it('is asked while the breaker is open for a silent provider, and its answer opens the way for all', async () => {
    await stopAnswering();
    expect(await call(GOOD, STOP)).toBe('fine');
    expect(breaker.status().state).toBe('closed');
  });

  it('neither takes nor ends the trial of another call', async () => {
    await stopAnswering();
    await vi.advanceTimersByTimeAsync(60_000);
    next = { after: 20_000, answer: 'fine' };
    const trial = provider.evaluate('q', CALL);
    const ours = new AbortController();
    setTimeout(() => ours.abort(), 6_300);
    await call({ after: 6_300, answer: 'unused' }, { ...STOP, signal: ours.signal });
    expect(await call(GOOD)).toBeInstanceOf(LlmCircuitOpenError);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await trial).toBe('fine');
  });

  it.each([
    ['its own login is out of usage', async () => breaker.forLogin('login-a').onRateLimited('usage limit reached'), GOOD],
    ['it meets the usage limit of its login', async () => {}, { after: 100, error: '429 usage limit reached' }],
  ])('does not end the trial of another call when %s', async (_name, before, step) => {
    await stopAnswering();
    await vi.advanceTimersByTimeAsync(60_000);
    next = { after: 20_000, answer: 'fine' };
    const trial = provider.evaluate('q', CALL);
    await before();
    await call(step, { ...STOP, accountOverride: { accountId: 'login-a', configHome: '/unused' } });
    expect(await call(GOOD)).toBeInstanceOf(LlmCircuitOpenError);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await trial).toBe('fine');
  });

  it('is refused by a usage limit, as before', async () => {
    breaker.onRateLimited('usage limit reached');
    expect(await call(GOOD, STOP)).toBeInstanceOf(LlmCircuitOpenError);
    expect(calls).toBe(0);
  });
});

describe('usage limits', () => {
  it('open for the full time, are waited for, and are reported, as before', async () => {
    const trips: string[] = [];
    let recovered = 0;
    breaker.onTrip((e) => trips.push(e.reason));
    breaker.onRecover(() => { recovered += 1; });
    expect(await call({ after: 100, error: '429 usage limit reached, try again in 40 seconds' })).toBeInstanceOf(RateLimitError);
    expect(breaker.status()).toMatchObject({ state: 'open', notAnswering: false, retryAfterMs: 40_000 });
    next = GOOD;
    const waiting = provider.evaluate('q', { ...CALL, rateLimitWaitMs: 60_000 });
    await vi.advanceTimersByTimeAsync(41_001);
    expect(await waiting).toBe('fine');
    expect(trips).toHaveLength(1);
    expect(recovered).toBe(1);
  });

  it('are not over because a call from before the limit ran into its time limit', async () => {
    next = HANG;
    const before = provider.evaluate('q', CALL).catch((error: unknown) => error);
    breaker.onRateLimited('usage limit reached');
    await vi.advanceTimersByTimeAsync(LIMIT);
    await before;
    expect(breaker.status()).toMatchObject({ state: 'open', notAnswering: false });
  });

  it('do not live on when the provider hangs after them: the stop check is asked and the machine is usable', async () => {
    breaker = getLlmCircuitBreaker();
    provider = new CircuitBreakingIntelligenceProvider(inner, breaker);
    const recovered = vi.fn();
    breaker.onRecover(recovered);
    breaker.onRateLimited('usage limit reached');
    await vi.advanceTimersByTimeAsync(15 * 60_000);
    await call(HANG);
    expect(llmCircuitAvailable()).toBe(true);
    await call(HANG);
    expect(breaker.status()).toMatchObject({ state: 'open', notAnswering: true });
    expect(llmCircuitAvailable()).toBe(true);
    await call(HANG, { ...CALL, alwaysAsk: true });
    expect(calls).toBe(3);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await call(GOOD)).toBe('fine');
    expect(recovered).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['was given less than ten seconds', { after: 5_000 }, 60_000],
    ['is ended by its caller', { after: 20_000, answer: 'unused' }, 6_300],
  ])('are over, as before, when the trial call after them %s', async (_name, step, endAfter) => {
    breaker.onRateLimited('usage limit reached');
    await vi.advanceTimersByTimeAsync(15 * 60_000);
    const ours = new AbortController();
    setTimeout(() => ours.abort(), endAfter);
    await call(step, { ...CALL, signal: ours.signal });
    expect(breaker.status()).toMatchObject({ state: 'closed', notAnswering: false });
  });

  it('of one login are over, as before, when the trial call for it hangs', async () => {
    const named: IntelligenceOptions = { ...CALL, accountOverride: { accountId: 'login-a', configHome: '/unused' } };
    breaker.forLogin('login-a').onRateLimited('usage limit reached');
    await vi.advanceTimersByTimeAsync(15 * 60_000);
    await call(HANG, named);
    expect(breaker.forLogin('login-a').status().state).toBe('closed');
  });

  it('are not claimed for a silent provider: nothing is reported and the machine stays usable', async () => {
    breaker = getLlmCircuitBreaker();
    provider = new CircuitBreakingIntelligenceProvider(inner, breaker);
    const reported = vi.fn();
    breaker.onTrip(reported);
    breaker.onRecover(reported);
    await vi.advanceTimersByTimeAsync(60_000);
    await call(HANG);
    await call(HANG);
    expect(breaker.status().state).toBe('open');
    expect(llmCircuitAvailable()).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await call(GOOD)).toBe('fine');
    expect(reported).not.toHaveBeenCalled();
    breaker.onRateLimited('usage limit reached');
    expect(llmCircuitAvailable()).toBe(false);
  });
});

describe('a refused call goes on at once', () => {
  it('without waiting, also when it would wait for a usage limit', async () => {
    await stopAnswering();
    const refused = await provider.evaluate('q', { ...CALL, rateLimitWaitMs: 60_000 }).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(LlmCircuitOpenError);
    expect(classifyLlmError(refused)).toBe('timeout');
  });

  it('with the next engine, inside the time that the first engine used to take', async () => {
    const second = { frameworkId: 'claude-code', evaluate: vi.fn(async () => 'from the next engine') };
    Object.defineProperty(inner, 'frameworkId', { value: 'codex-cli' });
    const router = new IntelligenceRouter({
      defaultFramework: 'codex-cli', defaultProvider: provider,
      buildProvider: () => second,
      resolveConfig: () => ({ failureSwap: ['claude-code'] }),
      ladder: { gatingLadderBudgetMs: 6_000, backoffEnabled: false, queueEnabled: false },
    } as unknown as ConstructorParameters<typeof IntelligenceRouter>[0]);
    const gate: IntelligenceOptions = { attribution: { component: 'MessagingToneGate', gating: true } };
    await stopAnswering();
    const started = Date.now();
    expect(await router.evaluate('q', gate)).toBe('from the next engine');
    expect(Date.now()).toBe(started);
    expect(calls).toBe(2);
  });
});
