/**
 * The rules for a project judging itself while the judge is unreachable
 * (docs/specs/project-momentum-registry-additions.md §5.3), and the tripwire (§10).
 *
 * Pure functions. The route that accepts a self-judged verdict calls these and refuses anything
 * they refuse. Nothing here calls a model.
 */
import type { MomentumOutageRecorder } from './MomentumOutageRecorder.js';
import { MOMENTUM_AGENT_KEY } from './ProjectMomentumRecords.js';
import { recordedOutageIds } from './MomentumJudgmentFold.js';

export interface SelfJudgedWaitRequest { waitId: string; verdict: 'keep' | 'end'; previousRecheckAt: string | null; renewal: boolean }
export interface SelfJudgedDoneRequest {
  node: { nodeId: string; parentId: string | null; checkAccepted: boolean; acceptanceHash: string; doneItemOwnerConfirms: boolean };
  /** Server- or origin-runner-written check results for this node. */
  checkResults: Array<{ acceptanceHash: string; passed: boolean; writerRole: string; artifactHash: string | null; physical?: number }>;
  /** When the judge accepted the check (ms), or null. */
  acceptedAt: number | null;
}

export type SelfJudgeDecision = { allowed: true; outageId: number; expiresAt?: string } | { allowed: false; why: string };

export function decideSelfJudgedWait(req: SelfJudgedWaitRequest, outage: MomentumOutageRecorder, now: number, waitCheckIntervalMs: number): SelfJudgeDecision {
  const s = outage.selfJudge(now);
  if (!s.allowed || s.outageId === null) return { allowed: false, why: s.why };
  if (req.verdict === 'end') return { allowed: true, outageId: s.outageId };
  if (req.renewal && !s.renewKeeps) return { allowed: false, why: s.why };
  // A self-judged keep lasts no longer than the previous recheckAt; for a never-judged wait, one interval.
  const prev = req.previousRecheckAt ? Date.parse(req.previousRecheckAt) : NaN;
  const expires = Number.isFinite(prev) && prev > now ? prev : now + waitCheckIntervalMs;
  return { allowed: true, outageId: s.outageId, expiresAt: new Date(expires).toISOString() };
}

export function decideSelfJudgedDone(req: SelfJudgedDoneRequest, outage: MomentumOutageRecorder, now: number): SelfJudgeDecision {
  const s = outage.selfJudge(now);
  if (!s.allowed || s.outageId === null) return { allowed: false, why: s.why };
  if (!s.dones) return { allowed: false, why: s.why };
  const snap = outage.snapshot();
  if (req.node.parentId === null) return { allowed: false, why: 'root-never-self-judged' };
  if (req.node.doneItemOwnerConfirms) return { allowed: false, why: 'owner-confirms-only-through-owner' };
  if (!req.node.checkAccepted || req.acceptedAt === null) return { allowed: false, why: 'check-not-accepted' };
  if (snap.openSince !== null && req.acceptedAt >= snap.openSince) return { allowed: false, why: 'check-accepted-during-outage' };
  // Only the newest server-written result for this revision counts: an older pass never outweighs a newer failure.
  const results = req.checkResults.filter((c) => c.acceptanceHash === req.node.acceptanceHash && (c.writerRole === 'server' || c.writerRole === 'origin-runner'));
  const newest = results.reduce<typeof results[number] | null>((a, c) => (!a || (c.physical ?? 0) > (a.physical ?? 0) ? c : a), null);
  const passing = !!newest && newest.passed && !!newest.artifactHash;
  if (!passing) return { allowed: false, why: 'no-passing-server-check-result' };
  return { allowed: true, outageId: s.outageId };
}

/**
 * Tripwire (§10). Over the last 7 days, compare the judge's later reviews with the self-judged verdicts,
 * and count reopened done nodes. Tighten-only: once tripped, a judgment type stays on its fixed default
 * until a maturation review clears it (`clearedAt` after the trip).
 */
export interface TripwireInput {
  reviews: Array<{ type: 'wait' | 'done'; at: number; agreed: boolean }>;
  dones: Array<{ at: number; reopened: boolean }>;
  replayReopenRate: number;
  previousTrip: { wait: number | null; done: number | null };
  clearedAt: { wait: number | null; done: number | null };
  now: number;
}

export interface TripwireState { wait: { tripped: boolean; since: number | null; why: string | null }; done: { tripped: boolean; since: number | null; why: string | null } }

const WEEK = 7 * 86_400_000;
const DISAGREE_LIMIT = 0.2;
const MIN_REVIEWS = 1; // the spec sets no minimum; tripping on thin evidence is the conservative side

export function evaluateTripwire(i: TripwireInput): TripwireState {
  const recent = (at: number) => i.now - at <= WEEK;
  const one = (type: 'wait' | 'done') => {
    const prev = i.previousTrip[type];
    const cleared = i.clearedAt[type];
    if (prev !== null && (cleared === null || cleared < prev)) return { tripped: true, since: prev, why: 'held-until-maturation-review' };
    const after = (at: number) => cleared === null || at > cleared; // evidence from before a maturation review's clearance never re-trips it
    const rs = i.reviews.filter((r) => r.type === type && recent(r.at) && after(r.at));
    if (rs.length >= MIN_REVIEWS) {
      const disagree = rs.filter((r) => !r.agreed).length / rs.length;
      if (disagree > DISAGREE_LIMIT) return { tripped: true, since: i.now, why: `review-disagreement ${(disagree * 100).toFixed(0)}% over ${rs.length}` };
    }
    if (type === 'done') {
      const ds = i.dones.filter((d) => recent(d.at) && after(d.at));
      if (ds.length > 0) {
        const rate = ds.filter((d) => d.reopened).length / ds.length;
        // With a replay rate of 0, a single reopen trips it.
        if (rate > i.replayReopenRate) return { tripped: true, since: i.now, why: `reopen-rate ${(rate * 100).toFixed(0)}% above replay ${(i.replayReopenRate * 100).toFixed(0)}%` };
      }
    }
    return { tripped: false, since: null, why: null };
  };
  return { wait: one('wait'), done: one('done') };
}

/**
 * Plan one self-judged verdict a project session posts while the judge is unreachable (§5.3).
 * Returns the record to write (type, key parts, body), or a refusal reason. The route stamps
 * writerRole `project-session`; the fold counts the record only because it carries `outageId`.
 */
export type SelfJudgmentRequest = { kind: 'wait'; waitId: string; verdict: 'keep' | 'end' } | { kind: 'done'; nodeId: string };

export interface SelfJudgmentView {
  waits: Array<{ waitId: string; revision: string; holds: string[] }>;
  nodes: Array<{ nodeId: string; parentId: string | null; checkAccepted: boolean; checkAcceptedAt: number | null; acceptanceHash: string; doneItemId?: string; check?: { type: string } }>;
}

export type SelfJudgmentPlan =
  | { ok: true; type: 'wait-judgment' | 'done-judgment'; keyParts: string[]; body: Record<string, unknown> }
  | { ok: false; why: string };

export function parseSelfJudgmentRequest(raw: unknown): SelfJudgmentRequest | null {
  const o = raw as Record<string, unknown> | null;
  if (!o || typeof o !== 'object') return null;
  const id = (v: unknown) => typeof v === 'string' && /^[A-Za-z0-9_.:-]{1,80}$/.test(v);
  if (o.kind === 'wait' && id(o.waitId) && (o.verdict === 'keep' || o.verdict === 'end')) return { kind: 'wait', waitId: o.waitId as string, verdict: o.verdict };
  if (o.kind === 'done' && id(o.nodeId)) return { kind: 'done', nodeId: o.nodeId as string };
  return null;
}

export function planSelfJudgment(args: {
  view: SelfJudgmentView;
  req: SelfJudgmentRequest;
  outage: MomentumOutageRecorder;
  now: number;
  waitCheckIntervalMs: number;
  /** The previous recheckAt the judge set for this wait, if any, and whether a self-judged keep already exists for this revision. */
  previous: (waitId: string) => { recheckAt: string | null; selfKeepExists: boolean };
  checkResults: (nodeId: string) => SelfJudgedDoneRequest['checkResults'];
  ownerConfirmsItem: (doneItemId: string | undefined) => boolean;
}): SelfJudgmentPlan {
  const { req, view, now } = args;
  if (req.kind === 'wait') {
    const w = view.waits.find((x) => x.waitId === req.waitId);
    if (!w) return { ok: false, why: 'unknown-wait' };
    const prev = args.previous(w.waitId);
    const d = decideSelfJudgedWait({ waitId: w.waitId, verdict: req.verdict, previousRecheckAt: prev.recheckAt, renewal: req.verdict === 'keep' && prev.selfKeepExists }, args.outage, now, args.waitCheckIntervalMs);
    if (!d.allowed) return { ok: false, why: d.why };
    const disposition = req.verdict === 'end' ? 'not-blocking' : 'blocks';
    return {
      ok: true, type: 'wait-judgment', keyParts: [w.waitId, w.revision, 'self', String(now)],
      body: { waitId: w.waitId, waitRevision: w.revision, dispositions: Object.fromEntries(w.holds.map((n) => [n, disposition])), selfJudged: true, outageId: d.outageId, ...(d.expiresAt ? { expiresAt: d.expiresAt } : {}), provisional: true },
    };
  }
  const n = view.nodes.find((x) => x.nodeId === req.nodeId);
  if (!n) return { ok: false, why: 'unknown-node' };
  // Publication alone never supported self-judgment. Keep requiring the independent decision.
  if (n.check?.type === 'doc-published') return { ok: false, why: 'publication-only-through-judge' };
  // Its number is read again right before the judge rules; a stored pass alone may have run out.
  if (n.check?.type === 'metric-reached') return { ok: false, why: 'measured-only-through-judge' };
  const d = decideSelfJudgedDone({
    node: { nodeId: n.nodeId, parentId: n.parentId, checkAccepted: n.checkAccepted, acceptanceHash: n.acceptanceHash, doneItemOwnerConfirms: args.ownerConfirmsItem(n.doneItemId) },
    checkResults: args.checkResults(n.nodeId),
    acceptedAt: n.checkAcceptedAt,
  }, args.outage, now);
  if (!d.allowed) return { ok: false, why: d.why };
  return { ok: true, type: 'done-judgment', keyParts: [n.nodeId, n.acceptanceHash, 'self', String(now)], body: { kind: 'done', nodeId: n.nodeId, acceptanceHash: n.acceptanceHash, verdict: 'done', selfJudged: true, provisional: true, outageId: d.outageId } };
}

/**
 * Tripwire inputs read from the union (§10): the judge's later rulings on self-judged verdicts.
 * - A wait review: a judge wait-judgment for the same wait revision after a self-judged one; agreed when
 *   every node got the same disposition.
 * - A done review: a judge done ruling for the same node and acceptance hash after a self-judged done;
 *   a not-done ruling is a disagreement and a reopened node.
 * - previousTrip: the earliest recorded trip per type (a `momentum-state` record of kind `tripwire` under the
 *   agent-wide key), so a trip holds until the maturation review clears it, even after the week window passes.
 */
export function tripwireInputsFromUnion(entries: ReadonlyArray<{ data: Record<string, unknown> }>, now: number): Omit<TripwireInput, 'replayReopenRate' | 'clearedAt' | 'now'> {
  void now;
  type R = { recordType?: string; writerRole?: string; conversationKey?: string; body?: Record<string, unknown>; hlc?: { physical?: number } };
  const rows = entries.map((e) => e.data as R);
  const at = (r: R) => r.hlc?.physical ?? 0;
  const reviews: TripwireInput['reviews'] = [];
  const dones: TripwireInput['dones'] = [];
  // Only self-judged records under a recorded outage, the same rule the folds apply.
  const outages = recordedOutageIds(entries as never);
  const underOutage = (r: R) => typeof r.body?.outageId === 'number' && outages.has(r.body.outageId as number);
  const selfWaits = rows.filter((r) => r.recordType === 'wait-judgment' && r.writerRole === 'project-session' && underOutage(r));
  for (const s of selfWaits) {
    const settled = (r: R) => r.body?.couldNotCheck === undefined && !Object.values((r.body?.dispositions ?? {}) as Record<string, unknown>).every((v) => v === 'couldnt-check');
    const next = rows.filter((r) => r.recordType === 'wait-judgment' && r.writerRole === 'judge' && settled(r) && r.conversationKey === s.conversationKey && r.body?.waitId === s.body?.waitId && r.body?.waitRevision === s.body?.waitRevision && at(r) > at(s)).sort((a, b) => at(a) - at(b))[0];
    if (!next) continue;
    reviews.push({ type: 'wait', at: at(next), agreed: JSON.stringify(next.body?.dispositions ?? {}) === JSON.stringify(s.body?.dispositions ?? {}) });
  }
  const selfDones = rows.filter((r) => r.recordType === 'done-judgment' && r.writerRole === 'project-session' && r.body?.kind === 'done' && r.body?.verdict === 'done' && underOutage(r));
  for (const s of selfDones) {
    const next = rows.filter((r) => r.recordType === 'done-judgment' && r.writerRole === 'judge' && r.body?.kind === 'done' && (r.body?.verdict === 'done' || r.body?.verdict === 'not-done') && r.conversationKey === s.conversationKey && r.body?.nodeId === s.body?.nodeId && r.body?.acceptanceHash === s.body?.acceptanceHash && at(r) > at(s)).sort((a, b) => at(a) - at(b))[0];
    if (!next) continue;
    const agreed = next.body?.verdict === 'done';
    reviews.push({ type: 'done', at: at(next), agreed });
    dones.push({ at: at(next), reopened: !agreed });
  }
  const previousTrip: TripwireInput['previousTrip'] = { wait: null, done: null };
  for (const r of rows) {
    if (r.recordType !== 'momentum-state' || r.conversationKey !== MOMENTUM_AGENT_KEY || r.body?.kind !== 'tripwire') continue;
    const t = r.body.judgmentType === 'wait' || r.body.judgmentType === 'done' ? r.body.judgmentType : null;
    if (!t) continue;
    const when = at(r);
    previousTrip[t] = previousTrip[t] === null ? when : Math.min(previousTrip[t] as number, when);
  }
  return { reviews, dones, previousTrip };
}
