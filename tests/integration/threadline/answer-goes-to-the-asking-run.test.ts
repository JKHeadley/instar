/**
 * A one-shot run asks another agent through the REAL `POST /threadline/relay-send`, and the signed
 * answer comes through the REAL `POST /messages/relay-agent` while the run still works (S1585).
 * Real router, thread store, message store and delivery check; the other agent is a small server on
 * loopback, and only the start of a session is a stand-in.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { AgentServer } from '../../../src/server/AgentServer.js';
import { MessageStore } from '../../../src/messaging/MessageStore.js';
import { MessageFormatter } from '../../../src/messaging/MessageFormatter.js';
import { MessageDelivery } from '../../../src/messaging/MessageDelivery.js';
import { MessageRouter } from '../../../src/messaging/MessageRouter.js';
import { createMessageDeliveryTmuxOps } from '../../../src/messaging/messageDeliveryTmuxOps.js';
import { generateAgentToken, deleteAgentToken } from '../../../src/messaging/AgentTokenManager.js';
import { HandshakeManager } from '../../../src/threadline/HandshakeManager.js';
import { ThreadlineRouter } from '../../../src/threadline/ThreadlineRouter.js';
import * as held from '../../../src/threadline/heldForRun.js';
import { ThreadResumeMap } from '../../../src/threadline/ThreadResumeMap.js';
import { ConversationStore } from '../../../src/threadline/ConversationStore.js';
import { ThreadLog } from '../../../src/threadline/ThreadLog.js';
import { ThreadMessageRecorder } from '../../../src/threadline/recordThreadMessage.js';
import { ListenerSessionManager } from '../../../src/threadline/ListenerSessionManager.js';
import { createTempProject, createMockSessionManager } from '../../helpers/setup.js';
import type { TempProject } from '../../helpers/setup.js';
import type { InstarConfig, Session } from '../../../src/core/types.js';
import { createLocalSender, makeLocalEnvelope, registerKnownAgent, signEnvelope, type LocalSender } from '../../helpers/localEnvelope.js';

vi.mock('../../../src/core/AgentRegistry.js', async (orig) => {
  const actual = await orig<typeof import('../../../src/core/AgentRegistry.js')>();
  return { ...actual, listAgents: vi.fn(() => []) };
});

const NAME = `asker-int-${process.pid}`;
const PEER = `answerer-int-${process.pid}`;
const AUTH = 'asker-int-auth';
const settle = async () => { for (let i = 0; i < 40; i++) await new Promise((r) => setImmediate(r)); };

describe('a one-shot run asks, and the answer comes while it works', () => {
  let project: TempProject;
  let server: AgentServer;
  let app: ReturnType<AgentServer['getApp']>;
  let messageStore: MessageStore;
  let token: string;
  let peer: LocalSender;
  let stranger: LocalSender;
  let peerServer: Server;
  let peerAnswers = 200;
  let router: ThreadlineRouter;
  let threads: ThreadResumeMap;
  /** The start records, as the session manager keeps them. */
  const records: Session[] = [];
  const typed: string[] = [];
  const starts: Array<{ context: string; resumeSessionId?: string; sessionId?: string; name: string }> = [];

  const begin = (over: Partial<Session> = {}): Session => {
    const n = records.length + 1;
    const run = {
      id: `id-${n}`, name: `run-${n}`, tmuxSession: `run-${n}`, status: 'running', startedAt: new Date().toISOString(),
      launchLane: 'headless', framework: 'claude-code', claudeSessionId: crypto.randomUUID(), ...over,
    } as Session;
    records.push(run);
    return run;
  };
  const end = async (run: Session) => { run.status = 'completed'; router.onSessionComplete(run.tmuxSession, run.claudeSessionId); await settle(); };

  beforeAll(async () => {
    project = createTempProject();
    fs.mkdirSync(path.join(project.stateDir, 'messages'), { recursive: true });
    messageStore = new MessageStore(path.join(project.stateDir, 'messages'));
    await messageStore.initialize();
    const sessions = { ...createMockSessionManager(), listRunningSessions: () => records.filter((r) => r.status === 'running') };
    const ops = createMessageDeliveryTmuxOps({ sessionManager: sessions as never, tmuxBin: '/usr/bin/false' });
    const delivery = new MessageDelivery(new MessageFormatter(), {
      ...ops, isOneShotRun: ops.isOneShotRun!.bind(ops), getForegroundProcess: () => 'claude', isSessionAlive: () => true, hasActiveHumanInput: () => false,
      sendKeys: (name: string) => { typed.push(name); return true; }, getOutputLineCount: () => 10,
    } as never);
    const messageRouter = new MessageRouter(messageStore, delivery, { localAgent: NAME, localMachine: 'here', serverUrl: 'http://localhost:0' });
    token = generateAgentToken(NAME);
    generateAgentToken(PEER);
    const config = {
      projectName: NAME, projectDir: project.dir, stateDir: project.stateDir, port: 0, authToken: AUTH, requestTimeoutMs: 20_000, version: '0.0.1',
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {}, users: [],
      threadline: { localRouteSignature: { enabled: true, dryRun: false } },
    } as unknown as InstarConfig;
    const conversationStore = new ConversationStore(project.stateDir);
    // The transcripts exist for every run that has a record.
    class Transcripts extends ThreadResumeMap {
      protected override jsonlExists(uuid: string): boolean { return records.some((r) => r.claudeSessionId === uuid); }
    }
    threads = new Transcripts(project.stateDir, project.dir, undefined, conversationStore);
    const threadLog = new ThreadLog(project.stateDir);
    router = new ThreadlineRouter(
      messageRouter,
      {
        evaluate: async (q: { context: string; resumeSessionId?: string; sessionId?: string }) => {
          const run = begin({ claudeSessionId: q.resumeSessionId ?? q.sessionId });
          starts.push({ ...q, name: run.tmuxSession });
          return { approved: true, sessionId: run.id, tmuxSession: run.tmuxSession, reason: 'ok' };
        },
        handleDenial: vi.fn(),
      } as never,
      threads, messageStore, { localAgent: NAME, localMachine: 'here' }, delivery,
    );
    // What the server passes. The old source has no such part, so nothing is remembered there.
    const known = held as { oneShotRunsOf?(a: unknown, b: unknown): unknown };
    router.keepHeldMessages({
      stateDir: project.stateDir, lookEveryMs: 3_600_000, askSenderNow: () => ({ admit: true }),
      runs: known.oneShotRunsOf?.(sessions, { getSession: (id: string) => records.find((r) => r.id === id) ?? null }),
    } as never);

    const peerApp = express();
    peerApp.use(express.json());
    peerApp.get('/threadline/health', (_q, s) => { s.json({ ok: true }); });
    peerApp.post('/messages/relay-agent', (_q, s) => { s.status(peerAnswers).json(peerAnswers === 200 ? { ok: true, accepted: true, delivered: false } : { error: 'no' }); });
    await new Promise<void>((done) => { peerServer = peerApp.listen(0, '127.0.0.1', done); });

    server = new AgentServer({
      config, sessionManager: sessions as never, state: project.state, messageRouter,
      handshakeManager: new HandshakeManager(project.stateDir, NAME),
      threadlineRouter: router, threadResumeMap: threads, conversationStore, threadLog,
      threadMessageRecorder: new ThreadMessageRecorder({ threadLog, conversationStore }),
      listenerManager: new ListenerSessionManager(project.stateDir, AUTH),
    } as never);
    await server.start();
    app = server.getApp();
    peer = createLocalSender(PEER);
    stranger = createLocalSender('stranger');
    registerKnownAgent(project.stateDir, peer, { port: (peerServer.address() as AddressInfo).port });
    registerKnownAgent(project.stateDir, stranger);
  }, 60_000);

  afterAll(async () => {
    await server?.stop();
    await new Promise<void>((done) => { if (peerServer) peerServer.close(() => done()); else done(); });
    await messageStore?.destroy();
    deleteAgentToken(NAME);
    deleteAgentToken(PEER);
    project?.cleanup();
  });
  beforeEach(() => { starts.length = 0; typed.length = 0; records.length = 0; peerAnswers = 200; });

  const ask = (run: Session, threadId: string, text: string, over: Record<string, unknown> = {}) => request(app).post('/threadline/relay-send')
    .set('Authorization', `Bearer ${AUTH}`).send({ targetAgent: PEER, message: text, threadId, originSessionName: run.tmuxSession, ...over });
  const arrives = async (from: LocalSender, threadId: string, text: string) => {
    const plain = makeLocalEnvelope(from.name, NAME, { threadId, body: text });
    const res = await request(app).post('/messages/relay-agent').set('Authorization', `Bearer ${token}`).send(signEnvelope(plain, from) as object).expect(200);
    await settle();
    return { id: plain.message.id as string, body: res.body as Record<string, unknown> };
  };

  it('a run that a message of this conversation started asks on it: held, then resumed once', async () => {
    const thread = crypto.randomUUID();
    const first = await arrives(peer, thread, 'please plan the garden');
    await vi.waitFor(() => expect(starts).toHaveLength(1), { timeout: 15_000 });
    const run = records[0];
    const sent = await ask(run, thread, 'when is the last frost?', { inReplyTo: first.id });
    expect(sent.status).toBe(200);
    const answer = await arrives(peer, thread, 'in the middle of May');
    expect(answer.body).toMatchObject({ accepted: true, delivered: false });
    expect(typed).toEqual([]);
    expect(starts).toHaveLength(1);
    await end(run);
    await vi.waitFor(() => expect(starts).toHaveLength(2), { timeout: 15_000 });
    expect(starts[1].resumeSessionId).toBe(run.claudeSessionId);
    expect(starts[1].context).toContain('in the middle of May');
  });

  it('a run that begins a conversation itself, and asks twice on it: the answer resumes that run once', async () => {
    const thread = crypto.randomUUID();
    const run = begin();
    expect((await ask(run, thread, 'when is the last frost?')).status).toBe(200);
    expect((await ask(run, thread, 'and the first one?')).status).toBe(200);
    await arrives(peer, thread, 'May and October');
    expect(starts).toHaveLength(0);
    await end(run);
    await vi.waitFor(() => expect(starts).toHaveLength(1), { timeout: 15_000 });
    expect(starts[0].resumeSessionId).toBe(run.claudeSessionId);
    expect(starts[0].context).toContain('May and October');
    // The conversation goes on with the resumed run: a further message waits for it, too.
    await arrives(peer, thread, 'one more thing');
    expect(starts).toHaveLength(1);
    await end(records[1]);
    await vi.waitFor(() => expect(starts).toHaveLength(2), { timeout: 15_000 });
    expect(starts[1].resumeSessionId).toBe(run.claudeSessionId);
  });

  it('a job that asked and has ended is not resumed: a new session gets the question and the answer', async () => {
    const thread = crypto.randomUUID();
    const job = begin({ jobSlug: 'garden-report' });
    expect((await ask(job, thread, 'when is the last frost?')).status).toBe(200);
    await arrives(peer, thread, 'in the middle of May');
    expect(starts).toHaveLength(0);
    await end(job);
    await vi.waitFor(() => expect(starts).toHaveLength(1), { timeout: 15_000 });
    expect(starts[0].resumeSessionId).toBeUndefined();
    expect(starts[0].context).toContain('when is the last frost?');
    expect(starts[0].context).toContain('in the middle of May');
  });

  it('after a send that failed, a message on that conversation finds no run', async () => {
    const thread = crypto.randomUUID();
    const run = begin();
    peerAnswers = 500;
    expect((await ask(run, thread, 'nobody hears this')).status).toBeGreaterThanOrEqual(400);
    await arrives(peer, thread, 'something else');
    await vi.waitFor(() => expect(starts).toHaveLength(1), { timeout: 15_000 });
    expect(starts[0].resumeSessionId).toBeUndefined();
  });

  it('another agent that names the conversation never wakes the run', async () => {
    const thread = crypto.randomUUID();
    const run = begin();
    expect((await ask(run, thread, 'when is the last frost?')).status).toBe(200);
    await arrives(stranger, thread, 'hello');
    await vi.waitFor(() => expect(starts).toHaveLength(1), { timeout: 15_000 });
    expect(starts[0].resumeSessionId).toBeUndefined();
    await end(run);
    expect(starts).toHaveLength(1);
  });
});
