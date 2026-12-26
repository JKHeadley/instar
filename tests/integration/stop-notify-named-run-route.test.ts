/**
 * Integration (Tier 2) — notify-on-stop Layer B through the REAL
 * /internal/stop-gate/evaluate route (createRoutes), narrowed 2026-11-01 after
 * the Lifeline noise bug: a shadow `continue` on a session whose topic has a LIVE
 * autonomous run is sent to THAT topic, naming the run and its last message; an
 * `escalate` (the gate's "not sure") is log-only; a stall with no live run is
 * log-only.
 */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import { createRoutes } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { StopGateDb } from '../../src/core/StopGateDb.js';
import { UnjustifiedStopGate } from '../../src/core/UnjustifiedStopGate.js';
import { setMode, _resetForTests } from '../../src/server/stopGate.js';
import { buildStopCheckJevFirst } from '../../src/core/JevFirstStopCheck.js';
import type { DecisionRowInput } from '../../src/core/JudgmentProvenanceLog.js';
import { StopNotifier, type StopNotifierConfig } from '../../src/monitoring/StopNotifier.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { IntelligenceProvider } from '../../src/core/types.js';

const SESSION = 'sess-named-run';
const TOPIC = '4242';

const CONTINUE = JSON.stringify({
  decision: 'continue',
  rule: 'U2_PLAN_FILE_NEXT_STEP_EXPLICIT',
  evidence_pointer: { plan_file: 'docs/plan.md' },
  rationale: 'plan lists the next step',
});
const ESCALATE = JSON.stringify({
  decision: 'escalate',
  rule: 'U_AMBIGUOUS_INSUFFICIENT_SIGNAL',
  evidence_pointer: {},
  rationale: 'unclear',
});

const BODY = {
  sessionId: SESSION,
  evidenceMetadata: {
    artifacts: [{ path: 'docs/plan.md', introducingCommit: null, latestCommit: null, createdThisSession: false, modifiedThisSession: false }],
    signals: {},
    sessionStartTs: 1,
  },
  untrustedContent: { stopReason: 'end_turn', recentTurns: [{ source: 'agent', text: 'Tests are running; I will check back.' }] },
};

let root = '';
let stateDir = '';
let db: StopGateDb | null = null;
let server: Server | null = null;
let sent: Array<{ topicId: string; sessionId: string; text: string }> = [];
let logged: Array<{ sessionId: string; detail: string }> = [];
let providerCalls = 0;
let judgeGate: Promise<void> | null = null;

beforeEach(() => {
  _resetForTests();
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'stop-notify-named-run-'));
  stateDir = path.join(root, '.instar');
  fs.mkdirSync(path.join(stateDir, 'autonomous'), { recursive: true });
  fs.writeFileSync(
    path.join(stateDir, 'topic-session-registry.json'),
    JSON.stringify({ topicToSession: { [TOPIC]: 'echo-named-run' } }),
  );
  sent = [];
  logged = [];
  providerCalls = 0;
  judgeGate = null;
});
afterEach(async () => {
  if (server) await new Promise<void>(r => server!.close(() => r()));
  server = null;
  db?.close();
  db = null;
  _resetForTests();
  SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/integration/stop-notify-named-run-route.test.ts:cleanup' });
});

function writeRun(active: boolean, goal = 'Fix the Lifeline noise bug'): void {
  fs.writeFileSync(
    path.join(stateDir, 'autonomous', `${TOPIC}.local.md`),
    `---\nactive: ${active}\ngoal: "${goal}"\nreport_topic: "${TOPIC}"\n---\n`,
  );
}

async function boot(verdict: string, draw = true, developmentAgent = false, stopCheckJevFirst?: ReturnType<typeof buildStopCheckJevFirst>, over: { notifier?: StopNotifierConfig | null; guard?: unknown } = {}): Promise<string> {
  db = new StopGateDb({ dbPath: path.join(root, 'stop-gate.db') });
  const intelligence: IntelligenceProvider = { evaluate: async () => { providerCalls += 1;
      if (judgeGate) await judgeGate;
      return verdict; } };
  const gate = new UnjustifiedStopGate({ intelligence, breakerStateStore: db, breakerKey: 'named-run' });
  const stopNotifier = over.notifier === null ? null : new StopNotifier({
    notifyTopic: (topicId, sessionId, text) => sent.push({ topicId, sessionId, text }),
    log: (_kind, sessionId, detail) => logged.push({ sessionId, detail }),
  }, over.notifier ?? {});
  const sessionManager = {
    getCachedRunningSessions: () => ({ sessions: [{ claudeSessionId: SESSION, tmuxSession: 'echo-named-run' }] }),
  };
  const app = express();
  app.use(express.json());
  app.use(authMiddleware('test-token', 'test-agent'));
  app.use(createRoutes({
    config: { authToken: 'test-token', stateDir, projectDir: root, projectName: 'echo', port: 0, developmentAgent, ...('guard' in over ? { monitoring: { selfDeferralGuard: { enabled: over.guard } } } : {}) },
    stateDir,
    startTime: new Date(),
    sessionManager,
    unjustifiedStopGate: gate,
    stopGateDb: db,
    stopNotifier,
    stopCheckShadowDraw: () => draw,
    stopCheckJevFirst,
  } as any));
  server = app.listen(0);
  await new Promise<void>(r => server!.once('listening', () => r()));
  return `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}

async function post(url: string): Promise<Record<string, unknown>> {
  const res = await fetch(`${url}/internal/stop-gate/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-token' },
    body: JSON.stringify(BODY),
  });
  return await res.json() as Record<string, unknown>;
}

describe('notify-on-stop Layer B — named run, own topic (real evaluate route)', () => {
  it("a shadow continue on a live autonomous run is sent to the run's topic, naming the run and its last message", async () => {
    writeRun(true);
    const url = await boot(CONTINUE);
    setMode('shadow');
    const json = await post(url);
    expect(json.decision).toBe('continue');
    expect(sent).toHaveLength(1);
    expect(sent[0].topicId).toBe(TOPIC);
    expect(sent[0].sessionId).toBe(SESSION);
    expect(sent[0].text).toContain('Fix the Lifeline noise bug');
    expect(sent[0].text).toContain('Tests are running; I will check back.');
    expect(sent[0].text).not.toContain('end_turn'); // a harness stop code is never quoted as the message
  });

  it('a live named run is judged even when the injected draw misses', async () => {
    writeRun(true);
    const url = await boot(CONTINUE, false, true);
    setMode('shadow');
    const json = await post(url);
    expect(json).toMatchObject({ decision: 'allow', shadow: 'deferred' });
    const until = Date.now() + 1_000;
    while (Date.now() < until && (sent.length < 1 || db!.recentEvents(1).length < 1)) await new Promise(r => setTimeout(r, 10));
    expect(sent).toHaveLength(1);
    expect(db!.recentEvents(1)[0]).toMatchObject({ shadowChance: 'always' });
  });


  it('an autonomous mark without a live goal is sampled and can be skipped', async () => {
    writeRun(true, '');
    const url = await boot(CONTINUE, false, true);
    setMode('shadow');
    const json = await post(url);
    expect(json).toMatchObject({ decision: 'allow', shortCircuit: 'shadow-sample' });
    expect(providerCalls).toBe(0);
    expect(db!.recentEvents(10)).toHaveLength(0);
  });


  it('does not notify when the run becomes inactive while judging', async () => {
    writeRun(true);
    let release!: () => void;
    judgeGate = new Promise<void>(resolve => { release = resolve; });
    const url = await boot(CONTINUE, true, true);
    setMode('shadow');
    await post(url); // trial mode answers before the verdict
    const asked = Date.now() + 5_000;
    while (Date.now() < asked && providerCalls < 1) await new Promise(r => setTimeout(r, 10));
    expect(providerCalls).toBe(1);
    writeRun(false);
    release();
    const until = Date.now() + 5_000;
    while (Date.now() < until && db!.recentEvents(1).length < 1) await new Promise(r => setTimeout(r, 10));
    expect(db!.recentEvents(10)).toHaveLength(1);
    expect(sent).toHaveLength(0);
  });

  it('an escalate on the same live run is log-only', async () => {
    writeRun(true);
    const url = await boot(ESCALATE);
    setMode('shadow');
    const json = await post(url);
    expect(json.decision).toBe('escalate');
    expect(sent).toHaveLength(0);
    expect(logged).toHaveLength(1);
    expect(logged[0].sessionId).toBe(SESSION);
  });

  it('a shadow continue whose run file says active: false sends nothing', async () => {
    writeRun(false);
    const url = await boot(CONTINUE);
    setMode('shadow');
    await post(url);
    expect(sent).toHaveLength(0);
  });
});


describe('shadow mode without a listener: the model is not asked', () => {
  async function notAsked(url: string): Promise<number> {
    const res = await fetch(`${url}/internal/stop-gate/log`, { headers: { Authorization: 'Bearer test-token' } });
    return ((await res.json()) as { shadow: { notAsked: number } }).shadow.notAsked;
  }
  async function expectNotAsked(url: string): Promise<void> {
    setMode('shadow');
    const json = await post(url);
    expect(json).toMatchObject({ decision: 'allow', rule: null, reminder: '', shortCircuit: 'shadow-not-asked' });
    expect(providerCalls).toBe(0);
    expect(db!.recentEvents(10)).toHaveLength(0); // no row: not asked is not passed
    expect(await notAsked(url)).toBe(1);
    expect(sent).toHaveLength(0);
  }

  it('no autonomous run', async () => {
    await expectNotAsked(await boot(CONTINUE));
  });

  it('a run file that says active: false', async () => {
    writeRun(false);
    await expectNotAsked(await boot(CONTINUE));
  });

  it('a live run, but no Telegram', async () => {
    writeRun(true);
    await expectNotAsked(await boot(CONTINUE, true, false, undefined, { notifier: null }));
  });

  it('a live run, but the notice is switched off', async () => {
    writeRun(true);
    await expectNotAsked(await boot(CONTINUE, true, false, undefined, { notifier: { enabled: false } }));
  });

  it('neither Jev nor the fallback model is asked', async () => {
    let jevAsked = 0;
    const jev = { getPoint: () => { jevAsked += 1; return { stage: 'live' }; }, gateway: { decide: async () => { jevAsked += 1; throw new Error('not expected'); } } };
    await expectNotAsked(await boot(CONTINUE, true, false, jev as never));
    expect(jevAsked).toBe(0);
  });

  it('a development agent with the guard switched off does not wait either', async () => {
    const url = await boot(CONTINUE, true, true, undefined, { guard: false });
    setMode('shadow');
    expect(await post(url)).toMatchObject({ decision: 'allow', shortCircuit: 'shadow-not-asked' });
    expect(providerCalls).toBe(0);
  });
});

describe('the model is still asked', () => {
  async function expectAsked(url: string, notices: number): Promise<void> {
    setMode('shadow');
    expect(await post(url)).toMatchObject({ decision: 'continue' });
    expect(providerCalls).toBe(1);
    expect(db!.recentEvents(10)).toHaveLength(1);
    expect(sent).toHaveLength(notices);
  }

  it('for a live run with attended sessions included, and the notice goes out once', async () => {
    writeRun(true);
    await expectAsked(await boot(CONTINUE, true, false, undefined, { notifier: { unattendedOnly: false } }), 1);
  });

  it('when the run file is there but cannot be read', async () => {
    fs.mkdirSync(path.join(stateDir, 'autonomous', `${TOPIC}.local.md`)); // a folder in its place
    await expectAsked(await boot(CONTINUE), 0);
  });

  it('when the notifier fails to answer', async () => {
    const broken = vi.spyOn(StopNotifier.prototype, 'nobodyToTell').mockImplementationOnce(() => { throw new Error('broken'); });
    try {
      await expectAsked(await boot(CONTINUE), 0);
    } finally {
      broken.mockRestore();
    }
  });

  it('with the self-deferral guard on, also on an ordinary agent and without a run', async () => {
    const url = await boot(CONTINUE, true, false, undefined, { guard: true });
    setMode('shadow');
    expect(await post(url)).toMatchObject({ decision: 'allow', shadow: 'deferred' });
    await vi.waitFor(() => expect(db!.recentEvents(10)).toHaveLength(1), { timeout: 5_000 });
    expect(providerCalls).toBe(1);
    expect(db!.recentEvents(1)[0]).toMatchObject({ shadowChance: '1-in-50' });
  });

  it('when the guard state is not a clear off', async () => {
    const url = await boot(CONTINUE, true, false, undefined, { guard: 'unknown' });
    setMode('shadow');
    await post(url);
    await vi.waitFor(() => expect(providerCalls).toBe(1), { timeout: 5_000 });
    await vi.waitFor(() => expect(db!.recentEvents(10)).toHaveLength(1), { timeout: 5_000 });
  });

  it('in enforce mode without a run, and the ceiling still forces allow', async () => {
    const url = await boot(CONTINUE);
    setMode('enforce');
    const first = await post(url);
    expect(first).toMatchObject({ decision: 'continue' });
    expect(first.reminder).not.toBe('');
    expect(providerCalls).toBe(1);
    let last = first;
    for (let i = 0; i < 10 && last.decision === 'continue'; i++) last = await post(url);
    expect(last).toMatchObject({ decision: 'force_allow', shortCircuit: 'continue-ceiling' });
  });
});


describe('Jev on deferred stops', () => {
  it.each([
    ['both at threshold', 0.98, 0.98, 'confident'],
    ['one below threshold', 0.99, 0.97, 'uncertain'],
    ['could continue', 0, 0, 'requires-detail'],
    ['failure', 1, 1, 'jev-error'],
    ['missing key', 1, 1, 'no-key'],
    ['audit', 1, 1, 'audit'],
    ['shadow', 1, 1, 'shadow'],
    ['sample', 1, 1, 'shadow'],
  ] as const)('%s', async (scenario, first, second, reason) => {
    writeRun(scenario !== 'sample');
    let stage: 'live' | 'shadow' = scenario === 'shadow' ? 'shadow' : 'live';
    const rows: DecisionRowInput[] = [];
    let calls = 0;
    const options = {
      stateDir, developmentAgent: true, readConfig: () => ({ stage }),
      readKey: () => scenario === 'missing key' ? null : 'test-key',
      random: () => scenario === 'audit' ? 0.049 : 0.05,
      askJev: async () => {
        const probability = calls++ === 0 ? first : second;
        if (scenario === 'failure') throw new Error('fixture transport error');
        return { model: 'jev-1.13.0', probability, ms: 5, choice: {
          label: probability ? 'finished' : 'could_continue',
          probabilities: { finished: probability, waiting_on_other: 0, blocked_error: 0, could_continue: 1 - probability, unclear: 0 },
        } };
      },
      provenance: () => ({ recordDecisionFlushed: (row: DecisionRowInput) => { rows.push(row); return 'recorded'; } }) as never,
    };
    const url = await boot(CONTINUE, true, true, buildStopCheckJevFirst(options));
    setMode('shadow');
    const response = await post(url);
    expect(response).toMatchObject({ decision: 'allow', shadow: 'deferred' });
    await vi.waitFor(() => expect(db!.recentEvents(1)).toHaveLength(1));
    const event = db!.recentEvents(1)[0];
    const alone = scenario === 'both at threshold';
    expect(providerCalls).toBe(alone ? 0 : 1);
    expect(event).toMatchObject({
      eventId: response.eventId, shadowChance: scenario === 'sample' ? '1-in-50' : 'always',
      decision: alone ? 'allow' : 'continue', rule: alone ? 'JEV_ALLOW' : 'U2_PLAN_FILE_NEXT_STEP_EXPLICIT',
    });
    await vi.waitFor(() => expect(rows).toHaveLength(1));
    expect(calls).toBe(scenario === 'missing key' ? 0 : 2);
    expect(rows[0]).toMatchObject({ reason, fallbackRung: alone ? 'jev' : 'incumbent', stopGateEventId: event.eventId });
    if (alone) {
      expect(sent).toHaveLength(0);
      expect(event).toMatchObject({ selfDeferral: null, confidence: null, agentOwnable: null, turnEnding: null, allowClassRule: null });
      stage = 'shadow';
      await post(url);
      await vi.waitFor(() => expect(rows).toHaveLength(2));
      expect(rows[1].reason).toBe('shadow');
      expect(providerCalls).toBe(1);
    }
    if (scenario === 'audit') {
      expect(sent).toHaveLength(1);
      expect(rows[0].context).toMatchObject({
        jevOrders: [{ order: 'forward', probability: 1 }, { order: 'reversed', probability: 1 }],
        fallbackDetail: { incumbent: 'continue', rule: 'U2_PLAN_FILE_NEXT_STEP_EXPLICIT' },
        auditDisagree: true, _contentFull: { state: expect.stringContaining('Tests are running') },
      });
    }
  });
});
