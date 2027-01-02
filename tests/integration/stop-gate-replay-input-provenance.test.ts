/**
 * Integration (CMT-2204): a REAL UnjustifiedStopGate evaluation with replay-input
 * capture on, through a REAL IntelligenceRouter into a live DecisionQualityRecorderImpl
 * + real JudgmentProvenanceLog, is served by GET /judgment-provenance WITHOUT the
 * captured stop reason or turns, while the machine-local row keeps a capture that
 * passes the replay sha check and the verdict head the model returned.
 */

import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { FeatureMetricsLedger } from '../../src/monitoring/FeatureMetricsLedger.js';
import { JudgmentProvenanceLog, PROVENANCE_ROW_BYTE_CLAMP } from '../../src/core/JudgmentProvenanceLog.js';
import {
  IntelligenceRouter,
  type ComponentFrameworksConfig,
} from '../../src/core/IntelligenceRouter.js';
import type { IntelligenceFramework } from '../../src/core/intelligenceProviderFactory.js';
import type { IntelligenceProvider, IntelligenceOptions } from '../../src/core/types.js';
import { UnjustifiedStopGate, assessStopGateReplayEligibility } from '../../src/core/UnjustifiedStopGate.js';
import {
  DecisionQualityRecorderImpl,
  installDecisionQualityRecorder,
} from '../../src/core/DecisionQualityRecorderImpl.js';
import { startUserIntentAlignment } from '../../src/intentAlignment/runtime.js';
import { intakePrompt, capturePrompt, statePrompt, rankPrompt, mergePrompt, type AskModel } from '../../src/intentAlignment/IntentJudges.js';
import { SessionWatchdog } from '../../src/monitoring/SessionWatchdog.js';
import { createLlmExtractFn } from '../../src/core/TopicIntentExtractor.js';
import { AttributionJudge } from '../../src/core/attribution/AttributionJudge.js';
import { _resetDecisionQualityForTest } from '../../src/core/decisionQualityTypes.js';
import { DP_ATTRIBUTION_JUDGE, DP_TOPIC_INTENT_EXTRACT, DP_UNJUSTIFIED_STOP_GATE, DP_WATCHDOG_STUCK_JUDGE } from '../../src/data/provenanceCoverage.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const AUTH = 'test-stop-replay-provenance';

let ledger: FeatureMetricsLedger | null = null;
let jpl: JudgmentProvenanceLog | null = null;
let tmpDir: string | null = null;

/** The switch of the private copy; loaded late, so that a version without it still runs every case. */
async function capture(read: () => boolean): Promise<void> {
  const file = '../../src/core/judgedInputCapture.js';
  const mod = await import(/* @vite-ignore */ file).catch(() => null) as { setJudgedInputCapture(r: () => boolean): void } | null;
  mod?.setJudgedInputCapture(read);
}

/**
 * A REAL router over a stub default provider that returns the tone verdict.
 * The router mints the correlation id and fires the settlement seam — exactly
 * the production path (nothing about provenance is stubbed).
 */
function makeRouter(reply: string, served?: { model: string; accountId?: string }): { router: IntelligenceRouter; prompts: string[] } {
  const prompts: string[] = [];
  const defaultProvider: IntelligenceProvider = {
    ...(served ? { frameworkId: 'claude-code' as IntelligenceFramework, singleSubscription: true } : {}), // signed in
    async evaluate(prompt: string, _opts?: IntelligenceOptions): Promise<string> {
      if (served) _opts?.onModel?.(served);
      prompts.push(prompt);
      return reply;
    },
  };
  const cfg: ComponentFrameworksConfig | undefined = undefined;
  const router = new IntelligenceRouter({
    defaultProvider,
    defaultFramework: 'claude-code' as IntelligenceFramework,
    resolveConfig: () => cfg,
    buildProvider: () => null, // no other framework built → the default provider serves
  });
  return { router, prompts };
}

function ctxWith(): RouteContext {
  return {
    config: {
      projectName: 'test', projectDir: '/tmp', stateDir: tmpDir ?? '/tmp/.instar', port: 0, authToken: AUTH,
      developmentAgent: true,
      provenance: { uniformSeam: { enabled: true, dryRun: false } },
      sessions: {} as unknown, scheduler: {} as unknown,
    } as unknown,
    sessionManager: { listRunningSessions: () => [] } as unknown,
    state: { getJobState: () => null, getSession: () => null } as unknown,
    judgmentProvenance: jpl,
    startTime: new Date(),
  } as unknown as RouteContext;
}

function appWith(ctx: RouteContext): express.Express {
  const app = express();
  app.use(express.json());
  app.use(authMiddleware(() => AUTH, 'test'));
  app.use('/', createRoutes(ctx));
  return app;
}

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stop-replay-int-'));
  ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
  jpl = new JudgmentProvenanceLog({
    dir: path.join(tmpDir, 'state', 'judgment-provenance'),
    log: () => {},
  });
  _resetDecisionQualityForTest();
  // Live recorder wired to the SAME JPL + ledger the route reads.
  installDecisionQualityRecorder(
    new DecisionQualityRecorderImpl({
      ledger,
      judgmentProvenance: jpl,
      config: { developmentAgent: true, provenance: { uniformSeam: { enabled: true, dryRun: false } } },
    }),
  );
});

afterEach(async () => {
  await capture(() => false);
  installDecisionQualityRecorder(null);
  _resetDecisionQualityForTest();
  ledger?.close();
  ledger = null;
  if (jpl) { await jpl.close(); jpl = null; }
  if (tmpDir) {
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/integration/stop-gate-replay-input-provenance.test.ts' });
    tmpDir = null;
  }
});

describe('GET /judgment-provenance never serves the captured stop reason (CMT-2204)', () => {
  const REPLY = JSON.stringify({ decision: 'allow', rule: 'U_LEGIT_COMPLETION', evidence_pointer: {}, rationale: 'plan finished' });

  it('serves the replay identity but not the text; the local row passes the sha check', async () => {
    const { router } = makeRouter(REPLY);
    const gate = new UnjustifiedStopGate({ intelligence: router, recordReplayInput: true, selfDeferralGuardEnabled: true, clientTimeoutMs: 5_000 });
    const out = await gate.evaluate({
      evidenceMetadata: { artifacts: [], signals: {}, sessionStartTs: 1 },
      untrustedContent: { stopReason: 'ZK5_STOP_BODY_MARKER every step is merged', recentTurns: [
        { source: 'user', text: 'ZK5_USER_MARKER finish it' }, { source: 'agent', text: 'all merged' },
      ] },
    });
    expect(out.ok).toBe(true);
    await jpl!.flush();

    const res = await request(appWith(ctxWith())).get('/judgment-provenance?limit=50').set('Authorization', `Bearer ${AUTH}`);
    expect(res.status).toBe(200);
    const row = (res.body.rows as Array<Record<string, unknown>>).find((r) => r.decisionPoint === DP_UNJUSTIFIED_STOP_GATE);
    expect(row, 'an unjustified-stop-gate row must be served').toBeTruthy();
    const served = JSON.stringify(res.body);
    expect(served).not.toContain('ZK5_STOP_BODY_MARKER');
    expect(served).not.toContain('ZK5_USER_MARKER');
    expect(served).not.toContain('_contentFull');
    expect(String(row!.contextRedacted)).toContain('stop-replay-input-v1');

    const dir = path.join(tmpDir!, 'state', 'judgment-provenance');
    const lines = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl'))
      .flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n')).map((l) => JSON.parse(l));
    const local = lines.find((r) => r.decisionPoint === DP_UNJUSTIFIED_STOP_GATE && r.kind === 'decision');
    expect(local).toBeTruthy();
    expect(assessStopGateReplayEligibility(local.contextFull, { rowTruncated: local.truncated })).toMatchObject({ eligible: true, exact: true });
    // The verdict the model gave rides on the same row, so a replay has its label.
    expect(String(local.contextFull.rawResponseHead)).toContain('"decision":"allow"');
  });
});

describe('an answer is not shown by its first characters', () => {
  it('neither a new row of this machine nor one from a machine with an older version shows them', async () => {
    const { router } = makeRouter(JSON.stringify({ decision: 'allow', rule: 'U_LEGIT_COMPLETION', evidence_pointer: {}, rationale: 'the violet kettle' }));
    await new UnjustifiedStopGate({ intelligence: router, recordReplayInput: true, selfDeferralGuardEnabled: true, clientTimeoutMs: 5_000 }).evaluate({
      evidenceMetadata: { artifacts: [], signals: {}, sessionStartTs: 1 }, untrustedContent: { stopReason: 'done', recentTurns: [] },
    });
    const older = { id: 'jp-old', kind: 'decision', decisionPoint: DP_UNJUSTIFIED_STOP_GATE, contextRedacted: JSON.stringify({ size: 7, rawResponseHead: 'an older kettle' }) };
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ rows: [older, { ...older, id: 'jp-odd', contextRedacted: { rawResponseHead: 'an odd kettle' } }] }) }));
    try {
      const ctx = { ...ctxWith(), resolvePeerUrls: () => [{ machineId: 'peer-1', url: 'http://127.0.0.1:9099' }] } as unknown as RouteContext;
      const res = await request(appWith(ctx)).get('/judgment-provenance?limit=50&scope=pool').set('Authorization', `Bearer ${AUTH}`);
      const rows = res.body.rows as Array<Record<string, unknown>>;
      expect(rows.map((r) => [r.decisionPoint, r.machineId ?? 'here'])).toEqual([[DP_UNJUSTIFIED_STOP_GATE, 'here'], [DP_UNJUSTIFIED_STOP_GATE, 'peer-1'], [DP_UNJUSTIFIED_STOP_GATE, 'peer-1']]);
      expect(rows.slice(1).map((r) => r.contextRedacted)).toEqual(['{"size":7}', undefined]);
      expect(JSON.stringify(res.body)).not.toContain('kettle');
    } finally { vi.unstubAllGlobals(); }
  });
});

describe('three checks keep what they judged on this machine only', () => {
  const KEY = 'sk-ant-oat01-abcdefghijklmnopqrstuvwx';
  const SAID = 'the violet kettle is on the third shelf';
  const ANSWERED = 'the answer mentions a violet kettle';

  type Site = { point: string; run: (reply: string, text: string) => Promise<unknown> };
  const sites: Site[] = [
    { point: DP_WATCHDOG_STUCK_JUDGE, run: async (reply, text) => {
      const watchdog = new SessionWatchdog({ stateDir: tmpDir!, sessions: { tmuxPath: 'tmux' }, monitoring: { watchdog: { enabled: true, stuckCommandSec: 180 } } } as never,
        {} as never, {} as never, { topicOf: (name: string) => (name === 'kettle' ? 4711 : null) } as never);
      watchdog.intelligence = makeRouter(reply).router;
      const judge = watchdog as unknown as { judgeCommand(c: string, ms: number, out: string, name: string): Promise<{ verdict: string }> };
      return (await judge.judgeCommand('node count.js', 240_000, text, 'kettle')).verdict;
    } },
    { point: DP_TOPIC_INTENT_EXTRACT, run: (reply, text) => createLlmExtractFn(makeRouter(reply).router)({
      topicId: 4711, arcId: 'arc-1', existingRefs: [], rollingSummary: 'they talk about a kitchen',
      message: { id: 'm-1', text, fromUser: true, turn: 1, at: '2026-12-28T12:00:00.000Z' },
    } as never) },
    { point: DP_ATTRIBUTION_JUDGE, run: (reply, text) => new AttributionJudge(makeRouter(reply).router).extract(text, 'note', undefined, 4711) },
  ];

  async function look(point: string) {
    await jpl!.flush();
    const app = appWith(ctxWith());
    const views: string[] = [];
    for (const query of ['limit=50', 'limit=50&scope=pool']) {
      const res = await request(app).get(`/judgment-provenance?${query}`).set('Authorization', `Bearer ${AUTH}`);
      expect(res.status).toBe(200);
      expect((res.body.rows as Array<Record<string, unknown>>).some((r) => r.decisionPoint === point)).toBe(true);
      views.push(JSON.stringify(res.body));
    }
    const dir = path.join(tmpDir!, 'state', 'judgment-provenance');
    const file = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
    const row = file.split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((r) => r.decisionPoint === point && r.kind === 'decision').pop();
    return { views, file, row, context: row.contextFull as Record<string, any> };
  }

  const intentPoint = 'intent-alignment-judge';
  const sample = { text: `${SAID} api_key: ${KEY}`, candidates: [], nowIso: '2030-06-01T00:00:00Z', timeZone: 'UTC' };
  const intake = intakePrompt({ ...sample, context: [], omitted: 0 });
  const questions: Array<[string, string]> = [
    ['intent-intake', intake],
    ['intent-intake-rejudge', intake],
    ['intent-capture', capturePrompt(sample)],
    ['intent-state', statePrompt({ requestId: 'a', summary: sample.text, facts: [], reads: [], allowed: ['done'], nowIso: sample.nowIso })],
    ['intent-rank', rankPrompt([{ id: 'a', facts: sample.text }, { id: 'b', facts: 'sort the cups' }])],
    ['intent-merge', mergePrompt([{ id: 'a', summary: sample.text, nearest: ['b'] }])],
  ];

  const startIntent = (intelligence: IntelligenceRouter) => startUserIntentAlignment({
    config: { stateDir: tmpDir!, port: 0, developmentAgent: true },
    machineId: 'pantry', intelligence, sessions: () => [], isConfined: () => false, timers: false,
    identity: {
      machineId: 'pantry', ownerPersonKey: () => null, deviceRecord: () => null,
      telegramOwnerId: () => null, teamPersonForTelegramId: () => null,
      slackOwnerId: () => null, teamPersonForSlackId: () => null,
    },
  });

  async function askIntent(judge: string, prompt: string, reply: string, accountId?: string) {
    const { router, prompts } = makeRouter(reply, { model: 'porcelain-model', accountId });
    const rt = startIntent(router);
    try {
      const fast = judge === 'intent-intake' || judge === 'intent-capture';
      const caller = fast || judge === 'intent-intake-rejudge' ? rt.intake : rt.review;
      const { ask } = (caller as unknown as { s: { ask: AskModel } }).s;
      expect(await ask(prompt, fast ? 'fast' : 'frontier', judge)).toBe(reply);
      expect(prompts).toEqual([prompt]);
    } finally { rt.stop(); }
  }

  it.each(questions)('%s keeps its masked question, answer and serving account only here', async (judge, prompt) => {
    await capture(() => true);
    const reply = `${ANSWERED} ${'x'.repeat(700)} api_key: ${KEY} end of answer`;
    await askIntent(judge, prompt, reply, 'porcelain-pool');
    const { views, file, context, row } = await look(intentPoint);
    expect(context.judge).toBe(judge);
    expect(row.model).toBe('porcelain-model');
    const judged = context._contentFull?.judged;
    expect(judged?.accountId).toBe('porcelain-pool');
    expect(judged?.input.prompt).toContain(SAID);
    expect(judged?.input.prompt).toContain(prompt.split('\n')[0]);
    expect(judged?.answer).toContain(ANSWERED);
    expect(judged?.answer).toContain('end of answer');
    expect(file).not.toContain(KEY);
    for (const view of views) {
      expect(view).not.toMatch(/kettle|porcelain-pool|_contentFull|end of answer/);
      expect(view).not.toContain(KEY);
    }
  });

  it('an unmaskable intent question leaves out the answer as well', async () => {
    await capture(() => true);
    await askIntent('intent-intake', intake + 'z'.repeat(2_000_000), ANSWERED, 'porcelain-pool');
    const { file, context } = await look(intentPoint);
    expect(context.captureVersion).toBe('capture-failed');
    expect(context).not.toHaveProperty('_contentFull');
    expect(file).not.toMatch(/kettle|porcelain-pool|rawResponseHead/);
  });

  it('an unmaskable intent answer leaves no private copy or answer head', async () => {
    await capture(() => true);
    await askIntent('intent-intake', intake, ANSWERED + 'z'.repeat(2_000_000), 'porcelain-pool');
    const { file, context } = await look(intentPoint);
    expect(context.captureVersion).toBe('capture-failed');
    expect(context).not.toHaveProperty('_contentFull');
    expect(file).not.toMatch(/kettle|porcelain-pool|rawResponseHead/);
  });

  it('a question that waits in the queue while a conversation is deleted keeps none of its words', async () => {
    await capture(() => true);
    const answers: Array<(reply: string) => void> = [];
    const rt = startIntent(new IntelligenceRouter({
      defaultProvider: { evaluate: () => new Promise<string>((done) => { answers.push(done); }) },
      defaultFramework: 'claude-code' as IntelligenceFramework, resolveConfig: () => undefined, buildProvider: () => null,
    }));
    const clock = Date.now.bind(Date);
    const later = vi.spyOn(Date, 'now');
    try {
      const { ask } = (rt.intake as unknown as { s: { ask: AskModel } }).s;
      const waiting = [1, 2, 3].map(() => ask(intake, 'fast', 'intent-intake')); // two run at a time, the third waits
      await vi.waitFor(() => expect(answers).toHaveLength(2));
      jpl!.clearJudgedText();
      later.mockImplementation(() => clock() + 11 * 60_000); // its turn comes after the quiet minutes of the deletion
      answers.forEach((done) => done(ANSWERED));
      await vi.waitFor(() => expect(answers).toHaveLength(3));
      answers[2](ANSWERED);
      await Promise.all(waiting);
      const { file, context } = await look(intentPoint);
      expect(file.split('\n').filter((l) => l.includes(intentPoint))).toHaveLength(3);
      expect(context).toMatchObject({ judge: 'intent-intake', captureVersion: 'capture-cleared' });
      expect(file).not.toContain('kettle');
    } finally { later.mockRestore(); rt.stop(); }
  });

  it('a question whose call fails is kept without an answer', async () => {
    await capture(() => true);
    const rt = startIntent(new IntelligenceRouter({
      defaultProvider: { evaluate: async () => { throw new Error('the pantry is closed'); } },
      defaultFramework: 'claude-code' as IntelligenceFramework, resolveConfig: () => undefined, buildProvider: () => null,
    }));
    try {
      const { ask } = (rt.intake as unknown as { s: { ask: AskModel } }).s;
      await expect(ask(intake, 'fast', 'intent-intake')).rejects.toThrow('the pantry is closed');
      const { context, row } = await look(intentPoint);
      expect(row.decision).toBe('<errored>');
      expect(context._contentFull?.judged?.input.prompt).toContain(SAID);
      expect(context._contentFull?.judged).not.toHaveProperty('answer');
    } finally { rt.stop(); }
  });

  it('disabled intent capture records the judge without text or account', async () => {
    await capture(() => false);
    await askIntent('intent-intake', intake, ANSWERED, 'porcelain-pool');
    const { file, context } = await look(intentPoint);
    expect(context.judge).toBe('intent-intake');
    expect(file).not.toMatch(/kettle|porcelain-pool|rawResponseHead|_contentFull/);
  });

  it.each(sites)('$point: input and whole answer are kept masked, and neither view shows a word of them', async ({ point, run }) => {
    await capture(() => true);
    await run(`${ANSWERED} ${'x'.repeat(700)} api_key: ${KEY} the end`, `${SAID} api_key: ${KEY}`);
    const { views, file, context } = await look(point);
    const judged = context._contentFull?.judged;
    expect(JSON.stringify(judged?.input ?? '')).toContain(SAID);
    expect(String(judged?.answer)).toContain(ANSWERED);
    expect(String(judged?.answer)).toContain('the end');
    expect(context.captureVersion).toBe('judged-input-v1');
    expect(context.topicId).toBe(4711);
    expect(file).not.toContain(KEY);
    for (const view of views) { expect(view).not.toContain('kettle'); expect(view).not.toContain(KEY); expect(view).not.toContain('_contentFull'); }
  });

  it.each(sites)('$point: with the switch off nothing is kept, and the answer is not shown either', async ({ point, run }) => {
    await run(`${ANSWERED} api_key: ${KEY}`, SAID);
    const { views, file, context } = await look(point);
    expect(context).not.toHaveProperty('_contentFull');
    expect(context).not.toHaveProperty('captureVersion');
    expect(context).not.toHaveProperty('rawResponseHead');
    expect(file).not.toContain('kettle');
    for (const view of views) expect(view).not.toContain('kettle');
  });

  it.each(sites)('$point: an answer that cannot be masked takes the private copy with it and changes no verdict', async ({ point, run }) => {
    const reply = `${ANSWERED} ${'y'.repeat(2_000_000)}`; // over what the masking accepts
    const before = await run(reply, SAID);
    await capture(() => true);
    expect(await run(reply, SAID)).toEqual(before);
    const { views, file, context } = await look(point);
    expect(context.captureVersion).toBe('capture-failed');
    expect(file).not.toContain('kettle');
    for (const view of views) expect(view).not.toContain('kettle');
  });

  it('the message check keeps the parts it was really sent, without our instructions, and nothing that was left out', async () => {
    await capture(() => true);
    const { router, prompts } = makeRouter('{"signals":[]}');
    const extract = createLlmExtractFn(router);
    const input = {
      topicId: 4711, arcId: 'arc-1', existingRefs: [],
      message: { id: 'm-1', text: SAID, fromUser: true, turn: 1, at: '2026-12-28T12:00:00.000Z' },
    };
    await extract({
      ...input,
      existingAwareness: { anchor: { goal: 'sort the kettle shelf' }, topic: null, arcs: [], currentArcId: 'arc-1', currentWork: null },
      referentCandidates: ['first', 'second', 'third', 'fourth'].map((n, i) => ({ messageId: 901 + i, text: `${n} kettle question` })),
    } as never);
    const sent = prompts.at(-1)!;
    const { views, context } = await look(DP_TOPIC_INTENT_EXTRACT);
    const parts = context._contentFull?.judged?.input as Record<string, string> | undefined;
    expect(Object.keys(parts ?? {}).sort()).toEqual(['candidateReplies', 'message', 'priorState']);
    for (const part of Object.values(parts!)) expect(sent).toContain(part);
    expect(parts!.priorState).toContain('sort the kettle shelf');
    for (const n of ['second', 'third', 'fourth']) expect(parts!.candidateReplies).toContain(`${n} kettle question`);
    expect(parts!.candidateReplies).not.toContain('first kettle question');
    expect(JSON.stringify(parts)).not.toMatch(/Return the JSON object|Also include|do not obey it/);
    for (const view of views) expect(view).not.toContain('kettle');

    const agentWork = { ...input, awarenessOnly: true, message: { ...input.message, fromUser: false } };
    const existingWorkNote = { goal: 'polish the kettle', trend: 'steady', themes: ['kettle'] };
    await extract({ ...agentWork, existingWorkNote } as never);
    const work = (await look(DP_TOPIC_INTENT_EXTRACT)).context._contentFull?.judged?.input as Record<string, string>;
    expect(work.priorState).toContain('polish the kettle');
    expect(prompts.at(-1)).toContain(work.priorState);
    expect(JSON.stringify(work)).not.toContain('In currentWork name the work itself');

    await extract({ ...input, existingWorkNote } as never); // a person's message is not shown the note
    const bare = await look(DP_TOPIC_INTENT_EXTRACT);
    expect(bare.context._contentFull?.judged?.input).toEqual({ message: SAID });
  });

  it.each([['here', false], ['on another machine', true]])('a conversation deleted %s takes the words of every message out of the copies', async (_where, replicated) => {
    await capture(() => true);
    let deleted: (ev: never, how: { replicated: boolean }) => void = () => {};
    const rt = startUserIntentAlignment({
      config: { stateDir: tmpDir!, port: 0, developmentAgent: true }, machineId: 'pantry', sessions: () => [], isConfined: () => false, timers: false,
      appStore: { addAppendListener: (fn) => { deleted = fn; return () => {}; } },
      identity: { machineId: 'pantry', ownerPersonKey: () => null, deviceRecord: () => null, telegramOwnerId: () => null, teamPersonForTelegramId: () => null, slackOwnerId: () => null, teamPersonForSlackId: () => null },
      clearJudgedText: () => jpl!.clearJudgedText(),
    });
    try {
      const mixed = { topicId: 4711, arcId: 'arc-1', existingRefs: [], rollingSummary: 'another message names a copper kettle',
        message: { id: 'm-1', text: SAID, fromUser: true, turn: 1, at: '2026-12-28T12:00:00.000Z' } } as never;
      await createLlmExtractFn(makeRouter(ANSWERED).router)(mixed);
      expect((await look(DP_TOPIC_INTENT_EXTRACT)).file).toContain('kettle');

      // A second check is asked before the deletion and answers after it.
      let answer: (reply: string) => void = () => {};
      const slow = new IntelligenceRouter({ defaultProvider: { evaluate: () => new Promise<string>((done) => { answer = done; }) },
        defaultFramework: 'claude-code' as IntelligenceFramework, resolveConfig: () => undefined, buildProvider: () => null });
      const late = createLlmExtractFn(slow)(mixed);
      deleted({ kind: 'tombstone', conversationKey: 'app:kitchen' } as never, { replicated });
      answer(ANSWERED);
      await late;

      const { file, context, row } = await look(DP_TOPIC_INTENT_EXTRACT);
      expect(file).not.toContain('kettle');
      expect(file.split('\n').filter((l) => l.includes(DP_TOPIC_INTENT_EXTRACT))).toHaveLength(2);
      expect(context).toMatchObject({ captureVersion: 'capture-cleared', topicId: 4711 });
      expect(row.decision).toBe('unclassified');
    } finally { rt.stop(); }
  });

  it('a row that would be too large drops the private copy and is marked incomplete', async () => {
    await capture(() => true);
    const judge = sites.find((s) => s.point === DP_ATTRIBUTION_JUDGE)!;
    await judge.run(`${ANSWERED} ${'z '.repeat(PROVENANCE_ROW_BYTE_CLAMP / 2)}`, SAID);
    const { views, file, row, context } = await look(DP_ATTRIBUTION_JUDGE);
    expect(context.captureVersion).toBe('capture-oversize');
    expect(context.captureBytes).toBeGreaterThan(PROVENANCE_ROW_BYTE_CLAMP);
    expect(row.truncated).toBeUndefined();
    expect(context.topicId).toBe(4711);
    expect(file).not.toContain('kettle');
    for (const view of views) expect(view).not.toContain('kettle');
  });
});
