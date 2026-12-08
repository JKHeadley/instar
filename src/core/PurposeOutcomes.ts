/**
 * Project Momentum S11: accuracy over time (docs/specs/project-momentum-s11-purpose-review.md §10 "Accuracy over time").
 *
 * Every verdict, brief and upstream judgment keeps its outcome in a `purpose-outcome` record: whether the owner later
 * corrected (or explicitly confirmed) a verdict, whether a project confirmed and met the deliverable after a brief, and,
 * when an owner correction shows an upstream judgment was wrong (a message wrongly left out of a record, a quote that lost
 * a qualification), that judgment too. Each graded outcome is forwarded to the LLM decision-quality meter through an
 * injected seam. Signal only: an outcome never changes a verdict, a rating or a send.
 */
import { safeFailureClass } from './safeErrorDetail.js';
import type { PurposeExtension, PurposePassContext } from './PurposeReviewService.js';
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';

export const DP_PURPOSE_REVIEW = 'momentum-purpose-review';

export interface OwnerCorrection {
  /** The verdict's slot the owner corrected or assessed. */
  verdictSlotId: string;
  at: number;
  /** true: he said the verdict was right; false: he corrected it. */
  agreed: boolean;
  /** When the correction shows an upstream judgment was wrong. */
  upstream?: { kind: 'message-left-out' | 'quote-lost-qualification'; ref: string } | null;
}

export interface OutcomeDeps {
  /** The owner's explicit verdict assessments and corrections for a project since a time (from his verified messages). */
  ownerCorrections: (conversationKey: string, sinceMs: number) => OwnerCorrection[];
  /** After a brief: did the project confirm and meet its deliverable? 'open' until it settles. */
  deliverableAfterBrief: (conversationKey: string, briefId: string) => 'met' | 'missed' | 'open';
  /**
   * The LLM decision-quality meter's grade seam (wire to featureEvidence.record(featureId, { kind: 'outcome', outcome,
   * gradesEventId }) in src/monitoring/FeatureEvidenceLog.ts, the outcome rows the meter reads).
   */
  grade: (g: { decisionPoint: string; subjectRef: string; outcome: 'right' | 'wrong' | 'unknown' }) => void;
  /** How far back corrections are looked for (default 14 days). */
  lookbackMs?: number;
}

const bodiesOf = (entries: ReadonlyArray<MomentumUnionEntry>, type: string) => entries.filter((e) => e.data.recordType === type).map((e) => (e.data.body ?? {}) as Record<string, unknown>);
const verdictRef = (slotId: string, key: string) => `${slotId}:${key}`;

/** The outcome records already written, as `subjectType|subjectRef|outcome` (idempotency across ticks and lease moves). */
function written(entries: ReadonlyArray<MomentumUnionEntry>): Set<string> {
  return new Set(bodiesOf(entries, 'purpose-outcome').map((b) => `${String(b.subjectType)}|${String(b.subjectRef)}|${String(b.outcome)}`));
}

/** Grade the newest outcomes and write each once. Returns how many were written. */
export function gradeOutcomes(ctx: PurposePassContext, d: OutcomeDeps): number {
  const have = written(ctx.entries);
  const since = ctx.now - (d.lookbackMs ?? 14 * 86_400_000);
  let n = 0;
  const put = (key: string, subjectType: 'verdict' | 'brief' | 'upstream', subjectRef: string, outcome: string, assessed: boolean | null, grade: 'right' | 'wrong' | 'unknown' | null) => {
    const sig = `${subjectType}|${subjectRef}|${outcome}`;
    if (have.has(sig)) return;
    have.add(sig);
    ctx.write({ type: 'purpose-outcome', conversationKey: key, keyParts: [subjectType, subjectRef, outcome], body: { subjectType, subjectRef: subjectRef.slice(0, 200), leaseEpoch: ctx.epoch, outcome: outcome.slice(0, 80), ...(assessed === null ? {} : { assessed }), at: ctx.now } });
    n++;
    if (grade) {
      try { d.grade({ decisionPoint: DP_PURPOSE_REVIEW, subjectRef, outcome: grade }); } catch (e) {
        momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.outcomeGrade', primary: 'Forward a graded purpose-review outcome to the decision-quality meter', fallback: 'Keep the purpose-outcome record only', reason: safeFailureClass(e), impact: 'The meter misses this one graded outcome; the record stays in the journal.' }, subjectRef);
      }
    }
  };
  const verdictKeys = new Set(bodiesOf(ctx.entries, 'purpose-verdict').filter((v) => v.verdict !== 'couldnt-check').map((v) => verdictRef(String(v.slotId), String(v.conversationKey))));
  const projectKeys = new Set(bodiesOf(ctx.entries, 'purpose-verdict').map((v) => String(v.conversationKey)));
  for (const key of projectKeys) {
    let corrections: OwnerCorrection[] = [];
    try { corrections = d.ownerCorrections(key, since); } catch { corrections = []; } // @silent-fallback-ok: unreadable corrections leave the verdicts unassessed (counted unknown), never graded right
    for (const c of corrections) {
      const ref = verdictRef(c.verdictSlotId, key);
      if (!verdictKeys.has(ref)) continue;
      put(key, 'verdict', ref, c.agreed ? 'confirmed-by-owner' : 'corrected-by-owner', true, c.agreed ? 'right' : 'wrong');
      if (!c.agreed && c.upstream) put(key, 'upstream', `${c.upstream.kind}:${c.upstream.ref}`.slice(0, 200), `upstream-wrong-${c.upstream.kind}`, true, 'wrong');
    }
  }
  for (const b of bodiesOf(ctx.entries, 'purpose-brief')) {
    const key = String(b.conversationKey); const id = String(b.briefId);
    if (b.state === 'not-sent-observe' || b.state === 'couldnt-send' || b.state === 'superseded') continue;
    let r: 'met' | 'missed' | 'open' = 'open';
    try { r = d.deliverableAfterBrief(key, id); } catch { r = 'open'; } // @silent-fallback-ok: an unreadable deliverable stays open and is graded later, never as met
    if (r === 'open') continue;
    // An association, never proof that the brief caused delivery (§10): graded unknown for the meter.
    put(key, 'brief', id, r === 'met' ? 'delivery-followed-brief' : 'no-delivery-after-brief', null, 'unknown');
  }
  return n;
}

/** The onTick extension: grade outcomes once per pass. */
export function outcomesExtension(d: OutcomeDeps): PurposeExtension {
  return { name: 'outcomes', onTick: (ctx) => { gradeOutcomes(ctx, d); } };
}

export interface AccuracySummary {
  /** Verdicts with a value (couldn't-check excluded). */
  total: number;
  /** Verdicts the owner explicitly assessed. */
  assessed: number;
  corrected: number;
  /** Total minus assessed: counted unknown, never as right. */
  unknown: number;
  briefsSettled: number;
  briefsFollowedByDelivery: number;
}

/** The owner document's accuracy lines (§10), optionally for some projects only. */
export function accuracySummary(entries: ReadonlyArray<MomentumUnionEntry>, keys?: ReadonlySet<string>): AccuracySummary {
  const inScope = (k: unknown) => !keys || keys.has(String(k));
  const verdicts = bodiesOf(entries, 'purpose-verdict').filter((v) => v.verdict !== 'couldnt-check' && inScope(v.conversationKey));
  const refs = new Set(verdicts.map((v) => verdictRef(String(v.slotId), String(v.conversationKey))));
  const outcomes = entries.filter((e) => e.data.recordType === 'purpose-outcome' && inScope(e.data.conversationKey)).map((e) => (e.data.body ?? {}) as Record<string, unknown>);
  const vo = outcomes.filter((o) => o.subjectType === 'verdict' && refs.has(String(o.subjectRef)));
  const assessedRefs = new Set(vo.map((o) => String(o.subjectRef)));
  const corrected = new Set(vo.filter((o) => o.outcome === 'corrected-by-owner').map((o) => String(o.subjectRef))).size;
  const bo = outcomes.filter((o) => o.subjectType === 'brief');
  return {
    total: refs.size, assessed: assessedRefs.size, corrected, unknown: refs.size - assessedRefs.size,
    briefsSettled: bo.length, briefsFollowedByDelivery: bo.filter((o) => o.outcome === 'delivery-followed-brief').length,
  };
}
