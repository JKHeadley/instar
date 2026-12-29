/**
 * CMT-2876: an internal Codex call that gets a usage-limit reply fails over ONCE to
 * another Codex account, and the account it hit is held out of internal picks.
 *
 * Seen 2026-12-07/08: review-gate calls on Codex (CoherenceReviewer, UnjustifiedStopGate,
 * CompletionClaimVerify, CorrectionMeaningGrouping) missed their 30 s deadline often. One
 * cause: the picked account answered "usage limit" while its quota reading still showed
 * room, so every call kept landing on it and failing while another account had room.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeFileSync } from 'node:fs';

const execFileSpy = vi.fn();
const spawnSpy = vi.fn();
const execJsonSpy = vi.fn();

vi.mock('node:child_process', () => ({
  execFile: (...args: unknown[]) => execFileSpy(...args),
  spawn: (...args: unknown[]) => spawnSpy(...args),
}));
// The model-id check would otherwise run `codex --version`; keep children countable.
vi.mock('../../../src/core/codexCapabilities.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  codexModelForCliAsync: async (model: string) => model,
}));
// The exec-json transport's spawn, stood in so its args and env are inspectable.
vi.mock('../../../src/providers/adapters/openai-codex/transport/codexSpawn.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  spawnCodexExecJson: (...args: unknown[]) => execJsonSpy(...args),
}));

import {
  CodexCliIntelligenceProvider,
  isCodexUsageLimitMessage,
  type CodexCallSample,
} from '../../../src/core/CodexCliIntelligenceProvider.js';
import {
  isInternalCodexAccountHeld,
  recordInternalCodexCall,
  resolveInternalCodexAccount,
  setInternalCodexAccountSource,
  flushInternalCodexCalls,
  USAGE_LIMIT_HOLD_MS,
} from '../../../src/core/internalCodexAccount.js';
import { AccountUsageLimitedError, NoEligibleLoginError } from '../../../src/core/internalCallLogin.js';
import { CircuitBreakingIntelligenceProvider } from '../../../src/core/CircuitBreakingIntelligenceProvider.js';

const USAGE_LIMIT_STDERR = "You've hit your usage limit. Upgrade to Pro or try again at 3:45 PM.";

/** CODEX_HOME of every child spawned so far, in order. */
function childHomes(): Array<string | undefined> {
  return execFileSpy.mock.calls.map((c) => (c[2] as { env?: Record<string, string | undefined> })?.env?.CODEX_HOME);
}

/** Each child answers by its CODEX_HOME: a home in `walled` replies usage-limit. */
function answerBy(walled: Set<string>, otherError?: string): void {
  execFileSpy.mockImplementation((_p, _a, opts, cb) => {
    const home = (opts as { env?: Record<string, string> }).env?.CODEX_HOME ?? '';
    setImmediate(() => {
      if (otherError) cb(new Error('codex exec failed'), '', otherError);
      else if (walled.has(home)) cb(new Error('codex exec failed'), '', USAGE_LIMIT_STDERR);
      else cb(null, `answer-from-${home}`, '');
    });
    return { stdin: { end: () => {} } };
  });
}

/** The env and args of every plain-transport child spawned so far, in order. */
function childSpawns(): Array<{ args: string[]; env: Record<string, string | undefined> }> {
  return execFileSpy.mock.calls.map((c) => ({
    args: c[1] as string[],
    env: ((c[2] as { env?: Record<string, string | undefined> })?.env) ?? {},
  }));
}

/** A breaker stand-in: `onRateLimited` is the only call that opens the shared breaker. */
function spyBreaker() {
  return {
    acquire: () => ({ allow: true, retryAfterMs: 1000 }),
    acquireOrWait: vi.fn(async () => ({ allow: true, retryAfterMs: 1000 })),
    onResolved: vi.fn(),
    onRateLimited: vi.fn(),
    release: vi.fn(),
  };
}

/** The server's wiring, in miniature: the observer holds, the source skips held accounts. */
function wiredProvider(
  order: string[],
  seen: CodexCallSample[],
  models: Array<string | undefined>,
  extra: { resolveExecJson?: () => boolean } = {},
) {
  setInternalCodexAccountSource((isHeld) => {
    const id = order.find((a) => !isHeld(a));
    return id ? { accountId: id, configHome: `/slots/${id}` } : null;
  });
  return {
    provider: new CodexCliIntelligenceProvider({
      codexPath: '/usr/local/bin/codex',
      ...extra,
      resolveAccount: resolveInternalCodexAccount,
      onCallObserved: (s) => {
        seen.push(s);
        recordInternalCodexCall(s);
      },
    }),
    opts: { onModel: (m: { accountId?: string }) => models.push(m.accountId) },
  };
}

describe('Codex usage-limit failover (CMT-2876)', () => {
  const savedExecJson = process.env.INSTAR_CODEX_EXEC_JSON;

  beforeEach(() => {
    execFileSpy.mockReset();
    spawnSpy.mockReset();
    execJsonSpy.mockReset();
    process.env.INSTAR_CODEX_EXEC_JSON = '0'; // plain execFile path: env and stderr inspectable
  });

  afterEach(() => {
    setInternalCodexAccountSource(null);
    flushInternalCodexCalls();
    if (savedExecJson === undefined) delete process.env.INSTAR_CODEX_EXEC_JSON;
    else process.env.INSTAR_CODEX_EXEC_JSON = savedExecJson;
  });

  it('THE POINT: a usage-limit reply on account A is answered by account B, once', async () => {
    answerBy(new Set(['/slots/a']));
    const seen: CodexCallSample[] = [];
    const models: Array<string | undefined> = [];
    const { provider, opts } = wiredProvider(['a', 'b'], seen, models);

    await expect(provider.evaluate('judge', opts)).resolves.toBe('answer-from-/slots/b');
    expect(childHomes()).toEqual(['/slots/a', '/slots/b']);
    expect(seen.map((s) => [s.accountId, s.ok, s.usageLimited === true])).toEqual([
      ['a', false, true],
      ['b', true, false],
    ]);
    // The metrics row ends up naming the account that served the answer.
    expect(models).toEqual(['a', 'b']);
    expect(isInternalCodexAccountHeld('a')).toBe(true);
  });

  it('the next call goes straight to B: the walled account is held out of the pick', async () => {
    answerBy(new Set(['/slots/a']));
    const { provider, opts } = wiredProvider(['a', 'b'], [], []);
    await provider.evaluate('first', opts);
    execFileSpy.mockClear();
    await expect(provider.evaluate('second', opts)).resolves.toBe('answer-from-/slots/b');
    expect(childHomes()).toEqual(['/slots/b']);
  });

  it('a failure that is NOT a usage limit is not retried and holds nothing', async () => {
    answerBy(new Set(), 'rate limit exceeded (429)');
    const seen: CodexCallSample[] = [];
    const { provider, opts } = wiredProvider(['a', 'b'], seen, []);
    await expect(provider.evaluate('judge', opts)).rejects.toThrow();
    expect(childHomes()).toEqual(['/slots/a']);
    expect(seen[0]!.usageLimited).toBeUndefined();
    expect(isInternalCodexAccountHeld('a')).toBe(false);
  });

  it('says that its time ran out only when a deadline ended the call', async () => {
    const timeUp = new DOMException('time is up', 'TimeoutError');
    const cases: Array<[string, boolean, unknown, Record<string, unknown>]> = [
      ['its own limit', true, undefined, { killed: true, signal: 'SIGTERM', code: null }],
      ['too much output', false, undefined, { killed: true, code: 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' }],
      ['another error', false, undefined, { killed: false, code: 1 }],
      ['the deadline of the caller', true, timeUp, {}],
      ['a cancelled call', false, 'no longer needed', {}],
    ];
    for (const [name, expected, reason, failure] of cases) {
      const controller = new AbortController();
      execFileSpy.mockImplementation((_p, _a, _o, cb) => {
        setImmediate(() => {
          if (reason) controller.abort(reason);
          cb(Object.assign(new Error('codex exec failed'), failure), '', '');
        });
        return { stdin: { end: () => {} }, kill: () => true };
      });
      const seen: CodexCallSample[] = [];
      const { provider } = wiredProvider(['a', 'b'], seen, []);
      await expect(provider.evaluate('judge', { signal: controller.signal })).rejects.toThrow();
      expect([name, seen.length, seen[0]!.timedOut === true]).toEqual([name, 1, expected]);
    }
  });

  it('the retry takes the light model when the pause began while the first call ran', async () => {
    const seen: CodexCallSample[] = [];
    const { provider } = wiredProvider(['a', 'b', 'c'], seen, []);
    const told: Array<{ model: string; accountId?: string; fastPaused?: true }> = [];
    execFileSpy.mockImplementation((_p, _a, opts, cb) => {
      const home = (opts as { env?: Record<string, string> }).env?.CODEX_HOME;
      setImmediate(() => {
        if (home !== '/slots/a') { cb(null, 'light answer', ''); return; }
        const out = { latencyMs: 30_000, ok: false, timedOut: true };
        for (const accountId of ['b', 'c']) recordInternalCodexCall({ accountId, shortCheckModel: told[0]!.model, ...out });
        cb(new Error('codex exec failed'), '', USAGE_LIMIT_STDERR);
      });
      return { stdin: { end: () => {} } };
    });
    await expect(provider.evaluate('judge', { model: 'balanced', onModel: (m) => told.push(m) })).resolves.toBe('light answer');
    expect(told[1]).toMatchObject({ accountId: 'b', fastPaused: true });
    expect(told[1]!.model).not.toBe(told[0]!.model);
    expect(seen[1]!.shortCheckModel).toBe(told[1]!.model);
  });

  it('retries at most once: B also walled ⇒ the call fails after two attempts, as the neutral wall', async () => {
    answerBy(new Set(['/slots/a', '/slots/b']));
    const { provider, opts } = wiredProvider(['a', 'b', 'c'], [], []);
    await expect(provider.evaluate('judge', opts)).rejects.toBeInstanceOf(AccountUsageLimitedError);
    expect(childHomes()).toEqual(['/slots/a', '/slots/b']);
  });

  it('no other account ⇒ no retry (never onto ambient, which may be the same login)', async () => {
    answerBy(new Set(['/slots/a']));
    const { provider, opts } = wiredProvider(['a'], [], []);
    await expect(provider.evaluate('judge', opts)).rejects.toBeInstanceOf(AccountUsageLimitedError);
    expect(childHomes()).toEqual(['/slots/a']);
  });

  it('a resolver that names the same account again ⇒ no retry', async () => {
    answerBy(new Set(['/slots/a']));
    const provider = new CodexCliIntelligenceProvider({
      codexPath: '/usr/local/bin/codex',
      resolveAccount: () => ({ accountId: 'a', configHome: '/slots/a' }),
      onCallObserved: () => {},
    });
    await expect(provider.evaluate('judge')).rejects.toBeInstanceOf(AccountUsageLimitedError);
    expect(childHomes()).toEqual(['/slots/a']);
  });

  it('a caller-named account (accountOverride) is never moved', async () => {
    answerBy(new Set(['/slots/a']));
    const { provider } = wiredProvider(['b'], [], []);
    await expect(
      provider.evaluate('judge', { accountOverride: { accountId: 'a', configHome: '/slots/a' } }),
    ).rejects.toThrow(/usage limit/);
    expect(childHomes()).toEqual(['/slots/a']);
  });

  it('too little of the deadline left ⇒ no retry, and the breaker stays closed', async () => {
    answerBy(new Set(['/slots/a']));
    const { provider, opts } = wiredProvider(['a', 'b'], [], []);
    const breaker = spyBreaker();
    const wrapped = new CircuitBreakingIntelligenceProvider(provider, breaker as never);
    await expect(wrapped.evaluate('judge', { ...opts, timeoutMs: 4_000 })).rejects.toBeInstanceOf(AccountUsageLimitedError);
    expect(childHomes()).toEqual(['/slots/a']);
    expect(breaker.onRateLimited).not.toHaveBeenCalled();
  });

  it('FINDING 1: both accounts walled, then a NEW independent call ⇒ neutral refusal, breaker never opens', async () => {
    answerBy(new Set(['/slots/a', '/slots/b']));
    const { provider, opts } = wiredProvider(['a', 'b'], [], []);
    const breaker = spyBreaker();
    const wrapped = new CircuitBreakingIntelligenceProvider(provider, breaker as never);
    // Call 1: A walls, the retry on B walls too (the final attempt).
    await expect(wrapped.evaluate('first', opts)).rejects.toBeInstanceOf(AccountUsageLimitedError);
    expect(isInternalCodexAccountHeld('a') && isInternalCodexAccountHeld('b')).toBe(true);
    // Call 2: every pool account is held. It is NOT sent to the ambient login.
    execFileSpy.mockClear();
    await expect(wrapped.evaluate('second', opts)).rejects.toBeInstanceOf(NoEligibleLoginError);
    expect(childHomes()).toEqual([]);
    expect(breaker.onRateLimited).not.toHaveBeenCalled();
    expect(breaker.release).toHaveBeenCalledTimes(2);
  });

  it('selection switched off still runs ambient (no source ⇒ null, never the refusal)', () => {
    recordInternalCodexCall({ accountId: 'a', latencyMs: 10, ok: false, usageLimited: true });
    setInternalCodexAccountSource(null);
    expect(resolveInternalCodexAccount()).toBeNull();
  });

  it('a source that picks nothing for its own reasons stays ambient even while an account is held', () => {
    setInternalCodexAccountSource(() => null);
    recordInternalCodexCall({ accountId: 'a', latencyMs: 10, ok: false, usageLimited: true });
    expect(resolveInternalCodexAccount()).toBeNull();
  });

  it('FINDING 2 (plain transport): the retry is subscription-only with file credentials', async () => {
    const saved = { hatch: process.env.INSTAR_DISABLE_RULE1_OPENAI, key: process.env.OPENAI_API_KEY };
    process.env.INSTAR_DISABLE_RULE1_OPENAI = '1';
    process.env.OPENAI_API_KEY = 'test-key-not-real';
    try {
      answerBy(new Set(['/slots/a']));
      const { provider, opts } = wiredProvider(['a', 'b'], [], []);
      await expect(provider.evaluate('judge', opts)).resolves.toBe('answer-from-/slots/b');
      const [first, retry] = childSpawns();
      expect(first!.args).not.toContain('cli_auth_credentials_store="file"'); // unchanged first attempt
      expect(retry!.args.slice(0, 3)).toEqual(['exec', '-c', 'cli_auth_credentials_store="file"']);
      expect(retry!.env.OPENAI_API_KEY).toBeUndefined();
      expect(retry!.env.CODEX_HOME).toBe('/slots/b');
    } finally {
      if (saved.hatch === undefined) delete process.env.INSTAR_DISABLE_RULE1_OPENAI;
      else process.env.INSTAR_DISABLE_RULE1_OPENAI = saved.hatch;
      if (saved.key === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = saved.key;
    }
  });

  it('FINDING 2 (exec-json transport): the retry is subscription-only with file credentials', async () => {
    const saved = { hatch: process.env.INSTAR_DISABLE_RULE1_OPENAI, key: process.env.OPENAI_API_KEY };
    process.env.INSTAR_DISABLE_RULE1_OPENAI = '1';
    process.env.OPENAI_API_KEY = 'test-key-not-real';
    try {
      execJsonSpy.mockImplementation(async (_bin: string, args: string[], o: { env: Record<string, string> }) => {
        if (o.env.CODEX_HOME === '/slots/a') return { exitCode: 1, stderrTail: USAGE_LIMIT_STDERR };
        writeFileSync(args[args.indexOf('--output-last-message') + 1]!, `answer-from-${o.env.CODEX_HOME}`);
        return { exitCode: 0, stderrTail: '' };
      });
      const { provider, opts } = wiredProvider(['a', 'b'], [], [], { resolveExecJson: () => true });
      await expect(provider.evaluate('judge', opts)).resolves.toBe('answer-from-/slots/b');
      const calls = execJsonSpy.mock.calls as Array<[string, string[], { env: Record<string, string | undefined> }]>;
      expect(calls).toHaveLength(2);
      expect(calls[0]![1]).not.toContain('cli_auth_credentials_store="file"');
      expect(calls[1]![1].slice(0, 3)).toEqual(['exec', '-c', 'cli_auth_credentials_store="file"']);
      expect(calls[1]![2].env.OPENAI_API_KEY).toBeUndefined();
      expect(calls[1]![2].env.CODEX_HOME).toBe('/slots/b');
    } finally {
      if (saved.hatch === undefined) delete process.env.INSTAR_DISABLE_RULE1_OPENAI;
      else process.env.INSTAR_DISABLE_RULE1_OPENAI = saved.hatch;
      if (saved.key === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = saved.key;
    }
  });
});

describe('usage-limit hold (CMT-2876)', () => {
  afterEach(() => {
    setInternalCodexAccountSource(null);
    flushInternalCodexCalls();
  });

  it('holds for USAGE_LIMIT_HOLD_MS, then releases', () => {
    const t = Date.now();
    recordInternalCodexCall({ accountId: 'a', latencyMs: 10, ok: false, usageLimited: true }, t);
    expect(isInternalCodexAccountHeld('a', t + USAGE_LIMIT_HOLD_MS - 1)).toBe(true);
    expect(isInternalCodexAccountHeld('a', t + USAGE_LIMIT_HOLD_MS)).toBe(false);
  });

  it('an ordinary failure or a success holds nothing', () => {
    recordInternalCodexCall({ accountId: 'a', latencyMs: 10, ok: false });
    recordInternalCodexCall({ accountId: 'b', latencyMs: 10, ok: true });
    expect(isInternalCodexAccountHeld('a')).toBe(false);
    expect(isInternalCodexAccountHeld('b')).toBe(false);
  });

  it('the source is told which accounts are held', () => {
    recordInternalCodexCall({ accountId: 'a', latencyMs: 10, ok: false, usageLimited: true });
    setInternalCodexAccountSource((isHeld) => (isHeld('a') ? { accountId: 'b', configHome: '/slots/b' } : null));
    // Setting a source clears holds (a new pool), so record again after it.
    recordInternalCodexCall({ accountId: 'a', latencyMs: 10, ok: false, usageLimited: true });
    expect(resolveInternalCodexAccount()?.accountId).toBe('b');
  });

  it('the usage-limit wording is matched narrowly', () => {
    expect(isCodexUsageLimitMessage(USAGE_LIMIT_STDERR)).toBe(true);
    expect(isCodexUsageLimitMessage('error: usage_limit_reached')).toBe(true);
    expect(isCodexUsageLimitMessage('rate limit exceeded (429)')).toBe(false);
    expect(isCodexUsageLimitMessage('Codex CLI error: timed out after 30000ms')).toBe(false);
  });
});
