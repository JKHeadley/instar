import { resolveCliModelFlag as codexDefault } from '../providers/adapters/openai-codex/models.js';
import crypto from 'node:crypto';
import {
  CLAUDE_REVIEWER_EXPLICIT_MODELS,
  CLAUDE_REVIEWER_FRONTIER_MODELS,
  SUPPORTED_REVIEWER_FRAMEWORKS,
  isAnthropicReviewerEnabled,
  dedupeReviewersByFamily,
  runCrossModelReview,
  type AssembledPrompt,
  type CrossModelDetectInputs,
  type CrossModelDetectionResult,
  type ReviewerConfig,
  type ReviewerResult,
} from './crossModelReviewer.js';
import { resolveDesignModel } from './designLane.js';
import { mapModuleReason } from './designReviewRecord.js';
import type { ReviewAttempt, ReviewPass, ReviewReason } from './designReviewLedger.js';
import { ANTIGRAVITY_CLI_FRAMEWORK, CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK, GEMINI_CLI_FRAMEWORK, GROK_BUILD_FRAMEWORK } from './frameworkFacts.js';

/**
 * The Claude door's fallback review model when the agent's configured default
 * (`sessions.frameworkDefaultModels['claude-code']`) is not a concrete accepted
 * reviewer id. One fallback exhausts the door's two candidates (decision table).
 */
export const CLAUDE_DOOR_FALLBACK_REVIEW_MODEL = 'claude-opus-5-5';

const FAMILY_BY_FRAMEWORK: Record<string, string> = {
  [CLAUDE_CODE_FRAMEWORK]: 'claude',
  [CODEX_CLI_FRAMEWORK]: 'codex',
  [ANTIGRAVITY_CLI_FRAMEWORK]: 'gemini',
  [GEMINI_CLI_FRAMEWORK]: 'gemini',
  [GROK_BUILD_FRAMEWORK]: 'grok',
};

export interface RecordingConfig extends ReviewerConfig {
  enabledFrameworks?: string[];
  sessions?: { frameworkDefaultModels?: Record<string, string> };
}

/** The door's default review model for the one fallback. */
export function claudeFallbackReviewModel(config: RecordingConfig | undefined, lane: string): string {
  const configured = config?.sessions?.frameworkDefaultModels?.[CLAUDE_CODE_FRAMEWORK];
  const accepted = (m: string) => CLAUDE_REVIEWER_FRONTIER_MODELS.includes(m) || CLAUDE_REVIEWER_EXPLICIT_MODELS.includes(m);
  if (typeof configured === 'string' && configured !== lane && accepted(configured)) return configured;
  return CLAUDE_DOOR_FALLBACK_REVIEW_MODEL;
}

/** Is a degraded result the provider refusing the requested model (rather than one call failing)? */
function isRefusal(reason: ReviewReason): boolean {
  return reason === 'not-on-plan' || reason === 'limit-reached';
}

function attemptOf(asked: string, r: ReviewerResult, unmapped: string[]): { attempt: ReviewAttempt; reason?: ReviewReason } {
  if (r.status === 'ok') return { attempt: { askedModel: asked, outcome: 'ok' } };
  const m = mapModuleReason(r.reason);
  if (m.unmapped && r.reason) unmapped.push(r.reason);
  return { attempt: { askedModel: asked, outcome: isRefusal(m.reason) ? 'refused' : 'failed', reason: m.reason }, reason: m.reason };
}

export interface RunRecordedDesignReviewArgs {
  framework: string;
  assembled: AssembledPrompt;
  config?: RecordingConfig;
  timeoutMs?: number;
  /** Tests inject a reviewer seam; production uses the module's runCrossModelReview. */
  review?: typeof runCrossModelReview;
  detectInputs?: CrossModelDetectInputs;
  /** Tests inject detection per framework; production uses each family's own detect. */
  detectFor?: (frameworkId: string) => CrossModelDetectionResult;
}

/** Attempt every family in parallel and return the passes. Never throws for a reviewer failure. */
export async function runRecordedDesignReview(args: RunRecordedDesignReviewArgs) {
  const answers: Record<string, ReviewerResult> = {};
  const config = { ...args.config, designReview: true };
  const review = args.review ?? runCrossModelReview;
  const enabledFrameworks = Array.isArray(config.enabledFrameworks) ? config.enabledFrameworks : [CLAUDE_CODE_FRAMEWORK];
  const detectInputs: CrossModelDetectInputs = args.detectInputs ?? { enabledFrameworks };

  const unmapped: string[] = [];

  // The metered Gemini API is never a candidate here. Select one subscription
  // door per family, preferring the session itself when it can review.
  const detected = SUPPORTED_REVIEWER_FRAMEWORKS.flatMap(entry => {
    if (entry.id === 'gemini-api') return [];
    const enabled = enabledFrameworks.includes(entry.id)
      && (entry.id !== CLAUDE_CODE_FRAMEWORK || isAnthropicReviewerEnabled(config));
    const d: CrossModelDetectionResult = enabled ? (args.detectFor?.(entry.id) ?? entry.detect(detectInputs)) : { available: false, reason: 'no-supported-framework' };
    return [{ ...d, framework: entry.id }];
  });
  const available = detected.filter(d => d.available);
  const chosen = dedupeReviewersByFamily(available);
  const byFamily = new Map<string, CrossModelDetectionResult>();
  for (const d of [...detected.slice().reverse(), ...chosen, ...available.filter(d => d.framework === args.framework)]) {
    byFamily.set(FAMILY_BY_FRAMEWORK[d.framework!] ?? d.framework!, d);
  }
  const passFor = async (family: string, detection: CrossModelDetectionResult): Promise<ReviewPass> => {
    const frameworkId = detection.framework!;
    const lane = frameworkId === args.framework ? resolveDesignModel(frameworkId) : null;
    const unavailable = (reason: ReviewReason): ReviewPass => ({ family, door: frameworkId, attempts: [], model: null, modelBasis: 'requested', status: 'unavailable', reason });
    if (!detection.available) {
      const m = mapModuleReason(detection.reason);
      if (m.unmapped && detection.reason) unmapped.push(detection.reason);
      return unavailable(m.reason);
    }

    const runOn = async (model: string): Promise<ReviewerResult> => {
      const forced = frameworkId === CLAUDE_CODE_FRAMEWORK && lane ? {
        ...config, specConverge: { ...config.specConverge, reviewers: { ...config.specConverge?.reviewers, anthropic: { ...config.specConverge?.reviewers?.anthropic, model } } },
      } : config;
      let result: ReviewerResult;
      try {
        result = await review({ assembled: args.assembled, family: frameworkId, detectionOverride: { ...detection, model },
          config: forced, detectInputs, timeoutMs: args.timeoutMs });
      } catch { // @silent-fallback-ok — the failed call is recorded in the pass
        // Keep the failed attempt, including a refusal that preceded a failed retry.
        result = { status: 'degraded', model, reason: 'error', flag: 'Review failed' };
      }
      answers[family] = result;
      if (result.status === 'ok' && (!result.verdict || result.verdict === 'UNKNOWN' || (lane && result.model !== model))) {
        return { ...result, status: 'degraded', reason: 'call-failed' };
      }
      return result;
    };

    const asked = lane ?? detection.model ?? '';
    const first = await runOn(asked);
    const a1 = attemptOf(lane ?? first.model ?? asked, first, unmapped);
    const attempts: ReviewAttempt[] = [a1.attempt];
    let final = first;
    let finalModel = asked;
    // Decision 12: the same-door pass falls back once to the door's default model.
    if (first.status !== 'ok' && a1.attempt.outcome === 'refused' && lane) {
      const fallback = frameworkId === CLAUDE_CODE_FRAMEWORK ? claudeFallbackReviewModel(config, lane)
        : frameworkId === CODEX_CLI_FRAMEWORK ? codexDefault(undefined) : detection.model;
      if (fallback && fallback !== lane) {
        const second = await runOn(fallback);
        attempts.push(attemptOf(fallback, second, unmapped).attempt);
        final = second;
        finalModel = fallback;
      }
    }
    if (final.status === 'ok') {
      return {
        family, door: frameworkId, attempts,
        model: final.model ?? finalModel,
        modelBasis: final.servedModel ? 'reported' : 'requested',
        status: 'ok',
        verdict: final.verdict ?? 'UNKNOWN',
      };
    }
    const last = attempts[attempts.length - 1];
    return { family, door: frameworkId, attempts, model: final.servedModel ?? null,
      modelBasis: final.servedModel ? 'reported' : 'requested', status: final.status === 'unavailable' ? 'unavailable' : 'degraded', reason: last.reason ?? 'call-failed' };
  };

  const passes = await Promise.all([...byFamily].map(([family, detection]) => passFor(family, detection).catch((): ReviewPass => ({
    family, door: detection.framework!, attempts: [], model: null, modelBasis: 'requested', status: 'degraded', reason: 'call-failed',
  }))));
  const differentLogin = Object.values(answers).some(answer => answer.reason === 'reviewer-login-mismatch');
  return { differentLogin, runId: crypto.randomBytes(16).toString('hex'), passes, answers, unmappedReasons: [...new Set(unmapped)] };
}
