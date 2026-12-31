/**
 * Two agents on one machine, two REAL servers on real ports, each with its own identity,
 * registry, token and delivery record. Only the start of a session is a stand-in.
 *
 * "Accepted" is answered before a session has the message, so the sender used to send it
 * again although it had arrived. Now the receiving server reports the handoff once.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, onTestFinished, vi } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { AgentServer } from '../../../src/server/AgentServer.js';
import { A2ADeliveryTracker } from '../../../src/threadline/A2ADeliveryTracker.js';
import { A2ARedeliverySentinel, createOutboxRedeliver } from '../../../src/monitoring/A2ARedeliverySentinel.js';
import { MessageStore } from '../../../src/messaging/MessageStore.js';
import { MessageFormatter } from '../../../src/messaging/MessageFormatter.js';
import { MessageDelivery } from '../../../src/messaging/MessageDelivery.js';
import { MessageRouter } from '../../../src/messaging/MessageRouter.js';
import { generateAgentToken, deleteAgentToken } from '../../../src/messaging/AgentTokenManager.js';
import { HandshakeManager } from '../../../src/threadline/HandshakeManager.js';
import { IdentityManager } from '../../../src/threadline/client/IdentityManager.js';
import { ThreadlineRouter, type ThreadlineHandleResult } from '../../../src/threadline/ThreadlineRouter.js';
import { decidePeerAdmission } from '../../../src/users/peerPlaceAdmission.js';
import { createTempProject, createMockSessionManager } from '../../helpers/setup.js';
import type { TempProject } from '../../helpers/setup.js';
import type { InstarConfig } from '../../../src/core/types.js';
import type { DeliveryResult, IMessageDelivery } from '../../../src/messaging/types.js';
import { localSenderFromIdentity, makeLocalEnvelope, registerKnownAgent, signEnvelope, type LocalSender } from '../../helpers/localEnvelope.js';

vi.mock('../../../src/core/AgentRegistry.js', async (orig) => {
  const actual = await orig<typeof import('../../../src/core/AgentRegistry.js')>();
  return { ...actual, listAgents: vi.fn(() => []) };
});

const AUTH = 'handoff-e2e-auth';
/** Written out here: what another agent reads is fixed, whatever the reason was. */
const DECLINED = 'The receiving agent declined this message. Check that the agents are paired and allowed to communicate.';
const REACHED: ThreadlineHandleResult = { handled: true, accepted: true, delivered: true, spawned: true };
const HELD: ThreadlineHandleResult = { handled: true, accepted: true, delivered: false, queued: true };

interface Agent {
  name: string; project: TempProject; config: InstarConfig; server: AgentServer; store: MessageStore; router: MessageRouter;
  tracker: A2ADeliveryTracker; token: string; port: number; identity: LocalSender;
  handle: ReturnType<typeof vi.fn<(envelope: unknown) => Promise<ThreadlineHandleResult>>>;
  /** What the server uses as its router; a case can put the real door in. */
  door: Partial<ThreadlineRouter>;
}

async function start(name: string): Promise<Agent> {
  const project = createTempProject();
  const dir = path.join(project.stateDir, 'messages');
  fs.mkdirSync(dir, { recursive: true });
  const store = new MessageStore(dir);
  await store.initialize();
  const delivery = new MessageDelivery(new MessageFormatter(), {
    getForegroundProcess: () => 'bash', isSessionAlive: () => true, hasActiveHumanInput: () => false, sendKeys: () => true, getOutputLineCount: () => 100,
  } as never);
  const router = new MessageRouter(store, delivery, { localAgent: name, localMachine: 'test-machine', serverUrl: 'http://localhost:0' });
  const identity = localSenderFromIdentity(name, new IdentityManager(project.stateDir).getOrCreate());
  const token = generateAgentToken(name);
  const config = {
    projectName: name, projectDir: project.dir, stateDir: project.stateDir, port: 0, authToken: AUTH,
    requestTimeoutMs: 20_000, version: '0.9.81', developmentAgent: true,
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
    messaging: [], monitoring: {}, updates: {}, users: [], threadline: {},
  } as unknown as InstarConfig;
  const tracker = A2ADeliveryTracker.openMemory();
  const handle = vi.fn(async (_envelope: unknown): Promise<ThreadlineHandleResult> => REACHED);
  const door = { handleInboundMessage: handle } as Partial<ThreadlineRouter>;
  const server = new AgentServer({
    config, sessionManager: createMockSessionManager() as never, state: project.state, messageRouter: router,
    handshakeManager: new HandshakeManager(project.stateDir, name), a2aDeliveryTracker: tracker,
    threadlineRouter: door as never,
  } as never);
  await server.start();
  const port = (server as unknown as { server: { address(): { port: number } } }).server.address().port;
  return { name, project, config, server, store, router, tracker, token, port, identity, handle, door };
}

async function stop(a: Agent | undefined): Promise<void> {
  if (!a) return;
  await a.server.stop();
  a.tracker.close();
  await a.store.destroy();
  deleteAgentToken(a.name);
  a.project.cleanup();
}

describe('handoff receipt between two agents on one machine', () => {
  let asks: Agent;
  let works: Agent;

  beforeAll(async () => {
    asks = await start(`handoff-asks-${process.pid}`);
    works = await start(`handoff-works-${process.pid}`);
    registerKnownAgent(asks.project.stateDir, works.identity, { port: works.port });
    registerKnownAgent(works.project.stateDir, asks.identity, { port: asks.port });
  }, 60_000);
  afterAll(async () => { await stop(asks); await stop(works); });

  const checks = (how: 'off' | 'watched' | 'enforced') => {
    for (const a of [asks, works]) {
      a.config.threadline!.localRouteSignature = how === 'off' ? { enabled: false } : how === 'enforced' ? { enabled: true, dryRun: false } : undefined;
    }
  };
  beforeEach(() => {
    checks('watched');
    for (const a of [asks, works]) { a.handle.mockReset(); a.handle.mockResolvedValue(REACHED); }
  });

  const sends = async (from: Agent, to: Agent, threadId?: string): Promise<{ messageId: string; threadId: string }> => {
    const res = await request(from.server.getApp()).post('/threadline/relay-send').set('Authorization', `Bearer ${AUTH}`)
      .send({ targetAgent: to.name, message: `fictional task ${crypto.randomUUID()}`, ...(threadId ? { threadId } : {}) }).expect(200);
    expect(res.body).toMatchObject({ success: true, deliveryPath: 'local' });
    return res.body;
  };
  const confirmed = (a: Agent, id: string) => vi.waitFor(() => expect(a.tracker.get(id)?.handedOffAt).toBeTruthy(), { timeout: 10_000, interval: 20 });

  it.each(['off', 'watched', 'enforced'] as const)('signature check %s: the sender learns that a session has the message, in both directions', async (how) => {
    checks(how);
    for (const [from, to] of [[asks, works], [works, asks]] as const) {
      from.handle.mockClear();
      const { messageId } = await sends(from, to);
      await confirmed(from, messageId);
      expect(from.handle).not.toHaveBeenCalled();
      expect((await from.router.getInbox(from.name, {})).filter((e) => (e.message as { inReplyTo?: string }).inReplyTo === messageId)).toEqual([]);
    }
  });

  it('a receipt is no answer: the message still waits and the silence keeps its time', async () => {
    const clocks = () => { const h = asks.tracker.peerHealth(works.identity.fingerprint); return [h.lastAckedAt, h.lastInboundAt]; };
    const before = clocks();
    const { messageId } = await sends(asks, works);
    await confirmed(asks, messageId);
    expect(asks.tracker.get(messageId)).toMatchObject({ state: 'awaiting-ack', ackedAt: null });
    expect(clocks()).toEqual(before);
  });

  it('the row is there before the receipt, also when the handoff is instant and the sender is slow afterwards', async () => {
    const add = asks.store.save.bind(asks.store);
    const slow = vi.spyOn(asks.store, 'save').mockImplementation(async (e) => { await new Promise((r) => setTimeout(r, 300)); return add(e); }); // fixed-wait-ok: the slow sender this case is about
    try {
      const { messageId } = await sends(asks, works);
      await confirmed(asks, messageId);
    } finally { slow.mockRestore(); }
  });

  it('a message that no session has gets no receipt', async () => {
    works.handle.mockResolvedValueOnce(HELD);
    const held = await sends(asks, works);
    const next = await sends(asks, works);
    await confirmed(asks, next.messageId);
    expect(asks.tracker.get(held.messageId)).toMatchObject({ state: 'awaiting-ack', handedOffAt: null });
  });

  it('a message typed into a busy session is confirmed only once it has left the prompt', async () => {
    let settle!: (v: { delivered: boolean; reason: string }) => void;
    works.handle.mockResolvedValueOnce({ handled: true, accepted: true, delivered: false, deliveryPending: new Promise((r) => { settle = r; }) });
    works.handle.mockResolvedValueOnce({ handled: true, accepted: true, delivered: false, deliveryPending: Promise.resolve({ delivered: false, reason: 'stuck' }) });
    const busy = await sends(asks, works);
    const stuck = await sends(asks, works);
    const next = await sends(asks, works);
    await confirmed(asks, next.messageId);
    expect(asks.tracker.get(busy.messageId)?.handedOffAt).toBeNull();
    settle({ delivered: true, reason: 'left-prompt' });
    await confirmed(asks, busy.messageId);
    expect(asks.tracker.get(stuck.messageId)?.handedOffAt).toBeNull();
  });

  describe('with the real router behind the receiving server', () => {
    /** The conversation runs in `window-1`; what that session is and what its terminal answers is set by the case. */
    function realRouter(oneShot: Set<string>, typing: Pick<DeliveryResult, 'queuedNotTyped'>) {
      const entries = new Map<string, Record<string, unknown>>();
      const deliverToSession = vi.fn(async (): Promise<DeliveryResult> => ({ success: true, phase: 'delivered', shouldRetry: false, ...typing }));
      const delivery: Pick<IMessageDelivery, 'deliverToSession' | 'isOneShotRun'> = { deliverToSession, isOneShotRun: (name) => oneShot.has(name) };
      const evaluate = vi.fn(async () => ({ approved: true, sessionId: 's', tmuxSession: 'window-2', reason: 'ok' }));
      const router = new ThreadlineRouter(
        { getThread: async () => null } as never, { evaluate, handleDenial: vi.fn() } as never,
        {
          get: (id: string) => entries.get(id) ?? null, save: (id: string, e: Record<string, unknown>) => { entries.set(id, e); },
          getBySessionName: () => [], getBySessionUuid: () => [], listActive: () => [],
        } as never, {} as never, { localAgent: works.name, localMachine: 'test-machine' },
        delivery as IMessageDelivery,
      );
      router.keepHeldMessages({ stateDir: works.project.stateDir, askSenderNow: () => ({ admit: true }) });
      works.handle.mockImplementationOnce(async (envelope) => {
        const { threadId } = (envelope as { message: { threadId: string } }).message;
        entries.set(threadId, { uuid: 'uuid-1', sessionName: 'window-1', remoteAgent: asks.name, subject: 'Garden plan', state: 'active', messageCount: 1 });
        return router.handleInboundMessage(envelope as never);
      });
      return { router, deliverToSession, evaluate };
    }

    it('a one-time run is working: no receipt while the message waits, one when its conversation has started again', async () => {
      const oneShot = new Set(['window-1']);
      const { router, deliverToSession, evaluate } = realRouter(oneShot, {});
      const waits = await sends(asks, works);
      const next = await sends(asks, works);
      await confirmed(asks, next.messageId);
      expect(deliverToSession).not.toHaveBeenCalled();
      expect(asks.tracker.get(waits.messageId)).toMatchObject({ state: 'awaiting-ack', handedOffAt: null });
      oneShot.clear();
      router.onSessionComplete('window-1', 'uuid-1');
      await confirmed(asks, waits.messageId);
      expect(evaluate).toHaveBeenCalledTimes(1);
    });

    it('a session that only queued the text: no receipt', async () => {
      const { deliverToSession, evaluate } = realRouter(new Set(), { queuedNotTyped: true });
      const queued = await sends(asks, works);
      const next = await sends(asks, works);
      await confirmed(asks, next.messageId);
      expect(deliverToSession).toHaveBeenCalledTimes(1);
      expect(evaluate).not.toHaveBeenCalled();
      expect(asks.tracker.get(queued.messageId)).toMatchObject({ state: 'awaiting-ack', handedOffAt: null });
    });
  });

  it('a session that writes to an agent it is not paired with reads that its message was declined; once paired it is taken', async () => {
    checks('enforced');
    let source = 'setup-default';
    const router = new ThreadlineRouter(
      { getThread: async () => null } as never, {} as never,
      { get: () => null, ownership: () => ({ owner: null }), claimOwner: (_id: string, fp: string) => ({ owner: fp }) } as never,
      {} as never, { localAgent: works.name, localMachine: 'test-machine' },
    );
    router.setPeerPlacePolicy({
      active: () => true, hasStoredMessages: async () => false,
      admit: (fingerprint: string | null) => decidePeerAdmission({ multiPerson: true, fingerprint, trust: { source, level: 'verified' }, refuseAgentSessions: false, scopedSessionsReady: true }),
    } as never);
    works.door.threadForLocalInbound = router.threadForLocalInbound.bind(router);
    try {
      expect(await sends(asks, works)).toMatchObject({ accepted: false, delivered: false, deliveryOutcome: `error: ${DECLINED}` });
      source = 'mutual-verified';
      expect(await sends(asks, works)).toMatchObject({ accepted: true, deliveryOutcome: 'accepted for async processing' });
    } finally { delete works.door.threadForLocalInbound; }
  });

  it('a sender of an older version gets nothing it did not ask for', async () => {
    const old = signEnvelope(makeLocalEnvelope(asks.name, works.name), asks.identity);
    asks.tracker.recordSent({ messageId: old.message.id, peerFp: works.identity.fingerprint, threadId: old.message.threadId, transport: 'local' });
    await request(works.server.getApp()).post('/messages/relay-agent').set('Authorization', `Bearer ${works.token}`).send(old).expect(200);
    const next = await sends(asks, works);
    await confirmed(asks, next.messageId);
    expect(works.handle).toHaveBeenCalledTimes(2);
    expect(asks.tracker.get(old.message.id)?.handedOffAt).toBeNull();
  });

  function retryCase(transport = 'local', state = 'connected') {
    checks('enforced');
    // Keep the servers' real identities and ports. Only the relay connection is simulated.
    const realFetch = globalThis.fetch;
    const posts = vi.fn();
    const probe = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (String(input).endsWith('/messages/relay-agent') && init?.method === 'POST') posts();
      const response = await realFetch(input, init);
      if (!String(input).endsWith('/threadline/health') || !response.ok) return response;
      return Response.json({ ...(await response.json() as object), relay: { state } });
    });
    onTestFinished(() => { probe.mockRestore(); });
    const messageId = crypto.randomUUID();
    const threadId = crypto.randomUUID();
    const peerFp = works.identity.fingerprint;
    const letter = { to: works.name, threadId, text: crypto.randomUUID() };
    const tracker = asks.tracker;
    tracker.recordSent({ messageId, peerFp, peerName: works.name, threadId, transport });
    const relay = vi.fn((_peer: string) => crypto.randomUUID());
    let now = Date.now();
    const sentinel = new A2ARedeliverySentinel({
      tracker, now: () => now,
      reconcileReply: e => e.messageId === messageId ? { kind: 'pending', reason: 'complete-history' } : { kind: 'unknown', reason: 'history-unavailable' },
      redeliver: createOutboxRedeliver({
        local: { projectName: asks.name, stateDir: asks.project.stateDir, port: asks.port, tracker },
        readOutboxEntry: id => id === messageId ? letter : null,
        sendAuto: relay,
        recordRedelivery: (e, copy) => { tracker.recordRedeliveryCopy(e.messageId, copy, e.peerFp, e.threadId); },
      }),
    }, { enabled: true, ttlMs: 60_000, maxAttempts: 3 });
    const sweep = () => { now += 3_600_000; return sentinel.tick(); };
    return { messageId, relay, posts, sweep, row: () => tracker.get(messageId) };
  }

  it('a signed retry reaches one session and stops further copies without answering', async () => {
    const { messageId, relay, sweep, row } = retryCase();
    const clocks = () => { const h = asks.tracker.peerHealth(works.identity.fingerprint); return [h.lastAckedAt, h.lastInboundAt]; };
    const before = clocks();
    await Promise.all([sweep(), sweep()]);
    expect(relay).not.toHaveBeenCalled();
    await confirmed(asks, messageId);
    await sweep();
    expect(works.handle).toHaveBeenCalledTimes(1);
    expect(row()).toMatchObject({ attempts: 2, state: 'awaiting-ack', ackedAt: null });
    expect(clocks()).toEqual(before);
    expect(relay).not.toHaveBeenCalled();
  }, 30_000);

  it('a queued local retry stays eligible without an immediate relay copy', async () => {
    works.handle.mockResolvedValueOnce(HELD);
    const { relay, sweep, row } = retryCase();
    expect((await sweep()).redelivered).toBe(1);
    expect(relay).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(works.handle).toHaveBeenCalledTimes(1), { timeout: 10_000 });
    expect(row()).toMatchObject({ attempts: 2, handedOffAt: null });
    const retry = vi.spyOn(asks.tracker, 'recordRedeliveryCopy');
    try {
      await sweep();
      expect(retry).toHaveBeenCalledTimes(1);
    } finally { retry.mockRestore(); }
    expect(row()).toMatchObject({ attempts: 3, handedOffAt: null });
    await sweep();
    expect(row()).toMatchObject({ attempts: 3, state: 'escalated' });
    expect(relay).not.toHaveBeenCalled();
  }, 30_000);

  it('a lost retry receipt leaves the original retry limit in force', async () => {
    const { relay, sweep, row } = retryCase();
    const lost = vi.spyOn(asks.tracker, 'recordHandoffReceipt').mockReturnValue(false);
    try {
      await sweep();
      expect(relay).not.toHaveBeenCalled();
      await vi.waitFor(() => expect(lost).toHaveBeenCalledTimes(1), { timeout: 10_000 });
      await sweep();
      await sweep();
      expect(row()).toMatchObject({ attempts: 3, state: 'escalated', handedOffAt: null });
      expect(relay).not.toHaveBeenCalled();
    } finally { lost.mockRestore(); }
  }, 30_000);

  it('a matching neighbour on standby gets no local post and the relay gets one retry', async () => {
    const { relay, posts, sweep, row } = retryCase('local', 'not-configured');
    expect((await sweep()).redelivered).toBe(1);
    expect(posts).not.toHaveBeenCalled();
    expect(relay).toHaveBeenCalledTimes(1);
    expect(relay.mock.calls[0][0]).toBe(works.identity.fingerprint);
    expect(works.handle).not.toHaveBeenCalled();
    expect(row()).toMatchObject({ attempts: 2, handedOffAt: null });
  });

  it('a changed local identity gets no local post and the relay retries the original fingerprint once', async () => {
    const { relay, posts, sweep, row } = retryCase();
    registerKnownAgent(asks.project.stateDir, works.identity, { port: asks.port });
    try {
      expect((await sweep()).redelivered).toBe(1);
      expect(posts).not.toHaveBeenCalled();
      expect(relay).toHaveBeenCalledTimes(1);
      expect(relay.mock.calls[0][0]).toBe(works.identity.fingerprint);
      expect(asks.handle).not.toHaveBeenCalled();
      expect(row()).toMatchObject({ attempts: 2, handedOffAt: null });
    } finally {
      registerKnownAgent(asks.project.stateDir, works.identity, { port: works.port });
    }
  });

  it('a relay original stays on the relay even with a matching neighbour', async () => {
    const { relay, sweep, row } = retryCase('relay');
    await sweep();
    expect(relay).toHaveBeenCalledTimes(1);
    expect(works.handle).not.toHaveBeenCalled();
    expect(row()).toMatchObject({ attempts: 2, handedOffAt: null });
  });

  it('three taken messages stay awaiting an answer without delivery recovery', async () => {
    const taken = [await sends(asks, works), await sends(asks, works), await sends(asks, works)];
    for (const m of taken) await confirmed(asks, m.messageId);
    const again: string[] = [];
    const warned: string[] = [];
    const thisCase = new Set(taken.map(message => message.messageId));
    let now = Date.now();
    const sentinel = new A2ARedeliverySentinel({ reconcileReply: entry => thisCase.has(entry.messageId) ? { kind: 'pending', reason: 'complete-history' } : { kind: 'unknown', reason: 'history-unavailable' }, peerMayBeReportedSilent: () => true,
      tracker: asks.tracker, now: () => now,
      redeliver: (e) => { again.push(e.messageId); return true; },
      raiseAttention: item => { warned.push(item.body); },
    }, { enabled: true, ttlMs: 60_000, maxAttempts: 3, backoffBaseMs: 1000 });
    for (let i = 0; i < 3; i++) { now += 3_600_000; await sentinel.tick(); }
    for (const m of taken) {
      expect(again).not.toContain(m.messageId);
      expect(asks.tracker.get(m.messageId)?.state).toBe('awaiting-ack');
      expect(asks.tracker.get(m.messageId)?.attempts).toBe(1);
      expect(asks.tracker.get(m.messageId)?.escalatedAt).toBeNull();
    }
    expect(warned).toEqual([]);
  });
});
