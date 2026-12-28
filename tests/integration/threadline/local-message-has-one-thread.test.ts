/**
 * One thread for one local message, through the REAL `POST /messages/relay-agent`, with the
 * real router, thread store, thread log, inbox, delivery record, reply gate and reply check.
 * Only the start of a session is a stand-in: it keeps the prompt.
 *
 * The router moves a message whose sender does not own the thread it names. The route had
 * already used the named thread by then. All agents here are made up.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { AgentServer } from '../../../src/server/AgentServer.js';
import { ExternalOperationGate } from '../../../src/core/ExternalOperationGate.js';
import { MessageStore } from '../../../src/messaging/MessageStore.js';
import { MessageFormatter } from '../../../src/messaging/MessageFormatter.js';
import { MessageDelivery } from '../../../src/messaging/MessageDelivery.js';
import { MessageRouter } from '../../../src/messaging/MessageRouter.js';
import { generateAgentToken, deleteAgentToken } from '../../../src/messaging/AgentTokenManager.js';
import { A2ADeliveryTracker } from '../../../src/threadline/A2ADeliveryTracker.js';
import { AgentTrustManager } from '../../../src/threadline/AgentTrustManager.js';
import { HandshakeManager } from '../../../src/threadline/HandshakeManager.js';
import { ThreadlineRouter } from '../../../src/threadline/ThreadlineRouter.js';
import { ThreadResumeMap } from '../../../src/threadline/ThreadResumeMap.js';
import { ConversationStore } from '../../../src/threadline/ConversationStore.js';
import { ThreadLog } from '../../../src/threadline/ThreadLog.js';
import { ThreadMessageRecorder } from '../../../src/threadline/recordThreadMessage.js';
import { ListenerSessionManager } from '../../../src/threadline/ListenerSessionManager.js';
import { WarrantsReplyGate } from '../../../src/threadline/WarrantsReplyGate.js';
import { createThreadlineReapRecovery } from '../../../src/threadline/ThreadlineReapRecovery.js';
import { createTempProject, createMockSessionManager } from '../../helpers/setup.js';
import type { TempProject } from '../../helpers/setup.js';
import type { InstarConfig } from '../../../src/core/types.js';
import { expectNoReceiptRetryOrSilence } from '../../helpers/replyRecoveryAssertions.js';
import { createLocalSender, makeLocalEnvelope, registerKnownAgent, signEnvelope, type LocalSender } from '../../helpers/localEnvelope.js';

vi.mock('../../../src/core/AgentRegistry.js', async (orig) => {
  const actual = await orig<typeof import('../../../src/core/AgentRegistry.js')>();
  return { ...actual, listAgents: vi.fn(() => []) };
});

const NAME = `one-thread-int-${process.pid}`;
const AUTH = 'one-thread-int-auth';
/** Written out here: what another agent reads is fixed, whatever the reason was. */
const DECLINED = 'The receiving agent declined this message. Check that the agents are paired and allowed to communicate.';

/** While the session of a thread runs, its record is found without a transcript. */
class RunningSessions extends ThreadResumeMap {
  protected override sessionAlive(): boolean { return true; }
}

describe('a local message has one thread — the real local route', () => {
  let project: TempProject;
  let config: InstarConfig;
  let server: AgentServer;
  let app: ReturnType<AgentServer['getApp']>;
  let messageStore: MessageStore;
  let messageRouter: MessageRouter;
  let router: ThreadlineRouter;
  let listener: ListenerSessionManager;
  let conversations: ConversationStore;
  let threads: ThreadResumeMap;
  let log: ThreadLog;
  let tracker: A2ADeliveryTracker;
  let token: string;
  let alice: LocalSender;
  let bruno: LocalSender;
  let severalPeople = false;
  let ruleWorks = true;
  let startWorks = true;
  const starts: Array<{ context: string }> = [];
  const waiters = new Map<string, unknown>();
  const flows: Array<string | undefined> = [];

  beforeAll(async () => {
    project = createTempProject();
    const messagingDir = path.join(project.stateDir, 'messages');
    fs.mkdirSync(messagingDir, { recursive: true });
    messageStore = new MessageStore(messagingDir);
    await messageStore.initialize();
    const delivery = new MessageDelivery(new MessageFormatter(), {
      getForegroundProcess: () => 'bash', isSessionAlive: () => true, hasActiveHumanInput: () => false, sendKeys: () => true, getOutputLineCount: () => 100,
    } as never);
    messageRouter = new MessageRouter(messageStore, delivery, { localAgent: NAME, localMachine: 'test-machine', serverUrl: 'http://localhost:0' });
    token = generateAgentToken(NAME);
    config = {
      projectName: NAME, projectDir: project.dir, stateDir: project.stateDir, port: 0, authToken: AUTH,
      requestTimeoutMs: 20_000, version: '0.9.81', developmentAgent: true,
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      messaging: [], monitoring: {}, updates: {}, users: [],
      threadline: { inboundIdLedger: { enabled: true, retentionDays: 14 } },
    } as unknown as InstarConfig;

    conversations = new ConversationStore(project.stateDir);
    threads = new RunningSessions(project.stateDir, project.dir, undefined, conversations);
    log = new ThreadLog(project.stateDir);
    tracker = A2ADeliveryTracker.openMemory();
    listener = new ListenerSessionManager(project.stateDir, AUTH);
    const spawnManager = {
      evaluate: vi.fn(async (r: { context: string }) => {
        starts.push(r);
        if (!startWorks) throw new Error('made-up: no session could be started');
        return { approved: true, sessionId: 'started', tmuxSession: 'made-up-session', reason: 'ok' };
      }),
      handleDenial: vi.fn(),
    };
    router = new ThreadlineRouter(
      messageRouter, spawnManager as never, threads, messageStore,
      { localAgent: NAME, localMachine: 'test-machine' },
    );
    router.setPeerPlacePolicy({
      active: () => { if (!ruleWorks) throw new Error('made-up: the rule cannot be read'); return severalPeople; },
      admit: (fp: string | null) => (fp ? { kind: 'place', placeKey: `agent:${fp}`, fingerprint: fp } : { kind: 'refused', reason: 'no identity', cause: 'no-identity' }),
      linkedPeerReplies: () => 'deliver',
      topicAudienceKind: () => 'owner',
      sessionAudienceKey: () => null,
      hasStoredMessages: async () => false,
      livePlaceSession: () => null,
      postLinkedReplyToTopic: async () => {},
    } as never);

    server = new AgentServer({
      config,
      sessionManager: createMockSessionManager() as never,
      state: project.state,
      messageRouter,
      handshakeManager: new HandshakeManager(project.stateDir, NAME),
      threadlineRouter: router, threadResumeMap: threads, conversationStore: conversations, threadLog: log,
      threadMessageRecorder: new ThreadMessageRecorder({ threadLog: log, conversationStore: conversations }),
      listenerManager: listener,
      a2aDeliveryTracker: tracker,
      threadlineReplyWaiters: waiters,
      warrantsReplyGate: new WarrantsReplyGate(),
      threadlineFlowBridge: { consumeInbound: async (e: { message: { threadId?: string } }) => { flows.push(e.message.threadId); return { resumed: false, flowIds: [] }; } },
      unifiedTrust: { trustManager: new AgentTrustManager({ stateDir: project.stateDir }) },
      operationGate: new ExternalOperationGate({ stateDir: project.stateDir }),
    } as never);
    await server.start();
    app = server.getApp();
    alice = createLocalSender('alice');
    bruno = createLocalSender('bruno');
    registerKnownAgent(project.stateDir, alice);
    registerKnownAgent(project.stateDir, bruno);
  }, 60_000);

  afterAll(async () => {
    await server?.stop();
    tracker?.close();
    await messageStore?.destroy();
    deleteAgentToken(NAME);
    project?.cleanup();
  });

  beforeEach(() => {
    starts.length = 0;
    flows.length = 0;
    waiters.clear();
    severalPeople = false;
    ruleWorks = true;
    startWorks = true;
    config.threadline!.localRouteSignature = undefined; // signatures are read, unsigned messages pass
  });

  const write = (from: LocalSender, threadId: string, body: string) => makeLocalEnvelope(from.name, NAME, { threadId, body });
  const post = (envelope: ReturnType<typeof write>, signer: LocalSender | null, extra: object = {}) =>
    request(app).post('/messages/relay-agent').set('Authorization', `Bearer ${token}`)
      .send({ ...(signer ? signEnvelope(envelope, signer) : envelope), ...extra }).expect(200);
  let n = 0;
  /** Post one message, wait until its session is told what to answer, and return that. */
  const arrives = async (from: LocalSender, threadId: string, opts: { signed?: boolean; extra?: object } = {}) => {
    const before = starts.length;
    const envelope = write(from, threadId, `Please look at made-up item ${++n} and tell me what you find?`);
    await post(envelope, opts.signed === false ? null : from, opts.extra);
    await vi.waitFor(() => expect(starts.length).toBe(before + 1), { timeout: 15_000 });
    const context = starts[starts.length - 1].context;
    return { id: envelope.message.id, body: envelope.message.body as string, context, thread: /^Thread: (\S+)$/m.exec(context)?.[1] ?? 'none' };
  };
  const recorded = (threadId: string) => log.read(threadId, { limit: 100 }).entries;
  const inboxOf = async (threadId: string) => ((await messageRouter.getThread(threadId))?.messages ?? []).map(m => m.message.id);
  /** What the send check says to a session that answers this message. */
  const mayAnswer = async (to: string, threadId: string, inReplyTo: string) => (await request(app).post('/operations/evaluate')
    .set('Authorization', `Bearer ${AUTH}`).send({
      service: 'threadline', mutability: 'write', reversibility: 'irreversible', description: 'threadline_send',
      tool_name: 'mcp__threadline__threadline_send', tool_input: { agentId: to, message: 'Thanks, noted.', threadId, inReplyTo },
    }).expect(200)).body.reason === 'Ordinary Threadline message';

  describe.each([['signed by another agent', true], ['without a signature', false]])('a message %s that names somebody else\'s thread', (_what, signed) => {
    it('adds nothing to that thread and is recorded once under its own', async () => {
      const thread = crypto.randomUUID();
      const first = await arrives(alice, thread);
      const moved = await arrives(bruno, thread, { signed });
      expect(moved.thread).not.toBe(thread);
      expect(recorded(thread).map(e => e.messageId)).toEqual([first.id]);
      expect(await inboxOf(thread)).toEqual([first.id]);
      expect(recorded(moved.thread).map(e => e.messageId)).toEqual([moved.id]);
      expect(await inboxOf(moved.thread)).toEqual([moved.id]);
      expect(conversations.get(thread)?.participants.peers).not.toContain(bruno.name);
    });

    it('is recorded with its own sender, never with the owner of the named thread', async () => {
      const thread = crypto.randomUUID();
      await arrives(alice, thread);
      const [entry] = recorded((await arrives(bruno, thread, { signed })).thread);
      expect(entry.peerFingerprint).toBe(signed ? bruno.fingerprint : bruno.name);
      expect(entry.author).toEqual({ ...(signed ? { agentFingerprint: bruno.fingerprint } : {}), name: bruno.name });
    });

    it('confirms no delivery, ends no waiting and changes no reading of that thread', async () => {
      const thread = crypto.randomUUID();
      await arrives(alice, thread);
      const ours = crypto.randomUUID();
      tracker.recordSent({ messageId: ours, peerFp: alice.fingerprint, threadId: thread });
      const resolve = vi.fn();
      waiters.set(thread, { resolve, threadId: thread, senderAgent: alice.name });
      const before = conversations.get(thread);
      const moved = await arrives(bruno, thread, { signed, extra: { threadSync: { digestVersion: 1, count: 9, setAccum: 'ab' } } });
      expect(tracker.get(ours)?.state).toBe('awaiting-ack');
      expect(resolve).not.toHaveBeenCalled();
      expect(flows.at(-1)).toBe(moved.thread);
      for (const id of [thread, moved.thread]) expect(conversations.get(id)?.peerThreadSync).toBeUndefined();
      expect(conversations.get(thread)?.messageCount).toBe(before?.messageCount);
    });

    it('leaves the answer to the owner of the thread an ordinary one', async () => {
      const thread = crypto.randomUUID();
      const first = await arrives(alice, thread);
      expect(await mayAnswer(alice.name, thread, first.id)).toBe(true);
      const moved = await arrives(bruno, thread, { signed });
      expect(await mayAnswer(alice.name, thread, first.id)).toBe(true);
      expect(await mayAnswer(alice.name, thread, moved.id)).toBe(false);
      expect(await mayAnswer(bruno.name, moved.thread, moved.id)).toBe(true);
    });
  });

  it('a moved message that could not be handed over is recorded once when it is sent again', async () => {
    const thread = crypto.randomUUID();
    await arrives(alice, thread);
    const envelope = write(bruno, thread, 'Please check made-up item again and tell me the result?');
    startWorks = false;
    await post(envelope, bruno);
    await vi.waitFor(() => expect(starts).toHaveLength(2), { timeout: 15_000 });
    startWorks = true;
    await vi.waitFor(async () => {
      // A real sender repeats the message in a new envelope: same message id, its own one-time number.
      const again = { ...envelope, transport: { ...envelope.transport, nonce: `${crypto.randomUUID()}:again` } };
      const res = await request(app).post('/messages/relay-agent').set('Authorization', `Bearer ${token}`).send(signEnvelope(again, bruno));
      expect(res.body.accepted).toBe(true);
    }, { timeout: 15_000 });
    await vi.waitFor(() => expect(starts).toHaveLength(3), { timeout: 15_000 });
    const [one, two] = starts.slice(1).map(s => /^Thread: (\S+)$/m.exec(s.context)?.[1] as string);
    expect(two).toBe(one);
    expect(recorded(one).map(e => e.messageId)).toEqual([envelope.message.id]);
    expect(recorded(thread)).toHaveLength(1);
  });

  it('an unreferenced ordinary answer reaches its waiter but leaves the earlier question uncertain', async () => {
    const thread = crypto.randomUUID();
    await arrives(alice, thread);
    const ours = crypto.randomUUID();
    tracker.recordSent({ messageId: ours, peerFp: alice.fingerprint, threadId: thread });
    const sent = tracker.get(ours)!;
    log.append({ threadId: thread, messageId: ours, direction: 'outbound', peerFingerprint: alice.fingerprint,
      contentDigest: ours, textRef: { kind: 'inline', text: 'Invented outgoing question.' }, createdAt: sent.sentAt });
    const resolve = vi.fn();
    waiters.set(thread, { resolve, threadId: thread, senderAgent: alice.name, routedFp: alice.fingerprint });
    const answer = await arrives(alice, thread, { extra: { threadSync: { digestVersion: 1, count: 2, setAccum: 'ab' } } });
    expect(answer.thread).toBe(thread);
    expect(tracker.get(ours)?.state).toBe('awaiting-ack');
    await expectNoReceiptRetryOrSilence(tracker, (server as unknown as { inboundIdLedger: { current(): import('../../../src/threadline/InboundIdLedger.js').InboundIdLedger } }).inboundIdLedger.current(), [ours], 'unknown', log);
    expect(resolve).toHaveBeenCalledWith(answer.body);
    expect(flows.at(-1)).toBe(thread);
    await vi.waitFor(() => expect(conversations.get(thread)?.peerThreadSync?.count).toBe(2));
  });

  it('a thread whose older messages stand under the sender\'s name is still answered in the ordinary way', async () => {
    const thread = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    log.append({ threadId: thread, messageId: 'older', direction: 'inbound', contentDigest: 'd', createdAt, peerFingerprint: alice.name,
      author: { agentFingerprint: alice.name }, textRef: { kind: 'inline', text: 'made-up older message' } });
    const next = await arrives(alice, thread);
    expect(await mayAnswer(alice.name, thread, next.id)).toBe(true);
    // Somebody else's older message still closes it.
    log.append({ threadId: thread, messageId: 'foreign', direction: 'inbound', contentDigest: 'e', createdAt, peerFingerprint: bruno.name,
      author: { agentFingerprint: bruno.name }, textRef: { kind: 'inline', text: 'made-up foreign message' } });
    const last = await arrives(alice, thread);
    expect(await mayAnswer(alice.name, thread, last.id)).toBe(false);
  });

  it('a message taken up again after its session ended stays on its thread', async () => {
    const thread = crypto.randomUUID();
    const first = await arrives(alice, thread);
    const recovery = createThreadlineReapRecovery({
      localAgent: NAME, manager: () => listener, threadLog: () => log, messageStore: () => messageStore, router: () => router,
    });
    await recovery.respawn({ id: 'made-up-entry', threadlineMessageId: first.id, threadId: thread } as never);
    expect(/^Thread: (\S+)$/m.exec(starts[starts.length - 1].context)?.[1]).toBe(thread);
  });

  it('on an agent with several people a sender without proof adds nothing to the thread it names', async () => {
    const thread = crypto.randomUUID();
    severalPeople = true;
    config.threadline!.localRouteSignature = { dryRun: false };
    const first = await arrives(alice, thread);
    expect(first.thread).toBe(thread);
    config.threadline!.localRouteSignature = undefined;
    const refused = write(alice, thread, 'Please look at made-up item without proof and tell me?');
    await post(refused, null);
    await vi.waitFor(() => expect(flows).toHaveLength(2));
    expect(flows[1]).not.toBe(thread);
    expect(starts).toHaveLength(1);
    expect(recorded(thread).map(e => e.messageId)).toEqual([first.id]);
    expect(await inboxOf(thread)).toEqual([first.id]);
  });

  it('a message that no session may take is answered as declined, each time it is sent, and a taken one as before', async () => {
    severalPeople = true;
    const refused = write(alice, crypto.randomUUID(), 'Please look at made-up item without proof and tell me?');
    const declined = { accepted: false, delivered: false, threadline: { handled: false, accepted: false, delivered: false, error: DECLINED } };
    expect((await post(refused, null)).body).toMatchObject({ ok: true, ...declined }); // signatures are only read here, the answer says so too
    await vi.waitFor(async () => {
      const again = { ...refused, transport: { ...refused.transport, nonce: `${crypto.randomUUID()}:again` } };
      const res = await request(app).post('/messages/relay-agent').set('Authorization', `Bearer ${token}`).send(again);
      expect(res.body).toMatchObject(declined);
    }, { timeout: 15_000 });
    expect(starts).toHaveLength(0);
    config.threadline!.localRouteSignature = { dryRun: false };
    const taken = await post(write(alice, crypto.randomUUID(), 'Please look at made-up item with proof and tell me?'), alice);
    expect(taken.body).toMatchObject({ ok: true, accepted: true, delivered: false, threadline: { accepted: true, delivered: false, async: true } });
    await vi.waitFor(() => expect(starts).toHaveLength(1), { timeout: 15_000 });
  });

  it('a wrong token and a rule that cannot be read keep their own answers', async () => {
    severalPeople = true;
    const envelope = write(alice, crypto.randomUUID(), 'Please look at made-up item and tell me?');
    const stranger = await request(app).post('/messages/relay-agent').set('Authorization', 'Bearer made-up-token').send(envelope);
    ruleWorks = false;
    const broken = await request(app).post('/messages/relay-agent').set('Authorization', `Bearer ${token}`).send(envelope);
    expect([stranger.status, broken.status]).toEqual([401, 500]);
    for (const res of [stranger, broken]) expect(JSON.stringify(res.body)).not.toContain(DECLINED);
  });
});
