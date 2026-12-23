/**
 * requests-C §4 / requests-B §15-21 wiring (helper A): the spawn-gates config server.ts
 * installs has real, non-null dependencies that delegate to the real gate; the D94 notice
 * outbox keeps a failed send queued; the D92 held-message idempotency check; and the
 * server.ts call sites that make each seam live.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { SubscriptionAccount } from '../../src/core/SubscriptionPool.js';
import { AntigravityQuotaGate } from '../../src/providers/adapters/antigravity-cli/quotaFailover.js';
import {
  AgyNoticeOutbox,
  AgyIdentityRefresher,
  agyBackgroundShedLine,
  agyConversationHeldBySessionManager,
  buildAgySpawnGatesConfig,
  makeAgyCliUsageCheck,
  makeAgyRepairActions,
} from '../../src/providers/adapters/antigravity-cli/agyServerWiring.js';
import { AgyCapacityWaitError } from '../../src/core/agyCapacityWait.js';
import { agyConversationPrincipal } from '../../src/providers/adapters/antigravity-cli/admission.js';
import { agyTopicBoundToOwner } from '../../src/commands/antigravityWiring.js';

// Relative to the real clock: the gate's run history ages entries out by Date.now(), so a fixed date
// started failing once it fell out of that window (main red, 8 Dec). An hour ago keeps every NOW+N MIN in the past.
const NOW = Date.now() - 60 * 60_000;
const MIN = 60_000;

function acct(id: string): SubscriptionAccount {
  return {
    id, nickname: id, email: `${id}@example.com`, provider: 'google', framework: 'antigravity-cli',
    configHome: `/slots/.antigravity-cli-${id}/toolless`, status: 'active', lastQuota: null, enrolledAt: new Date(NOW).toISOString(), version: 1,
  } as SubscriptionAccount;
}

const noop = async () => undefined;

describe('buildAgySpawnGatesConfig: every dependency is real and non-null', () => {
  it('the built config carries the probe, revalidate, credit attribution and repairs', async () => {
    const gate = new AntigravityQuotaGate({ selfMachineId: () => 'm-self', peerStates: () => [] });
    const repairActions = makeAgyRepairActions({ signIn: noop, upgradeThenCanary: noop, rewriteConfig: noop, verifyCreditClosure: noop });
    const cfg = await buildAgySpawnGatesConfig({
      agentId: 'echo', machineDir: '/tmp/x', launchPath: () => '/opt/homebrew/bin/agy',
      gate: () => gate, listAccounts: () => [acct('agy-1')], repairActions,
      verifyIdentity: async () => 'match',
    });
    for (const k of ['probeIdentity', 'revalidate', 'creditDropOverlap', 'bookOwnerCreditUse', 'repairActions', 'launchPath'] as const) {
      expect(cfg[k], k).toBeTruthy();
    }
    expect(cfg.instarMcpServers.length).toBeGreaterThan(0);
    expect(await cfg.probeIdentity!('/bin/agy', '/h', 'a@example.com')).toBe('match');
    // Every repair reason the gates emit has an action.
    for (const r of ['antigravity-identity-mismatch', 'antigravity-not-signed-in', 'antigravity-work-home-not-signed-in',
      'antigravity-version-drift', 'antigravity-config-drift', 'antigravity-home-integrity', 'antigravity-credit-overflow'] as const) {
      expect(typeof repairActions[r], r).toBe('function');
    }
  });

  it('creditDropOverlap delegates to the gate\'s run history; bookOwnerCreditUse books an event', async () => {
    const gate = new AntigravityQuotaGate({ selfMachineId: () => 'm-self', peerStates: () => [] });
    const a = acct('agy-1');
    const cfg = await buildAgySpawnGatesConfig({
      agentId: 'echo', machineDir: '/tmp/x', launchPath: () => null, gate: () => gate,
      listAccounts: () => [a], repairActions: {}, verifyIdentity: async () => 'unverified',
    });
    const id = gate.reserve('agy-1', { lane: 'job' }, NOW);
    gate.finish('agy-1', id, NOW + 10 * MIN);
    const home = '/slots/.antigravity-cli-agy-1/tools';
    expect(cfg.creditDropOverlap!({ accountId: null, home, fromMs: NOW + 5 * MIN, toMs: NOW + 20 * MIN })).toBe(true);
    expect(cfg.creditDropOverlap!({ accountId: 'agy-1', home, fromMs: NOW + 11 * MIN, toMs: NOW + 20 * MIN })).toBe(false);
    cfg.bookOwnerCreditUse!({ accountId: 'agy-1', home, detail: 'drop 10', fromMs: NOW + 11 * MIN, toMs: NOW + 20 * MIN });
    expect(gate.load('agy-1').creditEvents?.at(-1)?.verdict).toBe('unattributed-account-activity');
  });

  it('a repair runs at most once at a time per home', async () => {
    let calls = 0;
    let release!: () => void;
    const actions = makeAgyRepairActions({
      signIn: () => { calls++; return new Promise<void>((r) => { release = r; }); },
      upgradeThenCanary: noop, rewriteConfig: noop, verifyCreditClosure: noop,
    });
    const e = { reason: 'antigravity-not-signed-in' as const, accountId: 'agy-1', home: '/h', detail: 'x', expectedEmail: 'a@example.com' };
    const p1 = actions['antigravity-not-signed-in']!(e);
    const p2 = actions['antigravity-identity-mismatch']!(e);
    release();
    await Promise.all([p1, p2]);
    expect(calls).toBe(1);
  });
});

describe('D45/P10: the CLI /usage check stamps the confirmed identity', () => {
  it('a good reading is kept with identity = the recorded email; a failed one is not', async () => {
    const snapshots = new Map();
    const check = makeAgyCliUsageCheck({
      listAccounts: () => [acct('agy-1')], launchPath: () => '/bin/agy', snapshots,
      binaryVerified: () => true,
      ports: async () => ({ start: noop, sendKeys: noop, capture: async () => '', kill: noop }),
      read: async () => ({ ok: true, reading: {} as never, snapshot: { source: 'antigravity-cli-usage', measuredAt: new Date(NOW).toISOString() } as never, measuredAt: new Date(NOW).toISOString() }) as never,
    });
    await check('agy-1');
    expect(snapshots.get('agy-1')).toEqual(expect.objectContaining({ source: 'antigravity-cli-usage', identity: 'agy-1@example.com' }));
    const none = new Map();
    await makeAgyCliUsageCheck({
      listAccounts: () => [acct('agy-1')], launchPath: () => '/bin/agy', snapshots: none, binaryVerified: () => true,
      ports: async () => ({ start: noop, sendKeys: noop, capture: async () => '', kill: noop }),
      read: async () => ({ ok: false, reason: 'identity-mismatch' }) as never,
    })('agy-1');
    expect(none.size).toBe(0);
  });
});

describe('D94: the notice outbox', () => {
  it('a failed send stays queued and is retried; a delivered key is not sent twice', async () => {
    let now = NOW;
    let fail = true;
    const sent: string[] = [];
    const covered: string[] = [];
    const box = new AgyNoticeOutbox({
      file: null, now: () => now,
      send: async (_t, text) => { if (fail) throw new Error('Telegram down'); sent.push(text); },
      onSent: (_t, key) => covered.push(key),
    });
    await box.enqueue({ telegramTopicId: 7 }, 'All Antigravity accounts are at their limit until 3:40 PM.', 'k1');
    expect(sent).toEqual([]);
    expect(box.list()).toHaveLength(1);
    fail = false;
    await box.drain(); // not due yet
    expect(sent).toEqual([]);
    now += 31_000;
    await box.drain();
    expect(sent).toHaveLength(1);
    expect(box.list()).toHaveLength(0);
    expect(covered).toEqual(['k1']);
    await box.enqueue({ telegramTopicId: 7 }, 'same', 'k1');
    expect(sent).toHaveLength(1);
  });
});

describe('D92: inbound callers do not hold a message SessionManager already holds', () => {
  it('recognises the capacity-wait error, nothing else', () => {
    expect(agyConversationHeldBySessionManager(new AgyCapacityWaitError('agy-1=wall', null, 'notice'))).toBe(true);
    expect(agyConversationHeldBySessionManager(new Error('boom'))).toBe(false);
    expect(agyConversationHeldBySessionManager(null)).toBe(false);
  });
});

describe('P14: background identity refresh, paced, sheds counted', () => {
  it('only accounts used in the last 24 h; over the per-tick cap is shed and counted for the weekly line', () => {
    const gate = new AntigravityQuotaGate({ peerStates: () => [] });
    for (const id of ['a', 'b', 'c']) gate.reserve(id, { lane: 'job' }, NOW - 60 * MIN);
    const started: string[] = [];
    const r = new AgyIdentityRefresher({
      listAccounts: () => ['a', 'b', 'c', 'idle'].map(acct), gate: () => gate,
      refreshDue: () => true, revalidate: async (h) => { started.push(h); }, now: () => NOW, perTick: 2,
    });
    const out = r.tick();
    expect(out.started).toHaveLength(2);
    expect(out.shed).toHaveLength(4); // 3 used accounts × 2 homes − 2 started
    expect(agyBackgroundShedLine(r.shedCounts(), NOW)).toMatch(/4 this week/);
    expect(agyBackgroundShedLine({}, NOW)).toBeNull();
  });
});

describe('server.ts wiring (static)', () => {
  // The Antigravity boot phases live in antigravityWiring.ts (server.ts is at the TS2563 limit).
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'commands', 'server.ts'), 'utf8')
    + fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'commands', 'antigravityWiring.ts'), 'utf8');
  it('installs the spawn gates and their repairs, unconditionally', () => {
    expect(src).toContain('agyAdmissionForGate.configureAgySpawnGates(await agyWiringForGate.buildAgySpawnGatesConfig({');
    expect(src).toContain('repairActions: agyRepairActions');
    expect(src).toContain('configureAgyModelSnapshot({');
    expect(src).toContain('cliUsageCheck: agyWiringForGate.makeAgyCliUsageCheck({');
  });
  it('confirms the chosen candidate on both the job and session paths, forwarding the work origin', () => {
    expect(src.match(/confirmAgyChosenPlacement\(\{/g)?.length).toBeGreaterThanOrEqual(2);
    expect(src).toContain('...(run?.work ? { work: run.work } : {})');
    expect(src).toContain('...(work ? { work } : {})');
  });
  it('wires the SessionManager seams: notifier outbox, principal, lifeline, lease, wall-lift, answered', () => {
    for (const s of ['new agyWiring.AgyNoticeOutbox(', 'setAgyConversationPrincipalResolver(', 'setAgyLifelineTopicResolver(',
      'setAgyConversationLeaseCheck(', 'sessionManager.onAgyWallLifted()', 'sessionManager.noteAgyConversationAnswered(target)',
      'onPeerWallLifted:', 'onWallLifted:', 'agyConversationHeldBySessionManager(err)']) {
      expect(src, s).toContain(s);
    }
    // The old fire-and-forget notifier is gone.
    expect(src).not.toContain('the notice is a courtesy; the capacity wait itself is logged');
  });
  it('SessionManager awaits the async resolver and planner (§2)', () => {
    const sm = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'core', 'SessionManager.ts'), 'utf8');
    expect(sm).toContain("agyPlacement = await this.antigravityPlacementResolver('job', {");
    // B3: the planner (or, unwired, the not-ready stand-in) is awaited through agyPlannerFor,
    // which resolves to this.antigravitySessionPlanner whenever one is set.
    expect(sm).toContain('agySessionPlan = await agyPlannerFor({');
    expect(sm).toMatch(/const agyPlannerFor = this\.antigravitySessionPlanner\s*\?\?/);
    // Round 2: the explicit swap home is planned through the same planner (awaited), never launched bare.
    expect(sm).toContain('const swapPlan = await agyPlannerFor({');
  });
});

describe('T3: a Telegram topic whose verified operator is the owner is owner work', () => {
  const OWNER = 4201;
  const operators = (rows: Record<number, { platform: string; uid: string }>) => ({ getOperator: (id: number) => rows[id] ?? null });
  const principal = (topicId: number | undefined, store: ReturnType<typeof operators> | null, ownerUid: number | null = OWNER) =>
    agyConversationPrincipal({ teamHasOtherMembers: true, boundPrincipalIsOwner: agyTopicBoundToOwner(topicId, 1, ownerUid, store) });

  it('admits the owner in an ordinary topic and in the lifeline topic', () => {
    expect(principal(77, operators({ 77: { platform: 'telegram', uid: '4201' } }))).toBe('owner');
    expect(principal(1, null, null)).toBe('owner');
  });
  it('refuses another person, another platform, an unbound topic, and an unknown owner or store', () => {
    const owned = operators({ 77: { platform: 'telegram', uid: '4201' } });
    expect(principal(77, operators({ 77: { platform: 'telegram', uid: '9' } }))).toBe('unknown');
    expect(principal(77, operators({ 77: { platform: 'slack', uid: '4201' } }))).toBe('unknown');
    expect(principal(78, owned)).toBe('unknown');
    expect(principal(undefined, owned)).toBe('unknown');
    expect(principal(77, owned, null)).toBe('unknown');
    expect(principal(77, null)).toBe('unknown');
  });
  it('the server passes the live operator record and the configured owner', () => {
    const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'commands', f), 'utf8');
    expect(read('antigravityWiring.ts')).toContain('agyTopicBoundToOwner(target.telegramTopicId, lifeline, telegram?.getOwnerUserId(), L.topicOperatorStore())');
    expect(read('server.ts')).toContain('topicOperatorStore: () => _agentServerRef?.getTopicOperatorStore() ?? null,');
  });
});
