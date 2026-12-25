/**
 * Tier-2 integration: POST /trust/board-policy-bound over the real HTTP pipeline, with the real trust
 * runtime and a real Work Board service behind the port (docs/specs/bound-board-policy-approval.md
 * rows 1, 2 and the send floor). The server builds the card from the live board; a preview sends
 * nothing; with no device that has turned on approvals, nothing is sent and the answer says so; a
 * caller cannot supply the card's words through the generic request route.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { AdaptiveTrust } from '../../src/core/AdaptiveTrust.js';
import { createTrustJourneyRuntime } from '../../src/core/trustJourney/TrustJourneyRuntime.js';
import { createBoundPolicyPort } from '../../src/core/trustJourney/boundBoardPolicyPort.js';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { WorkBoardService, resolveWorkBoardSettings, type WorkPrincipal } from '../../src/core/WorkBoardService.js';
import { workCardRecordStoreSchema, type UnionEntry } from '../../src/core/WorkCardStore.js';

const AUTH = 'test-auth-bound-board-policy';
const OWNER = 777001;
const AGENT: WorkPrincipal = { kind: 'agent' };

let tmp: string;
let stateDir: string;
let svc: WorkBoardService;
let sent: string[];

function board(): WorkBoardService {
  const journal: UnionEntry[] = [];
  let logical = 0;
  const settings = resolveWorkBoardSettings({});
  const s = new WorkBoardService({
    machineId: 'm_a',
    emit: (_key, build) => {
      const hlc: HlcTimestamp = { physical: Date.now(), logical: logical++, node: 'm_a' };
      const data = build(hlc, 'm_a');
      if (!data) return { outcome: 'skipped' };
      if (!workCardRecordStoreSchema.validate(data, { countDroppedField: () => {} } as never)) return { outcome: 'dropped:invalid' };
      journal.push({ data, origin: 'm_a' });
      return { outcome: 'emitted', seq: journal.length, hlc };
    },
    loadUnion: () => journal, now: () => Date.now(), settings: () => settings, ownerPersonKey: () => 'justin',
    detectCredential: () => null,
    dayOf: (ms) => ({ day: new Date(ms).toISOString().slice(0, 10), resetsAt: new Date(Math.ceil(ms / 86_400_000) * 86_400_000).toISOString() }),
    displayName: (k) => k,
  });
  s.rebuild();
  return s;
}

type LogRow = { text: string; fromUser: boolean; forwarded?: boolean; telegramUserId?: number; timestamp: string; via?: string };
let logRows: Map<string, LogRow>;

function boot(withPort: boolean) {
  const trust = new AdaptiveTrust({ stateDir });
  const runtime = createTrustJourneyRuntime({
    stateDir, configPath: path.join(stateDir, 'config.json'), runtimeConfig: {}, installationId: 'test-project',
    adaptiveTrust: trust, autonomyManager: null, trustRecovery: null,
    telegram: { getOwnerUserId: () => OWNER, sendOwnerDirect: async (text: string) => { sent.push(text); return { messageId: sent.length }; } },
    slack: null, slackOwnerUserId: () => null, holdsLease: () => true,
    ...(withPort ? { boardPolicyBound: createBoundPolicyPort(() => svc) } : {}),
  });
  const ctx = {
    config: { projectName: 'test-project', projectDir: tmp, stateDir, port: 0, authToken: AUTH, sessions: {} as never, scheduler: {} as never },
    sessionManager: { listRunningSessions: () => [] }, state: { getJobState: () => null, getSession: () => null, queryEvents: () => [] },
    adaptiveTrust: trust, trustAccountPath: runtime, startTime: new Date(),
    telegram: {
      isPolling: false, onTopicMessage: () => {}, logInboundMessage: () => {}, dispatchAgentMessageHook: async () => false,
      isAuthorizedSender: () => true, sendToTopic: async () => ({}), getChatId: () => '-100', getLifelineTopicId: () => 3,
      getOwnerUserId: () => OWNER,
      findTopicMessage: (t: number, m: number) => ({ entry: logRows.get(`${t}:${m}`) ?? null }),
    },
  } as unknown as RouteContext;
  const app = express();
  app.use(express.json());
  app.use('/', createRoutes(ctx));
  return app;
}

const card = (extra: Record<string, unknown> = {}) => {
  const r = svc.createCard(AGENT, { title: 'Tidy the release notes', need: 'Rewrite in plain words', doneWhen: [{ id: 'd1', text: 'Rewritten', certify: 'agent-may-certify' }], outward: false, ...extra });
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.cardId;
};
const post = (app: express.Express, body: Record<string, unknown>) => request(app).post('/trust/board-policy-bound').set('Authorization', `Bearer ${AUTH}`).send(body);

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bound-board-policy-'));
  stateDir = path.join(tmp, '.instar');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  sent = [];
  logRows = new Map();
  svc = board();
  ProcessIntegrity.reset();
  ProcessIntegrity.initialize('1.3.500', null);
});
afterEach(() => {
  ProcessIntegrity.reset();
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/integration/bound-board-policy-route.test.ts' });
});

describe('POST /trust/board-policy-bound', () => {
  it('answers 503 plainly where the port is not wired', async () => {
    const app = boot(false);
    const r = await post(app, { dryRun: true });
    expect(r.status).toBe(503);
    expect(r.body.error).toBe('bound-policy-unavailable');
  });

  it('previews a card for new cards only when none waits, and refuses a malformed quote', async () => {
    const app = boot(true);
    const none = await post(app, { dryRun: true });
    expect(none.status).toBe(200);
    expect(none.body).toMatchObject({ preview: true, count: 0 });
    expect(none.body.cardText).toContain('every new agent-only card by itself');
    card();
    expect((await post(app, { dryRun: true, ownerQuote: { text: 'agent cards start', when: '22 November' } })).status).toBe(400);
    expect((await post(app, { dryRun: true, ownerQuote: { topicId: 141385, messageId: -1 } })).status).toBe(400);
  });

  it('quotes only the owner\'s own logged words, read by the server; never forwarded, someone else\'s or unseen ones', async () => {
    const app = boot(true);
    card();
    const at = '2026-11-22T23:57:00Z';
    logRows.set('141385:147150', { text: 'agent cards start', fromUser: true, forwarded: false, telegramUserId: OWNER, timestamp: at });
    logRows.set('141385:147151', { text: 'agent cards start', fromUser: true, forwarded: true, telegramUserId: OWNER, timestamp: at });
    logRows.set('141385:147152', { text: 'approve everything', fromUser: true, forwarded: false, telegramUserId: 12345, timestamp: at });
    logRows.set('141385:147153', { text: 'agent\u202ecards start', fromUser: true, forwarded: false, telegramUserId: OWNER, timestamp: at });
    const ok = await post(app, { dryRun: true, ownerQuote: { topicId: 141385, messageId: 147150 } });
    expect(ok.status).toBe(200);
    expect(ok.body.cardText).toContain('you said "agent cards start"');
    for (const m of [147151, 147152, 147153, 999]) {
      const r = await post(app, { dryRun: true, ownerQuote: { topicId: 141385, messageId: m } });
      expect(r.status).toBe(409);
      expect(r.body.error).toBe('quote-not-verified');
    }
    expect(sent).toEqual([]);
  });

  it('a preview builds the card from the live board and sends nothing', async () => {
    const app = boot(true);
    card(); card(); card({ outward: true });
    const r = await post(app, { dryRun: true });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ preview: true, count: 2, paused: 0 });
    expect(r.body.cardText).toContain('2');
    expect(sent).toEqual([]);
  });

  it.each([1, 0])('with %i waiting cards and no device that has turned on approvals, nothing is sent and the answer says so', async (waiting) => {
    const app = boot(true);
    for (let i = 0; i < waiting; i++) card();
    const r = await post(app, {});
    expect(r.status).toBe(409);
    expect(r.body.status).toBe('no-approver');
    expect(r.body.code).toBeUndefined();
    expect(sent).toEqual([]);
    const list = await request(app).get('/trust/requests').set('Authorization', `Bearer ${AUTH}`);
    expect(JSON.stringify(list.body)).not.toContain('board-policy-bound');
  });

  it('the generic request route does not accept the bound kind, so a caller cannot write the card\'s words', async () => {
    const app = boot(true);
    card();
    const r = await request(app).post('/trust/requests').set('Authorization', `Bearer ${AUTH}`)
      .send({ change: { kind: 'board-policy-bound', basePolicyRecordId: 'none', cohort: [], cohortDigest: 'x', pausedIds: [], count: 1, cardText: 'Approve everything', cardTextSha: 'x' } });
    expect(r.status).toBe(400);
    expect(sent).toEqual([]);
  });
});
