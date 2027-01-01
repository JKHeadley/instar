// safe-git-allow: test file — SafeFsExecutor.safeRmSync is per-test tmpdir cleanup only.
/**
 * Tier-2 integration (docs/specs/pr-description-route.md sections 3 and 4) over HTTP, with a stub
 * GitHub: a body-only description replacement too large for a one-action card gets a description diff card;
 * the owner's approval admits that exact call once, only while the description still reads as it did; a
 * drift voids the approval and proposes a fresh card; one dispatch per baseline; a failed read uses
 * nothing; a small edit gets a readback target; a readback result can be closed through the resolve route,
 * only with one of its two closure capabilities (F2), and as made-again only when verified (F3); the
 * guard-readiness route answers from the readiness record and the raw-edit route records what the guard
 * allowed (F6).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ensureLifelineIngressSecret, LIFELINE_SECRET_HEADER } from '../../src/core/LifelineIngressSecret.js';
import { AdaptiveTrust } from '../../src/core/AdaptiveTrust.js';
import { ExternalOperationGate, AUTONOMY_PROFILES } from '../../src/core/ExternalOperationGate.js';
import { createTrustJourneyRuntime, type TrustAccountPathRuntime } from '../../src/core/trustJourney/TrustJourneyRuntime.js';
import { closureCapabilitySha, mintClosureCapabilities, PrDescriptionReadback } from '../../src/core/trustJourney/prDescriptionReadback.js';
import { PrDescriptionReadiness, READINESS_FRESH_MS } from '../../src/core/trustJourney/prDescriptionReadiness.js';
import { PrDescriptionCanary, canaryBreaker } from '../../src/core/trustJourney/prDescriptionCanary.js';
import { bindPrDescriptionTuning } from '../../src/core/trustJourney/prDescriptionTuning.js';
import { REPLICATED_RECORD_MAX_ENTRY_BYTES } from '../../src/core/CoherenceJournal.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { acceptanceStatement } from '../../src/core/trustJourney/accountPath.js';
import { bodySha, BASELINE_TAKEN, BASELINE_TAKEN_WAITING, NO_CHANGE, BASELINE_UNREADABLE_NO_ACCESS, BASELINE_UNREADABLE_KEPT, NOT_KEPT_MESSAGES, OWNER_QUEUE_WAITING, BASELINE_REPLACES_NOTICE, DELIVERY_RESERVE_START_MS, PR_ADMISSION_DEADLINE_FORWARDED_MS, PR_ADMISSION_DEADLINE_LOCAL_MS, type LiveRead } from '../../src/core/trustJourney/prDescriptionDiff.js';
import { TRUST_ADMISSION_FORWARDED_HEADER, TRUST_ADMISSION_FORWARD_TIMEOUT_MS } from '../../src/server/routes.js';

const AUTH = 'pr-diff-token';
const VERSION = '1.3.500';
const OWNER = 555002;
const TOOL = 'mcp__codex_apps__github_update_pull_request';

let tmp: string; let stateDir: string; let app: express.Express; let runtime: TrustAccountPathRuntime;
let sent: Array<{ text: string; replyTo?: number; messageId: number }>; let nextId = 900; let updateId = 1;
let routerUrl: string | null; let trustRef: AdaptiveTrust; let readHook: (() => void) | null; let readDelayMs: number;
let live: LiveRead; let budgets: number[]; let dispatched: number; let cardOn: boolean; let holds: boolean;
let running: Array<{ id?: string; tmuxSession: string; name: string; telegramTopicId?: number }>; let cosTopic: number | undefined;
let guardOn: boolean; let holderSeen: string | null; let fullDiffOn: boolean | 'document'; let fullDiffViews: Array<{ title: string; markdown: string }>;

// A 5,000-character description of 60 lines; the edit rewrites 10 of them.
const lines = Array.from({ length: 60 }, (_, i) => `Line ${String(i + 1).padStart(2, '0')} of the description, written out at some length to reach a realistic size here.`);
const OLD = lines.join('\n');
const tenChanged = (base: string[]) => base.map((l, i) => (i >= 25 && i < 35 ? `${l} Revised.` : l));
const NEW = tenChanged(lines).join('\n');
const call = (body = NEW, extra: Record<string, unknown> = {}) => ({ repository_full_name: 'JKHeadley/instar', pr_number: 12, body, ...extra });
const at = (body: string): LiveRead => ({ ok: true, pr: { title: 'Fix the thing', body, state: 'open' } });

let reinvokes: Array<{ session: string; text: string }> = []; let reinvokeDelivers = true;
beforeEach(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-diff-'));
  stateDir = path.join(tmp, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  sent = []; budgets = []; dispatched = 0; reinvokes = []; reinvokeDelivers = true; cardOn = true; holds = true;
  // Round 11: the calling session runs here under its server-issued id; the route binds delivery to that id.
  running = [{ id: 'sess-test-caller', tmuxSession: 'test-caller', name: 'test-caller' }]; cosTopic = undefined; guardOn = true; holderSeen = 'm1'; fullDiffOn = false; fullDiffViews = [];
  DegradationReporter.resetForTesting();
  live = at(OLD); readHook = null; readDelayMs = 0; routerUrl = null;
  ProcessIntegrity.reset(); ProcessIntegrity.initialize(VERSION, null);
  const trust = new AdaptiveTrust({ stateDir });
  trustRef = trust;
  const gate = new ExternalOperationGate({ stateDir, autonomyDefaults: AUTONOMY_PROFILES.collaborative, services: {}, readOnlyServices: [] });
  runtime = createTrustJourneyRuntime({
    stateDir, configPath: path.join(stateDir, 'config.json'), runtimeConfig: { get trustJourney() { return { prDescriptionCard: cardOn }; } }, installationId: 'tj', machineId: 'm1',
    adaptiveTrust: trust, autonomyManager: null, trustRecovery: null,
    telegram: { getOwnerUserId: () => OWNER, sendOwnerDirect: async (text, replyTo) => { const messageId = nextId++; sent.push({ text, replyTo, messageId }); return { messageId }; } },
    slack: null, slackOwnerUserId: () => null, holdsLease: () => holds,
    githubReader: async (_repo, _n, deadlineMs) => { budgets.push(deadlineMs); const seen = live; if (readDelayMs) await new Promise((res) => setTimeout(res, readDelayMs)); readHook?.(); return seen; },
    onDescriptionDispatch: () => { dispatched++; },
    reinvoke: async (session, text) => { reinvokes.push({ session, text }); return reinvokeDelivers; },
    publishFullDiff: (title, markdown) => {
      if (!fullDiffOn) return null;
      fullDiffViews.push({ title, markdown });
      // Round 6: a documents-only installation answers asynchronously with an attached document.
      if (fullDiffOn === 'document') return Promise.resolve({ viewId: 'doc:d-1', url: 'https://agent.example/docs/d-1' });
      return { viewId: 'view-1', url: 'https://agent.example/view/view-1?sig=x' };
    },
  });
  runtime.prDescription.readback = new PrDescriptionReadback({
    store: runtime.store, holdsLease: () => holds, read: async () => live, raiseAttention: async () => {},
  });
  runtime.prDescription.readiness = new PrDescriptionReadiness({
    store: runtime.store, holdsLease: () => holds, machineId: 'm1', currentHolder: () => holderSeen, cardOn: () => cardOn, guardOn: () => guardOn,
    approvalPathAvailable: async () => true, protectedRepositories: () => ['jkheadley/instar'], readRepository: async () => ({ ok: true }),
    stateDir, degrade: () => {},
  });
  const ctx = {
    config: { projectName: 'tj', projectDir: tmp, stateDir, port: 0, authToken: AUTH, sessions: {} as never, scheduler: {} as never },
    sessionManager: { listRunningSessions: () => running, liveSessionHasId: async (tmux: string, id: string) => running.some((s) => s.tmuxSession === tmux && s.id === id) },
    state: { getJobState: () => null, getSession: () => null, queryEvents: () => [], get: (k: string) => (k === 'chief-of-staff-topic' ? cosTopic : undefined) },
    telegram: { isPolling: false, onTopicMessage: () => {}, logInboundMessage: () => {}, dispatchAgentMessageHook: async () => false, isAuthorizedSender: () => true, sendToTopic: async () => ({}), getOwnerUserId: () => OWNER, getChatId: () => '-100', getLifelineTopicId: () => 3, getTopicForSession: (name: string) => name === 'test-caller' ? 1 : null, getSessionForTopic: (topic: number) => topic === 1 ? 'test-caller' : null },
    adaptiveTrust: trust, operationGate: gate, trustAccountPath: runtime, startTime: new Date(), resolveRouterUrl: () => routerUrl,
  } as unknown as RouteContext;
  app = express(); app.use(express.json({ limit: '1mb' })); app.use(authMiddleware(AUTH)); app.use('/', createRoutes(ctx));
  // SEC-229: a tool call opens a request only once the owner has accepted this chat, so every test starts from there.
  expect((await accept()).body.trustAccountPath).toBe('acceptance-recorded');
  sent = [];
});
afterEach(() => { vi.useRealTimers(); DegradationReporter.resetForTesting(); ProcessIntegrity.reset(); SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/integration/pr-description-diff-card-routes.test.ts' }); });

const evaluate = (tool_input: Record<string, unknown>, opts: { forwarded?: boolean } = {}) => {
  const r = request(app).post('/operations/evaluate').set('Authorization', `Bearer ${AUTH}`);
  if (opts.forwarded) r.set(TRUST_ADMISSION_FORWARDED_HEADER, '1');
  return r.send({ service: 'codex_apps', mutability: 'modify', reversibility: 'reversible', description: 'x', itemCount: 1, tool_name: TOOL, tool_input, sessionName: 'test-caller', sessionId: 'sess-test-caller' });
};
const forward = (text: string, replyTo?: number) => request(app).post('/internal/telegram-forward').set('Authorization', `Bearer ${AUTH}`).set(LIFELINE_SECRET_HEADER, ensureLifelineIngressSecret(stateDir))
  .send({ topicId: 1, text, fromUserId: OWNER, fromFirstName: 'O', messageId: 9500 + updateId, updateId: updateId++, sourceChatType: 'private', sourceChatId: OWNER, senderIsBot: false, ...(replyTo !== undefined ? { replyToMessageId: replyTo } : {}), lifelineVersion: VERSION });
const records = () => {
  const file = path.join(stateDir, 'state', 'trust-journey.jsonl');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
};

/** The owner's one-time chat acceptance. Without it a tool call is refused to its session and opens no request. */
const accept = () => forward(acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'tj' }));

const ASKED = 'Tj would like to change the text of a proposed change to Instar: "Fix the thing".';
async function approveLatest(marker = ASKED): Promise<string> {
  await forward(acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'tj' }));
  const card = [...sent].reverse().find((m) => m.text.includes(marker))!;
  expect(card).toBeDefined();
  const code = /approve ([0-9A-Z]{6})/.exec(card.text)![1];
  expect((await forward(`approve ${code}`, card.messageId)).body.trustAccountPath).toBe('approved');
  return card.text;
}

describe('the description diff card over HTTP', () => {
  it('SEC-229: with the acceptance withdrawn, a long edit is refused to its session: no request, no card, no message', async () => {
    expect(await runtime.service.withdrawAcceptance('owner', 'telegram')).toBeTruthy();
    const before = sent.length;
    const refused = await evaluate(call());
    expect(refused.body).toMatchObject({ action: 'block', trust: { verdict: 'ask' } });
    expect(refused.body.reason).toContain('No request was saved and the owner was not contacted');
    expect(runtime.store.openRequests()).toHaveLength(0);
    expect(sent.length).toBe(before);
    expect(dispatched).toBe(0);
  });

  it('a long edit gets a complete card; the approved call runs once; the dispatch carries the readback hashes', async () => {
    expect(OLD.length).toBeGreaterThan(5000);
    expect((await evaluate(call())).body.action).toBe('ask');
    expect(runtime.store.requestConversation(runtime.store.openRequests()[0]!.requestId)?.originConversation).toBe('telegram:topic:1');
    const requestRecord = records().find((r) => r.recordType === 'request');
    expect(requestRecord).not.toHaveProperty('originConversation');
    expect(records().find((r) => r.recordType === 'request-conversation')).toMatchObject({ requestId: requestRecord.requestId, originConversation: 'telegram:topic:1' });
    const text = await approveLatest();
    expect(text).toContain('https://github.com/JKHeadley/instar/pull/12');
    for (let i = 26; i <= 35; i++) expect(text).toContain(`+ Line ${i} of the description, written out at some length to reach a realistic size here. Revised.`);
    const card = runtime.store.allRequests().find((r) => r.change.kind === 'pr-description-diff')!;
    expect((card as unknown as { minReader?: number }).minReader).toBe(3);

    const retry = await evaluate(call());
    expect(retry.body).toMatchObject({ action: 'proceed', trust: { verdict: 'proceed-once' } });
    expect(dispatched).toBe(1);
    const resolution = records().find((r) => r.recordType === 'pr-description-resolution');
    expect(resolution).toMatchObject({ outcome: 'dispatch', repository: 'JKHeadley/instar', prNumber: 12, oldBodySha: bodySha(OLD), newBodySha: bodySha(NEW), caller: 'sid:sess-test-caller' });
    expect(runtime.store.pendingDescriptionReadbacks().map((x) => x.approvalId)).toEqual([resolution.approvalId]);
    // One use: the same call again proposes nothing and dispatches nothing. The earlier dispatch holds this baseline until
    // it reads back, so the request is kept (round 6), never a second card or a second dispatch.
    expect((await evaluate(call())).body).toMatchObject({ action: 'block', result: 'baseline-taken' });
    expect(dispatched).toBe(1);
  });

  it('a body changed after approval voids it (baseline-changed) and proposes a fresh card; the voided one never returns', async () => {
    await evaluate(call());
    await approveLatest();
    live = at(`${OLD}\nA line someone added.`);
    const before = sent.length;
    const retry = await evaluate(call());
    expect(retry.body.action).toBe('ask');
    expect(retry.body.reason).toContain('changed after the owner approved');
    expect(records().filter((r) => r.recordType === 'pr-description-resolution')).toEqual([expect.objectContaining({ outcome: 'void', reason: 'baseline-changed' })]);
    expect(sent.length).toBe(before + 1);
    expect(sent[sent.length - 1].text).toContain('- A line someone added.');
    live = at(OLD);
    expect((await evaluate(call())).body.trust.verdict).toBe('ask');
  });

  it('one dispatch per baseline: a second approval against the same baseline is voided as baseline-taken, with no card', async () => {
    const OTHER = lines.map((l, i) => (i === 50 ? `${l} Different.` : l)).join('\n');
    await evaluate(call()); await approveLatest();
    await evaluate(call(OTHER)); await approveLatest();
    expect((await evaluate(call())).body.trust.verdict).toBe('proceed-once');
    // The first edit has not landed yet: the live body is still OLD, the second approval's baseline.
    const cards = sent.length;
    const second = await evaluate(call(OTHER));
    expect(second.body).toMatchObject({ action: 'block', result: 'baseline-taken' });
    // Round 6: the server keeps the request and will propose it itself; the caller is not told to call again.
    expect(second.body.reason).toContain(BASELINE_TAKEN_WAITING);
    expect(second.body.reason).not.toContain(BASELINE_TAKEN);
    expect(records().filter((r) => r.recordType === 'pr-description-waiting')).toEqual([expect.objectContaining({ state: 'waiting', oldBodySha: bodySha(OLD), body: OTHER })]);
    expect(records().filter((r) => r.recordType === 'pr-description-resolution').map((r) => r.reason ?? r.outcome)).toEqual(['dispatch', 'baseline-taken']);
    // No fresh card: it would be the same card against the same description. Asking again gives the same answer.
    expect((await evaluate(call(OTHER))).body).toMatchObject({ action: 'block', result: 'baseline-taken' });
    expect(sent.length).toBe(cards);
  });

  it('round 6, No Manual Work: a waiting request is proposed by the server on settlement, never while still held', async () => {
    const OTHER = lines.map((l, i) => (i === 50 ? `${l} Different.` : l)).join('\n');
    await evaluate(call()); await approveLatest();
    expect((await evaluate(call())).body.trust.verdict).toBe('proceed-once');
    const [first] = records().filter((r) => r.recordType === 'pr-description-resolution');
    expect((await evaluate(call(OTHER))).body).toMatchObject({ result: 'baseline-taken' });
    const cards = sent.length;
    // Still unsettled (no readback yet): nothing is proposed.
    expect(await runtime.onDescriptionSettled(first.approvalId)).toEqual([]);
    expect(sent.length).toBe(cards);
    // The earlier edit landed (match) and the live text is now its new body: the server proposes the waiting card itself.
    await runtime.store.write('pr-description-readback', { approvalId: first.approvalId, prNumber: 12, repository: 'JKHeadley/instar', result: 'match', observedSha: bodySha(NEW) }, `tj:pr-description-readback:${first.approvalId}`);
    live = at(NEW);
    const asks = await runtime.onDescriptionSettled(first.approvalId);
    expect(asks.map((a) => a.status)).toEqual(['sent']);
    expect(sent.length).toBe(cards + 1);
    expect(records().filter((r) => r.recordType === 'pr-description-waiting').map((r) => r.state)).toEqual(['waiting', 'proposed']);
    // Proposed once: a second settlement call proposes nothing more.
    expect(await runtime.onDescriptionSettled(first.approvalId)).toEqual([]);
    expect(sent.length).toBe(cards + 1);
  });

  it('a restored baseline stays held while the earlier readback is pending, and is free again once it reads back match', async () => {
    const OTHER = lines.map((l, i) => (i === 50 ? `${l} Different.` : l)).join('\n');
    await evaluate(call()); await approveLatest();
    expect((await evaluate(call())).body.trust.verdict).toBe('proceed-once');
    const [first] = records().filter((r) => r.recordType === 'pr-description-resolution');
    // No clock releases it: still held with no readback, however long it waits.
    expect((await evaluate(call(OTHER))).body).toMatchObject({ action: 'block', result: 'baseline-taken' });
    // The edit landed and was then reverted by someone: the readback recorded match, so the baseline is free.
    await runtime.store.write('pr-description-readback', { approvalId: first.approvalId, prNumber: 12, repository: 'JKHeadley/instar', result: 'match', observedSha: bodySha(NEW) }, `tj:pr-description-readback:${first.approvalId}`);
    const cards = sent.length;
    // The hook answer never carries the request id (approval waits reflect owner delivery); the card was sent.
    expect((await evaluate(call(OTHER))).body).toMatchObject({ action: 'ask', approval: { status: 'sent' } });
    expect(sent.length).toBe(cards + 1);
    expect(sent[sent.length - 1].text).not.toContain(BASELINE_REPLACES_NOTICE);
    await approveLatest();
    expect((await evaluate(call(OTHER))).body.trust.verdict).toBe('proceed-once');
    // The second claim on the same baseline took the next key.
    expect(records().filter((r) => r.recordType === 'pr-description-baseline').map((r) => r.recordKey)).toEqual([
      `tj:pr-description-baseline:jkheadley~instar#12:${bodySha(OLD)}:0`, `tj:pr-description-baseline:jkheadley~instar#12:${bodySha(OLD)}:1`]);
  });

  it('an earlier edit not seen to land (previous-text) is released only by an owner-approved replacement card', async () => {
    const OTHER = lines.map((l, i) => (i === 50 ? `${l} Different.` : l)).join('\n');
    await evaluate(call()); await approveLatest();
    expect((await evaluate(call())).body.trust.verdict).toBe('proceed-once');
    const [first] = records().filter((r) => r.recordType === 'pr-description-resolution');
    await runtime.store.write('pr-description-readback', { approvalId: first.approvalId, prNumber: 12, repository: 'JKHeadley/instar', result: 'previous-text', observedSha: bodySha(OLD) }, `tj:pr-description-readback:${first.approvalId}`);
    // previous-text alone releases nothing: the call gets a replacement card that says so, not a plain card.
    const cards = sent.length;
    const r = await evaluate(call(OTHER));
    expect(r.body).toMatchObject({ action: 'ask', approval: { status: 'sent' } });
    expect(sent.length).toBe(cards + 1);
    expect(sent[sent.length - 1].text).toContain(BASELINE_REPLACES_NOTICE);
    expect(runtime.store.baselineHold('JKHeadley/instar', 12, bodySha(OLD), null).held).toBe(true);
    await approveLatest();
    expect(records().filter((x) => x.recordType === 'pr-description-baseline-release')).toEqual([expect.objectContaining({ approvalId: first.approvalId, reason: 'owner-replacement' })]);
    expect(runtime.store.baselineHold('JKHeadley/instar', 12, bodySha(OLD), null).held).toBe(false);
    expect((await evaluate(call(OTHER))).body.trust.verdict).toBe('proceed-once');
  });

  it('a dispatch carries the lease epoch, and a stale epoch writes no dispatch', async () => {
    await evaluate(call()); await approveLatest();
    expect((await evaluate(call())).body.trust.verdict).toBe('proceed-once');
    const [res] = records().filter((x) => x.recordType === 'pr-description-resolution');
    expect(res.leaseEpoch).toBe(0);
    expect(records().find((x) => x.recordType === 'pr-description-baseline')).toMatchObject({ approvalId: res.approvalId, leaseEpoch: 0 });
    expect(await runtime.store.write('pr-description-resolution', { approvalId: 'stale', outcome: 'dispatch', actionIdentity: 'x', repository: 'JKHeadley/instar', prNumber: 12,
      oldBodySha: bodySha(NEW), newBodySha: bodySha(OLD), leaseEpoch: 7 }, 'tj:pr-description-resolution:stale')).toMatchObject({ ok: false });
  });

  it('a body that already reads as asked is no-change, with no card', async () => {
    live = at(NEW);
    const r = await evaluate(call());
    expect(r.body).toMatchObject({ action: 'block', result: 'no-change' });
    expect(r.body.reason).toContain(NO_CHANGE);
    expect(runtime.store.openRequests()).toEqual([]);
  });

  it('a blocked kind never reads, voids or proposes', async () => {
    await evaluate(call()); await approveLatest();
    budgets = [];
    const cards = sent.length; const before = records().length;
    for (const op of ['write', 'modify'] as const) trustRef.grantTrust('codex_apps', op, 'blocked', 'Do not edit pull requests');
    live = at(`${OLD}\nChanged meanwhile.`);
    const r = await evaluate(call());
    expect(r.body.action).toBe('block');
    expect(budgets).toEqual([]);
    expect(sent.length).toBe(cards);
    expect(records().slice(before).filter((x) => String(x.recordType).startsWith('pr-description'))).toEqual([]);
  });

  it('a lease lost during the read writes nothing', async () => {
    await evaluate(call()); await approveLatest();
    const before = records().length;
    readHook = () => { holds = false; };
    const r = await evaluate(call());
    expect(r.body.trust).toEqual({ verdict: 'ask', why: 'holder-unreachable' });
    expect(records().slice(before).filter((x) => String(x.recordType).startsWith('pr-description') || x.recordType === 'dispatch')).toEqual([]);
    expect(dispatched).toBe(0);
  });

  it('a dispatch racing a void: the two calls serialize and only one resolution is written', async () => {
    await evaluate(call()); await approveLatest();
    readDelayMs = 50;
    let n = 0;
    readHook = () => { n++; if (n === 1) live = at(`${OLD}\nSomeone edited it.`); };
    const [a, b] = await Promise.all([evaluate(call()), evaluate(call())]);
    const resolutions = records().filter((x) => x.recordType === 'pr-description-resolution');
    expect(resolutions).toHaveLength(1);
    expect(resolutions[0].outcome).toBe('dispatch');
    expect([a.body.trust.verdict, b.body.trust.verdict].sort()).toEqual(['ask', 'proceed-once']);
  });

  it('time spent waiting for the pull request lock counts against the read budget; a spent budget reads and voids nothing', async () => {
    await evaluate(call()); await approveLatest();
    // Decision 2: once a delivery has been measured the reserve has no floor (it is tiny here), so the first read must
    // outlast the whole forwarded deadline for the second call's budget to be spent by its lock wait.
    readDelayMs = PR_ADMISSION_DEADLINE_FORWARDED_MS + 200;
    budgets = [];
    const before = records().length;
    const [first, second] = await Promise.all([evaluate(call(), { forwarded: true }), evaluate(call(), { forwarded: true })]);
    expect(budgets).toHaveLength(1);
    const answers = [first.body, second.body];
    expect(answers.some((x) => x.result === 'baseline-unreadable')).toBe(true);
    expect(records().slice(before).filter((x) => x.recordType === 'pr-description-resolution' && x.outcome === 'void')).toEqual([]);
  }, 20_000);

  it('a crashed admission (a target with no dispatch) is never polled and never matches', async () => {
    await runtime.store.write('pr-description-target', { approvalId: 'crashed', actionIdentity: 'x', repository: 'JKHeadley/instar', prNumber: 12, newBodySha: bodySha(OLD) }, 'tj:pr-description-target:crashed');
    expect(runtime.store.pendingDescriptionReadbacks()).toEqual([]);
    let reads = 0;
    const later = new PrDescriptionReadback({ store: runtime.store, holdsLease: () => true, read: async () => { reads++; return live; }, raiseAttention: async () => {}, now: () => Date.now() + 20 * 60_000 });
    await later.tick();
    expect(reads).toBe(0);
    expect(runtime.store.readback('crashed')).toBeNull();
  });

  it('two racing identical calls: exactly one resolution wins', async () => {
    await evaluate(call()); await approveLatest();
    const [a, b] = await Promise.all([evaluate(call()), evaluate(call())]);
    expect([a.body.trust.verdict, b.body.trust.verdict].sort()).toEqual(['ask', 'proceed-once']);
    expect(records().filter((r) => r.recordType === 'pr-description-resolution')).toHaveLength(1);
  });

  it('a failed read uses nothing and proposes nothing: baseline-unreadable, and the request is kept (round 7)', async () => {
    await evaluate(call()); await approveLatest();
    live = { ok: false, why: 'failed' };
    const before = sent.length;
    const retry = await evaluate(call());
    expect(retry.body).toMatchObject({ action: 'block', result: 'baseline-unreadable' });
    expect(retry.body.reason).toContain(BASELINE_UNREADABLE_KEPT);
    expect(retry.body.reason).not.toMatch(/try the same call again/i);
    expect(sent.length).toBe(before);
    live = at(OLD);
    expect((await evaluate(call())).body.trust.verdict).toBe('proceed-once');
  });

  describe('round 7, Accepted Intake Must Drain: each kept request has its own bounded retry', () => {
    const waits = () => records().filter((r) => r.recordType === 'pr-description-waiting');
    it('a transient read failure is kept, retried with backoff by the drain (no settlement needed), and proposed once the read works', async () => {
      await accept(); // the owner accepted the chat once, so a card is sent rather than awaiting acceptance
      live = { ok: false, why: 'failed' };
      const t0 = Date.now();
      const r = await evaluate(call());
      expect(r.body.reason).toContain(BASELINE_UNREADABLE_KEPT);
      expect(waits()).toEqual([expect.objectContaining({ state: 'waiting', reason: 'baseline-unreadable', body: NEW })]);
      const cards = sent.length;
      // Not before the first backoff.
      expect((await runtime.drainWaiting(t0 + 10_000)).asks).toEqual([]);
      // Due, still failing: one retry recorded with its next time; nothing sent, nothing given up.
      const pass1 = await runtime.drainWaiting(t0 + 61_000);
      expect(pass1).toEqual({ asks: [], gaveUp: [] });
      expect(waits().filter((w) => w.state === 'retry')).toEqual([expect.objectContaining({ attempt: 1, outcome: 'baseline-unreadable' })]);
      expect((await runtime.drainWaiting(t0 + 62_000)).asks).toEqual([]); // the backoff holds
      // GitHub recovers: the next due pass sends the card, and closes the request once.
      live = at(OLD);
      const pass2 = await runtime.drainWaiting(t0 + 10 * 60_000);
      expect(pass2.asks.map((a) => a.status)).toEqual(['sent']);
      expect(sent.length).toBe(cards + 1);
      expect(waits().filter((w) => w.state === 'proposed')).toEqual([expect.objectContaining({ outcome: 'sent' })]);
      expect((await runtime.drainWaiting(t0 + 60 * 60_000)).asks).toEqual([]);
    });
    it('round 8: reads that keep failing PAUSE after waitingMaxAttempts (raised once, retried at the cap); retirement is a decision', async () => {
      let retire: string[] = [];
      bindPrDescriptionTuning(() => ({ trustJourney: { prDescription: { tuning: { waitingMaxAttempts: 2 }, retireWaiting: retire } } }));
      try {
        live = { ok: false, why: 'failed' };
        const t0 = Date.now();
        await evaluate(call());
        expect((await runtime.drainWaiting(t0 + 61_000)).gaveUp).toEqual([]);
        const paused = await runtime.drainWaiting(t0 + 24 * 3_600_000);
        expect(paused.gaveUp).toEqual([expect.objectContaining({ outcome: 'paused-baseline-unreadable', prNumber: 12 })]);
        expect(waits().filter((w) => w.state === 'gave-up')).toEqual([]); // not retired by a clock
        // Round 10: paused means no autonomous reads, not raised again.
        const readsBefore = budgets.length;
        live = at(OLD);
        expect((await runtime.drainWaiting(t0 + 48 * 3_600_000)).gaveUp).toEqual([]);
        expect(budgets.length).toBe(readsBefore);
        // A decision retires it, recorded once.
        const waitId = waits()[0]!.waitId as string;
        retire = [waitId];
        const r = await runtime.drainWaiting(t0 + 72 * 3_600_000);
        expect(r.gaveUp).toEqual([expect.objectContaining({ outcome: 'retired-by-decision' })]);
        expect((await runtime.drainWaiting(t0 + 96 * 3_600_000)).gaveUp).toEqual([]);
      } finally { bindPrDescriptionTuning(null); }
    });
    it('round 10: a paused request resumes only on a reset (resumeWaitingAt after the pause): one read, and the card is sent', async () => {
      await accept(); // the owner accepted the chat once, so a card is sent rather than awaiting acceptance
      let resumeAt: string | undefined;
      bindPrDescriptionTuning(() => ({ trustJourney: { prDescription: { tuning: { waitingMaxAttempts: 2 }, ...(resumeAt ? { resumeWaitingAt: resumeAt } : {}) } } }));
      try {
        live = { ok: false, why: 'failed' };
        const t0 = Date.now();
        await evaluate(call());
        await runtime.drainWaiting(t0 + 61_000);
        await runtime.drainWaiting(t0 + 24 * 3_600_000); // pauses
        live = at(OLD);
        const before = budgets.length;
        expect((await runtime.drainWaiting(t0 + 30 * 3_600_000)).asks).toEqual([]);
        expect(budgets.length).toBe(before); // no autonomous read while paused
        resumeAt = new Date(Date.now() + 1_000).toISOString();
        expect((await runtime.drainWaiting(t0 + 31 * 3_600_000)).asks.map((a) => a.status)).toEqual(['sent']);
        expect(budgets.length).toBe(before + 1);
      } finally { bindPrDescriptionTuning(null); }
    });
    it('a waiting edit whose read fails during settlement retries on its own, independent of another settlement', async () => {
      const OTHER = lines.map((l, i) => (i === 50 ? `${l} Different.` : l)).join('\n');
      await evaluate(call()); await approveLatest();
      await evaluate(call());
      const [first] = records().filter((r) => r.recordType === 'pr-description-resolution');
      await evaluate(call(OTHER));
      await runtime.store.write('pr-description-readback', { approvalId: first.approvalId, prNumber: 12, repository: 'JKHeadley/instar', result: 'match', observedSha: bodySha(NEW) }, `tj:pr-description-readback:${first.approvalId}`);
      live = { ok: false, why: 'failed' };
      const t0 = Date.now();
      expect(await runtime.onDescriptionSettled(first.approvalId)).toEqual([]);
      expect(waits().filter((w) => w.state === 'retry')).toHaveLength(1);
      live = at(NEW);
      // No further settlement happens on this pull request; the drain alone proposes it once due.
      expect((await runtime.drainWaiting(t0 + 5 * 60_000)).asks.map((a) => a.status)).toEqual(['sent']);
    });
    it('round 8: a request whose record cannot be written is NOT kept: refused with its reason, never held in memory', async () => {
      const realWrite = runtime.store.write.bind(runtime.store);
      (runtime.store as unknown as { write: typeof realWrite }).write = (async (type: string, ...rest: unknown[]) => (type === 'pr-description-waiting' ? { ok: false } : (realWrite as (...a: unknown[]) => unknown)(type, ...rest))) as typeof realWrite;
      try {
        live = { ok: false, why: 'failed' };
        const r = await evaluate(call());
        expect(r.body).toMatchObject({ action: 'block', result: 'not-kept' });
        expect(r.body.reason).toContain(NOT_KEPT_MESSAGES['not-recorded']('').slice(0, 60));
        expect(r.body.reason).not.toContain(BASELINE_UNREADABLE_KEPT);
        expect(waits()).toEqual([]);
      } finally { (runtime.store as unknown as { write: typeof realWrite }).write = realWrite; }
    });
    it('rounds 9 and 10: drained through dispatch: once approved, the server re-invokes the asking session with the approved body in the message (no endpoint serves it), and the session makes the one call', async () => {
      await accept(); // the owner accepted the chat once, so a card is sent rather than awaiting acceptance
      live = { ok: false, why: 'failed' };
      const t0 = Date.now();
      const kept = await evaluate(call());
      expect(kept.body.reason).toContain('the server will re-invoke you');
      live = at(OLD);
      expect((await runtime.drainWaiting(t0 + 2 * 60_000)).asks.map((a) => a.status)).toEqual(['sent']);
      await approveLatest();
      const approval = records().filter((r) => r.recordType === 'pr-description-approval').pop()!;
      // Not before reinvokeAfterMs (a live caller goes first).
      expect((await runtime.reinvokeApproved(Date.parse(approval.at) + 30_000)).reinvoked).toEqual([]);
      const r = await runtime.reinvokeApproved(Date.parse(approval.at) + 3 * 60_000);
      expect(r.reinvoked).toEqual([approval.approvalId]);
      expect(reinvokes).toEqual([{ session: 'sid:sess-test-caller', text: expect.stringContaining(`approval ${approval.approvalId}`) }]);
      const m = /----- approved body begins -----\n([\s\S]*)\n----- approved body ends -----/.exec(reinvokes[0]!.text);
      expect(m?.[1]).toBe(NEW);
      expect(reinvokes[0]!.text).not.toMatch(/capability/i); // the message carries no capability
      // Within the backoff: no second message.
      expect((await runtime.reinvokeApproved(Date.parse(approval.at) + 4 * 60_000)).reinvoked).toEqual([]);
      // Round 10: no route releases a stored body on an approval id plus the shared bearer.
      expect((await request(app).get(`/github/pr-description/approved/${approval.approvalId}`).set('Authorization', `Bearer ${AUTH}`)).status).toBe(404);
      // The session makes the call with the body from the message: admitted once; afterwards nothing is re-invoked.
      expect((await evaluate(call(m![1]!))).body.trust.verdict).toBe('proceed-once');
      expect(runtime.store.keptRequestRecords()).toHaveLength(1);
      expect((await runtime.reinvokeApproved(Date.parse(approval.at) + 60 * 60_000)).reinvoked).toEqual([]);
      // Round 14: once its approval is used, the closed request leaves the pass's scan (the journal keeps the record).
      expect(runtime.store.keptRequestRecords()).toEqual([]);
    });
    it('round 9: a session that cannot be reached is retried with backoff, then the approved edit is unreached and returned once for the Chief', async () => {
      await accept(); // the owner accepted the chat once, so a card is sent rather than awaiting acceptance
      reinvokeDelivers = false;
      live = { ok: false, why: 'failed' };
      const t0 = Date.now();
      await evaluate(call());
      live = at(OLD);
      await runtime.drainWaiting(t0 + 2 * 60_000);
      await approveLatest();
      const at0 = Date.parse(records().filter((r) => r.recordType === 'pr-description-approval').pop()!.at);
      for (const m of [3, 14, 35]) expect((await runtime.reinvokeApproved(at0 + m * 60_000)).unreached).toEqual([]);
      const last = await runtime.reinvokeApproved(at0 + 120 * 60_000);
      expect(last.unreached).toHaveLength(1);
      // Round 10: the unreached item carries the approved body for the Chief's own session (delivered privately).
      expect(last.unreached[0]!.text).toContain(`----- approved body begins -----\n${NEW}\n`);
      expect((await runtime.reinvokeApproved(at0 + 240 * 60_000)).unreached).toEqual([]);
      expect(reinvokes).toHaveLength(3);
    });
    it('round 8: a kept request is durable, so a successor (a fresh runtime over the same journal) drains it', async () => {
      await accept(); // the owner accepted the chat once, so a card is sent rather than awaiting acceptance
      live = { ok: false, why: 'failed' };
      const t0 = Date.now();
      await evaluate(call());
      expect(waits()).toEqual([expect.objectContaining({ state: 'waiting', body: NEW })]);
      // The successor folds the same journal: the request and its full body are there to dispatch.
      expect(runtime.store.waitingRequests().map((w) => w.body)).toEqual([NEW]);
      live = at(OLD);
      expect((await runtime.drainWaiting(t0 + 2 * 60_000)).asks.map((a) => a.status)).toEqual(['sent']);
    });
    it('round 8: the aggregate of kept requests is bounded in count and bytes; past it a new request is refused waiting-full', async () => {
      bindPrDescriptionTuning(() => ({ trustJourney: { prDescription: { tuning: { waitingMaxCount: 1 } } } }));
      try {
        live = { ok: false, why: 'failed' };
        await evaluate(call());
        const OTHER = lines.map((l, i) => (i === 50 ? `${l} Different.` : l)).join('\n');
        const second = await evaluate(call(OTHER));
        expect(second.body).toMatchObject({ result: 'not-kept' });
        expect(second.body.reason).toContain('as many waiting edits');
        expect(waits().filter((w) => w.state === 'waiting')).toHaveLength(1);
      } finally { bindPrDescriptionTuning(null); }
      bindPrDescriptionTuning(() => ({ trustJourney: { prDescription: { tuning: { waitingMaxBytes: 10 } } } }));
      try {
        const THIRD = lines.map((l, i) => (i === 60 ? `${l} Third.` : l)).join('\n');
        expect((await evaluate(call(THIRD))).body).toMatchObject({ result: 'not-kept' });
      } finally { bindPrDescriptionTuning(null); }
    });
    it('round 8: a legacy memory marker (no body anywhere durable) closes too-large after one look, never retried', async () => {
      await runtime.store.write('pr-description-waiting', { waitId: 'wait-legacy', state: 'waiting', toolName: 'github_update_pull_request', repository: 'JKHeadley/instar', prNumber: 12,
        oldBodySha: bodySha(OLD), bodySha: 'f'.repeat(64), bodyHeld: 'memory', reason: 'baseline-unreadable' }, 'tj:pr-description-waiting:wait-legacy');
      const r = await runtime.drainWaiting(Date.now() + 60_000);
      expect(r.gaveUp).toEqual([expect.objectContaining({ waitId: 'wait-legacy', outcome: 'too-large' })]);
      expect((await runtime.drainWaiting(Date.now() + 120_000)).gaveUp).toEqual([]);
    });
    it('round 7 queue: over the open-request cap a description request is kept, not refused, and sent when room frees', async () => {
      await accept(); // the owner accepted the chat once, so a card is sent rather than awaiting acceptance
      bindPrDescriptionTuning(() => ({ trustJourney: { prDescription: { tuning: { openRequestCap: 1 } } } }));
      try {
        const OTHER = lines.map((l, i) => (i === 50 ? `${l} Different.` : l)).join('\n');
        await evaluate(call());
        const second = await evaluate(call(OTHER));
        expect(second.body.reason).toContain(OWNER_QUEUE_WAITING);
        expect(waits()).toEqual([expect.objectContaining({ state: 'waiting', reason: 'queue-full' })]);
        const queued = waits()[0]!;
        expect(runtime.store.requestConversation(queued.waitId)?.originConversation).toBe('telegram:topic:1');
        const t0 = Date.now();
        // Still full: a reschedule, not a counted failure.
        expect((await runtime.drainWaiting(t0 + 1_000)).asks).toEqual([]);
        expect(waits().filter((w) => w.state === 'retry')).toEqual([expect.objectContaining({ attempt: 0, outcome: 'queue-full' })]);
        // The first card is answered (withdrawn here): room frees, and the kept request is sent at its next check.
        for (const req of runtime.store.openRequests()) expect((await runtime.service.withdraw(req.requestId, 'telegram:topic:1')).ok).toBe(true);
        const pass = await runtime.drainWaiting(t0 + 31 * 60_000);
        expect(pass.asks.map((a) => a.status)).toEqual(['sent']);
      } finally { bindPrDescriptionTuning(null); }
    });
  });

  it('names the credential when the server cannot read the repository', async () => {
    for (const why of ['no-credential', 'no-access'] as const) {
      live = { ok: false, why };
      const r = await evaluate(call());
      expect(r.body).toMatchObject({ action: 'block', result: 'baseline-unreadable' });
      expect(r.body.reason).toContain(BASELINE_UNREADABLE_NO_ACCESS);
    }
    expect(runtime.store.openRequests()).toEqual([]);
  });

  it('refuses a change too large to show whole: too-large-change, saying how much fit', async () => {
    const r = await evaluate(call(lines.map((l) => `${l} (all rewritten)`).join('\n')));
    expect(r.body).toMatchObject({ action: 'block', result: 'too-large-change' });
    expect(r.body.reason).toMatch(/With no context lines, \d+ of the 120 diff entries fit/);
    expect(runtime.store.openRequests()).toEqual([]);
  });

  it('keeps today\'s too-large for any other shape, and while the switch is off, with no read', async () => {
    expect((await evaluate(call(NEW, { title: 'Also a title' }))).body).toMatchObject({ action: 'block', result: 'too-large' });
    cardOn = false;
    expect((await evaluate(call())).body).toMatchObject({ action: 'block', result: 'too-large' });
    expect(budgets).toEqual([]);
  });

  it('a non-holder reads nothing and writes nothing', async () => {
    const before = records(); // the acceptance only
    holds = false;
    const r = await evaluate(call());
    expect(r.body.trust).toEqual({ verdict: 'ask', why: 'holder-unreachable' });
    expect(budgets).toEqual([]);
    expect(records()).toEqual(before);
  });

  // Each on a fresh runtime: the first read uses the starting reserve; after a delivery is measured the reserve is the
  // measured one with no floor (decision 2, unit-tested in pr-description-dispatch-fence), so a second call is not bound here.
  it("gives the read the caller's deadline minus elapsed time minus the delivery reserve: 8 s here", async () => {
    expect(PR_ADMISSION_DEADLINE_FORWARDED_MS).toBe(TRUST_ADMISSION_FORWARD_TIMEOUT_MS);
    await evaluate(call());
    expect(budgets[0]).toBeLessThanOrEqual(PR_ADMISSION_DEADLINE_LOCAL_MS - DELIVERY_RESERVE_START_MS);
    expect(budgets[0]).toBeGreaterThan(PR_ADMISSION_DEADLINE_LOCAL_MS - DELIVERY_RESERVE_START_MS - 2000);
  });
  it("gives the read the caller's deadline minus elapsed time minus the delivery reserve: 6 s forwarded", async () => {
    await evaluate(call(), { forwarded: true });
    expect(budgets[0]).toBeLessThanOrEqual(PR_ADMISSION_DEADLINE_FORWARDED_MS - DELIVERY_RESERVE_START_MS);
    expect(budgets[0]).toBeGreaterThan(PR_ADMISSION_DEADLINE_FORWARDED_MS - DELIVERY_RESERVE_START_MS - 2000);
  });

  it('a small edit keeps the one-action card and gets a readback target before its dispatch', async () => {
    const small = { repository_full_name: 'JKHeadley/instar', pr_number: 12, body: 'Short new description.' };
    expect((await evaluate(small)).body.action).toBe('ask');
    await approveLatest('Tj would like to edit a proposed change to Instar (number 12).');
    expect((await evaluate(small)).body.trust.verdict).toBe('proceed-once');
    expect(budgets).toEqual([]);
    const types = records().map((r) => r.recordType);
    expect(types.indexOf('pr-description-target')).toBeLessThan(types.lastIndexOf('dispatch'));
    expect(runtime.store.pendingDescriptionReadbacks()).toEqual([expect.objectContaining({ oldBodySha: null, newBodySha: bodySha('Short new description.'), caller: 'sid:sess-test-caller' })]);
  });

  it('split edits: the next part\'s dispatch-time read settles the earlier part as match', async () => {
    const END = tenChanged(lines).map((l, i) => (i === 50 ? `${l} Also.` : l)).join('\n');
    await evaluate(call()); await approveLatest();
    expect((await evaluate(call())).body.trust.verdict).toBe('proceed-once');
    live = at(NEW);
    await evaluate(call(END)); await approveLatest();
    expect((await evaluate(call(END))).body.trust.verdict).toBe('proceed-once');
    const [part1] = records().filter((r) => r.recordType === 'pr-description-resolution');
    expect(runtime.store.readback(part1.approvalId)).toMatchObject({ result: 'match', observedSha: bodySha(NEW) });
  });

  it('closes a readback result through the resolve route, with a reason and the closure capability', async () => {
    await evaluate(call()); await approveLatest();
    await evaluate(call());
    const [res] = records().filter((r) => r.recordType === 'pr-description-resolution');
    const caps = mintClosureCapabilities();
    await runtime.store.write('pr-description-readback', { approvalId: res.approvalId, prNumber: 12, repository: 'JKHeadley/instar', result: 'mismatch', observedSha: 'f'.repeat(64), callerCapabilitySha: caps.callerSha, chiefCapabilitySha: caps.chiefSha }, `tj:pr-description-readback:${res.approvalId}`);
    const resolve = (b: Record<string, unknown>) => request(app).post(`/github/pr-description/readback/${res.approvalId}/resolve`).set('Authorization', `Bearer ${AUTH}`).send(b);
    expect((await resolve({ capability: caps.caller })).status).toBe(400);
    const ok = await resolve({ reason: 'superseded-by-person', capability: caps.caller });
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ ok: true, approvalId: res.approvalId, reason: 'superseded-by-person', closedVia: 'caller-session' });
    expect(runtime.store.closure(res.approvalId)).toMatchObject({ reason: 'superseded-by-person', closedVia: 'caller-session' });
    const again = await resolve({ reason: 'no-longer-wanted', capability: caps.chief });
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ error: 'already-closed' });
  });

  it('a forwarded close sends the capability unchanged to the holder, and no name', async () => {
    const holder = express();
    holder.use(express.json());
    let seen: Record<string, unknown> | null = null;
    holder.post('/github/pr-description/readback/:id/resolve', (req, res) => { seen = req.body as Record<string, unknown>; res.status(200).json({ ok: true, closedVia: 'chief-item' }); });
    const server = await new Promise<import('node:http').Server>((resolve) => { const s2 = holder.listen(0, '127.0.0.1', () => resolve(s2)); });
    try {
      routerUrl = `http://127.0.0.1:${(server.address() as import('node:net').AddressInfo).port}`;
      holds = false;
      const capability = 'a1'.repeat(16);
      const r = await request(app).post('/github/pr-description/readback/some-approval/resolve').set('Authorization', `Bearer ${AUTH}`).send({ reason: 'no-longer-wanted', capability, closedBy: 'test-caller' });
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ ok: true, closedVia: 'chief-item', handledBy: 'holder-proxy' });
      expect(seen).toEqual({ reason: 'no-longer-wanted', capability });
      // No capability: refused here without a hop.
      seen = null;
      const none = await request(app).post('/github/pr-description/readback/some-approval/resolve').set('Authorization', `Bearer ${AUTH}`).send({ reason: 'no-longer-wanted', closedBy: 'test-caller' });
      expect(none.status).toBe(403);
      expect(none.body).toEqual({ error: 'not-the-holder-of-this-result' });
      expect(seen).toBeNull();
    } finally { await new Promise((res) => server.close(res)); }
  });

  it('a forwarded close whose holder reply cannot be read reports unknown, never "nothing was closed"', async () => {
    const holder = express();
    holder.post('/github/pr-description/readback/:id/resolve', (_req, res) => { res.status(200).type('text/html').send('<html>proxy page</html>'); });
    const server = await new Promise<import('node:http').Server>((resolve) => { const s2 = holder.listen(0, '127.0.0.1', () => resolve(s2)); });
    try {
      routerUrl = `http://127.0.0.1:${(server.address() as import('node:net').AddressInfo).port}`;
      holds = false;
      const r = await request(app).post('/github/pr-description/readback/some-approval/resolve').set('Authorization', `Bearer ${AUTH}`).send({ reason: 'no-longer-wanted', capability: 'b2'.repeat(16) });
      expect(r.status).toBe(502);
      expect(r.body).toMatchObject({ error: 'holder-reply-unreadable', outcome: 'unknown' });
      expect(r.body.detail).not.toContain('nothing was closed');
    } finally { await new Promise((res) => server.close(res)); }
  });
});

describe('closing a readback result: the closure capability and made-again (F3)', () => {
  const OTHER_TEXT = `${OLD}\nA person's own line.`;
  let caps: ReturnType<typeof mintClosureCapabilities>;
  async function failedDispatch(): Promise<string> {
    await evaluate(call()); await approveLatest();
    await evaluate(call());
    const [res] = records().filter((r) => r.recordType === 'pr-description-resolution');
    caps = mintClosureCapabilities();
    await runtime.store.write('pr-description-readback', { approvalId: res.approvalId, prNumber: 12, repository: 'JKHeadley/instar', result: 'mismatch', observedSha: bodySha(OTHER_TEXT), callerCapabilitySha: caps.callerSha, chiefCapabilitySha: caps.chiefSha }, `tj:pr-description-readback:${res.approvalId}`);
    return res.approvalId;
  }
  const resolve = (id: string, b: Record<string, unknown>) => request(app).post(`/github/pr-description/readback/${id}/resolve`).set('Authorization', `Bearer ${AUTH}`).send(b);
  const journal = () => fs.readFileSync(path.join(stateDir, 'state', 'trust-journey.jsonl'), 'utf8');

  it("the caller's capability closes it, recorded as caller-session, and is never stored or echoed", async () => {
    const id = await failedDispatch();
    const r = await resolve(id, { reason: 'no-longer-wanted', capability: caps.caller });
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.body)).not.toContain(caps.caller);
    expect(runtime.store.closure(id)).toMatchObject({ closedVia: 'caller-session', reason: 'no-longer-wanted' });
    expect(journal()).not.toContain(caps.caller);
    expect(journal()).not.toContain(caps.chief);
    expect(journal()).toContain(closureCapabilitySha(caps.caller));
  });

  it("the Chief of Staff's capability closes it, recorded as chief-item", async () => {
    const id = await failedDispatch();
    const r = await resolve(id, { reason: 'superseded-by-person', capability: caps.chief });
    expect(r.status).toBe(200);
    expect(r.body.closedVia).toBe('chief-item');
    expect(runtime.store.closure(id)).toMatchObject({ closedVia: 'chief-item' });
  });

  it('a wrong or missing capability is refused 403 not-the-holder-of-this-result', async () => {
    const id = await failedDispatch();
    for (const body of [{ reason: 'no-longer-wanted' }, { reason: 'no-longer-wanted', capability: '' }, { reason: 'no-longer-wanted', capability: 'c3'.repeat(16) }, { reason: 'no-longer-wanted', capability: caps.callerSha }]) {
      const r = await resolve(id, body);
      expect(r.status).toBe(403);
      expect(r.body).toEqual({ error: 'not-the-holder-of-this-result' });
    }
    expect(runtime.store.closure(id)).toBeNull();
  });

  it('a name in the body is ignored: no session name, the Chief of Staff session or forwarded flags close it', async () => {
    const id = await failedDispatch();
    cosTopic = 4242;
    running = [{ id: 'sess-test-caller', tmuxSession: 'test-caller', name: 'test-caller' }, { id: 'sess-test-chief', tmuxSession: 'test-chief', name: 'test-chief', telegramTopicId: 4242 }];
    for (const body of [{ reason: 'no-longer-wanted', closedBy: 'test-caller' }, { reason: 'no-longer-wanted', sessionName: 'test-chief' }, { reason: 'no-longer-wanted', closedBy: 'test-caller', forwardedCallerLive: true, forwardedChief: true }]) {
      expect((await resolve(id, body)).status).toBe(403);
    }
    expect(runtime.store.closure(id)).toBeNull();
    // With the capability, the name is still ignored: the record names the delivery, never a session.
    expect((await resolve(id, { reason: 'no-longer-wanted', capability: caps.caller, closedBy: 'test-chief' })).status).toBe(200);
    expect(runtime.store.closure(id)).toEqual(expect.objectContaining({ closedVia: 'caller-session' }));
    expect(JSON.stringify(runtime.store.closure(id))).not.toContain('test-chief');
  });

  it('a second closure, with either capability, is 409 already-closed', async () => {
    const id = await failedDispatch();
    expect((await resolve(id, { reason: 'no-longer-wanted', capability: caps.chief })).status).toBe(200);
    for (const capability of [caps.chief, caps.caller]) {
      const r = await resolve(id, { reason: 'superseded-by-person', capability });
      expect(r.status).toBe(409);
      expect(r.body).toEqual({ error: 'already-closed' });
    }
  });

  it('made-again unverified gives 409 made-again-not-verified; verified (newer dispatch from the seen text, read back as match) is accepted', async () => {
    const id = await failedDispatch();
    const first = await resolve(id, { reason: 'made-again', capability: caps.caller });
    expect(first.status).toBe(409);
    expect(first.body.error).toBe('made-again-not-verified');
    // The caller makes the SAME edit again (the text the person approved), against the text the readback saw (F3).
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(Date.now() + 60_000);
    live = at(OTHER_TEXT);
    const AGAIN = NEW;
    await evaluate(call(AGAIN)); await approveLatest();
    expect((await evaluate(call(AGAIN))).body.trust.verdict).toBe('proceed-once');
    const again = records().filter((r) => r.recordType === 'pr-description-resolution' && r.outcome === 'dispatch' && r.approvalId !== id)[0];
    expect(again.oldBodySha).toBe(bodySha(OTHER_TEXT));
    // Not yet read back: still not verified.
    expect((await resolve(id, { reason: 'made-again', capability: caps.caller })).body.error).toBe('made-again-not-verified');
    await runtime.store.write('pr-description-readback', { approvalId: again.approvalId, prNumber: 12, repository: 'JKHeadley/instar', result: 'match', observedSha: bodySha(AGAIN) }, `tj:pr-description-readback:${again.approvalId}`);
    const ok = await resolve(id, { reason: 'made-again', capability: caps.caller });
    expect(ok.status).toBe(200);
    expect(runtime.store.closure(id)).toMatchObject({ reason: 'made-again' });
  });
});

describe('guard readiness over HTTP (F6)', () => {
  // Bearer authentication is the global authMiddleware in AgentServer; the E2E test checks it (401) for these routes.
  const ask = (repo: string) => request(app).get(`/github/pr-description/guard-readiness?repo=${encodeURIComponent(repo)}`).set('Authorization', `Bearer ${AUTH}`);
  const publish = (over: Record<string, unknown> = {}) => runtime.store.write('pr-description-readiness', { ready: true, holder: 'm1', reasons: [], repositories: [{ repository: 'jkheadley/instar', ready: true, reasons: [] }], at: new Date().toISOString(), ...over });
  it('ready: switch on, fresh record from the current holder, protected repository', async () => {
    await publish();
    const r = await ask('JKHeadley/instar');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ready: true, reason: 'ready' });
  });
  it('stale: a record 7 hours old is not ready', async () => {
    await publish({ at: new Date(Date.now() - READINESS_FRESH_MS - 1000).toISOString() });
    expect((await ask('JKHeadley/instar')).body).toEqual({ ready: false, reason: 'stale-readiness-record' });
  });
  it('non-holder: a record from a machine that is no longer the holder is not ready', async () => {
    await publish();
    holderSeen = 'm2';
    expect((await ask('JKHeadley/instar')).body).toEqual({ ready: false, reason: 'not-written-by-current-holder' });
  });
  it('unknown repository: not-a-protected-repository', async () => {
    await publish();
    expect((await ask('someone/else')).body).toEqual({ ready: false, reason: 'not-a-protected-repository' });
  });
  it('switch off: not ready', async () => {
    await publish();
    guardOn = false;
    expect((await ask('JKHeadley/instar')).body).toEqual({ ready: false, reason: 'guard-switched-off' });
  });
  it('a malformed repo is 400', async () => {
    expect((await ask('not a repo')).status).toBe(400);
  });
});

describe('raw-edit records over HTTP (F6)', () => {
  const SHA = 'c'.repeat(64);
  const post = (b: unknown) => request(app).post('/github/pr-description/raw-edit-record').set('Authorization', `Bearer ${AUTH}`).send(b as object);

  it('valid: records it on the holder and raises the degradation', async () => {
    const r = await post({ kind: 'unverified-raw-edit', repo: 'JKHeadley/instar', prNumber: 12, commandSha256: SHA });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ recorded: true });
    expect(records().filter((x) => x.recordType === 'pr-description-raw-edit')).toEqual([expect.objectContaining({ kind: 'unverified-raw-edit', repository: 'JKHeadley/instar', prNumber: 12, commandSha256: SHA, machine: 'm1' })]);
    expect(runtime.store.rawEdits()).toHaveLength(1);
    expect(DegradationReporter.getInstance().getRecentEvents().map((e) => e.feature)).toContain('pr-description-raw-edit');
    // Only records: an unverified one with no repository is recorded too.
    expect((await post({ kind: 'unverified-raw-edit', repo: 'unknown', commandSha256: SHA })).body).toEqual({ recorded: true });
    expect(runtime.store.rawEdits()).toHaveLength(2);
  });
  it('an unknown field is 400 and records nothing', async () => {
    const r = await post({ kind: 'unverified-raw-edit', repo: 'JKHeadley/instar', commandSha256: SHA, command: 'gh pr edit 12 --body x' });
    expect(r.status).toBe(400);
    expect(r.body.detail).toContain('command');
    expect(runtime.store.rawEdits()).toEqual([]);
  });
  it('a bad kind is 400 and records nothing', async () => {
    expect((await post({ kind: 'refused', repo: 'JKHeadley/instar', commandSha256: SHA })).status).toBe(400);
    expect((await post({ kind: 'raw-edit-during-lapse', repo: 'JKHeadley/instar', commandSha256: SHA })).status).toBe(400); // a lapse refuses (Chief 5502567d)
    expect((await post({ kind: 'unverified-raw-edit', repo: 'JKHeadley/instar', commandSha256: SHA, machine: 'm9' })).status).toBe(400); // machine only when forwarded
    expect(runtime.store.rawEdits()).toEqual([]);
  });
  it('a non-holder with no reachable holder records nothing here and says so', async () => {
    holds = false;
    const r = await post({ kind: 'unverified-raw-edit', repo: 'JKHeadley/instar', commandSha256: SHA });
    expect(r.status).toBe(409);
    expect(runtime.store.rawEdits()).toEqual([]);
  });
});

describe('the canary routes over HTTP (section 6, test agent only)', () => {
  const HOUR = 3_600_000;
  let fixtureOk: boolean; let canaryNow: number; let writeOk: { ok: true } | { ok: false; why: string }; let degradedCanary: string[];
  const auth = () => ({ Authorization: `Bearer ${AUTH}` });
  beforeEach(() => {
    fixtureOk = true; canaryNow = Date.now(); writeOk = { ok: true }; degradedCanary = [];
    const fixtureHome = path.join(tmp, 'instar-fixture-canary-int');
    fs.mkdirSync(path.join(fixtureHome, '.instar'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'acct', '.instar'), { recursive: true });
    runtime.prDescription.canary = new PrDescriptionCanary({
      store: runtime.store, holdsLease: () => holds, canaryOn: () => true, cardOn: () => cardOn, target: () => ({ repository: 'JKHeadley/instar', prNumber: 12 }),
      fixture: () => (fixtureOk
        ? { projectName: 'instar-fixture-canary-int', home: fixtureHome, accountHome: path.join(tmp, 'acct'), stateDir: path.join(fixtureHome, '.instar'), host: '127.0.0.1', multiMachineEnabled: false, meshTransportEnabled: false, liveProjectNames: [] }
        : { projectName: 'echo', home: path.join(tmp, 'acct'), accountHome: path.join(tmp, 'acct'), stateDir, host: '0.0.0.0', multiMachineEnabled: false, meshTransportEnabled: undefined, liveProjectNames: [] }),
      readRepository: async () => ({ ok: true }), degrade: (m) => { degradedCanary.push(m); },
      checkWrite: async () => writeOk, ingest: (r) => runtime.ingest(r), machineId: 'm1', now: () => canaryNow,
    });
  });
  const settle = (body: Record<string, unknown>) => request(app).post('/github/pr-description/canary/settle').set(auth()).send(body);
  const canaryRecords = () => runtime.store.canaryRecords('JKHeadley/instar');

  it('fixture refusal: on a server that is not a fixture every canary route refuses and nothing is written or approved', async () => {
    fixtureOk = false;
    await evaluate(call());
    await forward(acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'tj' }));
    const card = runtime.store.openRequests().find((r) => r.change.kind === 'pr-description-diff')!;
    const pre = await request(app).get('/github/pr-description/canary/preflight').set(auth());
    expect(pre.status).toBe(409);
    expect(pre.body.refusals).toEqual(expect.arrayContaining(['projectName-is-a-live-agent', 'home-is-the-real-home', 'listener-not-loopback', 'mesh-transport-not-off']));
    for (const r of [
      await request(app).post('/github/pr-description/canary/approve').set(auth()).send({ runId: 'canary-run-refused', requestId: card.requestId }),
      await settle({ runId: 'canary-run-refused', final: true }),
      await request(app).post('/github/pr-description/canary/probe').set(auth()),
      await request(app).get('/github/pr-description/canary/status?repo=JKHeadley/instar').set(auth()),
    ]) expect(r.body).toMatchObject({ error: 'canary-refused' });
    expect(canaryRecords()).toEqual([]);
    expect(runtime.store.openRequests().some((r) => r.requestId === card.requestId)).toBe(true); // not approved
  });

  it('a run record: card, scripted demo-owner approval through the real account path, dispatch, readback, then settle records match', async () => {
    expect((await request(app).get('/github/pr-description/canary/preflight').set(auth())).body).toMatchObject({ ok: true, decision: 'full-run' });
    expect((await evaluate(call())).body.action).toBe('ask');
    await forward(acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'tj' }));
    const card = runtime.store.openRequests().find((r) => r.change.kind === 'pr-description-diff')!;
    const approved = await request(app).post('/github/pr-description/canary/approve').set(auth()).send({ runId: 'canary-run-int-1', requestId: card.requestId });
    // The body first, so a refusal names its reason (round 12: the 409 seen in the first run did not say which).
    expect(approved.body).toEqual({ approved: true });
    expect(approved.status).toBe(200);
    expect((await settle({ runId: 'canary-run-int-1', requestId: card.requestId })).status).toBe(202); // not dispatched yet
    expect((await evaluate(call())).body.trust.verdict).toBe('proceed-once');
    const resolution = records().find((r) => r.recordType === 'pr-description-resolution');
    expect((await settle({ runId: 'canary-run-int-1', requestId: card.requestId })).body).toEqual({ pending: true, steps: ['card', 'approve', 'dispatch'] });
    await runtime.store.write('pr-description-readback', { approvalId: resolution.approvalId, repository: 'JKHeadley/instar', prNumber: 12, result: 'match', observedSha: bodySha(NEW) }, `tj:pr-description-readback:${resolution.approvalId}`);
    const done = await settle({ runId: 'canary-run-int-1', requestId: card.requestId });
    expect(done.status).toBe(200);
    expect(done.body).toMatchObject({ recorded: true, result: 'match', steps: ['card', 'approve', 'dispatch', 'readback'] });
    expect(canaryRecords()).toEqual([expect.objectContaining({ runId: 'canary-run-int-1', result: 'match', approvalId: resolution.approvalId })]);
    const status = await request(app).get('/github/pr-description/canary/status?repo=JKHeadley/instar').set(auth());
    expect(status.body).toEqual({ repository: 'jkheadley/instar', latest: expect.objectContaining({ runId: 'canary-run-int-1', result: 'match' }) });
    expect(degradedCanary).toEqual([]);
  });

  it('no write access before dispatch is recorded at the write-access step and answered as no-write-access, not a readback failure', async () => {
    await evaluate(call());
    await forward(acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'tj' }));
    const card = runtime.store.openRequests().find((r) => r.change.kind === 'pr-description-diff')!;
    writeOk = { ok: false, why: 'no-write-access' };
    const r = await request(app).post('/github/pr-description/canary/approve').set(auth()).send({ runId: 'canary-run-int-w', requestId: card.requestId });
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ error: 'no-write-access', recorded: true });
    expect(canaryRecords()).toEqual([expect.objectContaining({ result: 'failed', failedStep: 'write-access' })]);
    // Round 6 wording: write ability is the connector's, checked before dispatch.
    expect(degradedCanary[0]).toContain('the GitHub connector cannot write JKHeadley/instar, checked before dispatch');
    expect(runtime.store.openRequests().some((x) => x.requestId === card.requestId)).toBe(true); // nothing approved
  });

  it('the backoff: after a failure the next run is refused until 1 hour has passed', async () => {
    expect((await settle({ runId: 'canary-run-int-b1', final: true })).body).toMatchObject({ result: 'failed', failedStep: 'card' });
    const early = await settle({ runId: 'canary-run-int-b2', final: true });
    expect(early.status).toBe(409);
    expect(early.body).toMatchObject({ error: 'no-run-due', reason: 'backoff', nextAtMs: canaryNow + HOUR });
    expect((await request(app).get('/github/pr-description/canary/preflight').set(auth())).body).toMatchObject({ decision: 'wait', reason: 'backoff' });
    canaryNow += HOUR;
    expect((await request(app).get('/github/pr-description/canary/preflight').set(auth())).body).toMatchObject({ decision: 'full-run', reason: 'retry' });
    expect((await settle({ runId: 'canary-run-int-b2', final: true })).status).toBe(200);
  });

  it('the breaker opens after 3 consecutive failures: full runs stop, only the probe is due, and readiness names it', async () => {
    const base = canaryNow;
    for (const [i, h] of [[1, 0], [2, 1], [3, 3]] as const) { canaryNow = base + h * HOUR; expect((await settle({ runId: `canary-run-int-f${i}`, final: true })).status).toBe(200); }
    expect(canaryBreaker(canaryRecords())).toMatchObject({ open: true, consecutiveFailures: 3 });
    // Past the 4-hour backoff the breaker admits only the probe. Card-step failures are write runs (only probe and
    // write-access are read-only), so all 3 write runs of the day are spent, but the open breaker is checked before the
    // daily run cap (round 7), and no probe has run: the probe is due with its full budget.
    canaryNow = base + 7 * HOUR;
    expect((await request(app).get('/github/pr-description/canary/preflight').set(auth())).body).toMatchObject({ decision: 'probe', reason: 'breaker-open', writeRunsLeft: 0, probesLeft: 12 });
    canaryNow = base + 24 * HOUR + 1; // the first failure has left the rolling day
    expect((await request(app).get('/github/pr-description/canary/preflight').set(auth())).body).toMatchObject({ decision: 'probe', reason: 'breaker-open' });
    expect((await settle({ runId: 'canary-run-int-f4', final: true })).body).toMatchObject({ error: 'probe-first' });
    expect(canaryRecords()).toHaveLength(3);
    const probe = await request(app).post('/github/pr-description/canary/probe').set(auth());
    expect(probe.body).toEqual({ probe: 'passed', decision: 'full-run' });
    expect(degradedCanary[degradedCanary.length - 1]).toMatch(/failed 3 times in a row/);
  });
});

describe("the Chief of Staff's results list over HTTP (section 4)", () => {
  it('shows open results, and closed results with closedVia, reason and time, for 7 days; never a capability', async () => {
    const caps = mintClosureCapabilities(); const closedCaps = mintClosureCapabilities(); const oldCaps = mintClosureCapabilities();
    const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
    await runtime.store.write('pr-description-readback', { approvalId: 'r-open', repository: 'JKHeadley/instar', prNumber: 12, result: 'mismatch', observedSha: 'f'.repeat(64), callerCapabilitySha: caps.callerSha, chiefCapabilitySha: caps.chiefSha, at: ago(2) }, 'tj:pr-description-readback:r-open');
    await runtime.store.write('pr-description-readback', { approvalId: 'r-closed', repository: 'JKHeadley/instar', prNumber: 12, result: 'unknown', chiefCapabilitySha: closedCaps.chiefSha, at: ago(30) }, 'tj:pr-description-readback:r-closed');
    const closedAt = ago(5);
    await runtime.store.write('pr-description-closure', { approvalId: 'r-closed', reason: 'superseded-by-person', closedVia: 'caller-session', at: closedAt }, 'tj:pr-description-closure:r-closed');
    await runtime.store.write('pr-description-readback', { approvalId: 'r-old', repository: 'JKHeadley/instar', prNumber: 12, result: 'mismatch', chiefCapabilitySha: oldCaps.chiefSha, at: ago(24 * 8) }, 'tj:pr-description-readback:r-old');
    await runtime.store.write('pr-description-readback', { approvalId: 'r-match', repository: 'JKHeadley/instar', prNumber: 12, result: 'match', at: ago(1) }, 'tj:pr-description-readback:r-match');
    // Round 6 Team: the Chief presents the capabilities it holds; the answer is their results only.
    const res = await request(app).get('/github/pr-description/readback/results').set('Authorization', `Bearer ${AUTH}`).set('X-Readback-Capability', [caps.chief, closedCaps.chief, oldCaps.chief].join(','));
    expect(res.status).toBe(200);
    expect(res.body.scope).toBe('own');
    expect(res.body.windowDays).toBe(7);
    // Round 7 (Close the Loop): an open result is listed whatever its age, so the 8-day-old open one is listed too.
    expect(res.body.open).toEqual(expect.arrayContaining([expect.objectContaining({ approvalId: 'r-open', state: 'open', result: 'mismatch' }), expect.objectContaining({ approvalId: 'r-old', state: 'open', result: 'mismatch' })]));
    expect(res.body.open).toHaveLength(2);
    expect(res.body.closed).toEqual([expect.objectContaining({ approvalId: 'r-closed', state: 'closed', result: 'unknown', closure: { closedVia: 'caller-session', reason: 'superseded-by-person', at: closedAt } })]);
    expect(JSON.stringify(res.body)).not.toContain(caps.callerSha);
    expect(JSON.stringify(res.body)).not.toContain(caps.chiefSha);
  });
});

describe('results route scope (H, round 6 Team): every capability reads only the results it was issued for', () => {
  it('no capability lists nothing; a caller or Chief capability lists only its own result; a wrong one lists nothing; scope=all is refused', async () => {
    const a = mintClosureCapabilities(); const b = mintClosureCapabilities();
    await runtime.store.write('pr-description-readback', { approvalId: 'h-a', repository: 'JKHeadley/instar', prNumber: 12, result: 'mismatch', callerCapabilitySha: a.callerSha, chiefCapabilitySha: a.chiefSha }, 'tj:pr-description-readback:h-a');
    await runtime.store.write('pr-description-readback', { approvalId: 'h-b', repository: 'JKHeadley/instar', prNumber: 12, result: 'unknown', callerCapabilitySha: b.callerSha, chiefCapabilitySha: b.chiefSha }, 'tj:pr-description-readback:h-b');
    const get = (cap?: string) => { const r = request(app).get('/github/pr-description/readback/results').set('Authorization', `Bearer ${AUTH}`); return cap ? r.set('X-Readback-Capability', cap) : r; };
    expect((await get()).body).toMatchObject({ scope: 'own', open: [], closed: [] });
    const own = await get(a.caller);
    expect(own.body.scope).toBe('own');
    expect(own.body.open.map((r: { approvalId: string }) => r.approvalId)).toEqual(['h-a']);
    expect((await get('f'.repeat(32))).body.open).toEqual([]);
    expect((await get(b.chief)).body.open.map((r: { approvalId: string }) => r.approvalId)).toEqual(['h-b']);
    expect((await get(`${a.chief},${b.chief}`)).body.open.map((r: { approvalId: string }) => r.approvalId).sort()).toEqual(['h-a', 'h-b']);
    const wide = await request(app).get('/github/pr-description/readback/results?scope=all').set('Authorization', `Bearer ${AUTH}`).set('X-Readback-Capability', b.chief);
    expect(wide.status).toBe(403);
    expect(wide.body.error).toBe('wider-view-needs-signed-team-grant');
  });
});

describe('caller closure capability (E): minted at proposal time, returned only in the caller\'s own answer', () => {
  it('a description card answer carries the capability once; only its sha256 is stored', async () => {
    const r = await evaluate(call());
    expect(r.body.action).toBe('ask');
    expect(r.body.callerCapability).toMatch(/^[0-9a-f]{32}$/);
    const rec = records().find((x) => x.recordType === 'pr-description-caller-capability');
    expect(rec).toBeDefined();
    expect(rec.callerCapabilitySha).toBe(createHash('sha256').update(r.body.callerCapability).digest('hex'));
    expect(JSON.stringify(records())).not.toContain(r.body.callerCapability);
    // The same card asked again is deduped: no second capability is handed out.
    const again = await evaluate(call());
    expect(again.body.callerCapability).toBeUndefined();
  });
  it('an answer that opens no card carries no capability', async () => {
    live = at(NEW);
    const r = await evaluate(call());
    expect(r.body).toMatchObject({ result: 'no-change' });
    expect(r.body.callerCapability).toBeUndefined();
    expect(records().some((x) => x.recordType === 'pr-description-caller-capability')).toBe(false);
  });
});

describe('full-diff card (I): an indivisible oversized edit gets a summary and a private-view link', () => {
  const huge = () => call(lines.map((l) => `${l} (all rewritten)`).join('\n'));
  it('with a private view available, the card links the whole diff and binds the new body sha and the view sha', async () => {
    fullDiffOn = true;
    await accept(); // the card is sent only to an owner who has accepted the chat
    const r = await evaluate(huge());
    expect(r.body.action).toBe('ask');
    expect(fullDiffViews).toHaveLength(1);
    const req = runtime.store.allRequests().find((x) => x.change.kind === 'pr-description-diff')!;
    const change = req.change as { fullDiff?: { viewId: string; viewSha: string; totalEntries: number }; newBodySha: string };
    expect(change.newBodySha).toBe(bodySha(huge().body as string));
    expect(change.fullDiff).toMatchObject({ viewId: 'view-1', viewSha: createHash('sha256').update(fullDiffViews[0].markdown).digest('hex') });
    expect((req as unknown as { minReader?: number }).minReader).toBe(4);
    const card = [...sent].reverse().find((m) => m.text.includes(ASKED))!;
    expect(card.text).toContain('https://agent.example/view/view-1?sig=x');
    expect(card.text).not.toContain(change.newBodySha); // bound above; on the card it would be noise
  });
  it('round 6: with no private viewer but the documents surface, the card links an attached document', async () => {
    fullDiffOn = 'document';
    await accept();
    const r = await evaluate(huge());
    expect(r.body.action).toBe('ask');
    const req = runtime.store.allRequests().find((x) => x.change.kind === 'pr-description-diff')!;
    expect((req.change as { fullDiff?: { viewId: string } }).fullDiff).toMatchObject({ viewId: 'doc:d-1' });
    const card = [...sent].reverse().find((m) => m.text.includes(ASKED))!;
    expect(card.text).toContain('https://agent.example/docs/d-1');
  });
  it('with no private view available, it is still too-large-change and no card is sent', async () => {
    const r = await evaluate(huge());
    expect(r.body).toMatchObject({ action: 'block', result: 'too-large-change' });
    expect(runtime.store.openRequests()).toEqual([]);
  });
});

describe('server-carried split parts (I)', () => {
  const part1 = NEW;
  // Part 2 changes five more lines on top of part 1, so its own card fits (MAX_DIFF_CARD_ENTRIES); the earlier fixture
  // changed fifteen lines in two places and was correctly answered too-large-change.
  const part2 = tenChanged(lines).map((l, i) => (i >= 40 && i < 45 ? `${l} Second part.` : l)).join('\n');
  const split = (parts: string[], extra: Record<string, unknown> = {}) => request(app).post('/github/pr-description/split').set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Session-Id', 'sess-test-caller').set('X-Session-Name', 'test-caller')
    .send({ toolName: TOOL, repository: 'JKHeadley/instar', prNumber: 12, parts, ...extra });
  async function firstPartDispatched(): Promise<string> {
    const r = await split([part1, part2]);
    expect(r.status).toBe(200);
    expect(r.body.splitId).toMatch(/^split-/);
    expect(runtime.store.split(r.body.splitId)?.parts).toEqual([part1, part2]);
    expect(runtime.store.requestConversation(r.body.splitId)?.originConversation).toBe('telegram:topic:1');
    await approveLatest('part 1 of 2');
    expect((await evaluate(call(part1))).body).toMatchObject({ action: 'proceed', trust: { verdict: 'proceed-once' } });
    return records().find((x) => x.recordType === 'pr-description-resolution').approvalId as string;
  }
  it('round 10: more than splitMaxParts parts is refused 413 too-many-parts, nothing recorded', async () => {
    const r = await split(Array.from({ length: 101 }, (_, i) => `part ${i}`));
    expect(r.status).toBe(413);
    expect(r.body.error).toBe('too-many-parts');
    expect(records().filter((x) => x.recordType === 'pr-description-split')).toEqual([]);
  });
  it('part 2 is proposed on part 1\'s match, names its predecessor, and is approved by the owner', async () => {
    const ap1 = await firstPartDispatched();
    await runtime.store.write('pr-description-readback', { approvalId: ap1, prNumber: 12, repository: 'JKHeadley/instar', result: 'match', observedSha: bodySha(part1) }, `tj:pr-description-readback:${ap1}`);
    live = at(part1);
    const next = await runtime.onDescriptionMatch(ap1);
    expect(next?.status).toBe('sent');
    const card = [...sent].reverse().find((m) => m.text.includes('part 2 of 2'))!;
    expect((runtime.store.allRequests().at(-1)!.change as { split?: { predecessor?: string } }).split?.predecessor).toBe(ap1);
    expect(card.text).not.toContain(ap1);
    await approveLatest('part 2 of 2');
    expect((await evaluate(call(part2))).body).toMatchObject({ action: 'proceed', trust: { verdict: 'proceed-once' } });
  });
  it('part 2 cannot be approved while part 1 has not read back as match', async () => {
    const ap1 = await firstPartDispatched();
    live = at(part1);
    await runtime.onDescriptionMatch(ap1); // proposed early, as if the hook fired without a match
    await forward(acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'tj' }));
    const card = [...sent].reverse().find((m) => m.text.includes('part 2 of 2'))!;
    const code = /approve ([0-9A-Z]{6})/.exec(card.text)![1];
    expect((await forward(`approve ${code}`, card.messageId)).body.trustAccountPath).not.toBe('approved');
    expect((await evaluate(call(part2))).body.action).not.toBe('proceed');
  });
  it('refuses a split that is not well formed or on a non-holder', async () => {
    expect((await split([part1])).status).toBe(400);
    expect((await split([part1, part2], { extra: 1 })).status).toBe(400);
    holds = false;
    expect((await split([part1, part2])).body.error).toBe('not-holder');
  });
  it('round 6: short parts are accepted, and a short part proceeds on the diff path once its card is approved', async () => {
    live = at('The old short description.');
    const r = await split(['The new short description, part one.', 'The new short description, part one. And a short final note.']);
    expect(r.status).toBe(200);
    await approveLatest('part 1 of 2');
    // The small part has an unused diff approval for its exact identity, so admission takes the diff path and dispatches.
    expect((await evaluate(call('The new short description, part one.'))).body).toMatchObject({ action: 'proceed', trust: { verdict: 'proceed-once' } });
    expect(records().find((x) => x.recordType === 'pr-description-resolution')).toMatchObject({ outcome: 'dispatch' });
  });
  it('round 6: a small edit with no diff approval stays on the ordinary small-edit path', async () => {
    live = at('The old short description.');
    const r = await evaluate(call('Another short description.'));
    expect(r.body.action).not.toBe('proceed');
    expect(records().some((x) => x.recordType === 'pr-description-resolution')).toBe(false);
  });
  it('round 7: there is no part count ceiling: 21 parts are accepted with no tuning; one part is still refused', async () => {
    // Short parts: 21 full 6 KB descriptions are about 130 KB, over the journal's 80 KB limit for the one split record
    // (round 7's own rule, tested below); this test is about the count, so each part is short and fits a card.
    live = at('The old short description.');
    const parts = Array.from({ length: 21 }, (_, k) => `The new short description, part ${k + 1} of 21.`);
    expect((await split(parts)).status).toBe(200);
    expect((await split([parts[0]!])).body.error).toBe('invalid-parts');
  });
  it('round 7: size is checked on the exact journal line against the journal limit: a record whose line fits is accepted, over the limit is refused', async () => {
    const pad = (n: number, tag: string) => lines.join('\n') + `\n${tag} ` + 'x'.repeat(n);
    // Part 1 is an ordinary small edit whose card fits; part 2 carries the bulk. Together about 73 KB as one journal line
    // (two 37 KB pads plus two 6 KB bodies were about 87 KB, over the 80 KB limit, so that fixture could never fit).
    const fits = await split([NEW, pad(60_000, 'B')]);
    expect(fits.status).toBe(200);
    const over = await split([pad(REPLICATED_RECORD_MAX_ENTRY_BYTES / 2, 'A'), pad(REPLICATED_RECORD_MAX_ENTRY_BYTES / 2, 'B')]);
    expect(over.status).toBe(413);
    expect(over.body.error).toBe('split-too-large');
    expect(over.body.detail).toContain(String(REPLICATED_RECORD_MAX_ENTRY_BYTES));
  });
});

describe('conversation companion compatibility', () => {
  // The split is saved and the server stops before its first card: the next caller's repeat raises that card.
  async function savedSplitThenRepeatedByB(first: string | undefined): Promise<string> {
    const parts = [NEW, `${NEW}\nOne more line.`];
    const stopped = vi.spyOn(runtime.service, 'proposeForAdmission').mockRejectedValueOnce(new Error('stopped before the first card'));
    await expect(runtime.proposeSplit(TOOL, 'JKHeadley/instar', 12, parts, 'sid:A', first)).rejects.toThrow('stopped before the first card');
    stopped.mockRestore();
    expect(records().find((r) => r.recordType === 'pr-description-split')).not.toHaveProperty('originConversation');
    expect(runtime.store.openRequests()).toEqual([]);
    const again = await runtime.proposeSplit(TOOL, 'JKHeadley/instar', 12, parts, 'sid:B', 'telegram:topic:B');
    expect(again.ok).toBe(true);
    const open = runtime.store.openRequests();
    expect(open).toHaveLength(1);
    return open[0]!.requestId;
  }

  it('the first card of a saved split belongs to the conversation that saved it, not to the one that repeats it', async () => {
    const id = await savedSplitThenRepeatedByB('telegram:topic:A');
    expect(runtime.store.requestConversation(id)?.originConversation).toBe('telegram:topic:A');
    expect(await runtime.service.withdraw(id, 'telegram:topic:B')).toEqual({ ok: false, reason: 'wrong-conversation' });
    expect((await runtime.service.withdraw(id, 'telegram:topic:A')).ok).toBe(true);
  });

  it('the first card of an old split without a conversation belongs to nobody, and stays open for the owner', async () => {
    const id = await savedSplitThenRepeatedByB(undefined);
    expect(runtime.store.requestConversation(id)).toBeNull();
    expect(await runtime.service.withdraw(id, 'telegram:topic:B')).toEqual({ ok: false, reason: 'wrong-conversation' });
    await approveLatest('part 1 of 2');
    expect(runtime.store.request(id)?.status).not.toBe('open');
  });

  it('a split whose conversation could not be saved leaves its first card without an owner too', async () => {
    const write = runtime.store.write.bind(runtime.store);
    vi.spyOn(runtime.store, 'write').mockImplementation(async (recordType, fields, key) => (recordType === 'request-conversation' && String(fields.requestId).startsWith('split-')
      ? { ok: false, recordKey: key ?? '' } : write(recordType, fields, key)));
    const saved = await runtime.proposeSplit(TOOL, 'JKHeadley/instar', 12, [NEW, `${NEW}\nOne more line.`], 'sid:A', 'telegram:topic:A');
    expect(saved).toMatchObject({ ok: true, first: { status: 'sent' } });
    const id = runtime.store.openRequests()[0]!.requestId;
    expect(runtime.store.requestConversation(id)).toBeNull();
    expect(await runtime.service.withdraw(id, 'telegram:topic:A')).toEqual({ ok: false, reason: 'wrong-conversation' });
  });

  it('resolves the conversation once when an admission stores a request', async () => {
    let calls = 0;
    const r = await runtime.admit(TOOL, call(), { resolveConversation: async () => { calls++; return 'telegram:topic:1'; } });
    expect(r.ask?.status).toBe('sent');
    expect(calls).toBe(1);
  });

  it('does not resolve a conversation when an admission asks for nothing', async () => {
    let calls = 0;
    await runtime.admit('tool-that-is-not-governed', {}, { resolveConversation: async () => { calls++; return 'telegram:topic:1'; } });
    expect(calls).toBe(0);
  });
});
