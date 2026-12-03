// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup (via the two-node harness teardown).
/**
 * Question 4 on the REAL routing path (follow-up to tests/integration/q4-same-id-two-machines.test.ts,
 * which stubbed pool.route). The phone resends the SAME request id to a second machine after the first
 * machine's answer was lost. This file OBSERVES: it asserts setup only, and prints what each layer did.
 *
 * Joined from two existing files:
 *  - q4-same-id-two-machines.test.ts: the production auth middleware, createRoutes, the real mobile
 *    conversation + pairing routes, AppConversationService, the same paired device on both machines,
 *    signed() requests, create(), conversation-event replication (setReplicationHook + ingestReplicated),
 *    helper-program and socket refusals, and the Q4 result printing.
 *  - tests/e2e/app-conversations-pool-alive.test.ts over tests/support/twoNodeOwnershipHarness.ts: two
 *    real AgentServers, durable ownership stores, the un-stubbed signed journal-sync hop + OwnershipApplier,
 *    and per machine the real SessionRouter, createDeliverMessageHandler, AppLeaseGate, SessionDrainRunner,
 *    runAppMove.
 *
 * REAL here: every HTTP route the phone touches; AppConversationService and its store; MobileChatRequestStore
 * (pairing.chatRequests()); SessionRouter (each machine's pool.route calls THAT machine's router);
 * createDeliverMessageHandler + createAppOwnerReceiver; the ownership registry/journal/replication hop;
 * AppLeaseGate; SessionDrainRunner; runAppMove; and the Durable Inbound Message Queue — QueueDrainLoop over
 * a real PendingInboundStore (SQLite) per machine — used exactly as src/commands/server.ts uses it, as the
 * router's queueMessage (enqueueLive, server.ts ~33990), as the deliver handler's recordReceipt /
 * alreadyReceived (recordRemoteReceipt / hasRemoteReceipt, server.ts ~30714 / ~30740), as the pool handle's
 * hasHeld / dropHeld (hasQueued / onOperatorStop, server.ts ~34335), and its app drain tail
 * (dispatchQueuedInbound + createAppDrainDeliver, server.ts ~34339).
 *
 * STUBBED (and why):
 *  - svc.deps.dispatch: the last seam before tmux injection (createAppInboundDispatch needs a live
 *    SessionManager/tmux). It records every hand-off — this is "what the agent would receive".
 *  - The router's deliverMessage transport: calls the peer's REAL deliver handler in process instead of a
 *    signed MeshRpc envelope (same as the e2e file). The handler and its receipts are real.
 *  - Lease holding: a boolean per machine (holds.v), as in both source files. There is no
 *    LeaseCoordinator here; the "lease moved" assertion reads that flag.
 *  - Machine capacities/liveness, placement (an app key is never placed), the drain runner's quiet check.
 *  - The AppPoolEnforcer is NOT run (it could release a record on the holder); noted in results.
 */
import { describe, it, expect, afterAll, beforeAll, vi } from 'vitest';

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
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { makeTwoNodeHarness, type HarnessNode, type TwoNodeHarness } from '../support/twoNodeOwnershipHarness.js';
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
import { SessionRouter } from '../../src/core/SessionRouter.js';
import { createDeliverMessageHandler } from '../../src/core/DeliverMessageHandler.js';
import { SessionDrainRunner } from '../../src/core/SessionDrainRunner.js';
import { AppLeaseGate, createAppOwnerReceiver, appForwardSenderValid, createAppDrainDeliver, dispatchQueuedInbound, type AppPoolHandle } from '../../src/core/appConversationPool.js';
import { runAppMove, type AppMoveDeps } from '../../src/core/appConversationMove.js';
import { QueueDrainLoop } from '../../src/core/QueueDrainLoop.js';
import { PendingInboundStore } from '../../src/core/PendingInboundStore.js';
import { DEFAULT_INBOUND_QUEUE_CONFIG, DEFAULT_HOLD_FOR_STABILITY_CONFIG } from '../../src/core/inboundQueueConfig.js';
import type { OwnershipAction, SessionOwnershipRecord } from '../../src/core/SessionOwnership.js';
import type { AppEvent } from '../../src/core/AppConversationStore.js';
import type { AppDispatchInput } from '../../src/core/appInboundDispatch.js';
import type { MachineCapacity } from '../../src/core/types.js';

const HOST = 'echo.example.dev';
const harnesses: TwoNodeHarness[] = [];
const cleanups: Array<() => void> = [];
beforeAll(() => { ProcessIntegrity.reset(); ProcessIntegrity.initialize('1.2.36', null); });

const results: Array<Record<string, unknown>> = [];
afterAll(async () => {
  ProcessIntegrity.reset();
  for (const c of cleanups) { try { c(); } catch { /* teardown best-effort */ } }
  for (const h of harnesses) { try { await h.teardown(); } catch { /* teardown best-effort */ } }
  if (process.env.Q4_OUT) fs.writeFileSync(process.env.Q4_OUT, JSON.stringify(results, null, 1));
  console.log('Q4 ' + JSON.stringify({ results, refused }, null, 1));
  expect(refused.programs, 'no helper program was attempted').toEqual([]);
  expect(refused.sockets, 'loopback only').toEqual([]);
}, 60_000);

const flush = () => new Promise((r) => setTimeout(r, 25));
let n = 0;

function capsFor(h: TwoNodeHarness, self: HarnessNode, peer: HarnessNode): MachineCapacity[] {
  const c = (id: string): MachineCapacity => ({ machineId: id, nickname: id === h.a.machineId ? 'Studio' : 'Laptop', online: true, clockSkewStatus: 'ok', seamlessnessFlagsReceivedAt: new Date(Date.now() + 60_000).toISOString(), seamlessnessFlags: { appConversationsPool: true, ws12DrainReceive: true, ws11DeliverReceive: true } }) as MachineCapacity;
  return [c(self.machineId), c(peer.machineId)];
}

/** Same journaling as the e2e file: every CAS is emitted as an app placement and flushed. */
function journalPlacement(node: HarnessNode, rk: string, r: { ok: boolean; record?: SessionOwnershipRecord }, reason: 'user-move' | 'released' | 'failover') {
  if (!r.ok || !r.record) return;
  const rec = r.record as SessionOwnershipRecord & { transferTo?: string; drainInFlight?: boolean; takeover?: boolean };
  node.journal.emitAppPlacement(rk, {
    owner: rec.ownerMachineId, epoch: rec.ownershipEpoch, reason: rec.status === 'released' ? 'released' : reason,
    ...(rec.status === 'released' ? { status: 'released' as const } : rec.status === 'transferring' ? { status: 'transferring' as const, ...(rec.transferTo ? { transferTo: rec.transferTo } : {}), ...(rec.timestamp ? { timestamp: rec.timestamp } : {}), ...(rec.drainInFlight ? { drainInFlight: true } : {}) } : {}),
    ...(rec.takeover ? { takeover: true } : {}),
  } as never);
  node.journal.flush();
}

interface DeliverCall { session: string; messageId: string; from: string; accepted: unknown }

/** The parts of the other machine this one reads; a narrow type keeps makeMachine's own return type non-circular. */
interface PeerView { node: HarnessNode; deliver: (msg: Record<string, unknown>) => Promise<unknown> }
interface SharedDevice { dir: string; dev: ReturnType<typeof makeDevice>; deviceId: string }
function makeMachine(h: TwoNodeHarness, node: HarnessNode, peer: () => PeerView, holdsLease: boolean, sameDeviceAs?: SharedDevice) {
  const machine = node.machineId;
  const dir = path.join(node.stateDir, 'app');
  fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
  if (sameDeviceAs) {
    const from = path.join(sameDeviceAs.dir, 'state'); const to = path.join(dir, 'state');
    for (const f of fs.readdirSync(from)) if (/device/i.test(f) && f.endsWith('.json')) fs.copyFileSync(path.join(from, f), path.join(to, f));
  }
  const config = { projectName: 'echo', projectDir: dir, stateDir: dir, port: 0, authToken: 'tok-1', developmentAgent: true, sessions: {}, scheduler: {}, threadline: { ownerName: 'Justin' }, mobilePairing: { multiRoute: { enabled: false } } };
  const holds = { v: holdsLease };
  const registry = new ConversationRegistry({ stateDir: dir, machineId: () => machine, isRecordingEnabled: () => true });
  const bindAuth = createConversationBindAuth(dir);
  const deps: MobilePairingDeps = { config: config as never, stateDir: dir, holdsLease: () => holds.v };
  const pairing = new MobilePairingService(deps);
  pairing.nativeOn = true;
  cleanups.push(() => pairing.stop());
  const requests = pairing.chatRequests()!;

  const dispatched: AppDispatchInput[] = [];
  const deliverCalls: DeliverCall[] = [];
  const drainCalls: Array<{ messageId: string; result: unknown }> = [];
  const queueCalls: Array<{ messageId: string; reason: string; result: string }> = [];
  const sessions = new Map<string, boolean>();
  const closes: string[] = [];
  const outbox: AppEvent[] = [];

  // Late-bound: the pool handle, router, queue and service reference each other.
  let router!: SessionRouter;
  let runner!: SessionDrainRunner;
  let gate!: AppLeaseGate;
  let queue!: QueueDrainLoop;

  const pool: AppPoolHandle = {
    active: () => true,
    read: (k) => node.registry.read(k),
    gateOpenFor: (k) => gate.openFor(k),
    drainRunning: (k) => runner.isRunning(k),
    sessionRunning: (s) => sessions.get(s) === true,
    closeLostSession: async (_k, s) => { closes.push(s); sessions.set(s, false); return { closed: true }; },
    // REAL: this machine's own SessionRouter.
    route: (msg) => router.route(msg),
    leaseHeldElsewhere: () => !holds.v,
    // As production (server.ts ~34335): the inbound queue.
    dropHeld: (rk) => { queue.onOperatorStop(rk); },
    hasHeld: (rk) => { try { return queue.hasQueued(rk); } catch { return false; } },
  };
  const svc: AppConversationService = new AppConversationService({
    stateDir: dir, machineId: () => machine, registry, requests, holdsLease: () => holds.v, ownerName: () => 'Justin', pool: () => pool,
    // app-send-replicated-repeat: the possible-repeat line, on unless a test turns it off; names the pool's machines.
    repeatLine: { enabled: () => repeatLineOn, machineName: (id) => (poolNames[id] ?? null) },
    killSession: (s) => { sessions.set(s, false); return true; },
    // STUB (the tmux seam): every hand-off to the agent lands here.
    dispatch: () => async (input) => {
      dispatched.push(input);
      const name = `sess-${machine}-${input.alias}`;
      sessions.set(name, true);
      svc.channels.register(String(input.alias), name, input.title);
      return 'delivered';
    },
  });
  svc.store.setReplicationHook((ev) => { outbox.push(ev as AppEvent); });

  // REAL durable inbound queue (QueueDrainLoop over PendingInboundStore, SQLite in this machine's state dir).
  const qstore = PendingInboundStore.open('echo', dir);
  cleanups.push(() => qstore.close());
  const appDrain = createAppDrainDeliver({ service: () => svc, routerReady: () => true, route: (msg) => router.route(msg) });
  queue = new QueueDrainLoop({
    store: qstore,
    qcfg: { ...DEFAULT_INBOUND_QUEUE_CONFIG, enabled: true, dryRun: false, minInterPassMs: 0 },
    hcfg: { ...DEFAULT_HOLD_FOR_STABILITY_CONFIG },
    selfMachineId: machine,
    holdsLease: () => holds.v,
    isStopped: () => false,
    dispatchInbound: async (msg, handover) => {
      const r = await dispatchQueuedInbound(msg as never, handover as never, { app: appDrain as never, local: null });
      drainCalls.push({ messageId: (msg as { messageId: string }).messageId, result: r });
      return r as never;
    },
    forceReplace: async () => false,
    holdVerdict: () => 'failover',
    clearPisRecord: () => undefined,
    reportLoss: () => undefined,
    reportPossiblyNotInjected: () => undefined,
    log: () => undefined,
    reportDegradation: () => undefined,
    now: () => Date.now(),
    mono: () => performance.now(),
    bootSessionId: `${machine}:boot`,
  });
  if (holdsLease) queue.onLeaseAcquired(null);

  const cas = (k: string, a: OwnershipAction, why: string) => {
    const r = node.registry.cas(a, { sessionKey: k, sender: machine, nonce: `${machine}:${why}:${++n}` });
    const out = r.ok ? { ok: true, record: r.record } : { ok: false };
    journalPlacement(node, k, out, a.type === 'force-claim' ? 'failover' : 'user-move');
    return out;
  };
  const receiver = createAppOwnerReceiver({ service: () => svc, storedEpoch: (k) => node.registry.read(k)?.ownershipEpoch ?? null, markInjected: () => undefined });
  // REAL deliver handler. Its receipts are production's FIRST tier: the inbound queue's remote receipt
  // (server.ts ~30714-30726 recordReceipt; ~30740 alreadyReceived). The e2e file's in-memory `seen` set
  // stands for this ledger (and for its fallbacks: messageLedger, then the in-process deliverSeenFallback).
  const deliverReal = createDeliverMessageHandler({
    ownerEpochOf: (s) => node.registry.read(s)?.ownershipEpoch ?? null,
    recordReceipt: (id, session) => queue.recordRemoteReceipt(session, id),
    validateSender: (env, s, p) => appForwardSenderValid(env, s, p),
    onAccepted: (c) => receiver.accepted(c.session, c.messageId, c.payload),
    refusal: { canServe: () => true, alreadyReceived: (id, session) => queue.hasRemoteReceipt(session, id) },
    app: { isApp: (c) => receiver.isApp(c.session), urgentAccepted: (c) => receiver.urgentAccepted(c.session, c.payload, c.ownershipEpoch), canTake: (c) => receiver.canTake(c.session), ingest: (c) => receiver.ingest(c.session, c.payload) },
  } as never);
  const deliver = async (cmd: { session: string; messageId: string }, from: string) => {
    const accepted = await (deliverReal as unknown as (c: unknown, s: string) => unknown)(cmd, from);
    deliverCalls.push({ session: cmd.session, messageId: cmd.messageId, from, accepted });
    return accepted;
  };
  router = new SessionRouter({
    selfMachineId: machine, placement: { decide: () => { throw new Error('an app conversation is never placed'); } } as never,
    machineRegistry: () => capsFor(h, node, peer().node),
    resolveOwnership: (k) => { const r = node.registry.read(k); if (!r) return { owner: null, epoch: 0, status: null }; return { owner: r.status === 'released' ? null : r.ownerMachineId, epoch: r.ownershipEpoch, status: r.status === 'released' ? null : (r.status as 'active') }; },
    isMachineAlive: () => true, casClaimOwnership: () => { throw new Error('never placed'); },
    // STUB transport only: the peer's real deliver handler, in process.
    deliverMessage: async (_t: string, env: { sessionKey: string; messageId: string; payload: unknown; ownershipEpoch: number; senderEnvelope: unknown }) => peer().deliver({ type: 'deliverMessage', session: env.sessionKey, messageId: env.messageId, payload: env.payload, ownershipEpoch: env.ownershipEpoch, senderEnvelope: env.senderEnvelope } as never, machine) as never,
    handleLocally: async () => undefined, spawnOnMachine: async () => { throw new Error('never placed'); },
    appNoRecordServedHere: (k: string) => svc.serves(k.slice('app:'.length)),
    // REAL: production's queueMessage (server.ts ~33990).
    queueMessage: (msg: { sessionKey: string; messageId: string; payload: unknown; senderEnvelope?: unknown; topicMetadata?: unknown }, reason: string) => {
      const out = queue.enqueueLive({ sessionKey: msg.sessionKey, messageId: msg.messageId, payload: typeof msg.payload === 'string' ? msg.payload : JSON.stringify(msg.payload ?? ''), senderEnvelope: (msg.senderEnvelope ?? null) as never, topicMetadata: msg.topicMetadata, media: null }, reason);
      queueCalls.push({ messageId: msg.messageId, reason, result: out.result });
      return out.result;
    },
    raiseAttention: () => undefined, sleep: async () => undefined,
  } as never);
  runner = new SessionDrainRunner({
    selfMachineId: machine, readOwnership: (k) => node.registry.read(k),
    cas: (a, c) => { const r = node.registry.cas(a, c); journalPlacement(node, c.sessionKey, r.ok ? { ok: true, record: r.record } : { ok: false }, 'user-move'); return r; },
    suspendAutonomousRun: () => ({ suspended: false }),
    sessionQuiet: () => true,
    emergencyStopActive: (k) => svc.emergencyMarked(k),
    onDrainEnded: (k) => svc.clearEmergency(k),
    terminateSession: async (k) => {
      const name = svc.sessionFor(k.slice('app:'.length));
      if (!name || sessions.get(name) !== true) return { terminated: false, skipped: 'no-local-session' };
      sessions.set(name, false); closes.push(name);
      return { terminated: true };
    },
    markInterrupted: () => undefined, notifyInterrupted: () => undefined,
    now: () => Date.now(), sleep: async () => undefined, nonce: () => `${machine}:drain:${++n}`,
  } as never, { drainBoundMs: 1000, pollMs: 1 });
  gate = new AppLeaseGate({ holdsLease: () => holds.v, peers: () => [peer().node.machineId], status: async () => ({ appOwned: peer().node.registry.all().filter((r) => r.ownerMachineId === peer().node.machineId && (r.status === 'active' || r.status === 'transferring')).map((r) => ({ key: r.sessionKey, epoch: r.ownershipEpoch, status: r.status })) }), storedEpoch: (k) => node.registry.read(k)?.ownershipEpoch ?? 0 } as never);

  // The phone's HTTP surface, exactly as Apple's setup().
  const ctx = {
    config, startTime: new Date(), scheduler: null, meshSelfId: machine,
    sessionManager: { listRunningSessions: () => [], killSession: () => true },
    state: { getJobState: () => null, getSession: () => null, queryEvents: () => [], getCoherenceJournal: () => undefined },
    conversationRegistry: registry, conversationBindAuth: bindAuth, appConversations: svc,
    sessionOwnershipRegistry: node.registry, topicPinStore: { get: () => null },
    machinePoolRegistry: { getCapacities: () => [] }, resolveRouterUrl: () => null,
  } as unknown as RouteContext;
  const app = express();
  app.use(express.json({ verify: (req, _res, buf) => { (req as unknown as { rawBody: Buffer }).rawBody = buf; } }));
  app.use(authMiddleware(() => 'tok-1', 'echo', undefined, deviceAuthenticator(pairing)));
  app.use(createRoutes(ctx));
  app.use(createMobileConversationRouter({ config: config as never, pairing, service: svc, machineId: () => machine }));
  app.use(createMobilePairingRouter(pairing, deps, ctx));
  const dev = sameDeviceAs?.dev ?? makeDevice();
  let deviceId = sameDeviceAs?.deviceId ?? '';
  if (!sameDeviceAs) {
    const c = pairing.devices.createPending({ deviceName: 'iPhone', label: null, publicKey: dev.publicKey, host: HOST });
    if (!c.ok) throw new Error('setup');
    pairing.devices.applyConfirm(c.device.id, { ok: true });
    deviceId = c.device.id;
  }
  return {
    node, dir, app, svc, registry, requests, pairing, dev, deviceId, holds, outbox, dispatched, deliverCalls, drainCalls, queueCalls, sessions, closes, cas, deliver,
    get router() { return router; }, get runner() { return runner; }, get gate() { return gate; }, get queue() { return queue; },
  };
}
type Machine = ReturnType<typeof makeMachine>;

let tick = 0;
function signed(e: Machine, method: 'POST', p: string, body: unknown) {
  const raw = Buffer.from(JSON.stringify(body));
  const time = String(Date.now() + (tick++ % 1000));
  const sig = e.dev.sign(canonicalString(e.deviceId, HOST, method, p, time, raw));
  return request(e.app).post(p).set('X-Instar-Device', e.deviceId).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig).set('Content-Type', 'application/json').send(raw.toString());
}
const rid = () => `${Date.now()}-${crypto.randomUUID()}`;
async function create(e: Machine) {
  const r = await signed(e, 'POST', '/mobile/conversations', { title: 'Trip', requestId: rid() });
  expect(r.status, 'setup: conversation created').toBe(200);
  return r.body.conversationKey as string;
}
/** Rows the phone would draw for these words, read through the phone's own history route. */
async function rows(e: Machine, key: string, text: string): Promise<number | string> {
  const p = `/mobile/chat/app/${key}/messages`; const time = String(Date.now() + (tick++ % 1000));
  const sig = e.dev.sign(canonicalString(e.deviceId, HOST, 'GET', p, time, Buffer.alloc(0)));
  const r = await request(e.app).get(p).set('X-Instar-Device', e.deviceId).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig);
  if (r.status !== 200) return `history ${r.status}`;
  return (r.body.messages as Array<{ text?: string }>).filter((m) => m.text === text).length;
}

interface World { h: TwoNodeHarness; A: Machine; B: Machine; key: string; rk: string }

/** Two machines, A holds the lease, a conversation created on A and replicated to B; outboxes cleared. */
async function world(): Promise<World> {
  const h = await makeTwoNodeHarness();
  harnesses.push(h);
  poolNames[h.a.machineId] = 'Studio'; poolNames[h.b.machineId] = 'Laptop';
  const ref: { A?: Machine; B?: Machine } = {};
  ref.A = makeMachine(h, h.a, () => ref.B!, true);
  ref.B = makeMachine(h, h.b, () => ref.A!, false, ref.A);
  const A = ref.A; const B = ref.B;
  await A.gate.tick();
  const key = await create(A);
  B.svc.ingestReplicated(A.outbox as never);
  expect(B.svc.liveConversation(key), 'setup: B knows the conversation').toBeTruthy();
  A.outbox.length = 0; B.outbox.length = 0;
  return { h, A, B, key, rk: `app:${key}` };
}

const moveDeps = (h: TwoNodeHarness, holder: Machine, other: Machine): AppMoveDeps => ({
  selfId: holder.node.machineId,
  capacity: (id) => capsFor(h, holder.node, other.node).find((c) => c.machineId === id),
  resolveMachine: (name) => capsFor(h, holder.node, other.node).find((c) => c.nickname === name || c.machineId === name)?.machineId ?? null,
  validNames: () => ['Studio', 'Laptop'],
  everyMachineFlagged: () => true, selfFlagged: () => true, selfDrainable: () => true,
  conversation: (k) => holder.svc.liveConversation(k), read: (k) => holder.node.registry.read(k), cas: holder.cas as never,
  sendDrain: async (owner, k, target, epoch) => {
    const m = owner === holder.node.machineId ? holder : other;
    const o = await m.runner.run({ sessionKey: k, target, senderObservedEpoch: epoch });
    return { ok: o.status.startsWith('drained'), status: o.status, reason: o.detail, claimLanded: o.claimLanded === true };
  },
  askOwner: async () => null, autonomousRun: async () => null, setMoveInFlight: () => undefined,
  leftBehindHere: (k) => holder.svc.leftBehind(k), afterMove: () => undefined, lastMoveAt: () => null, noteMoved: () => undefined, now: () => Date.now(),
} as never);

/** The un-stubbed ownership hop both ways (journal-sync over real HTTP + the applier). */
async function syncOwnership(w: World): Promise<void> {
  await w.h.replicate(w.A.node, w.B.node); w.h.applierTick(w.B.node);
  await w.h.replicate(w.B.node, w.A.node); w.h.applierTick(w.A.node);
}

/** Serving moves to B: a real move (drain on A, record names B, replicated), then the lease flag moves. */
async function servingMovesToB(w: World): Promise<Record<string, unknown>> {
  const { h, A, B, key, rk } = w;
  const moved = await runAppMove(moveDeps(h, A, B), { conversationKey: key, to: 'Laptop', confirm: false });
  expect(moved.status, `setup: the move answered ${JSON.stringify(moved.body)}`).toBe(200);
  await syncOwnership(w);
  A.holds.v = false; B.holds.v = true;
  B.queue.onLeaseAcquired(h.a.machineId);
  await A.gate.tick(); await B.gate.tick();
  A.svc.leaseTick(); B.svc.leaseTick();
  await flush();
  expect(A.holds.v, 'setup: A no longer holds the lease').toBe(false);
  expect(B.holds.v, 'setup: B holds the lease').toBe(true);
  expect(B.node.registry.read(rk), 'setup: B\'s ownership record names B').toMatchObject({ ownerMachineId: h.b.machineId, status: 'active' });
  expect(A.node.registry.read(rk), 'setup: A\'s ownership record names B').toMatchObject({ ownerMachineId: h.b.machineId, status: 'active' });
  return { moveBody: moved.body, recordOnB: B.node.registry.read(rk), closedOnA: [...A.closes], bServes: B.svc.serves(key), aServes: A.svc.serves(key) };
}

const isDelivery = (e: unknown) => (e as { kind?: string }).kind === 'delivery';
const deliveries = (o: unknown[], messageId: string) => o.filter(isDelivery).map((e) => { const d = e as { messageId?: string; state?: string; machineId?: string }; return { state: d.state, machineId: d.machineId, sameMessage: d.messageId === messageId }; });
const reqRecord = (m: Machine, requestId: string) => { const r = m.requests.get(m.deviceId, requestId); return r ? { state: r.state, status: r.result?.status ?? null, outcome: (r.result?.body as { outcome?: string; error?: string } | undefined)?.outcome ?? (r.result?.body as { error?: string } | undefined)?.error ?? null } : null; };
const handOffs = (m: Machine, label: string, messageId: string) => m.dispatched.filter((d) => d.messageId === messageId).map((d) => ({ on: label, messageId: d.messageId, text: d.text }));

async function observe(w: World, name: string, extra: Record<string, unknown>, o: { messageId: string; requestId: string; text: string; bBefore: Record<string, unknown>; rb: request.Response; moved?: Record<string, unknown>; outA: AppEvent[]; outB: AppEvent[] }) {
  const { A, B, key, rk } = w;
  // Let any forwarded onAccepted dispatch land, then give each queue one drain pass (custody rows only).
  await flush();
  const drainA = await A.queue.runDrainPass('q4').catch((e) => `threw ${String(e)}`);
  const drainB = await B.queue.runDrainPass('q4').catch((e) => `threw ${String(e)}`);
  await flush();
  const outA = [...o.outA, ...A.outbox]; const outB = [...o.outB, ...B.outbox];
  // The cut heals both ways before the phone reads history.
  B.svc.ingestReplicated(outA as never); A.svc.ingestReplicated(outB as never);
  const aH = handOffs(A, 'A', o.messageId); const bH = handOffs(B, 'B', o.messageId);
  results.push({
    case: name, ...extra,
    sameMessageId: o.rb.body.messageId === o.messageId,
    bStatus: o.rb.status, bOutcome: o.rb.body.outcome ?? null, bError: o.rb.body.error ?? null, bDeliveryState: o.rb.body.deliveryState ?? null,
    ...o.bBefore,
    requestRecordOnA: reqRecord(A, o.requestId), requestRecordOnB: reqRecord(B, o.requestId),
    handedOff: [...aH, ...bH], handOffsOnA: aH.length, handOffsOnB: bH.length, totalHandOffs: aH.length + bH.length,
    deliverHandlerCallsOnA: A.deliverCalls.filter((c) => c.messageId === o.messageId), deliverHandlerCallsOnB: B.deliverCalls.filter((c) => c.messageId === o.messageId),
    queueCallsOnA: A.queueCalls.filter((c) => c.messageId === o.messageId), queueCallsOnB: B.queueCalls.filter((c) => c.messageId === o.messageId),
    drainDispatchesOnA: A.drainCalls.filter((c) => c.messageId === o.messageId), drainDispatchesOnB: B.drainCalls.filter((c) => c.messageId === o.messageId),
    drainPassA: drainA, drainPassB: drainB,
    // The deliver handler's receipt ledger (what the e2e `seen` set stands for) — per machine, read from each SQLite store.
    remoteReceiptOnA: A.queue.hasRemoteReceipt(rk, o.messageId), remoteReceiptOnB: B.queue.hasRemoteReceipt(rk, o.messageId),
    deliveryEventsWrittenByA: deliveries(outA, o.messageId), deliveryEventsWrittenByB: deliveries(outB, o.messageId),
    rowsOnA: await rows(A, key, o.text), rowsOnB: await rows(B, key, o.text),
    finalStateA: A.svc.store.deliveryState(o.messageId), finalStateB: B.svc.store.deliveryState(o.messageId),
    ...(o.moved ? { servingMove: o.moved } : {}),
    enforcerRun: false,
  });
}

async function run(name: string, replicate: 'nothing' | 'message-only' | 'message-and-delivery') {
  const w = await world();
  const { A, B, key } = w;
  const requestId = rid(); const body = { text: 'book the train', requestId };
  const ra = await signed(A, 'POST', `/mobile/chat/app/${key}`, body);
  expect(ra.status, `setup: A delivered ${JSON.stringify(ra.body)}`).toBe(200);
  expect(ra.body.deliveryState, 'setup: A delivered').toBe('delivered');
  expect(handOffs(A, 'A', ra.body.messageId), 'setup: one hand-off on A').toHaveLength(1);
  const messageId = ra.body.messageId as string;
  // A's answer is dropped here. Keep A's send-time events aside (they are what replication would carry).
  const sendEvents = A.outbox.splice(0);
  const moved = await servingMovesToB(w);
  const outA = [...sendEvents, ...A.outbox.splice(0)];
  if (replicate === 'message-only') B.svc.ingestReplicated(sendEvents.filter((e) => !isDelivery(e)) as never);
  if (replicate === 'message-and-delivery') B.svc.ingestReplicated(sendEvents as never);
  const bBefore = { bRequestRecordBefore: reqRecord(B, requestId), bDeliveryStateBefore: B.svc.store.deliveryState(messageId) };
  const rb = await signed(B, 'POST', `/mobile/chat/app/${key}`, body);
  await observe(w, name, { replicated: replicate }, { messageId, requestId, text: body.text, bBefore, rb, moved, outA, outB: B.outbox.splice(0) });
  // app-send-replicated-repeat §2: the double still happens (nothing is skipped), and B's hand-off
  // carries the line exactly when A's earlier delivery reached B and the switch is on.
  // Deliberate: the double still happens. When CMT-133 suppresses it, these counts go red and are changed on purpose.
  expect(notesOn(A, messageId).length + notesOn(B, messageId).length, 'the message is still handed off twice: the line warns, it does not stop the duplicate').toBe(2);
  expect(notesOn(A, messageId), 'A\'s first hand-off has no line').toEqual([null]);
  const bNotes = notesOn(B, messageId);
  expect(bNotes, 'B hands the resend off once').toHaveLength(1);
  if (replicate === 'message-and-delivery' && repeatLineOn) {
    expect(bNotes[0]).toContain('This may be a repeat: this message was already handed to the agent at');
    expect(bNotes[0]).toContain(`(recorded by ${poolNames[w.h.a.machineId]})`);
    expect(bNotes[0]).toContain('If it was not, do it now.');
  } else {
    expect(bNotes[0], 'no line without A\'s delivery on record, or with the switch off').toBeNull();
  }
}

let repeatLineOn = true;
const poolNames: Record<string, string> = {};
const notesOn = (m: Machine, messageId: string) => m.dispatched.filter((d) => d.messageId === messageId).map((d) => (d as { repeatNote?: string }).repeatNote ?? null);

describe('question 4 on the real router: the same request id on a second machine', () => {
  it('control: the same id again on A is handed off once', async () => {
    const w = await world();
    const { A, key } = w;
    const body = { text: 'book the train', requestId: rid() };
    const first = await signed(A, 'POST', `/mobile/chat/app/${key}`, body);
    expect(first.status, 'setup: first send').toBe(200);
    const again = await signed(A, 'POST', `/mobile/chat/app/${key}`, body);
    expect(again.status).toBe(200);
    await flush();
    const messageId = first.body.messageId as string;
    expect(notesOn(A, messageId), 'the same id twice on one machine: one hand-off, no line').toEqual([null]);
    results.push({ case: 'control same machine', firstOutcome: first.body.outcome, againOutcome: again.body.outcome, handOffsOnA: handOffs(A, 'A', messageId).length, totalHandOffs: handOffs(A, 'A', messageId).length, requestRecordOnA: reqRecord(A, body.requestId), queueCallsOnA: A.queueCalls });
  }, 60_000);

  it('control: a new id on B (after serving moved to B) is handed off, so the harness can see a hand-off on B', async () => {
    const w = await world();
    const { B, key } = w;
    const moved = await servingMovesToB(w);
    const body = { text: 'another', requestId: rid() };
    const r = await signed(B, 'POST', `/mobile/chat/app/${key}`, body);
    expect(r.status, `setup: B answered ${JSON.stringify(r.body)}`).toBe(200);
    await flush();
    const messageId = r.body.messageId as string;
    expect(handOffs(B, 'B', messageId), 'setup: B hands a new id off').toHaveLength(1);
    expect(notesOn(B, messageId), 'a new id on B: no line').toEqual([null]);
    results.push({ case: 'control new id on B', bOutcome: r.body.outcome, handOffsOnB: handOffs(B, 'B', messageId).length, queueCallsOnB: B.queueCalls, servingMove: moved });
  }, 60_000);

  it('cut: nothing replicated', () => run('nothing replicated', 'nothing'), 60_000);
  it('partial: the message replicated, its delivery not', () => run('message only', 'message-only'), 60_000);
  it('healed: the message and its delivery replicated before the resend', () => run('message and delivery', 'message-and-delivery'), 60_000);
  it('healed, with the repeat-line switch off: today\'s hand-off, no line', async () => {
    repeatLineOn = false;
    try { await run('message and delivery, line off', 'message-and-delivery'); } finally { repeatLineOn = true; }
  }, 60_000);

  // app-send-replicated-repeat §5: an exact stop resent to B with A's events on record is never handed off.
  it('an exact stop resent to B after A handled it: no hand-off, so no line', async () => {
    const w = await world();
    const { A, B, key } = w;
    const requestId = rid(); const body = { text: '/stop', requestId };
    const ra = await signed(A, 'POST', `/mobile/chat/app/${key}`, body);
    expect(ra.status, `setup: A answered ${JSON.stringify(ra.body)}`).toBeLessThan(500);
    const messageId = ra.body.messageId as string;
    const sendEvents = A.outbox.splice(0);
    await servingMovesToB(w);
    B.svc.ingestReplicated([...sendEvents, ...A.outbox.splice(0)] as never);
    // The spec's case: an earlier `delivered` is on record for this message on B.
    B.svc.appendDelivery(key, messageId, 'delivered', `q4-stop-${requestId}`);
    expect(B.svc.store.deliveryEventsFor(messageId).some((e) => e.state === 'delivered'), 'setup: a delivered event on B').toBe(true);
    const rb = await signed(B, 'POST', `/mobile/chat/app/${key}`, body);
    await flush();
    expect(notesOn(A, messageId), 'A: the stop is never handed off').toEqual([]);
    expect(notesOn(B, messageId), 'B: the resent stop is never handed off, so it never carries the line').toEqual([]);
    expect(rb.status, `B took the stop path: ${JSON.stringify(rb.body)}`).toBe(ra.status);
    expect(ra.body.outcome, `setup: A answered the stop with an outcome ${JSON.stringify(ra.body)}`).toBeTruthy();
    expect(rb.body.outcome, 'B answers the resent stop as A answered the stop').toBe(ra.body.outcome);
  }, 60_000);

  // app-send-replicated-repeat §5: this machine's own repeat after its request record was lost (a restart)
  // really is handed off again, and the line names this machine.
  it('own request record lost: the same id is handed off again on that machine, with the line naming it', async () => {
    const w = await world();
    const { h, A, B, key } = w;
    A.holds.v = false; B.holds.v = true;
    B.queue.onLeaseAcquired(h.a.machineId);
    await A.gate.tick(); await B.gate.tick();
    A.svc.leaseTick(); B.svc.leaseTick();
    await flush();
    const requestId = rid(); const body = { text: 'book the train', requestId };
    const first = await signed(B, 'POST', `/mobile/chat/app/${key}`, body);
    await flush();
    const messageId = first.body.messageId as string;
    expect(notesOn(B, messageId), 'setup: one hand-off on B, no line').toEqual([null]);
    B.requests.release(B.deviceId, requestId);
    await signed(B, 'POST', `/mobile/chat/app/${key}`, body);
    await flush();
    const notes = notesOn(B, messageId);
    expect(notes).toHaveLength(2);
    expect(notes[1]).toContain('(recorded by Laptop)');
  }, 60_000);

  // app-send-replicated-repeat §5: the owner answers a second forward of a message it already received
  // `duplicate` from its receipt check, before any line or dispatch.
  it('a second forward the owner already received: answered duplicate, no second hand-off, no line', async () => {
    const w = await world();
    const { h, A, B, key } = w;
    // B owns the conversation (a real move), then A takes the lease back: a send on A is forwarded to B.
    await servingMovesToB(w);
    A.holds.v = true; B.holds.v = false;
    A.queue.onLeaseAcquired(h.b.machineId);
    await A.gate.tick(); await B.gate.tick();
    A.svc.leaseTick(); B.svc.leaseTick();
    await flush();
    const requestId = rid(); const body = { text: 'book the train', requestId };
    const first = await signed(A, 'POST', `/mobile/chat/app/${key}`, body);
    await flush();
    const messageId = first.body.messageId as string;
    const forwardsBefore = B.deliverCalls.filter((c) => c.messageId === messageId).length;
    expect(forwardsBefore, `setup: A forwarded to B ${JSON.stringify(first.body)}`).toBe(1);
    expect(notesOn(B, messageId), 'setup: B handed it off once, no line').toEqual([null]);
    // A lost its request record (a restart): the phone's resend is forwarded to B again.
    A.requests.release(A.deviceId, requestId);
    await signed(A, 'POST', `/mobile/chat/app/${key}`, body);
    await flush();
    const calls = B.deliverCalls.filter((c) => c.messageId === messageId);
    results.push({ case: 'second forward', forwardsBefore, calls, notesA: notesOn(A, messageId), notesB: notesOn(B, messageId) });
    expect(calls.length, 'the resend reached B\'s deliver handler again').toBe(2);
    expect(notesOn(B, messageId), 'B did not hand it off a second time, so no line').toEqual([null]);
    expect(notesOn(A, messageId)).toEqual([]);
  }, 60_000);

  // Saved on A before routing: A has lost the lease (no move record; B is the new holder), so A reserves,
  // appends, and answers 503 owner-unavailable without routing (mobileConversationRoutes.ts ~1082-1110, ~1177).
  // Then the phone retries the same id on B. Expected: exactly one hand-off.
  for (const replicate of ['nothing', 'message-only'] as const) {
    it(`saved on A, not routed; retried on B (${replicate} replicated)`, async () => {
      const w = await world();
      const { h, A, B, key, rk } = w;
      A.holds.v = false; B.holds.v = true;
      B.queue.onLeaseAcquired(h.a.machineId);
      await A.gate.tick(); await B.gate.tick();
      A.svc.leaseTick(); B.svc.leaseTick();
      await flush();
      expect(A.holds.v, 'setup: A no longer holds the lease').toBe(false);
      expect(B.holds.v, 'setup: B holds the lease').toBe(true);
      const requestId = rid(); const body = { text: 'book the train', requestId };
      const ra = await signed(A, 'POST', `/mobile/chat/app/${key}`, body);
      expect(ra.status, `setup: A answered ${JSON.stringify(ra.body)}`).toBe(503);
      expect(ra.body.error, 'setup: A saved it and did not route it').toBe('owner-unavailable');
      const messageId = ra.body.messageId as string;
      const sendEvents = A.outbox.splice(0);
      if (replicate === 'message-only') B.svc.ingestReplicated(sendEvents.filter((e) => !isDelivery(e)) as never);
      const bBefore = { bRequestRecordBefore: reqRecord(B, requestId), bDeliveryStateBefore: B.svc.store.deliveryState(messageId), aRoutedOrQueued: A.queueCalls.filter((c) => c.messageId === messageId).length, recordOnB: B.node.registry.read(rk), bServes: B.svc.serves(key) };
      const rb = await signed(B, 'POST', `/mobile/chat/app/${key}`, body);
      await observe(w, `saved on A, retried on B (${replicate})`, { replicated: replicate, aStatus: ra.status, aError: ra.body.error }, { messageId, requestId, text: body.text, bBefore, rb, outA: sendEvents, outB: B.outbox.splice(0) });
      expect(notesOn(B, messageId), 'saved on A without routing, retried on B: one hand-off, no line').toEqual([null]);
    }, 60_000);
  }
});
