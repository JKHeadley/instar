// safe-fs-allow: test file — tmp state dirs via mkdtemp/rm only.
/**
 * Integration (docs/specs/access-evidence-observe.md §3, §4, Testing): the access-evidence
 * routes and checkpoint observations through the REAL createRoutes router.
 *
 *  - the four routes: write (201 / refusals counted), merged read, revoke, observation summary;
 *  - every POST /operations/evaluate exit (revival block, trust-unavailable block, trust proceed,
 *    holder proxy, trust ask, trust refused, legacy evaluate, a thrown error) produces exactly ONE
 *    attempt row, and the decision is byte-identical with the feature on and off (only the
 *    informational `accessEvidence` field differs); a request forwarded from a peer writes none;
 *  - the outbound review (POST /telegram/reply) and the agent-send routes (/messages/send,
 *    /threadline/relay-send) each write one observation without changing their answer;
 *  - the pool summary with one peer up and one peer down (listed `unavailable`);
 *  - with the feature off every route answers 503 access-evidence-off.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createRoutes, TRUST_ADMISSION_FORWARDED_HEADER, type RouteContext } from '../../src/server/routes.js';
import { ExternalOperationGate, AUTONOMY_PROFILES } from '../../src/core/ExternalOperationGate.js';
import { MessagingToneGate } from '../../src/core/MessagingToneGate.js';
import { HybridLogicalClock } from '../../src/core/HybridLogicalClock.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ACCESS_EVIDENCE_ALL_OWNERS, wireAccessEvidence, type AccessEvidenceRuntime } from '../../src/core/accessEvidenceWiring.js';
import { accessObservationLogDir } from '../../src/core/AccessEvidenceObserver.js';
import type { IntelligenceProvider } from '../../src/core/types.js';

const OP = 'tests/integration/access-evidence-routes.test.ts';
const AUTH = 'ae-routes-token';
const NOW = Date.parse('2026-11-28T12:00:00.000Z');
const FP = 'ab'.repeat(16);

interface Ctl {
  revival: boolean;
  legacyImported: boolean;
  trust: null | { verdict: string; why: string; level?: string };
  ask: null | { status: string; requestId: string };
  throwGate: boolean;
  holderUrl: string | null;
  toneReply: { pass: boolean; rule: string; issue: string; suggestion: string };
}
const freshCtl = (): Ctl => ({ revival: false, legacyImported: false, trust: null, ask: null, throwGate: false, holderUrl: null, toneReply: { pass: true, rule: '', issue: '', suggestion: '' } });

const dirs: string[] = [];
const runtimes: AccessEvidenceRuntime[] = [];
const servers: Array<{ close: () => void }> = [];

function makeApp(opts: { accessOn: boolean; ctl: Ctl; machineId?: string; peers?: () => Array<{ machineId: string; url: string; kind: 'lan' }> }) {
  const machineId = opts.machineId ?? 'm_local';
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-routes-'));
  dirs.push(root);
  const stateDir = path.join(root, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  const ctl = opts.ctl;
  class TestGate extends ExternalOperationGate {
    override async evaluate(input: Parameters<ExternalOperationGate['evaluate']>[0]) {
      if (ctl.throwGate) throw new Error('gate exploded');
      return super.evaluate(input);
    }
  }
  const gate = new TestGate({ stateDir, autonomyDefaults: AUTONOMY_PROFILES.collaborative, services: {}, readOnlyServices: [] });
  const provider = { evaluate: vi.fn(async () => JSON.stringify(ctl.toneReply)) } as unknown as IntelligenceProvider;
  let runtime: AccessEvidenceRuntime | null = null;
  if (opts.accessOn) {
    runtime = wireAccessEvidence({
      config: { developmentAgent: true },
      stateDir,
      machineId,
      clock: new HybridLogicalClock({ node: machineId, now: () => Date.now() }),
      accounts: { profileAccounts: () => [], poolAccountIds: () => ['acct-1'] },
      intelligence: null,
    });
    runtimes.push(runtime!);
  }
  const sent: string[] = [];
  const config = { projectName: 'echo', projectDir: root, stateDir, port: 0, authToken: AUTH, sessions: {}, scheduler: {} } as Record<string, unknown>;
  const ctx = {
    config,
    sessionManager: { listRunningSessions: () => [], clearInjectionTracker: () => {}, getCachedRunningSessions: () => ({ sessions: [] }) },
    state: { getJobState: () => null, getSession: () => null, queryEvents: () => [], get: () => null },
    telegram: {
      isPolling: false, onTopicMessage: () => {}, logInboundMessage: () => {}, dispatchAgentMessageHook: async () => false,
      isAuthorizedSender: () => true, getOwnerUserId: () => 1, getChatId: () => '-100', getLifelineTopicId: () => 3,
      getTopicForSession: (s: string) => (s === 'sess-7' ? 7 : null),
      sendToTopic: async (topicId: number, text: string) => { sent.push(text); return { messageId: sent.length, topicId }; },
    },
    commitmentTracker: {
      getActive: () => (ctl.revival ? [{ id: 'CMT-1', topicId: 7, revivalMode: 'status-only-until-revalidated' }] : []),
    },
    messagingToneGate: new MessagingToneGate(provider),
    messageRouter: {
      forceLocalSender: (f: unknown) => f,
      send: async () => ({ messageId: 'msg-agent-1', phase: 'sent' }),
    },
    threadlineRelayClient: {
      connectionState: 'connected', banSuspected: false,
      resolveAgent: async () => FP,
      sendAuto: () => {},
      sendAutoWithThread: (_id: string, _msg: string, thread: string | undefined, msgId: string) => ({ messageId: msgId, threadId: thread ?? 'thread-1' }),
      awaitRelayAck: async () => ({ status: 'delivered' }),
    },
    operationGate: gate,
    resolveRouterUrl: () => ctl.holderUrl,
    resolvePeerUrls: opts.peers ?? (() => []),
    accessEvidence: () => (runtime ? { store: runtime.store, observer: runtime.observer, machineId, owner: () => ACCESS_EVIDENCE_ALL_OWNERS } : null),
    startTime: new Date(),
  } as Record<string, unknown>;
  Object.defineProperty(ctx, 'trustAccountPath', {
    get: () => (ctl.trust ? { admit: async () => ({ decision: ctl.trust, ask: ctl.ask }), bindDevices: () => {}, deviceListing: () => [] } : undefined),
  });
  Object.defineProperty(config, 'trustJourney', { get: () => (ctl.legacyImported ? { legacyImportedAt: '2026-11-01T00:00:00Z' } : undefined), enumerable: false });
  const app = express();
  app.use(express.json());
  app.use('/', createRoutes(ctx as unknown as RouteContext));
  return { app, runtime, stateDir, sent };
}

function attempts(stateDir: string): Array<Record<string, unknown>> {
  const dir = accessObservationLogDir(stateDir);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')).flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean))
    .map((l) => JSON.parse(l) as Record<string, unknown>).filter((r) => r.kind === 'attempt');
}

const auth = { Authorization: `Bearer ${AUTH}` };
const RECORD = {
  accountRef: { poolAccountId: 'acct-1' },
  service: 'acme',
  operation: 'rename-app',
  resourceScope: 'app:portal',
  evidenceKind: 'capability-check',
  outcome: 'available',
  toolResultRef: 'transcript:sess-1/toolu_01abc',
};
const EVAL = { service: 'acme', mutability: 'modify', reversibility: 'reversible', description: 'rename app on acme', itemCount: 1 };
const TOOL = { tool_name: 'mcp__acme__rename_app', tool_input: { name: 'portal' } };

beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(NOW); });
afterAll(() => {
  vi.useRealTimers();
  for (const r of runtimes) r.stop();
  for (const s of servers) s.close();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: OP });
});

describe('the four routes', () => {
  it('write → read → revoke, with refusals counted in the summary', async () => {
    const { app } = makeApp({ accessOn: true, ctl: freshCtl() });
    const w = await request(app).post('/access-evidence').set(auth).set('X-Instar-Session', 'sess-1').send(RECORD);
    expect(w.status).toBe(201);
    expect(w.body.record).toMatchObject({ service: 'acme', verification: 'claimed', origin: 'local', authority: 'local' });
    expect(w.body.freshness).toBe('fresh');
    expect(typeof w.body.replication).toBe('string');
    const id = w.body.record.id as string;

    const r = await request(app).get('/access-evidence?service=acme').set(auth);
    expect(r.status).toBe(200);
    expect(r.body.records.map((x: { id: string }) => x.id)).toEqual([id]);

    const bad = await request(app).post('/access-evidence').set(auth).send({ ...RECORD, accountRef: { poolAccountId: 'invented' } });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe('unknown-account');

    const rv = await request(app).post(`/access-evidence/${id}/revoke`).set(auth).send({ reason: 'the vendor removed the permission' });
    expect(rv.status).toBe(201);
    expect(rv.body.freshness).toBe('revoked');
    const again = await request(app).post(`/access-evidence/${id}/revoke`).set(auth).send({ reason: 'twice' });
    expect(again.status).toBe(409);

    const s = await request(app).get('/access-evidence/observations/summary').set(auth);
    expect(s.status).toBe(200);
    expect(s.body.schema).toBe(1);
    expect(s.body.counters.evidenceWriteRefusals).toMatchObject({ 'unknown-account': 1, 'already-revoked': 1 });
    expect(s.body.evidenceStore.liveRecords + s.body.evidenceStore.tombstones).toBeGreaterThan(0);
  });

  it('every route answers 503 access-evidence-off when the feature is off', async () => {
    const { app } = makeApp({ accessOn: false, ctl: freshCtl() });
    for (const call of [
      request(app).post('/access-evidence').set(auth).send(RECORD),
      request(app).get('/access-evidence').set(auth),
      request(app).post('/access-evidence/0123456789abcdef01234567/revoke').set(auth).send({ reason: 'x' }),
      request(app).get('/access-evidence/observations/summary?scope=pool').set(auth),
    ]) {
      const res = await call;
      expect(res.status).toBe(503);
      expect(res.body).toEqual({ error: 'access-evidence-off' });
    }
  });
});

describe('POST /operations/evaluate — every exit observed once, decisions byte-identical', () => {
  let holderUrl = '';
  beforeAll(async () => {
    const holder = express();
    holder.use(express.json());
    holder.post('/operations/evaluate', (_req, res) => { res.json({ action: 'proceed', reason: 'admitted by the holder', accessEvidence: { service: 'bogus', freshCount: 99, records: [] } }); });
    await new Promise<void>((resolve) => {
      const srv = holder.listen(0, () => { holderUrl = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`; resolve(); });
      servers.push(srv);
    });
  });

  const SCENARIOS: Array<{ name: string; set: (c: Ctl) => void; body: Record<string, unknown>; status?: number; proxied?: boolean }> = [
    { name: 'revival block', set: (c) => { c.revival = true; }, body: { ...EVAL, sessionName: 'sess-7' } },
    { name: 'trust settings unavailable', set: (c) => { c.legacyImported = true; }, body: { ...EVAL, ...TOOL } },
    { name: 'trust proceed', set: (c) => { c.trust = { verdict: 'proceed', why: 'grant', level: 'log' }; }, body: { ...EVAL, ...TOOL } },
    { name: 'holder proxy', set: (c) => { c.trust = { verdict: 'ask', why: 'holder-unreachable' }; c.holderUrl = holderUrl; }, body: { ...EVAL, ...TOOL }, proxied: true },
    { name: 'trust ask', set: (c) => { c.trust = { verdict: 'ask', why: 'no-grant' }; c.ask = { status: 'sent', requestId: 'req-1' }; }, body: { ...EVAL, ...TOOL } },
    { name: 'trust refused', set: (c) => { c.trust = { verdict: 'refused', why: 'blocked' }; }, body: { ...EVAL, ...TOOL } },
    { name: 'legacy evaluate', set: () => undefined, body: EVAL },
    { name: 'thrown error', set: (c) => { c.throwGate = true; }, body: EVAL, status: 500 },
  ];

  it.each(SCENARIOS)('$name', async ({ set, body, status, proxied }) => {
    const offCtl = freshCtl(); set(offCtl);
    const onCtl = freshCtl(); set(onCtl);
    const off = makeApp({ accessOn: false, ctl: offCtl });
    const on = makeApp({ accessOn: true, ctl: onCtl });
    expect((await request(on.app).post('/access-evidence').set(auth).send(RECORD)).status).toBe(201);

    const offRes = await request(off.app).post('/operations/evaluate').set(auth).set('X-Instar-Session', 'sess-1').send(body);
    const onRes = await request(on.app).post('/operations/evaluate').set(auth).set('X-Instar-Session', 'sess-1').send(body);
    expect(offRes.status).toBe(status ?? 200);
    expect(onRes.status).toBe(offRes.status);

    // The decision object is byte-identical; only the informational field is added.
    const { accessEvidence, ...decision } = onRes.body as Record<string, unknown>;
    const { accessEvidence: offField, ...offDecision } = offRes.body as Record<string, unknown>;
    expect(JSON.stringify(decision)).toBe(JSON.stringify(offDecision));
    if (proxied) expect(offField).toEqual({ service: 'bogus', freshCount: 99, records: [] }); // today's spread, unchanged when off
    else expect(offField).toBeUndefined();
    if (offRes.status === 200) {
      // The receiving machine's field replaces any the holder sent.
      expect(accessEvidence).toMatchObject({ service: 'acme', freshCount: 1, informational: true });
    } else {
      expect(accessEvidence).toBeUndefined();
    }

    const rows = attempts(on.stateDir);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ decisionPoint: 'gate', route: '/operations/evaluate', service: 'acme' });
    expect(rows[0].verdict).toBe(offRes.status === 200 ? offRes.body.action : 'error');
    if (proxied) expect(rows[0].proxiedTo).toBeTruthy();
    expect(attempts(off.stateDir)).toHaveLength(0);
  });

  it('a request forwarded from a peer is not observed again, and still carries the field', async () => {
    const ctl = freshCtl(); ctl.trust = { verdict: 'proceed', why: 'grant', level: 'log' };
    const on = makeApp({ accessOn: true, ctl });
    const res = await request(on.app).post('/operations/evaluate').set(auth).set(TRUST_ADMISSION_FORWARDED_HEADER, '1').send({ ...EVAL, ...TOOL });
    expect(res.status).toBe(200);
    expect(res.body.action).toBe('proceed');
    expect(res.body.accessEvidence).toMatchObject({ service: 'acme', freshCount: 0 });
    expect(attempts(on.stateDir)).toHaveLength(0);
  });

  it('a send tool is observed as gate-send', async () => {
    const ctl = freshCtl(); ctl.trust = { verdict: 'proceed', why: 'grant', level: 'log' };
    const on = makeApp({ accessOn: true, ctl });
    await request(on.app).post('/operations/evaluate').set(auth)
      .send({ ...EVAL, mutability: 'write', tool_name: 'mcp__acme__send_email', tool_input: { to: 'support@acme.test', body: 'Please rename our app.' } });
    const rows = attempts(on.stateDir);
    expect(rows).toHaveLength(1);
    expect(rows[0].decisionPoint).toBe('gate-send');
    await on.runtime!.observer.whenIdle();
  });
});

describe('outbound review and agent-send observations', () => {
  it('POST /telegram/reply: one outbound row with actionRef, requestKind and B17; verdict unchanged', async () => {
    const ctl = freshCtl();
    ctl.toneReply = { pass: false, rule: 'B17_FALSE_BLOCKER', issue: 'asks support to do what the agent can', suggestion: 'do it yourself' };
    const on = makeApp({ accessOn: true, ctl });
    const off = makeApp({ accessOn: false, ctl });
    const id = (await request(on.app).post('/access-evidence').set(auth).send(RECORD)).body.record.id as string;
    const body = { text: 'Could your support team rename our app to Portal?', metadata: { actionRef: id, requestKind: 'delegated-ask' } };
    const offRes = await request(off.app).post('/telegram/reply/141469').set(auth).send(body);
    const onRes = await request(on.app).post('/telegram/reply/141469').set(auth).send(body);
    expect(onRes.status).toBe(offRes.status);
    const { accessEvidence, ...verdict } = onRes.body as Record<string, unknown>;
    // Per-review values (timing, the review's own id and the text that quotes it) differ run to run.
    const stable = (b: Record<string, unknown>) => {
      const { latencyMs: _l, decisionRef: _d, howToProceed: _h, ...rest } = b;
      return rest;
    };
    expect(stable(verdict)).toEqual(stable(offRes.body as Record<string, unknown>));
    expect(accessEvidence).toMatchObject({ service: 'acme', freshCount: 1 });
    const rows = attempts(on.stateDir).filter((r) => r.decisionPoint === 'outbound');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ route: 'telegram', conversationKey: '141469', requestKind: 'delegated-ask', actionRefId: id });
    if (onRes.status === 422) expect(rows[0].b17Cited).toBe(true);
    await on.runtime!.observer.whenIdle();
  });

  it('POST /telegram/reply: a passing send is observed once and still delivered', async () => {
    const on = makeApp({ accessOn: true, ctl: freshCtl() });
    const res = await request(on.app).post('/telegram/reply/141470').set(auth).send({ text: 'Merged the fix; the page is live.' });
    expect(res.status).toBe(200);
    expect(on.sent).toHaveLength(1);
    expect(res.body).toHaveProperty('accessEvidence', null);
    const rows = attempts(on.stateDir).filter((r) => r.decisionPoint === 'outbound');
    expect(rows).toHaveLength(1);
    expect(rows[0].verdict).toBe('pass');
    await on.runtime!.observer.whenIdle();
  });

  it('POST /messages/send: one agent-send row (verdict none, message id kept), answer unchanged but for the field', async () => {
    const on = makeApp({ accessOn: true, ctl: freshCtl() });
    const off = makeApp({ accessOn: false, ctl: freshCtl() });
    const msg = { from: { agent: 'echo', session: 'sess-1', machine: 'local' }, to: { agent: 'echo', session: 'best', machine: 'local' }, type: 'request', priority: 'medium', subject: 'help', body: 'Please ask the vendor to rename the app.', requestKind: 'delegated-ask' };
    const offRes = await request(off.app).post('/messages/send').set(auth).send(msg);
    const onRes = await request(on.app).post('/messages/send').set(auth).set('X-Instar-Session', 'sess-1').send(msg);
    expect(onRes.status).toBe(201);
    expect(offRes.status).toBe(201);
    const { accessEvidence, ...rest } = onRes.body as Record<string, unknown>;
    expect(rest).toEqual(offRes.body);
    expect(accessEvidence).toBeNull();
    expect(offRes.body).not.toHaveProperty('accessEvidence');
    const rows = attempts(on.stateDir);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ decisionPoint: 'agent-send', route: '/messages/send', verdict: 'none', idempotencyKey: 'msg-agent-1', requestKind: 'delegated-ask', conversationKey: 'sess-1' });
    await on.runtime!.observer.whenIdle();
  });

  it('POST /threadline/relay-send: one agent-send row on a sent message; a refused send writes none', async () => {
    const on = makeApp({ accessOn: true, ctl: freshCtl() });
    const refused = await request(on.app).post('/threadline/relay-send').set(auth).send({ targetAgent: FP });
    expect(refused.status).toBe(400);
    expect(refused.body).not.toHaveProperty('accessEvidence');
    expect(attempts(on.stateDir)).toHaveLength(0);

    const res = await request(on.app).post('/threadline/relay-send').set(auth)
      .send({ targetAgent: FP, message: 'Could you rename the app for us?', threadId: 'thread-9', requestKind: 'delegated-ask' });
    const rows = attempts(on.stateDir);
    if (res.status < 400) {
      expect(res.body).toHaveProperty('accessEvidence');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ decisionPoint: 'agent-send', route: '/threadline/relay-send', verdict: 'none', conversationKey: 'thread-9', requestKind: 'delegated-ask' });
    } else {
      expect(rows).toHaveLength(0);
    }
    await on.runtime!.observer.whenIdle();
  });
});

describe('GET /access-evidence/observations/summary?scope=pool', () => {
  it('merges a live peer, lists a down peer as unavailable, and passes rows=1 through capped', async () => {
    const peer = makeApp({ accessOn: true, ctl: freshCtl(), machineId: 'm_peer' });
    await request(peer.app).post('/operations/evaluate').set(auth).send(EVAL);
    await request(peer.app).post('/operations/evaluate').set(auth).send(EVAL);
    const peerUrl = await new Promise<string>((resolve) => {
      const srv = peer.app.listen(0, () => resolve(`http://127.0.0.1:${(srv.address() as AddressInfo).port}`));
      servers.push(srv);
    });
    const deadUrl = await new Promise<string>((resolve) => {
      const srv = express().listen(0, () => { const u = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`; srv.close(); resolve(u); });
    });
    const local = makeApp({
      accessOn: true, ctl: freshCtl(),
      peers: () => [{ machineId: 'm_peer', url: peerUrl, kind: 'lan' }, { machineId: 'm_down', url: deadUrl, kind: 'lan' }],
    });
    await request(local.app).post('/operations/evaluate').set(auth).send(EVAL);

    const res = await request(local.app).get('/access-evidence/observations/summary?scope=pool&rows=1').set(auth);
    expect(res.status).toBe(200);
    expect(res.body.scope).toBe('pool');
    expect(res.body.rawAttempts.total).toBe(3);
    expect(res.body.rawAttempts.byDecisionPoint.gate.denominator).toBe(3);
    expect(res.body.unavailable.map((u: { machineId: string }) => u.machineId)).toEqual(['m_down']);
    expect(Array.isArray(res.body.rows)).toBe(true);
    expect(res.body.rows.length).toBeLessThanOrEqual(500 * 2);
    expect(res.body.rows.length).toBe(3);
  });
});
