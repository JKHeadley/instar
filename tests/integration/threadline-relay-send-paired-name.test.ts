/**
 * A send by the NAME of an agent whose pairing was verified on this machine addresses that
 * agent's fingerprint and owns its thread, so the answer stays in the conversation that asked.
 *
 * Found 2026-12-24: a thread opened by name was marked ownerless, and three answers of the paired
 * agent were moved to new threads and answered by a session that knew nothing of the question.
 * No nicknames list exists here: with a nickname the send was already right.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createRoutes } from '../../src/server/routes.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { AgentTrustManager } from '../../src/threadline/AgentTrustManager.js';
import { ThreadResumeMap } from '../../src/threadline/ThreadResumeMap.js';
import { ThreadlineRouter } from '../../src/threadline/ThreadlineRouter.js';
import { TopicLinkageHandler } from '../../src/threadline/TopicLinkageHandler.js';
import { SalienceGate } from '../../src/threadline/SalienceGate.js';
import { TopicResumeMap } from '../../src/core/TopicResumeMap.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import { ThreadLog } from '../../src/threadline/ThreadLog.js';
import { MessageRouter } from '../../src/messaging/MessageRouter.js';
import { generateAgentToken, deleteAgentToken } from '../../src/messaging/AgentTokenManager.js';
import type { MessageEnvelope } from '../../src/messaging/types.js';

/** The agents of this machine as the direct letter finds them. */
const local = vi.hoisted(() => ({ agents: [] as Array<Record<string, unknown>> }));
vi.mock('../../src/core/AgentRegistry.js', async (orig) => ({
  ...await orig<typeof import('../../src/core/AgentRegistry.js')>(), listAgents: () => local.agents,
}));

const PAIRED = 'aa11aa11aa11aa11aa11aa11aa11aa11';
const OTHER = 'bb22bb22bb22bb22bb22bb22bb22bb22';

const profile = (fingerprint: string, agent: string, pairingState?: string, source = 'mutual-verified') => ({
  agent, fingerprint, level: 'trusted', source, ...(pairingState ? { pairingState } : {}),
  history: { messagesReceived: 0, messagesResponded: 0, successfulInteractions: 0, failedInteractions: 0, lastInteraction: '', streakSinceIncident: 0 },
  allowedOperations: ['message'], blockedOperations: [], createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
});

describe('/threadline/relay-send by the name of a paired agent', () => {
  let dir: string;
  let server: Server | undefined;
  let sent: string[];
  let threads: ThreadResumeMap;

  beforeEach(() => { dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'paired-name-'))); sent = []; });
  afterEach(async () => {
    if (server) await new Promise<void>((r) => server!.close(() => r()));
    server = undefined;
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/threadline-relay-send-paired-name.test.ts:cleanup' });
  });

  /** Sends to `targetAgent`; the directory always answers OTHER, so only the pairing can give PAIRED. */
  async function sendTo(targetAgent: string, profiles: ReturnType<typeof profile>[]) {
    const stateDir = path.join(dir, '.instar');
    for (const d of ['state/sessions', 'state/jobs', 'logs', 'threadline']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'echo-test' }));
    fs.writeFileSync(path.join(stateDir, 'threadline', 'trust-profiles.json'), JSON.stringify({ profiles: Object.fromEntries(profiles.map((p) => [p.fingerprint, p])), updatedAt: '2026-12-01T00:00:00.000Z' }));
    threads = new ThreadResumeMap(stateDir, dir);
    const client = {
      connectionState: 'connected',
      resolveAgent: async () => OTHER,
      sendAuto(recipient: string) { sent.push(recipient); return 'msg-stub'; },
      sendAutoWithThread(recipient: string, _m: string, t?: string) { return { messageId: this.sendAuto(recipient), threadId: t ?? 'thread-stub' }; },
      awaitRelayAck: async () => null, banSuspected: false, noteUnconfirmedSettled() {},
    };
    const app = express();
    app.use(express.json());
    app.use(createRoutes({
      config: { projectDir: dir, stateDir, projectName: 'echo-test', port: 4042 }, state: new StateManager(stateDir),
      threadlineRelayClient: client, threadResumeMap: threads, startTime: new Date(),
      unifiedTrust: { trustManager: new AgentTrustManager({ stateDir }) },
    } as never));
    server = await new Promise<Server>((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
    const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/threadline/relay-send`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetAgent, message: 'a question', waitForReply: false }),
    });
    return { status: res.status, body: await res.json() as { threadId: string; error?: string } };
  }

  it('goes to the paired fingerprint and owns the thread', async () => {
    const r = await sendTo('Heron', [profile(PAIRED, 'heron', 'mutual-verified')]);
    expect(r.status).toBe(200);
    expect(sent).toEqual([PAIRED]);
    expect(threads.ownership(r.body.threadId).owner).toBe(PAIRED);
  });

  it('is refused when two paired agents bear the name, and sends nothing', async () => {
    const r = await sendTo('heron', [profile(PAIRED, 'heron', 'mutual-verified'), profile(OTHER, 'Heron', 'mutual-verified')]);
    expect(r.status).toBe(409);
    expect(r.body.error).toContain(PAIRED);
    expect(r.body.error).toContain(OTHER);
    expect(sent).toEqual([]);
  });

  it.each([
    ['an unpaired profile', undefined, 'user-granted'],
    ['a pairing only copied from another machine', 'identity-verified', 'setup-default'],
    ['a pairing still waiting for the owner', 'pending-verification', 'setup-default'],
    ['a pairing state without its trust source', 'mutual-verified', 'user-granted'],
  ])('%s does not count: the thread stays without an owner', async (_name, state, source) => {
    const r = await sendTo('heron', [profile(PAIRED, 'heron', state, source)]);
    expect(r.status).toBe(200);
    expect(sent).toEqual([OTHER]);
    expect(threads.ownership(r.body.threadId).owner).toBeNull();
  });

  it('a paired agent cannot take another name later', () => {
    const stateDir = path.join(dir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'threadline'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'threadline', 'trust-profiles.json'), JSON.stringify({ profiles: { [PAIRED]: profile(PAIRED, 'heron', 'mutual-verified') }, updatedAt: '2026-12-01T00:00:00.000Z' }));
    const trust = new AgentTrustManager({ stateDir });
    trust.getOrCreateProfileByFingerprint(PAIRED, 'someone-else');
    expect(trust.resolveVerifiedPeerByName('someone-else')).toBeNull();
    expect(trust.resolveVerifiedPeerByName('heron')).toMatchObject({ fingerprint: PAIRED });
  });
});

/**
 * The same for a direct letter. Found 2026-12-27: it stored its thread without an owner, so the answers of the paired
 * agent were moved to new threads and never reached the session that had asked. Real routes, router, stores and
 * topic linkage; the other agent is a small server on loopback, and typing into a session is a stand-in.
 */
describe('/messages/send to a paired agent', () => {
  const HERON = `heron-${process.pid}`;
  const TOPIC = 4711, ASKER = 'made-up-asker';
  let dir: string, server: Server, heron: Server, messages: MessageStore, threads: ThreadResumeMap, router: ThreadlineRouter;
  let relayed: string[], lastWire: string | null, onRelay: () => void, inbox: Record<string, unknown>, threadLog: ThreadLog, privacy: boolean;
  let typed: Array<{ to: string; text: string }>, started: string[], letters: MessageEnvelope[], onLetter: (letter: MessageEnvelope) => Promise<void>;

  const listen = (app: express.Express) => new Promise<Server>((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const portOf = (s: Server) => (s.address() as AddressInfo).port;

  async function start(pairingState = 'mutual-verified', fingerprint = PAIRED) {
    const stateDir = path.join(dir, '.instar');
    for (const d of ['state/sessions', 'state/jobs', 'logs', 'threadline']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'echo-test' }));
    fs.writeFileSync(path.join(stateDir, 'threadline', 'trust-profiles.json'), JSON.stringify({ profiles: { [fingerprint]: profile(fingerprint, HERON, pairingState) }, updatedAt: '2026-12-01T00:00:00.000Z' }));
    messages = new MessageStore(path.join(stateDir, 'messages')); await messages.initialize();
    threads = new ThreadResumeMap(stateDir, dir);
    const messageRouter = new MessageRouter(messages, {} as never, { localAgent: 'echo-test', localMachine: 'here', serverUrl: 'http://localhost:0' });
    const topicLinkageHandler = new TopicLinkageHandler({
      commitmentTracker: new CommitmentTracker({ stateDir, liveConfig: new LiveConfig(stateDir) }),
      topicResumeMap: new TopicResumeMap(stateDir, dir), threadResumeMap: threads,
      salienceGate: new SalienceGate({ classify: async () => ({ verdict: 'agent-internal' as const, reason: 'made up' }) }),
      localAgent: 'echo-test', isSessionAlive: () => true, getSessionForTopic: (topic) => (topic === TOPIC ? ASKER : 'another-session'),
      injectIntoSession: async (to, text) => { typed.push({ to, text }); return { state: 'submitted' }; }, sendTelegramToTopic: async () => {},
    } as never);
    router = new ThreadlineRouter(messageRouter, {
      evaluate: async (q: { context: string }) => { started.push(q.context); return { approved: true, sessionId: 'new', tmuxSession: 'a-new-session', reason: 'ok' }; }, handleDenial: () => {},
    } as never, threads, messages, { localAgent: 'echo-test', localMachine: 'here' }, null as never);
    router.setTopicLinkageHandler(topicLinkageHandler);
    // With several people a thread belongs to one authenticated agent; with one person there is no such rule.
    router.setPeerPlacePolicy({
      active: () => privacy, admit: (fp: string | null) => ({ kind: 'place', placeKey: `agent:${fp}`, fingerprint: fp }), linkedPeerReplies: () => 'deliver',
      topicAudienceKind: () => 'owner', sessionAudienceKey: () => null, livePlaceSession: () => null, postLinkedReplyToTopic: async () => {},
      hasStoredMessages: async (id: string, but?: string) => ((await messageRouter.getThread(id))?.messages ?? []).some((m) => m.message.id !== but),
    } as never);
    threadLog = new ThreadLog(stateDir);
    const app = express();
    app.use(express.json());
    app.use(createRoutes({
      config: { projectDir: dir, stateDir, projectName: 'echo-test', port: 4042 }, state: new StateManager(stateDir), startTime: new Date(), threadLog,
      threadlineRelayClient: {
        connectionState: 'connected', resolveAgent: async () => fingerprint, awaitRelayAck: async () => null, banSuspected: false, noteUnconfirmedSettled() {},
        // Like the real client: a send that names no thread goes on the last one with that agent.
        continuedThread: () => lastWire,
        sendAutoWithThread: (to: string, _text: string, threadId?: string) => { relayed.push(to); onRelay(); lastWire = threadId ?? lastWire ?? 'made-by-the-relay'; return { messageId: 'msg-stub', threadId: lastWire }; },
      },
      listenerManager: {
        readCanonicalInboxEntry: (id: string) => inbox[id] ?? null, readLatestCanonicalInboxForThread: () => null, appendCanonicalOutboxEntry() {},
        tryClaimReply: () => true, releaseReplyClaim() {}, retainReplyClaimFailure() {},
      },
      messageRouter, threadResumeMap: threads, topicLinkageHandler, unifiedTrust: { trustManager: new AgentTrustManager({ stateDir }) },
      telegram: { getTopicForSession: (name: string) => (name === ASKER ? TOPIC : null) },
    } as never));
    server = await listen(app);
  }

  beforeEach(async () => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'paired-letter-')));
    relayed = []; lastWire = null; onRelay = () => {}; inbox = {}; privacy = true;
    typed = []; started = []; letters = []; onLetter = async () => {};
    const other = express();
    other.use(express.json());
    other.post('/messages/relay-agent', async (req, res) => { letters.push(req.body); await onLetter(req.body); res.json({ ok: true }); });
    heron = await listen(other);
    generateAgentToken(HERON);
    local.agents = [{ name: HERON, port: portOf(heron), status: 'running' }];
  });
  afterEach(async () => {
    for (const s of [server, heron]) await new Promise<void>((r) => s.close(() => r()));
    await messages.destroy();
    deleteAgentToken(HERON); local.agents = [];
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/threadline-relay-send-paired-name.test.ts:letter' });
  });

  const ask = async (options: Record<string, unknown> = { threadId: 'made-up-thread' }) => {
    const res = await fetch(`http://127.0.0.1:${portOf(server)}/messages/send`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: { agent: 'echo-test', session: ASKER, machine: 'here' }, to: { agent: HERON, session: 'best', machine: 'local' },
        type: 'handoff', priority: 'medium', subject: 'A made-up question', body: 'When is the last frost?', options }),
    });
    expect(res.status).toBe(201);
    return (await res.json() as { threadId: string }).threadId;
  };
  /** An answer over the relay, from the agent with this fingerprint. */
  const answers = (fingerprint: string, threadId: string, body: string, from = fingerprint) => router.handleInboundMessage({
    schemaVersion: 1,
    message: { id: `answer-${body.length}-${fingerprint.slice(0, 2)}`, from: { agent: from, session: 'relay', machine: 'relay' }, to: { agent: 'echo-test', session: 'best', machine: 'local' },
      type: 'query', priority: 'medium', subject: 'Relay message', body, createdAt: new Date().toISOString(), threadId },
    transport: { relayChain: [], originServer: 'http://localhost:1', nonce: body, timestamp: new Date().toISOString() },
    delivery: { phase: 'received', transitions: [], attempts: 1 },
  } as MessageEnvelope, { trust: { kind: 'plaintext-tofu', senderFingerprint: fingerprint }, senderFingerprint: fingerprint, senderName: 'made up', trustLevel: 'trusted' }, { memoryPeerFingerprint: fingerprint });

  it('its answer reaches the session that asked, also when the letter named no thread', async () => {
    await start();
    for (const options of [{ threadId: 'made-up-thread' }, {}]) {
      const threadId = await ask(options);
      expect(await answers(PAIRED, threadId, 'In the middle of May.')).toMatchObject({ handled: true, threadId, path: 'topic' });
      expect(letters.at(-1)?.message.threadId).toBe(threadId);
    }
    expect(typed.map((t) => t.to)).toEqual([ASKER, ASKER]);
    expect(typed[0].text).toContain('In the middle of May.');
    expect(started).toEqual([]);
  });

  it('an answer that comes while the letter is still being handed over reaches it too', async () => {
    await start();
    onLetter = async (letter) => { await answers(PAIRED, letter.message.threadId!, 'At once: in May.'); };
    await ask();
    expect(typed.map((t) => t.to)).toEqual([ASKER]);
    expect(started).toEqual([]);
  });

  it('another agent on that thread is moved to a thread of its own', async () => {
    await start();
    const threadId = await ask();
    expect((await answers(OTHER, threadId, 'I say June.')).threadId).not.toBe(threadId);
    expect(typed).toEqual([]);
  });

  it('a pairing that is not verified claims nothing, and a thread that has letters or an owner stays as it is', async () => {
    await start('pending-verification');
    expect(threads.ownership(await ask()).owner).toBeNull();
    await new Promise<void>((r) => server.close(() => r()));
    await messages.destroy();
    await start();
    expect(threads.ownership(await ask()).owner).toBeNull(); // paired now, but nobody can prove whose the earlier letters are
    const broken = vi.spyOn(threads, 'claimOwner').mockImplementationOnce(() => { throw new Error('made up: not writable'); });
    expect(threads.ownership(await ask({ threadId: 'unread-thread' })).owner).toBeNull(); // the letter went all the same
    broken.mockRestore();
    threads.claimOwner('taken-thread', OTHER, { hasStoredMessages: false });
    await ask({ threadId: 'taken-thread' });
    expect(threads.ownership('taken-thread').owner).toBe(OTHER);
    await answers(OTHER, 'taken-thread', 'My own thread.');
    expect(typed).toEqual([]);
  });

  /** The same question over the other way out, POST /threadline/relay-send. */
  const askByRelay = async (threadId: string, more: Record<string, unknown> = {}) => {
    const before = relayed.length;
    const res = await fetch(`http://127.0.0.1:${portOf(server)}/threadline/relay-send`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetAgent: HERON, message: 'When is the last frost?', threadId, originTopicId: TOPIC, waitForReply: false, ...more }),
    });
    expect({ status: res.status, body: await res.json() }).toMatchObject({ status: 200, body: { success: true, threadId } });
    expect(relayed.length).toBe(before + 1); // the message goes in every case
  };
  const waysOut = [
    ['a direct letter', (threadId: string) => ask({ threadId })],
    ['a message over the relay', (threadId: string) => askByRelay(threadId)],
  ] as const;
  const threadFile = (id: string, archived = false) => path.join(dir, '.instar', 'messages', 'threads', ...(archived ? ['archive'] : []), `${id}.json`);
  const stored = (id: string) => JSON.stringify({ id, subject: 'Made up', participants: [], messageIds: ['long-gone'], status: 'active', createdAt: '2026-12-01T00:00:00.000Z', lastMessageAt: '2026-12-01T00:00:00.000Z' });

  it.each(waysOut)('%s takes a number nobody has used, and the answer reaches the session that asked', async (_name, go) => {
    await start();
    await go('unused-number');
    expect(threads.ownership('unused-number').owner).toBe(PAIRED);
    await answers(PAIRED, 'unused-number', 'In the middle of May.');
    expect(typed.map((t) => t.to)).toEqual([ASKER]);
  });

  it.each(waysOut)('%s leaves a stored thread without an owner as it is, active, archived or damaged', async (_name, go) => {
    await start();
    fs.writeFileSync(threadFile('active'), stored('active'));
    fs.writeFileSync(threadFile('archived', true), stored('archived'));
    fs.writeFileSync(threadFile('damaged'), '{"id": "dama');
    fs.writeFileSync(threadFile('damaged-archive', true), '');
    for (const id of ['active', 'archived', 'damaged', 'damaged-archive']) {
      await go(id);
      expect(threads.ownership(id).owner, id).toBeNull();
      await answers(PAIRED, id, `About ${id}.`);
    }
    expect(typed).toEqual([]);
  });

  it.each(waysOut)('%s does not bring the answers of a thread\'s owner to a session that wrote to somebody else', async (_name, go) => {
    await start();
    threads.claimOwner('taken-thread', OTHER, { hasStoredMessages: false });
    await go('taken-thread');
    expect(threads.ownership('taken-thread').owner).toBe(OTHER);
    expect((await answers(OTHER, 'taken-thread', 'My own thread.')).threadId).toBe('taken-thread'); // and it goes on there
    expect(typed).toEqual([]);
  });

  it('a thread that somebody else takes while the message is on its way is not linked', async () => {
    await start();
    onRelay = () => { threads.claimOwner('taken-meanwhile', OTHER, { hasStoredMessages: false }); };
    await askByRelay('taken-meanwhile');
    expect(threads.ownership('taken-meanwhile').owner).toBe(OTHER);
    expect((await answers(OTHER, 'taken-meanwhile', 'It is mine now.')).threadId).toBe('taken-meanwhile');
    expect(typed).toEqual([]);
  });

  it('a thread stays with the topic that opened it, also after its question was answered', async () => {
    await start();
    await askByRelay('first-topic');
    await answers(PAIRED, 'first-topic', 'In May.'); // the question is closed now
    await askByRelay('first-topic', { originTopicId: 4712 });
    await answers(PAIRED, 'first-topic', 'As I said, in May.');
    await askByRelay('first-topic'); // the first topic itself may ask again
    await answers(PAIRED, 'first-topic', 'Yes, still in the middle of May.');
    expect(typed.map((t) => t.to)).toEqual([ASKER, ASKER, ASKER]);
  });

  const ITS_THREAD = '00000000-0000-4000-8000-000000000044'; // the message log takes such numbers only
  /** The other agent wrote first, on an agent without memory privacy: its thread is stored under its name, without an owner. */
  const wroteFirst = async () => {
    privacy = false;
    await answers(PAIRED, ITS_THREAD, 'May I ask something?', HERON);
    expect(started).toHaveLength(1);
    fs.writeFileSync(threadFile(ITS_THREAD), stored(ITS_THREAD));
  };
  const proofs = [
    ['the inbox', () => { inbox['its-letter'] = { id: 'its-letter', threadId: ITS_THREAD, from: PAIRED, senderAuthenticated: true, timestamp: '2026-12-01T00:00:00.000Z' }; }],
    ['its signature', () => { threadLog.append({ threadId: ITS_THREAD, messageId: 'its-letter', direction: 'inbound', contentDigest: 'made-up', textRef: { kind: 'inline', text: 'May I ask something?' }, createdAt: '2026-12-01T00:00:00.000Z', author: { agentFingerprint: PAIRED } }); }],
  ] as const;

  it.each(proofs)('an answer to a letter it began is linked when %s proves the writer, and claims nothing', async (_name, prove) => {
    await start();
    await wroteFirst();
    prove();
    await askByRelay(ITS_THREAD, { inReplyTo: 'its-letter' });
    expect(threads.ownership(ITS_THREAD).owner).toBeNull();
    await answers(PAIRED, ITS_THREAD, 'Thank you, one more thing.');
    expect(typed.map((t) => t.to)).toEqual([ASKER]);
  });

  it('a stored thread whose record has run out is linked to nobody, also with a proven letter', async () => {
    await start();
    await wroteFirst();
    threads.remove(ITS_THREAD); // it may have belonged to another topic, and nobody can say so any more
    proofs[0][1]();
    await askByRelay(ITS_THREAD, { inReplyTo: 'its-letter' }); // the answer itself goes
    expect(threads.ownership(ITS_THREAD).owner).toBeNull();
    expect(threads.place(ITS_THREAD)?.topicId ?? null).toBeNull();
    await answers(PAIRED, ITS_THREAD, 'Thank you, one more thing.');
    expect(typed).toEqual([]);
  });

  it('two topics that name no thread each get the answers to their own question', async () => {
    await start();
    const question = async (originTopicId?: number) => {
      const res = await fetch(`http://127.0.0.1:${portOf(server)}/threadline/relay-send`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetAgent: HERON, message: 'When is the last frost?', originTopicId, waitForReply: false }),
      });
      expect(res.status).toBe(200);
      return (await res.json() as { threadId: string }).threadId;
    };
    const first = await question(TOPIC);
    expect(await question(TOPIC)).toBe(first); // the same topic goes on where it was
    const second = await question(4712);
    await answers(PAIRED, second, 'For the second topic.');
    await answers(PAIRED, first, 'In May, for the first.');
    expect(typed.map((t) => t.to)).toEqual(['another-session', ASKER]);
    expect(await question()).toBe(second); // without a topic nothing changes: the last thread goes on
    threads.remove(second);
    const third = await question(TOPIC); // its record has run out: a thread of its own, and the answer comes
    expect(third).not.toBe(second);
    await answers(PAIRED, third, 'And once more, for the first.');
    expect(typed.map((t) => t.to)).toEqual(['another-session', ASKER, ASKER]);
  });

  it('the same name with another key, or a name without a verified pairing, gets no link to a stored thread', async () => {
    await start('mutual-verified', OTHER); // the name means another agent today
    await wroteFirst();
    proofs[0][1]();
    await askByRelay(ITS_THREAD, { inReplyTo: 'its-letter' });
    await answers(OTHER, ITS_THREAD, 'I bear that name now.');
    await new Promise<void>((r) => server.close(() => r()));
    await messages.destroy();
    await start('pending-verification');
    await askByRelay(ITS_THREAD, { inReplyTo: 'its-letter' });
    await answers(PAIRED, ITS_THREAD, 'Only my name was known.');
    expect(typed).toEqual([]);
  });
});
