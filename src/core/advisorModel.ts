/**
 * Per-job advisor model (docs/specs/job-advisor-model.md).
 *
 * A job may name a Claude model the executor consults as an advisor. Claude Code receives it as
 * `--advisor <model>`; every other engine records it as not supported. Kept in a dependency-free
 * module so the job loaders and the launch builders share one enum without a heavy import edge.
 */
import type { LaunchAdvisorModel } from './types.js';

/** The advisor models a job may name. Mirrors LaunchAdvisorModel in core/types. */
export const ADVISOR_MODELS = ['opus', 'sonnet', 'haiku', 'fable'] as const satisfies readonly LaunchAdvisorModel[];

/** Clamp an untrusted `advisorModel`: absent (or null) → `{}`; a member → `{ model }`; else `{ invalid: true }`. */
export function clampAdvisorModel(value: unknown): { model?: LaunchAdvisorModel; invalid?: true } {
  if (value === undefined || value === null) return {};
  if (typeof value === 'string' && (ADVISOR_MODELS as readonly string[]).includes(value)) {
    return { model: value as LaunchAdvisorModel };
  }
  return { invalid: true };
}
