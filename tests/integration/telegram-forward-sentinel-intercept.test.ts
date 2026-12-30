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

import { ensureLifelineIngressSecret, LIFELINE_SECRET_HEADER } from '../../src/core/LifelineIngressSecret.js';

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
