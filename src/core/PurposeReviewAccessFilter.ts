/**
 * Project Momentum S11: `purposeReviewAccessFilter` (docs/specs/project-momentum-s11-purpose-review.md §7, F20).
 *
 * A published folder never changes, and S8 may keep using yesterday's folder for 36 hours, so a check at publication
 * cannot withdraw a rating after a source narrows. This model-free filter runs on every priority-register request and
 * every suggestion pass. For each result the unchanged reader produced, it re-reads the result file at the reader's
 * `source`, takes `recordRef` and `verdictRef`, finds the purpose record and verdict in the local replica, and checks the
 * current access of every cited source against every bearer-token holder. Anything it cannot prove open is withheld,
 * as if the project had no file.
 *
 * It applies only when the configured review dir is S11's dispatch folder (keyed on the dir, not the flag, so it keeps
 * running after a rollback while old files age out). Files from another configured review folder pass unchanged.
 */
import { safeFailureClass } from './safeErrorDetail.js';
import path from 'node:path';
import type { PurposeReview, PurposeReviewResult } from './MomentumPurposeReview.js';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';

/**
 * The access scope a purpose record, verdict, page or result carries (§3): the most restrictive of its sources.
 * `sources` lists every cited source conversation key, so the scope can be re-checked at use time.
 */
export type PurposeAccess =
  | { kind: 'all-bearers'; sources?: string[] }
  | { kind: 'restricted'; sources: string[] };

/** The most restrictive of several scopes, with every cited source listed (sorted, deduplicated). */
export function narrowest(...scopes: ReadonlyArray<PurposeAccess | null | undefined>): PurposeAccess {
  const sources = [...new Set(scopes.flatMap((s) => s?.sources ?? []))].sort();
  // An unknown scope is never open.
  const restricted = scopes.some((s) => !s || s.kind !== 'all-bearers');
  return restricted ? { kind: 'restricted', sources } : { kind: 'all-bearers', sources };
}

/** Parse a stored scope; anything malformed reads as restricted (fail closed). */
export function parseAccess(v: unknown): PurposeAccess {
  const o = (v && typeof v === 'object' ? v : {}) as { kind?: unknown; sources?: unknown };
  const sources = Array.isArray(o.sources) ? o.sources.filter((s): s is string => typeof s === 'string' && s.length <= 200).slice(0, 400) : [];
  return o.kind === 'all-bearers' ? { kind: 'all-bearers', sources } : { kind: 'restricted', sources };
}

export type WithholdReason =
  | 'source-outside-dir' | 'file-missing' | 'unparseable' | 'no-record-ref' | 'no-verdict-ref'
  | 'record-not-held' | 'verdict-not-held' | 'restricted-source' | 'source-narrowed' | 'check-failed';

export interface AccessFilterDeps {
  /** The configured `projectMomentum.purposeReview.dir` (the reader's dir). */
  configuredDir: string | null;
  /** S11's dispatch folder for this agent. */
  dispatchDir: string;
  readFile: (abs: string) => string | null;
  /** The purpose record in the local replica by its hash, or null when not held. */
  recordByHash: (ref: string) => { access: unknown } | null;
  /** The verdict in the local replica by its reference, or null when not held. */
  verdictByRef: (ref: string) => { access: unknown } | null;
  /** Is this source conversation readable by every bearer-token holder right now? null = unknown (withheld). */
  sourceOpenToAllBearers: (conversationKey: string) => boolean | null;
  /** Count one withholding by reason. */
  count?: (reason: WithholdReason) => void;
}

function check(r: PurposeReviewResult, d: AccessFilterDeps, root: string): WithholdReason | null {
  const abs = path.resolve(root, r.source);
  if (!abs.startsWith(root + path.sep)) return 'source-outside-dir';
  const content = d.readFile(abs);
  if (content === null) return 'file-missing';
  let file: Record<string, unknown>;
  try { file = JSON.parse(content) as Record<string, unknown>; } catch { return 'unparseable'; } // @silent-fallback-ok: an unparseable result file is withheld (counted), never served
  if (!file || typeof file !== 'object') return 'unparseable';
  const recordRef = typeof file.recordRef === 'string' && file.recordRef ? file.recordRef : null;
  if (!recordRef) return 'no-record-ref';
  const verdictRef = typeof file.verdictRef === 'string' && file.verdictRef ? file.verdictRef : null;
  if (!verdictRef) return 'no-verdict-ref';
  const rec = d.recordByHash(recordRef);
  if (!rec) return 'record-not-held';
  const ver = d.verdictByRef(verdictRef);
  if (!ver) return 'verdict-not-held';
  const scope = narrowest(parseAccess(rec.access), parseAccess(ver.access));
  if (scope.kind !== 'all-bearers') return 'restricted-source';
  for (const s of scope.sources ?? []) if (d.sourceOpenToAllBearers(s) !== true) return 'source-narrowed';
  return null;
}

/** The review with every result whose access cannot be proved open now removed (§7). Never throws. */
export function purposeReviewAccessFilter(review: PurposeReview, d: AccessFilterDeps): PurposeReview {
  if (!d.configuredDir || path.resolve(d.configuredDir) !== path.resolve(d.dispatchDir)) return review;
  const root = path.resolve(d.configuredDir);
  const results = new Map<string, PurposeReviewResult>();
  for (const [key, r] of review.results) {
    let reason: WithholdReason | null;
    try { reason = check(r, d, root); } catch (e) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.purpose.accessFilter', primary: 'Re-check a published rating\'s source access before it is used', fallback: 'Withhold the rating', reason: `access check failed: ${safeFailureClass(e)}`, impact: 'The project shows no purpose-review rating until the check succeeds.' }, key);
      reason = 'check-failed';
    }
    if (reason) { try { d.count?.(reason); } catch { /* @silent-fallback-ok: a failing counter never serves a withheld rating */ } continue; }
    results.set(key, r);
  }
  return { ...review, results };
}
