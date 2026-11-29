/**
 * Project Momentum fold (docs/specs/project-momentum-registry-additions.md §1, §3, §4.3).
 *
 * Pure function: momentum journal entries from the whole union go in, and per-project
 * state comes out. It is deterministic on every replica. It decides nothing and wakes
 * nothing. Later slices hang the judge, the wait-check service and stall wakes off it.
 */
import type { HlcTimestamp } from './HybridLogicalClock.js';
import { compareHlc } from './TopicPinReplicatedStore.js';
import {
  validateNodeRevision,
  validateWait,
  acceptanceHash,
  type MilestoneNodeRevision,
  type MomentumWait,
  type MomentumRecordType,
} from './ProjectMomentumRecords.js';
import { latestJudgments, waitStandings, recordedOutageIds, type WaitStanding } from './MomentumJudgmentFold.js';

export interface MomentumUnionEntry { data: Record<string, unknown>; origin: string }

export type DerivedNodeStatus = 'planned' | 'active' | 'done' | 'dropped';

export interface FoldedNode extends Omit<MilestoneNodeRevision, 'status'> {
  status: DerivedNodeStatus;
  revisionHlc: HlcTimestamp;
  acceptanceHash: string;
  /** True when a judge acceptance record names this node's current acceptance hash. */
  checkAccepted: boolean;
  /** When that acceptance was recorded (HLC physical ms), or null. */
  checkAcceptedAt: number | null;
  /** Done only by the project's own verdict under a recorded outage (§5.3): it frees this project's dependents but not the root or other projects, until the judge reviews it. */
  doneProvisional: boolean;
  /** True when every dependsOn target in this tree is done (cross-project edges are evaluated later, as waits). */
  dependenciesMet: boolean;
  /** Nodes caught in a dependency cycle are not runnable until a session repairs it (§1 Bounds). */
  inCycle: boolean;
  /** Held by an open wait: some wait holding it has not judged it not-blocking (or has no judgment yet). */
  heldByWait: boolean;
  runnable: boolean;
}

/** `revision` identifies this wait revision; a judgment counts only for the revision it judged. */
export interface FoldedWait extends MomentumWait { hlc: HlcTimestamp; revision: string; standing: Omit<WaitStanding, 'waitId'> }

export interface ProjectMomentumView {
  conversationKey: string;
  nodes: FoldedNode[];
  waits: FoldedWait[];
  /** Node ids caught in dependency cycles. */
  cycleNodes: string[];
  /** Root node ids (parentId null). */
  roots: string[];
}

function hlcOf(d: Record<string, unknown>): HlcTimestamp | null {
  const h = d.hlc as HlcTimestamp | undefined;
  return h && typeof h === 'object' && typeof (h as { physical?: unknown }).physical === 'number' ? h : null;
}

function typed(entries: ReadonlyArray<MomentumUnionEntry>, type: MomentumRecordType, key: string) {
  return entries.filter((e) => e.data.recordType === type && e.data.conversationKey === key);
}

/** Highest-HLC body per logical id (node id or wait id) among records of one type. */
function latestById<T>(rows: ReadonlyArray<MomentumUnionEntry>, idOf: (body: Record<string, unknown>) => string | null, parse: (body: unknown) => T): Map<string, { value: T; hlc: HlcTimestamp }> {
  const out = new Map<string, { value: T; hlc: HlcTimestamp }>();
  for (const r of rows) {
    const hlc = hlcOf(r.data);
    const body = r.data.body as Record<string, unknown> | undefined;
    if (!hlc || !body) continue;
    const id = idOf(body);
    if (!id) continue;
    let value: T;
    try { value = parse(body); } catch { continue; } // a malformed replica never wins
    const cur = out.get(id);
    if (!cur || compareHlc(hlc, cur.hlc) > 0) out.set(id, { value, hlc });
  }
  return out;
}

/** Nodes on a dependency cycle within one tree (Tarjan SCCs of size > 1, plus self-loops). */
export function cycleMembers(edges: ReadonlyMap<string, ReadonlyArray<string>>): Set<string> {
  const index = new Map<string, number>(); const low = new Map<string, number>();
  const stack: string[] = []; const on = new Set<string>(); const inCycle = new Set<string>();
  let i = 0;
  const visit = (v: string) => {
    index.set(v, i); low.set(v, i); i++; stack.push(v); on.add(v);
    for (const w of edges.get(v) ?? []) {
      if (!edges.has(w)) continue; // an edge to another project, or to a missing node, is not a local cycle
      if (!index.has(w)) { visit(w); low.set(v, Math.min(low.get(v)!, low.get(w)!)); }
      else if (on.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!));
    }
    if (low.get(v) === index.get(v)) {
      const comp: string[] = [];
      let w: string;
      do { w = stack.pop()!; on.delete(w); comp.push(w); } while (w !== v);
      if (comp.length > 1 || (edges.get(v) ?? []).includes(v)) for (const c of comp) inCycle.add(c);
    }
  };
  for (const v of edges.keys()) if (!index.has(v)) visit(v);
  return inCycle;
}

/**
 * Fold one project's momentum records.
 *
 * `done` is derived: a node is done only when a `done-judgment` record says so for the node's
 * current acceptance hash. A session can never write it (§3.1). `checkAccepted` is derived
 * from an acceptance record for the current hash, so any change to result, check or done item
 * clears it (§5.2).
 */
export function waitRevisionOf(h: HlcTimestamp): string { return `${h.physical}.${h.logical}.${h.node}`; }

export function foldProjectMomentum(conversationKey: string, entries: ReadonlyArray<MomentumUnionEntry>, now: number = Date.now()): ProjectMomentumView {
  const nodeRevs = latestById(typed(entries, 'milestone-node', conversationKey), (b) => (typeof b.nodeId === 'string' ? b.nodeId : null), validateNodeRevision);
  const waits = latestById(typed(entries, 'momentum-wait', conversationKey), (b) => (typeof b.waitId === 'string' ? b.waitId : null), validateWait);

  // Judge records keyed by node id + acceptance hash. Later slices write them; this fold only reads them.
  const outages = recordedOutageIds(entries);
  const accepted = new Map<string, number>();
  const doneFor = new Set<string>();
  const provisionalFor = new Set<string>();
  const judgedNotDone = new Set<string>();
  for (const e of typed(entries, 'done-judgment', conversationKey)) {
    const b = e.data.body as Record<string, unknown> | undefined;
    if (!b || typeof b.nodeId !== 'string' || typeof b.acceptanceHash !== 'string') continue;
    if (b.kind === 'accept-check' && b.verdict === 'accepted' && e.data.writerRole === 'judge') { const k = `${b.nodeId}\u0000${b.acceptanceHash}`; const at = Number((e.data.hlc as { physical?: number } | undefined)?.physical ?? 0); accepted.set(k, Math.min(accepted.get(k) ?? Infinity, at)); }
    if (b.kind === 'done' && b.verdict === 'not-done' && e.data.writerRole === 'judge') judgedNotDone.add(`${b.nodeId}\u0000${b.acceptanceHash}`);
    if (b.kind === 'done' && b.verdict === 'done' && e.data.writerRole === 'judge') doneFor.add(`${b.nodeId}\u0000${b.acceptanceHash}`);
    // A self-judged done counts only with the server-recorded outage it was allowed under.
    if (b.kind === 'done' && b.verdict === 'done' && e.data.writerRole === 'project-session' && typeof b.outageId === 'number' && outages.has(b.outageId)) provisionalFor.add(`${b.nodeId}\u0000${b.acceptanceHash}`);
  }

  // Wait judgments (S4): which nodes are still held, and which waits have ended.
  const revisions = new Map([...waits].map(([id, { hlc }]) => [id, waitRevisionOf(hlc)]));
  const judgments = latestJudgments(entries, conversationKey, (id) => revisions.get(id) ?? null, now);
  const { standings, heldNodes } = waitStandings([...waits.values()].map(({ value }) => value), judgments);
  const standingById = new Map(standings.map((s) => [s.waitId, s]));

  const edges = new Map<string, string[]>();
  for (const [id, { value }] of nodeRevs) edges.set(id, value.dependsOn);
  const cycles = cycleMembers(edges);

  const status = new Map<string, DerivedNodeStatus>();
  const provisionalIds = new Set<string>();
  for (const [id, { value }] of nodeRevs) {
    const hash = acceptanceHash(value);
    const k = `${id}\u0000${hash}`;
    // The judge's ruling wins; a self-judged done stands, provisionally, only until the judge has ruled not-done.
    const provisional = !doneFor.has(k) && provisionalFor.has(k) && !judgedNotDone.has(k) && value.parentId !== null;
    if (provisional) provisionalIds.add(id);
    status.set(id, value.status === 'dropped' ? 'dropped' : doneFor.has(k) || provisional ? 'done' : value.status);
  }

  const nodes: FoldedNode[] = [];
  for (const [id, { value, hlc }] of nodeRevs) {
    const hash = acceptanceHash(value);
    const st = status.get(id)!;
    const localDeps = value.dependsOn.filter((d) => nodeRevs.has(d));
    // The root counts only judge-confirmed dones: a provisional (self-judged) done never moves the end goal (§5.3).
    const dependenciesMet = localDeps.every((d) => status.get(d) === 'done' && (value.parentId !== null || !provisionalIds.has(d)));
    const inCycle = cycles.has(id);
    nodes.push({
      ...value,
      status: st,
      revisionHlc: hlc,
      acceptanceHash: hash,
      checkAccepted: accepted.has(`${id}\u0000${hash}`),
      checkAcceptedAt: accepted.get(`${id}\u0000${hash}`) ?? null,
      doneProvisional: provisionalIds.has(id),
      dependenciesMet,
      inCycle,
      heldByWait: heldNodes.has(id),
      runnable: (st === 'planned' || st === 'active') && dependenciesMet && !inCycle && !heldNodes.has(id),
    });
  }
  nodes.sort((a, b) => a.nodeId.localeCompare(b.nodeId));

  return {
    conversationKey,
    nodes,
    waits: [...waits.values()].map(({ value, hlc }) => {
      const s = standingById.get(value.waitId)!;
      return { ...value, hlc, revision: waitRevisionOf(hlc), standing: { ended: s.ended, blockedNodes: s.blockedNodes, unjudged: s.unjudged } };
    }).sort((a, b) => a.waitId.localeCompare(b.waitId)),
    cycleNodes: [...cycles].sort(),
    roots: nodes.filter((n) => n.parentId === null).map((n) => n.nodeId),
  };
}
