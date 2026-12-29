/**
 * Folding wait-judgment records into a project's momentum view
 * (docs/specs/project-momentum-registry-additions.md §5.1, §5.3).
 *
 * - The latest judgment per (wait, wait revision) gives each held node a disposition.
 *   A judgment made for an older wait revision doesn't count: the project changed the wait since.
 * - A node is held while ANY open wait has it `blocks` or `couldnt-check`, or has no judgment yet.
 *   A node is released only once every wait holding it has judged it `not-blocking`.
 * - A wait ends when it blocks none of its nodes (every disposition `not-blocking`).
 * - A self-judged verdict counts only while it is unexpired; a self-judged keep expires at its
 *   `expiresAt`. A self-judged end stays provisional until the judge reviews it, but it still
 *   releases the nodes (the outage rules allowed it).
 * - The judge's later review overrides a self-judged verdict.
 */
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';
import type { HlcTimestamp } from './HybridLogicalClock.js';
import { compareHlc } from './TopicPinReplicatedStore.js';
import { validateWaitJudgmentAnswers, validateInventoryProvenance, type WaitJudgmentAnswers, type InventoryProvenance } from './ProjectMomentumRecords.js';

export type Disposition = 'blocks' | 'not-blocking' | 'couldnt-check';

export interface FoldedJudgment {
  waitId: string;
  waitRevision: string;
  dispositions: Record<string, Disposition>;
  writerRole: 'judge' | 'project-session';
  selfJudged: boolean;
  /** A judge record that settled nothing (the call failed or the answer was unusable). */
  couldNotCheck: boolean;
  /** Why it settled nothing, when the record says (for example `evidence-unreadable`). */
  couldNotCheckReason?: string | null;
  expiresAt: string | null;
  /** The judge's next recheck time for this wait, when it set one. */
  recheckAt: string | null;
  /** Ruled on the objective alone (the evidence unreadable): provisional, never counted as settled. */
  objectiveOnly?: boolean;
  evidenceFingerprint?: string;
  reviewedBoundary?: number;
  outageId: number | null;
  hlc: HlcTimestamp;
  /** Set on the standing judgment by `latestJudgments`: whether any look at this revision settled something (§4.1 `unjudged`). */
  everSettled?: boolean;
  /**
   * The judge's structured answers on this record (s12 §0): owner confirmation, the owner action, agent-fixable.
   * Read only from a record whose writer is `judge`; any other record's answers count for nothing.
   */
  answers?: WaitJudgmentAnswers;
  /** s12 §0: the held-access inventory the answer was given (judge-written records only). */
  inventory?: InventoryProvenance;
  /** s12 §3: answers the judge gave that the parser dropped as invalid ("any doubt"); judge-written records only. */
  droppedAnswers?: string[];
}

const ZERO_HLC: HlcTimestamp = { physical: 0, logical: 0, node: '' } as HlcTimestamp;
function hlcOf(e: MomentumUnionEntry): HlcTimestamp {
  const h = (e.data as { hlc?: HlcTimestamp }).hlc;
  return h && typeof h.physical === 'number' ? h : ZERO_HLC;
}

/**
 * Outage ids the server actually recorded: a `momentum-state` judge-outage record under the agent-wide key
 * with that id. A self-judged verdict counts only under one of these (§5.3), whoever replicated it.
 */
export function recordedOutageIds(entries: ReadonlyArray<MomentumUnionEntry>): Set<number> {
  const ids = new Set<number>();
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; writerRole?: string; body?: Record<string, unknown> };
    if (d.recordType !== 'momentum-state' || d.conversationKey !== 'momentum:agent' || d.writerRole !== 'server' || d.body?.kind !== 'judge-outage') continue;
    const id = Number(d.body.outageId);
    if (Number.isInteger(id) && id > 0 && (d.body.event === 'opened' || typeof d.body.openSince === 'number')) ids.add(id);
  }
  return ids;
}

/** Every valid judgment for a wait's current revision, oldest first (the raw history, for renewals and reviews). */
export function judgmentsFor(entries: ReadonlyArray<MomentumUnionEntry>, conversationKey: string, waitId: string, revision: string, now: number, outages: Set<number> = recordedOutageIds(entries)): FoldedJudgment[] {
  const out: FoldedJudgment[] = [];
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; writerRole?: string; body?: Record<string, unknown> };
    if (d.recordType !== 'wait-judgment' || d.conversationKey !== conversationKey || !d.body) continue;
    const b = d.body;
    if (b.waitId !== waitId || b.waitRevision !== revision) continue;
    const role = d.writerRole === 'judge' ? 'judge' : d.writerRole === 'project-session' ? 'project-session' : null;
    if (!role) continue;
    const selfJudged = role === 'project-session';
    const outageId = typeof b.outageId === 'number' ? b.outageId : null;
    // A self-judged verdict needs an outage the server actually recorded.
    if (selfJudged && (outageId === null || !outages.has(outageId))) continue;
    const disp = b.dispositions;
    if (!disp || typeof disp !== 'object') continue;
    const dispositions: Record<string, Disposition> = {};
    let valid = true;
    for (const [k, v] of Object.entries(disp as Record<string, unknown>)) {
      if (v === 'blocks' || v === 'not-blocking' || v === 'couldnt-check') dispositions[k] = v; else valid = false;
    }
    if (!valid) continue;
    const vals = Object.values(dispositions);
    const couldNotCheck = !selfJudged && (b.couldNotCheck !== undefined || (vals.length > 0 && vals.every((v) => v === 'couldnt-check')));
    out.push({
      waitId, waitRevision: revision, dispositions, writerRole: role, selfJudged, couldNotCheck,
      couldNotCheckReason: typeof b.couldNotCheck === 'string' ? b.couldNotCheck : null,
      expiresAt: typeof b.expiresAt === 'string' ? b.expiresAt : null,
      recheckAt: typeof b.recheckAt === 'string' ? b.recheckAt : null,
      ...(role === 'judge' && typeof b.reviewedBoundary === 'number' ? { reviewedBoundary: b.reviewedBoundary } : {}),
      ...(role === 'judge' && typeof b.evidenceFingerprint === 'string' ? { evidenceFingerprint: b.evidenceFingerprint } : {}),
      objectiveOnly: b.objectiveOnly === true && role === 'judge',
      outageId, hlc: hlcOf(e),
      ...(role === 'judge' ? judgeAnswers(b) : {}),
    });
  }
  void now;
  return out.sort((a, b) => compareHlc(a.hlc, b.hlc));
}

/**
 * The standing judgment per wait for its current revision. The newest record wins, with two rules:
 * - a judge record that settled nothing (couldn't-check) never displaces a self-judged verdict, so a failed
 *   call during or after an outage can't cancel the project's own call;
 * - an expired self-judged keep no longer stands.
 */
export function latestJudgments(entries: ReadonlyArray<MomentumUnionEntry>, conversationKey: string, currentRevision: (waitId: string) => string | null, now: number): Map<string, FoldedJudgment> {
  const outages = recordedOutageIds(entries);
  const waitIds = new Set<string>();
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; body?: Record<string, unknown> };
    if (d.recordType === 'wait-judgment' && d.conversationKey === conversationKey && typeof d.body?.waitId === 'string') waitIds.add(d.body.waitId);
  }
  const out = new Map<string, FoldedJudgment>();
  for (const waitId of waitIds) {
    const rev = currentRevision(waitId);
    if (rev === null) continue;
    let standing: FoldedJudgment | null = null;
    let settled = false;
    // Couldn't-check looks since the standing settled ruling because its evidence became unreadable.
    let unreadableSince = 0;
    for (const j of judgmentsFor(entries, conversationKey, waitId, rev, now, outages)) {
      if (!j.couldNotCheck && !j.objectiveOnly) settled = true;
      // An expired self-judged keep no longer stands, and nothing earlier comes back in its place: the wait holds (the safe side).
      if (j.selfJudged && j.expiresAt && Date.parse(j.expiresAt) <= now) { standing = null; continue; }
      // A couldn't-check never replaces a settled ruling on the same revision; it only moves the next recheck.
      // A provisional (objective-only) ruling that holds nodes lapses at the next look that still can't read the evidence
      // (unknown again); one that released them stands.
      const provisionalHold = !!standing?.objectiveOnly && Object.values(standing.dispositions).some((d) => d === 'blocks');
      // A settled ruling that holds nodes lapses after 3 looks in a row that couldn't read its evidence (the evidence was
      // removed or became private): the wait reads unknown, never covered on evidence nobody can see any more.
      const holdsSomething = !!standing && Object.values(standing.dispositions).some((d) => d === 'blocks');
      if (j.couldNotCheck && j.couldNotCheckReason === 'evidence-unreadable' && standing && !standing.couldNotCheck && holdsSomething) unreadableSince += 1;
      if (!j.couldNotCheck) unreadableSince = 0;
      const lapsed = unreadableSince >= 3;
      if (lapsed && j.couldNotCheck && standing && !standing.couldNotCheck) settled = false; // unknown again, not covered
      if (j.couldNotCheck && standing && !standing.couldNotCheck && !provisionalHold && !lapsed) { const s: FoldedJudgment = standing; if (!s.selfJudged && j.recheckAt) standing = { ...s, recheckAt: j.recheckAt }; continue; }
      standing = j;
    }
    if (standing) out.set(waitId, { ...standing, everSettled: settled });
  }
  return out;
}

/** The judge's answers on one record, with any invalid one dropped (the receive validator already refused the worst). */
function judgeAnswers(b: Record<string, unknown>): { answers?: WaitJudgmentAnswers; inventory?: InventoryProvenance; droppedAnswers?: string[] } {
  const out: { answers?: WaitJudgmentAnswers; inventory?: InventoryProvenance; droppedAnswers?: string[] } = {};
  if (b.inventory !== undefined) { try { out.inventory = validateInventoryProvenance(b.inventory); } catch { /* @silent-fallback-ok: a malformed provenance is no provenance (the card then needs a new look) */ } }
  if (Array.isArray(b.droppedAnswers)) { const d = (b.droppedAnswers as unknown[]).filter((x): x is string => typeof x === 'string' && x.length <= 40).slice(0, 8); if (d.length) out.droppedAnswers = d; }
  if (b.ownerConfirm === undefined && b.ownerAction === undefined && b.agentFixable === undefined && b.correctedAccountableParty === undefined) return out;
  const { answers } = validateWaitJudgmentAnswers(b, { lenient: true });
  if (Object.keys(answers).length) out.answers = answers;
  return out;
}

export interface WaitStanding { waitId: string; ended: boolean; blockedNodes: string[]; unjudged: boolean }

/**
 * For each wait: has it ended, and which nodes does it still hold? Then the set of held nodes.
 * A wait with no judgment yet holds all of its nodes (the conservative side).
 */
export function waitStandings(waits: ReadonlyArray<{ waitId: string; holds: string[] }>, judgments: Map<string, FoldedJudgment>, uncoveredUntilJudged: ReadonlyMap<string, ReadonlySet<string>> = new Map()): { standings: WaitStanding[]; heldNodes: Set<string> } {
  const heldNodes = new Set<string>();
  const standings: WaitStanding[] = [];
  for (const w of waits) {
    const j = judgments.get(w.waitId);
    // §4.1: a wait filed again unchanged after the judge released a node covers that node only once it is judged again.
    const unc = j ? undefined : uncoveredUntilJudged.get(w.waitId);
    const blocked = w.holds.filter((n) => (unc ? !unc.has(n) : !j || j.dispositions[n] !== 'not-blocking'));
    const ended = !!j && blocked.length === 0;
    for (const n of blocked) heldNodes.add(n);
    // §4.1: a wait whose every look so far came back couldn't-check is still unjudged (it reads like unknown, never all-held).
    standings.push({ waitId: w.waitId, ended, blockedNodes: blocked, unjudged: !j || j.everSettled === false });
  }
  return { standings, heldNodes };
}
