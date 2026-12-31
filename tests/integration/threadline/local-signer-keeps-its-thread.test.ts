/**
 * Two signed messages of one sender on one thread, through the REAL
 * `POST /messages/relay-agent`, with the real router, thread store, thread log and
 * reply check. Only the start of a session is a stand-in: it keeps the prompt.
 *
 * An ordinary agent stored the thread under the sender's NAME and compared the next
 * message by fingerprint, so the second message was moved to a fresh thread. The prompt
 * named that thread, nothing was on record there, and the reply it asked for was refused.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { A2ADeliveryTracker } from '../../../src/threadline/A2ADeliveryTracker.js';
import { getThreadHistoryViaHttp } from '../../../src/threadline/mcp-http-client.js';
import request from 'supertest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { AgentServer } from '../../../src/server/AgentServer.js';
import { MessageStore } from '../../../src/messaging/MessageStore.js';
import { MessageFormatter } from '../../../src/messaging/MessageFormatter.js';
import { MessageDelivery } from '../../../src/messaging/MessageDelivery.js';
import { MessageRouter } from '../../../src/messaging/MessageRouter.js';
import { generateAgentToken, deleteAgentToken } from '../../../src/messaging/AgentTokenManager.js';
import { HandshakeManager } from '../../../src/threadline/HandshakeManager.js';
import { ThreadlineRouter } from '../../../src/threadline/ThreadlineRouter.js';
import { ThreadResumeMap } from '../../../src/threadline/ThreadResumeMap.js';
import { ConversationStore } from '../../../src/threadline/ConversationStore.js';
import { ThreadLog } from '../../../src/threadline/ThreadLog.js';
import { ThreadMessageRecorder } from '../../../src/threadline/recordThreadMessage.js';
import { ListenerSessionManager } from '../../../src/threadline/ListenerSessionManager.js';
import { RESENT_COPY_NOTICE } from '../../../src/threadline/InboundIdLedger.js';
import { createTempProject, createMockSessionManager } from '../../helpers/setup.js';
import type { TempProject } from '../../helpers/setup.js';
import type { InstarConfig } from '../../../src/core/types.js';
import { createLocalSender, makeLocalEnvelope, registerKnownAgent, signEnvelope, type LocalSender } from '../../helpers/localEnvelope.js';

vi.mock('../../../src/core/AgentRegistry.js', async (orig) => {
  const actual = await orig<typeof import('../../../src/core/AgentRegistry.js')>();
  return { ...actual, listAgents: vi.fn(() => []) };
});

const NAME = `signer-int-${process.pid}`;
const AUTH = 'signer-int-auth';
const REFUSED = 'inReplyTo must name an authenticated inbound on this thread.';

/** While the session of a thread runs, its record is found without a transcript. */
let sessionsRun = true;
class RunningSessions extends ThreadResumeMap {
  protected override sessionAlive(): boolean { return sessionsRun; }
}

describe('two signed messages on one thread — the real local route', () => {
  let project: TempProject;
  let config: InstarConfig;
  let server: AgentServer;
  let app: ReturnType<AgentServer['getApp']>;
  let messageStore: MessageStore;
  let token: string;
  const tracker = A2ADeliveryTracker.openMemory();
  const linked = vi.fn(async () => ({ kind: 'routed', deliveryMode: 'live-inject' }));
  let alice: LocalSender;
  let bruno: LocalSender;
  let threads: ThreadResumeMap;
  let severalPeople = false;
  let whileStarting: (() => void) | null = null;
  const starts: Array<{ context: string; reason: string }> = [];
  const signatures = (how: 'enforced' | 'watched') => { config.threadline!.localRouteSignature = how === 'enforced' ? { dryRun: false } : undefined; };

  beforeAll(async () => {
    project = createTempProject();
    const messagingDir = path.join(project.stateDir, 'messages');
    fs.mkdirSync(messagingDir, { recursive: true });
    messageStore = new MessageStore(messagingDir);
    await messageStore.initialize();
    const delivery = new MessageDelivery(new MessageFormatter(), {
      getForegroundProcess: () => 'bash', isSessionAlive: () => true, hasActiveHumanInput: () => false, sendKeys: () => true, getOutputLineCount: () => 100,
    } as never);
    const messageRouter = new MessageRouter(messageStore, delivery, { localAgent: NAME, localMachine: 'test-machine', serverUrl: 'http://localhost:0' });
    token = generateAgentToken(NAME);
    config = {
      projectName: NAME, projectDir: project.dir, stateDir: project.stateDir, port: 0, authToken: AUTH,
      requestTimeoutMs: 20_000, version: '0.9.81', developmentAgent: true,
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      messaging: [], monitoring: {}, updates: {}, users: [],
      threadline: {},
    } as unknown as InstarConfig;

    const conversationStore = new ConversationStore(project.stateDir);
    const threadResumeMap = new RunningSessions(project.stateDir, project.dir, undefined, conversationStore);
    threads = threadResumeMap;
    const threadLog = new ThreadLog(project.stateDir);
    const spawnManager = {
      evaluate: vi.fn(async (r: { context: string; reason: string }) => {
        starts.push(r);
        whileStarting?.();
        return { approved: true, sessionId: 'started', tmuxSession: 'made-up-session', reason: 'ok' };
      }),
      handleDenial: vi.fn(),
    };
    const threadlineRouter = new ThreadlineRouter(
      messageRouter, spawnManager as never, threadResumeMap, messageStore,
      { localAgent: NAME, localMachine: 'test-machine' },
    );
    threadlineRouter.setTopicLinkageHandler({ tryRouteReplyToTopic: linked } as never);
    (threadlineRouter as ThreadlineRouter & { setReplyTracker?: (tracker: A2ADeliveryTracker) => void }).setReplyTracker?.(tracker);
    threadlineRouter.setPeerPlacePolicy({
      active: () => severalPeople,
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
      threadlineRouter, threadResumeMap, conversationStore, threadLog,
      threadMessageRecorder: new ThreadMessageRecorder({ threadLog, conversationStore }),
      listenerManager: new ListenerSessionManager(project.stateDir, AUTH),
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
    tracker.close();
    await messageStore?.destroy();
    deleteAgentToken(NAME);
    project?.cleanup();
  });

  beforeEach(() => {
    starts.length = 0;
    severalPeople = false;
    sessionsRun = true;
    whileStarting = null;
    signatures('enforced');
  });

  /** Post one message and return what the started session was told to answer. */
  const arrives = async (from: LocalSender, threadId: string, signed = true) => {
    const before = starts.length;
    const plain = makeLocalEnvelope(from.name, NAME, { threadId, body: `question ${starts.length + 1} ${crypto.randomUUID().slice(0, 8)}` });
    const res = await request(app).post('/messages/relay-agent').set('Authorization', `Bearer ${token}`)
      .send((signed ? signEnvelope(plain, from) : plain) as object).expect(200);
    expect(res.body.signature.verified).toBe(signed);
    await vi.waitFor(() => expect(starts.length).toBe(before + 1), { timeout: 15_000 });
    const context = starts[starts.length - 1].context;
    expect(context).toContain(plain.message.id);
    const named = /^Thread: (\S+)$/m.exec(context)?.[1] ?? 'none';
    return { id: plain.message.id as string, body: plain.message.body as string, context, named };
  };
  const reply = (to: LocalSender, threadId: string, inReplyTo: string) => request(app).post('/threadline/relay-send')
    .set('Authorization', `Bearer ${AUTH}`).send({ targetAgent: to.name, message: 'an answer', threadId, inReplyTo });

  /** A question of ours on `thread`, and a signed reply to it that arrives on another number. `post` sends that same reply. */
  const signedReply = (mode: 'enforced' | 'watched') => {
    signatures(mode);
    linked.mockClear();
    const thread = crypto.randomUUID();
    const moved = crypto.randomUUID();
    const sent = crypto.randomUUID();
    const now = new Date().toISOString();
    threads.save(thread, {
      uuid: '', sessionName: 'asking', createdAt: now, savedAt: now, lastAccessedAt: now,
      remoteAgent: alice.fingerprint, peerFingerprint: alice.fingerprint, originTopicId: 31,
      originSessionName: 'asking', subject: 'question', state: 'active', pinned: false, messageCount: 1,
    });
    tracker.recordSent({ messageId: sent, peerFp: alice.fingerprint, threadId: thread });
    const plain = makeLocalEnvelope(alice.name, NAME, { threadId: moved, body: 'The orchard is open. ' + mode });
    // A retry keeps the message ID but signs a new transport. An identical nonce stops at signature verification.
    const post = () => {
      const { transport } = makeLocalEnvelope(alice.name, NAME);
      const signed = signEnvelope({ ...plain, transport, message: { ...plain.message, inReplyTo: sent } }, alice);
      return request(app).post('/messages/relay-agent').set('Authorization', `Bearer ${token}`).send(signed);
    };
    return { thread, moved, plain, post };
  };

  it.each(['enforced', 'watched'] as const)('delivers a signed reply on a moved number once when it is repeated during the first delivery (%s)', async (mode) => {
    const { thread, moved, plain, post } = signedReply(mode);
    // The first delivery stays open until the repeat has its answer, however fast or slow the computer is.
    let repeatAnswered = (): void => {};
    const held = new Promise<void>((resolve) => { repeatAnswered = resolve; });
    linked.mockImplementationOnce(async () => { await held; return { kind: 'routed', deliveryMode: 'live-inject' }; });
    expect((await post()).body.signature).toMatchObject({ mode: mode === 'enforced' ? 'enforcing' : 'dry-run', verified: true });
    await vi.waitFor(() => expect(linked).toHaveBeenCalledTimes(1), { timeout: 15_000 });
    const repeat = await post().then((answer) => answer).finally(repeatAnswered);
    expect(repeat.status).toBe(409);
    expect(repeat.body).toMatchObject({ deduped: true, disposition: 'admitted' });
    const port = (server as unknown as { server: { address(): { port: number } } }).server.address().port;
    // The history endpoint stamps a backfill marker for an empty thread. Check absence without creating it.
    expect(threads.place(moved)).toBeNull();
    expect(new ThreadLog(project.stateDir).read(moved).entries).toEqual([]);
    const history = await getThreadHistoryViaHttp(thread, 10, port, AUTH);
    expect(history.messages).toMatchObject([{ id: plain.message.id, threadId: thread, body: plain.message.body }]);
    expect(linked).toHaveBeenCalledTimes(1);
    expect(linked).toHaveBeenCalledWith(expect.objectContaining({
      threadEntry: expect.objectContaining({ originTopicId: 31, originSessionName: 'asking' }),
      envelope: expect.objectContaining({ message: expect.objectContaining({ threadId: thread, id: plain.message.id }) }),
    }));
    expect(starts).toHaveLength(0);
    expect((await arrives(alice, moved)).named).toBe(moved);
  });

  it.each(['enforced', 'watched'] as const)('hands on the same signed reply again, marked as a resent copy, once the first delivery has ended (%s)', async (mode) => {
    const { thread, plain, post } = signedReply(mode);
    expect((await post()).status).toBe(200);
    await vi.waitFor(() => expect(linked).toHaveBeenCalledTimes(1), { timeout: 15_000 });
    // While the first delivery still ends, the repeat is refused and hands nothing on.
    await vi.waitFor(async () => expect((await post()).status).toBe(200), { timeout: 15_000 });
    await vi.waitFor(() => expect(linked).toHaveBeenCalledTimes(2), { timeout: 15_000 });
    const bodies = linked.mock.calls.map((call) => (call as unknown as [{ envelope: { message: { threadId: string; body: string } } }])[0].envelope.message);
    expect(bodies.map((message) => message.threadId)).toEqual([thread, thread]);
    expect(bodies[0].body).toBe(plain.message.body);
    expect(bodies[1].body).toContain(RESENT_COPY_NOTICE);
    expect(bodies[1].body).toContain(plain.message.body);
  });

  it('the second message of the same signer stays on its thread', async () => {
    const thread = crypto.randomUUID();
    expect((await arrives(alice, thread)).named).toBe(thread);
    expect((await arrives(alice, thread)).named).toBe(thread);
  });

  it('the reply its prompt asks for is accepted', async () => {
    const thread = crypto.randomUUID();
    await arrives(alice, thread);
    const second = await arrives(alice, thread);
    const res = await reply(alice, second.named, second.id);
    // Nobody receives it here, so the send ends later. What counts is that the check lets it by.
    expect(res.body.error).not.toBe(REFUSED);
    expect(res.status).not.toBe(400);
  });

  it('it also stays while signatures are only watched', async () => {
    signatures('watched');
    const thread = crypto.randomUUID();
    await arrives(alice, thread);
    expect((await arrives(alice, thread)).named).toBe(thread);
  });

  it('a second message from another signer is moved, and a message without a signature too', async () => {
    signatures('watched');
    const thread = crypto.randomUUID();
    await arrives(alice, thread);
    expect((await arrives(bruno, thread)).named).not.toBe(thread);
    expect((await arrives(alice, thread, false)).named).not.toBe(thread);
  });

  it('handed on to another agent, the thread is open to that agent and closed to the first', async () => {
    const thread = crypto.randomUUID();
    await arrives(alice, thread);
    // What a reply sent to another agent on this thread saves (TopicLinkageHandler).
    threads.save(thread, { ...threads.get(thread)!, remoteAgent: bruno.fingerprint });
    expect((await arrives(alice, thread)).named).not.toBe(thread);
    expect((await arrives(bruno, thread)).named).toBe(thread);
  });

  it('stays with its signer when that signer has to start it afresh after its key was learned', async () => {
    const thread = crypto.randomUUID();
    await arrives(alice, thread);
    threads.save(thread, { ...threads.get(thread)!, remoteAgent: alice.fingerprint });
    sessionsRun = false;
    expect((await arrives(alice, thread)).named).toBe(thread);
    expect(starts[starts.length - 1].reason).toMatch(/^New thread/);
    sessionsRun = true;
    expect((await arrives(alice, thread)).named).toBe(thread);
    expect(starts[starts.length - 1].reason).toMatch(/^Resume thread/);
  });

  it('with session and transcript gone, only its signer starts it again and sees what was said', async () => {
    signatures('watched');
    const thread = crypto.randomUUID();
    const first = await arrives(alice, thread);
    sessionsRun = false;
    expect(threads.get(thread)).toBeNull();
    for (const stranger of [await arrives(bruno, thread), await arrives(alice, thread, false)]) {
      expect(stranger.named).not.toBe(thread);
      expect(stranger.context).not.toContain(first.body);
    }
    const again = await arrives(alice, thread);
    expect(again.named).toBe(thread);
    expect(again.context).toContain(first.body);
  });

  it('a handover while its signer is starting it afresh stands: the new peer and its session stay', async () => {
    const thread = crypto.randomUUID();
    await arrives(alice, thread);
    const before = threads.get(thread)!;
    sessionsRun = false;
    whileStarting = () => threads.save(thread, { ...before, remoteAgent: bruno.fingerprint, sessionName: 'session-of-bruno', messageCount: 7 });
    await arrives(alice, thread);
    whileStarting = null;
    sessionsRun = true;
    // The next message is handled after the start has been saved.
    expect((await arrives(alice, thread)).named).not.toBe(thread);
    expect(threads.get(thread)).toMatchObject({ remoteAgent: bruno.fingerprint, sessionName: 'session-of-bruno' });
    expect((await arrives(bruno, thread)).named).toBe(thread);
  });

  it('a thread that never had a signer and is given to another agent during its first start stays with that agent', async () => {
    const thread = crypto.randomUUID();
    const now = new Date().toISOString();
    whileStarting = () => threads.save(thread, {
      uuid: '', sessionName: 'session-of-bruno', createdAt: now, savedAt: now, lastAccessedAt: now,
      remoteAgent: bruno.fingerprint, subject: 's', state: 'active', pinned: false, messageCount: 7,
    });
    await arrives(alice, thread);
    whileStarting = null;
    expect((await arrives(alice, thread)).named).not.toBe(thread);
    expect(threads.get(thread)).toMatchObject({ remoteAgent: bruno.fingerprint, sessionName: 'session-of-bruno' });
    expect((await arrives(bruno, thread)).named).toBe(thread);
  });

  it('learning the signer\'s own key during its start is no handover', async () => {
    const thread = crypto.randomUUID();
    await arrives(alice, thread);
    const before = threads.get(thread)!;
    sessionsRun = false;
    whileStarting = () => threads.save(thread, { ...before, remoteAgent: alice.fingerprint, sessionName: 'older-session' });
    await arrives(alice, thread);
    whileStarting = null;
    sessionsRun = true;
    expect((await arrives(alice, thread)).named).toBe(thread);
    expect(threads.get(thread)?.sessionName).toBe('made-up-session');
  });

  it('an agent with several people kept the thread before, and still does', async () => {
    severalPeople = true;
    const thread = crypto.randomUUID();
    expect((await arrives(alice, thread)).named).toBe(thread);
    expect((await arrives(alice, thread)).named).toBe(thread);
  });

  it('a reply to a message that is not on record is still refused, and no list shows the stored signer', async () => {
    const thread = crypto.randomUUID();
    await arrives(alice, thread);
    const res = await reply(alice, thread, crypto.randomUUID()).expect(400);
    expect(res.body.error).toBe(REFUSED);
    const list = await request(app).get('/threadline/conversations').set('Authorization', `Bearer ${AUTH}`).expect(200);
    expect(JSON.stringify(list.body)).toContain(thread);
    expect(JSON.stringify(list.body)).not.toContain('localSignerFingerprint');
  });
});
