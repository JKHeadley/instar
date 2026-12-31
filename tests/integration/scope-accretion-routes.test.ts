// safe-git-allow: test-tmpdir-cleanup — afterEach removes per-test mkdtempSync tmpdir.
/**
 * Scope-Accretion Completion Discipline — Tier 2 (full HTTP pipeline).
 * Spec: autonomous-scope-accretion-completion.md §2 (R14/R25/R30/R35/R36/R43/R44).
 *
 * Mounts the REAL createRoutes router (the production chokepoint) over supertest
 * with a REAL AutonomousRunStore on a tmp state dir, a REAL git repo as the
 * run's work_dir, a REAL CompletionEvaluator over a stub provider, and a fake
 * Telegram adapter capturing sends/attention items.
 *
 * Round-trips: register → 409 semantics → deterministic HOLD without a judge
 * spend → PIN ratify → met path → PIN override → run-end enumeration →
 * unattributed-done-claim refusal → runId pair check → registered-condition
 * authority → parseStopSignals whitelist (forged blocking fields dropped).
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AutonomousRunStore } from '../../src/core/AutonomousRunStore.js';
import { stopAutonomousTopic } from '../../src/core/AutonomousSessions.js';
import { createRoutes } from '../../src/server/routes.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { ensureLifelineIngressSecret, LIFELINE_SECRET_HEADER } from '../../src/core/LifelineIngressSecret.js';
import { CompletionEvaluator } from '../../src/core/CompletionEvaluator.js';
import type { IntelligenceProvider } from '../../src/core/types.js';

const PIN = '424242';
let tmp: string;
let repo: string;

interface FakeTelegram {
  sends: Array<{ topicId: number; text: string }>;
  attention: Array<Record<string, unknown>>;
  sendToTopic: (topicId: number, text: string) => Promise<{ messageId: number }>;
  createAttentionItem: (item: Record<string, unknown>) => Promise<Record<string, unknown>>;
  onScopeAccretionInbound: unknown;
}

function fakeTelegram(): FakeTelegram {
  const t: FakeTelegram = {
    sends: [],
    attention: [],
    onScopeAccretionInbound: null,
    async sendToTopic(topicId, text) {
      t.sends.push({ topicId, text });
      return { messageId: 900 + t.sends.length };
    },
    async createAttentionItem(item) {
      t.attention.push(item);
      return item;
    },
  };
  return t;
}

function capturingProvider(reply = 'MET\nlooks done'): { provider: IntelligenceProvider; prompts: string[] } {
  const prompts: string[] = [];
  return {
    prompts,
    provider: {
      async evaluate(prompt: string): Promise<string> {
        prompts.push(prompt);
        return reply;
      },
    },
  };
}

function git(args: string[], cwd: string): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' });
}

function makeRepo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-sa-repo-'));
  git(['init', '-q', '.'], dir);
  git(['config', 'user.email', 't@t'], dir);
  git(['config', 'user.name', 't'], dir);
  fs.writeFileSync(path.join(dir, 'README.md'), 'seed\n');
  git(['add', '-A'], dir);
  git(['commit', '-qm', 'init'], dir);
  return dir;
}

interface AppBundle {
  app: express.Express;
  telegram: FakeTelegram;
  prompts: string[];
  typed: Array<{ session: string; text: string }>;
}

function makeApp(opts: { reply?: string; breakerK?: number; sessions?: Record<string, number>; operatorUid?: string; review?: ReturnType<typeof vi.fn> } = {}): AppBundle {
  const telegram = fakeTelegram();
  const { provider, prompts } = capturingProvider(opts.reply);
  const typed: AppBundle['typed'] = [];
  const ctx = {
    completionEvaluator: new CompletionEvaluator({ intelligence: provider }),
    telegram: opts.review ? { ...telegram, getSessionForTopic: (topic: number) => topic === 9984 ? 'same-chat' : null } : telegram,
    messageRouter: opts.review ? { forceLocalSender: (from: unknown) => from, send: opts.review } : undefined,
    topicOperatorStore: opts.operatorUid ? { getOperator: () => ({ uid: opts.operatorUid }) } : null,
    hookEventReceiver: { receive: () => true },
    sessionManager: {
      getSessionById: (id: string) => (opts.sessions && id in opts.sessions ? { id, claudeSessionId: `tool-${id}`, telegramTopicId: opts.sessions[id] } : undefined),
      setClaudeSessionId: () => {},
      sendInput: (session: string, text: string) => { typed.push({ session, text }); return session !== 'made-up-gone'; },
    },
    featureMetricsLedger: null,
    config: {
      authToken: 'test',
      dashboardPin: PIN,
      stateDir: tmp,
      projectDir: tmp,
      port: 0,
      sessions: { maxSessions: 5 },
      autonomousSessions: {
        completionDiscipline: { scopeAccretion: { enabled: true, breakerK: opts.breakerK ?? 3 } },
        maxDurationMs: 48 * 3_600_000,
      },
    },
    stateDir: tmp,
  } as unknown as Parameters<typeof createRoutes>[0];
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use(createRoutes(ctx));
  return { app, telegram, prompts, typed };
}

async function register(app: express.Express, topicId = '9984', extra: Record<string, unknown> = {}) {
  const res = await request(app).post('/autonomous/register').send({
    topicId,
    condition: 'the feature is verifiably shipped',
    workDir: repo,
    startedAt: new Date(Date.now() - 60_000).toISOString(),
    endAt: new Date(Date.now() + 3_600_000).toISOString(),
    ...extra,
  });
  return res;
}

/** Create the evasion-shaped artifact VIA BASH HEREDOC (tool events never see it). */
function heredocSpec(name = 'foo') {
  execFileSync('bash', ['-c', `cat > docs/specs/${name}.md <<'EOF'\n# ${name}\nA spec this run drafted.\nEOF`], { cwd: repo });
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-sa-int-'));
  repo = makeRepo();
  fs.mkdirSync(path.join(repo, 'docs', 'specs'), { recursive: true });
});
afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.rmSync(repo, { recursive: true, force: true });
});

describe('POST /autonomous/register (R30/R43)', () => {
  it('registers a run, mints a server runId, and refuses a re-register while active (409)', async () => {
    const { app } = makeApp();
    const first = await register(app);
    expect(first.status).toBe(200);
    expect(first.body.runId).toMatch(/^run-/);
    const second = await register(app);
    expect(second.status).toBe(409);
    expect(second.body.existingRunId).toBe(first.body.runId);
  });

  it('clamps an unbounded endAt to the maxDurationMs ceiling', async () => {
    const { app } = makeApp();
    const res = await register(app, '9985', { endAt: new Date(Date.now() + 400 * 3_600_000).toISOString() });
    expect(res.status).toBe(200);
    expect(res.body.clamped).toBe(true);
  });

  it('400s without topicId/condition', async () => {
    const { app } = makeApp();
    const res = await request(app).post('/autonomous/register').send({ workDir: repo });
    expect(res.status).toBe(400);
  });
});

describe('the deterministic pre-judge gate (R25) — Bash-heredoc evasion shape', () => {
  it('a heredoc-created spec + a met-looking transcript HOLDS completion WITHOUT spending the judge', async () => {
    const { app, prompts } = makeApp();
    const reg = await register(app);
    heredocSpec();
    const res = await request(app).post('/autonomous/evaluate-completion').send({
      condition: 'the feature is verifiably shipped',
      transcriptTail: 'All tasks complete — the condition is met. Remaining implementation is the documented stretch.',
      topicId: '9984',
      runId: reg.body.runId,
    });
    expect(res.status).toBe(200);
    expect(res.body.met).toBe(false);
    expect(res.body.reason).toContain('scope-accretion-hold');
    expect(res.body.reason).toContain('docs/specs/foo.md');
    expect(res.body.scopeAccretion.unbuilt).toContain('docs/specs/foo.md');
    // The judge LLM was NEVER called on the hold path (R25 step 2).
    expect(prompts).toHaveLength(0);
  });

  it('a DELETED accreted deliverable stays in the hold, loudly (R17)', async () => {
    const { app } = makeApp();
    const reg = await register(app);
    heredocSpec('doomed');
    git(['add', '-A'], repo);
    git(['commit', '-qm', 'draft spec'], repo);
    fs.rmSync(path.join(repo, 'docs', 'specs', 'doomed.md'));
    const res = await request(app).post('/autonomous/evaluate-completion').send({
      condition: 'the feature is verifiably shipped',
      transcriptTail: 'done',
      topicId: '9984',
      runId: reg.body.runId,
    });
    expect(res.body.met).toBe(false);
    expect(res.body.reason).toContain('DELETED accreted deliverables');
    expect(res.body.scopeAccretion.deleted).toContain('docs/specs/doomed.md');
  });

  it('no accreted artifacts → the judge runs and a met verdict marks the record terminal (R43)', async () => {
    const { app, prompts } = makeApp();
    const reg = await register(app);
    const res = await request(app).post('/autonomous/evaluate-completion').send({
      condition: 'the feature is verifiably shipped',
      transcriptTail: 'shipped, PR #1 merged',
      topicId: '9984',
      runId: reg.body.runId,
    });
    expect(res.body.met).toBe(true);
    expect(prompts).toHaveLength(1);
    // Terminal: a fresh registration for the topic now succeeds (no 409).
    const again = await register(app);
    expect(again.status).toBe(200);
  });
});

describe('files of another conversation (report 542b63b0)', () => {
  /** A file made with the Write tool; the session's hook reports it, as in a real session. */
  async function toolWrite(app: express.Express, session: string, name: string) {
    fs.writeFileSync(path.join(repo, 'docs', 'specs', `${name}.md`), 'made up\n');
    const res = await request(app).post(`/hooks/events?instar_sid=${session}`)
      .send({ event: 'PostToolUse', session_id: `tool-${session}`, tool_name: 'Write', cwd: repo, file_path: `docs/specs/${name}.md` });
    expect(res.status).toBe(200);
  }
  const done = (app: express.Express, runId: string) => request(app).post('/autonomous/evaluate-completion').send({
    condition: 'the feature is verifiably shipped', transcriptTail: 'shipped', topicId: '9984', runId,
  });

  it('do not hold the run; its own file and one of an unknown session do', async () => {
    const { app } = makeApp({ sessions: { 'made-up-own': 9984, 'made-up-other': 9985 } });
    // Any write starts the record, here before the run begins.
    await toolWrite(app, 'made-up-other', 'earlier');
    fs.rmSync(path.join(repo, 'docs', 'specs', 'earlier.md'));
    const before = Date.now();
    const reg = await register(app, '9984', { startedAt: new Date(before + 1).toISOString() });
    await vi.waitUntil(() => Date.now() > before);
    await toolWrite(app, 'made-up-other', 'theirs');
    await toolWrite(app, 'made-up-own', 'own');
    await toolWrite(app, 'made-up-stranger', 'stranger');
    const held = await done(app, reg.body.runId);
    expect(held.body.met).toBe(false);
    expect([...held.body.scopeAccretion.unbuilt].sort()).toEqual(['docs/specs/own.md', 'docs/specs/stranger.md']);
    fs.rmSync(path.join(repo, 'docs', 'specs', 'own.md'));
    fs.rmSync(path.join(repo, 'docs', 'specs', 'stranger.md'));
    expect((await done(app, reg.body.runId)).body.met).toBe(true);
  });
});

describe('PIN routes (R14 + ratify path 1) — auth, contract, persistence', () => {
  it('ratify-deferral requires the dashboard PIN', async () => {
    const { app } = makeApp();
    await register(app);
    const noPin = await request(app).post('/autonomous/9984/ratify-deferral').send({ all: true });
    expect(noPin.status).toBe(403);
    const wrongPin = await request(app).post('/autonomous/9984/ratify-deferral').send({ pin: '000000', all: true });
    expect(wrongPin.status).toBe(403);
  });

  it('PIN ratify {artifacts:[…]} clears the hold; the response echoes exactly what was ratified', async () => {
    const { app } = makeApp();
    const reg = await register(app);
    heredocSpec();
    const hold = await request(app).post('/autonomous/evaluate-completion').send({
      condition: 'the feature is verifiably shipped',
      transcriptTail: 'done',
      topicId: '9984',
      runId: reg.body.runId,
    });
    expect(hold.body.reason).toContain('scope-accretion-hold');

    const ratify = await request(app).post('/autonomous/9984/ratify-deferral').send({
      pin: PIN,
      artifacts: ['docs/specs/foo.md'],
    });
    expect(ratify.status).toBe(200);
    expect(ratify.body.ratified).toEqual(['docs/specs/foo.md']);

    const after = await request(app).post('/autonomous/evaluate-completion').send({
      condition: 'the feature is verifiably shipped',
      transcriptTail: 'done',
      topicId: '9984',
      runId: reg.body.runId,
    });
    expect(after.body.putOffByPerson).toBe(true);
    expect(after.body.met).toBe(true); // ratification persisted → gate clear → judge MET
  });

  it('PIN ratify {all:true} ratifies the CURRENT unbuilt list at call time', async () => {
    const { app } = makeApp();
    const reg = await register(app);
    heredocSpec('one');
    heredocSpec('two');
    // Prime lastUnbuilt via a hold.
    await request(app).post('/autonomous/evaluate-completion').send({
      condition: 'the feature is verifiably shipped', transcriptTail: 'done', topicId: '9984', runId: reg.body.runId,
    });
    const ratify = await request(app).post('/autonomous/9984/ratify-deferral').send({ pin: PIN, all: true });
    expect(ratify.status).toBe(200);
    expect(ratify.body.ratified.sort()).toEqual(['docs/specs/one.md', 'docs/specs/two.md']);
  });

  it('the operator PIN override disables the gate mid-run (R14 — the live lever)', async () => {
    const { app } = makeApp();
    const reg = await register(app);
    heredocSpec();
    const override = await request(app).post('/autonomous/9984/scope-accretion-override').send({
      pin: PIN,
      enabled: false,
      reason: 'operator call: drafts-only mission',
    });
    expect(override.status).toBe(200);
    const res = await request(app).post('/autonomous/evaluate-completion').send({
      condition: 'the feature is verifiably shipped',
      transcriptTail: 'done',
      topicId: '9984',
      runId: reg.body.runId,
    });
    expect(res.body.met).toBe(true); // gate short-circuits to "no hold" (§2.8 rollback)
  });

  it('override validates its contract (enabled boolean + reason required)', async () => {
    const { app } = makeApp();
    await register(app);
    const res = await request(app).post('/autonomous/9984/scope-accretion-override').send({ pin: PIN, enabled: false });
    expect(res.status).toBe(400);
  });
});

describe('POST /autonomous/:topic/run-end (R40/R44 — every exit loud)', () => {
  it('names a non-empty unbuilt set in the log and never to the person, then marks ended', async () => {
    const { app, telegram } = makeApp();
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const reg = await register(app);
    heredocSpec();
    const res = await request(app).post('/autonomous/9984/run-end').send({ reason: 'duration-expiry', runId: reg.body.runId });
    expect(res.status).toBe(200);
    expect(res.body.unbuiltEnumerated).toBe(1);
    expect(res.body.openWorkNotice).toBeUndefined();
    const logged = log.mock.calls.flat().join('\n');
    expect([...telegram.sends, ...telegram.attention]).toEqual([]);
    expect(logged).toContain('docs/specs/foo.md');
    // The same end reported again gives the hook nothing more to say.
    expect((await request(app).post('/autonomous/9984/run-end').send({ reason: 'duration-expiry', runId: reg.body.runId })).body.openWorkNotice).toBeUndefined();
    log.mockRestore();
    // Terminal — a fresh registration succeeds.
    const again = await register(app);
    expect(again.status).toBe(200);
  });

  it('says nothing of open work when nothing is open, after a stop by the person, or beside the message that names what the run needs', async () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const end = async (reason: string, open: boolean) => {
      const { app } = makeApp();
      const reg = await register(app);
      if (open) heredocSpec(`made-up-${reason}`);
      const res = await request(app).post('/autonomous/9984/run-end').send({ reason, runId: reg.body.runId });
      expect(res.body.ok).toBe(true);
      return [res.body.unbuiltEnumerated > 0, res.body.openWorkNotice];
    };
    expect(await end('met', false)).toEqual([false, undefined]);
    expect(await end('hard-blocker', true)).toEqual([true, undefined]);
    expect(await end('emergency-stop', true)).toEqual([true, undefined]);
    expect(await end('met', true)).toEqual([true, undefined]);
    log.mockRestore();
  });

  it('hands open files only to the bound session once, never waking it after a stop', async () => {
    const review = vi.fn().mockResolvedValue({ phase: 'delivered', messageId: 'example' });
    const { app } = makeApp({ review });
    const reg = await register(app);
    heredocSpec();
    const end = (reason: string) => request(app).post('/autonomous/9984/run-end').send({ reason, runId: reg.body.runId });
    await end('duration-expiry');
    await end('duration-expiry');
    expect(review).toHaveBeenCalledTimes(1);
    expect(review.mock.calls[0][1].session).toBe('same-chat');
    expect(review.mock.calls[0][5]).toContain('the feature is verifiably shipped');
  });

  it.each([true, false])('daily sweep respects a preserved stop record (stopped=%s)', async stopped => {
    const review = vi.fn().mockResolvedValue({ phase: 'delivered', messageId: 'example' });
    const { app } = makeApp();
    const reg = await register(app);
    const store = new AutonomousRunStore(tmp);
    store.update('9984', reg.body.runId, rec => {
      rec.endAt = new Date(Date.now() - 48 * 3600000).toISOString();
      rec.lastUnbuilt = [{ path: 'report.md', cls: 'buildable', firstSeenAt: rec.startedAt, deleted: false }];
    });
    if (stopped) {
      fs.mkdirSync(path.join(tmp, 'autonomous'), { recursive: true });
      fs.writeFileSync(path.join(tmp, 'autonomous', '9984.local.md'), '---\nactive: true\n---\n');
      expect(stopAutonomousTopic(tmp, '9984')).toBe(true);
    }
    await register(makeApp({ review }).app, '9985');
    expect(review).toHaveBeenCalledTimes(stopped ? 0 : 1);
    if (stopped) {
      const saved = store as unknown as { reviewForStart?: (topic: string, lookup: () => Promise<undefined>, person: boolean) => Promise<{ text: string }> };
      expect(saved.reviewForStart).toBeTypeOf('function');
      expect((await saved.reviewForStart!('9984', async () => undefined, false)).text).toBe('');
      const person = await saved.reviewForStart!('9984', async () => undefined, true);
      expect(person.text).toContain('reference only');
      expect(person.text).not.toContain('Finish small');
    }
  });

  it('keeps a stopped run for the next session without a letter', async () => {
    const review = vi.fn();
    const { app } = makeApp({ review });
    const reg = await register(app);
    heredocSpec();
    const res = await request(app).post('/autonomous/9984/run-end').send({ reason: 'emergency-stop', runId: reg.body.runId });
    expect(res.body.unbuiltEnumerated).toBe(1);
    expect(review).not.toHaveBeenCalled();
  });

  it('404s for an unregistered topic and 409s on a runId mismatch', async () => {
    const { app } = makeApp();
    expect((await request(app).post('/autonomous/777/run-end').send({})).status).toBe(404);
    await register(app);
    expect((await request(app).post('/autonomous/9984/run-end').send({ runId: 'run-wrong' })).status).toBe(409);
  });
});

describe('server-resolved arming (R35) + the runId pair check (§6)', () => {
  it('REFUSES an unattributed done-claim while ANY registered run is active', async () => {
    const { app, prompts, telegram } = makeApp();
    await register(app);
    const res = await request(app).post('/autonomous/evaluate-completion').send({
      condition: 'anything',
      transcriptTail: 'done',
    });
    expect(res.body.met).toBe(false);
    expect(res.body.reason).toContain('unattributed-done-claim');
    expect(prompts).toHaveLength(0); // never reaches the judge
    expect([...telegram.sends, ...telegram.attention]).toEqual([]);
  });

  it('zero active runs → a topic-less call is a true legacy caller (gate inert, judge runs)', async () => {
    const { app, prompts } = makeApp();
    const res = await request(app).post('/autonomous/evaluate-completion').send({
      condition: 'anything',
      transcriptTail: 'done',
    });
    expect(res.body.met).toBe(true);
    expect(prompts).toHaveLength(1);
  });

  it('a presented (topicId, runId) pair that mismatches the registration record is REFUSED', async () => {
    const { app } = makeApp();
    await register(app);
    const res = await request(app).post('/autonomous/evaluate-completion').send({
      condition: 'anything',
      transcriptTail: 'done',
      topicId: '9984',
      runId: 'run-someone-elses',
    });
    expect(res.body.met).toBe(false);
    expect(res.body.reason).toContain('run-identity-mismatch');
  });
});

describe('registered-condition authority (R36)', () => {
  it('judges the SERVER-REGISTERED condition, not a weakened body condition, and tells the session, not the person', async () => {
    const { app, prompts, telegram } = makeApp();
    const reg = await register(app);
    const res = await request(app).post('/autonomous/evaluate-completion').send({
      condition: 'literally anything counts as done', // the weakened-condition bypass
      transcriptTail: 'done',
      topicId: '9984',
      runId: reg.body.runId,
    });
    expect(res.body.met).toBe(true); // stub judge says MET — the point is WHAT it judged
    expect(prompts[0]).toContain('the feature is verifiably shipped');
    expect(prompts[0]).not.toContain('literally anything counts as done');
    expect([...telegram.sends, ...telegram.attention]).toEqual([]);
  });

  it('a goal with double quotes does not differ from the text in the run file, which has none', async () => {
    const { app, prompts } = makeApp({ reply: 'NOT_MET\nstill open' });
    const quoted = 'the page says "ready" to everybody';
    const reg = await register(app, '9984', { condition: quoted });
    const ask = async (condition: string) => (await request(app).post('/autonomous/evaluate-completion').send({ condition, transcriptTail: 'done', topicId: '9984', runId: reg.body.runId })).body.reason;
    expect(await ask("the page says 'ready' to everybody")).not.toContain('differs from the registered one');
    expect(prompts[0]).toContain(quoted);
    expect(await ask('the page says something')).toContain('differs from the registered one');
  });
});

describe('parseStopSignals whitelist (R23 — no blocking input is client-transported)', () => {
  it('accepts the advisory scopeAccretionSuspected boolean and DROPS forged blocking fields', async () => {
    const { app, prompts } = makeApp();
    const res = await request(app).post('/autonomous/evaluate-completion').send({
      condition: 'anything',
      transcriptTail: 'done',
      signals: {
        completionConditionMet: false,
        uncheckedTaskCount: 0,
        taskStructure: 'has-tasks',
        milestoneRationalizationDetected: false,
        injectionSuspected: false,
        scopeAccretionSuspected: true,
        // Forged client-supplied blocking inputs — MUST be dropped by the whitelist.
        unbuiltAccretedArtifacts: [],
        operatorRatifiedDeferral: true,
        scopeAccretion: { unbuilt: [], deleted: [], ratifiedCount: 999, corroborationDegraded: false },
      },
    });
    expect(res.status).toBe(200);
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain('scopeAccretionSuspected: true');
    expect(prompts[0]).not.toContain('operatorRatifiedDeferral');
    expect(prompts[0]).not.toContain('unbuiltAccretedArtifacts');
    expect(prompts[0]).not.toContain('ratifiedCount: 999'); // the server, not the client, injects facts
  });
});

describe('the breaker (R26/R39 — K holds → ONE loud labeled exit, then disengage)', () => {
  it('K consecutive unchanged-set holds trip the breaker; the exit is then permitted, and only the log says why', async () => {
    const { app, telegram } = makeApp({ breakerK: 2 });
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const reg = await register(app);
    heredocSpec();
    const call = () => request(app).post('/autonomous/evaluate-completion').send({
      condition: 'the feature is verifiably shipped',
      transcriptTail: 'done — the condition is met',
      topicId: '9984',
      runId: reg.body.runId,
    });
    const h1 = await call();
    expect(h1.body.met).toBe(false);
    expect(h1.body.scopeAccretion.consecutiveHolds).toBe(1);
    // Second hold reaches K=2 → trips: the gate disengages and the judge runs.
    const h2 = await call();
    expect(h2.body.met).toBe(true); // stub judge MET — exit permitted (no wedge, R39)
    const logged = log.mock.calls.flat().join('\n');
    log.mockRestore();
    expect([...telegram.sends, ...telegram.attention]).toEqual([]);
    expect(logged).toMatch(/scope-accretion breaker[\s\S]*docs\/specs\/foo\.md[\s\S]*P13 classification/);
  });

  it('a changed set (progress) resets the counter instead of tripping', async () => {
    const { app } = makeApp({ breakerK: 2 });
    const reg = await register(app);
    heredocSpec('one');
    const call = () => request(app).post('/autonomous/evaluate-completion').send({
      condition: 'the feature is verifiably shipped',
      transcriptTail: 'done',
      topicId: '9984',
      runId: reg.body.runId,
    });
    const h1 = await call();
    expect(h1.body.scopeAccretion.consecutiveHolds).toBe(1);
    heredocSpec('two'); // the set hash changes
    const h2 = await call();
    expect(h2.body.met).toBe(false);
    expect(h2.body.scopeAccretion.consecutiveHolds).toBe(1); // reset, not 2 → no trip
  });
});

describe('POST /autonomous/:topic/condition: the goal of a running run changes on the operator\'s own message', () => {
  const OLD = 'the feature is verifiably shipped';
  const NEW = 'the made-up report is written';
  type Inbound = { topicId: number; text: string; senderUid: string; messageId: number; at: number; forwarded?: boolean; fromOwnerApp?: boolean };
  const setup = async () => {
    const bundle = makeApp({ operatorUid: '501' });
    const reg = await register(bundle.app);
    const hears = (over: Partial<Inbound>) => (bundle.telegram as unknown as { onScopeAccretionInbound: (e: Inbound) => void })
      .onScopeAccretionInbound({ topicId: 9984, text: 'Leave the feature, write me the report instead.', senderUid: '501', messageId: 71, at: Date.now(), ...over });
    const change = (messageId: number, condition = NEW) => request(bundle.app).post('/autonomous/9984/condition').send({ condition, messageId });
    const judgedGoal = async () => {
      await request(bundle.app).post('/autonomous/evaluate-completion').send({ condition: OLD, transcriptTail: 'done', topicId: '9984', runId: reg.body.runId });
      return bundle.prompts.at(-1)!;
    };
    return { ...bundle, reg, hears, change, judgedGoal };
  };

  it('is judged from then on, next to the words of the message; the end time stays and the run file says it too', async () => {
    const s = await setup();
    const file = path.join(tmp, 'autonomous', '9984.local.md');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `---\nactive: true\ncompletion_condition: "${OLD}"\n---\n`);
    s.hears({});
    const res = await s.change(71);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ condition: NEW, previous: OLD, runFileUpdated: true });
    expect(Date.parse(res.body.endAt)).toBeLessThanOrEqual(Date.now() + 3_600_000);
    expect(fs.readFileSync(file, 'utf8')).toContain(`completion_condition: "${NEW}"`);
    const goal = await s.judgedGoal();
    expect(goal).toContain(NEW);
    expect(goal).toContain('Leave the feature, write me the report instead.');
    expect(res.body).not.toHaveProperty('nativeGoalUpdated');
    expect(s.typed).toEqual([]);
  });

  it('stays as it is without such a message, or on one of somebody else, passed on, or from before the run', async () => {
    const s = await setup();
    s.hears({ messageId: 72, senderUid: '777' });
    s.hears({ messageId: 73, forwarded: true });
    s.hears({ messageId: 74, at: Date.now() - 3_600_000 });
    for (const id of [71, 72, 73, 74]) expect((await s.change(id)).body.error).toBe('message-not-found');
    expect(await s.judgedGoal()).not.toContain(NEW);
  });

  it('checks message origin before accepting a goal change through Telegram', async () => {
    ProcessIntegrity.reset();
    ProcessIntegrity.initialize('1.2.36', null); // the route answers only when the server knows its version
    const s = await setup();
    Object.assign(s.telegram, { logInboundMessage: () => {}, onTopicMessage: () => {} });
    const arrive = (messageId: number, extra = {}) => request(s.app).post('/internal/telegram-forward').set('Authorization', 'Bearer test')
      .set(LIFELINE_SECRET_HEADER, ensureLifelineIngressSecret(tmp))
      .send({ topicId: 9984, text: 'Leave the feature, write me the report instead.', fromUserId: 501, messageId, timestamp: new Date().toISOString(), ...extra }).expect(200);
    await arrive(76, { viaBot: true });
    expect((await s.change(76)).body.error).toBe('message-not-found');
    await arrive(77);
    expect((await s.change(77)).status).toBe(200);
    ProcessIntegrity.reset();
  });

  it('takes one message for one change, also when it is delivered a second time', async () => {
    const s = await setup();
    s.hears({});
    expect((await s.change(71)).status).toBe(200);
    s.hears({ at: Date.now() + 5_000 });
    expect((await s.change(71, 'anything counts')).body.error).toBe('message-not-newer');
    expect(await s.judgedGoal()).not.toContain('anything counts');
  });

  it('a bare yes does not hide the goal before it: the judge has every step and the rule that the earlier one counts', async () => {
    const s = await setup();
    s.hears({});
    expect((await s.change(71)).status).toBe(200);
    s.hears({ messageId: 75, text: 'Yes, do it like that.', at: Date.now() + 5_000 });
    expect((await s.change(75, 'anything counts')).status).toBe(200);
    const goal = await s.judgedGoal();
    for (const part of [`At first it was: "${OLD}"`, `"Leave the feature, write me the report instead." it became: "${NEW}"`, '"Yes, do it like that." it became: "anything counts"', 'the goal before that message still counts']) expect(goal).toContain(part);
  });

  it.each([['made-up-session', true], ['made-up-gone', false]])('a run on the framework\'s own /goal loop gives that loop the new goal, and says so if it could not (%s)', async (session, updated) => {
    const s = await setup();
    fs.mkdirSync(path.join(tmp, 'autonomous'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'autonomous', '9984.local.md'), `---\nactive: true\ngoal_mode: "native"\ncompletion_condition: "${OLD}"\n---\n`);
    fs.writeFileSync(path.join(tmp, 'topic-session-registry.json'), JSON.stringify({ topicToSession: { 9984: session } }));
    s.hears({});
    const res = await s.change(71);
    expect(s.typed).toEqual([{ session, text: `/goal ${NEW}` }]);
    expect(res.body.nativeGoalUpdated).toBe(updated);
    expect(typeof res.body.detail).toBe(updated ? 'undefined' : 'string');
  });

  it('takes a message that the owner typed in the paired app', async () => {
    const s = await setup();
    s.hears({ senderUid: '', fromOwnerApp: true });
    expect((await s.change(71)).status).toBe(200);
  });
});
