// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import request from 'supertest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createDesignReviewRoutes, type DesignReviewRouteDeps } from '../../src/server/designReviewRoutes.js';
import { runRecordedDesignReview } from '../../src/core/designReviewRun.js';
import { assembleReviewerPrompt, SUPPORTED_REVIEWER_FRAMEWORKS } from '../../src/core/crossModelReviewer.js';
import { designFingerprint } from '../../src/core/designReviewRecord.js';
import { designReviewLedgerPath, readDesignReviewLedger } from '../../src/core/designReviewLedger.js';

const runId = () => crypto.randomBytes(16).toString('hex');
const PASS_OK = { family: 'claude', door: 'claude-code', attempts: [{ askedModel: 'claude-fable-5-2', outcome: 'ok' }], model: 'claude-fable-5-2', modelBasis: 'requested', status: 'ok', verdict: 'CLEAN' };
const PASS_GPT = { family: 'codex', door: 'codex-cli', attempts: [{ askedModel: 'gpt-6-astra', outcome: 'ok' }], model: 'gpt-6-astra', modelBasis: 'requested', status: 'ok', verdict: 'MINOR ISSUES' };

describe('design review routes', () => {
  let root: string;
  let project: string;
  let stateDir: string;
  let outside: string;
  let doc: string;
  let app: express.Express;
  let deps: DesignReviewRouteDeps;

  beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'design-review-routes-')));
    project = path.join(root, 'agent');
    stateDir = path.join(project, '.instar');
    outside = path.join(root, 'elsewhere');
    fs.mkdirSync(stateDir, { recursive: true });
    fs.mkdirSync(outside);
    doc = path.join(project, 'plan.md');
    fs.writeFileSync(doc, '---\nslug: plan\n---\n# The export plan\n\nDo the thing.\n');
    deps = {
      stateDir,
      projectDir: project,
      machineId: () => 'local',
      accountHome: id => id === 'acct-1' ? outside : undefined,
      sessionRecord: id => id === 'sess-cwd' ? { cwd: outside, framework: 'claude-code', subscriptionAccountId: 'acct-1' }
        : id === 'default' ? { framework: 'claude-code' } : null,
    };
    app = express();
    app.use(express.json());
    app.use(createDesignReviewRoutes(deps));
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/integration/design-review-routes.test.ts' });
  });

  const report = (over: Record<string, unknown> = {}) => ({ runId: runId(), path: doc, fingerprint: designFingerprint(fs.readFileSync(doc, 'utf8')), framework: 'claude-code', reviewerHome: path.resolve(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude')), sessionId: 'default', passes: [PASS_OK, PASS_GPT], ...over });
  const post = (body: unknown, session?: string) => {
    const r = request(app).post('/design/review/runs');
    if (session) r.set('X-Instar-Session-Id', session);
    return r.send(body as object);
  };

  it('records the confirmed Claude model on two drafts without crediting a substitute', async () => {
    const claude = SUPPORTED_REVIEWER_FRAMEWORKS.find(entry => entry.id === 'claude-code')!;
    for (const served of ['claude-opus-5-6', 'claude-opus-5-5']) {
      fs.appendFileSync(doc, 'Another design detail.\n');
      const assembled = assembleReviewerPrompt({ reviewerTemplate: 'Review {SPEC_PATH}.',
        specMarkdown: fs.readFileSync(doc, 'utf8'), specPath: 'plan.md' });
      const run = await runRecordedDesignReview({
        framework: 'claude-code', assembled, config: { enabledFrameworks: ['claude-code'] },
        detectInputs: { claudePathDetected: '/fixture/claude', claudeConfigHomePresent: true },
        review: async args => claude.review({
          promptText: args.assembled.promptText, timeoutMs: 1000, reviewerConfig: args.config,
          hardeningSupportedOverride: true,
          providerOverride: { evaluate: async (_prompt, options) => {
            options?.onServedModel?.({ model: served, framework: 'claude-code' });
            return 'Verdict: CLEAN';
          } },
        }),
      });
      expect((await post(report({ runId: run.runId, passes: run.passes }))).status).toBe(201);
      const runs = readDesignReviewLedger(stateDir).runs;
      const matched = served === 'claude-opus-5-6';
      expect(runs).toHaveLength(matched ? 1 : 2);
      expect(runs.find(row => row.runId === run.runId)?.passes.find(pass => pass.family === 'claude')).toMatchObject({
        model: served, modelBasis: 'reported', status: matched ? 'ok' : 'degraded',
        attempts: [{ askedModel: 'claude-opus-5-6', outcome: matched ? 'ok' : 'failed' }],
      });
    }
  });

  it('a report delivered twice is recorded once; the same run id with another fingerprint is refused', async () => {
    const r = report();
    expect((await post(r)).status).toBe(201);
    const again = await post(r);
    expect(again.status).toBe(200);
    expect(again.body.duplicate).toBe(true);
    fs.appendFileSync(doc, 'more\n');
    const conflict = await post({ ...r, fingerprint: designFingerprint(fs.readFileSync(doc, 'utf8')) });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error).toBe('run-id-conflict');
    expect(readDesignReviewLedger(stateDir).runs).toHaveLength(1);
  });

  it('a file changed during the review is refused', async () => {
    const r = report();
    fs.appendFileSync(doc, 'edited while reviewing\n');
    const res = await post(r);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('document-changed-during-review');
  });
  it('paths: the state folder and outside roots are refused; the session working folder is allowed only for that session', async () => {
    const inState = path.join(stateDir, 'plan.md');
    fs.writeFileSync(inState, '# x\n');
    expect((await post(report({ path: inState, fingerprint: designFingerprint('# x\n') }))).body.error).toBe('path-outside-allowed-roots');
    const out = path.join(outside, 'plan.md');
    fs.writeFileSync(out, '# y\n');
    const r = report({ path: out, fingerprint: designFingerprint('# y\n') });
    expect((await post(r)).status).toBe(403);
    const allowed = await post({ ...r, sessionId: 'sess-cwd', reviewerHome: outside, runId: runId() }, 'sess-cwd');
    expect(allowed.status).toBe(201);
    expect(readDesignReviewLedger(stateDir).runs.find((x) => x.path === out)?.account).toBe('acct-1');
    fs.symlinkSync(out, path.join(project, 'link.md'));
    expect((await post(report({ path: path.join(project, 'link.md') }))).status).toBe(403);
  });

  it('off-list values are refused', async () => {
    expect((await post(report({ passes: [{ ...PASS_OK, verdict: 'GREAT' }] }))).status).toBe(400);
    expect((await post(report({ passes: [{ ...PASS_OK, model: 'made-up-model' }] }))).status).toBe(400);
    expect((await post(report({ runId: 'short' }))).status).toBe(400);
  });
  it('a torn last line from a crash does not swallow the next record', async () => {
    fs.writeFileSync(designReviewLedgerPath(stateDir), '{"runId":"torn","pa');
    expect((await post(report())).status).toBe(201);
    const read = readDesignReviewLedger(stateDir);
    expect(read.runs).toHaveLength(1);
    expect(read.skipped).toBe(1);
  });

  it('refuses missing, unknown and contradictory session IDs without creating the ledger', async () => {
    for (const sessionId of [null, 'gone']) expect((await post(report({ sessionId }))).status).toBe(409);
    expect((await post(report(), 'sess-cwd')).status).toBe(409);
    expect(fs.existsSync(designReviewLedgerPath(stateDir))).toBe(false);
  });

  it('checks the actual reviewer home and uses the server account and machine', async () => {
    const pool = report({ sessionId: 'sess-cwd', machineId: 'fake', account: 'fake' });
    expect((await post(pool)).status).toBe(409);
    expect((await post({ ...pool, reviewerHome: outside })).status).toBe(201);
    expect((await post(report({ account: 'fake' }))).status).toBe(201);
    expect(readDesignReviewLedger(stateDir).runs).toMatchObject([
      { account: 'acct-1', machineId: 'local' }, { account: null, machineId: 'local' },
    ]);
  });

  it('keeps the other reviewer’s verdict without crediting this login for its model', async () => {
    const other = { ...PASS_GPT, model: 'gpt-6.3-astra', attempts: [{ askedModel: 'gpt-6.3-astra', outcome: 'ok' }] };
    expect((await post(report({ passes: [PASS_OK, other] }))).status).toBe(201);
    expect(readDesignReviewLedger(stateDir).runs[0].passes[1]).toMatchObject({ verdict: other.verdict, attempts: [] });
  });

  it('does not accept successful attempts hidden in failed, disabled or empty passes', async () => {
    for (const fields of [{ status: 'degraded' }, { status: 'unavailable' }, { verdict: 'UNKNOWN' }, { attempts: [] }]) {
      expect((await post(report({ passes: [{ ...PASS_OK, ...fields }] }))).status).toBe(400);
    }
    expect(fs.existsSync(designReviewLedgerPath(stateDir))).toBe(false);
  });
});
