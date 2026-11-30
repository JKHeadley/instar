// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Integration (docs/specs/app-conversations-in-the-pool.md §6): the production auth middleware, the
 * real routes and the real conversation service, with the pool's own seams driven per case.
 */
import { describe, it, expect, afterAll, afterEach, beforeAll, vi } from 'vitest';

// Condition (Chief 7fd1cf77): temporary state only. Every helper program is REFUSED and recorded, so no
// service here can reach a credential store or any other program; network sockets other than loopback too.
const refused = vi.hoisted(() => ({ programs: [] as string[], sockets: [] as string[] }));
vi.mock('node:child_process', async (orig) => {
  const real = await orig<typeof import('node:child_process')>();
  const no = (name: string) => (cmd: unknown) => { refused.programs.push(`${name} ${String(cmd)}`); throw new Error(`refused in this test: ${String(cmd)}`); };
  const over = { spawn: no('spawn'), spawnSync: no('spawnSync'), exec: no('exec'), execSync: no('execSync'), execFile: no('execFile'), execFileSync: no('execFileSync'), fork: no('fork') };
  return { ...real, ...over, default: { ...real, ...over } };
});
vi.mock('child_process', async () => await import('node:child_process'));
import net from 'node:net';
const realConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (this: net.Socket, ...args: unknown[]) {
  const first = (Array.isArray(args[0]) ? (args[0] as unknown[])[0] : args[0]) as { host?: string; path?: string } | number | string;
  const host = typeof first === 'object' ? (first?.host ?? (first?.path ? 'unix' : 'localhost')) : (typeof args[1] === 'string' ? args[1] : 'localhost');
  if (!['127.0.0.1', '::1', 'localhost'].includes(String(host))) { refused.sockets.push(String(host)); throw new Error(`refused socket: ${host}`); }
  return (realConnect as (...a: unknown[]) => net.Socket).apply(this, args);
} as typeof net.Socket.prototype.connect;
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { MobilePairingService, createMobilePairingRouter, deviceAuthenticator, type MobilePairingDeps } from '../../src/server/mobilePairingRoutes.js';
import { createMobileConversationRouter } from '../../src/server/mobileConversationRoutes.js';
import { AppConversationService } from '../../src/core/AppConversationService.js';
import { ConversationRegistry } from '../../src/core/ConversationRegistry.js';
import { createConversationBindAuth } from '../../src/core/conversationBindToken.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { STOP_NOT_CONFIRMED, NEEDS_UPDATE, createAppOwnerReceiver, parseAppForward, type AppPoolHandle } from '../../src/core/appConversationPool.js';
import { runAppMove, setAppPoolMoves, type AppMoveDeps } from '../../src/core/appConversationMove.js';
import { createDeliverMessageHandler } from '../../src/core/DeliverMessageHandler.js';
import { applyOwnershipAction, type SessionOwnershipRecord } from '../../src/core/SessionOwnership.js';
import type { InboundMessage, RouteOutcome } from '../../src/core/SessionRouter.js';
import type { AppDispatchInput } from '../../src/core/appInboundDispatch.js';
import type { MachineCapacity } from '../../src/core/types.js';

const HOST = 'echo.example.dev';
const dirs: string[] = [];
const cleanups: Array<() => void> = [];
beforeAll(() => { ProcessIntegrity.reset(); ProcessIntegrity.initialize('1.2.36', null); });
afterEach(() => setAppPoolMoves(null));
afterAll(() => {
  ProcessIntegrity.reset();
  for (const c of cleanups) c();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/app-conversations-pool.test.ts' });
});

function setup(opts: { sameDeviceAs?: { dir: string; dev: ReturnType<typeof makeDevice>; deviceId: string }; machine?: string; holds?: boolean; route?: (m: InboundMessage) => Promise<RouteOutcome> } = {}) {
  const machine = opts.machine ?? 'm_holder';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'app-pool-int-'));
  dirs.push(dir);
  if (opts.sameDeviceAs) {
    const from = path.join(opts.sameDeviceAs.dir, 'state'); const to = path.join(dir, 'state');
    fs.mkdirSync(to, { recursive: true });
    for (const f of fs.readdirSync(from)) if (/device/i.test(f) && f.endsWith('.json')) fs.copyFileSync(path.join(from, f), path.join(to, f));
  }
  const config = { projectName: 'echo', projectDir: dir, stateDir: dir, port: 0, authToken: 'tok-1', developmentAgent: true, sessions: {}, scheduler: {}, threadline: { ownerName: 'Justin' }, mobilePairing: { multiRoute: { enabled: false } } };
  const v = { holds: opts.holds ?? true, records: new Map<string, SessionOwnershipRecord>(), draining: false };
  const registry = new ConversationRegistry({ stateDir: dir, machineId: () => machine, isRecordingEnabled: () => true });
  const bindAuth = createConversationBindAuth(dir);
  const holdsLease = () => v.holds;
  const deps: MobilePairingDeps = { config: config as never, stateDir: dir, holdsLease };
  const pairing = new MobilePairingService(deps);
  pairing.nativeOn = true;
  cleanups.push(() => pairing.stop());
  const dispatched: AppDispatchInput[] = [];
  const routed: InboundMessage[] = [];
  const killed: string[] = [];
  const dropped: string[] = [];
  const pool: AppPoolHandle = {
    active: () => true,
    read: (k) => v.records.get(k) ?? null,
    gateOpenFor: () => true,
    drainRunning: () => v.draining,
    sessionRunning: () => false,
    closeLostSession: async () => ({ closed: true }),
    leaseHeldElsewhere: () => true,
    dropHeld: (k) => { dropped.push(k); },
    hasHeld: () => false,
    route: async (m) => {
      routed.push(m);
      if (opts.route) return opts.route(m);
      return { action: 'handled-locally', acked: true };
    },
  };
  const svc = new AppConversationService({
    stateDir: dir, machineId: () => machine, registry, requests: pairing.chatRequests()!, holdsLease, ownerName: () => 'Justin', pool: () => pool,
    killSession: (n) => { killed.push(n); return true; },
    dispatch: () => async (input) => { dispatched.push(input); svc.channels.register(String(input.alias), 'sess-app'); return 'delivered'; },
  });
  const ctx = {
    config, startTime: new Date(), scheduler: null, meshSelfId: machine,
    sessionManager: { listRunningSessions: () => [], killSession: () => true },
    state: { getJobState: () => null, getSession: () => null, queryEvents: () => [], getCoherenceJournal: () => undefined },
    conversationRegistry: registry, conversationBindAuth: bindAuth, appConversations: svc,
    sessionOwnershipRegistry: { read: (k: string) => v.records.get(k) ?? null, ownerOf: () => null }, topicPinStore: { get: () => null },
    machinePoolRegistry: { getCapacities: () => [] }, resolveRouterUrl: () => null,
  } as unknown as RouteContext;
  const app = express();
  app.use(express.json({ verify: (req, _res, buf) => { (req as unknown as { rawBody: Buffer }).rawBody = buf; } }));
  app.use(authMiddleware(() => 'tok-1', 'echo', undefined, deviceAuthenticator(pairing)));
  app.use(createRoutes(ctx));
  app.use(createMobileConversationRouter({ config: config as never, pairing, service: svc, machineId: () => machine }));
  app.use(createMobilePairingRouter(pairing, deps, ctx));
  const dev = opts.sameDeviceAs?.dev ?? makeDevice();
  let deviceId = opts.sameDeviceAs?.deviceId ?? '';
  if (!opts.sameDeviceAs) {
    const c = pairing.devices.createPending({ deviceName: 'iPhone', label: null, publicKey: dev.publicKey, host: HOST });
    if (!c.ok) throw new Error('setup');
    pairing.devices.applyConfirm(c.device.id, { ok: true });
    deviceId = c.device.id;
  }
  return { app, svc, registry, bindAuth, dev, deviceId, dir, dispatched, routed, killed, dropped, v, pairing, pool };
}
type Env = ReturnType<typeof setup>;
let tick = 0;
function signed(e: Env, method: 'POST', p: string, body: unknown) {
  const raw = Buffer.from(JSON.stringify(body));
  const time = String(Date.now() + (tick++ % 1000));
  const sig = e.dev.sign(canonicalString(e.deviceId, HOST, method, p, time, raw));
  return request(e.app).post(p).set('X-Instar-Device', e.deviceId).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig).set('Content-Type', 'application/json').send(raw.toString());
}
const rid = () => `${Date.now()}-${crypto.randomUUID()}`;
const bearer = (e: Env, p: string) => request(e.app).post(p).set('Authorization', 'Bearer tok-1').set('X-Instar-AgentId', 'echo');
async function create(e: Env) {
  const r = await signed(e, 'POST', '/mobile/conversations', { title: 'Trip', requestId: rid() });
  expect(r.status).toBe(200);
  return r.body.conversationKey as string;
}
const record = (key: string, over: Partial<SessionOwnershipRecord> = {}): SessionOwnershipRecord => ({ sessionKey: `app:${key}`, ownerMachineId: 'm_owner', ownershipEpoch: 5, status: 'active', nonce: 'n', timestamp: Date.now(), updatedAt: new Date().toISOString(), ...over });


/**
 * Question 4 (PR 4039 design review): the phone resends the SAME request id to a second machine after the
 * first machine's answer was lost. This file OBSERVES; it asserts setup only, and prints what each layer did.
 * Two observables, because they can differ: rows the person sees, and hand-offs to the agent.
 */
const { writeFileSync } = fs;
const results: Array<Record<string, unknown>> = [];
afterAll(() => { if (process.env.Q4_OUT) writeFileSync(process.env.Q4_OUT, JSON.stringify(results, null, 1)); console.log('Q4 ' + JSON.stringify({ results, refused }, null, 1)); expect(refused.programs, 'no helper program was attempted').toEqual([]); expect(refused.sockets, 'loopback only').toEqual([]); });

async function pair() {
  const a = setup({ machine: 'm_a' });
  const out: unknown[] = [];
  a.svc.store.setReplicationHook((ev) => { out.push(ev); });
  const b = setup({ machine: 'm_b', sameDeviceAs: { dir: a.dir, dev: a.dev, deviceId: a.deviceId } });
  const outB: unknown[] = [];
  b.svc.store.setReplicationHook((ev) => { outB.push(ev); });
  const key = await create(a);
  b.svc.ingestReplicated(out as never);
  expect(b.svc.liveConversation(key), 'setup: B knows the conversation').toBeTruthy();
  out.length = 0; outB.length = 0;
  return { a, b, key, out, outB };
}
const isDelivery = (e: unknown) => (e as { kind?: string }).kind === 'delivery';
/** Rows the phone would draw for these words, read through the phone's own history route. */
async function rows(e: Env, key: string, text: string): Promise<number> {
  const p = `/mobile/chat/app/${key}/messages`; const time = String(Date.now() + (tick++ % 1000));
  const sig = e.dev.sign(canonicalString(e.deviceId, HOST, 'GET', p, time, Buffer.alloc(0)));
  const r = await request(e.app).get(p).set('X-Instar-Device', e.deviceId).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig);
  expect(r.status, 'setup: history is readable').toBe(200);
  return (r.body.messages as Array<{ text?: string }>).filter((m) => m.text === text).length;
}

async function run(name: string, replicate: 'nothing' | 'message-only' | 'message-and-delivery') {
  const { a, b, key, out, outB } = await pair();
  const requestId = rid(); const body = { text: 'book the train', requestId };
  const ra = await signed(a, 'POST', `/mobile/chat/app/${key}`, body);
  expect(ra.status, 'setup: A delivered').toBe(200);
  expect(ra.body.deliveryState, 'setup: A delivered').toBe('delivered');
  expect(a.dispatched).toHaveLength(1);
  // A's answer is dropped here. The serving machine is now B.
  a.v.holds = false;
  if (replicate === 'message-only') b.svc.ingestReplicated(out.filter((e) => !isDelivery(e)) as never);
  if (replicate === 'message-and-delivery') b.svc.ingestReplicated(out as never);
  const before = b.svc.store.deliveryState(ra.body.messageId);
  const rb = await signed(b, 'POST', `/mobile/chat/app/${key}`, body);
  // The cut heals both ways.
  b.svc.ingestReplicated(out as never); a.svc.ingestReplicated(outB as never);
  const file = (e: Env) => { try { return JSON.parse(fs.readFileSync(path.join(e.dir, 'state', 'mobile-chat-requests.json'), 'utf8')).records; } catch { return 'no file'; } };
  const own = (e: Env) => { const r = file(e); return Array.isArray(r) ? r.filter((x: { requestId: string }) => x.requestId === requestId).map((x: { state: string; result?: { status: number; body?: { outcome?: string } } }) => ({ state: x.state, status: x.result?.status, outcome: x.result?.body?.outcome })) : r; };
  const deliveries = (o: unknown[]) => o.filter(isDelivery).map((e) => { const d = e as { messageId?: string; state?: string; machineId?: string }; return { state: d.state, machineId: d.machineId, sameMessage: d.messageId === ra.body.messageId }; });
  results.push({
    requestRecordOnA: own(a), requestRecordOnB: own(b), deliveryEventsWrittenByA: deliveries(out), deliveryEventsWrittenByB: deliveries(outB),
    handedOff: [...a.dispatched.map((d) => ({ on: 'A', messageId: d.messageId, text: d.text })), ...b.dispatched.map((d) => ({ on: 'B', messageId: d.messageId, text: d.text }))],
    case: name, bKnewDeliveryState: before, bRequestRecordBefore: 'none', bStatus: rb.status, bOutcome: rb.body.outcome, bError: rb.body.error ?? null,
    sameMessageId: rb.body.messageId === ra.body.messageId, reachedRouterOnB: b.routed.length,
    handOffsOnA: a.dispatched.length, handOffsOnB: b.dispatched.length, totalHandOffs: a.dispatched.length + b.dispatched.length,
    rowsOnA: await rows(a, key, body.text), rowsOnB: await rows(b, key, body.text),
    finalStateA: a.svc.store.deliveryState(ra.body.messageId), finalStateB: b.svc.store.deliveryState(ra.body.messageId),
  });
}

describe('question 4: the same request id on a second machine', () => {
  it('control: the same id again on A is handed off once', async () => {
    const { a, key } = await pair();
    const body = { text: 'book the train', requestId: rid() };
    await signed(a, 'POST', `/mobile/chat/app/${key}`, body);
    const again = await signed(a, 'POST', `/mobile/chat/app/${key}`, body);
    expect(again.status).toBe(200);
    expect(a.dispatched, 'the request record de-duplicates on one machine').toHaveLength(1);
    results.push({ case: 'control same machine', totalHandOffs: a.dispatched.length });
  });
  it('control: a new id on B is handed off, so the harness can see a second hand-off', async () => {
    const { b, key } = await pair();
    const r = await signed(b, 'POST', `/mobile/chat/app/${key}`, { text: 'another', requestId: rid() });
    expect(r.status).toBe(200);
    expect(b.dispatched).toHaveLength(1);
  });
  it('cut: nothing replicated', () => run('nothing replicated', 'nothing'));
  it('partial: the message replicated, its delivery not', () => run('message only', 'message-only'));
  it('healed: the message and its delivery replicated before the resend', () => run('message and delivery', 'message-and-delivery'));
});
