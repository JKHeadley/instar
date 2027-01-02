/**
 * Integration test: MessageSentinel emergency-stop/pause intercept on the
 * /internal/telegram-forward (lifeline) path.
 *
 * Regression guard for the P0 safety bug where lifeline-owned-polling agents
 * (e.g. echo) never run TelegramAdapter.processUpdate(), so "stop everything"
 * was delivered as a normal message and never halted the session.
 * Spec: docs/specs/emergency-stop-forward-path-wiring.md
 *
 * Covers both sides of every decision boundary:
 *   - emergency-stop → kills the topic's session, does NOT route to session
 *   - pause → pauses the session, does NOT route
 *   - normal → routes normally (no false-positive interception)
 *   - throwing sentinel → FAIL-OPEN: message still routes (delivery never blocked)
 *   - emergency-stop with no live session → acknowledges, does not route
 */

import { EmergencyStopOutcomeStore, EmergencyStopClaim, telegramStopKey } from '../../src/messaging/EmergencyStopOutcomeStore.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import { NotificationSelectivityGate, notificationContext } from '../../src/messaging/NotificationSelectivityGate.js';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRoutes } from '../../src/server/routes.js';
import type { RouteContext } from '../../src/server/routes.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { messagesBefore } from '../../src/core/emergencyStopJudge.js';
import { maybeStopText } from '../../src/core/maybeStop.js';
import { MessageSentinel } from '../../src/core/MessageSentinel.js';
import type { IntelligenceProvider } from '../../src/core/types.js';

import { TelegramLifeline } from '../../src/lifeline/TelegramLifeline.js';
import { MessageQueue } from '../../src/lifeline/MessageQueue.js';
import { ensureLifelineIngressSecret, LIFELINE_SECRET_HEADER } from '../../src/core/LifelineIngressSecret.js';
import { ConversationStopElsewhere, stopConversationHere, type ConversationStopAnswer, type ConversationStopCommand } from '../../src/core/ConversationStopElsewhere.js';
import { conversationStopHandler } from '../../src/server/conversationStopWiring.js';
import { MeshRpcDispatcher, type MeshEnvelope } from '../../src/core/MeshRpc.js';
import { MeshRpcClient } from '../../src/core/MeshRpcClient.js';

const AUTH_TOKEN = 'test-auth-token-deadbeef';
const TOPIC = 11838;
const SESSION = 'test-session-abc';

type SentinelCategory = 'emergency-stop' | 'pause' | 'redirect' | 'normal';

interface Spies {
  killed: string[];
  paused: string[];
  routed: string[];
  sent: string[];
  logged: string[];
}

function buildContext(
  stateDir: string,
  decideImpl: (msg: string, topicId?: number, messageKey?: string) => Promise<{ disposition: 'kill' | 'interrupt' | 'pause' | 'route-through'; category: SentinelCategory; reason?: string }>,
  spies: Spies,
  opts: { withSession: boolean; killOutcome?: boolean } = { withSession: true },
): RouteContext {
  // Persistent topic→session registry (the resolver's primary source).
  if (opts.withSession) {
    fs.writeFileSync(
      path.join(stateDir, 'topic-session-registry.json'),
      JSON.stringify({ topicToSession: { [String(TOPIC)]: SESSION } }),
    );
  }
  return {
    config: {
      projectName: 'test-project',
      projectDir: path.dirname(stateDir),
      stateDir,
      port: 0,
      authToken: AUTH_TOKEN,
      sessions: {} as never,
      scheduler: {} as never,
    } as never,
    sessionManager: {
      listRunningSessions: () => [],
      killSession: (name: string) => { spies.killed.push(name); return true; },
    } as never,
    sentinel: {
      decideInboundDisposition: decideImpl,
    } as never,
    state: {
      getJobState: () => null,
      getSession: () => null,
      queryEvents: () => [],
      getCoherenceJournal: () => undefined,
    } as never,
    scheduler: null,
    telegram: {
      onTopicMessage: (m: { content: string }) => { spies.routed.push(m.content); },
      logInboundMessage: ({ text }: { text: string }) => { spies.logged.push(text); },
      getOwnerUserId: () => undefined,
      getVerifiedOwner: () => 1,
      matchesStopSource: (sourceChatId: number) => sourceChatId === -1001,
      getSessionForTopic: (_t: number) => (opts.withSession ? SESSION : null),
      onSentinelKillSession: (name: string) => { spies.killed.push(name); return opts.killOutcome ?? true; },
      onSentinelPauseSession: (name: string) => { spies.paused.push(name); },
      sendToTopic: async (_t: number, msg: string) => { spies.sent.push(msg);  return { messageId: 1, topicId: Number(_t) }; },
    } as never,
    relationships: null,
    feedback: null,
    dispatches: null,
    updateChecker: null,
    autoUpdater: null,
    autoDispatcher: null,
    quotaTracker: null,
    publisher: null,
    viewer: null,
    tunnel: null,
    evolution: null,
    watchdog: null,
    triageNurse: null,
    topicMemory: null,
    discoveryEvaluator: null,
    startTime: new Date(),
  } as never;
}

function makeApp(ctx: RouteContext): express.Express {
  const app = express();
  app.locals.ingressSecret = ensureLifelineIngressSecret(ctx.config.stateDir);
  app.use(express.json());
  app.use('/', createRoutes(ctx));
  return app;
}

function forward(app: express.Express, text: string, sender = { id: 1, forwarded: false, verified: true }, timestamp = new Date().toISOString(), sourceChatId = -1001): Promise<request.Response> {
  const pending = request(app)
    .post('/internal/telegram-forward')
    .set('Authorization', `Bearer ${AUTH_TOKEN}`)
    .set('Content-Type', 'application/json');
  if (sender.verified) pending.set(LIFELINE_SECRET_HEADER, app.locals.ingressSecret);
  return pending.send({ topicId: TOPIC, text, forwarded: sender.forwarded, fromUserId: sender.id, fromUsername: 't', fromFirstName: 'T', messageId: 99, sourceChatId, stopProofVersion: 1, timestamp });
}

describe('/internal/telegram-forward — sentinel emergency-stop/pause intercept', () => {
  let tmpDir: string;
  let stateDir: string;
  let spies: Spies;

  it('locates a signed app message by its logged number and keeps the event identity for retries', async () => {
    const tail = [{ messageId: 41, fromUser: false, text: 'Folding the sails now.' }];
    const judge = vi.fn(async (_text: string, _topic?: number, id?: string) =>
      messagesBefore(tail, id).at(-1)?.text === 'Folding the sails now.');
    const sentinel = new MessageSentinel({ judgeEmergencyStop: judge });
    const ctx = buildContext(stateDir, sentinel.decideInboundDisposition.bind(sentinel), spies);
    const warnings: boolean[] = [];
    ctx.telegram!.logInboundMessage = row => { tail.push({ messageId: row.messageId, fromUser: true, text: row.text }); };
    ctx.telegram!.onTopicMessage = message => { warnings.push(maybeStopText(message, message.content) !== message.content); };
    const app = makeApp(ctx);
    app.post('/signed', (req, res) => ctx.mobileInbound!.ingest(req, res, {
      deviceId: 'phone', eventId: 'app:event:7', sender: { role: 'owner' },
    }));
    for (const messageId of [42, 43]) {
      await request(app).post('/signed').send({ topicId: TOPIC, messageId, text: 'Break that off right away.', fromUserId: 1 });
    }
    expect(judge.mock.calls.map(call => call[2])).toEqual(['42']);
    expect(spies.killed).toEqual([]);
    expect(warnings[0]).toBe(true);
  });

  it.each(['live', 'after a restart'] as const)('records only words the sender wrote as their own, and still delivers the rest (%s)', async (when) => {
    const ctx = buildContext(stateDir, async () => ({ disposition: 'route-through', category: 'normal' }), spies);
    const rows = new Map<number, unknown>(); const events = new Map<string, unknown>();
    ctx.telegram!.logInboundMessage = row => { rows.set(row.messageId, row.forwarded); };
    ctx.telegram!.onTopicMessage = message => { events.set(String(message.metadata!.telegramMessageId), message.metadata!.forwarded); };
    const app = makeApp(ctx);
    const receiver = (queue: MessageQueue, healthy: boolean) => Object.assign(Object.create(TelegramLifeline.prototype), {
      queue, supervisor: { healthy }, shouldSendQueueAck: () => false, acknowledgeQueued: async () => {}, config: { chatId: '-1001', token: '' },
      projectConfig: { stateDir, port: 0, authToken: AUTH_TOKEN }, secretRefusedLastAt: 0, sendFixedNotice: async () => {},
      addIngressSecretHeader: (headers: Record<string, string>) => { headers[LIFELINE_SECRET_HEADER] = app.locals.ingressSecret; },
      downloadPhoto: async () => '/fixture/sail.jpg', downloadDocument: async () => '/fixture/sail.txt',
    });
    vi.stubGlobal('fetch', async (_url: string, init: { headers: Record<string, string>; body: string }) => {
      const answer = await request(app).post('/internal/telegram-forward').set(init.headers).send(JSON.parse(init.body));
      return new Response(JSON.stringify(answer.body), { status: answer.status });
    });
    try {
      const queue = new MessageQueue(stateDir);
      const live = receiver(queue, when === 'live');
      const base = { message_thread_id: TOPIC, from: { id: 1, first_name: 'Sailor' }, chat: { id: -1001, type: 'supergroup' }, date: Math.floor(Date.now() / 1000) };
      const photo = { photo: [{ file_id: 'photo' }], caption: 'From now on, fold the sails twice.' };
      const file = { document: { file_id: 'file' }, caption: 'From now on, fold the sails twice.' };
      await live.handlePhotoMessage({ ...base, ...photo, message_id: 201 });
      await live.handlePhotoMessage({ ...base, ...photo, message_id: 202, forward_origin: {} });
      await live.handlePhotoMessage({ ...base, ...photo, message_id: 203, via_bot: { id: 5, is_bot: true } });
      await live.handleDocumentMessage({ ...base, ...file, message_id: 204 });
      await live.handleDocumentMessage({ ...base, ...file, message_id: 205, forward_origin: {} });
      await live.handleDocumentMessage({ ...base, ...file, message_id: 206, via_bot: { id: 5, is_bot: true } });
      const own: Record<number, boolean> = { 201: false, 202: true, 203: true, 204: false, 205: true, 206: true };
      if (when === 'live') {
        await live.forwardToServer(TOPIC, 'Fold the sails twice.', { ...base, message_id: 207 }, {}, []);
        await live.forwardToServer(TOPIC, 'Fold the sails twice.', { ...base, message_id: 208, via_bot: { id: 5, is_bot: true } }, {}, []);
        Object.assign(own, { 207: false, 208: true });
      } else {
        // What a version before this one left behind: no origin at all.
        for (const [id, text] of [[209, 'Fold the sails twice.'], [210, '[image:/fixture/sail.jpg] Fold the sails twice.'], [211, '[document:/fixture/sail.txt] Fold the sails twice.']] as const) {
          queue.enqueue({ id: `tg-${id}`, topicId: TOPIC, fromUserId: 1, fromFirstName: 'Sailor', text, timestamp: new Date().toISOString() });
          own[id] = true;
        }
        expect(rows.size).toBe(0);
        const restored = new MessageQueue(stateDir);
        await receiver(restored, true).replayQueue();
        expect(restored.peek()).toHaveLength(0);
      }
      expect(Object.fromEntries(rows)).toEqual(own);
      expect(Object.fromEntries(events)).toEqual(own);
    } finally { vi.unstubAllGlobals(); }
  });

  it('delivers a photo whose caption is an exact stop phrase and leaves the session alive', async () => {
    const judge = vi.fn(async (_text: string) => true);
    const sentinel = new MessageSentinel({ judgeEmergencyStop: judge });
    const app = makeApp(buildContext(stateDir, sentinel.decideInboundDisposition.bind(sentinel), spies));
    const caption = "don't do this";
    await forward(app, '[image:/fixture/sails.jpg] ' + caption);
    expect(judge).toHaveBeenCalledTimes(1);
    expect(judge.mock.calls[0][0]).toContain(caption);
    expect(judge.mock.calls[0][0]).not.toContain('/fixture/');
    expect(spies.killed).toEqual([]);
    expect(spies.routed).toHaveLength(1);
    expect(spies.routed[0]).toContain(caption);
  });

  it('skips the judge when a photo has no caption even if the download failed', async () => {
    const judge = vi.fn(async () => false);
    const sentinel = new MessageSentinel({ judgeEmergencyStop: judge });
    await forward(makeApp(buildContext(stateDir, sentinel.decideInboundDisposition.bind(sentinel), spies)), '[image:download-failed]');
    expect(judge).not.toHaveBeenCalled();
    expect(spies.routed).toHaveLength(1);
  });

  it('carries exact forum reader evidence only from a verified lifeline', async () => {
    const ctx = buildContext(stateDir, async () => ({ disposition: 'route-through', category: 'normal' }), spies);
    const onTopicMessage = vi.fn();
    ctx.telegram!.onTopicMessage = onTopicMessage;
    const app = makeApp(ctx);
    const person = { id: 9, forwarded: false, verified: true };
    await forward(app, 'Group privacy fixture', person);
    await forward(app, 'Private chat fixture', person, new Date().toISOString(), 9);
    await forward(app, 'Unverified fixture', { ...person, verified: false });
    expect(onTopicMessage.mock.calls.map(([message]) => message.metadata.verifiedTelegramForumChatId))
      .toEqual([-1001, undefined, undefined]);
  });

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fwd-sentinel-test-'));
    stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
    ProcessIntegrity.reset();
    ProcessIntegrity.initialize('1.2.36', null);
    spies = { killed: [], paused: [], routed: [], sent: [], logged: [] };
  });

  afterEach(() => {
    ProcessIntegrity.reset();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'fwd-sentinel-test:cleanup' });
  });

  it('disposition kill → kills the topic session and does NOT route', async () => {
    fs.mkdirSync(path.join(stateDir, 'autonomous'), { recursive: true });
    const stateFile = path.join(stateDir, 'autonomous', `${TOPIC}.local.md`);
    fs.writeFileSync(
      stateFile,
      `---\nactive: true\npaused: false\nreport_topic: "${TOPIC}"\nstarted_at: "2026-08-23T00:00:00Z"\n---\n\nlive notes\n`,
    );
    const ctx = buildContext(stateDir, async () => ({ disposition: 'kill', category: 'emergency-stop', reason: 'model judged an immediate stop' }), spies);
    const res = await forward(makeApp(ctx), 'stop everything');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, sentinel: 'emergency-stop', killed: true });
    expect(spies.killed).toContain(SESSION); // session was killed
    expect(spies.logged).toEqual(['stop everything']);
    expect(spies.routed).toHaveLength(0);    // message was NOT delivered to the session
    expect(fs.existsSync(stateFile)).toBe(true); // record survives emergency stop
    expect(fs.readFileSync(stateFile, 'utf8')).toMatch(/^active: false$/m);
    // The thing a person reads: a kill that landed is reported as terminated.
    expect(spies.sent).toHaveLength(1);
    expect(spies.sent[0]).toMatch(/^Session terminated\./);
    expect(spies.sent[0]).toContain('Your message:\nstop everything');
  });

  it('names a command that goes on after the stop, on the way through the lifeline too', async () => {
    const ctx = buildContext(stateDir, async () => ({ disposition: 'kill', category: 'emergency-stop' }), spies);
    ctx.sessionManager.commandsAfterStop = async (name) => (name === SESSION ? { state: 'running', names: ['preview'] } : null);
    await forward(makeApp(ctx), 'stop everything');
    expect(spies.sent).toHaveLength(1);
    expect(spies.sent[0]).toMatch(/^The session has ended, but something it started is still running: preview\./);
  });

  it('kills on "Stop everything." without a model verdict and does not route it', async () => {
    const ctx = buildContext(stateDir, async () => ({ disposition: 'route-through', category: 'normal', reason: 'no model answered' }), spies);
    const res = await forward(makeApp(ctx), 'Stop everything.');
    expect(res.body).toMatchObject({ ok: true, sentinel: 'emergency-stop', killed: true });
    expect(spies.killed).toContain(SESSION);
    expect(spies.routed).toHaveLength(0);
  });

  it('keeps the emergency-stop acknowledgment under enforced quiet routing', async () => {
    const ctx = buildContext(stateDir, async () => ({ disposition: 'kill', category: 'emergency-stop' }), spies);
    const gate = new NotificationSelectivityGate(stateDir, 'test', () => ({ enabled: true, dryRun: false }));
    const telegram = ctx.telegram!;
    telegram.selectivity = gate; telegram.isAuthorizedSender = () => true;
    telegram.sendToTopic = async (topic, text) => {
      const result = await gate.route(topic, text, notificationContext.getStore());
      if (!result.receipt) spies.sent.push(text);
      return result.receipt ?? { messageId: 123, topicId: topic, delivered: true };
    };
    try {
      const res = await forward(makeApp(ctx), 'stop everything');
      expect(res.body.sentinel).toBe('emergency-stop');
      await vi.waitFor(() => expect(spies.sent).toHaveLength(1));
      expect(spies.sent[0]).toMatch(/^Session terminated/);
      expect(gate.store.counters().total).toBe(0);
    } finally { await gate.close(); }
  });

  // ── MUST-FAIL ARM 2: a false killed:true ────────────────────────────────
  // The session name resolves (a session IS bound to the topic), but the kill
  // itself does not land. The response must report the OUTCOME (killed:false),
  // never merely "a session name resolved" — the latter is the original defect
  // (`killed: !!sessionName`) that answered killed:true for a kill that never
  // ran. The record is still preserved regardless.
  it('disposition kill whose kill FAILS reports killed:false and STILL preserves the record', async () => {
    fs.mkdirSync(path.join(stateDir, 'autonomous'), { recursive: true });
    const stateFile = path.join(stateDir, 'autonomous', `${TOPIC}.local.md`);
    fs.writeFileSync(
      stateFile,
      `---\nactive: true\npaused: false\nreport_topic: "${TOPIC}"\nstarted_at: "2026-08-23T00:00:00Z"\n---\n\nlive notes\n`,
    );
    const ctx = buildContext(
      stateDir,
      async () => ({ disposition: 'kill', category: 'emergency-stop', reason: 'model judged an immediate stop' }),
      spies,
      { withSession: true, killOutcome: false }, // the kill does not land
    );
    const res = await forward(makeApp(ctx), 'stop everything');
    expect(res.status).toBe(200);
    // The arm that would have caught the original defect:
    expect(res.body).toMatchObject({ ok: true, sentinel: 'emergency-stop', killed: false });
    expect(spies.killed).toContain(SESSION);   // the kill was ATTEMPTED against the bound session
    expect(spies.routed).toHaveLength(0);       // the message was NOT delivered to the session
    // The half that already worked must keep working — the record is preserved
    // and stamped inactive even though the kill failed.
    expect(fs.existsSync(stateFile)).toBe(true);
    expect(fs.readFileSync(stateFile, 'utf8')).toMatch(/^active: false$/m);
    // The message the PERSON receives must not claim termination. The JSON
    // above is read by machines; this line is read by someone who will act on
    // it. It used to branch on `sessionName` (a name resolved) rather than on
    // the kill outcome, so a failed kill still told the operator
    // "Session terminated." — the exact defect this lane exists to remove.
    expect(spies.sent).toHaveLength(1);
    const userMessage = spies.sent[0];
    expect(userMessage).not.toMatch(/terminated/i);
    expect(userMessage).toMatch(/still running/i);   // plainly: it did NOT stop
    expect(userMessage).toMatch(/recorded/i);        // ...and the stop record was preserved
    expect(userMessage).not.toContain(SESSION);      // plain English — no internal identifiers
  });

  it('disposition pause → pauses the session and does NOT route (deterministic pause)', async () => {
    const ctx = buildContext(stateDir, async () => ({ disposition: 'pause', category: 'pause' }), spies);
    const res = await forward(makeApp(ctx), '/pause');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, sentinel: 'pause', paused: true });
    expect(spies.paused).toContain(SESSION);
    expect(spies.routed).toHaveLength(0);
  });

  it('OPERATOR-CHANNEL-SACRED: disposition route-through (a non-deterministic/capacity-shed pause) DELIVERS the message, never consumes', async () => {
    // This is the 2026-06-25 lockout fix: a message the classifier would have called
    // 'pause' (but not deterministically) must reach the session, not be eaten.
    const ctx = buildContext(stateDir, async () => ({ disposition: 'route-through', category: 'normal' }), spies);
    const res = await forward(makeApp(ctx), 'Testing');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, forwarded: true });
    expect(spies.routed).toContain('Testing'); // delivered to the agent
    expect(spies.paused).toHaveLength(0);       // NOT consumed as a pause
    expect(spies.sent).not.toContain('Session paused.\n\nSend a message to resume.');
  });

  it('remembers the warning on a forwarded route-through without storing the words again', async () => {
    const ctx = buildContext(stateDir, async () => ({ disposition: 'route-through', category: 'normal', degraded: true }), spies);
    await forward(makeApp(ctx), 'Kill it. Now.');
    const store = new EmergencyStopOutcomeStore(stateDir);
    try {
      expect(store.get(telegramStopKey(-1001, TOPIC, 99))).toMatchObject({
        judge: 'maybe-stop', outcome: 'route-through', original: '',
      });
    } finally { store.close(); }
  });

  it('routes an unjudged message normally without killing', async () => {
    const ctx = buildContext(stateDir, async () => ({ disposition: 'route-through', category: 'normal', degraded: true }), spies);
    const response = await forward(makeApp(ctx), 'Could you end the current work?');
    expect(response.body).toMatchObject({ ok: true, forwarded: true });
    expect(spies.logged).toEqual(['Could you end the current work?']);
    expect(spies.routed).toEqual(['Could you end the current work?']);
    expect(spies.killed).toEqual([]);
    expect(spies.sent).toEqual([]);
  });

  it.each([
    { id: 1, forwarded: true, verified: true },
    { id: 2, forwarded: false, verified: true },
    { id: 1, forwarded: false, verified: false },
  ])('cannot stop from an authenticated non-owner, a forward, or an unverified ingress', async sender => {
    const judge = vi.fn(async () => ({ disposition: 'kill' as const, category: 'emergency-stop' as const }));
    const response = await forward(makeApp(buildContext(stateDir, judge, spies)), 'stop', sender);
    expect(response.body.sentinel).toBe(sender.verified ? undefined : 'stop-authority-unavailable');
    expect(judge).not.toHaveBeenCalled();
    expect(spies.killed).toEqual([]);
  });

  it('normal message routes to the session (no false-positive interception)', async () => {
    const ctx = buildContext(stateDir, async () => ({ disposition: 'route-through', category: 'normal' }), spies);
    const res = await forward(makeApp(ctx), 'how should we stop the war in the spec?');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, forwarded: true });
    expect(spies.routed).toContain('how should we stop the war in the spec?');
    expect(spies.killed).toHaveLength(0);
  });

  // The owner names a project (docs/specs/cos-owner-pause-record.md §3.2b). The loop here is a stand-in: what it answers is tested with it.
  const judgedStop = async () => ({ disposition: 'kill' as const, category: 'emergency-stop' as const, reason: 'model judged an immediate stop' });
  const withOrder = (order: object, decide: Parameters<typeof buildContext>[1] = judgedStop) => {
    const judge = vi.fn(decide);
    const ownerOrder = vi.fn(async () => order);
    const ctx = buildContext(stateDir, judge, spies);
    (ctx as unknown as { chiefOfStaffLoop: object }).chiefOfStaffLoop = { ownerOrder };
    return { app: makeApp(ctx), judge, ownerOrder };
  };

  it('a pause of a project named from another conversation leaves this session running, and no judge is asked', async () => {
    const { app, judge, ownerOrder } = withOrder({ kind: 'paused', here: false });
    await forward(app, 'Please pause the Garden Planner project');
    expect(ownerOrder).toHaveBeenCalledWith({ conversationKey: `telegram:${TOPIC}`, text: 'Please pause the Garden Planner project', messageId: '99' });
    expect([judge.mock.calls.length, spies.killed, spies.routed]).toEqual([0, [], ['Please pause the Garden Planner project']]);
  });

  it('a pause of this conversation\'s project ends its session without a judge', async () => {
    const { app, judge } = withOrder({ kind: 'paused', here: true });
    const res = await forward(app, 'please pause work here');
    expect(res.body).toMatchObject({ sentinel: 'emergency-stop', killed: true });
    expect([judge.mock.calls.length, spies.killed, spies.routed]).toEqual([0, [SESSION], []]);
  });

  it('a name that fits no single project ends nothing, and the message arrives', async () => {
    const { app, judge } = withOrder({ kind: 'unclear', reason: 'the name fits no single project' });
    await forward(app, 'pause Paper Boats');
    expect([judge.mock.calls.length, spies.killed, spies.paused, spies.routed.length]).toEqual([0, [], [], 1]);
    expect(spies.routed[0]).toContain('pause Paper Boats');
  });

  it('another project only mentioned: a judged stop ends nothing here; in its own conversation it ends the session', async () => {
    const text = 'STOP, you are deleting the Garden Planner folder!';
    const elsewhere = withOrder({ kind: 'mention' });
    await forward(elsewhere.app, text);
    expect([elsewhere.judge.mock.calls.length, spies.killed, spies.routed.length]).toEqual([1, [], 1]);
    expect(spies.routed[0]).toContain(text);
  });

  it('a stop that a model reads in a longer message ends nothing: the session gets the message whole; a plain stop still ends it', async () => {
    const text = 'Two walls of the shed are still wet. Please stop painting. Write a list of the other walls first';
    const evaluate = vi.fn(async () => 'emergency-stop');
    const sentinel = new MessageSentinel({ intelligence: { evaluate } as unknown as IntelligenceProvider });
    const ctx = buildContext(stateDir, (m: string, t?: number, k?: string) => sentinel.decideInboundDisposition(m, t, k), spies);
    const res = await forward(makeApp(ctx), text);
    expect(res.body.sentinel).toBeUndefined();
    expect([evaluate.mock.calls.length, spies.killed, spies.routed, spies.sent]).toEqual([1, [], [text], []]);
    // No session is running here: the message goes on and starts one, as any other.
    fs.mkdirSync(path.join(stateDir, 'none'), { recursive: true });
    await forward(makeApp(buildContext(path.join(stateDir, 'none'), (m: string, t?: number, k?: string) => sentinel.decideInboundDisposition(m, t, k), spies, { withSession: false })), text);
    expect([spies.killed, spies.routed, spies.sent]).toEqual([[], [text, text], []]);
    const asked = evaluate.mock.calls.length;
    fs.mkdirSync(path.join(stateDir, 'second'), { recursive: true });
    await forward(makeApp(buildContext(path.join(stateDir, 'second'), (m: string, t?: number, k?: string) => sentinel.decideInboundDisposition(m, t, k), spies)), 'stop');
    expect([evaluate.mock.calls.length, spies.killed]).toEqual([asked, [SESSION]]);
  });

  it('an exact stop, a forwarded order and another person\'s order never reach the pause', async () => {
    const { app, ownerOrder } = withOrder({ kind: 'paused', here: false }, async () => ({ disposition: 'route-through', category: 'normal' }));
    await forward(app, 'pause Garden Planner', { id: 1, forwarded: true, verified: true });
    await forward(app, 'pause Garden Planner', { id: 2, forwarded: false, verified: true });
    expect(spies.killed).toEqual([]);
    await forward(app, 'stop');
    expect(spies.killed).toEqual([SESSION]);
    expect(ownerOrder).not.toHaveBeenCalled();
  });

  it('FAIL-OPEN: a throwing sentinel never blocks delivery — message still routes', async () => {
    const ctx = buildContext(stateDir, async () => { throw new Error('sentinel boom'); }, spies);
    const res = await forward(makeApp(ctx), 'Could you end the work now?');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, forwarded: true });
    expect(spies.routed).toContain('Could you end the work now?'); // delivered despite the safety check erroring
    expect(spies.killed).toHaveLength(0);
  });

  it('disposition kill with no live session acknowledges and does not route', async () => {
    const ctx = buildContext(
      stateDir,
      async () => ({ disposition: 'kill', category: 'emergency-stop' }),
      spies,
      { withSession: false },
    );
    const res = await forward(makeApp(ctx), 'stop');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, sentinel: 'emergency-stop', killed: false });
    expect(spies.routed).toHaveLength(0);
    expect(spies.killed).toHaveLength(0); // nothing to kill, so nothing was attempted
    // Third state of the user-facing text: no session to stop (not "terminated",
    // not "still running").
    expect(spies.sent).toEqual(['No active session to stop.\n\nYour message:\nstop']);
  });

  it('runs an exact command without the store and claims it once across restart', async () => {
    fs.mkdirSync(path.join(stateDir, 'emergency-stop-outcomes.sqlite'));
    const judge = vi.fn(async () => ({ disposition: 'route-through' as const, category: 'normal' as const }));
    const initial = await forward(makeApp(buildContext(stateDir, judge, spies)), '/stop');
    expect(initial.body).toMatchObject({ sentinel: 'emergency-stop', killed: true });
    const retried = await forward(makeApp(buildContext(stateDir, judge, spies)), '/stop');
    expect(retried.body).toMatchObject({ sentinel: 'emergency-stop', killed: true });
    expect(judge).not.toHaveBeenCalled();
    expect(spies.killed).toEqual([SESSION]);
    expect(spies.routed).toEqual([]);
    expect(spies.sent[0]).toContain('The stop history is temporarily unavailable.');
    expect(spies.sent).toHaveLength(1);
  });

  it('recovers an interrupted exact claim without SQLite and never clears replacement work', async () => {
    fs.mkdirSync(path.join(stateDir, 'emergency-stop-outcomes.sqlite'));
    const key = telegramStopKey(-1001, TOPIC, 99);
    new EmergencyStopClaim(stateDir, key).reserve({ key, topicId: TOPIC, messageId: '99',
      original: '/stop', sessionName: SESSION, sessionId: 'stopped-session', judge: 'fast-path', startedAt: Date.now() });
    const judge = vi.fn(async () => ({ disposition: 'kill' as const, category: 'emergency-stop' as const }));
    const ctx = buildContext(stateDir, judge, spies);
    ctx.state.getSession = vi.fn(() => ({ status: 'killed' })) as never;
    const resumeCancel = vi.fn();
    ctx.resumeQueue = { cancelByTopic: resumeCancel } as never;
    const first = await forward(makeApp(ctx), '/stop');
    const second = await forward(makeApp(ctx), '/stop');
    expect(first.body).toMatchObject({ sentinel: 'emergency-stop', killed: true });
    expect(second.body).toMatchObject({ sentinel: 'emergency-stop', killed: true });
    expect(spies.killed).toEqual([]);
    expect(resumeCancel).not.toHaveBeenCalled();
    expect(spies.sent).toHaveLength(1);
    expect(spies.sent[0]).toContain('could not verify whether its queued work was cleared');
  });

  it('keeps a model-confirmed stop terminal on a later SQLite outage', async () => {
    const judge = vi.fn(async () => ({ disposition: 'kill' as const, category: 'emergency-stop' as const }));
    const message = 'Please end the current work now';
    const initial = await forward(makeApp(buildContext(stateDir, judge, spies)), message);
    expect(initial.body).toMatchObject({ sentinel: 'emergency-stop', killed: true });

    const outage = vi.spyOn(EmergencyStopOutcomeStore.prototype, 'get').mockImplementationOnce(() => {
      throw new Error('cannot read SQLite');
    });
    try {
      const retry = await forward(makeApp(buildContext(stateDir, judge, spies)), message);
      expect(retry.body).toMatchObject({ sentinel: 'emergency-stop', killed: true });
      expect(spies.killed).toEqual([SESSION]);
      expect(spies.routed).toEqual([]);
      expect(spies.sent).toHaveLength(1);
      expect(judge).toHaveBeenCalledTimes(1);
    } finally {
      outage.mockRestore();
    }
  });

  it('does not route a previously stopped request if its claim is unreadable during a SQLite outage', async () => {
    const judge = vi.fn(async () => ({ disposition: 'kill' as const, category: 'emergency-stop' as const }));
    const message = 'Please end the current work now';
    await forward(makeApp(buildContext(stateDir, judge, spies)), message);
    const directory = path.join(stateDir, 'emergency-stop-claims');
    const [claim] = fs.readdirSync(directory);
    fs.writeFileSync(path.join(directory, claim), 'invalid json');
    const outage = vi.spyOn(EmergencyStopOutcomeStore.prototype, 'get').mockImplementationOnce(() => {
      throw new Error('cannot read SQLite');
    });
    try {
      const ctx = buildContext(stateDir, judge, spies);
      ctx.sentinel = null;
      const retry = await forward(makeApp(ctx), message);
      expect(retry.body).toMatchObject({ sentinel: 'emergency-stop', killed: false });
      expect(spies.killed).toEqual([SESSION]);
      expect(spies.routed).toEqual([]);
      expect(spies.sent.at(-1)).toContain('could not verify');
      expect(judge).toHaveBeenCalledTimes(1);
    } finally {
      outage.mockRestore();
    }
  });

  it('uses the exact fallback claim if the store opens but its query fails', async () => {
    const lookup = vi.spyOn(EmergencyStopOutcomeStore.prototype, 'get').mockImplementationOnce(() => {
      throw new Error('stop history unavailable');
    });
    const judge = vi.fn(async () => ({ disposition: 'route-through' as const, category: 'normal' as const }));
    try {
      const ctx = buildContext(stateDir, judge, spies);
      const result = await forward(makeApp(ctx), '/stop');
      expect(result.body).toMatchObject({ sentinel: 'emergency-stop', killed: true });
      expect(spies.killed).toEqual([SESSION]);
      expect(spies.routed).toEqual([]);
      expect(judge).not.toHaveBeenCalled();
    } finally {
      lookup.mockRestore();
    }
  });

  it.each([[10_000, true], [31_000, false]])('bounds future Telegram clock skew to 30 seconds (%d ms)', async (offset, expected) => {
    const judge = vi.fn(async () => ({ disposition: 'route-through' as const, category: 'normal' as const }));
    const ctx = buildContext(stateDir, judge, spies);
    ctx.telegram!.onSentinelSessionIdentity = () => 'current-session';
    ctx.state.getSession = vi.fn(() => ({ status: 'running', startedAt: new Date().toISOString() })) as never;
    const result = await forward(makeApp(ctx), '/stop', undefined, new Date(Date.now() + offset).toISOString());
    expect(result.body).toMatchObject({ sentinel: 'emergency-stop', killed: expected });
    expect(judge).not.toHaveBeenCalled();
  });

  it('refuses an old stop and records its outcome without killing or routing', async () => {
    const judge = vi.fn(async () => ({ disposition: 'route-through' as const, category: 'normal' as const }));
    const sentAt = new Date(Date.now() - 121_000).toISOString();
    const ctx = buildContext(stateDir, judge, spies);
    const response = await forward(makeApp(ctx), '/stop', undefined, sentAt);
    expect(response.body).toMatchObject({ sentinel: 'emergency-stop', killed: false });
    expect(judge).not.toHaveBeenCalled();
    expect(spies.killed).toEqual([]);
    expect(spies.routed).toEqual([]);
    expect(spies.sent[0]).toContain('arrived too late');
    const store = new EmergencyStopOutcomeStore(stateDir);
    try { expect(store.get(telegramStopKey(-1001, TOPIC, 99))?.outcome).toBe('stale'); }
    finally { store.close(); }
  });

  it('does not kill a replacement that started after Telegram received a still-fresh command', async () => {
    const judge = vi.fn(async () => ({ disposition: 'kill' as const, category: 'emergency-stop' as const }));
    const ctx = buildContext(stateDir, judge, spies);
    ctx.telegram!.onSentinelSessionIdentity = () => 'replacement-session';
    ctx.state.getSession = vi.fn(() => ({ status: 'running', startedAt: new Date().toISOString() })) as never;
    const sentAt = new Date(Date.now() - 5_000).toISOString();
    const result = await forward(makeApp(ctx), '/stop', undefined, sentAt);
    expect(result.body).toMatchObject({ sentinel: 'emergency-stop', killed: false });
    expect(spies.killed).toEqual([]);
    expect(spies.routed).toEqual([]);
    expect(spies.sent[0]).toContain('could not verify that this stop request targeted the current session');
  });

  it.each([true, false])('resolves an interrupted reservation from the recorded session (killed=%s)', async (killed) => {
    const key = telegramStopKey(-1001, TOPIC, 99);
    const store = new EmergencyStopOutcomeStore(stateDir);
    store.reserve({ key, topicId: TOPIC, messageId: '99', original: '/stop', sessionId: 'original-session',
      sessionName: SESSION, judge: 'fast-path', startedAt: Date.now() });
    store.close();

    const judge = vi.fn(async () => ({ disposition: 'kill' as const, category: 'emergency-stop' as const }));
    const ctx = buildContext(stateDir, judge, spies);
    ctx.state.getSession = vi.fn(() => ({ status: killed ? 'killed' : 'running' })) as never;
    const first = await forward(makeApp(ctx), '/stop');
    const second = await forward(makeApp(ctx), '/stop');
    expect(first.body).toMatchObject({ sentinel: 'emergency-stop', killed });
    expect(second.body).toMatchObject({ sentinel: 'emergency-stop', killed });
    expect(ctx.state.getSession).toHaveBeenCalledWith('original-session');
    expect(judge).not.toHaveBeenCalled();
    expect(spies.killed).toEqual([]);
    expect(spies.sent).toHaveLength(1);
    expect(spies.sent[0]).toContain(killed ? 'could not verify whether its queued work was cleared' : 'could not verify');
  });

  it('retries a failed stop reply after restart without stopping a replacement session', async () => {
    const judge = vi.fn(async () => ({ disposition: 'kill' as const, category: 'emergency-stop' as const }));
    const firstContext = buildContext(stateDir, judge, spies);
    firstContext.telegram!.sendToTopic = async () => { throw new Error('temporary Telegram failure'); };
    const first = await forward(makeApp(firstContext), '/stop');
    expect(first.body).toMatchObject({ sentinel: 'emergency-stop', killed: true });
    expect(spies.killed).toHaveLength(1);

    const restartedContext = buildContext(stateDir, judge, spies);
    fs.writeFileSync(path.join(stateDir, 'topic-session-registry.json'),
      JSON.stringify({ topicToSession: { [TOPIC]: 'replacement-session' } }));
    const retry = await forward(makeApp(restartedContext), '/stop');
    expect(retry.body).toMatchObject({ sentinel: 'emergency-stop', killed: true });
    expect(spies.killed).toHaveLength(1);
    expect(judge).not.toHaveBeenCalled();
    expect(spies.sent).toEqual(['Session terminated.\n\nSend a new message to start a fresh session.\n\n'
      + 'The stop applied only to this conversation; other conversations keep running.\n\nYour message:\n/stop']);
  });

  it('acts on an exact command addressed to this bot without judging it', async () => {
    const judge = vi.fn(async () => ({ disposition: 'route-through' as const, category: 'normal' as const }));
    const ctx = buildContext(stateDir, judge, spies);
    ctx.telegram!.botIdentity = async () => ({ name: 'Echo', username: 'echo_bot' });
    const result = await forward(makeApp(ctx), '/stop@echo_bot');
    expect(result.body).toMatchObject({ sentinel: 'emergency-stop', killed: true });
    expect(spies.killed).toEqual([SESSION]);
    expect(judge).not.toHaveBeenCalled();
  });

  it('does not let a foreign bot command or private-message collision act on a group session', async () => {
    const judge = vi.fn(async () => ({ disposition: 'kill' as const, category: 'emergency-stop' as const }));
    const ctx = buildContext(stateDir, judge, spies);
    ctx.telegram!.botIdentity = async () => ({ name: 'Echo', username: 'echo_bot' });
    const app = makeApp(ctx);
    for (const [command, chatId] of [['/stop@other_bot', -1001], ['/stop', 1]] as const) {
      const result = await forward(app, command, undefined, undefined, chatId);
      expect(result.body).toMatchObject({ forwarded: true });
    }
    expect(judge).not.toHaveBeenCalled();
    expect(spies.killed).toEqual([]);
    expect(spies.sent).toEqual([]);
  });

  it('consumes an unverifiable bot address with a plain-command notice and makes redelivery terminal', async () => {
    const judge = vi.fn(async () => ({ disposition: 'kill' as const, category: 'emergency-stop' as const }));
    const initial = buildContext(stateDir, judge, spies);
    initial.telegram!.botIdentity = async () => null;
    const first = await forward(makeApp(initial), '/stop@echo_bot');
    expect(first.body).toMatchObject({ sentinel: 'emergency-stop', killed: false });
    expect(spies.sent).toEqual(['I could not verify the bot name. Send plain /stop to stop the current session.']);

    const restarted = buildContext(stateDir, judge, spies);
    restarted.telegram!.botIdentity = async () => ({ name: 'Echo', username: 'echo_bot' });
    const retry = await forward(makeApp(restarted), '/stop@echo_bot');
    expect(retry.body).toMatchObject({ sentinel: 'emergency-stop', killed: false });
    expect(spies.killed).toEqual([]);
    expect(spies.routed).toEqual([]);
    expect(spies.sent).toHaveLength(1);
    expect(judge).not.toHaveBeenCalled();
  });

  it('recovers a stopped addressed command from disk when SQLite and bot identity are both unavailable', async () => {
    fs.mkdirSync(path.join(stateDir, 'emergency-stop-outcomes.sqlite'));
    const judge = vi.fn(async () => ({ disposition: 'kill' as const, category: 'emergency-stop' as const }));
    const initial = buildContext(stateDir, judge, spies);
    initial.telegram!.botIdentity = async () => ({ name: 'Echo', username: 'echo_bot' });
    const first = await forward(makeApp(initial), '/stop@echo_bot');
    expect(first.body).toMatchObject({ sentinel: 'emergency-stop', killed: true });

    const restarted = buildContext(stateDir, judge, spies);
    restarted.telegram!.botIdentity = async () => null;
    const retry = await forward(makeApp(restarted), '/stop@echo_bot');
    expect(retry.body).toMatchObject({ sentinel: 'emergency-stop', killed: true });
    expect(spies.killed).toEqual([SESSION]);
    expect(spies.routed).toEqual([]);
    expect(spies.sent).toHaveLength(1);
    expect(judge).not.toHaveBeenCalled();
  });

  it('keeps a reserved stop terminal when the result write fails after the kill', async () => {
    const judge = vi.fn(async () => ({ disposition: 'route-through' as const, category: 'normal' as const }));
    const resultWrite = vi.spyOn(EmergencyStopOutcomeStore.prototype, 'finish').mockImplementationOnce(() => {
      throw new Error('result write unavailable');
    });
    try {
      const result = await forward(makeApp(buildContext(stateDir, judge, spies)), '/stop');
      expect(result.body).toMatchObject({ sentinel: 'emergency-stop', killed: false });
      expect(spies.killed).toEqual([SESSION]);
      expect(spies.routed).toEqual([]);
      expect(spies.sent[0]).toContain('could not verify');
    } finally {
      resultWrite.mockRestore();
    }
  });

  it('does not rejudge an already routed message after restart when the model becomes available', async () => {
    const unavailable = async () => ({ disposition: 'route-through' as const, category: 'normal' as const, degraded: true });
    const riskier = vi.fn(async () => ({ disposition: 'kill' as const, category: 'emergency-stop' as const }));
    const message = 'The stop banner in the mockup needs work';
    expect((await forward(makeApp(buildContext(stateDir, unavailable, spies)), message)).body.forwarded).toBe(true);
    await forward(makeApp(buildContext(stateDir, riskier, spies)), message);
    expect(riskier).not.toHaveBeenCalled();
    expect(spies.killed).toEqual([]);
  });

  // 2026-11-18, topic 144201: the lifeline re-sent one correction after its 10s
  // forward timeout, every re-send asked the model again, and the one
  // 'emergency-stop' among six 'redirect' answers killed the session. A re-sent
  // forward of the same Telegram message must get the first verdict.
  it('a re-sent forward of the same message reuses its first verdict (no second model call, no kill)', async () => {
    const answers = ['redirect', 'emergency-stop'];
    let calls = 0;
    const sentinel = new MessageSentinel({
      intelligence: { evaluate: async () => answers[Math.min(calls++, answers.length - 1)] } as unknown as IntelligenceProvider,
    });
    const ctx = buildContext(stateDir, (m: string, t?: number, k?: string) => sentinel.decideInboundDisposition(m, t, k) as never, spies);
    const app = makeApp(ctx);
    const text = 'This plan is NOT working. the wrong account is growing: dawn and NOT healdey.justin';

    const first = await forward(app, text);
    const resent = await forward(app, text);

    expect(first.status).toBe(200);
    expect(resent.status).toBe(200);
    expect(calls).toBe(1);
    expect(spies.killed).toHaveLength(0);
    expect(resent.body.sentinel).toBeUndefined();
  });
});

/**
 * Wiring-integrity: the absence of this assertion is exactly what let the
 * original drift through. Assert (structurally) that the forward route's
 * handler classifies via the sentinel before routing — i.e. the source still
 * calls ctx.sentinel.classify on the /internal/telegram-forward path.
 */
describe('a stop for a conversation that runs on another machine', () => {
  let root: string;
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'stop-elsewhere-'));
    for (const machine of ['holder', 'owner']) fs.mkdirSync(path.join(root, machine, '.instar'), { recursive: true });
    ProcessIntegrity.reset();
    ProcessIntegrity.initialize('1.2.36', null);
  });
  afterEach(() => {
    ProcessIntegrity.reset();
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'stop-elsewhere:cleanup' });
  });

  /** Two machines: the holder's own route, and the owner's handler behind real signed envelopes. */
  function pool(set: { startedAt?: number; leaseHolder?: string; verifiedOwner?: number; ownerOf?: () => string } = {}) {
    const holderDir = path.join(root, 'holder', '.instar');
    const ownerDir = path.join(root, 'owner', '.instar');
    const spies: Spies = { killed: [], paused: [], routed: [], sent: [], logged: [] };
    const world = { clock: Date.now(), road: 'open' as 'open' | 'closed' | 'answer-lost' | 'old-version' | 'busy' | 'hangs', wrote: false, mute: false, tick: 0, looks: 0, session: 'id-there', onLook: () => {}, ended: [] as string[], keys: [] as string[], commands: [] as ConversationStopCommand[] };
    const holds = { running: true };
    const dispatcher = new MeshRpcDispatcher({
      verify: { selfMachineId: 'owner', verify: (c, sig, from) => sig === `${from}|${c}`, isRegisteredPeer: (id) => id === 'holder', seenNonce: () => false, now: () => Date.now() },
      rbac: { routerHolder: () => 'holder', ownerOf: () => 'owner', placementTargetOf: () => null },
      recordNonce: () => {},
      handlers: { 'conversation-stop': (cmd, sender) => stopConversationHere(cmd as ConversationStopCommand, sender, {
        stateDir: ownerDir, self: () => 'owner', leaseHolder: () => set.leaseHolder ?? 'holder', verifiedOwner: () => set.verifiedOwner ?? 1,
        ownChat: (chat, topic) => chat === -1001 && topic === TOPIC, ownerOf: set.ownerOf ?? (() => 'owner'), now: () => world.clock + world.tick * world.looks++,
        sessionFor: () => (holds.running ? { name: 'there', id: world.session, startedAt: set.startedAt ?? world.clock - 3_600_000 } : null),
        endSession: (name) => { world.ended.push(name); holds.running = false; return true; },
        clearWork: () => true, wasKilled: () => !holds.running, commandsAfterStop: async () => ({ state: 'running', names: ['preview'] }),
        isWorking: async () => { world.onLook(); return true; }, pressEscape: (name) => { world.keys.push(name); },
      }) },
    });
    let nonce = 0;
    const client = new MeshRpcClient({ selfMachineId: 'holder', sign: (c) => `holder|${c}`, nonce: () => `n${++nonce}`,
      fetchFn: async (_url, init) => {
        const envelope = JSON.parse(init.body) as MeshEnvelope;
        world.commands.push(envelope.command as ConversationStopCommand);
        if (world.road === 'closed') throw new Error('no route');
        if (world.road === 'hangs') return new Promise<never>(() => {});
        if (world.road === 'busy') return { status: 200, json: async () => ({ ok: true, result: { state: 'pending' } }) };
        const r = world.road === 'old-version' ? { ok: false as const, reason: 'claim-unauthorized', status: 400 } : await dispatcher.dispatch(envelope);
        if (world.road === 'answer-lost') throw new Error('answer lost');
        return { status: r.ok ? 200 : r.status, json: async () => r };
      } });
    const waits: Array<() => void> = [];
    const gate = new NotificationSelectivityGate(holderDir, 'holder', () => ({ enabled: true, dryRun: false }));
    const newHolder = () => new ConversationStopElsewhere({
      stateDir: holderDir, self: () => 'holder', ownerOf: () => 'owner', machineName: () => 'Garden Mac', now: () => world.clock,
      send: async (machineId, cmd, timeoutMs) => {
        try {
          const r = await client.send({ machineId, url: 'http://owner' }, cmd, 0, { timeoutMs });
          return r.ok ? { answer: r.result as ConversationStopAnswer } : { answer: null, left: false, final: r.reason === 'claim-unauthorized' };
        } catch { return { answer: null, left: true }; }
      },
      reply: async (topicId, messageId, text) => {
        // The real quiet-notification rule decides whether the person ever sees it.
        const seen = gate.decide(topicId, { origin: 'automated', category: 'owner-decision', sourceContext: 'conversation-stop', inboundMessageId: messageId });
        if (world.mute) throw new Error('Telegram message held: duplicate-content');
        if (seen.decision === 'deliver') spies.sent.push(text);
        return { messageId: 5, topicId };
      },
      wroteSince: () => world.wrote,
      sleep: () => new Promise<void>((go) => { waits.push(go); }),
    });
    const ctx = buildContext(holderDir, async () => ({ disposition: 'route-through', category: 'normal' }), spies, { withSession: false });
    ctx.telegram!.stopElsewhere = newHolder();
    /** Lets the holder's next attempt run, `ms` later by the clock. */
    const later = async (ms: number) => { await vi.waitFor(() => expect(waits.length).toBeGreaterThan(0)); world.clock += ms; waits.shift()!(); };
    return { world, spies, app: makeApp(ctx), later, newHolder, waits };
  }

  it('ends that session there, and the reply is the other machine\'s word', async () => {
    const { world, spies, app } = pool();
    const res = await forward(app, '/stop');
    expect(res.body).toMatchObject({ sentinel: 'emergency-stop', elsewhere: true });
    await vi.waitFor(() => expect(spies.sent).toHaveLength(1));
    expect(world.ended).toEqual(['there']);
    expect(spies.sent[0]).toMatch(/^The session has ended, but something it started is still running: preview\./);
    expect(world.commands[0]).not.toHaveProperty('text');
    // The same message again: no second stop, no second reply.
    await forward(app, '/stop');
    expect([world.ended.length, spies.sent.length, spies.routed]).toEqual([1, 1, []]);
  });

  it.each([
    ['another machine than the lease holder', { leaseHolder: 'third' }],
    ['a person who is not its owner', { verifiedOwner: 2 }],
    ['a conversation it does not run', { ownerOf: () => 'third' }],
  ])('refuses %s, and says that nothing was stopped', async (_name, set) => {
    const { world, spies, app } = pool(set);
    await forward(app, '/stop');
    await vi.waitFor(() => expect(spies.sent).toHaveLength(1));
    expect(world.ended).toEqual([]);
    expect(spies.sent[0]).toMatch(/^I could not stop this conversation\. It runs on Garden Mac/);
  });

  it('leaves a session alone that began after the message', async () => {
    const { world, spies, app } = pool({ startedAt: Date.now() + 60_000 });
    await forward(app, '/stop');
    await vi.waitFor(() => expect(spies.sent).toHaveLength(1));
    expect(world.ended).toEqual([]);
    expect(spies.sent[0]).toMatch(/^I could not verify that this stop request targeted the current session/);
  });

  it('an older version there: says it could not be stopped, once, and does not ask again', async () => {
    const { world, spies, app, waits } = pool();
    world.road = 'old-version';
    await forward(app, '/stop');
    await vi.waitFor(() => expect(spies.sent).toHaveLength(1));
    expect(spies.sent[0]).toMatch(/^I could not stop this conversation/);
    expect([world.commands.length, waits.length]).toEqual([1, 0]);
  });

  it('no answer: never "stopped"; tried again within two minutes, also by a restarted holder', async () => {
    const { world, spies, app, newHolder } = pool();
    world.road = 'closed';
    await forward(app, '/stop');
    await vi.waitFor(() => expect(spies.sent).toHaveLength(1));
    expect(spies.sent[0]).toMatch(/^I could not confirm the stop\./);
    world.road = 'open';
    newHolder().resume();
    await vi.waitFor(() => expect(spies.sent).toHaveLength(2));
    expect([world.ended.length, spies.sent[1].startsWith('The session has ended')]).toEqual([1, true]);
  });

  it('a sentence that is held back does not end the stop: it is still carried out, and the result is told', async () => {
    const { world, spies, app, later } = pool();
    world.road = 'closed';
    world.mute = true;
    await forward(app, '/stop');
    await vi.waitFor(() => expect(world.commands).toHaveLength(1));
    world.road = 'open';
    world.mute = false;
    await later(5_000);
    await vi.waitFor(() => expect(spies.sent).toHaveLength(1));
    expect([world.ended, spies.sent[0].startsWith('The session has ended')]).toEqual([['there'], true]);
  });

  it('a first delivery after two minutes ends nothing', async () => {
    const { world, spies, app, later } = pool();
    world.road = 'closed';
    await forward(app, '/stop');
    await vi.waitFor(() => expect(spies.sent).toHaveLength(1));
    world.road = 'open';
    await later(121_000);
    await vi.waitFor(() => expect(spies.sent).toHaveLength(2));
    expect([world.ended, world.commands.at(-1)!.ask]).toEqual([[], true]);
    expect(spies.sent[1]).toMatch(/^This stop request arrived too late/);
  });

  it('a stop done in time whose answer was lost is only asked for, and ends nothing more', async () => {
    const { world, spies, app, later } = pool();
    world.road = 'answer-lost';
    await forward(app, '/stop');
    await vi.waitFor(() => expect(spies.sent).toHaveLength(1));
    expect([world.ended.length, spies.sent[0].startsWith('I could not confirm the stop.')]).toEqual([1, true]);
    world.road = 'open';
    await later(600_000);
    await vi.waitFor(() => expect(spies.sent).toHaveLength(2));
    expect([world.ended.length, spies.sent[1].startsWith('The session has ended')]).toEqual([1, true]);
  });

  it('is not tried again once the person has written something new', async () => {
    const { world, spies, app, later, waits } = pool();
    world.road = 'closed';
    await forward(app, '/stop');
    await vi.waitFor(() => expect(spies.sent).toHaveLength(1));
    Object.assign(world, { road: 'open', wrote: true });
    await later(10_000);
    await vi.waitFor(() => expect(waits.length).toBe(1));
    expect([world.ended, world.commands.at(-1)!.ask, spies.sent.length]).toEqual([[], true, 1]);
  });

  it('still at work there, then a new message: only the result is asked for', async () => {
    const { world, app, later, waits } = pool();
    world.road = 'busy';
    await forward(app, '/stop');
    await vi.waitFor(() => expect(waits.length).toBe(1));
    Object.assign(world, { road: 'open', wrote: true });
    await later(10_000);
    await vi.waitFor(() => expect(waits.length).toBe(1));
    expect([world.ended, world.commands.at(-1)!.ask]).toEqual([[], true]);
  });

  it('restarted before the person was told, and they have written since: only the result is asked for', async () => {
    const { world, app, newHolder, waits } = pool();
    world.road = 'hangs';
    await forward(app, '/stop');
    await vi.waitFor(() => expect(world.commands).toHaveLength(1));
    Object.assign(world, { road: 'open', wrote: true });
    newHolder().resume();
    await vi.waitFor(() => expect(waits.length).toBe(1));
    expect([world.ended, world.commands.at(-1)!.ask]).toEqual([[], true]);
  });

  it('ends nothing when the two minutes run out while the claim is written', async () => {
    const { world, spies, app } = pool();
    world.tick = 121_000;
    await forward(app, '/stop');
    await vi.waitFor(() => expect(spies.sent).toHaveLength(1));
    expect([world.ended, spies.sent[0].startsWith('This stop request arrived too late')]).toEqual([[], true]);
  });

  it.each([
    ['another session took its place', (w: { session: string; clock: number }) => { w.session = 'id-new'; }],
    ['the two minutes ran out', (w: { session: string; clock: number }) => { w.clock += 121_000; }],
  ])('presses no key when, during the look at the session, %s', async (_name, change) => {
    const { world, newHolder } = pool();
    world.onLook = () => change(world);
    await newHolder().interrupt({ topicId: TOPIC, chatId: -1001, messageId: 96, fromUserId: 1, sentAt: world.clock });
    expect([world.commands.length, world.keys]).toEqual([1, []]);
  });

  it('never touches a session that belongs to another conversation, though its name is still bound here', async () => {
    const touched: string[] = [];
    const handle = conversationStopHandler({
      stateDir: path.join(root, 'owner', '.instar'), self: () => 'owner', leaseHolder: () => 'holder', ownerOf: () => 'owner',
      telegram: () => ({ getVerifiedOwner: () => 1, matchesStopSource: () => true, getSessionForTopic: () => 'there',
        onSentinelKillSession: (name: string) => { touched.push(name); return true; }, onSentinelStopCustody: () => true }) as never,
      sessions: { listRunningSessions: () => [{ id: 'x', tmuxSession: 'there', telegramTopicId: TOPIC + 1, startedAt: '2026-01-01T00:00:00.000Z' }],
        checkSessionWorkState: async () => 'working', sendKey: (name: string) => { touched.push(name); return true; }, commandsAfterStop: async () => null } as never,
      recordStop: () => {}, stopAutonomous: () => {}, wasKilled: () => false,
    });
    const stop = { type: 'conversation-stop' as const, topicId: TOPIC, chatId: -1001, messageId: 95, fromUserId: 1, sentAt: Date.now() };
    expect(await handle({ ...stop, mode: 'end' }, 'holder')).toEqual({ state: 'done', part: { outcome: 'no-session', hadSession: false } });
    await handle({ ...stop, mode: 'interrupt' }, 'holder');
    expect(touched).toEqual([]);
  });

  it('presses Escape there once for a message that may mean a stop, and ends nothing', async () => {
    const { world, newHolder } = pool();
    const stop = { topicId: TOPIC, chatId: -1001, messageId: 98, fromUserId: 1, sentAt: world.clock };
    await newHolder().interrupt(stop);
    await newHolder().interrupt(stop);
    await newHolder().interrupt({ ...stop, messageId: 97, sentAt: world.clock - 121_000 });
    expect([world.keys, world.ended]).toEqual([['there'], []]);
  });
});

describe('/internal/telegram-forward — wiring integrity', () => {
  it('the forward route source decides via ctx.sentinel.decideInboundDisposition before routing', () => {
    const src = fs.readFileSync(
      path.join(__dirname, '..', '..', 'src', 'server', 'routes.ts'),
      'utf-8',
    );
    // The forward route's body is the shared inbound handler (mobile-operator-chat §2.2).
    const fwdIdx = src.indexOf('const telegramForwardHandler = async');
    expect(fwdIdx).toBeGreaterThan(-1);
    // The onTopicMessage routing call marks "message handed to session".
    const routeIdx = src.indexOf('ctx.telegram.onTopicMessage(message)', fwdIdx);
    const decideIdx = src.indexOf('ctx.sentinel?.decideInboundDisposition(', fwdIdx);
    expect(decideIdx).toBeGreaterThan(-1);            // sentinel disposition is consulted on this path
    expect(decideIdx).toBeLessThan(routeIdx);         // ...BEFORE the message is routed (operator-channel-sacred)
  });
});
