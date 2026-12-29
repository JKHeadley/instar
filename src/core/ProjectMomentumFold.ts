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
import { latestJudgments, judgmentsFor, waitStandings, recordedOutageIds, type WaitStanding } from './MomentumJudgmentFold.js';
import { isValidConversationKey } from './ChiefOfStaffStore.js';
import crypto from 'node:crypto';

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
  /** When the judge first ruled the node done as it stands now (its acceptance hash). Null while open, only provisionally done, or without a recorded time. */
  completedAt: string | null;
  /** Done only by the project's own verdict under a recorded outage (§5.3): it frees this project's dependents but not the root or other projects, until the judge reviews it. */
  doneProvisional: boolean;
  /** True when every dependsOn target in this tree is done (cross-project edges are evaluated later, as waits). */
  dependenciesMet: boolean;
  /** Nodes caught in a dependency cycle are not runnable until a session repairs it (§1 Bounds). */
  inCycle: boolean;
  /** Held by an open wait: some wait holding it has not judged it not-blocking (or has no judgment yet). */
  heldByWait: boolean;
  /**
   * Dependencies outside this tree that hold the node like a wait (§3: a cross-project node, or a wait in this project):
   * each with whether it is met. A cross-project node is met only once the judge has ruled it done.
   */
  externalDeps: Array<{ ref: string; kind: 'cross-project' | 'wait' | 'unresolved'; met: boolean; holds: boolean; status?: string }>;
  /** The session wrote `dropped`; it counts only once the judge accepts the drop (§3: dropping a node needs a judge verdict). */
  dropPending: boolean;
  /** Held, but only by waits no look has settled yet (§4.1: reads like unknown, never like all-held). */
  heldUnjudged: boolean;
  /** The judge found "nothing runnable" not real for this root (§3), so it counts as runnable work the project owes. */
  idleNotReal: boolean;
  runnable: boolean;
}

/**
 * `revision` identifies this wait revision; a judgment counts only for the revision it judged. `synthetic` marks a wait
 * the fold derives (§3): a dependency on another project's node, or a root with nothing runnable and nothing waiting.
 * Its fields are server text; it is judged like any wait.
 */
export interface FoldedWait extends MomentumWait { hlc: HlcTimestamp; revision: string; standing: Omit<WaitStanding, 'waitId'> & { recheckAt?: string | null }; synthetic?: 'dependency' | 'root-idle' }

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

/** The wait revisions judged for this wait that are `base` itself or an edge-extended form of it. */
function revisionsJudged(entries: ReadonlyArray<MomentumUnionEntry>, conversationKey: string, waitId: string, base: string): string[] {
  const out = new Set<string>();
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; body?: Record<string, unknown> };
    if (d.recordType !== 'wait-judgment' || d.conversationKey !== conversationKey || d.body?.waitId !== waitId) continue;
    const r = d.body?.waitRevision;
    if (typeof r === 'string' && (r === base || r.startsWith(`${base}+`))) out.add(r);
  }
  return [...out];
}

/** Dependency waits (judged cross-project edges) per project; edges past this are reported and hold nothing. */
export const MAX_DEPENDENCY_WAITS = 8;

export function dependencyWaitId(id: string, d: string): string { return `dep.${shortHash(`${id}\u0000${d}`)}`; }

const shortHash = (s: string) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 12);
const evidenceSet = (w: { evidence: ReadonlyArray<{ type: string; ref: string }> }) => new Set(w.evidence.map((x) => `${x.type}:${x.ref}`));

/**
 * §4.1: a wait filed again unchanged after a not-real verdict covers nothing until it is judged. Per node: a current
 * wait with no judgment yet does not cover node N when an earlier revision of any wait in this project held N, its
 * standing judge ruling released N, and the new wait's evidence is a subset of that revision's evidence (so repeating
 * a ref, reordering, renaming the wait or adding other nodes changes nothing for N). Returns waitId -> uncovered nodes.
 */
function refiledUncovered(entries: ReadonlyArray<MomentumUnionEntry>, conversationKey: string, waits: ReadonlyArray<{ value: { waitId: string; holds: string[]; evidence: Array<{ type: string; ref: string }> }; hlc: HlcTimestamp; revision: string }>, judgments: Map<string, unknown>, now: number, outages: Set<number>): Map<string, Set<string>> {
  const released: Array<{ node: string; ev: Set<string>; hlc: HlcTimestamp }> = [];
  const seen = new Set<string>();
  // The project's wait judgments, indexed by wait id once (the fold runs often: no rescan of every entry per revision).
  const byWait = new Map<string, MomentumUnionEntry[]>();
  for (const e of typed(entries, 'wait-judgment', conversationKey)) { const id = (e.data.body as { waitId?: unknown } | undefined)?.waitId; if (typeof id === 'string') { const a = byWait.get(id); if (a) a.push(e); else byWait.set(id, [e]); } }
  if (byWait.size === 0) return new Map();
  for (const e of typed(entries, 'momentum-wait', conversationKey)) {
    const hlc = hlcOf(e.data);
    if (!hlc) continue;
    let w: MomentumWait;
    try { w = validateWait(e.data.body); } catch { continue; }
    const rev = waitRevisionOf(hlc);
    if (seen.has(`${w.waitId}\u0000${rev}`)) continue;
    seen.add(`${w.waitId}\u0000${rev}`);
    // The standing judge ruling for that revision, with the same outage and expiry filtering the fold uses. A revision
    // may also have been judged under its edge-extended form (`<base>+<hash>`, when dependsOn edges added nodes).
    const mine = byWait.get(w.waitId);
    if (!mine) continue;
    for (const r of revisionsJudged(mine, conversationKey, w.waitId, rev)) {
      const js = judgmentsFor(mine, conversationKey, w.waitId, r, now, outages).filter((j) => !j.selfJudged && !j.couldNotCheck);
      const last = js[js.length - 1];
      if (!last) continue;
      for (const n of Object.keys(last.dispositions)) if (last.dispositions[n] === 'not-blocking') released.push({ node: n, ev: evidenceSet(w), hlc });
    }
  }
  const out = new Map<string, Set<string>>();
  if (released.length === 0) return out;
  for (const { value, hlc } of waits) {
    if (judgments.has(value.waitId)) continue;
    const ev = evidenceSet(value);
    const unc = new Set<string>();
    for (const n of value.holds) {
      if (released.some((r) => r.node === n && compareHlc(r.hlc, hlc) < 0 && [...ev].every((x) => r.ev.has(x)))) unc.add(n);
    }
    if (unc.size) out.set(value.waitId, unc);
  }
  return out;
}

export function foldProjectMomentum(conversationKey: string, entries: ReadonlyArray<MomentumUnionEntry>, now: number = Date.now(), opts: { resolveCrossProject?: boolean } = {}): ProjectMomentumView {
  const nodeRevs = latestById(typed(entries, 'milestone-node', conversationKey), (b) => (typeof b.nodeId === 'string' ? b.nodeId : null), (b) => validateNodeRevision(b, { allowReserved: true })); // s12 §3: a node stored before `remedy.` was reserved still folds
  const waits = latestById(typed(entries, 'momentum-wait', conversationKey), (b) => (typeof b.waitId === 'string' ? b.waitId : null), validateWait);

  // Judge records keyed by node id + acceptance hash. Later slices write them; this fold only reads them.
  const outages = recordedOutageIds(entries);
  const accepted = new Map<string, number>();
  const doneFor = new Set<string>();
  const doneAt = new Map<string, number>();
  const provisionalFor = new Set<string>();
  const judgedNotDone = new Set<string>();
  for (const e of typed(entries, 'done-judgment', conversationKey)) {
    const b = e.data.body as Record<string, unknown> | undefined;
    if (!b || typeof b.nodeId !== 'string' || typeof b.acceptanceHash !== 'string') continue;
    if (b.kind === 'accept-check' && b.verdict === 'accepted' && e.data.writerRole === 'judge') { const k = `${b.nodeId}\u0000${b.acceptanceHash}`; const at = Number((e.data.hlc as { physical?: number } | undefined)?.physical ?? 0); accepted.set(k, Math.min(accepted.get(k) ?? Infinity, at)); }
    if (b.kind === 'done' && b.verdict === 'not-done' && e.data.writerRole === 'judge') judgedNotDone.add(`${b.nodeId}\u0000${b.acceptanceHash}`);
    if (b.kind === 'done' && b.verdict === 'done' && e.data.writerRole === 'judge') {
      const k = `${b.nodeId}\u0000${b.acceptanceHash}`; const at = Number((e.data.hlc as { physical?: number } | undefined)?.physical ?? 0);
      doneFor.add(k);
      // The earliest ruling: a repeated one doesn't move the day the milestone was reached.
      if (Number.isFinite(at) && at > 0) doneAt.set(k, Math.min(doneAt.get(k) ?? Infinity, at));
    }
    // A self-judged done counts only with the server-recorded outage it was allowed under.
    if (b.kind === 'done' && b.verdict === 'done' && e.data.writerRole === 'project-session' && typeof b.outageId === 'number' && outages.has(b.outageId)) provisionalFor.add(`${b.nodeId}\u0000${b.acceptanceHash}`);
  }

  // Status first (dones from the judge; a session-written drop only with the judge's accepted drop).
  const drops = new Set<string>();
  for (const e of typed(entries, 'done-judgment', conversationKey)) {
    const b = e.data.body as Record<string, unknown> | undefined;
    // Keyed by the node's content (its acceptance hash), so editing a title or status keeps an accepted drop.
    if (b && b.kind === 'drop' && b.verdict === 'accepted' && e.data.writerRole === 'judge' && typeof b.nodeId === 'string' && typeof b.acceptanceHash === 'string') drops.add(`${b.nodeId}\u0000${b.acceptanceHash}`);
  }
  const status = new Map<string, DerivedNodeStatus>();
  const provisionalIds = new Set<string>();
  const dropPending = new Set<string>();
  for (const [id, { value, hlc }] of nodeRevs) {
    const hash = acceptanceHash(value);
    const k = `${id}\u0000${hash}`;
    // The judge's ruling wins; a self-judged done stands, provisionally, only until the judge has ruled not-done.
    const provisional = !doneFor.has(k) && provisionalFor.has(k) && !judgedNotDone.has(k) && value.parentId !== null;
    if (provisional) provisionalIds.add(id);
    let st: DerivedNodeStatus = doneFor.has(k) || provisional ? 'done' : value.status;
    if (value.status === 'dropped') {
      if (drops.has(k)) st = 'dropped';
      // A proposed drop keeps the node as it stands until the judge rules: a done node stays done, an open one stays open.
      else { dropPending.add(id); st = doneFor.has(k) || provisional ? 'done' : accepted.has(k) ? 'active' : 'planned'; }
    }
    status.set(id, st);
  }

  // Dependencies (§3). Own-project ids may be written qualified (`<key>:<node>`); an edge to a wait adds the node to
  // that wait's holds; another project's live node becomes a dependency wait; a missing or dropped target is reported
  // and holds nothing (it can never be satisfied, so holding on it would hide a stall); anything else is unresolved.
  const localOf = (d: string): string | null => {
    if (nodeRevs.has(d)) return d;
    if (d.startsWith(`${conversationKey}:`) && nodeRevs.has(d.slice(conversationKey.length + 1))) return d.slice(conversationKey.length + 1);
    return null;
  };
  const otherViews = new Map<string, ProjectMomentumView>();
  const otherView = (k: string) => { let v = otherViews.get(k); if (!v) { v = foldProjectMomentum(k, entries, now, { resolveCrossProject: false }); otherViews.set(k, v); } return v; };
  const edgeHolds = new Map<string, Set<string>>(); // waitId -> nodes added by dependsOn edges
  const depWaits: FoldedWait[] = [];
  const externalDepsOf = new Map<string, FoldedNode['externalDeps']>();
  const localDepsOf = new Map<string, string[]>();
  for (const [id, { value, hlc }] of [...nodeRevs].sort((a, b) => a[0].localeCompare(b[0]))) {
    const ext: FoldedNode['externalDeps'] = [];
    const local: string[] = [];
    for (const d of [...value.dependsOn].sort()) {
      const l = localOf(d);
      if (l) { local.push(l); continue; }
      if (waits.has(d)) { if (!edgeHolds.has(d)) edgeHolds.set(d, new Set()); edgeHolds.get(d)!.add(id); ext.push({ ref: d, kind: 'wait', met: false, holds: true }); continue; }
      const cut = d.lastIndexOf(':');
      const otherKey = cut > 0 ? d.slice(0, cut) : '';
      if (otherKey && otherKey !== conversationKey && isValidConversationKey(otherKey)) {
        if (opts.resolveCrossProject === false) { ext.push({ ref: d, kind: 'cross-project', met: false, holds: false, status: 'not-resolved' }); continue; }
        const other = otherView(otherKey).nodes.find((n) => n.nodeId === d.slice(cut + 1));
        if (other && other.status === 'done' && !other.doneProvisional) { ext.push({ ref: d, kind: 'cross-project', met: true, holds: false, status: 'done' }); continue; }
        // A bounded number of dependency waits per project (each costs a judge look): past the cap an edge is
        // reported and holds nothing, so piling up cross-project references can't keep a project out of "stalled".
        if (depWaits.length >= MAX_DEPENDENCY_WAITS) { ext.push({ ref: d, kind: 'cross-project', met: false, holds: false, status: 'over-cap' }); continue; }
        // Every unmet cross-project edge is a dependency wait the judge looks at (§3), including a target that is
        // missing (perhaps not replicated yet) or dropped: the judge, not the fold, decides whether it still holds.
        // The revision uses a coarse status class, so the other project's planned/active toggles don't re-ask.
        const otherStatus = !other ? 'missing' : other.status === 'dropped' ? 'dropped' : other.status === 'done' ? 'done-provisional' : 'open';
        ext.push({ ref: d, kind: 'cross-project', met: false, holds: true, status: otherStatus });
        const waitId = dependencyWaitId(id, d);
        depWaits.push({
          conversationKey, waitId, synthetic: 'dependency',
          objective: other
            ? `Node ${id} depends on node ${other.nodeId} of another project (status ${other.status}${other.doneProvisional ? ', done provisionally' : ''}, target ${other.target}). Is that result needed now for ${id}?`
            : `Node ${id} depends on node ${d.slice(cut + 1)} of another project, which this server can't find (it may not have replicated yet, or the id is wrong). Is ${id} really blocked on it?`,
          accountableParty: 'other-project', reason: 'other-evidenced', holds: [id], evidence: [],
          reviewDeadline: new Date(hlc.physical + 24 * 3_600_000).toISOString(),
          // The revision is the edge itself and the other node's status class, never this node's edit time: rewriting
          // the node (a title, planned -> active) keeps the judge's ruling on its dependency.
          hlc, revision: `dep.${shortHash(`${id}\u0000${d}`)}.${otherStatus}`, standing: { ended: false, blockedNodes: [id], unjudged: true },
        });
        continue;
      }
      ext.push({ ref: d, kind: 'unresolved', met: false, holds: false });
    }
    externalDepsOf.set(id, ext);
    localDepsOf.set(id, local);
  }

  // Effective waits: the project's own (with edge-added holds, which give them a new revision so the judge rules on
  // those nodes too) plus the dependency waits.
  // A stored wait under a reserved synthetic id (written before validation refused it) is ignored, never merged.
  const realWaits = [...waits.values()].filter(({ value }) => !value.waitId.startsWith('dep.') && !value.waitId.startsWith('idle.')).map(({ value, hlc }) => {
    const extra = [...(edgeHolds.get(value.waitId) ?? [])].filter((n) => !value.holds.includes(n)).sort();
    const base = waitRevisionOf(hlc);
    // A held id that names no node in this tree holds nothing (it can't make a real node look covered).
    const holds = [...value.holds.filter((n) => nodeRevs.has(n)), ...extra];
    return { value: { ...value, holds }, hlc, revision: extra.length ? `${base}+${shortHash(extra.join(','))}` : base };
  });
  const allRevisions = new Map<string, string>([...realWaits.map((w) => [w.value.waitId, w.revision] as const), ...depWaits.map((w) => [w.waitId, w.revision] as const)]);
  const judgments = latestJudgments(entries, conversationKey, (id) => allRevisions.get(id) ?? null, now);
  // A dependency wait's review deadline rolls forward from its latest ruling (nobody re-files a synthetic wait), so a
  // standing ruling with no recheck time is looked at again a day later, every day, not only once.
  for (const w of depWaits) { const j = judgments.get(w.waitId); if (j) w.reviewDeadline = new Date(j.hlc.physical + 24 * 3_600_000).toISOString(); }
  // An edge that adds nodes to a wait gives it a new revision; until the judge rules on that revision, the nodes the
  // base revision's ruling already decided keep that ruling (the added nodes stay held, with no disposition yet).
  for (const w of realWaits) {
    if (judgments.has(w.value.waitId) || w.revision === waitRevisionOf(w.hlc)) continue;
    const base = latestJudgments(entries, conversationKey, (id) => (id === w.value.waitId ? waitRevisionOf(w.hlc) : null), now).get(w.value.waitId);
    if (base) judgments.set(w.value.waitId, base);
  }
  const refiled = refiledUncovered(entries, conversationKey, realWaits, judgments, now, outages);

  const edges = new Map<string, string[]>();
  for (const [id] of nodeRevs) edges.set(id, localDepsOf.get(id) ?? []);
  const cycles = cycleMembers(edges);

  const build = (idle: FoldedWait | null) => {
    const list = [...realWaits.map((w) => ({ waitId: w.value.waitId, holds: w.value.holds })), ...depWaits.map((w) => ({ waitId: w.waitId, holds: w.holds })), ...(idle ? [{ waitId: idle.waitId, holds: idle.holds }] : [])];
    const { standings, heldNodes } = waitStandings(list, judgments, refiled);
    const standingById = new Map(standings.map((s) => [s.waitId, s]));
    const nodes: FoldedNode[] = [];
    for (const [id, { value, hlc }] of nodeRevs) {
      const hash = acceptanceHash(value);
      const st = status.get(id)!;
      const localDeps = localDepsOf.get(id) ?? [];
      // The root counts only judge-confirmed dones: a provisional (self-judged) done never moves the end goal (§5.3).
      // A dependency the judge allowed to be dropped is no longer needed: it counts as met (a dependent is never blocked
      // forever on work the plan no longer contains).
      const dependenciesMet = localDeps.every((d) => (status.get(d) === 'done' && (value.parentId !== null || !provisionalIds.has(d))) || status.get(d) === 'dropped');
      const externalDeps = (externalDepsOf.get(id) ?? []).map((x) => (x.kind === 'wait' ? { ...x, met: !(standingById.get(x.ref)?.blockedNodes ?? []).includes(id) } : x));
      const inCycle = cycles.has(id);
      const idleNotReal = !!idle && idle.holds.includes(id) && !!standingById.get(idle.waitId)?.ended;
      const held = heldNodes.has(id) && !idleNotReal;
      const holders = [...standingById.values()].filter((s) => s.blockedNodes.includes(id));
      const heldUnjudged = held && (st === 'planned' || st === 'active') && !inCycle && holders.length > 0 && holders.every((s) => s.unjudged || judgments.get(s.waitId)?.dispositions[id] === undefined);
      nodes.push({
        ...value,
        status: st,
        revisionHlc: hlc,
        acceptanceHash: hash,
        checkAccepted: accepted.has(`${id}\u0000${hash}`),
        completedAt: st === 'done' && doneAt.has(`${id}\u0000${hash}`) ? new Date(doneAt.get(`${id}\u0000${hash}`)!).toISOString() : null,
        checkAcceptedAt: accepted.get(`${id}\u0000${hash}`) ?? null,
        doneProvisional: provisionalIds.has(id),
        dependenciesMet,
        inCycle,
        heldByWait: held,
        heldUnjudged,
        externalDeps,
        dropPending: dropPending.has(id),
        idleNotReal,
        runnable: idleNotReal ? (st === 'planned' || st === 'active') : (st === 'planned' || st === 'active') && dependenciesMet && !inCycle && !held,
      });
    }
    return { nodes, standingById };
  };

  let { nodes, standingById } = build(null);
  // §3: an unfinished root with no runnable node and no covering wait is looked at by the judge as if it were a wait.
  let idleWait: FoldedWait | null = null;
  const root = nodes.find((n) => n.parentId === null && (n.status === 'planned' || n.status === 'active'));
  // Covering means holding a node that exists and is unfinished (a wait over done or dropped nodes covers nothing).
  const unfinished = new Set(nodes.filter((n) => n.status === 'planned' || n.status === 'active').map((n) => n.nodeId));
  const anyCovering = [...standingById.values()].some((s) => s.blockedNodes.some((n) => unfinished.has(n)));
  if (root && !nodes.some((n) => n.runnable) && !anyCovering) {
    // The revision tracks only the unfinished part of the tree: editing a finished node, or a title, doesn't re-ask.
    const shape = nodes.filter((n) => unfinished.has(n.nodeId)).map((n) => `${n.nodeId}${n.inCycle ? '*' : ''}<${(localDepsOf.get(n.nodeId) ?? []).join(',')}`).sort().join(';');
    idleWait = {
      conversationKey, waitId: `idle.${shortHash(root.nodeId)}`, synthetic: 'root-idle',
      objective: `The project's end goal (${root.nodeId}) is unfinished, no node is runnable and no wait covers any node (${nodes.length} nodes: ${shape.slice(0, 600)}). Is the project legitimately unable to proceed?`,
      accountableParty: 'shared-resource', reason: 'other-evidenced', holds: [root.nodeId], evidence: [],
      reviewDeadline: new Date(root.revisionHlc.physical + 24 * 3_600_000).toISOString(),
      hlc: root.revisionHlc, revision: `idle.${shortHash(shape)}`, standing: { ended: false, blockedNodes: [root.nodeId], unjudged: true },
    };
    allRevisions.set(idleWait.waitId, idleWait.revision);
    const j = latestJudgments(entries, conversationKey, (id) => (id === idleWait!.waitId ? idleWait!.revision : null), now).get(idleWait.waitId);
    if (j) { judgments.set(idleWait.waitId, j); idleWait.reviewDeadline = new Date(j.hlc.physical + 24 * 3_600_000).toISOString(); }
    ({ nodes, standingById } = build(idleWait));
  }
  const synthetic = [...depWaits, ...(idleWait ? [idleWait] : [])];
  nodes.sort((a, b) => a.nodeId.localeCompare(b.nodeId));

  return {
    conversationKey,
    nodes,
    waits: [
      ...realWaits.map(({ value, hlc, revision }) => ({ ...value, hlc, revision })),
      ...synthetic,
    ].map((w) => {
      const s = standingById.get(w.waitId)!;
      // The standing judgment's recheck time: the wait-check's probe of a tripped source keys on it (§4.2).
      return { ...w, standing: { ended: s.ended, blockedNodes: s.blockedNodes, unjudged: s.unjudged, recheckAt: judgments.get(w.waitId)?.recheckAt ?? null } } as FoldedWait;
    }).sort((a, b) => a.waitId.localeCompare(b.waitId)),
    cycleNodes: [...cycles].sort(),
    roots: nodes.filter((n) => n.parentId === null).map((n) => n.nodeId),
  };
}
