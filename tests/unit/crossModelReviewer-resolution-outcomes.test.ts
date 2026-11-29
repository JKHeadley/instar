/**
 * Unit tests — cross-model reviewer: templated failure detail, the one bounded
 * retry onto the other reviewer-grade tier, and the outcome records that make
 * detection honest (spec cross-model-reviewer-resolution-and-model §B, §C, §D).
 *
 * Background (2026-11-28): every codex review on the Studio pinned a model the
 * ChatGPT account refuses; codex said so in a JSON error line, the classifier
 * mapped it to `error`, and `--detect-only` kept answering `available: true`.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

import { resolveCliModelFlag } from '../../src/providers/adapters/openai-codex/models.js';
import {
  classifyReviewFailure,
  classifyReviewFailureDetailed,
  runCrossModelReview,
  recordFrameworkActivationObservation,
  recordFrameworkOutcome,
  latestFrameworkOutcomes,
  frameworkInactiveReason,
  runSkipReason,
  wasNonClaudeFrameworkActiveWithin,
  type FrameworkOutcomeRecord,
} from '../../src/core/crossModelReviewer.js';

const CAPABLE_ID = resolveCliModelFlag('capable');
const BALANCED_ID = resolveCliModelFlag('balanced');

// Captured from codex-cli 0.171.0 on 2026-11-28 (scrubbed to the error line).
const CODEX_REFUSAL_LINE =
  '{"type":"error","message":"The \'gpt-5.5\' model is not supported when using Codex with a ChatGPT account."}';
const CODEX_REFUSAL = new Error(`Codex CLI exited 1\n${CODEX_REFUSAL_LINE}`);
// Captured from gemini 0.71.1 with a personal OAuth login on 2026-11-28.
const GEMINI_RETIRED = new Error(
  'Gemini CLI exited 1: This login is no longer supported for Gemini Code Assist; please migrate to the Antigravity suite.',
);

let tmpDir: string;
beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'crossmodel-outcomes-'));
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'crossmodel-outcomes-test' });
});

function writeAuth(): string {
  const p = path.join(tmpDir, 'auth.json');
  fs.writeFileSync(p, JSON.stringify({ tokens: { access_token: 'oauth-access-token-value' } }), 'utf-8');
  return p;
}

const assembled = { promptText: 'PROMPT', truncated: false, bytes: 6 };

// ── §B templated detail ──────────────────────────────────────────────────

describe('classifyReviewFailureDetailed (§B: closed templates, nothing copied)', () => {
  it('a codex "model is not supported" JSON error is model-unsupported and names the model we passed', () => {
    const c = classifyReviewFailureDetailed(CODEX_REFUSAL, { model: 'gpt-5.5' });
    expect(c.reason).toBe('model-unsupported');
    expect(c.detail).toBe('codex refused model gpt-5.5 on this account');
    // Sentinel: the provider's own wording never reaches the detail.
    expect(c.detail).not.toContain('ChatGPT');
    expect(c.detail).not.toContain('not supported');
  });

  it('the model in the detail is the validated id we passed, never provider text', () => {
    const c = classifyReviewFailureDetailed(CODEX_REFUSAL, { model: 'gpt-5.5; rm -rf /' });
    expect(c.detail).toBe('codex refused model unknown on this account');
  });

  it('the gemini "no longer supported ... Antigravity" wording is client-retired', () => {
    const c = classifyReviewFailureDetailed(GEMINI_RETIRED);
    expect(c.reason).toBe('client-retired');
    expect(c.detail).toBe('gemini client retired by the vendor');
    expect(c.detail).not.toContain('Antigravity');
  });

  it('an unknown failure carries only the class name, the exit status and a diagnostic tag', () => {
    const err = Object.assign(new Error('spawn codex ENOENT: /secret/path/codex'), { code: 127 });
    const c = classifyReviewFailureDetailed(err);
    expect(c.reason).toBe('error');
    expect(c.detail).toBe('provider error (Error, exit 127, binary-not-found)');
    expect(c.detail).not.toContain('/secret');
  });

  it('an exit status named in the message is used when the error carries none', () => {
    const c = classifyReviewFailureDetailed(new Error('codex exited 2 with no output'));
    expect(c.detail).toBe('provider error (Error, exit 2)');
  });

  it('keeps the existing classes (timeout, rate-limited, weekly pool) with fixed phrases', () => {
    expect(classifyReviewFailureDetailed(new Error('Command timed out after 120000ms'))).toEqual({
      reason: 'timeout',
      detail: 'provider call timed out',
    });
    expect(classifyReviewFailureDetailed(new Error('429 Too Many Requests')).reason).toBe('rate-limited');
    expect(classifyReviewFailureDetailed(new Error('weekly limit reached')).reason).toBe('weekly-pool-exhausted');
    class QuotaError extends Error {}
    expect(classifyReviewFailureDetailed(new QuotaError('x')).reason).toBe('weekly-pool-exhausted');
  });

  it('classifyReviewFailure stays the string form of the same classification', () => {
    expect(classifyReviewFailure(CODEX_REFUSAL)).toBe('model-unsupported');
    expect(classifyReviewFailure(GEMINI_RETIRED)).toBe('client-retired');
    expect(classifyReviewFailure(new Error('nonzero exit'))).toBe('error');
  });
});

// ── §C one bounded retry ─────────────────────────────────────────────────

describe('codex family: one retry onto the other reviewer-grade tier (§C)', () => {
  function recordingProvider(plan: Array<Error | string>) {
    const models: string[] = [];
    return {
      models,
      evaluate: async (_prompt: string, options?: { model?: string }) => {
        models.push(String(options?.model));
        const next = plan.shift();
        if (next instanceof Error) throw next;
        return next ?? 'Verdict: APPROVE\n- fine.';
      },
    };
  }

  it('a refused default model retries ONCE on the balanced tier and reports the model that ran', async () => {
    const provider = recordingProvider([CODEX_REFUSAL, 'Verdict: APPROVE\n- fine.']);
    const r = await runCrossModelReview({
      assembled,
      detectInputs: { codexPathDetected: '/usr/bin/codex', authJsonPath: writeAuth(), env: {} },
      providerOverride: provider,
    });
    expect(provider.models).toEqual([CAPABLE_ID, BALANCED_ID]);
    expect(r.status).toBe('ok');
    expect(r.model).toBe(BALANCED_ID);
    expect(r.flag).toBe(`cross-model-review: codex-cli:${BALANCED_ID}`);
    expect(r.findings![0].reviewer).toBe(`cross-model:codex-cli:${BALANCED_ID}`);
    expect(r.attempts).toEqual([
      { model: CAPABLE_ID, reason: 'model-unsupported', detail: `codex refused model ${CAPABLE_ID} on this account` },
    ]);
    expect(r.refusedModels).toEqual([CAPABLE_ID]);
  });

  it('two refusals degrade with BOTH refused models recorded and no third attempt', async () => {
    const provider = recordingProvider([CODEX_REFUSAL, CODEX_REFUSAL, 'never']);
    const r = await runCrossModelReview({
      assembled,
      detectInputs: { codexPathDetected: '/usr/bin/codex', authJsonPath: writeAuth(), env: {} },
      providerOverride: provider,
    });
    expect(provider.models).toHaveLength(2);
    expect(r.status).toBe('degraded');
    expect(r.reason).toBe('model-unsupported');
    expect(r.model).toBe(BALANCED_ID);
    expect(r.refusedModels).toEqual([CAPABLE_ID, BALANCED_ID]);
    expect(r.attempts).toHaveLength(2);
    expect(r.detail).toBe(`codex refused model ${BALANCED_ID} on this account`);
    expect(r.flag).toBe(`cross-model-review: codex-cli:${BALANCED_ID} (degraded: model-unsupported)`);
  });

  it('a non-refusal failure is NOT retried', async () => {
    const provider = recordingProvider([new Error('Command timed out after 120000ms'), 'never']);
    const r = await runCrossModelReview({
      assembled,
      detectInputs: { codexPathDetected: '/usr/bin/codex', authJsonPath: writeAuth(), env: {} },
      providerOverride: provider,
    });
    expect(provider.models).toEqual([CAPABLE_ID]);
    expect(r.status).toBe('degraded');
    expect(r.reason).toBe('timeout');
    expect(r.detail).toBe('provider call timed out');
    expect(r.refusedModels).toBeUndefined();
  });

  it('a successful first attempt carries no attempts list', async () => {
    const provider = recordingProvider(['Verdict: APPROVE\n- fine.']);
    const r = await runCrossModelReview({
      assembled,
      detectInputs: { codexPathDetected: '/usr/bin/codex', authJsonPath: writeAuth(), env: {} },
      providerOverride: provider,
    });
    expect(r.status).toBe('ok');
    expect(r.attempts).toBeUndefined();
    expect(r.model).toBe(CAPABLE_ID);
  });
});

// ── §D outcome records ───────────────────────────────────────────────────

describe('framework outcome records (§D: a dead reviewer is named, never hidden; the mandate is untouched)', () => {
  const historyFile = () => path.join(tmpDir, 'state', 'framework-activation-history.jsonl');

  it('an outcome record is written beside observations and both carry a kind', () => {
    recordFrameworkActivationObservation(tmpDir, { frameworks: { 'codex-cli': true }, reasons: {} });
    recordFrameworkOutcome(tmpDir, {
      framework: 'codex-cli',
      runId: 'run-1',
      specHash: 'abc',
      result: 'model-unsupported',
      model: 'gpt-5.5',
      refusedModels: ['gpt-5.5'],
    });
    const lines = fs.readFileSync(historyFile(), 'utf-8').trim().split('\n').map((l) => JSON.parse(l));
    expect(lines).toHaveLength(2);
    expect(lines[0].kind).toBe('observation');
    expect(lines[0].reasons).toBeUndefined();
    expect(lines[1]).toMatchObject({ kind: 'outcome', framework: 'codex-cli', runId: 'run-1', result: 'model-unsupported', refusedModels: ['gpt-5.5'] });
    expect(typeof lines[1].ts).toBe('string');
  });

  it('one refused model is NOT enough to mark a framework inactive; two distinct ones are; a retired client is', () => {
    const one: FrameworkOutcomeRecord = { kind: 'outcome', ts: '2026-11-28T00:00:00Z', framework: 'codex-cli', result: 'model-unsupported', refusedModels: ['gpt-6.2-sol'] };
    const two: FrameworkOutcomeRecord = { ...one, refusedModels: ['gpt-6.2-astra', 'gpt-6.2-sol'] };
    const retired: FrameworkOutcomeRecord = { kind: 'outcome', ts: '2026-11-28T00:00:00Z', framework: 'gemini-cli', result: 'client-retired' };
    const ok: FrameworkOutcomeRecord = { ...one, result: 'ok', refusedModels: undefined };
    expect(frameworkInactiveReason(one)).toBeNull();
    expect(frameworkInactiveReason(two)).toBe('model-unsupported');
    expect(frameworkInactiveReason(retired)).toBe('client-retired');
    expect(frameworkInactiveReason(ok)).toBeNull();
    expect(frameworkInactiveReason(undefined)).toBeNull();
    expect(frameworkInactiveReason({ ...one, result: 'timeout' })).toBeNull();
  });

  it('latestFrameworkOutcomes keeps the newest per framework, so one success clears the mark', () => {
    recordFrameworkOutcome(tmpDir, { framework: 'codex-cli', result: 'model-unsupported', refusedModels: ['a', 'b'], ts: '2026-11-28T01:00:00Z' });
    recordFrameworkOutcome(tmpDir, { framework: 'gemini-cli', result: 'client-retired', ts: '2026-11-28T01:00:00Z' });
    recordFrameworkOutcome(tmpDir, { framework: 'codex-cli', result: 'ok', model: 'gpt-6.2-astra', ts: '2026-11-28T02:00:00Z' });
    const latest = latestFrameworkOutcomes(tmpDir);
    expect(frameworkInactiveReason(latest['codex-cli'])).toBeNull();
    expect(frameworkInactiveReason(latest['gemini-cli'])).toBe('client-retired');
  });

  it('runSkipReason is keyed by run id: another convergence on the machine never changes the decision', () => {
    recordFrameworkOutcome(tmpDir, { framework: 'codex-cli', runId: 'run-A', result: 'model-unsupported', refusedModels: ['a', 'b'] });
    recordFrameworkOutcome(tmpDir, { framework: 'codex-cli', runId: 'run-B', result: 'model-unsupported', refusedModels: ['a'] });
    expect(runSkipReason(tmpDir, 'run-A', 'codex-cli')).toBe('model-unsupported');
    expect(runSkipReason(tmpDir, 'run-B', 'codex-cli')).toBeNull();
    expect(runSkipReason(tmpDir, 'run-C', 'codex-cli')).toBeNull();
    expect(runSkipReason(tmpDir, 'run-A', 'gemini-cli')).toBeNull();
  });

  it('outcome records never count as activation: the 7-day mandate reads observations only', () => {
    recordFrameworkOutcome(tmpDir, { framework: 'codex-cli', result: 'ok', model: 'gpt-6.2-astra' });
    expect(wasNonClaudeFrameworkActiveWithin(tmpDir, 7)).toBe(false);
    recordFrameworkActivationObservation(tmpDir, { frameworks: { 'codex-cli': true } });
    expect(wasNonClaudeFrameworkActiveWithin(tmpDir, 7)).toBe(true);
    // A later inactive-by-outcome observation does not erase the in-window activation.
    recordFrameworkActivationObservation(tmpDir, { frameworks: { 'codex-cli': false }, reasons: { 'codex-cli': 'model-unsupported' } });
    expect(wasNonClaudeFrameworkActiveWithin(tmpDir, 7)).toBe(true);
  });

  it('a malformed line is skipped, not fatal', () => {
    fs.mkdirSync(path.dirname(historyFile()), { recursive: true });
    fs.writeFileSync(historyFile(), 'not json\n{"kind":"outcome","framework":"codex-cli"}\n', 'utf-8');
    expect(latestFrameworkOutcomes(tmpDir)).toEqual({});
    recordFrameworkOutcome(tmpDir, { framework: 'gemini-cli', result: 'client-retired' });
    expect(Object.keys(latestFrameworkOutcomes(tmpDir))).toEqual(['gemini-cli']);
  });

  it('the writer holds a lock for the whole read-modify-write and clears a stale one', () => {
    fs.mkdirSync(path.dirname(historyFile()), { recursive: true });
    const lock = `${historyFile()}.lock`;
    fs.writeFileSync(lock, '', 'utf-8');
    const old = new Date(Date.now() - 60_000);
    fs.utimesSync(lock, old, old);
    recordFrameworkOutcome(tmpDir, { framework: 'codex-cli', result: 'ok' });
    expect(fs.existsSync(lock)).toBe(false);
    expect(Object.keys(latestFrameworkOutcomes(tmpDir))).toEqual(['codex-cli']);
  });

  it('two writers in parallel processes lose no line', async () => {
    const { execFile } = await import('node:child_process');
    const { promisify } = await import('node:util');
    const run = promisify(execFile);
    const mod = path.resolve('dist/core/crossModelReviewer.js');
    const script = `
      import { recordFrameworkOutcome } from ${JSON.stringify(mod)};
      for (let i = 0; i < 40; i++) recordFrameworkOutcome(process.argv[2], { framework: process.argv[3], result: 'ok', runId: 'r' + i });
    `;
    const file = path.join(tmpDir, 'writer.mjs');
    fs.writeFileSync(file, script, 'utf-8');
    await Promise.all([
      run(process.execPath, [file, tmpDir, 'codex-cli'], { timeout: 30_000 }),
      run(process.execPath, [file, tmpDir, 'gemini-cli'], { timeout: 30_000 }),
    ]);
    const lines = fs.readFileSync(historyFile(), 'utf-8').trim().split('\n');
    expect(lines).toHaveLength(80);
    expect(fs.existsSync(`${historyFile()}.lock`)).toBe(false);
  });
});
