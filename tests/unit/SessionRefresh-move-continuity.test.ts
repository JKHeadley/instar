/**
 * Account-move continuity §2–§4 (docs/specs/account-move-continuity-repair.md)
 * at the SessionRefresh funnel: the pre-stop proof, the refusal/deferral when it
 * fails, the evidence override, the checks made at the stop, and the honest
 * continuity result.
 *
 * Every environment touch is a fake MoveContinuityDeps. No configHome is passed,
 * so the onboarding seed and the legacy transcript copy never run; the move is
 * an account move because `accountId` differs from the session's
 * `subscriptionAccountId`.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { SessionRefresh, type SwapContinuityGateContext } from '../../src/core/SessionRefresh.js';
import { StrandedDeferralCounter, type MoveContinuityDeps, type SourceCannotServe, type CarrierTarget } from '../../src/core/moveContinuity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { SessionManager } from '../../src/core/SessionManager.js';
import type { StateManager } from '../../src/core/StateManager.js';
import type { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import type { TopicResumeMap } from '../../src/core/TopicResumeMap.js';
import type { SwapContinuityStore } from '../../src/core/SwapContinuityStore.js';
import type { WorkProbeResult } from '../../src/core/SwapWorkGate.js';

const TOPIC = 9235;
const SESSION = 'echo-move';
const SRC = 'acct-src';
const DST = 'acct-dst';
const LIVE_ID = 'uuid-live-1';
const SOURCE_BYTES = 'hello transcript';

let tmp: string;
let sourceFile: string;

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'move-cont-'));
  sourceFile = path.join(tmp, `${LIVE_ID}.jsonl`);
  fs.writeFileSync(sourceFile, SOURCE_BYTES);
});

afterEach(() => {
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/SessionRefresh-move-continuity.test.ts:cleanup' });
});

interface McOver {
  findSourceFile?: MoveContinuityDeps['findSourceFile'];
  placeIntoTarget?: MoveContinuityDeps['placeIntoTarget'];
  recheckEvidence?: MoveContinuityDeps['recheckEvidence'];
  answeredSince?: MoveContinuityDeps['answeredSince'];
  launchedResumeId?: MoveContinuityDeps['launchedResumeId'];
  landedHomeHas?: MoveContinuityDeps['landedHomeHas'];
  initialCarrier?: string | null;
}

/** A fake environment whose carrier is a stateful slot (save then read back). */
function makeMc(over: McOver = {}) {
  const carrier: { value: string | null } = { value: over.initialCarrier ?? null };
  const order: string[] = [];
  const mc = {
    accountHome: vi.fn((accountId: string | null, _framework: string): string | null => (accountId ? `/homes/${accountId}` : null)),
    carrierRead: vi.fn((_t: CarrierTarget, _framework: string): string | null => carrier.value),
    carrierSave: vi.fn((_t: CarrierTarget, id: string): boolean => { carrier.value = id; return true; }),
    findSourceFile: vi.fn(over.findSourceFile ?? (async () => sourceFile)),
    placeIntoTarget: vi.fn(over.placeIntoTarget ?? (async () => { order.push('place'); return { ok: true, outcome: 'copied' }; })),
    recheckEvidence: vi.fn(over.recheckEvidence ?? (() => false)),
    answeredSince: vi.fn(over.answeredSince ?? (async () => false)),
    raiseLostResume: vi.fn(),
    launchedResumeId: vi.fn(over.launchedResumeId ?? (async () => LIVE_ID)),
    landedHomeHas: vi.fn(over.landedHomeHas ?? (() => true)),
  } satisfies MoveContinuityDeps;
  return { mc, carrier, order };
}

interface DepsOver {
  mc?: MoveContinuityDeps | null;
  session?: Record<string, unknown>;
  rateLimit?: { maxPerWindow: number; windowMs: number };
  workGateCtx?: SwapContinuityGateContext | null;
  strandedCounter?: StrandedDeferralCounter | null;
  slack?: boolean;
}

function makeRefresh(over: DepsOver = {}) {
  const order: string[] = [];
  const session = {
    id: 'state-1',
    tmuxSession: SESSION,
    framework: 'claude-code',
    claudeSessionId: LIVE_ID,
    subscriptionAccountId: SRC,
    ...(over.session ?? {}),
  };
  const telegram: Partial<TelegramAdapter> = {
    getTopicForSession: vi.fn().mockReturnValue(over.slack ? null : TOPIC),
  };
  const sessionManager: Partial<SessionManager> = {
    killSession: vi.fn(() => { order.push('kill'); return true; }) as unknown as SessionManager['killSession'],
    isSessionAlive: vi.fn(() => false) as unknown as SessionManager['isSessionAlive'],
  };
  const state: Partial<StateManager> = {
    listSessions: vi.fn((filter?: { status?: string }) =>
      [session].filter(() => !filter?.status || filter.status === 'running'),
    ) as unknown as StateManager['listSessions'],
  };
  const topicResumeMap: Partial<TopicResumeMap> = { remove: vi.fn() as unknown as TopicResumeMap['remove'] };
  const respawner = vi.fn(async () => { order.push('respawn'); return `${SESSION}-2`; });
  const slackRespawner = vi.fn(async () => { order.push('respawn'); return 'slack-new'; });
  const continuityStore = { noteRefusal: vi.fn(), record: vi.fn() };
  const raiseStranded = vi.fn();
  const refresh = new SessionRefresh({
    sessionManager: sessionManager as SessionManager,
    state: state as StateManager,
    telegram: telegram as TelegramAdapter,
    topicResumeMap: topicResumeMap as TopicResumeMap,
    respawner,
    ...(over.slack ? {
      slack: { getChannelForSession: () => 'C123', removeChannelResume: () => {} },
      slackRespawner,
    } : {}),
    rateLimit: over.rateLimit,
    workGateCtx: over.workGateCtx ?? null,
    moveContinuity: over.mc === undefined ? null : over.mc,
    continuityStore: continuityStore as unknown as SwapContinuityStore,
    strandedCounter: over.strandedCounter === undefined ? new StrandedDeferralCounter() : over.strandedCounter,
    raiseStranded,
  });
  return { refresh, sessionManager, respawner, slackRespawner, continuityStore, raiseStranded, order };
}

const EV = (over: Partial<SourceCannotServe> = {}): SourceCannotServe => ({
  kind: 'usage-wall', observedAt: '2026-12-06T10:00:00.000Z', ...over,
});

const idle: WorkProbeResult = { busy: false, turnLeg: 'idle', subagentLeg: 'ok', turnInFlight: false, subagents: [], reason: null };
const busy: WorkProbeResult = { busy: true, turnLeg: 'working', subagentLeg: 'ok', turnInFlight: true, subagents: [], reason: 'busy-turn' };

function gateCtx(knobs: { enabled: boolean; dryRun: boolean }, probes: Array<WorkProbeResult | 'throw'>) {
  let i = 0;
  const probe = vi.fn(async () => {
    const p = probes[Math.min(i, probes.length - 1)];
    i += 1;
    if (p === 'throw') throw new Error('probe exploded');
    return p;
  });
  const ctx: SwapContinuityGateContext = {
    probe,
    getKnobs: () => ({ ...knobs, reactiveGraceMs: 0, recheckMs: 250 }),
    wait: async () => {},
  };
  return { ctx, probe };
}

describe('SessionRefresh move continuity — proof fails, no evidence', () => {
  it('interactive-refresh: placement-failed:<why>, nothing stopped, no rate budget spent', async () => {
    const { mc } = makeMc({ findSourceFile: async () => null });
    const { refresh, sessionManager, respawner, continuityStore } = makeRefresh({
      mc, rateLimit: { maxPerWindow: 1, windowMs: 60_000 },
    });
    const r = await refresh.refreshSession({ sessionName: SESSION, accountId: DST });
    expect(r).toMatchObject({ ok: false, code: 'placement-failed:source-file-not-found' });
    expect(sessionManager.killSession).not.toHaveBeenCalled();
    expect(respawner).not.toHaveBeenCalled();
    expect(continuityStore.noteRefusal).toHaveBeenCalledWith('placement-failed:source-file-not-found');
    expect(continuityStore.record).not.toHaveBeenCalled();
    // The refusal cost no budget: with a budget of ONE, the next refresh still runs…
    const next = await refresh.refreshSession({ sessionName: SESSION });
    expect(next.ok).toBe(true);
    expect(sessionManager.killSession).toHaveBeenCalledTimes(1);
    // …and the budget is real: the one after that is rate limited.
    const third = await refresh.refreshSession({ sessionName: SESSION });
    expect(third).toMatchObject({ ok: false, code: 'rate_limited' });
  });

  it('proactive-swap: placement-failed:<why>, nothing stopped', async () => {
    const { mc } = makeMc({ findSourceFile: async () => null });
    const { refresh, sessionManager, continuityStore } = makeRefresh({ mc });
    const r = await refresh.refreshSession({ sessionName: SESSION, accountId: DST, callerClass: 'proactive-swap' });
    expect(r).toMatchObject({ ok: false, code: 'placement-failed:source-file-not-found' });
    expect(sessionManager.killSession).not.toHaveBeenCalled();
    expect(continuityStore.noteRefusal).toHaveBeenCalledWith('placement-failed:source-file-not-found');
  });

  it('no live id and an empty carrier: placement-failed:no-session-id; a carrier id is used instead of the live one', async () => {
    const empty = makeMc();
    const a = makeRefresh({ mc: empty.mc, session: { claudeSessionId: undefined } });
    const r = await a.refresh.refreshSession({ sessionName: SESSION, accountId: DST });
    expect(r).toMatchObject({ ok: false, code: 'placement-failed:no-session-id' });
    expect(empty.mc.findSourceFile).not.toHaveBeenCalled();
    expect(a.sessionManager.killSession).not.toHaveBeenCalled();

    const saved = makeMc({ initialCarrier: LIVE_ID });
    const b = makeRefresh({ mc: saved.mc, session: { claudeSessionId: undefined } });
    const ok = await b.refresh.refreshSession({ sessionName: SESSION, accountId: DST });
    expect(ok.ok).toBe(true);
    expect(saved.mc.findSourceFile).toHaveBeenCalledWith('claude-code', LIVE_ID, `/homes/${SRC}`);
  });

  it('a failed placement and a refused carrier save each refuse with their own code', async () => {
    const place = makeMc({ placeIntoTarget: async () => ({ ok: false, outcome: 'diverged' }) });
    const a = makeRefresh({ mc: place.mc });
    expect(await a.refresh.refreshSession({ sessionName: SESSION, accountId: DST }))
      .toMatchObject({ ok: false, code: 'placement-failed:placement-error' });
    expect(a.sessionManager.killSession).not.toHaveBeenCalled();

    const save = makeMc();
    save.mc.carrierSave.mockImplementation(() => false);
    const b = makeRefresh({ mc: save.mc });
    expect(await b.refresh.refreshSession({ sessionName: SESSION, accountId: DST }))
      .toMatchObject({ ok: false, code: 'placement-failed:resume-save-refused' });
    expect(save.mc.placeIntoTarget).not.toHaveBeenCalled();
    expect(b.sessionManager.killSession).not.toHaveBeenCalled();
  });

  it('reactive-swap: deferred:no-wall-evidence, nothing stopped, counted under that code', async () => {
    const { mc } = makeMc({ findSourceFile: async () => null });
    const { refresh, sessionManager, continuityStore, raiseStranded } = makeRefresh({ mc });
    const r = await refresh.refreshSession({ sessionName: SESSION, accountId: DST, callerClass: 'reactive-swap' });
    expect(r).toMatchObject({ ok: false, code: 'deferred:no-wall-evidence' });
    expect(sessionManager.killSession).not.toHaveBeenCalled();
    expect(continuityStore.noteRefusal).toHaveBeenCalledWith('deferred:no-wall-evidence');
    expect(mc.raiseLostResume).not.toHaveBeenCalled();
    expect(raiseStranded).not.toHaveBeenCalled();
  });

  it('evidence whose live predicate no longer holds counts as no evidence (defers)', async () => {
    const { mc } = makeMc({ findSourceFile: async () => null, recheckEvidence: () => false });
    const { refresh, sessionManager } = makeRefresh({ mc });
    const r = await refresh.refreshSession({
      sessionName: SESSION, accountId: DST, callerClass: 'reactive-swap', sourceCannotServe: EV(),
    });
    expect(r).toMatchObject({ ok: false, code: 'deferred:no-wall-evidence' });
    expect(mc.recheckEvidence).toHaveBeenCalledWith(EV(), SRC);
    expect(sessionManager.killSession).not.toHaveBeenCalled();
  });

  it('evidence with an unparseable observedAt counts as no evidence', async () => {
    const { mc } = makeMc({ findSourceFile: async () => null, recheckEvidence: () => true });
    const { refresh, sessionManager } = makeRefresh({ mc });
    const r = await refresh.refreshSession({
      sessionName: SESSION, accountId: DST, callerClass: 'reactive-swap', sourceCannotServe: EV({ observedAt: 'not-a-date' }),
    });
    expect(r).toMatchObject({ ok: false, code: 'deferred:no-wall-evidence' });
    expect(sessionManager.killSession).not.toHaveBeenCalled();
  });
});

describe('SessionRefresh move continuity — stranded notice', () => {
  it('raises exactly once on the 3rd consecutive eligible deferral, then short-circuits', async () => {
    const { mc } = makeMc({ findSourceFile: async () => null });
    const { refresh, raiseStranded, continuityStore } = makeRefresh({ mc });
    const move = () => refresh.refreshSession({
      sessionName: SESSION, accountId: DST, callerClass: 'reactive-swap', strandedEligible: true,
    });
    expect((await move()).ok).toBe(false);
    expect((await move()).ok).toBe(false);
    expect(raiseStranded).not.toHaveBeenCalled();
    expect(await move()).toMatchObject({ ok: false, code: 'deferred:no-wall-evidence' });
    expect(raiseStranded).toHaveBeenCalledTimes(1);
    expect(raiseStranded).toHaveBeenCalledWith({ sessionName: SESSION, deferrals: 3 });
    expect(mc.findSourceFile).toHaveBeenCalledTimes(3);
    expect(continuityStore.noteRefusal).toHaveBeenCalledTimes(3);

    // 4th: suppressed — same code, but no proof attempted, no new count, no second notice.
    const fourth = await move();
    expect(fourth).toMatchObject({ ok: false, code: 'deferred:no-wall-evidence' });
    expect(mc.findSourceFile).toHaveBeenCalledTimes(3);
    expect(continuityStore.noteRefusal).toHaveBeenCalledTimes(3);
    expect(raiseStranded).toHaveBeenCalledTimes(1);
  });

  it('after the notice, evidence whose live predicate holds lifts the pause (it re-proves)', async () => {
    let live = false;
    const { mc } = makeMc({ findSourceFile: async () => null, recheckEvidence: () => live });
    const { refresh } = makeRefresh({ mc });
    for (let i = 0; i < 3; i++) {
      await refresh.refreshSession({ sessionName: SESSION, accountId: DST, callerClass: 'reactive-swap', strandedEligible: true });
    }
    expect(mc.findSourceFile).toHaveBeenCalledTimes(3);
    live = true;
    await refresh.refreshSession({
      sessionName: SESSION, accountId: DST, callerClass: 'reactive-swap', strandedEligible: true, sourceCannotServe: EV(),
    });
    expect(mc.findSourceFile).toHaveBeenCalledTimes(4);
  });

  it('after the notice, offered evidence that fails its live re-check keeps the pause: no proof is re-run', async () => {
    const { mc } = makeMc({ findSourceFile: async () => null, recheckEvidence: () => false });
    const { refresh } = makeRefresh({ mc });
    for (let i = 0; i < 3; i++) {
      await refresh.refreshSession({ sessionName: SESSION, accountId: DST, callerClass: 'reactive-swap', strandedEligible: true, sourceCannotServe: EV() });
    }
    const calls = mc.findSourceFile.mock.calls.length;
    for (let i = 0; i < 5; i++) {
      const r = await refresh.refreshSession({ sessionName: SESSION, accountId: DST, callerClass: 'reactive-swap', strandedEligible: true, sourceCannotServe: EV() });
      expect(r).toMatchObject({ ok: false, code: 'deferred:no-wall-evidence' });
    }
    expect(mc.findSourceFile.mock.calls.length).toBe(calls);
  });

  it('deferrals that are not strandedEligible never raise the notice and are never short-circuited', async () => {
    const { mc } = makeMc({ findSourceFile: async () => null });
    const { refresh, raiseStranded } = makeRefresh({ mc });
    for (let i = 0; i < 4; i++) {
      await refresh.refreshSession({ sessionName: SESSION, accountId: DST, callerClass: 'reactive-swap' });
    }
    expect(raiseStranded).not.toHaveBeenCalled();
    expect(mc.findSourceFile).toHaveBeenCalledTimes(4);
  });
});

describe('SessionRefresh move continuity — evidence the session has outlived', () => {
  it('a session that answered after the wall was observed is not moved on that evidence (proof fails later than the file lookup)', async () => {
    const { mc } = makeMc({
      placeIntoTarget: async () => ({ ok: false, outcome: 'target-not-writable' }),
      recheckEvidence: () => true,
      answeredSince: async () => true,
    });
    const env = makeRefresh({ mc });
    const r = await env.refresh.refreshSession({
      sessionName: SESSION, accountId: DST, callerClass: 'reactive-swap', sourceCannotServe: EV(),
    });
    expect(r).toMatchObject({ ok: false, code: 'deferred:no-wall-evidence' });
    expect(mc.answeredSince).toHaveBeenCalledWith('claude-code', sourceFile, expect.any(Number));
    expect(env.sessionManager.killSession).not.toHaveBeenCalled();
    expect(mc.raiseLostResume).not.toHaveBeenCalled();
  });

  it('the same evidence still moves when the session has not answered since', async () => {
    const { mc } = makeMc({
      placeIntoTarget: async () => ({ ok: false, outcome: 'target-not-writable' }),
      recheckEvidence: () => true,
      answeredSince: async () => false,
      launchedResumeId: async () => 'none',
    });
    const env = makeRefresh({ mc });
    const r = await env.refresh.refreshSession({
      sessionName: SESSION, accountId: DST, callerClass: 'reactive-swap', sourceCannotServe: EV(),
    });
    expect(r).toMatchObject({ ok: true, continuity: 'fresh' });
    expect(mc.answeredSince).toHaveBeenCalledWith('claude-code', sourceFile, expect.any(Number));
    expect(env.sessionManager.killSession).toHaveBeenCalledTimes(1);
  });
});

describe('SessionRefresh move continuity — unproved move proceeds on evidence', () => {
  async function runWithEvidence(launched: string | 'none' | null) {
    const { mc } = makeMc({
      findSourceFile: async () => null,
      recheckEvidence: () => true,
      answeredSince: async () => false,
      launchedResumeId: async () => launched,
      landedHomeHas: () => true,
    });
    const env = makeRefresh({ mc });
    const r = await env.refresh.refreshSession({
      sessionName: SESSION, accountId: DST, callerClass: 'reactive-swap', sourceCannotServe: EV(),
    });
    return { r, mc, ...env };
  }

  it('moves, raises the lost-resume notice, kills, and reports fresh when the restart launched without an id', async () => {
    const { r, mc, sessionManager } = await runWithEvidence('none');
    expect(r).toMatchObject({ ok: true, continuity: 'fresh', accountId: DST });
    expect(sessionManager.killSession).toHaveBeenCalledTimes(1);
    expect(mc.raiseLostResume).toHaveBeenCalledTimes(1);
    expect(mc.raiseLostResume).toHaveBeenCalledWith({
      sessionName: SESSION, target: { platform: 'telegram', topicId: TOPIC }, framework: 'claude-code', why: 'source-file-not-found',
    });
  });

  it('reports unknown (never pending) when the restart launched WITH an id, even if the landed home has it', async () => {
    const { r, sessionManager } = await runWithEvidence(LIVE_ID);
    expect(r).toMatchObject({ ok: true, continuity: 'unknown', accountId: DST });
    expect(sessionManager.killSession).toHaveBeenCalledTimes(1);
  });

  it('reports unknown when the launched id cannot be read', async () => {
    const { r } = await runWithEvidence(null);
    expect(r).toMatchObject({ ok: true, continuity: 'unknown' });
  });

  it('an interactive caller with holding evidence also proceeds (evidence is by condition, not caller)', async () => {
    const { mc } = makeMc({ findSourceFile: async () => null, recheckEvidence: () => true, launchedResumeId: async () => 'none' });
    const { refresh, sessionManager } = makeRefresh({ mc });
    const r = await refresh.refreshSession({ sessionName: SESSION, accountId: DST, sourceCannotServe: EV({ kind: 'login-expired' }) });
    expect(r).toMatchObject({ ok: true, continuity: 'fresh' });
    expect(sessionManager.killSession).toHaveBeenCalledTimes(1);
  });
});

describe('SessionRefresh move continuity — proved move', () => {
  it('places before the kill, kills once, reports pending with the landed account, and records a row', async () => {
    const { mc, order: mcOrder } = makeMc();
    const { refresh, sessionManager, respawner, continuityStore, order } = makeRefresh({ mc });
    // Shared order: placement is recorded in mcOrder; kill/respawn in order.
    const r = await refresh.refreshSession({ sessionName: SESSION, accountId: DST, callerClass: 'proactive-swap' });
    expect(r).toMatchObject({ ok: true, newSessionName: `${SESSION}-2`, topicId: TOPIC, continuity: 'pending', accountId: DST });
    expect(mcOrder).toEqual(['place']);
    expect(mc.placeIntoTarget).toHaveBeenCalledWith('claude-code', LIVE_ID, `/homes/${SRC}`, `/homes/${DST}`);
    expect(order).toEqual(['kill', 'respawn']);
    expect(sessionManager.killSession).toHaveBeenCalledWith('state-1');
    expect(respawner).toHaveBeenCalledWith(SESSION, TOPIC, undefined, { configHome: undefined, accountId: DST });
    expect(mc.raiseLostResume).not.toHaveBeenCalled();
    expect(continuityStore.noteRefusal).not.toHaveBeenCalled();
    expect(continuityStore.record).toHaveBeenCalledTimes(1);
    expect(continuityStore.record.mock.calls[0][0]).toMatchObject({
      key: String(TOPIC),
      sessionName: `${SESSION}-2`,
      framework: 'claude-code',
      resumeId: LIVE_ID,
      sourceAccountId: SRC,
      landedAccountId: DST,
      preStopSize: Buffer.byteLength(SOURCE_BYTES),
      preStopSha256: createHash('sha256').update(SOURCE_BYTES).digest('hex'),
      state: 'pending',
    });
  });

  it('pending needs the launched id to match AND the landed home to hold it', async () => {
    const other = makeMc({ launchedResumeId: async () => 'a-different-id' });
    const a = makeRefresh({ mc: other.mc });
    expect(await a.refresh.refreshSession({ sessionName: SESSION, accountId: DST })).toMatchObject({ ok: true, continuity: 'fresh' });

    const none = makeMc({ launchedResumeId: async () => 'none' });
    const b = makeRefresh({ mc: none.mc });
    expect(await b.refresh.refreshSession({ sessionName: SESSION, accountId: DST })).toMatchObject({ ok: true, continuity: 'fresh' });

    const missing = makeMc({ landedHomeHas: () => false });
    const c = makeRefresh({ mc: missing.mc });
    expect(await c.refresh.refreshSession({ sessionName: SESSION, accountId: DST })).toMatchObject({ ok: true, continuity: 'unknown' });
  });

  it('a successful move resets the stranded counter for the old session', async () => {
    const counter = new StrandedDeferralCounter();
    counter.noteDeferral(SESSION);
    counter.noteDeferral(SESSION);
    expect(counter.count(SESSION)).toBe(2);
    const { mc } = makeMc();
    const { refresh } = makeRefresh({ mc, strandedCounter: counter });
    expect((await refresh.refreshSession({ sessionName: SESSION, accountId: DST })).ok).toBe(true);
    expect(counter.count(SESSION)).toBe(0);
  });

  it('the Slack branch carries continuity and records under the slack key', async () => {
    const { mc } = makeMc();
    const { refresh, slackRespawner, continuityStore } = makeRefresh({ mc, slack: true });
    const r = await refresh.refreshSession({ sessionName: SESSION, accountId: DST });
    expect(r).toMatchObject({ ok: true, platform: 'slack', newSessionName: 'slack-new', continuity: 'pending', accountId: DST });
    expect(slackRespawner).toHaveBeenCalledTimes(1);
    expect(continuityStore.record.mock.calls[0][0]).toMatchObject({ key: 'slack:C123', state: 'pending' });
    expect(mc.carrierSave.mock.calls[0][0]).toEqual({ platform: 'slack', routingKey: 'C123' });
  });
});

describe('SessionRefresh move continuity — checks at the stop', () => {
  it('a carrier that no longer holds the proved id refuses resume-save-refused, no kill', async () => {
    const { mc, carrier } = makeMc({
      // The carrier changes after the proof read it back (during placement).
      placeIntoTarget: async () => { carrier.value = 'someone-else'; return { ok: true, outcome: 'copied' }; },
    });
    const { refresh, sessionManager, respawner, continuityStore } = makeRefresh({ mc });
    const r = await refresh.refreshSession({ sessionName: SESSION, accountId: DST });
    expect(r).toMatchObject({ ok: false, code: 'placement-failed:resume-save-refused' });
    expect(sessionManager.killSession).not.toHaveBeenCalled();
    expect(respawner).not.toHaveBeenCalled();
    expect(continuityStore.noteRefusal).toHaveBeenCalledWith('placement-failed:resume-save-refused');
  });

  it('beforeKill false → refresh_intent_changed and no kill; true → the move runs', async () => {
    const a = makeMc();
    const refused = makeRefresh({ mc: a.mc });
    const r = await refused.refresh.refreshSession({ sessionName: SESSION, accountId: DST, beforeKill: () => false });
    expect(r).toMatchObject({ ok: false, code: 'refresh_intent_changed' });
    expect(refused.sessionManager.killSession).not.toHaveBeenCalled();

    const b = makeMc();
    const ran = makeRefresh({ mc: b.mc });
    const ok = await ran.refresh.refreshSession({ sessionName: SESSION, accountId: DST, beforeKill: () => true });
    expect(ok.ok).toBe(true);
    expect(ran.sessionManager.killSession).toHaveBeenCalledTimes(1);
  });

  it('beforeKill false costs no rate budget', async () => {
    const { mc } = makeMc();
    const { refresh } = makeRefresh({ mc, rateLimit: { maxPerWindow: 1, windowMs: 60_000 } });
    await refresh.refreshSession({ sessionName: SESSION, accountId: DST, beforeKill: () => false });
    expect((await refresh.refreshSession({ sessionName: SESSION })).ok).toBe(true);
  });
});

describe('SessionRefresh move continuity — busy re-probe', () => {
  it('gate live (enabled, not dry-run), interactive: idle at the gate, busy at the re-probe → busy-at-stop, no kill', async () => {
    const { ctx, probe } = gateCtx({ enabled: true, dryRun: false }, [idle, busy]);
    const { mc } = makeMc();
    const { refresh, sessionManager, continuityStore } = makeRefresh({ mc, workGateCtx: ctx });
    const r = await refresh.refreshSession({ sessionName: SESSION, accountId: DST });
    expect(r).toMatchObject({ ok: false, code: 'placement-failed:busy-at-stop' });
    expect(probe).toHaveBeenCalledTimes(2);
    expect(sessionManager.killSession).not.toHaveBeenCalled();
    expect(continuityStore.noteRefusal).toHaveBeenCalledWith('placement-failed:busy-at-stop');
  });

  it('gate live, proactive: busy at the re-probe → busy-at-stop (a refusal, not a deferral)', async () => {
    const { ctx } = gateCtx({ enabled: true, dryRun: false }, [idle, busy]);
    const { mc } = makeMc();
    const { refresh, sessionManager } = makeRefresh({ mc, workGateCtx: ctx });
    const r = await refresh.refreshSession({ sessionName: SESSION, accountId: DST, callerClass: 'proactive-swap' });
    expect(r).toMatchObject({ ok: false, code: 'placement-failed:busy-at-stop' });
    expect(sessionManager.killSession).not.toHaveBeenCalled();
  });

  it('gate live: a re-probe that throws reads busy (I7)', async () => {
    const { ctx } = gateCtx({ enabled: true, dryRun: false }, [idle, 'throw']);
    const { mc } = makeMc();
    const { refresh, sessionManager } = makeRefresh({ mc, workGateCtx: ctx });
    expect(await refresh.refreshSession({ sessionName: SESSION, accountId: DST }))
      .toMatchObject({ ok: false, code: 'placement-failed:busy-at-stop' });
    expect(sessionManager.killSession).not.toHaveBeenCalled();
  });

  it('gate live, idle at both probes → the move runs', async () => {
    const { ctx, probe } = gateCtx({ enabled: true, dryRun: false }, [idle, idle]);
    const { mc } = makeMc();
    const { refresh, sessionManager } = makeRefresh({ mc, workGateCtx: ctx });
    expect((await refresh.refreshSession({ sessionName: SESSION, accountId: DST })).ok).toBe(true);
    expect(probe).toHaveBeenCalledTimes(2);
    expect(sessionManager.killSession).toHaveBeenCalledTimes(1);
  });

  it('dry-run: no re-probe (the gate probes once and changes nothing) → the move runs', async () => {
    const { ctx, probe } = gateCtx({ enabled: true, dryRun: true }, [busy]);
    const { mc } = makeMc();
    const { refresh, sessionManager } = makeRefresh({ mc, workGateCtx: ctx });
    expect((await refresh.refreshSession({ sessionName: SESSION, accountId: DST })).ok).toBe(true);
    expect(probe).toHaveBeenCalledTimes(1);
    expect(sessionManager.killSession).toHaveBeenCalledTimes(1);
  });

  it('gate off: no probe at all → the move runs', async () => {
    const { ctx, probe } = gateCtx({ enabled: false, dryRun: false }, [busy]);
    const { mc } = makeMc();
    const { refresh, sessionManager } = makeRefresh({ mc, workGateCtx: ctx });
    expect((await refresh.refreshSession({ sessionName: SESSION, accountId: DST })).ok).toBe(true);
    expect(probe).not.toHaveBeenCalled();
    expect(sessionManager.killSession).toHaveBeenCalledTimes(1);
  });

  it('reactive callers are not re-probed: busy after the gate still moves', async () => {
    const { ctx, probe } = gateCtx({ enabled: true, dryRun: false }, [idle, busy]);
    const { mc } = makeMc();
    const { refresh, sessionManager } = makeRefresh({ mc, workGateCtx: ctx });
    expect((await refresh.refreshSession({ sessionName: SESSION, accountId: DST, callerClass: 'reactive-swap' })).ok).toBe(true);
    expect(probe).toHaveBeenCalledTimes(1);
    expect(sessionManager.killSession).toHaveBeenCalledTimes(1);
  });

  it('a move proceeding on evidence is not re-probed', async () => {
    const { ctx, probe } = gateCtx({ enabled: true, dryRun: false }, [idle, busy]);
    const { mc } = makeMc({ findSourceFile: async () => null, recheckEvidence: () => true, launchedResumeId: async () => 'none' });
    const { refresh, sessionManager } = makeRefresh({ mc, workGateCtx: ctx });
    const r = await refresh.refreshSession({ sessionName: SESSION, accountId: DST, sourceCannotServe: EV() });
    expect(r).toMatchObject({ ok: true, continuity: 'fresh' });
    expect(probe).toHaveBeenCalledTimes(1);
    expect(sessionManager.killSession).toHaveBeenCalledTimes(1);
  });
});

describe('SessionRefresh move continuity — legacy and non-moves', () => {
  it('without moveContinuity deps an account move reports no continuity field (legacy)', async () => {
    const { refresh, sessionManager, continuityStore } = makeRefresh({ mc: null });
    const r = await refresh.refreshSession({ sessionName: SESSION, accountId: DST });
    expect(r.ok).toBe(true);
    expect(r).not.toHaveProperty('continuity');
    expect(r).not.toHaveProperty('accountId');
    expect(sessionManager.killSession).toHaveBeenCalledTimes(1);
    expect(continuityStore.record).not.toHaveBeenCalled();
  });

  it('a refresh onto the SAME account is not a move: no proof, no continuity', async () => {
    const { mc } = makeMc();
    const { refresh, continuityStore } = makeRefresh({ mc });
    const r = await refresh.refreshSession({ sessionName: SESSION, accountId: SRC });
    expect(r.ok).toBe(true);
    expect(r).not.toHaveProperty('continuity');
    expect(mc.findSourceFile).not.toHaveBeenCalled();
    expect(continuityStore.record).not.toHaveBeenCalled();
  });

  it('a fresh account move is not proved (a new conversation is intended)', async () => {
    const { mc } = makeMc({ findSourceFile: async () => null });
    const { refresh, sessionManager } = makeRefresh({ mc });
    const r = await refresh.refreshSession({ sessionName: SESSION, accountId: DST, fresh: true });
    expect(r.ok).toBe(true);
    expect(r).not.toHaveProperty('continuity');
    expect(mc.findSourceFile).not.toHaveBeenCalled();
    expect(sessionManager.killSession).toHaveBeenCalledTimes(1);
  });
});
