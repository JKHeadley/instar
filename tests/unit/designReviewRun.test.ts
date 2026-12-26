import { describe, expect, it, vi } from 'vitest';
import { runRecordedDesignReview, claudeFallbackReviewModel } from '../../src/core/designReviewRun.js';
import {
  classifyReviewFailure, type ReviewerResult,
} from '../../src/core/crossModelReviewer.js';

const assembled = { promptText: 'review this', truncated: false } as never;
const available = (framework: string, model: string) => ({ available: true, framework, model, crossFamily: framework !== 'claude-code' }) as never;
const detectAll = (id: string) =>
  id === 'claude-code' ? available(id, 'claude-fable-5-2')
    : id === 'codex-cli' ? available(id, 'gpt-6-astra')
      : id === 'gemini-cli' ? available(id, 'gemini-3.1-pro-preview')
        : available(id, 'grok-4.6');
const ok = (framework: string, model: string, verdict: ReviewerResult['verdict'] = 'CLEAN'): ReviewerResult => ({ status: 'ok', framework: framework as never, model, verdict, flag: 'x' });
const degraded = (framework: string, model: string, reason: string): ReviewerResult => ({ status: 'degraded', framework: framework as never, model, reason, flag: 'x' });

const DEV = { developmentAgent: true, enabledFrameworks: ['claude-code', 'codex-cli'] };

describe('runRecordedDesignReview', () => {
  it('attempts every family: same door on the design model, enabled outside family on its normal model, others disabled', async () => {
    const review = vi.fn(async (a: any) => ok(a.family, a.detectionOverride.model));
    const out = await runRecordedDesignReview({ framework: 'claude-code', assembled, config: DEV, review: review as never, detectFor: detectAll });
    const by = Object.fromEntries(out.passes.map((p) => [p.family, p]));
    expect(by.claude).toMatchObject({ status: 'ok', model: 'claude-fable-5-2', attempts: [{ askedModel: 'claude-fable-5-2', outcome: 'ok' }], verdict: 'CLEAN' });
    expect(by.codex).toMatchObject({ status: 'ok', model: 'gpt-6-astra' });
    // Signed in on the machine but not one of the agent's frameworks (decision 10).
    expect(by.gemini).toMatchObject({ status: 'unavailable', reason: 'disabled', attempts: [] });
    expect(by.grok).toMatchObject({ status: 'unavailable', reason: 'disabled' });
    expect(out.runId).toMatch(/^[0-9a-f]{32}$/);
    // The same-door pass sets the design model only; whether the reviewer is on stays the agent's own setting.
    const claudeCall = review.mock.calls.find((c: any) => c[0].family === 'claude-code')![0] as any;
    expect(claudeCall.config.specConverge.reviewers.anthropic).toEqual({ model: 'claude-fable-5-2' });
  });

  it('asks for the design model whatever the reviewer-model override says', async () => {
    const review = vi.fn(async (a: any) => ok(a.family, a.config?.specConverge?.reviewers?.anthropic?.model ?? a.detectionOverride.model));
    const cfg = { ...DEV, specConverge: { reviewers: { anthropic: { model: 'claude-opus-5-5' } } } };
    const out = await runRecordedDesignReview({ framework: 'claude-code', assembled, config: cfg, review: review as never, detectFor: detectAll });
    expect(out.passes.find((p) => p.family === 'claude')!.model).toBe('claude-fable-5-2');
  });

  it('a refused design model falls back once to the door default; the refusal stays on record', async () => {
    const review = vi.fn(async (a: any) => {
      const m = a.config?.specConverge?.reviewers?.anthropic?.model;
      if (a.family === 'claude-code') return m === 'claude-fable-5-2' ? degraded(a.family, m, 'model-not-on-plan') : ok(a.family, m, 'MINOR ISSUES');
      return ok(a.family, a.detectionOverride.model);
    });
    const out = await runRecordedDesignReview({ framework: 'claude-code', assembled, config: { ...DEV, sessions: { frameworkDefaultModels: { 'claude-code': 'claude-opus-5-5' } } }, review: review as never, detectFor: detectAll });
    const claude = out.passes.find((p) => p.family === 'claude')!;
    expect(claude.attempts).toEqual([
      { askedModel: 'claude-fable-5-2', outcome: 'refused', reason: 'not-on-plan' },
      { askedModel: 'claude-opus-5-5', outcome: 'ok' },
    ]);
    expect(claude).toMatchObject({ status: 'ok', model: 'claude-opus-5-5', verdict: 'MINOR ISSUES' });
  });

  it('a transient failure is not a refusal: no fallback, the pass is degraded with the reason', async () => {
    const review = vi.fn(async (a: any) => a.family === 'claude-code' ? degraded(a.family, 'claude-fable-5-2', 'timeout') : ok(a.family, a.detectionOverride.model));
    const out = await runRecordedDesignReview({ framework: 'claude-code', assembled, config: DEV, review: review as never, detectFor: detectAll });
    const claude = out.passes.find((p) => p.family === 'claude')!;
    expect(claude).toMatchObject({ status: 'degraded', reason: 'timed-out', attempts: [{ askedModel: 'claude-fable-5-2', outcome: 'failed', reason: 'timed-out' }] });
    expect(review.mock.calls.filter((c: any) => c[0].family === 'claude-code')).toHaveLength(1);
  });

  it('a family that is not installed gets a row with the durable reason', async () => {
    const review = vi.fn(async (a: any) => ok(a.family, a.detectionOverride.model));
    const detect = (id: string) => id === 'codex-cli' ? ({ available: false, reason: 'codex-not-installed' } as never) : detectAll(id);
    const out = await runRecordedDesignReview({ framework: 'claude-code', assembled, config: DEV, review: review as never, detectFor: detect });
    expect(out.passes.find((p) => p.family === 'codex')).toMatchObject({ status: 'unavailable', reason: 'not-installed' });
  });

  it('standard off (fleet): the Claude family keeps its existing gating; explicit off is honoured where on', async () => {
    const review = vi.fn(async (a: any) => ok(a.family, a.detectionOverride.model));
    const fleet = await runRecordedDesignReview({ framework: 'claude-code', assembled, config: { enabledFrameworks: ['claude-code'] }, review: review as never, detectFor: detectAll });
    expect(fleet.passes.find((p) => p.family === 'claude')).toMatchObject({ status: 'unavailable', reason: 'disabled' });
    const off = await runRecordedDesignReview({ framework: 'claude-code', assembled, config: { ...DEV, specConverge: { reviewers: { anthropic: { enabled: false } } } }, review: review as never, detectFor: detectAll });
    expect(off.passes.find((p) => p.family === 'claude')).toMatchObject({ status: 'unavailable', reason: 'disabled' });
  });

  it('an unknown module reason is transient and reported as unmapped', async () => {
    const review = vi.fn(async (a: any) => a.family === 'codex-cli' ? degraded(a.family, 'gpt-6-astra', 'brand-new-thing') : ok(a.family, a.detectionOverride.model));
    const out = await runRecordedDesignReview({ framework: 'claude-code', assembled, config: DEV, review: review as never, detectFor: detectAll });
    expect(out.passes.find((p) => p.family === 'codex')).toMatchObject({ status: 'degraded', reason: 'call-failed' });
    expect(out.unmappedReasons).toEqual(['brand-new-thing']);
  });

  it('a reviewer that throws cannot fail the run', async () => {
    const review = vi.fn(async (a: any) => { if (a.family === 'codex-cli') throw new Error('boom'); return ok(a.family, a.detectionOverride.model); });
    const out = await runRecordedDesignReview({ framework: 'claude-code', assembled, config: DEV, review: review as never, detectFor: detectAll });
    expect(out.passes.find((p) => p.family === 'codex')).toMatchObject({ status: 'degraded', reason: 'call-failed' });
  });
});

describe('claudeFallbackReviewModel', () => {
  it('uses the configured default when it is an accepted concrete id, else the door fallback', () => {
    expect(claudeFallbackReviewModel({ sessions: { frameworkDefaultModels: { 'claude-code': 'claude-opus-5-5' } } }, 'claude-fable-5-2')).toBe('claude-opus-5-5');
    expect(claudeFallbackReviewModel({ sessions: { frameworkDefaultModels: { 'claude-code': 'opus' } } }, 'claude-fable-5-2')).toBe('claude-opus-5-5');
    expect(claudeFallbackReviewModel({ sessions: { frameworkDefaultModels: { 'claude-code': 'claude-fable-5-2' } } }, 'claude-fable-5-2')).toBe('claude-opus-5-5');
  });
});

it('asks Codex for its design model when Codex runs the session and keeps its ordinary fallback separate', async () => {
  const review = vi.fn(async (a: any) => a.family === 'codex-cli' && a.detectionOverride.model === 'gpt-6.3-astra'
    ? degraded(a.family, a.detectionOverride.model, 'model-unsupported') : ok(a.family, a.detectionOverride.model));
  const out = await runRecordedDesignReview({ framework: 'codex-cli', assembled, config: DEV, review: review as never, detectFor: detectAll });
  expect(out.passes.find(p => p.family === 'codex')?.attempts).toEqual([
    { askedModel: 'gpt-6.3-astra', outcome: 'refused', reason: 'not-on-plan' },
    { askedModel: 'gpt-6.2-sol', outcome: 'ok' },
  ]);
  expect(review).toHaveBeenCalledTimes(3);
});

it('never counts an empty answer as a successful attempt', async () => {
  const review = async (a: any) => ok(a.family, a.detectionOverride.model, 'UNKNOWN');
  const out = await runRecordedDesignReview({ framework: 'codex-cli', assembled, config: DEV, review: review as never, detectFor: detectAll });
  expect(out.passes.find(p => p.family === 'codex')?.attempts).toMatchObject([{ outcome: 'failed' }]);
});

it('distinguishes plan refusals from transient failures only for this caller', () => {
  const refusal = new Error('The selected model may not exist or you may not have access to it.');
  expect(classifyReviewFailure(refusal)).toBe('error');
  expect(classifyReviewFailure(refusal, true)).toBe('model-not-on-plan');
  expect(classifyReviewFailure(new Error('ModelNotFoundError'), true)).toBe('model-not-on-plan');
  expect(classifyReviewFailure(new Error('429 Too Many Requests'), true)).toBe('rate-limited');
});
