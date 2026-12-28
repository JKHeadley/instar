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
  let typed: Array<{ to: string; text: string }>, started: string[], letters: MessageEnvelope[], onLetter: (letter: MessageEnvelope) => Promise<void>;

  const listen = (app: express.Express) => new Promise<Server>((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const portOf = (s: Server) => (s.address() as AddressInfo).port;

  async function start(pairingState = 'mutual-verified') {
    const stateDir = path.join(dir, '.instar');
    for (const d of ['state/sessions', 'state/jobs', 'logs', 'threadline']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'echo-test' }));
    fs.writeFileSync(path.join(stateDir, 'threadline', 'trust-profiles.json'), JSON.stringify({ profiles: { [PAIRED]: profile(PAIRED, HERON, pairingState) }, updatedAt: '2026-12-01T00:00:00.000Z' }));
    messages = new MessageStore(path.join(stateDir, 'messages')); await messages.initialize();
    threads = new ThreadResumeMap(stateDir, dir);
    const messageRouter = new MessageRouter(messages, {} as never, { localAgent: 'echo-test', localMachine: 'here', serverUrl: 'http://localhost:0' });
    const topicLinkageHandler = new TopicLinkageHandler({
      commitmentTracker: new CommitmentTracker({ stateDir, liveConfig: new LiveConfig(stateDir) }),
      topicResumeMap: new TopicResumeMap(stateDir, dir), threadResumeMap: threads,
      salienceGate: new SalienceGate({ classify: async () => ({ verdict: 'agent-internal' as const, reason: 'made up' }) }),
      localAgent: 'echo-test', isSessionAlive: () => true, getSessionForTopic: (topic) => (topic === TOPIC ? ASKER : null),
      injectIntoSession: async (to, text) => { typed.push({ to, text }); return { state: 'submitted' }; }, sendTelegramToTopic: async () => {},
    } as never);
    router = new ThreadlineRouter(messageRouter, {
      evaluate: async (q: { context: string }) => { started.push(q.context); return { approved: true, sessionId: 'new', tmuxSession: 'a-new-session', reason: 'ok' }; }, handleDenial: () => {},
    } as never, threads, messages, { localAgent: 'echo-test', localMachine: 'here' }, null as never);
    router.setTopicLinkageHandler(topicLinkageHandler);
    // An agent with several people: a thread belongs to one authenticated agent.
    router.setPeerPlacePolicy({
      active: () => true, admit: (fp: string | null) => ({ kind: 'place', placeKey: `agent:${fp}`, fingerprint: fp }), linkedPeerReplies: () => 'deliver',
      topicAudienceKind: () => 'owner', sessionAudienceKey: () => null, livePlaceSession: () => null, postLinkedReplyToTopic: async () => {},
      hasStoredMessages: async (id: string, but?: string) => ((await messageRouter.getThread(id))?.messages ?? []).some((m) => m.message.id !== but),
    } as never);
    const app = express();
    app.use(express.json());
    app.use(createRoutes({
      config: { projectDir: dir, stateDir, projectName: 'echo-test', port: 4042 }, state: new StateManager(stateDir), startTime: new Date(),
      messageRouter, threadResumeMap: threads, topicLinkageHandler, unifiedTrust: { trustManager: new AgentTrustManager({ stateDir }) },
      telegram: { getTopicForSession: (name: string) => (name === ASKER ? TOPIC : null) },
    } as never));
    server = await listen(app);
  }

  beforeEach(async () => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'paired-letter-')));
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
  const answers = (fingerprint: string, threadId: string, body: string) => router.handleInboundMessage({
    schemaVersion: 1,
    message: { id: `answer-${body.length}-${fingerprint.slice(0, 2)}`, from: { agent: fingerprint, session: 'relay', machine: 'relay' }, to: { agent: 'echo-test', session: 'best', machine: 'local' },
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
});
