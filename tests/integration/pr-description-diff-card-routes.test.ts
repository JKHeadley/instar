// safe-git-allow: test file — SafeFsExecutor.safeRmSync is per-test tmpdir cleanup only.
/**
 * Tier-2 integration, CMT-2708 (docs/specs/pr-description-route.md sections 3 and 4) over HTTP, with a stub
 * GitHub: a body-only description replacement too large for a one-action card gets a description diff card;
 * the owner's approval admits that exact call once, only while the description still reads as it did; a
 * drift voids the approval and proposes a fresh card; one dispatch per baseline; a failed read uses
 * nothing; a small edit gets a readback target; a readback result can be closed through the resolve route.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ensureLifelineIngressSecret, LIFELINE_SECRET_HEADER } from '../../src/core/LifelineIngressSecret.js';
import { AdaptiveTrust } from '../../src/core/AdaptiveTrust.js';
import { ExternalOperationGate, AUTONOMY_PROFILES } from '../../src/core/ExternalOperationGate.js';
import { createTrustJourneyRuntime, type TrustAccountPathRuntime } from '../../src/core/trustJourney/TrustJourneyRuntime.js';
import { PrDescriptionReadback } from '../../src/core/trustJourney/prDescriptionReadback.js';
import { acceptanceStatement } from '../../src/core/trustJourney/accountPath.js';
import { bodySha, BASELINE_TAKEN, NO_CHANGE, BASELINE_UNREADABLE_NO_ACCESS, BASELINE_UNREADABLE_TRY_AGAIN, PR_READ_BUDGET_FORWARDED_MS, PR_READ_BUDGET_LOCAL_MS, type LiveRead } from '../../src/core/trustJourney/prDescriptionDiff.js';
import { TRUST_ADMISSION_FORWARDED_HEADER } from '../../src/server/routes.js';

const AUTH = 'pr-diff-token';
const VERSION = '1.3.500';
const OWNER = 555002;
const TOOL = 'mcp__codex_apps__github_update_pull_request';

let tmp: string; let stateDir: string; let app: express.Express; let runtime: TrustAccountPathRuntime;
let sent: Array<{ text: string; replyTo?: number; messageId: number }>; let nextId = 900; let updateId = 1;
let routerUrl: string | null; let trustRef: AdaptiveTrust; let readHook: (() => void) | null; let readDelayMs: number;
let live: LiveRead; let budgets: number[]; let dispatched: number; let cardOn: boolean; let holds: boolean;

// A 5,000-character description of 60 lines; the edit rewrites 10 of them.
const lines = Array.from({ length: 60 }, (_, i) => `Line ${String(i + 1).padStart(2, '0')} of the description, written out at some length to reach a realistic size here.`);
const OLD = lines.join('\n');
const tenChanged = (base: string[]) => base.map((l, i) => (i >= 25 && i < 35 ? `${l} Revised.` : l));
const NEW = tenChanged(lines).join('\n');
const call = (body = NEW, extra: Record<string, unknown> = {}) => ({ repository_full_name: 'JKHeadley/instar', pr_number: 12, body, ...extra });
const at = (body: string): LiveRead => ({ ok: true, pr: { title: 'Fix the thing', body, state: 'open' } });

beforeEach(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-diff-'));
  stateDir = path.join(tmp, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  sent = []; budgets = []; dispatched = 0; cardOn = true; holds = true;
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
  });
  runtime.prDescription.readback = new PrDescriptionReadback({
    store: runtime.store, holdsLease: () => holds, read: async () => live, raiseAttention: async () => {}, postToCaller: async () => true,
  });
  const ctx = {
    config: { projectName: 'tj', projectDir: tmp, stateDir, port: 0, authToken: AUTH, sessions: {} as never, scheduler: {} as never },
    sessionManager: { listRunningSessions: () => [] }, state: { getJobState: () => null, getSession: () => null, queryEvents: () => [] },
    telegram: { isPolling: false, onTopicMessage: () => {}, logInboundMessage: () => {}, dispatchAgentMessageHook: async () => false, isAuthorizedSender: () => true, sendToTopic: async () => ({}), getOwnerUserId: () => OWNER, getChatId: () => '-100', getLifelineTopicId: () => 3 },
    adaptiveTrust: trust, operationGate: gate, trustAccountPath: runtime, startTime: new Date(), resolveRouterUrl: () => routerUrl,
  } as unknown as RouteContext;
  app = express(); app.use(express.json({ limit: '1mb' })); app.use('/', createRoutes(ctx));
});
afterEach(() => { vi.useRealTimers(); ProcessIntegrity.reset(); SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/integration/pr-description-diff-card-routes.test.ts' }); });

const evaluate = (tool_input: Record<string, unknown>, opts: { forwarded?: boolean } = {}) => {
  const r = request(app).post('/operations/evaluate').set('Authorization', `Bearer ${AUTH}`);
  if (opts.forwarded) r.set(TRUST_ADMISSION_FORWARDED_HEADER, '1');
  return r.send({ service: 'codex_apps', mutability: 'modify', reversibility: 'reversible', description: 'x', itemCount: 1, tool_name: TOOL, tool_input, sessionName: 'echo-caller' });
};
const forward = (text: string, replyTo?: number) => request(app).post('/internal/telegram-forward').set('Authorization', `Bearer ${AUTH}`).set(LIFELINE_SECRET_HEADER, ensureLifelineIngressSecret(stateDir))
  .send({ topicId: 1, text, fromUserId: OWNER, fromFirstName: 'O', messageId: 9500 + updateId, updateId: updateId++, sourceChatType: 'private', sourceChatId: OWNER, senderIsBot: false, ...(replyTo !== undefined ? { replyToMessageId: replyTo } : {}), lifelineVersion: VERSION });
const records = () => {
  const file = path.join(stateDir, 'state', 'trust-journey.jsonl');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
};

async function approveLatest(marker = 'Change the description of pull request #12'): Promise<string> {
  await forward(acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'tj' }));
  const card = [...sent].reverse().find((m) => m.text.includes(marker))!;
  expect(card).toBeDefined();
  const code = /approve ([0-9A-Z]{6})/.exec(card.text)![1];
  expect((await forward(`approve ${code}`, card.messageId)).body.trustAccountPath).toBe('approved');
  return card.text;
}

describe('the description diff card over HTTP', () => {
  it('a long edit gets a complete card; the approved call runs once; the dispatch carries the readback hashes', async () => {
    expect(OLD.length).toBeGreaterThan(5000);
    expect((await evaluate(call())).body.action).toBe('ask');
    const text = await approveLatest();
    expect(text).toContain('Change the description of pull request #12, "Fix the thing", in JKHeadley/instar');
    for (let i = 26; i <= 35; i++) expect(text).toContain(`+ Line ${i} of the description, written out at some length to reach a realistic size here. Revised.`);
    expect(text).toContain('It approves this one change only; the next change asks again.');
    const card = runtime.store.allRequests().find((r) => r.change.kind === 'pr-description-diff')!;
    expect((card as unknown as { minReader?: number }).minReader).toBe(3);

    const retry = await evaluate(call());
    expect(retry.body).toMatchObject({ action: 'proceed', trust: { verdict: 'proceed-once' } });
    expect(dispatched).toBe(1);
    const resolution = records().find((r) => r.recordType === 'pr-description-resolution');
    expect(resolution).toMatchObject({ outcome: 'dispatch', repository: 'JKHeadley/instar', prNumber: 12, oldBodySha: bodySha(OLD), newBodySha: bodySha(NEW), caller: 'echo-caller' });
    expect(runtime.store.pendingDescriptionReadbacks().map((x) => x.approvalId)).toEqual([resolution.approvalId]);
    expect((await evaluate(call())).body.action).toBe('ask'); // one use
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
    expect(second.body).toMatchObject({ action: 'ask', result: 'baseline-taken' });
    expect(second.body.reason).toContain(BASELINE_TAKEN);
    expect(records().filter((r) => r.recordType === 'pr-description-resolution').map((r) => r.reason ?? r.outcome)).toEqual(['dispatch', 'baseline-taken']);
    // No fresh card: it would be the same card against the same description. Asking again gives the same answer.
    expect((await evaluate(call(OTHER))).body).toMatchObject({ action: 'ask', result: 'baseline-taken' });
    expect(sent.length).toBe(cards);
  });

  it('a restored baseline can be edited again once 15 minutes have passed', async () => {
    const OTHER = lines.map((l, i) => (i === 50 ? `${l} Different.` : l)).join('\n');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-06T12:00:00Z'));
    await evaluate(call()); await approveLatest();
    expect((await evaluate(call())).body.trust.verdict).toBe('proceed-once');
    // The edit was reverted by someone: the description reads OLD again.
    vi.setSystemTime(new Date('2026-12-06T12:10:00Z'));
    expect((await evaluate(call(OTHER))).body).toMatchObject({ action: 'ask', result: 'baseline-taken' });
    vi.setSystemTime(new Date('2026-12-06T12:16:00Z'));
    const cards = sent.length;
    expect((await evaluate(call(OTHER))).body).toMatchObject({ action: 'ask', requestId: expect.any(String) });
    expect(sent.length).toBe(cards + 1);
    await approveLatest();
    expect((await evaluate(call(OTHER))).body.trust.verdict).toBe('proceed-once');
  });

  it('a body that already reads as asked is no-change, with no card', async () => {
    live = at(NEW);
    const r = await evaluate(call());
    expect(r.body).toMatchObject({ action: 'ask', result: 'no-change' });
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
    readDelayMs = PR_READ_BUDGET_FORWARDED_MS + 200;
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
    const later = new PrDescriptionReadback({ store: runtime.store, holdsLease: () => true, read: async () => { reads++; return live; }, raiseAttention: async () => {}, postToCaller: async () => true, now: () => Date.now() + 20 * 60_000 });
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

  it('a failed read uses nothing and proposes nothing: baseline-unreadable', async () => {
    await evaluate(call()); await approveLatest();
    live = { ok: false, why: 'failed' };
    const before = sent.length;
    const retry = await evaluate(call());
    expect(retry.body).toMatchObject({ action: 'ask', result: 'baseline-unreadable' });
    expect(retry.body.reason).toContain(BASELINE_UNREADABLE_TRY_AGAIN);
    expect(sent.length).toBe(before);
    live = at(OLD);
    expect((await evaluate(call())).body.trust.verdict).toBe('proceed-once');
  });

  it('names the credential when the server cannot read the repository', async () => {
    for (const why of ['no-credential', 'no-access'] as const) {
      live = { ok: false, why };
      const r = await evaluate(call());
      expect(r.body).toMatchObject({ action: 'ask', result: 'baseline-unreadable' });
      expect(r.body.reason).toContain(BASELINE_UNREADABLE_NO_ACCESS);
    }
    expect(runtime.store.openRequests()).toEqual([]);
  });

  it('refuses a change too large to show whole: too-large-change, saying how much fit', async () => {
    const r = await evaluate(call(lines.map((l) => `${l} (all rewritten)`).join('\n')));
    expect(r.body).toMatchObject({ action: 'ask', result: 'too-large-change' });
    expect(r.body.reason).toMatch(/With no context lines, \d+ of the 120 diff entries fit/);
    expect(runtime.store.openRequests()).toEqual([]);
  });

  it('keeps today\'s too-large for any other shape, and while the switch is off, with no read', async () => {
    expect((await evaluate(call(NEW, { title: 'Also a title' }))).body).toMatchObject({ action: 'ask', result: 'too-large' });
    cardOn = false;
    expect((await evaluate(call())).body).toMatchObject({ action: 'ask', result: 'too-large' });
    expect(budgets).toEqual([]);
  });

  it('a non-holder reads nothing and writes nothing', async () => {
    holds = false;
    const r = await evaluate(call());
    expect(r.body.trust).toEqual({ verdict: 'ask', why: 'holder-unreachable' });
    expect(budgets).toEqual([]);
    expect(records()).toEqual([]);
  });

  it('gives the read 5 s here and 3.5 s on a forwarded call', async () => {
    await evaluate(call());
    expect(budgets[0]).toBeLessThanOrEqual(PR_READ_BUDGET_LOCAL_MS);
    expect(budgets[0]).toBeGreaterThan(PR_READ_BUDGET_LOCAL_MS - 2000);
    budgets = [];
    await evaluate(call(), { forwarded: true });
    expect(budgets[0]).toBeLessThanOrEqual(PR_READ_BUDGET_FORWARDED_MS);
  });

  it('a small edit keeps the one-action card and gets a readback target before its dispatch', async () => {
    const small = { repository_full_name: 'JKHeadley/instar', pr_number: 12, body: 'Short new description.' };
    expect((await evaluate(small)).body.action).toBe('ask');
    await approveLatest('Do this once');
    expect((await evaluate(small)).body.trust.verdict).toBe('proceed-once');
    expect(budgets).toEqual([]);
    const types = records().map((r) => r.recordType);
    expect(types.indexOf('pr-description-target')).toBeLessThan(types.lastIndexOf('dispatch'));
    expect(runtime.store.pendingDescriptionReadbacks()).toEqual([expect.objectContaining({ oldBodySha: null, newBodySha: bodySha('Short new description.'), caller: 'echo-caller' })]);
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

  it('closes a readback result through the resolve route, with a reason and the closing session', async () => {
    await evaluate(call()); await approveLatest();
    await evaluate(call());
    const [res] = records().filter((r) => r.recordType === 'pr-description-resolution');
    await runtime.store.write('pr-description-readback', { approvalId: res.approvalId, prNumber: 12, repository: 'JKHeadley/instar', result: 'mismatch', observedSha: 'f'.repeat(64) }, `tj:pr-description-readback:${res.approvalId}`);
    const resolve = (b: Record<string, unknown>) => request(app).post(`/github/pr-description/readback/${res.approvalId}/resolve`).set('Authorization', `Bearer ${AUTH}`).send(b);
    expect((await resolve({ reason: 'superseded-by-person' })).status).toBe(400);
    expect((await resolve({ reason: 'superseded-by-person', closedBy: 'echo-caller' })).status).toBe(200);
    expect(runtime.store.closure(res.approvalId)).toMatchObject({ reason: 'superseded-by-person', closedBy: 'echo-caller' });
    expect((await resolve({ reason: 'no-longer-wanted', closedBy: 'echo-caller' })).status).toBe(409);
  });

  it('a forwarded close whose holder reply cannot be read reports unknown, never "nothing was closed"', async () => {
    const holder = express();
    holder.post('/github/pr-description/readback/:id/resolve', (_req, res) => { res.status(200).type('text/html').send('<html>proxy page</html>'); });
    const server = await new Promise<import('node:http').Server>((resolve) => { const s2 = holder.listen(0, '127.0.0.1', () => resolve(s2)); });
    try {
      routerUrl = `http://127.0.0.1:${(server.address() as import('node:net').AddressInfo).port}`;
      holds = false;
      const r = await request(app).post('/github/pr-description/readback/some-approval/resolve').set('Authorization', `Bearer ${AUTH}`).send({ reason: 'no-longer-wanted', closedBy: 'echo-caller' });
      expect(r.status).toBe(502);
      expect(r.body).toMatchObject({ error: 'holder-reply-unreadable', outcome: 'unknown' });
      expect(r.body.detail).not.toContain('nothing was closed');
    } finally { await new Promise((res) => server.close(res)); }
  });
});
