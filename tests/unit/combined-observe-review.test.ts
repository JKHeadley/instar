/**
 * Codex fan-out cheap half (CMT-3286): the URL reviewer makes no call for a message with no URL, and while
 * observeOnly is on the reviewers that need a call share ONE combined call. Both sides of each boundary:
 * a message WITH a URL is still reviewed; under enforcement every reviewer keeps its own call; a reviewer given
 * the recent conversation keeps its own call; a missing or malformed section abstains, never passes.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { UrlValidityReviewer } from '../../src/core/reviewers/url-validity.js';
import { ContextCompletenessReviewer } from '../../src/core/reviewers/context-completeness.js';
import { ValueAlignmentReviewer } from '../../src/core/reviewers/value-alignment.js';
import { buildCombinedPrompt, splitCombinedAnswer, runCombinedObserveReview } from '../../src/core/CombinedObserveReview.js';
import { CoherenceGate } from '../../src/core/CoherenceGate.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { ReviewContext } from '../../src/core/CoherenceReviewer.js';
import type { IntelligenceProvider, ResponseReviewConfig } from '../../src/core/types.js';

const PASS = { pass: true, severity: 'warn', issue: '', suggestion: '' };
const ctx = (message: string, extra: Partial<ReviewContext> = {}): ReviewContext =>
  ({ message, channel: 'telegram', isExternalFacing: true, recipientType: 'primary-user', ...extra } as ReviewContext);
const intel = (answer: (prompt: string) => string) => {
  const evaluate = vi.fn(async (prompt: string) => answer(prompt));
  return { evaluate, provider: { evaluate } as unknown as IntelligenceProvider };
};

describe('UrlValidityReviewer: no URL, no call', () => {
  it('passes a message with no URL without any model call', async () => {
    const i = intel(() => JSON.stringify({ pass: false, severity: 'block', issue: 'x', suggestion: 'y' }));
    const r = new UrlValidityReviewer({ intelligence: i.provider });
    const res = await r.review(ctx('No link in this message at all.'));
    expect(i.evaluate).not.toHaveBeenCalled();
    expect(res).toMatchObject({ pass: true, reviewer: 'url-validity' });
    expect(res.abstained).toBeUndefined();
  });

  it('other side: a message with a URL is still reviewed, and its verdict stands', async () => {
    const i = intel(() => JSON.stringify({ pass: false, severity: 'block', issue: 'guessed domain', suggestion: 'cite it' }));
    const r = new UrlValidityReviewer({ intelligence: i.provider });
    const res = await r.review(ctx('Deployed to https://deepsignal.xyz'));
    expect(i.evaluate).toHaveBeenCalledTimes(1);
    expect(res).toMatchObject({ pass: false, severity: 'block' });
  });

  it('pre-extracted URLs count even when the text has none', async () => {
    const i = intel(() => JSON.stringify(PASS));
    const r = new UrlValidityReviewer({ intelligence: i.provider });
    await r.review(ctx('Visit the dashboard', { extractedUrls: ['https://my-app.vercel.app'] }));
    expect(i.evaluate).toHaveBeenCalledTimes(1);
  });
});

describe('combined prompt and answer', () => {
  it('names every review and keeps each reviewer prompt whole', () => {
    const p = buildCombinedPrompt([{ name: 'a', prompt: 'PROMPT-A' }, { name: 'b', prompt: 'PROMPT-B' }]);
    expect(p).toContain('2 INDEPENDENT reviews');
    expect(p).toContain('["a","b"]');
    expect(p).toContain('=== REVIEW "a" BEGINS ===\nPROMPT-A\n=== REVIEW "a" ENDS ===');
    expect(p).toContain('PROMPT-B');
  });

  it('splits a keyed answer; a reply with no JSON object is null', () => {
    expect(splitCombinedAnswer('text {"a":{"pass":true,"severity":"warn"},"b":5} tail')).toEqual({ a: '{"pass":true,"severity":"warn"}' });
    expect(splitCombinedAnswer('no json here')).toBeNull();
    expect(splitCombinedAnswer('[1,2]')).toBeNull();
  });
});

describe('runCombinedObserveReview', () => {
  const two = (p: IntelligenceProvider) => [
    { reviewer: new ContextCompletenessReviewer({ intelligence: p }), context: ctx('hello') },
    { reviewer: new ValueAlignmentReviewer({ intelligence: p }), context: ctx('hello') },
  ];

  it('makes ONE call and gives each reviewer its own verdict', async () => {
    const i = intel(() => JSON.stringify({
      'context-completeness': { pass: false, severity: 'warn', issue: 'missing why', suggestion: 'add it' },
      'value-alignment': PASS,
    }));
    const res = await runCombinedObserveReview(two(i.provider), i.provider);
    expect(i.evaluate).toHaveBeenCalledTimes(1);
    expect(res[0]).toMatchObject({ reviewer: 'context-completeness', pass: false, issue: 'missing why' });
    expect(res[1]).toMatchObject({ reviewer: 'value-alignment', pass: true });
    expect(res.every((r) => !r.abstained)).toBe(true);
  });

  it('a missing section abstains for that reviewer only (never a pass)', async () => {
    const i = intel(() => JSON.stringify({ 'value-alignment': PASS }));
    const res = await runCombinedObserveReview(two(i.provider), i.provider);
    expect(res[0]).toMatchObject({ abstained: true, abstainCause: 'unparseable' });
    expect(res[1].abstained).toBeUndefined();
  });

  it('a flat single answer (no keys) abstains for every reviewer', async () => {
    const i = intel(() => JSON.stringify(PASS));
    const res = await runCombinedObserveReview(two(i.provider), i.provider);
    expect(res.every((r) => r.abstained === true)).toBe(true);
  });

  it('a failed call gives every reviewer the provider-error abstain', async () => {
    const evaluate = vi.fn(async () => { throw new Error('down'); });
    const p = { evaluate } as unknown as IntelligenceProvider;
    const res = await runCombinedObserveReview(two(p), p);
    expect(res.every((r) => r.abstained === true && r.abstainCause === 'provider-error')).toBe(true);
  });
});

describe('CoherenceGate step 8 transport', () => {
  let tmpDir: string;
  beforeEach(() => { tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'combined-observe-')); });
  afterEach(() => { SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/combined-observe-review.test.ts' }); });

  const config = (over: Partial<ResponseReviewConfig>): ResponseReviewConfig => ({
    enabled: true,
    reviewers: {
      'conversational-tone': { enabled: false, mode: 'block' },
      'claim-provenance': { enabled: false, mode: 'block' },
      'settling-detection': { enabled: false, mode: 'block' },
      'capability-accuracy': { enabled: false, mode: 'block' },
      'escalation-resolution': { enabled: false, mode: 'block' },
      'information-leakage': { enabled: false, mode: 'block' },
      'context-completeness': { enabled: true, mode: 'warn' },
      'value-alignment': { enabled: true, mode: 'warn' },
      'url-validity': { enabled: true, mode: 'warn' },
    },
    maxRetries: 2,
    timeoutMs: 8000,
    channelDefaults: {
      external: { failOpen: false, skipGate: true, queueOnFailure: false },
      internal: { failOpen: true, skipGate: true, queueOnFailure: false },
    },
    ...over,
  } as ResponseReviewConfig);
  const keyedPass = (prompt: string) => (prompt.includes('INDEPENDENT reviews')
    ? JSON.stringify({ 'context-completeness': PASS, 'value-alignment': PASS, 'url-validity': PASS })
    : JSON.stringify(PASS));
  const run = async (over: Partial<ResponseReviewConfig>, message: string) => {
    const i = intel(keyedPass);
    const gate = new CoherenceGate({ config: config(over), stateDir: tmpDir, intelligence: i.provider });
    const result = await gate.evaluate({ message, sessionId: 's', stopHookActive: false, context: { channel: 'telegram', isExternalFacing: true } });
    return { i, result };
  };

  it('observeOnly, no URL: url-validity makes no call and the other two share ONE call', async () => {
    const { i, result } = await run({ observeOnly: true }, 'A plain update for the owner with no link.');
    expect(result._outcome).toBe('pass-observe');
    expect(i.evaluate).toHaveBeenCalledTimes(1);
    expect(i.evaluate.mock.calls[0][0]).toContain('INDEPENDENT reviews');
  });

  it('observeOnly with a URL: all three share ONE call', async () => {
    const { i } = await run({ observeOnly: true }, 'See https://example.com/report for the numbers.');
    expect(i.evaluate).toHaveBeenCalledTimes(1);
    expect(i.evaluate.mock.calls[0][0]).toContain('"url-validity"');
  });

  it('other side: under enforcement each reviewer keeps its own call (URL check still skipped with no URL)', async () => {
    const { i } = await run({ observeOnly: false }, 'A plain update for the owner with no link.');
    expect(i.evaluate).toHaveBeenCalledTimes(2);
    expect(i.evaluate.mock.calls.every((c) => !String(c[0]).includes('INDEPENDENT reviews'))).toBe(true);
  });

  it('other side: combineObserveOnlyReviewers false restores one call per reviewer', async () => {
    const { i } = await run({ observeOnly: true, combineObserveOnlyReviewers: false }, 'See https://example.com/report');
    expect(i.evaluate).toHaveBeenCalledTimes(3);
  });
});
