/**
 * Project Momentum turn-end capture and stall wakes (docs/specs/project-momentum-registry-additions.md §6, §5.3).
 *
 * Two halves:
 *
 * 1. Capture (every machine). Each turn end of a bound project session is appended to the durable queue by
 *    the Stop hook path, then consumed here after the hook has returned. For each event:
 *    - it folds the project from the complete union (incomplete: retry later, the cursor waits);
 *    - it assesses progress against the previous turn end: only trusted outputs linked to a node count
 *      (a change in the node's named PR or CI run, or in the evidence of a wait holding it); Momentum's own
 *      check runs and the project's own tree and wait writes never count;
 *    - it writes a `momentum-freshness` record (the durable next assessment, one wait-check interval out);
 *    - for a stalled turn it opens or extends the episode's `stop-record`, with a scrubbed excerpt (dropped
 *      when the scrubber reports an error or a cut) and a reference to the transcript checkpoint.
 *    The cursor advances only after those writes are accepted.
 *
 * 2. Wakes (the lease holder). For each open stop episode it mints one `wake-intent` with a stable id and asks
 *    the Chief of Staff attempt path for a `restart-inject`. That path routes to the owning machine, re-checks
 *    ownership, pause and stand-down there, and applies the existing backoff, park and weekly breaker; a
 *    parked project isn't woken (the Chief of Staff gets it). One interval after a sent wake, a check-back
 *    looks for a turn end since the wake: none means the wake is lost and the next attempt may go out, still
 *    under the same brakes. A refusal is recorded with its reason and retried no sooner than 30 minutes.
 */
import type { LinkedProgressScope } from './ChiefOfStaffStore.js';
import { foldProjectMomentum, type MomentumUnionEntry } from './ProjectMomentumFold.js';
import type { MomentumUnionRead } from './ProjectMomentumUnion.js';
import { assessTurn, nextEpisode, mintWake, type StopEpisode, type WakeIntent } from './MomentumStall.js';
import type { MomentumTurnEndQueue, TurnEndEvent } from './MomentumTurnEndQueue.js';
import { compareHlc } from './TopicPinReplicatedStore.js';
import crypto from 'node:crypto';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';
import type { HlcTimestamp } from './HybridLogicalClock.js';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';

export const EXCERPT_MAX_BYTES = 8 * 1024;
export const REFUSED_RETRY_MS = 30 * 60_000;
export const MAX_EVENT_FAILURES = 5;
export const MAX_WAKE_ATTEMPTS = 6;
export const REASSESS_MAX_MS = 60 * 60_000;
/** A wake goes out only on an assessment newer than this, well inside the attempt path's 30-minute lagging-fold window. */
export const FRESH_FOR_WAKE_MS = 15 * 60_000;

export interface CaptureRecord { type: 'momentum-freshness' | 'stop-record' | 'wake-intent' | 'momentum-state'; conversationKey: string; keyParts: string[]; body: Record<string, unknown> }

export interface CaptureDeps {
  enabled: () => boolean;
  readUnion: () => MomentumUnionRead;
  write: (r: CaptureRecord) => { outcome: string };
  /**
   * Read the current fingerprint of each linked source (`pr:<n>`, `ci-run:<id>`, evidence source ids) on this
   * machine; null for a read that failed. Progress is a fingerprint that differs from the one the previous turn
   * end recorded, so any machine can assess any turn from the replicated freshness records.
   */
  readFingerprints: (sourceIds: string[]) => Promise<Map<string, string | null>>;
  /**
   * The GitHub logins that are this agent's own (§6: progress is output the project's session authored or pushed).
   * A push to a PR opened by anyone else is churn, not progress; a PR's state change (merged, closed) still counts.
   * null while the agent's own login isn't known yet: a same-state new head is then couldn't-check, never a stall.
   */
  ownLogins?: () => ReadonlySet<string> | null;
  /** §4.2: an owner-paused project gets no stop-records (and no wakes). A pause that can't be read writes no stop-record either (fail closed). */
  isOwnerPaused?: (conversationKey: string) => boolean;
  scrub: (text: string) => { text: string; error?: unknown; truncated?: unknown };
  /** A reference to the session's latest transcript checkpoint, or null (replication off or none yet). */
  checkpointRef: (claudeSessionId: string | null) => Record<string, unknown> | null;
  /** Called when an event is skipped after repeated failures (a degradation report). */
  onSkipped?: (e: TurnEndEvent, failures: number) => void;
  intervalMs: number;
  now?: () => number;
  /**
   * s12 §7: write a linked change into the Chief of Staff journal at once (a `binding-lifecycle` `linked-progress`
   * entry, attributed there to the attempt interval it was first observed in). `disabled` or `no-project` means there
   * is no Chief of Staff binding to pace; any other non-`emitted` outcome retries the turn end. Absent: none written.
   */
  linkedProgressAttempt?: (conversationKey: string, excludeIntentKey?: string) => LinkedProgressScope | null;
  recordLinkedProgress?: (conversationKey: string, change: { changeKey: string; firstObservedAt: string; attemptKey: string | null }, scopeKey: string) => { outcome: string };
  /**
   * s12 §6: the progress evidence the project's own Chief of Staff checks recorded (`progressEvidenceIds`, newest last),
   * or null when that journal can't be read (the drift label is then couldn't-check). Absent: no unlinked activity.
   */
  cosActivity?: (conversationKey: string) => Array<{ at: number; ids: string[]; truncated: boolean }> | null;
  /**
   * s12 §3: the registered resources (`projectMomentum.resources`) a turn end's text references by a booking or
   * cancellation record, by id. The server attaches them to the project's freshness record, and the root-idle look then
   * sees `resource:<id>` evidence. Wire it only while the S12 version gate is open. Absent: none attached.
   */
  resourceRefsFor?: (text: string) => string[];
  /** N2: the S12b gate for the references, read per assessment: closed, none are attached or carried forward. */
  resourceRefsGate?: () => boolean;
}

/**
 * s12 §7: a linked change's key: the project and each progressed source with its new fingerprint. The same change seen
 * by two machines (after a handoff) or by a retried turn end gives the same key, so it is attributed once.
 */
export function linkedChangeKey(conversationKey: string, progressed: ReadonlyMap<string, string>): string {
  const parts = [...progressed].map(([id, fp]) => `${id}=${fp}`).sort();
  return crypto.createHash('sha256').update(JSON.stringify([conversationKey, parts])).digest('hex');
}

/**
 * s12 §6: project activity for the drift label: the Chief of Staff's progress evidence newer than the previous turn
 * end that is not one of any node's named artifacts. A check whose ids were truncated makes the label couldn't-check.
 */
export function unlinkedActivity(rows: ReadonlyArray<{ at: number; ids: ReadonlyArray<string>; truncated: boolean }> | null, sinceMs: number, named: ReadonlySet<string>): { at: number[]; couldNotCheck: boolean } {
  if (rows === null) return { at: [], couldNotCheck: true };
  const at: number[] = [];
  let couldNotCheck = false;
  for (const r of rows) {
    if (!(r.at > sinceMs)) continue;
    if (r.truncated) couldNotCheck = true;
    if (r.ids.some((id) => !named.has(id))) at.push(r.at);
  }
  return { at, couldNotCheck };
}

interface Latest<T> { value: T; hlc: HlcTimestamp }

function latestBy<T>(entries: ReadonlyArray<MomentumUnionEntry>, type: string, key: string, pick: (b: Record<string, unknown>) => string | null): Map<string, Latest<Record<string, unknown>>> {
  const out = new Map<string, Latest<Record<string, unknown>>>();
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; writerRole?: string; body?: Record<string, unknown>; hlc?: HlcTimestamp };
    if (d.recordType !== type || d.conversationKey !== key || d.writerRole !== 'server' || !d.body || !d.hlc) continue;
    const id = pick(d.body);
    if (!id) continue;
    const prev = out.get(id);
    if (!prev || compareHlc(d.hlc, prev.hlc) > 0) out.set(id, { value: d.body, hlc: d.hlc });
  }
  return out;
}

/** The project's latest freshness record body, or null. */
export function latestFreshness(entries: ReadonlyArray<MomentumUnionEntry>, key: string): Record<string, unknown> | null {
  return latestBy(entries, 'momentum-freshness', key, () => 'f').get('f')?.value ?? null;
}

/** The open (not closed) stop episode for a project, or null. */
export function openEpisode(entries: ReadonlyArray<MomentumUnionEntry>, key: string): StopEpisode | null {
  let best: Latest<Record<string, unknown>> | null = null;
  for (const v of latestBy(entries, 'stop-record', key, (b) => (typeof b.episodeKey === 'string' ? b.episodeKey : null)).values()) {
    if (v.value.closedAtMs !== null && v.value.closedAtMs !== undefined) continue;
    if (!best || compareHlc(v.hlc, best.hlc) > 0) best = v;
  }
  return best ? (best.value as unknown as StopEpisode) : null;
}

/** The linked source ids for a node: its own named check target, and the evidence of waits holding it. */
export function linkedSources(node: { nodeId: string; check: { type: string; spec: string } }, waits: ReadonlyArray<{ holds: string[]; evidence: Array<{ type: string; ref: string }> }>): string[] {
  const ids: string[] = [];
  if (node.check.type === 'pr-merged' && /^\d{1,7}$/.test(node.check.spec)) ids.push(`pr:${node.check.spec}`);
  if (node.check.type === 'ci-green' && /^\d{1,20}$/.test(node.check.spec)) ids.push(`ci-run:${node.check.spec}`);
  for (const w of waits) if (w.holds.includes(node.nodeId)) for (const ev of w.evidence) if (ev.type !== 'message-ref') ids.push(`${ev.type}:${ev.ref}`);
  return [...new Set(ids)];
}

export class MomentumCaptureService {
  constructor(private readonly d: CaptureDeps, private readonly queue: MomentumTurnEndQueue) {}

  private now(): number { return this.d.now ? this.d.now() : Date.now(); }

  /** Per-event failure counts, so one event that can never be written doesn't block the machine's queue. */
  private failures = new Map<string, number>();

  /** Drain the queue: one assessment per turn end. */
  async drain(): Promise<number> {
    if (!this.d.enabled()) return 0;
    return this.queue.consume(async (e) => {
      const r = await this.assess(e.conversationKey, this.turnOf(e));
      if (r === 'ok') { this.failures.delete(e.id); return true; }
      // An incomplete union (a peer stream still syncing) is transient: wait for it, never count it toward the skip.
      if (r === 'retry') return false;
      const n = (this.failures.get(e.id) ?? 0) + 1;
      this.failures.set(e.id, n);
      if (n < MAX_EVENT_FAILURES) return false; // the cursor waits; the next drain retries it
      this.failures.delete(e.id);
      this.d.onSkipped?.(e, n);
      return true; // skip it: the next turn end, the reassessment pass and the stopgap still cover the project
    });
  }

  /** Assess one turn end. True once its records are durably accepted (or there is nothing to record). */
  async handle(e: TurnEndEvent): Promise<boolean> {
    return (await this.assess(e.conversationKey, this.turnOf(e))) === 'ok';
  }

  private turnOf(e: TurnEndEvent) {
    return { eventId: e.id, at: e.at, tmuxSession: e.tmuxSession, framework: e.framework, lastMessage: e.lastMessage, claudeSessionId: e.claudeSessionId };
  }

  /**
   * Re-assess a project with no new turn end (the lease holder's due-assessment pass, §6): refresh the
   * fingerprints and the freshness, and close the open episode on progress. It never opens or extends an
   * episode, because only a turn end proves the session is idle.
   */
  /**
   * A scheduled (due) re-assessment. §5.3: when it finds a runnable node with no covering wait and no linked progress
   * since the previous turn end, the stall is woken straight away, so a project that made progress, ended its turn
   * and went quiet is not left waiting for another turn end (the 28 Nov quiet window).
   */
  async reassess(conversationKey: string): Promise<boolean> {
    return (await this.assess(conversationKey, null, { openOnStall: true, quietForMs: this.d.intervalMs })) === 'ok';
  }

  /**
   * §4.3: a judge verdict released a node. Re-assess now and, if the project is stalled with no open episode, open one
   * from its last turn end, so the release wakes it through the normal path instead of waiting for another turn.
   */
  async released(conversationKey: string): Promise<boolean> {
    return (await this.assess(conversationKey, null, { openOnStall: true })) === 'ok';
  }

  /**
   * The keys whose scheduled next assessment is due, plus enrolled projects never assessed yet (enrollment
   * reconciliation: a project already idle when it is enrolled still gets its first assessment and baseline).
   */
  dueKeys(): string[] {
    const read = this.d.readUnion();
    if (!read.complete) return [];
    const now = this.now();
    const keys = new Set<string>();
    for (const e of read.entries) {
      const k = e.data.conversationKey;
      if (typeof k !== 'string' || k.startsWith('momentum:')) continue;
      if (e.data.recordType === 'momentum-freshness' || e.data.recordType === 'milestone-node') keys.add(k);
    }
    return [...keys].filter((k) => {
      const f = latestFreshness(read.entries, k);
      if (!f) return true;
      if (typeof f.nextAssessmentAt === 'number') return f.nextAssessmentAt <= now;
      // Idle with no next look: due again once something is runnable and uncovered (a judge release whose re-assessment
      // was lost to a restart, an incomplete union or a failed write).
      if (f.verdict !== 'idle') return false;
      try { return foldProjectMomentum(k, read.entries, now).nodes.some((n) => (n.runnable && !n.heldByWait) || n.heldUnjudged); } catch (err) {
        momentumDegradationReporter.report({ feature: 'ProjectMomentum.capture.dueKeys', primary: 'Fold the project to decide whether an idle project is due for re-assessment', fallback: 'Treat the project as not due this pass', reason: `project fold failed: ${err instanceof Error ? err.message : String(err)}`, impact: 'An idle project with runnable work is not re-assessed until its next turn end or a pass where the fold succeeds.' }, k);
        return false;
      }
    }).sort();
  }

  private async assess(key: string, turn: { eventId: string; at: number; tmuxSession: string; framework: string; lastMessage: string | null; claudeSessionId: string | null } | null, opts: { openOnStall?: boolean; quietForMs?: number } = {}): Promise<'ok' | 'retry' | 'failed'> {
    const read = this.d.readUnion();
    if (!read.complete) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.capture.journal', primary: 'Read the full Momentum journal', fallback: 'Could not check', reason: read.reason ?? 'incomplete journal', impact: 'No progress verdict or wake is produced from partial evidence.' });
      return 'retry';
    }
    const now = this.now();
    const view = foldProjectMomentum(key, read.entries, now);
    const latest = latestFreshness(read.entries, key);
    if (view.nodes.length === 0) {
      // Not enrolled. A project that left Momentum gets a final freshness with no next assessment, so it stops coming due.
      if (latest && latest.nextAssessmentAt !== null && latest.nextAssessmentAt !== undefined) {
        const w = this.d.write({ type: 'momentum-freshness', conversationKey: key, keyParts: ['freshness'], body: { ...latest, conversationKey: key, at: now, verdict: 'idle', stalledNodes: [], nextAssessmentAt: null } });
        return w.outcome === 'emitted' ? 'ok' : 'failed';
      }
      return 'ok';
    }
    // Each snapshot belongs to one binding and restart attempt. A retry starts a fresh observation.
    const fpOf = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, string>;
    const retryingTurn = !!turn && (latest?.eventId === turn.eventId || this.failures.has(turn.eventId));
    const rawLinked = new Map(view.nodes.map((n) => [n.nodeId, linkedSources(n, view.waits)]));
    const rawIds = [...new Set([...rawLinked.values()].flat())];
    const readAttempt = () => {
      if (!this.d.linkedProgressAttempt) return { key: 'unbound', attemptKey: null };
      try { return this.d.linkedProgressAttempt(key); } catch { return null; } // @silent-fallback-ok: unreadable identity gives no fingerprint or progress credit
    };
    const attemptAtStart = readAttempt();
    let rawCur: Map<string, string | null>;
    try { rawCur = await this.d.readFingerprints(rawIds); } catch (err) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.capture.fingerprints', primary: 'Read current fingerprints of the linked sources', fallback: 'Assess with no current fingerprints (every source reads as could-not-check)', reason: `fingerprint read failed: ${err instanceof Error ? err.message : String(err)}`, impact: 'This assessment cannot see progress on any linked source, so nodes read as unknown rather than progressed or stalled.' });
      rawCur = new Map();
    }
    const attemptAtEnd = readAttempt();
    const scope = attemptAtStart && attemptAtStart.key === attemptAtEnd?.key ? attemptAtStart : null;
    const sameScope = !!scope && (latest?.fingerprintScope === scope.key ||
      (!this.d.linkedProgressAttempt && latest?.fingerprintScope == null));
    const canCompare = sameScope && !retryingTurn;
    const turnBase = canCompare ? fpOf(latest?.turnFingerprints ?? latest?.fingerprints) : {};
    const lastFp = canCompare ? fpOf(latest?.fingerprints) : {};
    const prevFp = turn ? turnBase : { ...lastFp, ...turnBase };
    const prevTurnEndAt = canCompare ? latest?.lastTurnEndAt : null;
    const cur = new Map<string, string | null>((scope ? [...rawCur] : []).map(([id, fp]) => [boundSourceId(id), fp]));
    const linked = new Map([...rawLinked].map(([n, ids]) => [n, ids.map(boundSourceId)]));
    const ids = [...new Set([...linked.values()].flat())];
    let own: ReadonlySet<string> | null;
    try { own = this.d.ownLogins ? this.d.ownLogins() : new Set<string>(); } catch (err) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.capture.ownLogins', primary: 'Read the own logins of the agent to attribute source changes', fallback: 'Treat own logins as unknown', reason: `own-login read failed: ${err instanceof Error ? err.message : String(err)}`, impact: 'Source changes in this assessment are attributed as unknown, so they count as neither own progress nor outside activity.' });
      own = null;
    }
    // s12 §7: the sources whose change counted as this turn's progress, with their new fingerprints (open nodes only).
    const progressedFp = new Map<string, string>();
    const noteProgress = (ids: string[], verdicts: Array<boolean | 'unknown'>) => { ids.forEach((id, i) => { const fp = cur.get(id); if (verdicts[i] === true && fp) progressedFp.set(id, fp); }); };
    const inputs: Parameters<typeof assessTurn>[0] = view.nodes.map((n) => {
      const nids = linked.get(n.nodeId) ?? [];
      // A node with no linked sources can never show progress: no progress is the truth, not unknown.
      // A node held only by waits no look has settled yet is unknown (§4.1), never covered: the next look stays scheduled.
      if (n.heldUnjudged) {
        const hids = linked.get(n.nodeId) ?? [];
        const chIds = hids.filter((id) => prevFp[id] !== undefined && !!cur.get(id) && cur.get(id) !== prevFp[id]);
        const ch = chIds.map((id) => sourceProgressed(id, prevFp[id], cur.get(id)!, own));
        const moved = ch.includes(true);
        if ((n.status === 'planned' || n.status === 'active') && !n.inCycle) noteProgress(chIds, ch);
        // Runnable for the verdict whatever its dependencies say: a root-idle wait holds a node that is not runnable by
        // construction, and an unjudged hold must read couldn't-check (next look scheduled), never idle.
        return { nodeId: n.nodeId, runnable: (n.status === 'planned' || n.status === 'active') && !n.inCycle, coveredByWait: false, linkedOutputsAt: [], progressed: moved, unknown: !moved };
      }
      if (nids.length === 0) return { nodeId: n.nodeId, runnable: n.runnable, coveredByWait: n.heldByWait, linkedOutputsAt: [] };
      const failed = nids.some((id) => !cur.get(id));
      const noBaseline = nids.some((id) => prevFp[id] === undefined);
      const changedIds = nids.filter((id) => prevFp[id] !== undefined && !!cur.get(id) && cur.get(id) !== prevFp[id]);
      const changes = changedIds.map((id) => sourceProgressed(id, prevFp[id], cur.get(id)!, own));
      const moved = changes.includes(true);
      if (n.runnable && !n.heldByWait) noteProgress(changedIds, changes);
      // Progress is decided by fingerprint alone (no clock comparison across machines). Otherwise a failed read,
      // a first look (no baseline yet) or a push whose author can't be told yet is unknown, never a stall.
      return { nodeId: n.nodeId, runnable: n.runnable, coveredByWait: n.heldByWait, linkedOutputsAt: [], progressed: moved, unknown: !moved && (failed || noBaseline || changes.includes('unknown')) };
    });
    // s12 §6: off-tree activity while active nodes stall reads `drifting`: the Chief of Staff's progress evidence since
    // the previous turn end that is not any node's named artifact (its linked sources, or the done item it maps to).
    const sinceTurn = typeof prevTurnEndAt === 'number' ? prevTurnEndAt : null;
    let activity: { at: number[]; couldNotCheck: boolean } = { at: [], couldNotCheck: false };
    if (sinceTurn !== null && this.d.cosActivity) {
      const named = new Set<string>();
      for (const n of view.nodes) { for (const id of rawLinked.get(n.nodeId) ?? []) named.add(id); if (n.doneItemId) named.add(`done:${n.doneItemId}`); }
      let rows: Array<{ at: number; ids: string[]; truncated: boolean }> | null = null;
      try { rows = this.d.cosActivity(key); } catch { rows = null; } // @silent-fallback-ok: unreadable activity is the couldn't-check drift label, never "no activity"
      activity = unlinkedActivity(rows, sinceTurn, named);
    }
    const a = scope ? assessTurn(inputs, sinceTurn ?? 0, activity.at)
      : { verdict: 'couldnt-check' as const, stalledNodes: [], scheduleNext: true };
    const driftLabel = a.verdict === 'stalled' && activity.couldNotCheck ? 'couldnt-check' : null;
    // s12 §3: resource references from the latest turn end (a re-assessment carries the turn's own forward).
    let resourceRefs: string[] = [];
    let refsOn = !!this.d.resourceRefsFor;
    if (refsOn && this.d.resourceRefsGate) { try { refsOn = this.d.resourceRefsGate() === true; } catch { refsOn = false; } } // @silent-fallback-ok: a closed or unreadable gate attaches nothing
    if (refsOn && this.d.resourceRefsFor) {
      if (turn) {
        if (turn.lastMessage) { try { resourceRefs = [...new Set(this.d.resourceRefsFor(turn.lastMessage))].filter((x) => /^[A-Za-z0-9_.:-]{1,64}$/.test(x)).slice(0, 8); } catch { resourceRefs = []; } } // @silent-fallback-ok: no reference attaches no evidence; the look then has none
      } else if (Array.isArray(latest?.resourceRefs)) resourceRefs = (latest!.resourceRefs as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 8);
    }
    // Only the current linked sources are kept; a failed read keeps the last known fingerprint.
    const fingerprints: Record<string, string> = {};
    const turnFingerprints: Record<string, string> = {};
    for (const id of ids) {
      const fp = cur.get(id);
      if (!fp) continue;
      fingerprints[id] = fp.slice(0, 200);
      const turnFp = turn ? fp : turnBase[id];
      if (turnFp) turnFingerprints[id] = turnFp.slice(0, 200);
    }
    const lastTurnEndAt = turn ? turn.at : (typeof latest?.lastTurnEndAt === 'number' ? latest.lastTurnEndAt : now);
    // Re-assessments back off: one interval after a turn end, then doubling to an hour while nothing changes.
    // The backoff resets at a turn end, or when this look saw a change since the LAST look (not since the turn
    // baseline, which a re-assessment never moves: comparing to it would keep reading progress every interval).
    const changedSinceLastLook = ids.some((id) => !!cur.get(id) && lastFp[id] !== undefined && cur.get(id) !== lastFp[id]);
    const step = turn || changedSinceLastLook ? 0 : Math.min((typeof latest?.reassessStep === 'number' ? latest.reassessStep : 0) + 1, 5);
    const nextAssessmentAt = a.scheduleNext ? now + Math.min(this.d.intervalMs * 2 ** step, REASSESS_MAX_MS) : null;
    const priorBaseline = turn ? prevFp : canCompare ? fpOf(latest?.baseFingerprints) : {};
    const baseFingerprints = Object.fromEntries(Object.entries(priorBaseline).filter(([id]) => !!cur.get(id)));
    const fresh = this.d.write({
      type: 'momentum-freshness', conversationKey: key, keyParts: ['freshness'],
      body: {
        conversationKey: key, at: now, lastTurnEndAt, verdict: a.verdict, stalledNodes: a.stalledNodes, nextAssessmentAt, fingerprints, turnFingerprints, reassessStep: step,
        ...(driftLabel ? { driftLabel } : {}),
        ...(resourceRefs.length ? { resourceRefs } : {}),
        eventId: turn ? turn.eventId : (typeof latest?.eventId === 'string' ? latest.eventId : null),
        fingerprintScope: scope?.key ?? null,
        baseFingerprints,
        baseLastTurnEndAt: turn ? (typeof prevTurnEndAt === 'number' ? prevTurnEndAt : null) : canCompare ? (latest?.baseLastTurnEndAt ?? null) : null,
      },
    });
    if (fresh.outcome !== 'emitted') return 'failed';
    // s12 §7: a linked change (a fingerprint change on a node's linked source AND a turn-end assessment of progress) is
    // written to the Chief of Staff journal at once, keyed so it is attributed once.
    if (turn && scope && a.verdict === 'progress' && progressedFp.size > 0 && this.d.recordLinkedProgress) {
      let lp: { outcome: string };
      try { lp = this.d.recordLinkedProgress(key, { changeKey: linkedChangeKey(key, progressedFp), firstObservedAt: new Date(now).toISOString(), attemptKey: scope.attemptKey }, scope.key); } catch { lp = { outcome: 'failed' }; } // @silent-fallback-ok: the turn end is retried, without inheriting its prior observation
      if (lp.outcome !== 'emitted' && lp.outcome !== 'disabled' && lp.outcome !== 'no-project' && lp.outcome !== 'scope-changed') return 'failed';
    }
    const curEpisode = openEpisode(read.entries, key);
    let next: StopEpisode | null;
    if (turn) {
      next = nextEpisode(curEpisode, { conversationKey: key, tmuxSession: turn.tmuxSession, at: turn.at, framework: turn.framework, eventId: turn.eventId }, a);
    } else {
      // A re-assessment closes an open episode on progress or when nothing is runnable; a due re-assessment or a release
      // opens one on a stall.
      next = curEpisode && (a.verdict === 'progress' || a.verdict === 'idle') ? { ...curEpisode, closedAtMs: now } : null;
      // Only after a real turn end (a freshness written at one) at least one interval ago: the session ended its turn
      // and has stayed quiet, so the stall is real and a wake can't land mid-turn. Dated now, so a reopened stall never
      // reuses (and overwrites) a closed episode's key or inherits its spent attempts.
      // (A due re-assessment waits one interval of quiet; a judge's release needs only the real turn end, since the
      // receiving side still drops a wake for a session that is mid-turn.)
      const quietSinceTurnEnd = typeof latest?.eventId === 'string' && typeof latest?.lastTurnEndAt === 'number' && now - latest.lastTurnEndAt >= (opts.quietForMs ?? 0);
      // And only once the project has a previous turn end with a baseline for the stalled nodes' sources: after a first
      // turn end there is nothing to compare that turn against, so quiet after it is not a stall since the previous
      // turn end (§6), and it never opens an episode.
      const prevBase = baseFingerprints;
      const turnBaselined = canCompare && typeof latest?.baseLastTurnEndAt === 'number' && a.stalledNodes.every((nid) => (linked.get(nid) ?? []).every((id) => prevBase[id] !== undefined));
      if (!next && !curEpisode && opts.openOnStall && quietSinceTurnEnd && turnBaselined && (a.verdict === 'stalled' || a.verdict === 'drifting')) {
        next = nextEpisode(null, { conversationKey: key, tmuxSession: '', at: now, framework: '', eventId: `reassess:${now}` }, a);
      }
    }
    if (!next) return 'ok';
    // An unreadable pause writes no stop-record either (§4.2, the same side the wake path takes).
    let paused = false;
    try { paused = this.d.isOwnerPaused?.(key) === true; } catch (err) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.capture.ownerPause', primary: 'Read whether the owner paused this project', fallback: 'Treat the project as paused (write no stop-record)', reason: `owner-pause read failed: ${err instanceof Error ? err.message : String(err)}`, impact: 'No stall episode is opened for this project this pass, so a real stall waits for a later assessment.' });
      paused = true;
    }
    if (paused && next.closedAtMs === null) return 'ok';
    let excerpt: string | null = null;
    if (turn?.lastMessage && next.closedAtMs === null) {
      const s = this.d.scrub(turn.lastMessage);
      // A scrub that failed or cut the text writes no excerpt at all (§6).
      excerpt = s.error || s.truncated ? null : Buffer.from(s.text, 'utf8').subarray(0, EXCERPT_MAX_BYTES).toString('utf8');
    }
    const stop = this.d.write({
      type: 'stop-record', conversationKey: key, keyParts: ['stop', next.episodeKey],
      body: { ...next, excerpt, checkpointRef: next.closedAtMs === null && turn ? this.d.checkpointRef(turn.claudeSessionId) : null },
    });
    return stop.outcome === 'emitted' ? 'ok' : 'failed';
  }
}

/**
 * Does a changed fingerprint count as the project's progress? For a PR (`STATE:HEAD:AUTHOR`, the author being the
 * head commit's): a state change always does; a new head when its commit is by one of the agent's own logins, and
 * `unknown` while that can't be told (login not known yet, or no author on the commit). Every other source: any change.
 * Known limit: every session of one agent shares its GitHub login, so another session of the same agent pushing to
 * a PR this node names counts too; per-session push attribution is not recorded by any source today.
 */
/** A PR author as stored in a capture fingerprint: a short hash, so a long email can't push it past the stored cap. */
export function authorToken(author: string): string {
  return author ? `h-${crypto.createHash('sha256').update(author.toLowerCase()).digest('hex').slice(0, 16)}` : '';
}

export function sourceProgressed(id: string, before: string, after: string, ownLogins: ReadonlySet<string> | null): boolean | 'unknown' {
  if (!id.startsWith('pr:')) return true;
  const [s0, h0 = ''] = before.split(':');
  const [s1, h1 = '', author = ''] = after.split(':');
  if (s0 !== s1) return true;
  // Only a new head counts (a stored fingerprint from before the author was added differs in format only).
  if (h0 === h1) return false;
  if (ownLogins === null || author === '') return 'unknown';
  if (author.startsWith('h-')) return [...ownLogins].some((o) => authorToken(o) === author);
  return ownLogins.has(author) || ownLogins.has(author.toLowerCase());
}

/** Source ids are record keys; a long one is bound to the validator's limit by a stable hash. */
export function boundSourceId(id: string): string {
  return id.length <= 120 ? id : `${id.slice(0, 40)}#${crypto.createHash('sha256').update(id).digest('hex').slice(0, 32)}`;
}

export interface WakeDeps {
  enabled: () => boolean;
  holdsLease: () => boolean;
  readUnion: () => MomentumUnionRead;
  write: (r: CaptureRecord) => { outcome: string };
  linkedProgressAttempt?: CaptureDeps['linkedProgressAttempt'];
  /** The Chief of Staff attempt path. */
  claim: (input: { conversationKey: string; action: 'restart-inject'; payload: { text: string }; beforeEffect?: (intentKey?: string) => boolean }) => Promise<ClaimOutcome>;
  isOwnerPaused: (conversationKey: string) => boolean;
  /** True when the Chief of Staff has parked this project (its own brake). */
  isParked: (conversationKey: string) => boolean;
  /** Refresh a project's freshness (the capture service's reassessment), so a wake isn't refused as lagging. */
  reassess?: (conversationKey: string) => Promise<boolean>;
  /** The Chief of Staff's next-action time for this project (ms), or null: a deferral is held until then. */
  nextActionAllowedAt?: (conversationKey: string) => number | null;
  /** Is the project's session mid-turn right now? true = definitely working; false/null = idle or unknown. */
  sessionWorking?: (conversationKey: string) => Promise<boolean | null>;
  intervalMs: number;
  now?: () => number;
}

export type ClaimOutcome = { outcome: string; reason?: string; result?: unknown };

/** What a claim actually did: a routed claim carries the owning machine's own outcome. */
export function claimVerdict(out: ClaimOutcome): { sent: boolean; reason: string | null } {
  if (out.outcome === 'started') return { sent: true, reason: null };
  if (out.outcome === 'routed') {
    const r = out.result as { outcome?: unknown; reason?: unknown } | null | undefined;
    if (r && r.outcome === 'started') return { sent: true, reason: null };
    const why = r && typeof r.reason === 'string' ? r.reason : r && typeof r.outcome === 'string' ? r.outcome : 'routed-unknown';
    return { sent: false, reason: `routed:${why}`.slice(0, 200) };
  }
  return { sent: false, reason: (out.reason ?? out.outcome).slice(0, 200) };
}

export function latestWake(entries: ReadonlyArray<MomentumUnionEntry>, key: string, episodeKey: string): (WakeIntent & { refusedAt?: number }) | null {
  let best: Latest<Record<string, unknown>> | null = null;
  for (const v of latestBy(entries, 'wake-intent', key, (b) => (typeof b.id === 'string' && b.episodeKey === episodeKey ? b.id : null)).values()) {
    if (!best || Number(v.value.attempt) > Number(best.value.attempt) || (Number(v.value.attempt) === Number(best.value.attempt) && compareHlc(v.hlc, best.hlc) > 0)) best = v;
  }
  return best ? (best.value as unknown as WakeIntent & { refusedAt?: number }) : null;
}

export function wakeBrief(ep: StopEpisode, wakeId: string): string {
  return [
    `[Project Momentum] Your project has runnable steps with no progress since your last turn: ${ep.stalledNodes.join(', ') || 'see your tree'}.`,
    'If you are blocked, record the wait (POST /work/projects/<key>/momentum/waits) with its evidence. Otherwise, continue the next step.',
    `[momentum-episode ${ep.episodeKey}] [momentum-wake ${wakeId}]`,
  ].join(' ');
}

/** How long a stall's wake may wait for a session that reads as working before it is sent anyway. */
const WORKING_HOLD_MAX_MS = 60 * 60_000;

export class MomentumWakeService {
  private ticking = false;
  constructor(private readonly d: WakeDeps) {}
  private now(): number { return this.d.now ? this.d.now() : Date.now(); }

  private record(key: string, w: WakeIntent & Record<string, unknown>): boolean {
    return this.d.write({ type: 'wake-intent', conversationKey: key, keyParts: ['wake', w.id], body: w }).outcome === 'emitted';
  }

  /**
   * Ladder evidence (feature-ladders `projectMomentum`), a signal only. `wake-sent` is the denominator; a settle is
   * `wake-turn-started` / `wake-lost` only for a wake whose send was recorded (an unconfirmed mint settles under its own
   * reason, outside the ratios); a refusal or deferral is counted once per wake id.
   */
  private evidence(key: string, w: WakeIntent & Record<string, unknown>, reason: string): void {
    try {
      const input = { kind: (reason === 'wake-lost' || reason === 'wake-refused' || reason === 'wake-declined' ? 'held' : 'fired') as 'held' | 'fired', reason, subject: key, context: { attempt: Number(w.attempt) || 0 } };
      if (reason === 'wake-refused' || reason === 'wake-declined') featureEvidence.recordAtMostEvery('projectMomentum', `${reason}:${w.id}`, 24 * 3_600_000, input);
      else featureEvidence.record('projectMomentum', input);
    } catch { /* @silent-fallback-ok: evidence is a signal; the wake record is the authority */ }
  }

  async tick(): Promise<{ sent: number; refused: number; checkedBack: number } | null> {
    if (this.ticking || !this.d.enabled() || !this.d.holdsLease()) return null;
    this.ticking = true;
    try {
      const read = this.d.readUnion();
      if (!read.complete) return null;
      const now = this.now();
      let sent = 0; let refused = 0; let checkedBack = 0;
      const keys = [...new Set(read.entries.filter((e) => e.data.recordType === 'stop-record').map((e) => String(e.data.conversationKey)))];
      for (const key of keys) {
        const ep = openEpisode(read.entries, key);
        if (!ep) continue;
        const prior = latestWake(read.entries, key, ep.episodeKey);
        const fresh = latestFreshness(read.entries, key);
        const lastTurnEnd = typeof fresh?.lastTurnEndAt === 'number' ? fresh.lastTurnEndAt : 0;
        let attempt = 1;
        if (prior) {
          if (prior.state === 'sent' || prior.state === 'minted') {
            // A mint whose send result was never recorded may have gone out: never resend it. Both settle at the
            // check-back: a turn end after the send means the wake landed; none means it is lost.
            if (now < prior.checkBackAt) continue;
            const turnSince = lastTurnEnd > (prior.sentAt ?? prior.mintedAt);
            // A long woken turn hasn't ended yet: not lost (that would spend another attempt and push toward park).
            if (!turnSince && this.d.sessionWorking) {
              let working: boolean | null = null;
              try { working = await this.d.sessionWorking(key); } catch { working = null; } // @silent-fallback-ok: unknown settles as before
              // Working at the check-back: the wake started a turn. Settle it as turn-started (never lost, which would
              // spend another attempt on an inject the receiver drops).
              if (working === true) {
                if (this.record(key, { ...prior, state: 'turn-started', reason: 'session-working' } as WakeIntent & Record<string, unknown>)) { this.evidence(key, prior as WakeIntent & Record<string, unknown>, prior.state === 'sent' ? 'wake-turn-started' : 'wake-unconfirmed-settled'); checkedBack++; }
                continue;
              }
            }
            if (!this.record(key, { ...prior, state: turnSince ? 'turn-started' : 'lost' })) continue;
            this.evidence(key, prior as WakeIntent & Record<string, unknown>, prior.state === 'sent' ? (turnSince ? 'wake-turn-started' : 'wake-lost') : 'wake-unconfirmed-settled');
            checkedBack++;
            if (turnSince) continue; // the woken turn ended; the next tick treats it as turn-started
            attempt = prior.attempt + 1;
          } else if (prior.state === 'turn-started') {
            // The woken turn ended and the episode is still open (that turn made no progress): one interval later,
            // the next attempt may go out under the same brakes. A turn still running (no turn end since the wake) waits,
            // for at most an hour: a session that reads as working for good (a background process under its pane) must
            // not hide a stall, so after that the next attempt goes out and the attempts cap brings in the Chief of Staff.
            const since = prior.sentAt ?? prior.mintedAt;
            if (lastTurnEnd <= since) { if (now - since < WORKING_HOLD_MAX_MS) continue; }
            else if (now - lastTurnEnd < this.d.intervalMs) continue;
            attempt = prior.attempt + 1;
          } else if (prior.state === 'lost') {
            attempt = prior.attempt + 1;
          } else if (prior.state === 'declined') {
            // Deferred by the Chief of Staff's backoff (next-action-not-allowed): held until that time, at least
            // 30 minutes, and retried as the SAME attempt, so a long backoff doesn't spend the episode's attempts.
            // The next-action time is re-read every pass, so a linked change that brings the repeat-wake floor in
            // (s12 §7) pulls a held intent forward at once (never inside the 30-minute floor).
            let until = (prior.refusedAt ?? prior.mintedAt) + REFUSED_RETRY_MS;
            try { const t = this.d.nextActionAllowedAt?.(key) ?? null; if (t !== null && Number.isFinite(t)) until = Math.max(until, t); } catch { /* @silent-fallback-ok: the 30-minute floor still holds */ }
            if (now < until) continue;
            attempt = prior.attempt;
          } else {
            // refused: retry no sooner than 30 minutes, as the next attempt
            if (now - (prior.refusedAt ?? prior.mintedAt) < REFUSED_RETRY_MS) continue;
            attempt = prior.attempt + 1;
          }
        }
        if (attempt > MAX_WAKE_ATTEMPTS) continue; // the episode's attempts are spent: the Chief of Staff's own checks take it from here
        let paused = true;
        try { paused = this.d.isOwnerPaused(key); } catch { paused = true; } // unreadable: don't wake (the safe side)
        if (paused) continue;
        let parked = true;
        try { parked = this.d.isParked(key); } catch { parked = true; }
        if (parked) continue; // the Chief of Staff's own brake: a parked project goes to the Chief of Staff, not woken
        // The attempt path refuses a lagging fold: refresh the assessment first when it is getting old.
        if (!fresh || typeof fresh.at !== 'number' || now - fresh.at > FRESH_FOR_WAKE_MS) {
          if (this.d.reassess) { try { await this.d.reassess(key); } catch { /* @silent-fallback-ok: the next tick tries again */ } }
          continue;
        }
        // A session the owning machine reports as mid-turn is not woken yet: the wake waits for its turn to end, so it
        // never spends a Chief of Staff restart attempt (and its backoff) on an inject the receiver would drop.
        // (Not again after a wake that already waited its hour on a session reading as working, while no turn has ended
        // since: that hour is spent. After a real turn end the hold applies again.)
        const holdSpent = prior?.reason === 'session-working' && lastTurnEnd <= (prior.sentAt ?? prior.mintedAt);
        if (this.d.sessionWorking && !holdSpent) {
          let working: boolean | null = null;
          try { working = await this.d.sessionWorking(key); } catch { working = null; } // @silent-fallback-ok: unknown proceeds; the receiver still gates
          // Bounded, from durable times (a restart or a lease move never restarts it): an hour after the later of the
          // stall and the session's last turn end, it is sent anyway, in case the turn is hung or the session reads as
          // working for good; the receiver still drops it if a turn really is running.
          if (working === true && now - Math.max(ep.idleStartMs, lastTurnEnd) < WORKING_HOLD_MAX_MS) continue;
        }
        const beforeEffect = (intentKey?: string): boolean => {
          const current = this.d.readUnion();
          if (!current.complete) return false;
          const currentEpisode = openEpisode(current.entries, key);
          const currentFresh = latestFreshness(current.entries, key);
          if (currentEpisode?.episodeKey !== ep.episodeKey || currentEpisode.lastEventId !== ep.lastEventId ||
              !currentFresh || JSON.stringify(currentFresh) !== JSON.stringify(fresh) ||
              typeof currentFresh.at !== 'number' || this.now() - currentFresh.at > FRESH_FOR_WAKE_MS) return false;
          if (!this.d.linkedProgressAttempt) return false;
          const scope = this.d.linkedProgressAttempt(key, intentKey);
          return !!scope && scope.key === currentFresh.fingerprintScope &&
            (currentFresh.verdict === 'stalled' || currentFresh.verdict === 'drifting');
        };
        let eligible = false;
        try { eligible = beforeEffect(); } catch { eligible = false; } // @silent-fallback-ok: unreadable wake evidence refuses
        if (!eligible) {
          if (this.d.reassess) { try { await this.d.reassess(key); } catch { /* @silent-fallback-ok: the wake remains withheld */ } }
          continue;
        }
        const w = mintWake(ep, attempt, now, this.d.intervalMs);
        if (!this.record(key, w as WakeIntent & Record<string, unknown>)) continue; // the intent must be durable before the wake goes out
        let out: ClaimOutcome;
        try { out = await this.d.claim({ conversationKey: key, action: 'restart-inject', payload: { text: wakeBrief(ep, w.id) }, beforeEffect }); } catch (err) {
          // The claim threw (a lost reply): the wake may have gone out. It stays minted, is never resent, and its
          // check-back settles it like a sent wake (a turn end after it means it landed).
          const at = this.now();
          if (this.record(key, { ...w, state: 'minted', reason: `claim-unconfirmed:${(err as Error)?.message ?? 'x'}`.slice(0, 120), sentAt: at, checkBackAt: at + this.d.intervalMs } as WakeIntent & Record<string, unknown>)) this.evidence(key, w as WakeIntent & Record<string, unknown>, 'wake-unconfirmed');
          continue;
        }
        const v = claimVerdict(out);
        const at = this.now();
        const deferred = !v.sent && /next-action-not-allowed/.test(v.reason ?? '');
        if (this.record(key, { ...w, state: v.sent ? 'sent' : deferred ? 'declined' : 'refused', reason: v.reason, sentAt: at, checkBackAt: at + this.d.intervalMs, ...(v.sent ? {} : { refusedAt: at }) })) {
          this.evidence(key, w as WakeIntent & Record<string, unknown>, v.sent ? 'wake-sent' : deferred ? 'wake-declined' : 'wake-refused');
        }
        if (v.sent) sent++; else refused++;
      }
      return { sent, refused, checkedBack };
    } finally { this.ticking = false; }
  }
}
