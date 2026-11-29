/**
 * Project Momentum S11: dated deliverables are Momentum nodes (docs/specs/project-momentum-s11-purpose-review.md §8
 * "Dated deliverables are Momentum nodes", "Re-asks", F4; cases 12, 64, 65, 66).
 *
 * A `purpose-deliverable` the verdict call proposed is confirmed only by a milestone-node revision the project session
 * writes carrying its `purposeDeliverableId`, with a target no later than the proposed date, or a later target with a
 * reason (the node's forecast is the session's stated reason for its date). A chat reply never confirms. A confirmed
 * deliverable is done only through its node's own done judgment, and a missed date is that node past its target, which
 * Momentum already tracks. An unconfirmed deliverable is re-asked through the brief path with a doubling gap; after 3
 * unanswered re-asks it goes to Momentum's stall path, unless a judge-ruled real wait covers the session's silence.
 * In observe mode nothing enters the stall path: a hand-over is recorded as one that would have happened.
 */
import { foldProjectMomentum, type MomentumUnionEntry } from './ProjectMomentumFold.js';
import { reaskDecision } from './PurposeBrief.js';
import type { PurposeExtension, PurposePassContext, PurposeProjectResult } from './PurposeReviewService.js';

export interface ProposedDeliverable { deliverableId: string; conversationKey: string; what: string; proposedDate: string; at: number; closed: boolean }

export type DeliverableState = 'unconfirmed' | 'open' | 're-dated' | 'done' | 'closed';

const ymd = (iso: string) => (typeof iso === 'string' ? iso.slice(0, 10) : '');

/** The proposed deliverables for a project, newest record per id (a later `state: closed` record closes it). */
export function proposedDeliverables(entries: ReadonlyArray<MomentumUnionEntry>, key: string): ProposedDeliverable[] {
  const by = new Map<string, ProposedDeliverable>();
  for (const e of entries) {
    if (e.data.recordType !== 'purpose-deliverable' || e.data.conversationKey !== key) continue;
    const b = e.data.body as Record<string, unknown>;
    if (!b || typeof b.deliverableId !== 'string' || typeof b.proposedDate !== 'string') continue;
    const at = Number(b.at);
    const prev = by.get(b.deliverableId);
    if (prev && prev.at > at) continue;
    by.set(b.deliverableId, { deliverableId: b.deliverableId, conversationKey: key, what: String(b.what ?? ''), proposedDate: b.proposedDate, at, closed: b.state === 'closed' || prev?.closed === true });
  }
  return [...by.values()].sort((a, b) => a.proposedDate.localeCompare(b.proposedDate) || a.at - b.at);
}

/**
 * Is a deliverable confirmed? Only by the project session's newest node revision carrying its purposeDeliverableId:
 * a target no later than the proposed date confirms; a later target confirms as re-dated only with a reason.
 */
export function confirmedDeliverable(entries: ReadonlyArray<MomentumUnionEntry>, key: string, deliverableId: string):
  { confirmed: true; nodeId: string; target: string; redated: boolean; reason: string | null } | { confirmed: false } {
  const proposed = proposedDeliverables(entries, key).find((p) => p.deliverableId === deliverableId);
  if (!proposed) return { confirmed: false };
  const view = foldProjectMomentum(key, entries);
  const node = view.nodes.find((n) => (n as { purposeDeliverableId?: string }).purposeDeliverableId === deliverableId);
  if (!node) return { confirmed: false };
  const target = ymd(node.target);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(target)) return { confirmed: false };
  if (target <= proposed.proposedDate) return { confirmed: true, nodeId: node.nodeId, target, redated: false, reason: null };
  const reason = typeof node.forecast === 'string' && node.forecast.trim() ? node.forecast.trim().slice(0, 300) : null;
  return reason ? { confirmed: true, nodeId: node.nodeId, target, redated: true, reason } : { confirmed: false };
}

/** A deliverable's state: closed deliberately, done through its node's done judgment, re-dated, open, or unconfirmed. */
export function deliverableState(entries: ReadonlyArray<MomentumUnionEntry>, key: string, deliverableId: string): DeliverableState {
  const p = proposedDeliverables(entries, key).find((x) => x.deliverableId === deliverableId);
  if (!p) return 'unconfirmed';
  if (p.closed) return 'closed';
  const c = confirmedDeliverable(entries, key, deliverableId);
  if (!c.confirmed) return 'unconfirmed';
  const node = foldProjectMomentum(key, entries).nodes.find((n) => n.nodeId === c.nodeId);
  if (node?.status === 'done') return 'done';
  return c.redated ? 're-dated' : 'open';
}

/**
 * The result file's `nextDeliverable` (§7): the earliest open confirmed deliverable with its YYYY-MM-DD target; else
 * the earliest proposed one with date null, so the reader never reports a missed date for a step nobody committed to.
 */
export function nextDeliverableFor(entries: ReadonlyArray<MomentumUnionEntry>, key: string, todayYmd: string): { what: string; date: string | null } | null {
  void todayYmd; // a past-due confirmed target is still the next deliverable: the reader reports it missed by comparing dates
  const props = proposedDeliverables(entries, key).filter((p) => !p.closed);
  const confirmed = props.map((p) => ({ p, st: deliverableState(entries, key, p.deliverableId), c: confirmedDeliverable(entries, key, p.deliverableId) }))
    .filter((x) => (x.st === 'open' || x.st === 're-dated') && x.c.confirmed)
    .map((x) => ({ what: x.p.what, date: (x.c as { target: string }).target }))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (confirmed.length) return confirmed[0];
  const unconfirmed = props.filter((p) => deliverableState(entries, key, p.deliverableId) === 'unconfirmed');
  return unconfirmed.length ? { what: unconfirmed[0].what, date: null } : null;
}

/** A judge-ruled real wait covers the session's silence: an open, project-filed wait the judge ruled still blocking. */
export function realWaitCovers(entries: ReadonlyArray<MomentumUnionEntry>, key: string, now: number): boolean {
  const view = foldProjectMomentum(key, entries, now);
  return view.waits.some((w) => !w.synthetic && !w.standing.ended && !w.standing.unjudged && w.standing.blockedNodes.length > 0);
}

/** Re-ask history for one deliverable, from its `purpose-outcome` records. */
export function reaskHistory(entries: ReadonlyArray<MomentumUnionEntry>, key: string, deliverableId: string): { asks: number; lastAskAt: number | null; settled: string | null } {
  let asks = 0; let last: number | null = null; let settled: string | null = null;
  for (const e of entries) {
    if (e.data.recordType !== 'purpose-outcome' || e.data.conversationKey !== key) continue;
    const b = e.data.body as Record<string, unknown>;
    if (typeof b?.subjectRef !== 'string' || !b.subjectRef.startsWith(`reask/${deliverableId}/`)) continue;
    if (b.outcome === 'reask-sent' || b.outcome === 'reask-suppressed-observe') { asks++; last = Math.max(last ?? 0, Number(b.at)); }
    if (b.outcome === 'handed-to-stall' || b.outcome === 'would-hand-to-stall' || b.outcome === 'held-blocked') settled = String(b.outcome);
  }
  return { asks, lastAskAt: last, settled };
}

export interface DeliverableReaskDeps {
  /** Dispatch mode only: send the re-ask through the brief path (§8). */
  reask: (key: string, deliverableId: string, slotId: string) => Promise<{ state: string }>;
  /** Dispatch mode only: hand the project to Momentum's stall path for this deliverable. */
  handToStall: (key: string, deliverableId: string) => void;
  /** The base re-ask gap (doubles each time). Default one day: re-asks go out at most once a daily review. */
  baseGapMs?: number;
}

export type ReaskAction = 'ask' | 'wait' | 'hand-to-stall' | 'held-blocked';

/**
 * Plan the re-ask action for one unconfirmed deliverable. Exported for the replay. A settled hand-over (or a hold that
 * still stands) is not repeated; a hold ends when the wait does, and the hand-over then follows if still silent.
 */
export function planReask(entries: ReadonlyArray<MomentumUnionEntry>, key: string, deliverableId: string, now: number, baseGapMs: number): ReaskAction | 'settled' {
  const h = reaskHistory(entries, key, deliverableId);
  const covered = realWaitCovers(entries, key, now);
  if (h.settled === 'handed-to-stall' || h.settled === 'would-hand-to-stall') return 'settled';
  if (h.settled === 'held-blocked' && covered) return 'settled';
  return reaskDecision(h.asks, h.lastAskAt, now, baseGapMs, covered);
}

/** The re-ask pass extension (daily slots, after each project's verdict). */
export function createDeliverableReasks(d: DeliverableReaskDeps): PurposeExtension {
  const gap = d.baseGapMs ?? 20 * 3_600_000;
  const outcome = (ctx: PurposePassContext, key: string, id: string, slotId: string, what: string) =>
    ctx.write({ type: 'purpose-outcome', conversationKey: key, keyParts: ['reask', id, slotId, what], body: { subjectType: 'brief', subjectRef: `reask/${id}/${slotId}`.slice(0, 200), leaseEpoch: ctx.epoch, outcome: what, at: ctx.now } });
  return {
    name: 'deliverable-reasks',
    async afterProject(ctx: PurposePassContext, r: PurposeProjectResult) {
      if (r.slot.kind !== 'daily') return;
      for (const p of proposedDeliverables(ctx.entries, r.key)) {
        if (p.closed || deliverableState(ctx.entries, r.key, p.deliverableId) !== 'unconfirmed') continue;
        if (p.at >= ctx.now) continue; // proposed in this very slot: the brief carries it; re-asks start next time
        const act = planReask(ctx.entries, r.key, p.deliverableId, ctx.now, gap);
        if (act === 'wait' || act === 'settled') continue;
        if (act === 'ask') {
          if (ctx.mode === 'dispatch') { await d.reask(r.key, p.deliverableId, r.slot.slotId); outcome(ctx, r.key, p.deliverableId, r.slot.slotId, 'reask-sent'); }
          else outcome(ctx, r.key, p.deliverableId, r.slot.slotId, 'reask-suppressed-observe');
          continue;
        }
        if (act === 'held-blocked') { outcome(ctx, r.key, p.deliverableId, r.slot.slotId, 'held-blocked'); continue; }
        // hand-to-stall: observe mode only records that it would have happened (§8, F19).
        if (ctx.mode === 'dispatch') { d.handToStall(r.key, p.deliverableId); outcome(ctx, r.key, p.deliverableId, r.slot.slotId, 'handed-to-stall'); }
        else outcome(ctx, r.key, p.deliverableId, r.slot.slotId, 'would-hand-to-stall');
      }
    },
  };
}
