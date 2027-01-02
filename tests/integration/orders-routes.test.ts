/**
 * Tier 2 — orders through the REAL Express routes + auth (docs/specs/orders-come-back.md).
 *
 * Proves the wiring the unit tiers cannot: the caller is resolved from the
 * session header through the server's own session registry, the switch gates
 * every route, a letter sent with `orderDueAt` is recorded as one order (and a
 * time in its text alone is not), and the pass reaches a running assignee through the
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
import { AutonomousRunStore } from '../../src/core/AutonomousRunStore.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { MomentumWaitCheckService } from '../../src/core/MomentumWaitCheckService.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
import type { OrderService } from '../../src/orders/OrderService.js';

const AUTH = 'test-orders-routes';
const auth = { Authorization: `Bearer ${AUTH}` };
let tmpDir: string;
let server: Server | null = null;
let liveCtx: RouteContext | null = null;
/** What the stubbed router answers to a send; `throw` is a letter that never left. */
let sendPhase = 'delivered';
let sendWaits = false;
let routed: Array<{ to: { session: string; machine: string }; type: string; subject: string; body: string }>;

const sessions = [
  { id: 'sid-a', name: 'issuer', tmuxSession: 'echo-issuer', status: 'running', telegramTopicId: 101, startedAt: new Date().toISOString() },
  { id: 'sid-b', name: 'assignee', tmuxSession: 'echo-assignee', status: 'running', telegramTopicId: 202, startedAt: new Date().toISOString() },
];

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orders-routes-'));
  routed = [];
  sendPhase = 'delivered';
});
afterEach(async () => {
  // A pass requested after an order was recorded must finish before the tmp dir goes.
  await (liveCtx as { orderRuntime?: { ticker: { close(): Promise<void> } } } | null)?.orderRuntime?.ticker.close();
  liveCtx = null;
  if (server) await new Promise<void>((r) => server!.close(() => r()));
  server = null;
  SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/integration/orders-routes.test.ts' });
});

async function boot(opts: { enabled?: boolean; timeZone?: string; context?: Record<string, unknown>;
  readPrState?: (ref: string) => Promise<{ state: string; mergedAt: string | null } | null> } = {}) {
  const tracker = new CommitmentTracker({ stateDir: tmpDir, liveConfig: new LiveConfig(tmpDir), originMachineId: 'm_self', readPrState: opts.readPrState });
  const messageRouter = {
    forceLocalSender: (from: unknown) => from,
    send: async (_from: unknown, to: { session: string; machine: string }, type: string, _p: string, subject: string, body: string) => {
      if (sendPhase === 'throw') throw new Error('made-up send failure');
      routed.push({ to, type, subject, body });
      return { messageId: `msg-${routed.length}`, threadId: 't', phase: sendPhase, ...(sendWaits ? { waitsInQueue: true } : {}) };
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
    ...opts.context,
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
  it('reads the linked pull request once and ignores a supplied verdict', async () => {
    const seen: string[] = [];
    let mergedAt = later(-1);
    const { app } = await boot({ readPrState: async ref => {
      seen.push(ref);
      return { state: 'MERGED', mergedAt };
    } });
    const row = await letter(app, 'Check the seedlings.', { orderDueAt: later(3),
      waitsFor: { kind: 'landing', what: 'seedlings', ref: 'PR example/garden#7' } });
    mergedAt = new Date().toISOString();
    const url = '/orders/' + row.body.orderRecorded + '/deliver';
    const close = () => request(app).post(url).set(auth).send({
      eventId: 'garden-check', evidence: 'inspected', findings: [{ result: 'notReal' }],
    }).expect(200);
    await close();
    const retry = await close();
    expect(seen).toEqual(['example/garden#7']);
    expect(retry.body.history.find((e: any) => e.kind === 'deliver').findings).toMatchObject([
      { result: 'endedDuring', observed: { source: 'PR example/garden#7', end: mergedAt } },
    ]);
  });

  it('asks for a short estimate once and separates a chosen day from a missing wait', async () => {
    const { app } = await boot();
    const give = (extra: object) => request(app).post('/orders').set(auth).set('X-Instar-Session', 'echo-issuer')
      .send({ assignee: 'telegram:202', expectedResult: 'Measure the garden', softDeadlineAt: later(6), kind: 'routine', ...extra });
    const near = await give({ estimateMinutes: 10 });
    expect(near.body.farDay).toContain('What does it wait for?');
    const chosen = await give({ waitsFor: { kind: 'none' }, softDeadlineAt: later(30) });
    expect(chosen.body).not.toHaveProperty('farDay');
    for (const row of [near, chosen]) {
      await request(app).post('/orders/' + row.body.orderId + '/deliver').set(auth).send({ evidence: 'garden measured' }).expect(200);
    }
    const read = await request(app).get('/projections/calibration').set(auth);
    expect(read.body.waits).toMatchObject({ missing: 1, chosen: 1 });
  });

  it('checks each move against its own interval and freezes only the referenced evidence', async () => {
    const { app, ctx } = await boot();
    const given = await letter(app, 'Count the bulbs.', { orderDueAt: later(27), waitsFor: { kind: 'run', what: 'count' } });
    expect(given.body).not.toHaveProperty('farDay');
    const url = '/orders/' + given.body.orderRecorded;
    const move = (h: number, ref: string) => request(app).post(url + '/reschedule').set(auth)
      .send({ newTime: later(h), reason: 'supply', waitsFor: { kind: 'outside', what: 'supply check', ref } }).expect(200);
    await move(28, 'wc_open');
    const moved = await move(29, 'wc_missing');
    expect(moved.body.history.filter((e: any) => e.kind === 'reschedule').map((e: any) => e.day?.waitsFor.ref))
      .toEqual(['wc_open', 'wc_missing']);
    const card = { cardId: 'wc_open', created: true, createdAt: later(-1), unknown: [], reopens: [], archives: [], done: false };
    Object.assign(ctx, { workBoard: () => ({ svc: { view: (ref: string) => ref === card.cardId ? { card } : null } }) });
    const closed = await request(app).post(url + '/deliver').set(auth).send({ evidence: 'counted' }).expect(200);
    expect(closed.body.history.find((e: any) => e.kind === 'deliver').findings).toMatchObject([
      { result: 'noLink' }, { result: 'notReal', observed: { source: 'wc_open', end: null } }, { result: 'notReadable' },
    ]);
    card.done = true;
    const read = await request(app).get('/projections/calibration').set(auth);
    expect(read.body.waits).toMatchObject({ moves: 2, byKind: {
      run: { named: 1, noLink: 1, unknown: 1 }, outside: { moves: 2, endedDuring: 0, notReal: 1, notReadable: 1 },
    } });
  });

  it('distinguishes a linked order finished after a move from an unrelated delivery', async () => {
    const { app } = await boot();
    const give = async (retryId: string, extra: object = {}) => {
      const row = await request(app).post('/orders').set(auth).set('X-Instar-Session', 'echo-issuer')
        .send({ retryId, expectedResult: 'Inspect the pond', softDeadlineAt: later(2), assignee: 'telegram:202', kind: 'routine', ...extra }).expect(201);
      return row.body.orderId;
    };
    const finish = (id: string) => request(app).post('/orders/' + id + '/deliver').set(auth).send({ evidence: 'pond inspected' }).expect(200);
    const linked = await give('bank');
    const other = await give('path');
    const order = await give('pond', { waitsFor: { kind: 'run', what: 'bank inspection', ref: linked } });
    await finish(other);
    const url = '/orders/' + order;
    await request(app).post(url + '/reschedule').set(auth).send({ newTime: later(3), reason: 'later', waitsFor: { kind: 'run', what: 'bank inspection', ref: linked } }).expect(200);
    // Separate adjacent server timestamps even on a coarse clock.
    await new Promise(resolve => setTimeout(resolve, 25));
    await finish(linked);
    const result = await finish(order);
    expect(result.body.history.find((e: any) => e.kind === 'deliver').findings).toMatchObject([
      { result: 'endedAfterMove', observed: { source: expect.stringContaining(linked) } },
      { result: 'endedDuring', observed: { source: expect.stringContaining(linked) } },
    ]);
  });

  it('fills an order answer on the same date or worker confirmation without moving the deadline', async () => {
    const { app, tracker } = await boot();
    const due = later(30);
    const first = await letter(app, 'Inspect the shed.', { orderDueAt: due });
    const second = await letter(app, 'Inspect the fence.', { orderDueAt: due });
    const url = '/orders/' + first.body.orderRecorded;
    const other = '/orders/' + second.body.orderRecorded;
    const end = new Date().toISOString();
    tracker.waitCard = ref => ({ source: ref, end });
    await new Promise(resolve => setTimeout(resolve, 25));
    const answer = await request(app).post(url + '/reschedule').set(auth).send({
      newTime: due, reason: 'same deadline', waitsFor: { kind: 'person', what: 'garden visit', ref: 'wc_visit' },
    }).expect(200);
    expect(answer.body.moves).toBe(0);
    expect(answer.body).not.toHaveProperty('farDay');
    const worker = await request(app).post(other + '/confirm').set(auth).set('X-Instar-Session-Id', 'sid-b')
      .send({ start: true, estimateMinutes: 5, waitsFor: { kind: 'none' } }).expect(200);
    expect(worker.body).not.toHaveProperty('farDay');
    for (const path of [url, other]) {
      await request(app).post(path + '/deliver').set(auth).send({ evidence: 'inspected' }).expect(200);
    }
    const read = await request(app).get('/projections/calibration').set(auth).expect(200);
    expect(read.body.waits).toMatchObject({ missing: 0, chosen: 1, moves: 0, byKind: { person: { notReal: 1 } } });
  });

  const promise = (app: express.Express, extra: object) => request(app).post('/commitments').set(auth).send({
    type: 'one-time-action', userRequest: 'Inspect the fruit', agentResponse: 'I will inspect it',
    topicId: 42, beaconEnabled: true, estimateMinutes: 10, ...extra,
  }).expect(201);

  it('asks about a distant deadline after a near update and accepts a same-date promise answer', async () => {
    const { app } = await boot();
    const hardDeadlineAt = later(6);
    const row = await promise(app, { nextUpdateDueAt: later(5 / 60), hardDeadlineAt });
    expect(row.body.farDay).toContain('What does it wait for?');
    expect(row.body.days.filter((d: any) => d.asked).map((d: any) => d.field)).toEqual(['hardDeadlineAt']);
    const url = '/commitments/' + row.body.id;
    const answer = await request(app).patch(url).set(auth).send({ hardDeadlineAt, waitsFor: { kind: 'none' } }).expect(200);
    expect(answer.body).not.toHaveProperty('farDay');
    expect(answer.body.days).toHaveLength(2);
    expect(answer.body.days[1]).toMatchObject({ answeredAt: expect.any(String), waitsFor: { kind: 'none' } });
    await request(app).post(url + '/deliver').set(auth).send({ evidence: 'inspected' }).expect(200);
    const read = await request(app).get('/projections/calibration').set(auth).expect(200);
    expect(read.body.waits).toMatchObject({ moves: 0, chosen: 1, notAsked: 1, missing: 0 });
  });

  it('gives one answer to the date that was asked about when both dates are repeated', async () => {
    const { app } = await boot();
    const dates = { softDeadlineAt: later(5 / 60), hardDeadlineAt: later(6) };
    const row = await promise(app, dates);
    expect(row.body.days.filter((d: any) => d.asked).map((d: any) => d.field)).toEqual(['hardDeadlineAt']);
    const answer = await request(app).patch('/commitments/' + row.body.id).set(auth)
      .send({ ...dates, waitsFor: { kind: 'none' } }).expect(200);
    expect(answer.body.days.filter((d: any) => d.waitsFor).map((d: any) => d.field)).toEqual(['hardDeadlineAt']);
  });

  it('does not credit an event that ended after the deadline was taken away', async () => {
    const { app, tracker } = await boot();
    const row = await promise(app, { softDeadlineAt: later(2), hardDeadlineAt: later(6),
      waitsFor: { kind: 'run', what: 'plum count', ref: 'wc_plum' } });
    const url = '/commitments/' + row.body.id;
    await request(app).patch(url).set(auth).send({ softDeadlineAt: null }).expect(200);
    // Separate adjacent server timestamps even on a coarse clock.
    await new Promise(resolve => setTimeout(resolve, 25));
    const end = new Date().toISOString();
    Object.assign(tracker, { waitCard: (ref: string) => ({ source: ref, end }) });
    await new Promise(resolve => setTimeout(resolve, 25));
    await request(app).post(url + '/deliver').set(auth).send({ evidence: 'plums counted' }).expect(200);
    const record = await request(app).get(url).set(auth).expect(200);
    expect(record.body.days.find((d: any) => d.field === 'softDeadlineAt')?.finding).toMatchObject({ result: 'endedAfterMove' });
  });

  it('asks only for the first qualifying date and keeps personal and outside dates quiet', async () => {
    const { app } = await boot();
    const dates = { softDeadlineAt: later(2), hardDeadlineAt: later(6) };
    const row = await promise(app, dates);
    expect(row.body.farDay).toContain('What does it wait for?');
    expect(row.body.days.filter((d: any) => d.asked).map((d: any) => d.field)).toEqual(['softDeadlineAt']);
    for (const extra of [{ owner: 'user' }, { blockedOn: 'external' }]) {
      const quiet = await promise(app, { ...dates, ...extra });
      expect(quiet.body).not.toHaveProperty('farDay');
      expect(quiet.body.days.some((d: any) => d.asked)).toBe(false);
    }
  });

  it('counts one linked wait across dates and excludes changes of update and check-in times', async () => {
    const { app } = await boot();
    const row = await promise(app, { nextUpdateDueAt: later(1), checkInAt: later(2), hardDeadlineAt: later(6),
      waitsFor: { kind: 'run', what: 'inventory' } });
    const url = '/commitments/' + row.body.id;
    const update = await request(app).patch(url).set(auth).send({ nextUpdateDueAt: later(3), checkInAt: later(4) }).expect(200);
    expect(update.body).not.toHaveProperty('farDay');
    await request(app).post(url + '/deliver').set(auth).send({ evidence: 'finished' }).expect(200);
    const read = await request(app).get('/projections/calibration').set(auth).expect(200);
    expect(read.body.waits).toMatchObject({ moves: 0, missingMoves: 0, byKind: { run: { named: 1, noLink: 1 } } });
  });

  it('shows the median delay from a linked end only after ten observations', async () => {
    const { app, tracker } = await boot();
    const report = async () => (await request(app).get('/projections/calibration').set(auth).expect(200)).body.waits;
    const now = Date.now();
    for (let minutes = 1; minutes <= 10; minutes++) {
      const at = new Date(now - 60 * 60_000).toISOString();
      const end = new Date(now - minutes * 60_000).toISOString();
      const row = tracker.record({ type: 'one-time-action', userRequest: 'Check a tray', agentResponse: 'I will check it',
        days: [{ id: 'tray', at, to: later(2), waitsFor: { kind: 'run', what: 'tray', ref: 'wc_tray' } }] });
      tracker.waitCard = ref => ({ source: ref, end });
      await tracker.mutate(row.id, c => ({ ...c, status: 'delivered', resolvedAt: new Date(now).toISOString() }));
      if (minutes === 9) expect((await report()).byKind.run.afterEndMinutes).toBe('too few');
    }
    const waits = await report();
    expect(waits.byKind.run).toMatchObject({ endedDuring: 10, afterEndMinutes: 5.5 });
    expect(waits.measure).toContain('this does not show that the work stood still');
  });

  it('prefers the local promise and requires a unique remote fallback', async () => {
    const { app, tracker } = await boot();
    const row = await promise(app, { softDeadlineAt: later(1) });
    const local = tracker.get(row.body.id)!;
    const remote = { ...local, originMachineId: 'peer', status: 'delivered' as const, resolvedAt: later(-1) };
    tracker.waitRows = async () => [local, remote, { ...remote, id: 'CMT-75' },
      { ...remote, id: 'CMT-76' }, { ...remote, id: 'CMT-76', originMachineId: 'other' }];
    const read = await tracker.waitReader([local.id, 'CMT-75', 'CMT-76'].map(ref => ({
      id: ref, at: later(-2), to: later(1), waitsFor: { kind: 'run' as const, what: 'visit', ref },
    })), 'ord_pond');
    expect(read(local.id)?.end).toBeNull();
    expect(read('CMT-75')?.end).toBe(remote.resolvedAt);
    expect(read('CMT-76')).toBeUndefined();
  });

  it('shares four seconds across stalled readers and keeps the completed lookup', async () => {
    const stalled = new Promise<never>(() => {});
    const { tracker } = await boot({ readPrState: async ref => ref.endsWith('#1') ? stalled : { state: 'OPEN', mergedAt: null } });
    tracker.waitRows = () => stalled;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const refs = ['PR sample/pond#1', 'PR sample/pond#2', 'ord_pond'];
      const pending = tracker.waitReader(refs.map(ref => ({ id: ref, at: later(-1), to: later(1),
        waitsFor: { kind: 'landing' as const, what: 'garden', ref } })), 'ord_path');
      await vi.advanceTimersByTimeAsync(4000);
      const read = await pending;
      expect(read(refs[0])).toBeUndefined();
      expect(read(refs[1])?.end).toBeNull();
      expect(read(refs[2])).toBeUndefined();
    } finally { vi.useRealTimers(); }
  });

  it('preserves a promise date and both later decisions when checking a linked event', async () => {
    const { app, tracker } = await boot();
    const first = later(3);
    const row = await request(app).post('/commitments').set(auth).send({
      type: 'one-time-action', userRequest: 'Count the pears', agentResponse: 'I will count them',
      topicId: 42, beaconEnabled: true, softDeadlineAt: first, estimateMinutes: 10,
    }).expect(201);
    expect(row.body.farDay).toContain('What does it wait for?');
    const url = '/commitments/' + row.body.id;
    const move = (h: number, ref: string) => request(app).patch(url).set(auth).send({
      softDeadlineAt: later(h), waitsFor: { kind: 'person', what: 'garden signoff', ref },
    }).expect(200);
    await move(4, 'wc_early');
    const last = await move(5, 'wc_right');
    expect(last.body.days[1].from).toBe(first);
    Object.assign(tracker, { waitCard: (ref: string) => ({ source: ref, end: ref === 'wc_early' ? later(-1) : last.body.days[2].at }) });
    await request(app).post(url + '/deliver').set(auth).send({ evidence: 'count complete' }).expect(200);
    const record = await request(app).get(url).set(auth).expect(200);
    expect(record.body.days.slice(1).map((d: any) => d.finding.result)).toEqual(['notReal', 'endedDuring']);
  });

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

  it('asks once on a far day and again when a near day moves later', async () => {
    const { app } = await boot({ enabled: true });
    const give = (hours: number, retryId: string) => request(app).post('/orders').set(auth).set('X-Instar-Session', 'echo-issuer')
      .send({ assignee: 'telegram:202', softDeadlineAt: later(hours), expectedResult: 'Water the made-up garden', kind: 'routine', retryId });
    const near = await give(23, 'near');
    const far = await give(25, 'far');
    expect([near.status, far.status]).toEqual([201, 201]);
    expect(near.body).not.toHaveProperty('farDay');
    expect(far.body.farDay).toMatch(/more than 24 hours ahead/);
    // The rest of the answer is the same for both, and the day stays as given.
    expect(Object.keys(far.body).filter((k) => k !== 'farDay')).toEqual(Object.keys(near.body));
    expect(far.body.dueAt).toBe(far.body.originalDueAt);
    expect(far.body.farDay).toContain('What does it wait for?');
    expect((await give(25, 'far')).body).not.toHaveProperty('farDay');
    const moved = await request(app).post(`/orders/${near.body.orderId}/reschedule`).set(auth).set('X-Instar-Session', 'echo-assignee').send({ newTime: later(23.5), reason: 'The made-up seeds arrive then' });
    expect(moved.status).toBe(200);
    expect(moved.body.farDay).toContain('What does it wait for?');
    expect((await request(app).get(`/orders/${far.body.orderId}`).set(auth)).body).not.toHaveProperty('farDay');
  });

  it('compares recorded delivery to the original deadline after a move', async () => {
    const { app } = await boot({ enabled: true });
    const due = later(-2);
    const { body } = await request(app).post('/orders').set(auth).set('X-Instar-Session', 'echo-issuer')
      .send({ assignee: 'telegram:202', softDeadlineAt: due, expectedResult: 'Choose a pot', kind: 'routine', retryId: 'garden' });
    const next = later(4);
    const act = (verb: string) => request(app).post('/orders/' + body.orderId + '/' + verb).set(auth).set('X-Instar-Session', 'echo-assignee');
    await act('reschedule').send({ newTime: next, reason: 'More samples' }).expect(200);
    await act('deliver').send({ evidence: 'A pot was chosen' }).expect(200);
    const list = await request(app).get('/orders?state=closed').set(auth).expect(200);
    expect(list.body.orders[0]).toMatchObject({ originalDueAt: due, dueAt: next, moves: 1 });
    const result = await request(app).get('/follow-through/summary').set(auth).expect(200);
    expect(result.body.handedOverWork).toMatchObject({ total: 1, count: 1, noRecordedDelivery: 0 });
    expect(result.body.handedOverWork.medianDelayMs).toBeGreaterThanOrEqual(7200000);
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

  const letter = (app: express.Express, body: string, extra: Record<string, unknown> = {}, to = 'echo-assignee') => request(app).post('/messages/send').set(auth).send({
    from: { agent: 'test', session: 'echo-issuer', machine: 'local' },
    to: { agent: 'test', session: to, machine: 'local' },
    type: 'handoff', priority: 'medium', subject: 'bench refresh', body, ...extra,
  });
  const allOrders = async (app: express.Express) => (await request(app).get('/orders').set(auth)).body.orders as Array<Record<string, unknown>>;

  it('asks once on the order letter and accepts an informed estimate on a progress letter', async () => {
    const { app, tracker } = await boot();
    const due = later(3);
    const give = () => letter(app, 'Sort the pots.', { orderDueAt: due });
    const id = (await give()).body.orderRecorded;
    expect(routed[0].body).toContain('How many minutes of work is this for you? Say it before you begin');
    expect(routed[0].body).toContain('Calendar history of orders (30 days, waits included, all sorts of work)');
    expect(routed[0].body).toContain('0 cases, too few to say');
    await give();
    expect(routed.filter(m => m.body.includes('How many minutes'))).toHaveLength(1);
    const reply = { from: { agent: 'test', session: 'echo-assignee', machine: 'local' } };
    await letter(app, 'Pots counted.', { ...reply, orderId: id, estimateMinutes: 4 }, 'echo-issuer').expect(201);
    await letter(app, 'Pots sorted.', { ...reply, closesOrder: id, estimateMinutes: 8 }, 'echo-issuer').expect(201);
    const events = tracker.getAll().find(c => c.order?.orderId === id)!.order!.history;
    expect(events.filter(e => e.estimateMinutes).map(e => e.estimateMinutes)).toEqual([4, 8]);
    const read = await request(app).get('/projections/calibration').set(auth).expect(200);
    expect(read.body.groups[0]).toMatchObject({ informed: 1, noStart: 1, atDelivery: 1, calendarAgainstFirst: { count: 1 } });
  });

  it('leaves history out on a failed read and still hands the letter over', async () => {
    const { app, ctx } = await boot();
    vi.spyOn(ctx.orderRuntime!.store, 'listLocal').mockImplementationOnce(() => { throw new Error('unreadable'); });
    const sent = await letter(app, 'Inspect the tray.', { orderDueAt: later(2) }).expect(201);
    expect(sent.body.orderRecorded).toBeTruthy();
    expect(routed[0].body).toContain('How many minutes of work');
    expect(routed[0].body).not.toContain('Calendar history');
    expect((await ctx.orderRuntime!.service.read(sent.body.orderRecorded))!.block.history.at(-1)).toMatchObject({ kind: 'handed-in', recordShown: false });
  });

  it('keeps a queued letter out of receipt counts and a delivery estimate out of comparisons', async () => {
    const { app } = await boot();
    sendWaits = true;
    onTestFinished(() => { sendWaits = false; });
    const id = (await letter(app, 'Check the pots.', { orderDueAt: later(2) })).body.orderRecorded;
    await request(app).post('/orders/' + id + '/deliver').set(auth).set('X-Instar-Session-Id', 'sid-b')
      .send({ evidence: 'ready', estimateMinutes: 3 }).expect(200);
    const read = await request(app).get('/projections/calibration').set(auth).expect(200);
    expect(read.body.groups[0]).toMatchObject({ unknownReceipt: 1, atDelivery: 1, beforeDelivery: 0, calendarAgainstFirst: { count: 0 } });
  });

  it('stores the original promise estimate and separates a later submission from delivery', async () => {
    const { app, tracker } = await boot();
    const post = (estimateMinutes: number) => request(app).post('/commitments').set(auth).set('X-Instar-Session-Id', 'sid-b')
      .send({ type: 'one-time-action', userRequest: 'Check the soil.', agentResponse: 'I will check.', topicId: 202,
        externalKey: 'tray', followThroughOptOutReason: 'Tracked by the garden log', estimateMinutes });
    const preview = await request(app).get('/projections/calibration?short=1').set(auth).set('X-Instar-Session-Id', 'sid-b').expect(200);
    expect(preview.body.calendarHistory).toContain('too few to say');
    for (const invalid of [0, -1, 1.5]) await post(invalid).expect(400);
    const first = (await post(4).expect(201)).body;
    expect(first).toMatchObject({ estimateMinutes: 4, estimateAt: first.createdAt, estimateInformed: true, calendarHistory: preview.body.calendarHistory });
    const next = (await post(7).expect(201)).body;
    expect(next).toMatchObject({ id: first.id, estimateMinutes: 4, laterEstimates: [{ minutes: 7, at: expect.any(String) }] });
    tracker.deliver(first.id);
    const read = await request(app).get('/projections/calibration').set(auth).expect(200);
    expect(read.body).toMatchObject({ delivered: 0, promises: { delivered: 1, laterEstimates: 1, estimateAtCreation: { count: 1 } } });
  });

  it('a time in the text of a letter files no order', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T18:00:00Z'));
    onTestFinished(() => { vi.useRealTimers(); });
    const { app, tracker } = await boot({ enabled: true, timeZone: 'UTC' });
    const res = await letter(app, 'Please have the bench refresh merged by 11:59 PM tomorrow.');
    expect(res.status).toBe(201);
    expect(res.body).not.toHaveProperty('orderRecorded');
    expect(res.body).not.toHaveProperty('orderNotRecorded');
    expect(routed).toHaveLength(1);
    expect(await allOrders(app)).toEqual([]);
    expect(tracker.getAll()).toEqual([]);
  });

  it('a letter with orderDueAt is one order: given on purpose, owed by the receiver, its sender not proven', async () => {
    const { app, tracker } = await boot({ enabled: true });
    const due = later(4);
    const text = `Made-up first line. ${'x'.repeat(600)}`;
    const res = await letter(app, text, { orderDueAt: due });
    expect(res.status).toBe(201);
    expect(res.body.orderRecorded).toMatch(/^ord_[0-9a-f]{20}$/);
    expect(res.body).not.toHaveProperty('orderNotRecorded');
    const [order, ...rest] = await allOrders(app);
    expect(rest).toEqual([]);
    expect(order).toMatchObject({ orderId: res.body.orderRecorded, state: 'open', assignee: 'telegram:202', dueAt: due, expectedResult: 'bench refresh', issuer: { conversationKey: 'telegram:101', verified: false } });
    expect((await request(app).get('/orders?state=unconfirmed').set(auth)).body.orders).toEqual([]);
    expect((await request(app).get('/orders?state=pending').set(auth).expect(400)).body).toEqual({ error: 'state must be one of open, overdue, closed, unconfirmed' });
    const block = tracker.getAll().find((c) => c.order)!.order!;
    // The letter can be gone when the order falls due: its beginning stays with the order.
    expect(block.body).toBe(text.slice(0, 500));
    expect(block.sourceMessageId).toBe('msg-1');
    // The letter arrived whole and names its order, so no second letter follows, and the number in it closes the order.
    await request(app).post('/follow-through/pass').set(auth).send({});
    expect(routed).toHaveLength(1);
    expect(routed[0].body.startsWith(`${text}\n\n`)).toBe(true);
    const named = /This letter is order (ord_[0-9a-f]{20}), due (\S+)\./.exec(routed[0].body)!;
    expect(named.slice(1)).toEqual([res.body.orderRecorded, due]);
    const done = await request(app).post(`/orders/${named[1]}/deliver`).set(auth).set('X-Instar-Session', 'echo-assignee').send({ evidence: 'made-up proof' });
    expect(done.body.state).toBe('delivered');
  });

  it('a letter that gives a day more than 24 hours ahead gets the line; one that made no order gets none', async () => {
    const { app } = await boot({ enabled: true });
    expect((await letter(app, 'A made-up near task.', { orderDueAt: later(23) })).body).not.toHaveProperty('farDay');
    const far = await letter(app, 'A made-up far task.', { orderDueAt: later(25) });
    expect(far.body).toMatchObject({ orderRecorded: expect.stringMatching(/^ord_/), farDay: expect.stringContaining('24 hours') });
    // The one who owes it reads the letter as before.
    expect(routed[1].body).not.toContain('24 hours');
    const none = await letter(app, 'A made-up task for nobody.', { orderDueAt: later(25) }, 'echo-unknown');
    expect(none.body).toHaveProperty('orderNotRecorded');
    expect(none.body).not.toHaveProperty('farDay');
  });

  it('an order letter that waits in the line of a busy conversation is answered as queued, and no second message follows it', async () => {
    const { app } = await boot({ enabled: true });
    sendWaits = true;
    onTestFinished(() => { sendWaits = false; });
    const res = await letter(app, 'A made-up task.', { orderDueAt: later(4) });
    expect(res.body).toMatchObject({ phase: 'queued', orderRecorded: expect.stringMatching(/^ord_/) });
    await request(app).post('/follow-through/pass').set(auth).send({});
    expect(routed).toHaveLength(1);
  });

  /** The answer of the one who owes the order. */
  const reply = (app: express.Express, extra: Record<string, unknown>, from = 'echo-assignee', to = 'echo-issuer') => request(app).post('/messages/send').set(auth).send({
    from: { agent: 'test', session: from, machine: 'local' }, to: { agent: 'test', session: to, machine: 'local' },
    type: 'handoff', priority: 'medium', subject: 'made-up answer', body: 'It is done, see the made-up page.', ...extra,
  });

  it('the letter with the result closes its order and is the evidence, once', async () => {
    const { app, tracker } = await boot({ enabled: true });
    const id = (await letter(app, 'A made-up task.', { orderDueAt: later(4) })).body.orderRecorded as string;
    expect(routed[0].body).toContain(`"closesOrder":"${id}"`);
    const sent = await reply(app, { closesOrder: id, report: true });
    expect(sent.status).toBe(201);
    expect(sent.body.orderClosed).toBe(id);
    expect(routed[1].body).toBe('It is done, see the made-up page.');
    expect((await request(app).get(`/orders/${id}`).set(auth)).body.state).toBe('delivered');
    const closing = tracker.getAll().find((c) => c.order)!.order!.history.at(-1)!;
    expect(closing).toMatchObject({ kind: 'deliver', evidence: 'the result came with letter msg-2', actor: { conversationKey: 'telegram:202' } });
    expect((await reply(app, { closesOrder: id })).body.orderNotClosed).toContain(`order ${id} is delivered`);
    expect(routed).toHaveLength(3);
  });

  it('an order stays open for a number in the text, a sender who does not owe it, another receiver, or a letter that still waits', async () => {
    sessions.push({ id: 'sid-c', name: 'third', tmuxSession: 'echo-third', status: 'running', telegramTopicId: 303, startedAt: new Date().toISOString() });
    onTestFinished(() => { sessions.pop(); });
    const { app } = await boot({ enabled: true });
    const id = (await letter(app, 'A made-up task.', { orderDueAt: later(4) })).body.orderRecorded as string;
    const asked = await reply(app, { body: `What does order ${id} mean?` });
    expect(asked.body).not.toHaveProperty('orderClosed');
    expect((await reply(app, { closesOrder: id }, 'echo-third')).body.orderNotClosed).toMatch(/owed by another conversation/);
    expect((await reply(app, { closesOrder: id }, 'echo-assignee', 'echo-third')).body.orderNotClosed).toMatch(/did not go to the conversation that gave/);
    sendPhase = 'received';
    const waiting = await reply(app, { closesOrder: id });
    expect(waiting.status).toBe(201);
    expect(waiting.body.orderNotClosed).toBe(`the letter was sent, but order ${id} is still open: the letter still waits for its reader. Close the order with POST /orders/${id}/deliver {"evidence":"letter msg-5"}`);
    expect(routed).toHaveLength(5);
    expect((await request(app).get('/orders?state=open').set(auth)).body.orders).toEqual([expect.objectContaining({ orderId: id })]);
  });

  it('a wrong closesOrder is refused before anything is sent', async () => {
    const { app } = await boot({ enabled: true });
    for (const closesOrder of ['ord_1', 7, null]) expect((await reply(app, { closesOrder })).status).toBe(400);
    expect(routed).toEqual([]);
  });

  it('a letter that was only stored names its order too, and the separate notice still comes, once', async () => {
    const { app } = await boot({ enabled: true });
    sendPhase = 'received';
    const res = await letter(app, 'Made-up first line.', { orderDueAt: later(4) });
    sendPhase = 'delivered';
    expect(routed[0].body).toContain(`This letter is order ${res.body.orderRecorded},`);
    await request(app).post('/follow-through/pass').set(auth).send({});
    await request(app).post('/follow-through/pass').set(auth).send({});
    const notices = routed.filter((m) => m.subject.includes(res.body.orderRecorded));
    expect(notices).toHaveLength(1);
    expect(notices[0].body).toContain('It belongs to a letter you were sent: GET /messages/msg-1.');
    expect(notices[0].body).toContain('Made-up first line.');
  });

  it('a letter that never left gives no order and no notice; sent again it is the order', async () => {
    const { app } = await boot({ enabled: true });
    const orderDueAt = later(4);
    sendPhase = 'throw';
    expect((await letter(app, 'A made-up task.', { orderDueAt })).status).toBe(400);
    sendPhase = 'delivered';
    await request(app).post('/follow-through/pass').set(auth).send({});
    expect(routed).toEqual([]);
    expect(await allOrders(app)).toEqual([expect.objectContaining({ unconfirmed: true })]);

    const res = await letter(app, 'A made-up task.', { orderDueAt });
    expect(routed.map((m) => m.body)).toEqual([expect.stringContaining(`This letter is order ${res.body.orderRecorded},`)]);
    expect(await allOrders(app)).toEqual([expect.objectContaining({ orderId: res.body.orderRecorded, unconfirmed: false })]);
  });

  it('when the order cannot be stored the letter leaves without a number, and the answer says so', async () => {
    const { app, tracker } = await boot({ enabled: true });
    vi.spyOn(tracker, 'record').mockImplementation(() => { throw new Error('made-up storage failure'); });
    onTestFinished(() => { vi.restoreAllMocks(); });
    const res = await letter(app, 'A made-up task.', { orderDueAt: later(4) });
    expect(res.status).toBe(201);
    expect(res.body.orderNotRecorded).toMatch(/its order was not recorded/);
    expect(routed.map((m) => m.body)).toEqual(['A made-up task.']);
  });

  it('the same letter sent again stays one order; the same letter to a second session is a second order', async () => {
    sessions.push({ id: 'sid-c', name: 'third', tmuxSession: 'echo-third', status: 'running', telegramTopicId: 303, startedAt: new Date().toISOString() });
    onTestFinished(() => { sessions.pop(); });
    const { app } = await boot({ enabled: true });
    const orderDueAt = later(4);
    const first = await letter(app, 'A made-up task.', { orderDueAt });
    const again = await letter(app, 'A made-up task.', { orderDueAt });
    const other = await letter(app, 'A made-up task.', { orderDueAt }, 'echo-third');
    expect(first.body.orderRecorded).toMatch(/^ord_/);
    expect(again.body.orderRecorded).toBe(first.body.orderRecorded);
    expect(routed[0].body).toContain(first.body.orderRecorded);
    // The same order again, without asking a second time.
    expect(routed[1].body).toContain('This letter is order ' + first.body.orderRecorded);
    expect(routed[1].body).not.toContain('How many minutes');
    expect(other.body.orderRecorded).toMatch(/^ord_/);
    expect((await allOrders(app)).map((o) => o.assignee).sort()).toEqual(['telegram:202', 'telegram:303']);
  });

  it.each([
    ['delivered', 'deliver', { evidence: 'made-up proof' }],
    ['withdrawn', 'withdraw', { reason: 'made-up reason' }],
  ])('the same letter sent again after its order was %s says that no order stands; another text makes a new one', async (state, action, body) => {
    const { app } = await boot({ enabled: true });
    const orderDueAt = later(4);
    const id = (await letter(app, 'A made-up task.', { orderDueAt })).body.orderRecorded as string;
    expect((await request(app).post(`/orders/${id}/${action}`).set(auth).set('X-Instar-Session', 'echo-issuer').send(body)).status).toBe(200);

    const again = await letter(app, 'A made-up task.', { orderDueAt });
    expect(again.status).toBe(201);
    expect(again.body).not.toHaveProperty('orderRecorded');
    expect(again.body.orderNotRecorded).toContain(`${id} before, and that one is ${state}`);
    expect(routed[1].body).toBe('A made-up task.');
    expect(await allOrders(app)).toHaveLength(1);

    const other = await letter(app, 'A made-up task, once more.', { orderDueAt });
    expect(other.body.orderRecorded).toMatch(/^ord_/);
    expect(other.body.orderRecorded).not.toBe(id);
  });

  it('a wrong orderDueAt is refused before anything is sent or stored', async () => {
    const { app, tracker } = await boot({ enabled: true });
    const wrong: Array<[Record<string, unknown>, RegExp]> = [
      [{ orderDueAt: 'tomorrow' }, /ISO time with a zone/],
      [{ orderDueAt: later(4).replace('Z', '') }, /ISO time with a zone/],
      [{ orderDueAt: Date.now() + 60_000 }, /ISO time with a zone/],
      [{ orderDueAt: null }, /ISO time with a zone/],
      [{ orderDueAt: later(-1) }, /in the future/],
      [{ orderDueAt: later(4), report: true }, /a report asks nothing/],
    ];
    for (const [extra, said] of wrong) {
      const res = await letter(app, 'A made-up task.', extra);
      expect(res.status, JSON.stringify(extra)).toBe(400);
      expect(res.body.error).toMatch(said);
    }
    expect(routed).toEqual([]);
    expect(tracker.getAll()).toEqual([]);
  });

  it('a letter whose order cannot be recorded is sent, and the answer says why there is no order', async () => {
    const { app } = await boot({ enabled: true });
    const unknown = await letter(app, 'A made-up task.', { orderDueAt: later(4) }, 'echo-nobody');
    expect(unknown.status).toBe(201);
    expect(unknown.body.orderNotRecorded).toMatch(/no conversation was found for the receiving session/);
    expect(unknown.body).not.toHaveProperty('orderRecorded');
    const own = await letter(app, 'A made-up task.', { orderDueAt: later(4) }, 'echo-issuer');
    expect(own.body.orderNotRecorded).toMatch(/another session/);
    expect(routed).toHaveLength(2);
    expect(await allOrders(app)).toEqual([]);
  });

  it('with orders switched off a letter with orderDueAt is sent and says that there is no order', async () => {
    const { app } = await boot({ enabled: false });
    const res = await letter(app, 'A made-up task.', { orderDueAt: later(4) });
    expect(res.status).toBe(201);
    expect(res.body.orderNotRecorded).toMatch(/switched off/);
    expect(routed).toHaveLength(1);
  });

  it('a row an older version read out of a letter keeps its confirm, and shows no deadline until then', async () => {
    const { app, ctx } = await boot({ enabled: true, timeZone: 'UTC' });
    const svc = (ctx as { orderRuntime?: { service: OrderService } }).orderRuntime!.service;
    const dueAt = new Date(Date.now() - 60_000).toISOString();
    const { block: proposal } = await svc.create(
      { assignee: 'telegram:202', softDeadlineAt: dueAt, expectedResult: 'bench refresh', kind: 'routine', retryId: 'old-row' },
      { session: 'echo-issuer', conversationKey: 'telegram:101', verified: false }, { unconfirmed: true, localOnly: true },
    );
    for (const scope of ['', '&scope=mesh']) {
      const commitments = await request(app).get(`/commitments?status=active${scope}`).set(auth);
      const stored = commitments.body.commitments.find((c: { order?: { orderId: string } }) => c.order?.orderId === proposal.orderId);
      expect(stored.order.dueAt).toBe(proposal.dueAt);
      expect(stored.softDeadlineAt).toBeUndefined();
    }
    const pending = await request(app).get('/orders?state=unconfirmed').set(auth);
    expect(pending.body.orders).toEqual([expect.objectContaining({ orderId: proposal.orderId, dueAt: proposal.dueAt })]);
    expect((await request(app).get('/orders?state=overdue').set(auth)).body.orders).toEqual([]);
    // Nobody was given it, so it is no open order anywhere; the row itself stays.
    expect((await request(app).get('/orders?state=open').set(auth)).body.orders).toEqual([]);
    expect(await allOrders(app)).toEqual([expect.objectContaining({ orderId: proposal.orderId, state: 'unconfirmed' })]);
    const confirmed = await request(app).post(`/orders/${proposal.orderId}/confirm`).set(auth)
      .set('X-Instar-Session', 'echo-issuer').send({ expectedResult: 'bench refresh merged', kind: 'routine' });
    expect(confirmed.status).toBe(200);
    const overdue = await request(app).get('/orders?state=overdue').set(auth);
    expect(overdue.body.orders).toEqual([expect.objectContaining({ orderId: proposal.orderId })]);
    const commitments = await request(app).get('/commitments?status=active').set(auth);
    expect(commitments.body.commitments).toEqual([expect.objectContaining({ softDeadlineAt: proposal.dueAt })]);
  });

  it('a non-boolean report is refused with 400 and nothing is sent', async () => {
    const { app } = await boot({ enabled: true, timeZone: 'UTC' });
    const res = await letter(app, 'b', { report: 'yes' });
    expect(res.status).toBe(400);
    expect(routed).toEqual([]);
  });

  it('records a delivered notice once without treating a reminder as another question', async () => {
    const { app, tracker } = await boot();
    const given = await request(app).post('/orders').set(auth).set('X-Instar-Session-Id', 'sid-a')
      .send({ assignee: 'telegram:202', softDeadlineAt: later(0.25), expectedResult: 'Sort trays', kind: 'routine' }).expect(201);
    await request(app).post('/follow-through/pass').set(auth).send({}).expect(200);
    await request(app).post('/follow-through/pass').set(auth).send({}).expect(200);
    const notices = routed.filter(m => m.subject.includes(given.body.orderId));
    expect(notices.filter(m => m.body.includes('How many minutes'))).toHaveLength(1);
    expect(notices[0].body).toContain('too few to say');
    const events = tracker.getAll().find(c => c.order?.orderId === given.body.orderId)!.order!.history;
    expect(events.filter(e => String(e.kind) === 'handed-in')).toHaveLength(1);
    expect(events.some(e => e.worker === 'start')).toBe(false);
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

  it('notes the closer by its session id and tells the giver of a delivery nobody registered a wait for', async () => {
    const rows: MomentumUnionEntry[] = [], told: Array<{ session: string; line: string }> = [];
    const waits = new MomentumWaitCheckService({
      enabled: () => true, holdsLease: () => true, isOwnerPaused: () => false, deterministicReaders: {},
      readUnion: () => ({ complete: true, entries: [...rows] }), readTelegramThread: () => null, smallModel: null, spend: null,
    });
    const { app, ctx } = await boot({ enabled: true, context: { projectMomentumWaitCheck: waits, replicatedRecordEmitter: { emit: (_store: string, _key: string, build: (hlc: unknown, origin: string) => MomentumUnionEntry['data'] | null) => {
      const data = build({ physical: Date.now(), logical: rows.length, node: 'a' }, 'a');
      if (data) rows.push({ data, origin: 'a' });
      return { outcome: data ? 'emitted' : 'refused' };
    } } } });
    Object.assign(ctx, { chiefOfStaffLoop: { isOwnerPaused: () => false } });
    Object.assign(ctx.sessionManager, { checkSessionWorkState: async () => 'idle' });
    Object.assign(ctx.messageRouter!, { sendWaitResult: async (to: { session: string }, _id: string, line: string) => { told.push({ session: to.session, line }); return true; } });
    const give = async (retryId: string) => (await request(app).post('/orders').set(auth).set('X-Instar-Session', 'echo-issuer')
      .send({ assignee: 'telegram:202', softDeadlineAt: later(4), expectedResult: 'x', kind: 'routine', retryId })).body.orderId as string;
    await give('w0');
    await waits.tick();
    const id = await give('w1');
    const done = await request(app).post(`/orders/${id}/deliver`).set(auth).set('X-Instar-Session-Id', 'sid-b').send({ evidence: 'made-up proof' });
    expect(done.body.history.at(-1).actor).toEqual({ session: 'echo-assignee', conversationKey: 'telegram:202', verified: false });
    await waits.tick();
    await waits.tick();
    expect(told).toEqual([{ session: 'echo-issuer', line: `The order ${id} ("x") is delivered.` }]);
    const stranger = await request(app).post(`/orders/${await give('w2')}/deliver`).set(auth).set('X-Instar-Session-Id', 'sid-none').send({ evidence: 'made-up proof' });
    expect(stranger.body.history.at(-1).actor).toEqual({ verified: false });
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
    expect(d.body.block).toContain('X-Instar-Session-Id: $INSTAR_SESSION_ID');
    const s = await request(app).get('/follow-through/summary').set(auth);
    expect(s.body.open).toBe(1);
    expect(s.body.overdue).toBe(0);
  });
});

describe('order calibration through the authenticated routes', () => {
  it('requires the assigned session, bounds estimates and ignores supplied clocks and models', async () => {
    const { app } = await boot({ context: { sessionManager: {
      listRunningSessions: () => sessions.map(s => ({ ...s, framework: 'fixture', model: 'Cedar' })),
      getSessionById: (id: string) => sessions.find(s => s.id === id), isSessionAlive: () => true,
    } } });
    const give = await request(app).post('/orders').set(auth).set('X-Instar-Session-Id', 'sid-a')
      .send({ assignee: 'telegram:202', softDeadlineAt: later(2), expectedResult: 'water', kind: 'routine' }).expect(201);
    const url = '/orders/' + give.body.orderId;
    const start = () => request(app).post(url + '/confirm').set(auth);
    const missing = await start().send({ start: true });
    expect(missing.status).toBe(409);
    expect(missing.body.detail).toContain('X-Instar-Session-Id');
    await start().set('X-Instar-Session-Id', 'sid-a').send({ start: true }).expect(409);
    for (const estimateMinutes of [0, -1, 1.5, '5', null, Number.MAX_SAFE_INTEGER + 1]) {
      await start().set('X-Instar-Session-Id', 'sid-b').send({ start: true, estimateMinutes }).expect(400);
    }
    const first = await start().set('X-Instar-Session-Id', 'sid-b').send({
      start: true, estimateMinutes: 5, at: '2001-01-01T00:00:00Z', run: { model: 'fake' },
    }).expect(200);
    expect(first.body.history.filter((event: { kind: string }) => event.kind !== 'handed-in')).toHaveLength(2);
    const starts = first.body.history.filter((event: { worker?: string }) => event.worker === 'start');
    expect(starts).toHaveLength(1);
    expect(starts[0]).toMatchObject({ estimateMinutes: 5, run: { model: 'cedar', framework: 'fixture', runType: 'interactive' } });
    expect(starts[0].at).not.toBe('2001-01-01T00:00:00Z');
    await request(app).post(url + '/deliver').set(auth).set('X-Instar-Session-Id', 'sid-b').send({ evidence: 'watered' }).expect(200);
    const read = await request(app).get('/projections/calibration').set(auth).expect(200);
    expect(read.body.groups[0]).toMatchObject({ model: 'cedar', estimateAtStart: { count: 1, status: 'too few' } });
    expect(read.text).not.toContain('watered');
    const closed = await request(app).get(url).set(auth).expect(200);
    expect(closed.body.history.find((e: { worker?: string }) => e.worker === 'start').estimateKind).toBe('work');
    expect(closed.body.history.at(-1)).not.toHaveProperty('timing');
    expect(read.body.groups[0]).toMatchObject({ unknownActivity: 1, observedGapShare: { count: 0 } });
  });
  async function classification(claudeSessionId?: string, jobSlug?: string) {
    const store = new AutonomousRunStore(tmpDir);
    const run = store.register({ topicId: '202', sessionId: 'framework-original', condition: 'check garden',
      workDir: tmpDir, startedAt: new Date().toISOString(), maxDurationMs: 600_000,
      baseRoots: [], scopeAccretion: { enabled: false, breakerK: 1 } });
    if (!run.ok) throw new Error('fixture registration failed');
    store.mapSession('framework-restarted', '202', run.runId);
    const running = sessions.map(s => s.id === 'sid-b' ? { ...s, claudeSessionId, jobSlug } : s);
    const { app } = await boot({ context: { sessionManager: {
      listRunningSessions: () => running,
      getSessionById: (id: string) => running.find(s => s.id === id), isSessionAlive: () => true,
    } } });
    const given = await request(app).post('/orders').set(auth).set('X-Instar-Session-Id', 'sid-a')
      .send({ assignee: 'telegram:202', softDeadlineAt: later(2), expectedResult: 'water', kind: 'routine' }).expect(201);
    const started = await request(app).post('/orders/' + given.body.orderId + '/confirm').set(auth)
      .set('X-Instar-Session-Id', 'sid-b').send({ start: true });
    expect(started.status).toBe(200);
    return started.body.history.at(-1).run.runType;
  }

  it('keeps a job distinct from another session running autonomously on the same topic', async () => {
    expect(await classification('framework-other', 'watering')).toBe('job');
  });

  it('recognizes an active run by the framework session id', async () => {
    expect(await classification('framework-original')).toBe('autonomous');
  });

  it('recognizes a replacement framework session mapped after restart', async () => {
    expect(await classification('framework-restarted')).toBe('autonomous');
  });

  it('reports an unmatched active topic without a framework id as unknown', async () => {
    expect(await classification()).toBe('unknown');
  });

  it('reports an unmapped framework id on an active topic as unknown', async () => {
    expect(await classification('framework-new')).toBe('unknown');
  });

  it('keeps calibration behind authentication and the order switch', async () => {
    const { app } = await boot({ enabled: false });
    expect((await request(app).get('/projections/calibration')).status).toBe(401);
    expect((await request(app).get('/projections/calibration').set(auth)).status).toBe(503);
  });
});
