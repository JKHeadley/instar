/**
 * Tier 2 — orders through the REAL Express routes + auth (docs/specs/orders-come-back.md).
 *
 * Proves the wiring the unit tiers cannot: the caller is resolved from the
 * session header through the server's own session registry, the switch gates
 * every route, a dated handoff sent through POST /messages/send is recorded as
 * an unconfirmed order, and the pass reaches a running assignee through the
 * real pool session listing and the real message router seam.
 */
import { describe, it, expect, beforeEach, afterEach, onTestFinished, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';

const AUTH = 'test-orders-routes';
const auth = { Authorization: `Bearer ${AUTH}` };
let tmpDir: string;
let server: Server | null = null;
let liveCtx: RouteContext | null = null;
let routed: Array<{ to: { session: string; machine: string }; type: string; subject: string; body: string }>;

const sessions = [
  { id: 'sid-a', name: 'issuer', tmuxSession: 'echo-issuer', status: 'running', telegramTopicId: 101, startedAt: new Date().toISOString() },
  { id: 'sid-b', name: 'assignee', tmuxSession: 'echo-assignee', status: 'running', telegramTopicId: 202, startedAt: new Date().toISOString() },
];

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orders-routes-'));
  routed = [];
});
afterEach(async () => {
  // A pass requested after an order was recorded must finish before the tmp dir goes.
  await (liveCtx as { orderRuntime?: { ticker: { close(): Promise<void> } } } | null)?.orderRuntime?.ticker.close();
  liveCtx = null;
  if (server) await new Promise<void>((r) => server!.close(() => r()));
  server = null;
  SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/integration/orders-routes.test.ts' });
});

async function boot(opts: { enabled?: boolean; timeZone?: string } = {}) {
  const tracker = new CommitmentTracker({ stateDir: tmpDir, liveConfig: new LiveConfig(tmpDir), originMachineId: 'm_self' });
  const messageRouter = {
    forceLocalSender: (from: unknown) => from,
    send: async (_from: unknown, to: { session: string; machine: string }, type: string, _p: string, subject: string, body: string) => {
      routed.push({ to, type, subject, body });
      return { messageId: `msg-${routed.length}`, threadId: 't', phase: 'delivered' };
    },
  };
  const ctx = {
    config: {
      projectName: 'test', projectDir: tmpDir, stateDir: tmpDir, port: 0, authToken: AUTH,
      messaging: [{ type: 'telegram', enabled: true, config: {} }],
      ...(opts.enabled === undefined ? {} : { followThrough: { enabled: opts.enabled, ...(opts.timeZone ? { timeZone: opts.timeZone } : {}) } }),
      sessions: {} as any, scheduler: {} as any,
    } as any,
    sessionManager: {
      listRunningSessions: () => sessions,
      getSessionById: (id: string) => sessions.find((s) => s.id === id),
      isSessionAlive: () => true,
    } as any,
    state: { getJobState: () => null, getSession: () => null, listSessions: () => sessions } as any,
    commitmentTracker: tracker,
    messageRouter: messageRouter as any,
    telegram: null,
    startTime: new Date(),
  } as unknown as RouteContext;
  const app = express();
  app.use(express.json());
  app.use(authMiddleware(() => AUTH, 'test'));
  app.use('/', createRoutes(ctx));
  liveCtx = ctx;
  // The pass finds sessions through the server's own pool listing over loopback.
  server = app.listen(0);
  await new Promise<void>((r) => server!.once('listening', () => r()));
  (ctx.config as { port: number }).port = (server!.address() as AddressInfo).port;
  return { app, tracker, ctx };
}

const later = (h: number) => new Date(Date.now() + h * 60 * 60_000).toISOString();

describe('order routes', () => {
  it('every route answers 503 when followThrough.enabled is false', async () => {
    const { app } = await boot({ enabled: false });
    expect((await request(app).get('/orders').set(auth)).status).toBe(503);
    expect((await request(app).post('/orders').set(auth).send({})).status).toBe(503);
    expect((await request(app).get('/follow-through/digest?conversation=telegram:101').set(auth)).status).toBe(503);
  });

  it('is on by default when the config carries no followThrough block', async () => {
    const { app } = await boot();
    expect((await request(app).get('/orders').set(auth)).status).toBe(200);
  });

  it('records an order from a session, resolving its conversation; refuses an unresolvable caller', async () => {
    const { app, tracker } = await boot({ enabled: true });
    const res = await request(app).post('/orders').set(auth).set('X-Instar-Session', 'echo-issuer')
      .send({ assignee: 'telegram:202', softDeadlineAt: later(4), expectedResult: 'bench refreshed', kind: 'routine', retryId: 'r1' });
    expect(res.status).toBe(201);
    expect(res.body.issuer).toEqual({ conversationKey: 'telegram:101', session: 'echo-issuer', verified: false });
    expect(res.body.assignee).toBe('telegram:202');
    expect(tracker.getAll().filter((c) => c.order)).toHaveLength(1);

    const anon = await request(app).post('/orders').set(auth)
      .send({ assignee: 'telegram:202', softDeadlineAt: later(4), expectedResult: 'x', kind: 'routine' });
    expect(anon.status).toBe(400);
    expect(anon.body.error).toBe('order-unknown-issuer');

    const list = await request(app).get('/orders?issuer=telegram:101&state=open').set(auth);
    expect(list.status).toBe(200);
    expect(list.body.orders).toHaveLength(1);
    expect(list.body.coverage).toEqual({ complete: true, unreadable: [] });

    const one = await request(app).get(`/orders/${res.body.orderId}`).set(auth);
    expect(one.status).toBe(200);
    expect(one.body.heldOn).toEqual(['local']);

    const peer = await request(app).get('/orders?scope=local').set(auth);
    expect(peer.body.schemaVersion).toBe(1);
    expect(peer.body.orders[0].orderId).toBe(res.body.orderId);
    expect(peer.body.more).toBeUndefined();

    // A machine that asks in pages: the first page starts before every id, the next one after the last id it got.
    const first = await request(app).get('/orders?scope=local&after=').set(auth);
    expect(first.body).toMatchObject({ schemaVersion: 1, more: false });
    expect(first.body.orders).toEqual(peer.body.orders);
    const next = await request(app).get(`/orders?scope=local&after=${res.body.orderId}`).set(auth);
    expect(next.body).toMatchObject({ orders: [], more: false });
  });

  it('deliver closes the order and a second action answers 409', async () => {
    const { app } = await boot({ enabled: true });
    const { body } = await request(app).post('/orders').set(auth).set('X-Instar-Session', 'echo-issuer')
      .send({ assignee: 'telegram:202', softDeadlineAt: later(4), expectedResult: 'x', kind: 'routine', retryId: 'r2' });
    const done = await request(app).post(`/orders/${body.orderId}/deliver`).set(auth).set('X-Instar-Session', 'echo-assignee').send({ evidence: 'PR 9 merged' });
    expect(done.status).toBe(200);
    expect(done.body.state).toBe('delivered');
    const again = await request(app).post(`/orders/${body.orderId}/withdraw`).set(auth).send({ reason: 'x' });
    expect(again.status).toBe(409);
    expect((await request(app).post(`/orders/${body.orderId}/bogus`).set(auth).send({})).status).toBe(404);
  });

  it('a dated handoff sent between two sessions is recorded as an unconfirmed order', async () => {
    // The deadline reader only accepts a time up to 36 hours ahead, so "11:59 PM tomorrow"
    // is in range only after midday. Pin the clock and the zone so the case runs the same at
    // every hour on every machine: 18:00 UTC makes the deadline 30 hours away. Only Date is
    // faked; timers stay real for the HTTP round trips.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T18:00:00Z'));
    onTestFinished(() => { vi.useRealTimers(); });
    const { app } = await boot({ enabled: true, timeZone: 'UTC' });
    const res = await request(app).post('/messages/send').set(auth).send({
      from: { agent: 'test', session: 'echo-issuer', machine: 'local' },
      to: { agent: 'test', session: 'echo-assignee', machine: 'local' },
      type: 'handoff', priority: 'medium', subject: 'bench refresh',
      body: 'Please have the bench refresh merged by 11:59 PM tomorrow.',
    });
    expect(res.status).toBe(201);
    expect(res.body.orderRecorded).toMatch(/^ord_[0-9a-f]{20}$/);
    const list = await request(app).get('/orders?state=unconfirmed').set(auth);
    expect(list.body.orders).toHaveLength(1);
    expect(list.body.orders[0].assignee).toBe('telegram:202');

    const info = await request(app).post('/messages/send').set(auth).send({
      from: { agent: 'test', session: 'echo-issuer', machine: 'local' },
      to: { agent: 'test', session: 'echo-assignee', machine: 'local' },
      type: 'info', priority: 'low', subject: 'fyi', body: 'Done by 11 PM tomorrow.',
    });
    expect(info.body.orderRecorded).toBeUndefined();

    const proposal = list.body.orders[0];
    vi.setSystemTime(new Date(Date.parse(proposal.dueAt) + 60_000));
    for (const scope of ['', '&scope=mesh']) {
      const commitments = await request(app).get(`/commitments?status=active${scope}`).set(auth);
      const stored = commitments.body.commitments.find((c: { order?: { orderId: string } }) => c.order?.orderId === proposal.orderId);
      expect(stored.order.dueAt).toBe(proposal.dueAt);
      expect(stored.softDeadlineAt).toBeUndefined();
    }
    const pending = await request(app).get('/orders?state=unconfirmed').set(auth);
    expect(pending.body.orders).toEqual([expect.objectContaining({ orderId: proposal.orderId, dueAt: proposal.dueAt })]);
    expect((await request(app).get('/orders?state=overdue').set(auth)).body.orders).toEqual([]);

    const confirmed = await request(app).post(`/orders/${proposal.orderId}/confirm`).set(auth)
      .set('X-Instar-Session', 'echo-issuer').send({ expectedResult: 'bench refresh merged', kind: 'routine' });
    expect(confirmed.status).toBe(200);
    const overdue = await request(app).get('/orders?state=overdue').set(auth);
    expect(overdue.body.orders).toEqual([expect.objectContaining({ orderId: proposal.orderId })]);
    const commitments = await request(app).get('/commitments?status=active').set(auth);
    expect(commitments.body.commitments).toEqual([expect.objectContaining({ softDeadlineAt: proposal.dueAt })]);

  });

  it('B14: a report, the sender\'s own promise and a quoted deadline are not recorded as orders; an ask still is', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T18:00:00Z'));
    onTestFinished(() => { vi.useRealTimers(); });
    const { app } = await boot({ enabled: true, timeZone: 'UTC' });
    const send = (body: string, extra: Record<string, unknown> = {}) => request(app).post('/messages/send').set(auth).send({
      from: { agent: 'test', session: 'echo-issuer', machine: 'local' },
      to: { agent: 'test', session: 'echo-assignee', machine: 'local' },
      type: 'handoff', priority: 'medium', subject: 'status', body, ...extra,
    });
    const marked = await send('Please have the bench refresh merged by 11:59 PM tomorrow.', { report: true });
    expect(marked.status).toBe(201);
    expect(marked.body.orderRecorded).toBeUndefined();
    const promise = await send("I'll have the bench refresh merged by 11:59 PM tomorrow.");
    expect(promise.body.orderRecorded).toBeUndefined();
    const quoted = await send('The Chief ruled that the group lands by 11:59 PM tomorrow.');
    expect(quoted.body.orderRecorded).toBeUndefined();
    let list = await request(app).get('/orders?state=unconfirmed').set(auth);
    expect(list.body.orders).toHaveLength(0);
    // A status line ahead of a real ask never hides the ask: every dated sentence is judged.
    const mixed = await send("I'll have part 2 merged by 11 PM tomorrow. Please screen part 1 by 11:59 PM tomorrow.");
    expect(mixed.body.orderRecorded).toMatch(/^ord_[0-9a-f]{20}$/);
    list = await request(app).get('/orders?state=unconfirmed').set(auth);
    expect(list.body.orders).toHaveLength(1);
    const ask = await send('Please have the bench refresh merged by 11:59 PM tomorrow.');
    expect(ask.body.orderRecorded).toMatch(/^ord_[0-9a-f]{20}$/);
    list = await request(app).get('/orders?state=unconfirmed').set(auth);
    expect(list.body.orders).toHaveLength(2);
  });

  it('B14: a non-boolean report is refused with 400 and nothing is sent', async () => {
    const { app } = await boot({ enabled: true, timeZone: 'UTC' });
    const res = await request(app).post('/messages/send').set(auth).send({
      from: { agent: 'test', session: 'echo-issuer', machine: 'local' },
      to: { agent: 'test', session: 'echo-assignee', machine: 'local' },
      type: 'handoff', priority: 'medium', subject: 's', body: 'b', report: 'yes',
    });
    expect(res.status).toBe(400);
  });

  it('the pass sends the creation notice to the running assignee as an inter-session message', async () => {
    const { app } = await boot({ enabled: true });
    const { body } = await request(app).post('/orders').set(auth).set('X-Instar-Session', 'echo-issuer')
      .send({ assignee: 'telegram:202', softDeadlineAt: later(4), expectedResult: 'x', kind: 'routine', retryId: 'r3' });
    // Recording an order also asks for a pass within a moment; the route shares that pass.
    const pass = await request(app).post('/follow-through/pass').set(auth).send({});
    expect(pass.status).toBe(200);
    await request(app).post('/follow-through/pass').set(auth).send({});
    const notices = routed.filter((m) => m.body.includes(body.orderId));
    expect(notices).toHaveLength(1);
    expect(notices[0].to.session).toBe('echo-assignee');
    expect(notices[0].type).toBe('info');
    expect(notices[0].body).toContain('do not relay to the person');
    const status = await request(app).get('/follow-through/status').set(auth);
    expect(status.body.enabled).toBe(true);
  });

  it('the digest route shows what a conversation owes, by conversation or by session id', async () => {
    const { app } = await boot({ enabled: true });
    const { body } = await request(app).post('/orders').set(auth).set('X-Instar-Session', 'echo-issuer')
      .send({ assignee: 'telegram:202', softDeadlineAt: later(4), expectedResult: 'x', kind: 'routine', retryId: 'r4' });
    const d = await request(app).get('/follow-through/digest?session=sid-b').set(auth);
    expect(d.status).toBe(200);
    expect(d.body.conversation).toBe('telegram:202');
    expect(d.body.owed[0].orderId).toBe(body.orderId);
    expect(d.body.present).toBe(true);
    expect(d.body.block).toContain('<orders-for-this-conversation');
    const s = await request(app).get('/follow-through/summary').set(auth);
    expect(s.body.open).toBe(1);
    expect(s.body.overdue).toBe(0);
  });
});
