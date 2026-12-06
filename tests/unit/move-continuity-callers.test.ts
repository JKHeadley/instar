/**
 * Account-move continuity §3/§5 (docs/specs/account-move-continuity-repair.md)
 * at the callers of the swap funnel: a deferred move is a wait, never a failure
 * (no breaker, no gave-up notice, no spent retry budget); each reactive caller
 * passes only the evidence it holds; a proactive pre-stop refusal backs off
 * without a ledger row; the work gate reads a Codex session's subagent leg as
 * affirmatively empty; and never-silent moves past a deferred swap rung on the
 * same tick.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  UsageWallRescue,
  WALL_NOTICE_GAVE_UP,
  type UsageWallRescueDeps,
} from '../../src/core/UsageWallRescue.js';
import type { SwapResult } from '../../src/core/QuotaAwareScheduler.js';
import { InteractiveLoginExpiredRecovery, type InteractiveLoginExpiredSignal } from '../../src/core/InteractiveLoginExpiredRecovery.js';
import { DeviceLimitSessionMover, type DeviceLimitMoverSession } from '../../src/core/DeviceLimitSessionMover.js';
import { SwapAntiThrashEngine, resolveAntiThrashKnobs, retentionBoundMs, type AntiThrashKnobs } from '../../src/core/SwapAntiThrash.js';
import { SwapLedger, type SwapLedgerRow } from '../../src/core/SwapLedger.js';
import { SwapWorkGate, type SwapWorkGateDeps, type WorkLegState } from '../../src/core/SwapWorkGate.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { NeverSilentStore } from '../../src/monitoring/neverSilent/NeverSilentStore.js';
import { NeverSilentWatcher, type NeverSilentConfig, type NeverSilentDeps, type SessionFacts } from '../../src/monitoring/neverSilent/NeverSilentWatcher.js';
import type { ConversationSilenceJudge, SilenceVerdict } from '../../src/monitoring/neverSilent/ConversationSilenceJudge.js';
import type { SubscriptionAccount, AccountQuotaSnapshot } from '../../src/core/SubscriptionPool.js';

// ── UsageWallRescue ─────────────────────────────────────────────────────────

const WALL_NOW = Date.parse('2026-11-04T17:00:00Z');

function wallAcct(id: string, util: number, resetsAt = '2026-11-20T00:00:00Z'): SubscriptionAccount {
  return {
    id,
    nickname: id,
    email: `${id}@example.com`,
    provider: 'anthropic',
    framework: 'claude-code',
    configHome: `/h/.claude-${id}`,
    status: 'active',
    lastQuota: { sevenDay: { utilizationPct: util, resetsAt }, measuredAt: new Date(WALL_NOW - 5 * 60_000).toISOString() },
  } as SubscriptionAccount;
}

type RescueSwapArgs = Parameters<UsageWallRescueDeps['swap']>[0];

function makeRescue(opts: {
  swap: (a: RescueSwapArgs) => Promise<SwapResult>;
  sessions?: Record<string, { subscriptionAccountId?: string | null; framework?: string }>;
  cfg?: { wallRescue?: { enabled: boolean }; autoSwapOnRateLimit?: boolean };
  maxMovesPerHour?: number;
}) {
  const accounts = [wallAcct('walled', 100), wallAcct('roomy', 10)];
  const sessions = opts.sessions ?? { s1: {} };
  const swap = vi.fn(opts.swap);
  let now = WALL_NOW;
  const notices: Array<[string, string]> = [];
  const rescue = new UsageWallRescue({
    notifyUser: (n, t) => { notices.push([n, t]); return true; },
    readConfig: () => opts.cfg ?? { wallRescue: { enabled: true } },
    listAccounts: () => accounts,
    getSession: (n) => sessions[n],
    configHomeForSession: () => undefined,
    resolveDefaultAccountId: async () => 'walled',
    swap,
    now: () => now,
    ...(opts.maxMovesPerHour !== undefined ? { maxMovesPerHour: opts.maxMovesPerHour } : {}),
  });
  return { rescue, swap, notices, advance: (ms: number) => { now += ms; } };
}

const DEFERRED: SwapResult = { swapped: false, toAccountId: 'roomy', reason: 'deferred:no-wall-evidence', outcome: 'deferred' };

describe('UsageWallRescue — a deferred move is a wait', () => {
  it("returns 'deferred'; five deferrals open no breaker and send no gave-up notice", async () => {
    let result: SwapResult = DEFERRED;
    const { rescue, swap, notices, advance } = makeRescue({ swap: async () => result });
    for (let i = 0; i < 5; i++) {
      expect(await rescue.onUsageWall('s1')).toBe('deferred');
      advance(10 * 60_000); // the base re-check interval
    }
    expect(swap).toHaveBeenCalledTimes(5);
    expect(notices).toEqual([]);
    // Still not breaker-open, not cooling-down: a sixth attempt runs the move.
    result = { swapped: true, toAccountId: 'roomy', reason: 'swapped-pending', continuity: 'pending' };
    expect(await rescue.onUsageWall('s1')).toBe('swapped');
    expect(swap).toHaveBeenCalledTimes(6);
  });

  it('the same five results as plain failures DO open the breaker and send the gave-up notice (the boundary)', async () => {
    const { rescue, notices, advance } = makeRescue({
      swap: async () => ({ swapped: false, toAccountId: 'roomy', reason: 'refresh-failed' }),
    });
    const outcomes: string[] = [];
    for (const wait of [10, 20, 40, 80, 160]) {
      outcomes.push(await rescue.onUsageWall('s1'));
      advance(wait * 60_000);
    }
    expect(outcomes).toEqual(['failed', 'failed', 'failed', 'failed', 'failed']);
    expect(notices).toEqual([['s1', WALL_NOTICE_GAVE_UP]]);
    expect(await rescue.onUsageWall('s1')).toBe('breaker-open');
  });

  it('gives back the hourly budget: deferrals never make a session rate-capped', async () => {
    const sessions: Record<string, object> = { s0: {}, s1: {}, s2: {} };
    const { rescue, swap } = makeRescue({ swap: async () => DEFERRED, sessions, maxMovesPerHour: 2 });
    expect(await rescue.onUsageWall('s0')).toBe('deferred');
    expect(await rescue.onUsageWall('s1')).toBe('deferred');
    expect(await rescue.onUsageWall('s2')).toBe('deferred');
    expect(rescue.status().movesLastHour).toBe(0);
    expect(swap).toHaveBeenCalledTimes(3);
  });

  it('a completed move does spend the hourly budget (the boundary)', async () => {
    const sessions: Record<string, object> = { s0: {}, s1: {}, s2: {} };
    const { rescue } = makeRescue({
      swap: async () => ({ swapped: true, toAccountId: 'roomy', reason: 'swapped-pending', continuity: 'pending' }),
      sessions, maxMovesPerHour: 2,
    });
    expect(await rescue.onUsageWall('s0')).toBe('swapped');
    expect(await rescue.onUsageWall('s1')).toBe('swapped');
    expect(await rescue.onUsageWall('s2')).toBe('rate-capped');
    expect(rescue.status().movesLastHour).toBe(2);
  });
});

describe('UsageWallRescue — wall evidence only for a proven-identity usage wall', () => {
  it('a tagged (proven) session at a usage wall passes usage-wall evidence observed now', async () => {
    const { rescue, swap } = makeRescue({
      swap: async () => DEFERRED, sessions: { s1: { subscriptionAccountId: 'walled' } },
    });
    await rescue.onUsageWall('s1');
    expect(swap.mock.calls[0][0]).toMatchObject({
      exhaustedAccountId: 'walled',
      callerClass: 'reactive-swap',
      strandedEligible: true,
      sourceCannotServe: { kind: 'usage-wall', observedAt: new Date(WALL_NOW).toISOString() },
    });
  });

  it('an untagged (default-slot candidate) session passes no evidence', async () => {
    const { rescue, swap } = makeRescue({ swap: async () => DEFERRED });
    await rescue.onUsageWall('s1');
    expect(swap.mock.calls[0][0]).toMatchObject({ exhaustedAccountId: 'walled', sourceWasUntagged: true, strandedEligible: true });
    expect(swap.mock.calls[0][0]).not.toHaveProperty('sourceCannotServe');
  });

  it('a throttle on a proven session passes no evidence (a throttle is not a wall)', async () => {
    const { rescue, swap } = makeRescue({
      swap: async () => DEFERRED,
      sessions: { s1: { subscriptionAccountId: 'walled' } },
      cfg: { autoSwapOnRateLimit: true },
    });
    expect(await rescue.onThrottleEscalated('s1')).toBe('deferred');
    expect(swap.mock.calls[0][0]).not.toHaveProperty('sourceCannotServe');
    expect(swap.mock.calls[0][0]).toMatchObject({ strandedEligible: true });
  });
});

// ── InteractiveLoginExpiredRecovery ─────────────────────────────────────────

const SIG: InteractiveLoginExpiredSignal = {
  session: 'sagemind-topic-42', sessionName: 'topic 42', configHome: '/home/x/.claude-sagemind-justin',
  accountId: 'sagemind-justin', matchedLine: 'Not logged in · Run /login', protected: false,
};

type LoginSwapArgs = Parameters<ConstructorParameters<typeof InteractiveLoginExpiredRecovery>[0]['swap']>[0];
type LoginSwapResult = Awaited<ReturnType<ConstructorParameters<typeof InteractiveLoginExpiredRecovery>[0]['swap']>>;

function makeLogin(result: () => LoginSwapResult) {
  let clock = 1_000_000;
  const swapCalls: LoginSwapArgs[] = [];
  const failures: unknown[] = [];
  const r = new InteractiveLoginExpiredRecovery({
    observe: async () => ({ accountId: 'sagemind-justin', marked: true, accountStatus: 'needs-reauth' }),
    swap: async (a) => { swapCalls.push(a); return result(); },
    now: () => clock,
    onSwapFailed: (f) => failures.push(f),
  });
  return { r, swapCalls, failures, tick: (ms: number) => { clock += ms; } };
}

describe('InteractiveLoginExpiredRecovery — continuity', () => {
  it('passes login-expired evidence observed now, and is stranded-eligible', async () => {
    const { r, swapCalls } = makeLogin(() => ({ swapped: true, toAccountId: 'gearfinity', reason: 'swapped-pending', continuity: 'pending' }));
    await r.handle(SIG);
    expect(swapCalls[0]).toEqual({
      sessionName: SIG.session, exhaustedAccountId: 'sagemind-justin', nowMs: 1_000_000,
      sourceCannotServe: { kind: 'login-expired', observedAt: new Date(1_000_000).toISOString() },
      strandedEligible: true,
    });
  });

  it('a deferred result spends no attempt budget and starts no cooldown; no failure is reported', async () => {
    const { r, swapCalls, failures } = makeLogin(() => ({
      swapped: false, toAccountId: 'gearfinity', reason: 'deferred:no-wall-evidence', outcome: 'deferred',
    }));
    for (let i = 0; i < 5; i++) {
      expect(await r.handle(SIG)).toMatchObject({ outcome: 'swap-refused', reason: 'deferred:no-wall-evidence' });
    }
    // Five immediate re-offers all reached the swap: no cooldown, no 3-attempt cap.
    expect(swapCalls).toHaveLength(5);
    expect(failures).toEqual([]);
  });

  it('a plain refusal spends the budget: the immediate re-offer is in cooldown (the boundary)', async () => {
    const { r, swapCalls, failures } = makeLogin(() => ({ swapped: false, toAccountId: null, reason: 'refresh-failed' }));
    await r.handle(SIG);
    expect((await r.handle(SIG)).outcome).toBe('cooldown');
    expect(swapCalls).toHaveLength(1);
    expect(failures).toHaveLength(1);
  });
});

// ── DeviceLimitSessionMover ─────────────────────────────────────────────────

const DL_T0 = Date.parse('2026-10-31T12:00:00Z');

function makeMover(result: () => { swapped: boolean; toAccountId?: string; reason?: string; outcome?: 'deferred' }, benchedSince?: (id: string) => string | null) {
  let clock = DL_T0;
  const swaps: Array<Parameters<ConstructorParameters<typeof DeviceLimitSessionMover>[0]['swap']>[0]> = [];
  const live: DeviceLimitMoverSession[] = [{ tmuxSession: 's1', name: 's1', subscriptionAccountId: 'acct-a', jobSlug: null, protected: false }];
  const mover = new DeviceLimitSessionMover({
    listSessions: () => live,
    isBenched: () => true,
    ...(benchedSince ? { benchedSince } : {}),
    swap: async (a) => { swaps.push(a); return result(); },
    now: () => clock,
    sleep: async (ms) => { clock += ms; },
  });
  return { mover, swaps };
}

describe('DeviceLimitSessionMover — continuity', () => {
  it('observedAt is when the bench began, so a session that answered after it no longer counts as unable to serve', async () => {
    const since = new Date(DL_T0 - 3_600_000).toISOString();
    const { mover, swaps } = makeMover(() => ({ swapped: true, toAccountId: 'acct-b' }), () => since);
    await mover.moveOff('acct-a');
    expect(swaps[0].sourceCannotServe).toEqual({ kind: 'device-limit', observedAt: since });
  });

  it('an unreadable or future bench time falls back to now', async () => {
    for (const bad of ['not-a-date', new Date(DL_T0 + 60_000).toISOString(), null]) {
      const { mover, swaps } = makeMover(() => ({ swapped: true, toAccountId: 'acct-b' }), () => bad);
      await mover.moveOff('acct-a');
      expect(swaps[0].sourceCannotServe).toEqual({ kind: 'device-limit', observedAt: new Date(DL_T0).toISOString() });
    }
  });

  it('passes device-limit evidence observed now when no bench time is wired, and is stranded-eligible', async () => {
    const { mover, swaps } = makeMover(() => ({ swapped: true, toAccountId: 'acct-b' }));
    await mover.moveOff('acct-a');
    expect(swaps[0]).toEqual({
      sessionName: 's1', exhaustedAccountId: 'acct-a', nowMs: DL_T0,
      sourceCannotServe: { kind: 'device-limit', observedAt: new Date(DL_T0).toISOString() },
      strandedEligible: true,
    });
  });

  it('a deferred move spends no attempt: four offers in a row all reach the swap, counted as skipped', async () => {
    const { mover, swaps } = makeMover(() => ({ swapped: false, reason: 'deferred:no-wall-evidence', outcome: 'deferred' }));
    for (let i = 0; i < 4; i++) await mover.moveOff('acct-a');
    expect(swaps).toHaveLength(4);
    expect(mover.counters).toMatchObject({ queued: 4, moved: 0, refused: 0, skipped: 4 });
  });

  it('a refused move spends an attempt: the next offer is skipped by the cooldown (the boundary)', async () => {
    const { mover, swaps } = makeMover(() => ({ swapped: false, reason: 'refresh-failed' }));
    await mover.moveOff('acct-a');
    await mover.moveOff('acct-a');
    expect(swaps).toHaveLength(1);
    expect(mover.counters).toMatchObject({ refused: 1, skipped: 1 });
  });
});

// ── SwapAntiThrashEngine.noteContinuityRefusal ──────────────────────────────

describe('SwapAntiThrashEngine.noteContinuityRefusal', () => {
  const AT_NOW = Date.parse('2026-07-02T15:00:00Z');
  let dir: string;
  let now = AT_NOW;

  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swap-at-cont-')); now = AT_NOW; });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/move-continuity-callers.test.ts:cleanup' });
  });

  const knobs = (): AntiThrashKnobs => resolveAntiThrashKnobs({ enabled: true, dryRun: false }, { thresholdPct: 80, tickMs: 180_000 });
  const ledgerPath = () => path.join(dir, 'state', 'swap-ledger.jsonl');
  function makeEngine() {
    const ledger = new SwapLedger({ filePath: ledgerPath(), windowMs: () => retentionBoundMs(knobs()), now: () => now });
    const engine = new SwapAntiThrashEngine({ ledger, getKnobs: knobs, now: () => now, raiseAttention: () => {} });
    engine.hydrate();
    return engine;
  }
  function readRows(): SwapLedgerRow[] {
    if (!fs.existsSync(ledgerPath())) return [];
    return fs.readFileSync(ledgerPath(), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as SwapLedgerRow);
  }
  function acct(id: string, util: number): SubscriptionAccount {
    const lastQuota: AccountQuotaSnapshot = {
      sevenDay: { utilizationPct: util, resetsAt: '2026-07-03T00:00:00Z' },
      source: 'oauth-usage-endpoint-fallback',
      measuredAt: new Date(now - 60_000).toISOString(),
    };
    return { id, nickname: id, email: `${id}@example.com`, provider: 'anthropic', framework: 'claude-code', configHome: `/h/.claude-${id}`, status: 'active', lastQuota, enrolledAt: '2026-06-01T00:00:00Z', version: 1 };
  }
  const evaluate = (engine: SwapAntiThrashEngine) => engine.evaluateIntent({
    session: 'sess-1', fromAccountId: 'hot', accounts: [acct('hot', 85), acct('cool', 20)], nowMs: now, targetsUsedThisTick: new Set(),
  });

  it('sets the failure backoff (tickMs·2, capped at dwell) and writes no ledger row', () => {
    const engine = makeEngine();
    const before = readRows();
    engine.noteContinuityRefusal('sess-1', now);
    expect(readRows()).toEqual(before);
    expect(readRows().filter((r) => r.session === 'sess-1')).toEqual([]);
    const k = knobs();
    const backoff = Math.min(k.tickMs * 2, k.dwellMs);
    expect(evaluate(engine)).toEqual({ action: 'skip', why: 'failure-backoff' });
    now += backoff - 1;
    expect(evaluate(engine)).toEqual({ action: 'skip', why: 'failure-backoff' });
    now += 1;
    expect(evaluate(engine)).not.toEqual({ action: 'skip', why: 'failure-backoff' });
  });

  it('a second refusal doubles the backoff, still with no row', () => {
    const engine = makeEngine();
    engine.noteContinuityRefusal('sess-1', now);
    engine.noteContinuityRefusal('sess-1', now);
    expect(readRows().filter((r) => r.session === 'sess-1')).toEqual([]);
    const k = knobs();
    const backoff = Math.min(k.tickMs * 4, k.dwellMs);
    now += backoff - 1;
    expect(evaluate(engine)).toEqual({ action: 'skip', why: 'failure-backoff' });
    now += 1;
    expect(evaluate(engine)).not.toEqual({ action: 'skip', why: 'failure-backoff' });
  });

  it('another session is not backed off', () => {
    const engine = makeEngine();
    engine.noteContinuityRefusal('other', now);
    expect(evaluate(engine)).not.toEqual({ action: 'skip', why: 'failure-backoff' });
  });

  it('recordExecFailure, by contrast, DOES write a ledger row (the boundary)', () => {
    const engine = makeEngine();
    engine.recordExecFailure({ session: 'sess-1', from: 'hot', to: 'cool', kind: 'proactive', errorClass: 'refresh-failed', nowMs: now });
    expect(readRows().filter((r) => r.session === 'sess-1').length).toBeGreaterThan(0);
  });
});

// ── SwapWorkGate: the Codex subagent leg ────────────────────────────────────

function workGate(framework: string | null, claudeSessionId: string | null, codexTurn: WorkLegState = 'idle') {
  const hasActiveSubagents = vi.fn(() => false);
  const deps: SwapWorkGateDeps = {
    checkSessionWorkState: vi.fn(async () => 'idle' as WorkLegState),
    getClaudeSessionId: () => claudeSessionId,
    hasActiveSubagents,
    getActiveSubagents: () => [],
    frameworkFor: () => framework,
    codexRolloutFor: () => '/tmp/rollout.jsonl',
    readCodexTurnState: async () => codexTurn,
  };
  return { gate: new SwapWorkGate(deps), hasActiveSubagents };
}

describe('SwapWorkGate — Codex subagent leg', () => {
  it('codex-cli, idle turn, no Claude session id → not busy, subagentLeg ok, empty list', async () => {
    const { gate, hasActiveSubagents } = workGate('codex-cli', null, 'idle');
    const p = await gate.probe('codex-sess');
    expect(p).toMatchObject({ busy: false, subagentLeg: 'ok', subagents: [], turnLeg: 'idle', reason: null });
    expect(hasActiveSubagents).not.toHaveBeenCalled();
  });

  it('codex-cli with a working turn is still busy (the turn leg decides)', async () => {
    const { gate } = workGate('codex-cli', null, 'working');
    const p = await gate.probe('codex-sess');
    expect(p).toMatchObject({ busy: true, subagentLeg: 'ok', reason: 'busy-turn' });
  });

  it('claude-code with no session id keeps the absent leg and reads busy (the boundary)', async () => {
    const { gate } = workGate('claude-code', null);
    const p = await gate.probe('claude-sess');
    expect(p.busy).toBe(true);
    expect(p.subagentLeg).toBe('absent');
  });
});

// ── NeverSilentWatcher: a deferred swap skips the swap rung ─────────────────

describe('NeverSilentWatcher — a deferred swap', () => {
  let t = 1_000_000;
  const now = () => t;
  beforeEach(() => { t = 1_000_000; });

  function harness(swap: NeverSilentDeps['swap']) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ns-cont-'));
    const store = new NeverSilentStore(dir, now);
    const moves: string[] = [];
    const sent: string[] = [];
    const session: SessionFacts = { tmuxSession: 'agent-topic-7', framework: 'claude-code', accountId: 'claude-a', configHome: '/h/a', alive: true, startedAt: 1 };
    const judge = {
      judge: async () => ({ silenceClass: 'engine-login', confidence: 0.95, route: 'jev', evidence: 'x', truncated: false, actionsSinceMessage: 'none', calls: 1 }) as SilenceVerdict,
    } as unknown as ConversationSilenceJudge;
    const cfg: NeverSilentConfig = { enabled: true, judge: true, actions: true, frameworkFallback: true, confidenceFloor: 0.8, noticeAfterMs: 60_000 };
    const swapFn = vi.fn(swap);
    const deps: NeverSilentDeps = {
      store, config: () => cfg, judge,
      resolveSession: () => session,
      capturePane: () => '⏺ Login reached its time limit · Please run /login',
      authStatus: async () => ({ loggedIn: false }),
      accountFacts: () => ({ id: 'claude-a', status: 'active', loginCheck: 'unavailable' }),
      healthyByFramework: () => ({ 'codex-cli': 3, 'claude-code': 2 }),
      sameEngineHealthy: () => true, // another Claude account: the swap rung applies first
      fallbackEngine: (_p, _s, tried) => (tried.includes('codex-cli') ? null : 'codex-cli'),
      hints: () => [],
      isPinned: () => false,
      isProtected: () => false,
      observeLoginExpired: async () => {},
      swap: swapFn,
      applyFallback: async (_p, _k, target) => { moves.push(target); return { ok: true, from: null, fromUpdatedBy: null }; },
      restoreFallback: async () => true,
      sendNotice: async (_p, _k, text) => { sent.push(text); return String(sent.length); },
      repairStarted: () => true,
      accountHealthy: () => false,
      now,
    };
    const w = new NeverSilentWatcher(deps);
    return { w, store, moves, sent, swapFn, session, cleanup: () => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/move-continuity-callers.test.ts:ns-cleanup' }) };
  }

  it('deferred: re-decides without the swap rung (engine fallback) on the same tick; attempts stay 0', async () => {
    const h = harness(async () => ({ swapped: false, reason: 'deferred:no-wall-evidence', deferred: true }));
    h.w.onInbound('telegram', '7', '101', 'hello?');
    t += 61_000;
    await h.w.tick();
    expect(h.swapFn).toHaveBeenCalledTimes(1);
    expect(h.swapFn.mock.calls[0][0]).toBe(h.session);
    expect(h.swapFn.mock.calls[0][1]).toEqual({ silenceClass: 'engine-login', loginProbe: undefined });
    expect(h.moves).toEqual(['codex-cli']);
    const inc = h.store.snapshot().incidents[0]!;
    expect(inc.attempts).toBe(0);
    expect(inc.action).toBe('fallback');
    h.cleanup();
  });

  it('a refused (not deferred) swap counts an attempt and moves nothing this tick (the boundary)', async () => {
    const h = harness(async () => ({ swapped: false, reason: 'refresh-failed' }));
    h.w.onInbound('telegram', '7', '101', 'hello?');
    t += 61_000;
    await h.w.tick();
    expect(h.swapFn).toHaveBeenCalledTimes(1);
    expect(h.moves).toEqual([]);
    const inc = h.store.snapshot().incidents[0]!;
    expect(inc.attempts).toBe(1);
    expect(inc.action).toBe('swap');
    expect(inc.outcome).toBe('refused');
    h.cleanup();
  });

  it('a succeeded swap counts an attempt and records succeeded', async () => {
    const h = harness(async () => ({ swapped: true }));
    h.w.onInbound('telegram', '7', '101', 'hello?');
    t += 61_000;
    await h.w.tick();
    const inc = h.store.snapshot().incidents[0]!;
    expect(inc.attempts).toBe(1);
    expect(inc.outcome).toBe('succeeded');
    expect(h.moves).toEqual([]);
    h.cleanup();
  });
});
