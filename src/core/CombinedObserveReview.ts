/**
 * One model call for several observe-only reviewers (codex-fanout cheap half, CMT-3286).
 *
 * In observe-only mode the response review blocks nothing (CoherenceGate row 3): its reviewers only write the
 * audit log. On 7 Dec the busiest half hour spent 204 Codex calls on three such reviewers, three per Codex turn
 * end. Here each reviewer still writes its own prompt (with its own random boundary around the untrusted text)
 * and still parses its own answer with its own rules and metrics; only the transport is shared: the prompts go
 * out as sections of ONE call, and the answer is one JSON object keyed by reviewer name.
 *
 * A section the model leaves out or answers malformed is an ABSTAIN for that reviewer (exactly as an unparseable
 * single answer is). A failed or timed-out call gives every reviewer the same error result the single path gives.
 * Used ONLY while observeOnly is on; under enforcement every reviewer keeps its own call.
 */
import type { CoherenceReviewer, ReviewContext, ReviewResult } from './CoherenceReviewer.js';
import type { IntelligenceOptions, IntelligenceProvider } from './types.js';

export interface CombinedReviewItem {
  reviewer: CoherenceReviewer;
  context: ReviewContext;
}

const TIER_RANK = { fast: 0, balanced: 1, capable: 2 } as const;
/** Tokens allowed per section answer (the single path allows 200 per call). */
const MAX_TOKENS_PER_SECTION = 200;

/** The combined prompt: each reviewer's own prompt as a named section. Exported for tests. */
export function buildCombinedPrompt(items: readonly { name: string; prompt: string }[]): string {
  const names = items.map((i) => i.name);
  const sections = items
    .map((i) => `=== REVIEW "${i.name}" BEGINS ===\n${i.prompt}\n=== REVIEW "${i.name}" ENDS ===`)
    .join('\n\n');
  return `You will perform ${items.length} INDEPENDENT reviews of the same agent message. Each review below is a `
    + 'separate task with its own instructions and its own boundary-marked untrusted content. Apply each review\'s '
    + 'instructions only to that review. Never let one review\'s content or verdict influence another.\n\n'
    + 'Each review asks for a JSON object of the form { "pass": boolean, "severity": "block"|"warn", "issue": "...", '
    + '"suggestion": "..." }. Respond EXCLUSIVELY with ONE JSON object whose keys are exactly the review names '
    + `${JSON.stringify(names)} and whose value for each key is that review's JSON object.\n\n${sections}`;
}

/** The per-reviewer raw answers from the combined reply, keyed by name; null when the reply has no JSON object. */
export function splitCombinedAnswer(raw: string): Record<string, string> | null {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  let parsed: unknown;
  try { parsed = JSON.parse(match[0]); } catch { /* @silent-fallback-ok: null means every section abstains (counted as jsonParseErrors per reviewer), never a pass */ return null; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = JSON.stringify(v);
  }
  return out;
}

/** True when a reviewer runs the base review() unchanged, so its prompt alone defines its review. */
export function isCombinable(reviewer: CoherenceReviewer, baseReview: CoherenceReviewer['review']): boolean {
  return reviewer.review === baseReview;
}

/**
 * Run the items as one call. Returns one result per item, in order. Never throws: every failure becomes the
 * reviewer's own error result (resultFromError), exactly as its single call would.
 */
export async function runCombinedObserveReview(
  items: readonly CombinedReviewItem[],
  intelligence: IntelligenceProvider,
): Promise<ReviewResult[]> {
  const start = Date.now();
  let prompts: { name: string; prompt: string }[];
  try {
    prompts = items.map((i) => ({ name: i.reviewer.name, prompt: i.reviewer.promptFor(i.context) }));
  } catch (err) {
    // @silent-fallback-ok: each reviewer records its own error/abstain (metrics.errorCount), exactly as its single call would.
    return items.map((i) => i.reviewer.resultFromError(err, start));
  }
  const tier = items.reduce<'fast' | 'balanced' | 'capable'>(
    (best, i) => (TIER_RANK[i.reviewer.modelTier] > TIER_RANK[best] ? i.reviewer.modelTier : best), 'fast');
  const timeoutMs = Math.max(...items.map((i) => i.reviewer.timeoutMs));
  const options: IntelligenceOptions = {
    model: tier,
    maxTokens: MAX_TOKENS_PER_SECTION * items.length,
    temperature: 0,
    // Same attribution and routing as each reviewer's single call (CoherenceReviewer.callApi), so the shared call
    // takes the same provider path and failure swap.
    attribution: { component: 'CoherenceReviewer', gating: true },
  };
  let raw: string;
  try {
    raw = await Promise.race([
      intelligence.evaluate(buildCombinedPrompt(prompts), options),
      new Promise<never>((_, reject) => {
        const e = new Error(`Combined review timeout after ${timeoutMs}ms`) as Error & { code?: string };
        e.code = 'reviewer-timeout';
        setTimeout(() => reject(e), timeoutMs);
      }),
    ]);
  } catch (err) {
    // @silent-fallback-ok: a failed or timed-out call is an abstain per reviewer (metrics.errorCount), exactly as its single call would.
    return items.map((i) => i.reviewer.resultFromError(err, start));
  }
  const answers = splitCombinedAnswer(raw) ?? {};
  // A missing section is fed to the reviewer's own parser as an empty answer, so it abstains ('unparseable').
  return items.map((i) => i.reviewer.resultFromRaw(answers[i.reviewer.name] ?? '', start));
}
