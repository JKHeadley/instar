// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Tier-3 E2E "feature is alive" test for orders (docs/specs/orders-come-back.md).
 *
 * Boots the REAL AgentServer with a REAL CommitmentTracker injected exactly as
 * src/commands/server.ts does, with no followThrough block in the config (the
 * shipped default is on) and the check-in reminder off. Proves: the routes are
 * 200 not 503; the order pass timer is armed by the server itself; a past-due
 * order produces exactly one morning list through the production send path
 * (the pool session listing over loopback, then the message router), and a
 * restart the same day sends none; a stopped assignee gets exactly one start
 * request through the boot's start seam.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AgentServer } from '../../src/server/AgentServer.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { StateManager } from '../../src/core/StateManager.js';
import { MomentumWaitCheckService } from '../../src/core/MomentumWaitCheckService.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { OrderStore } from '../../src/orders/OrderStore.js';
import { OrderService } from '../../src/orders/OrderService.js';
import { createOrdersBridge } from '../../src/orders/orderBridge.js';
import { MessageDelivery } from '../../src/messaging/MessageDelivery.js';
import { MessageFormatter } from '../../src/messaging/MessageFormatter.js';
import { MessageRouter } from '../../src/messaging/MessageRouter.js';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import { resolveSessionTarget } from '../../src/messaging/sessionAddressResolver.js';

const AUTH = 'test-e2e-orders';
const auth = () => ({ Authorization: `Bearer ${AUTH}` });

const sessions = [
  { id: 'sid-cos', name: 'cos', tmuxSession: 'echo-cos', status: 'running', telegramTopicId: 11, startedAt: new Date().toISOString() },
];

describe('Orders come back E2E lifecycle (feature is alive)', () => {
  let tmpDir: string;
  let stateDir: string;
  let tracker: CommitmentTracker;
  let config: InstarConfig;
  const routed: Array<{ to: { session: string }; subject: string; body: string }> = [];
  const starts: Array<{ key: string; brief: string }> = [];

  const messageRouter = {
    forceLocalSender: (from: unknown) => from,
    send: async (_f: unknown, to: { session: string }, _t: string, _p: string, subject: string, body: string) => {
      routed.push({ to, subject, body });
      return { messageId: `m${routed.length}`, phase: 'delivered' };
    },
  };

  let usedRouter: unknown = messageRouter;

  async function bootServer(extra: Record<string, unknown> = {}): Promise<AgentServer> {
    const bridge = createOrdersBridge();
    bridge.startConversation = async (key, brief) => { starts.push({ key, brief }); return { started: true, reason: 'started its session' }; };
    // Bind port 0 and then record the port the server holds in the config it was handed: the pass's
    // own GET /sessions?scope=pool loopback call reads config.port when it runs. Reserving a port and
    // closing it before listen let another process take it.
    config.port = 0;
    const server = new AgentServer({
      config,
      sessionManager: {
        listRunningSessions: () => sessions,
        getSession: () => null,
        getSessionById: (id: string) => sessions.find((s) => s.id === id),
        on: () => undefined,
      } as any,
      state: new StateManager(stateDir),
      commitmentTracker: tracker,
      messageRouter: usedRouter as any,
      ordersBridge: bridge,
      ...extra,
    } as any);
    await server.start();
    const bound = server.boundPort;
    if (bound === undefined) { await server.stop(); throw new Error('a started server reports no bound port'); }
    config.port = bound;
    return server;
  }

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orders-e2e-'));
    stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'e2e', agentName: 'E2E' }));
    config = {
      dashboardPin: '424242', projectName: 'e2e', projectDir: tmpDir, stateDir, port: 0, authToken: AUTH,
      requestTimeoutMs: 10000, version: '0.0.0',
      messaging: [{ type: 'telegram', enabled: true, config: {} }],
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      monitoring: {}, updates: {},
      commitments: { checkInReminder: { enabled: false } },
    } as unknown as InstarConfig;
    tracker = new CommitmentTracker({ stateDir, liveConfig: () => config as any });
    tracker.start();
    // The pass finds sessions through GET /sessions?scope=pool, which reads the state
    // registry: register the issuer's running session there, as a real boot would.
    new StateManager(stateDir).saveSession(sessions[0] as any);
  });

  afterAll(() => {
    tracker?.stop();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/e2e/orders-come-back-alive.test.ts' });
  });

  it('opens the delivery summary only after signing in on the running dashboard', async () => {
    const server = await bootServer();
    try {
      const app = server.getApp();
      await request(app).get('/follow-through/summary').expect(401);
      const unlocked = await request(app).post('/dashboard/unlock').send({ pin: '424242' }).expect(200);
      const stats = await request(app).get('/follow-through/summary').set('Authorization', 'Bearer ' + unlocked.body.token).expect(200);
      expect(stats.body.handedOverWork).toMatchObject({ total: 0, count: 0, noRecordedDelivery: 0, medianDurationMs: null });
    } finally { await server.stop(); }
  });

  it('keeps a handover open on the running server when its card computer cannot be reached', async () => {
    const server = await bootServer();
    try {
      const app = server.getApp();
      const post = (path: string) => request(app).post(path).set(auth()).set('X-Instar-Session-Id', sessions[0].id);
      const given = await post('/orders').send({ assignee: 'telegram:11', kind: 'handover',
        softDeadlineAt: new Date(Date.now() + 3600000).toISOString(), expectedResult: 'Restore preview' }).expect(201);
      const path = '/orders/' + given.body.orderId;
      const refused = await post(path + '/take').send({ workCard: 'absent:wc_0123456789abcdef' }).expect(503);
      expect(refused.body.error).toBe('handover-unknown');
      expect((await request(app).get(path).set(auth())).body).toMatchObject({ state: 'open', workCard: null });
    } finally {
      await server.stop();
    }
  });

  it('is alive on the real boot: routes answer 200 and the server armed the pass timer', async () => {
    const server = await bootServer();
    try {
      const app = server.getApp();
      const list = await request(app).get('/orders').set(auth());
      expect(list.status).toBe(200);
      expect(list.body.error).toBeUndefined();
      const status = await request(app).get('/follow-through/status').set(auth());
      expect(status.body.enabled).toBe(true);
      expect(status.body.armed).toBe(true);
      expect(status.body.intervalMs).toBe(300_000);
      const caps = await request(app).post('/orders').set(auth()).send({ assignee: 'telegram:22', softDeadlineAt: new Date().toISOString(), expectedResult: 'x', kind: 'routine' });
      expect(caps.status).toBe(400); // a real refusal from the service, not a 503 stub
      expect(caps.body.error).toBe('order-unknown-issuer');
      const missing = await request(app).get('/orders/ord_0123456789abcdef0123').set(auth());
      expect(missing.status).toBe(404);
      expect(missing.body.error).toBe('order-not-found');
    } finally {
      await server.stop();
    }
  });

  it('keeps a past-dated proposal visible without projecting an actionable deadline', async () => {
    const svc = new OrderService({ store: new OrderStore(tracker), selfMachineId: () => 'local', leaseHolder: () => 'local', conversationKnown: () => true });
    const dueAt = new Date(Date.now() - 60 * 60_000).toISOString();
    const proposal = await svc.create(
      { assignee: 'telegram:22', softDeadlineAt: dueAt, expectedResult: 'review the draft', kind: 'routine', retryId: 'e2e-proposal' },
      { session: 'echo-cos', conversationKey: 'telegram:11', verified: false },
      { unconfirmed: true, sourceMessageId: 'e2e-handoff' },
    );
    const server = await bootServer();
    try {
      const app = server.getApp();
      const orders = await request(app).get('/orders?issuer=telegram:11&state=unconfirmed').set(auth());
      expect(orders.status).toBe(200);
      expect(orders.body.orders).toContainEqual(expect.objectContaining({ orderId: proposal.block.orderId, dueAt }));
      const list = await request(app).get('/commitments?status=active&scope=mesh').set(auth());
      expect(list.status).toBe(200);
      const row = list.body.commitments.find((c: { order?: { orderId: string } }) => c.order?.orderId === proposal.block.orderId);
      expect(row.order.dueAt).toBe(dueAt);
      expect(row.softDeadlineAt).toBeUndefined();
      const dismissed = await request(app).post(`/orders/${proposal.block.orderId}/dismiss`)
        .set(auth()).set('X-Instar-Session', 'echo-cos').send({ reason: 'retire the fixture' });
      expect(dismissed.status).toBe(200);
    } finally {
      await server.stop();
    }
  });

  it('a letter with orderDueAt is an order on the running server; a time in its text alone is not', async () => {
    sessions.push({ id: 'sid-two', name: 'two', tmuxSession: 'echo-two', status: 'running', telegramTopicId: 33, startedAt: new Date().toISOString() });
    const server = await bootServer();
    try {
      const app = server.getApp();
      const send = (extra: Record<string, unknown>) => request(app).post('/messages/send').set(auth()).send({
        from: { agent: 'e2e', session: 'echo-cos', machine: 'local' }, to: { agent: 'e2e', session: 'echo-two', machine: 'local' },
        type: 'handoff', priority: 'medium', subject: 'made-up task', body: `Please have it ready by ${new Date(Date.now() + 2 * 60 * 60_000).toTimeString().slice(0, 5)}.`, ...extra,
      });
      const plain = await send({});
      expect(plain.status).toBe(201);
      expect(plain.body).not.toHaveProperty('orderRecorded');
      const owed = async () => (await request(app).get('/orders?assignee=telegram:33').set(auth())).body.orders;
      expect(await owed()).toEqual([]);
      const given = await send({ orderDueAt: new Date(Date.now() + 4 * 60 * 60_000).toISOString() });
      expect(given.status).toBe(201);
      expect(await owed()).toEqual([expect.objectContaining({ orderId: given.body.orderRecorded, state: 'open' })]);
      expect(routed[routed.length - 1].body).toContain(`This letter is order ${given.body.orderRecorded}, due `);
      const closed = await request(app).post(`/orders/${given.body.orderRecorded}/withdraw`).set(auth()).set('X-Instar-Session', 'echo-cos').send({ reason: 'end of the case' });
      expect(closed.status).toBe(200);
      expect(given.body).not.toHaveProperty('farDay');
      expect((await send({ orderDueAt: new Date(Date.now() + 25 * 60 * 60_000).toISOString() })).body.farDay).toContain('24 hours');
    } finally {
      await server.stop();
      sessions.pop();
    }
  });

  it('a report closes its order at once on the running server and is typed with the next letter', async () => {
    sessions.push({ id: 'sid-two', name: 'two', tmuxSession: 'echo-two', status: 'running', telegramTopicId: 33, startedAt: new Date().toISOString() });
    const typed: Array<{ to: string; text: string }> = [];
    const store = new MessageStore(path.join(tmpDir, 'messages'));
    await store.initialize();
    usedRouter = new MessageRouter(store, new MessageDelivery(new MessageFormatter(), {
      getForegroundProcess: () => 'bash', isSessionAlive: () => true, hasActiveHumanInput: () => false, isSessionGeneration: () => true,
      sendKeys: (to, text) => { typed.push({ to, text }); return true; },
    }), {
      localAgent: 'e2e', localMachine: 'local', serverUrl: 'http://localhost:0', reportHoldMinutes: () => 60,
      resolveSession: (target, asOf) => resolveSessionTarget(target, { sessions, prefix: 'echo', asOf, sessionNameForTopic: () => null, isStandingDown: () => false }),
    } as any);
    const server = await bootServer();
    try {
      const send = (from: string, to: string, body: string, extra: Record<string, unknown> = {}) => request(server.getApp()).post('/messages/send').set(auth()).send({
        from: { agent: 'e2e', session: from, machine: 'local' }, to: { agent: 'e2e', session: to, machine: 'local' },
        type: 'handoff', priority: 'medium', subject: 'made-up subject', body, ...extra,
      });
      const given = await send('echo-cos', 'echo-two', 'A made-up task.', { orderDueAt: new Date(Date.now() + 4 * 60 * 60_000).toISOString() });
      typed.length = 0;
      const report = await send('echo-two', 'echo-cos', 'The made-up task is done.', { report: true, closesOrder: given.body.orderRecorded });
      expect(typed).toEqual([]);
      expect(report.status).toBe(201);
      expect(report.body).toMatchObject({ phase: 'received', orderClosed: given.body.orderRecorded });
      expect(report.body.notice).toContain('arrives with the next letter');
      await send('echo-two', 'echo-cos', 'A made-up question.');
      expect(typed.map((t) => t.to)).toEqual(['echo-cos']);
      expect(typed[0].text).toMatch(/The made-up task is done\.[\s\S]*A made-up question\./);
    } finally {
      await server.stop();
      usedRouter = messageRouter;
      await store.destroy();
      sessions.pop();
    }
  });

  it('the running server looks at an order nobody registered and notes who closed it by the session id', async () => {
    const rows: MomentumUnionEntry[] = [];
    const waits = new MomentumWaitCheckService({
      enabled: () => true, holdsLease: () => true, isOwnerPaused: () => false, deterministicReaders: {},
      readUnion: () => ({ complete: true, entries: [...rows] }), readTelegramThread: () => null, smallModel: null, spend: null,
    });
    const server = await bootServer({ projectMomentumWaitCheck: waits, replicatedRecordEmitter: { emit: (_store: string, _key: string, build: (hlc: unknown, origin: string) => MomentumUnionEntry['data'] | null) => {
      const data = build({ physical: Date.now(), logical: rows.length, node: 'a' }, 'a');
      if (data) rows.push({ data, origin: 'a' });
      return { outcome: data ? 'emitted' : 'refused' };
    } } });
    try {
      const given = await request(server.getApp()).post('/orders').set(auth()).set('X-Instar-Session-Id', 'sid-cos')
        .send({ assignee: 'telegram:22', softDeadlineAt: new Date(Date.now() + 4 * 60 * 60_000).toISOString(), expectedResult: 'made-up result', kind: 'routine', retryId: 'e2e-look' });
      expect(given.status).toBe(201);
      expect(given.body.issuer.conversationKey).toBe('telegram:11');
      await waits.tick();
      await waits.tick();
      const lines = fs.readFileSync(path.join(stateDir, 'logs', 'wait-looks.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
      expect(lines.at(-1).order.looked).toBeGreaterThan(0);
      const done = await request(server.getApp()).post(`/orders/${given.body.orderId}/deliver`).set(auth()).set('X-Instar-Session-Id', 'sid-cos').send({ evidence: 'made-up proof' });
      expect(done.body.history.at(-1).actor.conversationKey).toBe('telegram:11');
    } finally {
      await server.stop();
    }
  });

  it('a past-due order produces one morning list and one start request; a restart the same day sends neither again', async () => {
    // The sender of a letter is never proven: its list must come all the same.
    const svc = new OrderService({ store: new OrderStore(tracker), selfMachineId: () => 'local', leaseHolder: () => 'local', conversationKnown: () => true });
    const created = await svc.create(
      { assignee: 'telegram:22', softDeadlineAt: new Date(Date.now() - 60 * 60_000).toISOString(), expectedResult: 'bench refreshed', kind: 'routine', retryId: 'e2e-1' },
      { session: 'echo-cos', conversationKey: 'telegram:11', verified: false },
    );
    (config as unknown as { followThrough: unknown }).followThrough = { enabled: true, digestHour: 0, timeZone: 'UTC' };

    let server = await bootServer();
    try {
      const pass = await request(server.getApp()).post('/follow-through/pass').set(auth()).send({});
      expect(pass.status).toBe(200);
      expect(pass.body.skipped).toBeUndefined();
      const lists = routed.filter((m) => m.subject.includes('daily list'));
      expect(lists).toHaveLength(1);
      expect(lists[0].to.session).toBe('echo-cos');
      expect(lists[0].body).toContain(created.block.orderId);
      expect(starts).toHaveLength(1);
      expect(starts[0].key).toBe('telegram:22');
      // What another machine asks of the running server: the first page, then what comes after its last order.
      const page = await request(server.getApp()).get('/orders?scope=local&after=').set(auth());
      expect(page.status).toBe(200);
      expect(page.body.more).toBe(false);
      const ids = page.body.orders.map((row: { orderId: string }) => row.orderId);
      expect(ids).toContain(created.block.orderId);
      const next = await request(server.getApp()).get(`/orders?scope=local&after=${ids.at(-1)}`).set(auth());
      expect(next.body).toMatchObject({ orders: [], more: false });
    } finally {
      await server.stop();
    }

    server = await bootServer();
    try {
      await request(server.getApp()).post('/follow-through/pass').set(auth()).send({});
      expect(routed.filter((m) => m.subject.includes('daily list'))).toHaveLength(1);
      expect(starts).toHaveLength(1);
    } finally {
      await server.stop();
    }
  });

  it('serves a short calendar preview and a distinct promise group at server startup', async () => {
    const server = await bootServer();
    try {
      const app = server.getApp();
      const preview = await request(app).get('/projections/calibration?short=1').set(auth()).set('X-Instar-Session-Id', 'sid-cos').expect(200);
      expect(preview.body.calendarHistory).toContain('Calendar history of orders (30 days, waits included, all sorts of work)');
      expect(preview.body).not.toHaveProperty('groups');
      const report = await request(app).get('/projections/calibration').set(auth()).expect(200);
      expect(report.body.promises).toMatchObject({ delivered: expect.any(Number) });
    } finally { await server.stop(); }
  });

  it('serves order calibration on the real boot without requiring any estimate', async () => {
    sessions.push({ id: 'sid-garden', name: 'garden', tmuxSession: 'echo-garden', status: 'running', telegramTopicId: 44, startedAt: new Date().toISOString() });
    const server = await bootServer();
    try {
      const app = server.getApp();
      const answer = await request(app).get('/projections/calibration').set(auth());
      expect(answer.status).toBe(200);
      const created = await request(app).post('/orders').set(auth()).set('X-Instar-Session-Id', 'sid-cos')
        .send({ assignee: 'telegram:44', softDeadlineAt: new Date(Date.now() + 60_000).toISOString(),
          expectedResult: 'inventory', kind: 'routine', retryId: 'orchard' }).expect(201);
      const url = '/orders/' + created.body.orderId;
      const start = await request(app).post(url + '/confirm').set(auth()).set('X-Instar-Session-Id', 'sid-garden')
        .send({ start: true }).expect(200);
      expect(start.body.history.at(-1).run).toMatchObject({ model: 'unknown', runType: 'interactive' });
      await request(app).post(url + '/deliver').set(auth()).set('X-Instar-Session-Id', 'sid-garden')
        .send({ evidence: 'invented result' }).expect(200);
      const after = await request(app).get('/projections/calibration').set(auth()).expect(200);
      expect(after.body.delivered).toBe(answer.body.delivered + 1);
      const measured = (body: any) => body.groups.reduce((n: number, g: { measured: number }) => n + g.measured, 0);
      expect(measured(after.body)).toBe(measured(answer.body) + 1);
    } finally { await server.stop(); sessions.pop(); }
  });
});
