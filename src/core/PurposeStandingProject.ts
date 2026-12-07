/**
 * Project Momentum S11: the standing project (docs/specs/project-momentum-s11-purpose-review.md §9, F9).
 *
 * `projectMomentum.purposeReview.standingProjectKey` holds a registry project's conversation key (Echo:
 * `telegram:149855`). A key that resolves makes that ordinary project the standing project; a set key that does not
 * resolve registers nothing, fails the health check and raises one Chief of Staff note; an unset key registers
 * "🧭 Project Alignment" with no conversation: a synthetic entry the verdict call never sees, with server-computed health
 * checks, no result file of its own, and an omission on the manifest. No new conversation or topic is ever created.
 */
import { safeFailureClass } from './safeErrorDetail.js';
import type { PurposeExtension, PurposePassContext } from './PurposeReviewService.js';
import type { RegistryProject } from './PurposeSchedule.js';
import { lastOccurrence, slotIdFor, DEFAULT_ZONE } from './PurposeSchedule.js';
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';
import { standingRating } from './PurposeVerdict.js';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';

export const UNSET_STANDING_TITLE = '🧭 Project Alignment';

export type StandingResolution =
  | { kind: 'resolved'; project: RegistryProject }
  | { kind: 'unresolved'; key: string }
  | { kind: 'unset'; synthetic: { conversationKey: null; title: string } };

export function resolveStandingProject(key: string | null | undefined, registry: ReadonlyArray<RegistryProject>): StandingResolution {
  if (!key) return { kind: 'unset', synthetic: { conversationKey: null, title: UNSET_STANDING_TITLE } };
  const p = registry.find((r) => r.conversationKey === key);
  return p ? { kind: 'resolved', project: p } : { kind: 'unresolved', key };
}

/** The manifest omission for the standing project, when it has no file of its own (unset key). */
export function standingOmission(r: StandingResolution): Record<string, unknown> | null {
  return r.kind === 'unset' ? { conversationKey: 'momentum:purpose', omission: 'standing-project', reason: 'registered standing project with no conversation' } : null;
}

export interface StandingHealth {
  missedSlot: boolean;
  /** Every failed check, in plain words. */
  failures: string[];
  /** The first failure other than a missed slot (for the rating, §9). */
  otherFailure: string | null;
}

const bodiesOf = (entries: ReadonlyArray<MomentumUnionEntry>, type: string) => entries.filter((e) => e.data.recordType === type).map((e) => (e.data.body ?? {}) as Record<string, unknown>);
const DONE = new Set(['complete', 'skipped', 'coalesced', 'unpublished', 'unknown']);

/**
 * §9 Health checks, server-computed and model-free: every due slot ran, was visibly coalesced or was recorded as skipped;
 * every eligible project in the last full review got a verdict or a recorded couldn't-check; no quote that failed
 * verification reached an owner or a session. A slot counts as due once its grace (one hour) has passed, and only once
 * the review has run before it, so a fresh install is never "missing" its first slots.
 */
export function standingHealthChecks(entries: ReadonlyArray<MomentumUnionEntry>, now: number, cfg: { dailyAt: string; windowsAt: ReadonlyArray<string>; timezone?: string | null; graceMs?: number }, resolution?: StandingResolution): StandingHealth {
  const zone = cfg.timezone || DEFAULT_ZONE;
  const grace = cfg.graceMs ?? 3_600_000;
  const slots = bodiesOf(entries, 'purpose-slot');
  const failures: string[] = [];
  let missedSlot = false;
  const firstEver = slots.reduce((m, s) => Math.min(m, Number(s.scheduledAt) || Number.MAX_SAFE_INTEGER), Number.MAX_SAFE_INTEGER);
  const due: Array<{ kind: 'daily' | 'window'; at: number }> = [{ kind: 'daily', at: lastOccurrence(now - grace, cfg.dailyAt, zone) }, ...cfg.windowsAt.map((w) => ({ kind: 'window' as const, at: lastOccurrence(now - grace, w, zone) }))];
  for (const s of due) {
    if (s.at <= firstEver) continue;
    const id = slotIdFor(s.kind, s.at, zone);
    const rows = slots.filter((x) => x.slotId === id);
    // A window that the evening's full review superseded is not due.
    if (s.kind === 'window' && lastOccurrence(now - grace, cfg.dailyAt, zone) > s.at) continue;
    if (!rows.some((x) => DONE.has(String(x.state)))) { missedSlot = true; failures.push(`the ${s.kind === 'daily' ? 'daily review' : 'window check'} due at ${new Date(s.at).toISOString()} neither ran nor was coalesced`); }
  }
  const lastDaily = slots.filter((s) => s.kind === 'daily' && s.state === 'complete' && Array.isArray(s.manifest)).sort((a, b) => Number(b.scheduledAt) - Number(a.scheduledAt))[0];
  if (lastDaily) {
    const verdicts = new Set(bodiesOf(entries, 'purpose-verdict').filter((v) => v.slotId === lastDaily.slotId).map((v) => String(v.conversationKey)));
    const missing = (lastDaily.manifest as Array<Record<string, unknown>>).filter((m) => !m.omission && !verdicts.has(String(m.conversationKey)));
    if (missing.length) failures.push(`${missing.length} eligible project${missing.length === 1 ? '' : 's'} got neither a verdict nor a recorded couldn't-check`);
  }
  if (bodiesOf(entries, 'purpose-outcome').some((o) => o.outcome === 'unverified-quote-sent')) failures.push('a quote that failed verification reached an owner or a session');
  if (resolution?.kind === 'unresolved') failures.push('the standing project key does not name a registered project');
  return { missedSlot, failures, otherFailure: failures.find((f) => !/neither ran nor was coalesced/.test(f)) ?? null };
}

/** The standing project's rating when no session is bound (health checks alone) or with the self-review's rating (§9). */
export function standingRatingNow(selfReviewRating: string | null, health: StandingHealth): { rating: string; why: string | null } {
  return standingRating(selfReviewRating, { missedSlot: health.missedSlot, otherFailure: health.otherFailure });
}

export interface StandingDeps {
  standingKey: () => string | null;
  timezone: () => string | null;
  schedule: () => { dailyAt: string; windowsAt: ReadonlyArray<string> };
  /** One Chief of Staff note per reason. */
  cosNote: (reason: string, text: string) => void;
}

/** The onTick extension: one Chief of Staff note per failed check, at most once a day per reason. */
export function standingProjectExtension(d: StandingDeps): PurposeExtension {
  const noted = new Map<string, number>();
  return {
    name: 'standing-project',
    onTick: (ctx: PurposePassContext) => {
      const res = resolveStandingProject(d.standingKey(), ctx.registry);
      const h = standingHealthChecks(ctx.entries, ctx.now, { ...d.schedule(), timezone: d.timezone() }, res);
      for (const f of h.failures) {
        const reason = `purpose-standing:${f.replace(/[^a-z]+/gi, '-').slice(0, 60)}`;
        const last = noted.get(reason);
        if (last !== undefined && ctx.now - last < 86_400_000) continue;
        noted.set(reason, ctx.now);
        try { d.cosNote(reason, `The purpose review's own health check failed: ${f}.`); } catch (e) {
          momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.standingNote', primary: 'Tell the Chief of Staff the purpose review failed a health check', fallback: 'The failure shows on the coverage route only', reason: safeFailureClass(e), impact: 'The Chief of Staff may not see this health failure until it reads coverage.' }, reason);
        }
      }
    },
  };
}
