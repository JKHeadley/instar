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
import { foldProjectMomentum, type MomentumUnionEntry, type FoldedNode } from './ProjectMomentumFold.js';
import type { MomentumUnionRead } from './ProjectMomentumUnion.js';
import { assessTurn, nextEpisode, mintWake, type StopEpisode, type WakeIntent } from './MomentumStall.js';
import type { MomentumTurnEndQueue, TurnEndEvent } from './MomentumTurnEndQueue.js';
import { compareHlc } from './TopicPinReplicatedStore.js';
import crypto from 'node:crypto';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';
import type { HlcTimestamp } from './HybridLogicalClock.js';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';
import { receiptStep, chainStep, closeStallFor, episodeKeyForTurn, ownerHoldFor, s10Evidence, wakeIntentById, replicatedMode, replicatedReservation, receiptsListing, type S10CaptureDeps } from './MomentumS10.js';

export const EXCERPT_MAX_BYTES = 8 * 1024;
export const REFUSED_RETRY_MS = 30 * 60_000;
export const MAX_EVENT_FAILURES = 5;
export const MAX_WAKE_ATTEMPTS = 6;
export const REASSESS_MAX_MS = 60 * 60_000;
/** A wake goes out only on an assessment newer than this, well inside the attempt path's 30-minute lagging-fold window. */
export const FRESH_FOR_WAKE_MS = 15 * 60_000;

export interface CaptureRecord { type: 'momentum-freshness' | 'stop-record' | 'wake-intent' | 'momentum-state'; conversationKey: string; keyParts: string[]; body: Record<string, unknown> }

import { assessmentState } from './ProjectMomentumRecords.js';
export interface AssessmentLetters {
  send(key: string, step: 'owner' | 'chief', count: number, current: () => boolean): Promise<{ phase: string; messageId?: string }>;
}


// Freshness can advance on a skipped scan or while a peer is unreadable.
// Compare the assessment clocks inside each machine's newest row.
export function latestAssessment(entries: ReadonlyArray<MomentumUnionEntry>, key: string) {
  const rows = latestBy(entries, 'momentum-freshness', key, (_, origin) => origin);
  let best: ReturnType<typeof assessmentState>;
  let clock: HlcTimestamp | undefined;
  for (const { value, hlc } of rows.values()) {
    const run = assessmentState(value.assessment);
    if (run && best && run.at === best.at && run.first === best.first && run.count === best.count) {
      best.owner ||= run.owner;
      best.chief ||= run.chief;
      if (run.fallback) best.fallback = true;
      if (clock && compareHlc(hlc, clock) > 0) clock = hlc;
      continue;
    }
    if (run && (!best || run.at > best.at || (run.at === best.at && clock && compareHlc(hlc, clock) > 0))) {
      best = run;
      clock = hlc;
    }
  }
  return best;
}
export interface CaptureDeps {
  assessmentLetters?: AssessmentLetters;
  assessmentUnion?: () => MomentumUnionRead;
  canSendAssessment?: () => boolean;
  enabled: () => boolean;
  readUnion: () => MomentumUnionRead;
  write: (r: CaptureRecord) => { outcome: string };
  /**
   * Read the current fingerprint of each linked source (`pr:<n>`, `ci-run:<id>`, evidence source ids) on this
   * machine; null for a read that failed. Progress is a fingerprint that differs from the one the previous turn
   * end recorded, so any machine can assess any turn from the replicated freshness records.
   */
  readFingerprints: (sourceIds: string[]) => Promise<Map<string, string | null>>;
  /** The project's own numbers that count for one of its steps. Absent or unreadable: none, the other sources decide alone. */
  stepMarks?: (conversationKey: string) => StepMark[];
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
  /**
   * Project Momentum S10 (docs/specs/project-momentum-s10-continuation.md §3, §5): the receipt-first capture, the
   * per-turn S10 episode and the turn-end trigger, for bindings in S10 (or draining) mode. Absent: S7 exactly.
   */
  s10?: S10CaptureDeps;
}

/** The turn being assessed: the queue event's fields the assessment reads, plus the event itself (S10). */
type AssessTurn = { eventId: string; at: number; tmuxSession: string; framework: string; lastMessage: string | null; claudeSessionId: string | null; event?: TurnEndEvent };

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

function latestBy<T>(entries: ReadonlyArray<MomentumUnionEntry>, type: string, key: string, pick: (b: Record<string, unknown>, origin: string) => string | null): Map<string, Latest<Record<string, unknown>>> {
  const out = new Map<string, Latest<Record<string, unknown>>>();
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; writerRole?: string; body?: Record<string, unknown>; hlc?: HlcTimestamp };
    if (d.recordType !== type || d.conversationKey !== key || d.writerRole !== 'server' || !d.body || !d.hlc) continue;
    const id = pick(d.body, e.origin);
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

/** One of the project's own numbers, linked to the step it counts for (ProjectMetricsService.stepMarks). */
export interface StepMark {
  nodeId: string;
  sourceId: string;
  /** The best value was measured recently enough to count now. An old one waits for a new reading. */
  fresh: boolean;
}

/** Used values kept for numbers a look does not find: three results, a few steps, a version or two each. */
const MISSING_NUMBERS_KEPT = 20;

const isNumber = (id: string): boolean => id.startsWith('metric:');

/** The linked source ids for a node: its own named check target, its measured numbers, and the evidence of waits holding it. */
export function linkedSources(node: { nodeId: string; check: { type: string; spec: string } }, waits: ReadonlyArray<{ holds: string[]; evidence: Array<{ type: string; ref: string }> }>, marks: ReadonlyArray<StepMark> = []): string[] {
  const ids: string[] = [];
  if (node.check.type === 'pr-merged' && /^\d{1,7}$/.test(node.check.spec)) ids.push(`pr:${node.check.spec}`);
  if (node.check.type === 'ci-green' && /^\d{1,20}$/.test(node.check.spec)) ids.push(`ci-run:${node.check.spec}`);
  for (const w of waits) if (w.holds.includes(node.nodeId)) for (const ev of w.evidence) if (ev.type !== 'message-ref') ids.push(`${ev.type}:${ev.ref}`);
  for (const m of marks) if (m.nodeId === node.nodeId) ids.push(m.sourceId);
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
      this.s10Skipped(e);
      return true; // skip it: the next turn end, the reassessment pass and the stopgap still cover the project
    });
  }

  /** Assess one turn end. True once its records are durably accepted (or there is nothing to record). */
  async handle(e: TurnEndEvent): Promise<boolean> {
    return (await this.assess(e.conversationKey, this.turnOf(e))) === 'ok';
  }

  private turnOf(e: TurnEndEvent): AssessTurn {
    return { eventId: e.id, at: e.at, tmuxSession: e.tmuxSession, framework: e.framework, lastMessage: e.lastMessage, claudeSessionId: e.claudeSessionId, event: e };
  }

  /**
   * s10 §3, R83: a turn end skipped after five tries leaves a permanently unknown scan. Its freshness says
   * `receiptScan: unknown` and a held reservation gets an unknown `local-receipt` row, so a cancel never reads it as none.
   */
  private s10Skipped(e: TurnEndEvent): void {
    const s10 = this.d.s10;
    if (!s10) return;
    try {
      if (s10.ledger.held(e.conversationKey)) {
        s10.ledger.recordLocalReceipt(e.conversationKey, { turnId: e.turnId ?? e.id, turnSeq: e.turnSeq ?? 0, captureMachineId: s10.machineId, scan: 'unknown', deliveries: [], turnEndAt: e.at, at: this.now() });
      }
      const read = this.d.readUnion();
      const latest = read.complete ? latestFreshness(read.entries, e.conversationKey) : null;
      const all = this.d.assessmentUnion?.() ?? read;
      const assessment = latestAssessment(all.complete ? all.entries : read.entries, e.conversationKey);
      if (latest) this.d.write({ type: 'momentum-freshness', conversationKey: e.conversationKey, keyParts: ['freshness'], body: { ...latest, assessment, conversationKey: e.conversationKey, at: this.now(), turnRef: e.turnId ?? null, ...(typeof e.turnSeq === 'number' ? { turnSeq: e.turnSeq } : {}), captureMachineId: s10.machineId, receiptScan: 'unknown' } });
      s10Evidence('scan-unknown', e.conversationKey, { reason: 'skipped' });
    } catch (err) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.s10.skipped', primary: 'Record a skipped turn end as an unknown scan', fallback: 'Leave it unrecorded', reason: `write failed: ${err instanceof Error ? err.message : String(err)}`, impact: 'A held delivery may wait for the capture-unavailable or repair path instead of the outcome-unknown rule.' }, e.conversationKey);
    }
  }

  /** s10 §2: the binding's mode for a turn end on this (owning) machine; `null` when S10 is not wired. */
  private s10ModeFor(key: string, e: TurnEndEvent | undefined): 's7' | 's10' | 'draining' | null {
    const s10 = this.d.s10;
    if (!s10 || !e) return null;
    try {
      const mode = s10.decideMode(key, e, !s10.ledger.held(key));
      return mode;
    } catch (err) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.s10.mode', primary: 'Decide the binding mode at a turn end', fallback: 'Assess this turn end the S7 way', reason: `mode decision failed: ${err instanceof Error ? err.message : String(err)}`, impact: 'This turn end is assessed as in S7; the next turn end decides the mode again.' }, key);
      return null;
    }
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
  async released(conversationKey: string, candidates: string[] = []): Promise<boolean> {
    return (await this.assess(conversationKey, null, { openOnStall: true, candidates })) === 'ok';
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

  private readonly assessing = new Set<string>();

  // One turn may be assessed many times. Replicas retain only the newest freshness row.
  private async advanceRun(key: string, now: number, verdict: string, local: ReadonlyArray<MomentumUnionEntry>) {
    const read = (this.d.assessmentUnion ?? this.d.readUnion)();
    if (!read.complete) {
      // Partial peer history must never hold the local turn queue.
      return verdict === 'couldnt-check' ? latestAssessment(local, key)
        : { at: now, first: now, count: 0, owner: false, chief: false };
    }
    const prior = latestAssessment(read.entries, key);
    if (prior && prior.at >= now) return prior;
    const miss = verdict === 'couldnt-check';
    const count = miss ? (prior?.count ?? 0) + 1 : 0;
    const run = { at: now, count, first: count > 1 ? prior!.first : now,
      fallback: count > 1 && !!prior?.fallback, owner: count > 1 && !!prior?.owner, chief: count > 1 && !!prior?.chief };
    const letters = this.d.assessmentLetters;
    if (!letters || !miss || run.fallback) return run;
    const dueOwner = count >= 3 && !run.owner;
    const dueChief = now - run.first >= 86_400_000 && !run.chief;
    if (!dueOwner && !dueChief) return run;

    // A newer assessment may arrive while the recipient is being resolved,
    // even if the outer freshness row is still the same local skipped scan.
    let observed = prior;
    let changed = false;
    let incomplete = false;
    const current = () => {
      const check = (this.d.assessmentUnion ?? this.d.readUnion)();
      if (check.complete) observed = latestAssessment(check.entries, key);
      else incomplete = true;
      if (incomplete || observed?.at !== prior?.at || observed?.first !== prior?.first ||
          observed?.count !== prior?.count || observed?.owner !== prior?.owner ||
          observed?.chief !== prior?.chief || observed?.fallback !== prior?.fallback) changed = true;
      return !changed && this.d.enabled() && !!this.d.canSendAssessment?.();
    };
    const send = async (step: 'owner' | 'chief') => {
      try {
        const result = await letters.send(key, step, count, current);
        if (['received', 'queued', 'relaying', 'delivered', 'read'].includes(result.phase)) run[step] = true;
        return result.phase;
      } catch (err) {
        momentumDegradationReporter.report({ feature: 'ProjectMomentum.assessment', primary: 'Send an internal assessment letter',
          fallback: 'Retry on the next unreadable assessment', reason: err instanceof Error ? err.message : String(err),
          impact: 'The assessment remains visible without a confirmed handoff.' }, key);
        return 'failed';
      }
    };
    const missing = dueOwner && current() && await send('owner') === 'missing';
    if (!run.chief && (missing || dueChief) && current()) await send('chief');
    if (missing && run.chief) run.fallback = true;
    current();
    if (!changed) return run;
    if (!observed || observed.at >= now || !observed.count) return observed;
    const sameRun = observed.first === run.first;
    return { ...observed, at: incomplete ? observed.at : now, count: observed.count + (incomplete ? 0 : 1),
      owner: observed.owner || (sameRun && run.owner), chief: observed.chief || (sameRun && run.chief),
      fallback: !!observed.fallback || (sameRun && run.fallback) };
  }

  private async assess(key: string, turn: AssessTurn | null, opts: { openOnStall?: boolean; quietForMs?: number; candidates?: string[] } = {}): Promise<'ok' | 'retry' | 'failed'> {
    if (this.assessing.has(key)) return 'retry';
    this.assessing.add(key);
    try { return await this.assessOnce(key, turn, opts); }
    finally { this.assessing.delete(key); }
  }

  private async assessOnce(key: string, turn: AssessTurn | null, opts: { openOnStall?: boolean; quietForMs?: number; candidates?: string[] } = {}): Promise<'ok' | 'retry' | 'failed'> {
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
        const w = this.d.write({ type: 'momentum-freshness', conversationKey: key, keyParts: ['freshness'], body: { ...latest, assessment: { at: now, first: now, count: 0, owner: false, chief: false }, conversationKey: key, at: now, verdict: 'idle', stalledNodes: [], nextAssessmentAt: null } });
        return w.outcome === 'emitted' ? 'ok' : 'failed';
      }
      return 'ok';
    }
    // Each snapshot belongs to one binding and restart attempt. A retry starts a fresh observation.
    const fpOf = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, string>;
    const retryingTurn = !!turn && (latest?.eventId === turn.eventId || this.failures.has(turn.eventId));
    let marks: StepMark[] = [];
    try { marks = this.d.stepMarks?.(key) ?? []; } catch { marks = []; } // @silent-fallback-ok: without the numbers a step is judged by its other sources, as before
    const rawLinked = new Map(view.nodes.map((n) => [n.nodeId, linkedSources(n, view.waits, marks)]));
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
    // A measured number has its own start value: the best one a look has already used, in a turn or between two. So one
    // step forward counts once. An improvement too old to count is not used up, and neither is one no look could read.
    // The same turn end tried again after its progress was written: its number is used, so nothing new can be said.
    const creditedTurn = !!turn && latest?.eventId === turn.eventId && latest?.verdict === 'progress';
    const usedNumbers = sameScope ? fpOf(latest?.fingerprints) : {};
    const before = (id: string): string | undefined => (isNumber(id) ? usedNumbers[id] : prevFp[id]);
    const freshNumbers = new Set(marks.filter((m) => m.fresh).map((m) => boundSourceId(m.sourceId)));
    const progressOf = (id: string): boolean | 'unknown' => (!isNumber(id) || freshNumbers.has(id)) && sourceProgressed(id, before(id)!, cur.get(id)!, own);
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
        const chIds = hids.filter((id) => before(id) !== undefined && !!cur.get(id) && cur.get(id) !== before(id));
        const ch = chIds.map(progressOf);
        const moved = ch.includes(true);
        if ((n.status === 'planned' || n.status === 'active') && !n.inCycle) noteProgress(chIds, ch);
        // Runnable for the verdict whatever its dependencies say: a root-idle wait holds a node that is not runnable by
        // construction, and an unjudged hold must read couldn't-check (next look scheduled), never idle.
        return { nodeId: n.nodeId, runnable: (n.status === 'planned' || n.status === 'active') && !n.inCycle, coveredByWait: false, linkedOutputsAt: [], progressed: moved, unknown: !moved };
      }
      if (nids.length === 0) return { nodeId: n.nodeId, runnable: n.runnable, coveredByWait: n.heldByWait, linkedOutputsAt: [] };
      // A number only ever adds progress: without a reading or a start value yet, the step reads as it did before.
      const others = nids.filter((id) => !isNumber(id));
      const failed = others.some((id) => !cur.get(id));
      const noBaseline = others.some((id) => prevFp[id] === undefined) || (creditedTurn && others.length < nids.length);
      const changedIds = nids.filter((id) => before(id) !== undefined && !!cur.get(id) && cur.get(id) !== before(id));
      const changes = changedIds.map(progressOf);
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
    // Only the current linked sources are kept, and the used values of numbers not seen now; a failed read keeps the last known fingerprint.
    const fingerprints: Record<string, string> = {};
    const turnFingerprints: Record<string, string> = {};
    for (const id of ids) {
      const fp = cur.get(id);
      if (!fp || isNumber(id)) continue;
      fingerprints[id] = fp.slice(0, 200);
      const turnFp = turn ? fp : turnBase[id];
      if (turnFp) turnFingerprints[id] = turnFp.slice(0, 200);
    }
    // The used numbers: a fresh improvement moves the value on, everything else leaves it, also a look that read no number.
    // One that is missing now (its reader changed for a while) keeps its value for its return. The newest few stay, written
    // before the current ones, so the oldest version leaves first and the record keeps within its 200 names.
    const missing = Object.keys(usedNumbers).filter((id) => isNumber(id) && !ids.includes(id));
    const room = Math.max(0, Math.min(MISSING_NUMBERS_KEPT, 200 - ids.length));
    for (const id of missing.slice(Math.max(0, missing.length - room))) fingerprints[id] = usedNumbers[id];
    for (const id of ids.filter(isNumber)) {
      const was = usedNumbers[id], fp = cur.get(id);
      const used = was === undefined || (!!fp && progressOf(id) === true) ? fp : was;
      if (used) fingerprints[id] = used.slice(0, 200);
    }
    const lastTurnEndAt = turn ? turn.at : (typeof latest?.lastTurnEndAt === 'number' ? latest.lastTurnEndAt : now);
    // Re-assessments back off: one interval after a turn end, then doubling to an hour while nothing changes.
    // The backoff resets at a turn end, or when this look saw a change since the LAST look (not since the turn
    // baseline, which a re-assessment never moves: comparing to it would keep reading progress every interval).
    const changedSinceLastLook = ids.some((id) => {
      const fp = isNumber(id) ? fingerprints[id] : cur.get(id);
      return !!fp && lastFp[id] !== undefined && fp !== lastFp[id];
    });
    const step = turn || changedSinceLastLook ? 0 : Math.min((typeof latest?.reassessStep === 'number' ? latest.reassessStep : 0) + 1, 5);
    const nextAssessmentAt = a.scheduleNext ? now + Math.min(this.d.intervalMs * 2 ** step, REASSESS_MAX_MS) : null;
    const priorBaseline = turn ? prevFp : canCompare ? fpOf(latest?.baseFingerprints) : {};
    const baseFingerprints = Object.fromEntries(Object.entries(priorBaseline).filter(([id]) => !!cur.get(id) && !isNumber(id)));
    // ── s10 §3: receipt first. The receipt is written (and must be emitted) before the freshness and the stop-record. ──
    const mode = turn ? this.s10ModeFor(key, turn.event) : null;
    const s10Turn = !!turn?.event && (mode === 's10' || mode === 'draining') && !!this.d.s10;
    const linkedProgress = a.verdict === 'progress' && progressedFp.size > 0;
    let rs: ReturnType<typeof receiptStep> | null = null;
    if (s10Turn) {
      rs = receiptStep(this.d.s10!, key, turn!.event!, (r) => this.d.write(r as unknown as CaptureRecord), linkedProgress, now);
      if (!rs.ok) return 'failed';
      // A draining binding finishes its drain once its reservation settled (§4.3).
      if (mode === 'draining' && this.d.s10!.ledger.finishDrainIfSettled(key)) this.d.s10!.publishReservation(key);
    }
    const candidates = new Set(opts.candidates);
    if (typeof latest?.releasedNode === 'string') candidates.add(latest.releasedNode);
    const releasedNode = !turn && a.verdict === 'stalled'
      ? view.nodes.find(n => candidates.has(n.nodeId) && a.stalledNodes.includes(n.nodeId) && readyContinuationStep(n) &&
          n.check.type !== 'owner-confirms')?.nodeId
      : undefined;
    const assessment = await this.advanceRun(key, now, a.verdict, read.entries);
    const fresh = this.d.write({
      type: 'momentum-freshness', conversationKey: key, keyParts: ['freshness'],
      body: {
        assessment,
        // A released wait is news until the next turn. A routine reassessment is not.
        ...(releasedNode ? { releasedNode } : {}),
        conversationKey: key, at: now, lastTurnEndAt, verdict: a.verdict, stalledNodes: a.stalledNodes, nextAssessmentAt, fingerprints, turnFingerprints, reassessStep: step,
        ...(driftLabel ? { driftLabel } : {}),
        ...(resourceRefs.length ? { resourceRefs } : {}),
        eventId: turn ? turn.eventId : (typeof latest?.eventId === 'string' ? latest.eventId : null),
        fingerprintScope: scope?.key ?? null,
        baseFingerprints,
        baseLastTurnEndAt: turn ? (typeof prevTurnEndAt === 'number' ? prevTurnEndAt : null) : canCompare ? (latest?.baseLastTurnEndAt ?? null) : null,
        ...(rs ? rs.freshness : {}),
      },
    });
    if (fresh.outcome !== 'emitted') return 'failed';
    // s10 §7.2: the chain link is written (and durable) before the turn-end trigger runs tickOne.
    if (rs?.consumed && rs.receipt && mode === 's10' && turn?.event?.receipt) {
      const changeKey = linkedProgress ? linkedChangeKey(key, progressedFp) : null;
      if (!(await chainStep(this.d.s10!, key, rs.consumed, rs.receipt, turn.event.receipt, turn.event, progressedFp, cur, changeKey))) return 'failed';
    }
    // s12 §7: a linked change (a fingerprint change on a node's linked source AND a turn-end assessment of progress) is
    // written to the Chief of Staff journal at once, keyed so it is attributed once.
    if (turn && scope && a.verdict === 'progress' && progressedFp.size > 0 && this.d.recordLinkedProgress) {
      let lp: { outcome: string };
      try { lp = this.d.recordLinkedProgress(key, { changeKey: linkedChangeKey(key, progressedFp), firstObservedAt: new Date(now).toISOString(), attemptKey: scope.attemptKey }, scope.key); } catch { lp = { outcome: 'failed' }; } // @silent-fallback-ok: the turn end is retried, without inheriting its prior observation
      if (lp.outcome !== 'emitted' && lp.outcome !== 'disabled' && lp.outcome !== 'no-project' && lp.outcome !== 'scope-changed') return 'failed';
    }
    const curEpisode = openEpisode(read.entries, key);
    // ── s10 §5: every turn end that leaves a runnable uncovered node is a stop; progress decides only the pacing. ──
    if (turn && turn.event && mode === 's10' && this.d.s10) {
      return this.s10Episode(key, read.entries, turn as AssessTurn & { event: TurnEndEvent }, inputs, view, a, rs, curEpisode, now);
    }
    let next: StopEpisode | null;
    if (turn) {
      next = nextEpisode(curEpisode, { conversationKey: key, tmuxSession: turn.tmuxSession, at: turn.at, framework: turn.framework, eventId: turn.eventId }, a);
    } else if (this.d.s10 && replicatedMode(read.entries, key) === 's10') {
      // s10 §5: in an S10 binding only a turn end opens an episode, and progress never closes one (it decides the pacing).
      // A re-assessment closes the open episode only when nothing is runnable and uncovered (a wait came to cover the
      // node, or it was done): that stall is resolved without a nudge (§7.4).
      const st = curEpisode ? (curEpisode as unknown as Record<string, unknown>).stall as Record<string, unknown> | undefined : undefined;
      next = curEpisode && a.verdict === 'idle' ? ({ ...curEpisode, closedAtMs: now, ...(st && st.state === 'open' ? { stall: { ...st, state: 'resolved', closedAt: now } } : {}) } as StopEpisode) : null;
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
      const turnBaselined = canCompare && typeof latest?.baseLastTurnEndAt === 'number' && a.stalledNodes.every((nid) => (linked.get(nid) ?? []).every((id) => isNumber(id) || prevBase[id] !== undefined));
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

  /** Background-live is written at most once per episode (D1); the record key makes a retry idempotent. */
  private readonly bgLiveWritten = new Set<string>();

  /**
   * s10 §5: the stop-record step for a turn end in an S10 binding. The open episode (if any) closes at this turn end with
   * its stall closed (answered, resolved without a nudge, or owner-resumed); a turn end that leaves a runnable uncovered
   * node opens a NEW episode keyed by its own turn id (F7), so two stops in one minute are two episodes and a replayed
   * stop maps to the same key (and its wake to the same id, which `reserve` refuses to type twice).
   */
  private async s10Episode(key: string, entries: ReadonlyArray<MomentumUnionEntry>, turn: AssessTurn & { event: TurnEndEvent }, inputs: Parameters<typeof assessTurn>[0], view: ReturnType<typeof foldProjectMomentum>, a: ReturnType<typeof assessTurn>, rs: ReturnType<typeof receiptStep> | null, curEpisode: StopEpisode | null, now: number): Promise<'ok' | 'retry' | 'failed'> {
    const s10 = this.d.s10!;
    const e = turn.event;
    const newKey = episodeKeyForTurn(key, e);
    // A replayed stop: its episode is already recorded (open or closed), or it is older than the open episode's own stop.
    if (curEpisode && (curEpisode.episodeKey === newKey || e.at <= curEpisode.lastTurnEndMs)) return 'ok';
    if (entries.some((x) => x.data.recordType === 'stop-record' && x.data.conversationKey === key && (x.data.body as { episodeKey?: unknown } | undefined)?.episodeKey === newKey)) return 'ok';
    const unjudged = new Set(view.nodes.filter((n) => n.heldUnjudged).map((n) => n.nodeId));
    const runnableOpen = (inputs ?? []).filter((n) => n.runnable && !n.coveredByWait && !unjudged.has(n.nodeId)).map((n) => n.nodeId).sort();
    const owner = ownerHoldFor(s10, key, e.receipt, e.at);
    const consumed = rs?.consumed ?? null;
    const intent = consumed ? wakeIntentById(entries, key, consumed.deliveryId) : null;
    const holdReason = (intent && typeof intent.holdReason === 'string' ? intent.holdReason : null) as import('./ProjectMomentumRecords.js').HoldReason | null;
    // The previous stall closes at this turn end.
    if (curEpisode) {
      const closed = closeStallFor(curEpisode as unknown as Record<string, unknown>, { at: e.at, consumed, receipt: rs?.receipt ?? null, ownerOpened: owner.ownerOpened, holdReason });
      const w = this.d.write({ type: 'stop-record', conversationKey: key, keyParts: ['stop', curEpisode.episodeKey], body: { ...curEpisode, closedAtMs: e.at, ...(closed ? { stall: closed } : {}) } as unknown as Record<string, unknown> });
      if (w.outcome !== 'emitted') return 'failed';
      if (closed?.state === 'answered') s10Evidence('stall-to-next-step', key, { ms: closed.latencyMs, kind: closed.kind, holdReason: closed.holdReason, source: closed.source }, 'fired');
    }
    // §5: a woken turn that ends with a background task live writes `background-live` for that attempt (provisional).
    let bgAttempt: string | null = null;
    if (consumed && consumed.source === 'momentum' && e.backgroundHold && s10.recordBackgroundLive) {
      const attemptKey = consumed.aliases.find((x) => x.includes(':')) ?? null;
      const once = `${curEpisode?.episodeKey ?? newKey}`;
      if (attemptKey && !this.bgLiveWritten.has(once)) {
        const w = s10.recordBackgroundLive(key, attemptKey, false);
        if (w.outcome === 'emitted') { this.bgLiveWritten.add(once); bgAttempt = attemptKey; s10Evidence('background-live', key); }
      }
    }
    let opened = false;
    if (runnableOpen.length > 0) {
      let paused = false;
      try { paused = this.d.isOwnerPaused?.(key) === true; } catch (err) {
        momentumDegradationReporter.report({ feature: 'ProjectMomentum.capture.ownerPause', primary: 'Read whether the owner paused this project', fallback: 'Treat the project as paused (open no episode)', reason: `owner-pause read failed: ${err instanceof Error ? err.message : String(err)}`, impact: 'No stall episode is opened for this turn end; the next turn end decides again.' }, key);
        paused = true;
      }
      if (!paused) {
        let excerpt: string | null = null;
        if (turn.lastMessage) { const sc = this.d.scrub(turn.lastMessage); excerpt = sc.error || sc.truncated ? null : Buffer.from(sc.text, 'utf8').subarray(0, EXCERPT_MAX_BYTES).toString('utf8'); }
        const ep: Record<string, unknown> = {
          episodeKey: newKey, conversationKey: key, idleStartMs: e.at, turnEnds: 1, lastTurnEndMs: e.at, stalledNodes: runnableOpen, wakeIntentId: null, closedAtMs: null, lastEventId: e.id,
          excerpt, checkpointRef: this.d.checkpointRef(turn.claudeSessionId),
          progressThisTurn: a.verdict === 'progress', triggeringTurnId: (e.turnId ?? e.id).slice(0, 120), mode: 's10',
          ...(e.backgroundHold ? { backgroundHold: e.backgroundHold } : {}), ...(bgAttempt ? { backgroundLiveAttempt: bgAttempt } : {}), ...(owner.until !== null ? { ownerTurnHoldUntil: owner.until } : {}),
          stall: { turnEndAt: e.at, state: 'open' },
        };
        const w = this.d.write({ type: 'stop-record', conversationKey: key, keyParts: ['stop', newKey], body: ep });
        if (w.outcome !== 'emitted') return 'failed';
        opened = true;
        if (e.backgroundHold) s10Evidence('background-hold', key);
        if (owner.until !== null) s10Evidence('owner-turn-hold', key);
      }
    }
    try { if (e.receipt) s10.auditSends?.(key, e, e.receipt); } catch { /* @silent-fallback-ok: the send audit is evidence only */ }
    // §5: Momentum acts at the turn end itself, once these records are durable.
    if ((opened || consumed) && s10.trigger) { try { s10.trigger(key); } catch { /* @silent-fallback-ok: the timer pass is the backstop for a lost trigger */ } }
    return 'ok';
  }
}

/**
 * Does a changed fingerprint count as the project's progress? For a PR (`STATE:HEAD:AUTHOR`, the author being the
 * head commit's): a state change always does; a new head when its commit is by one of the agent's own logins, and
 * `unknown` while that can't be told (login not known yet, or no author on the commit). A measured number (`up:VALUE` or
 * `down:VALUE`, its best so far): only a better value. Every other source: any change.
 * Known limit: every session of one agent shares its GitHub login, so another session of the same agent pushing to
 * a PR this node names counts too; per-session push attribution is not recorded by any source today.
 */
/** A PR author as stored in a capture fingerprint: a short hash, so a long email can't push it past the stored cap. */
export function authorToken(author: string): string {
  return author ? `h-${crypto.createHash('sha256').update(author.toLowerCase()).digest('hex').slice(0, 16)}` : '';
}

export function sourceProgressed(id: string, before: string, after: string, ownLogins: ReadonlySet<string> | null): boolean | 'unknown' {
  if (id.startsWith('metric:')) {
    const [way, was] = before.split(':'), [now, is] = after.split(':');
    return way === now && (way === 'up' ? Number(is) > Number(was) : way === 'down' && Number(is) < Number(was));
  }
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
  claim: (input: { conversationKey: string; action: 'restart-inject'; payload: { text: string; momentumWakeId?: string; momentumEpisodeKey?: string }; beforeEffect?: (intentKey?: string) => boolean }) => Promise<ClaimOutcome>;
  isOwnerPaused: (conversationKey: string) => boolean;
  /** True when the Chief of Staff has parked this project (its own brake). */
  isParked: (conversationKey: string) => boolean;
  /** Only after a fresh assessment. A stale assessment must be allowed to refresh. */
  retryHeld?: (conversationKey: string) => boolean;
  /** Refresh a project's freshness (the capture service's reassessment), so a wake isn't refused as lagging. */
  reassess?: (conversationKey: string) => Promise<boolean>;
  /** The Chief of Staff's next-action time for this project (ms), or null: a deferral is held until then. */
  nextActionAllowedAt?: (conversationKey: string) => number | null;
  /** Is the project's session mid-turn right now? true = definitely working; false/null = idle or unknown. */
  sessionWorking?: (conversationKey: string) => Promise<boolean | null>;
  intervalMs: number;
  now?: () => number;
  /** Project Momentum S10 (docs/specs/project-momentum-s10-continuation.md §4.1, §5): absent, every binding is S7. */
  s10?: WakeS10Deps;
}

export interface WakeS10Deps {
  /** `projectMomentum.enabled` and the S10 gate, both read live. */
  gateOpen: () => boolean;
  /** The binding's mode as the replicated read model shows it to the lease holder. */
  mode: (entries: ReadonlyArray<MomentumUnionEntry>, key: string) => 's7' | 's10' | 'draining';
  /** The Chief of Staff fold's `allowedBy` for the project (the hold reason of a declined wake). */
  allowedBy?: (key: string) => 'none' | 'chain' | 'floor' | 'backoff' | null;
  /** §5: write `background-live-void` for an attempt whose task-notification turn never came within the bound. */
  recordBackgroundLiveVoid?: (key: string, attemptKey: string) => { outcome: string };
  /** Schedule a re-run of tickOne (the 20-second turn-running recheck). */
  schedule?: (fn: () => void, ms: number) => void;
  /** The delivery id's terminal outcome in this machine's own ledger, when this machine owns the binding (reviewer 3). */
  localOutcome?: (key: string, deliveryId: string) => string | null;
  /** Every pool machine reads S10 shapes (independent of the flag): an `uncertain` settlement is written only then. */
  poolGateOpen?: () => boolean;
  /** The owning machine's own turn ends since a time include an unknown scan or a turnSeq gap (receipt-unknown, R81). */
  scanUnknownSince?: (key: string, sinceMs: number) => boolean;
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

export function wakeBrief(ep: StopEpisode, wakeId: string, next?: { title: string; result: string }, released = false): string {
  return [
    released ? '[Project Momentum] The wait ended for the following step.' :
    `[Project Momentum] Your project has runnable steps with no progress since your last turn: ${ep.stalledNodes.join(', ') || 'see your tree'}.`,
    ...(next ? [`Recorded next step: ${next.title}. Expected result: ${next.result}.`] : []),
    'If you are blocked, record the wait (POST /work/projects/<key>/momentum/waits) with its evidence. Otherwise, continue the next step.',
    `[momentum-episode ${ep.episodeKey}] [momentum-wake ${wakeId}]`,
  ].join(' ');
}

// The assessment and current wait coverage must agree on the same runnable step.
// This reads the same enrollment snapshot as the pacing gate, even before the Chief has a verdict.
export function momentumRetryObservation(entries: ReadonlyArray<MomentumUnionEntry>, key: string, now: number, folded?: ReadonlyArray<FoldedNode>) {
  const fresh = latestFreshness(entries, key);
  if (!fresh || typeof fresh.at !== 'number') return undefined;
  const ids = new Set(Array.isArray(fresh.stalledNodes) ? fresh.stalledNodes : []);
  const ready = fresh.verdict === 'stalled'
    ? (folded ?? foldProjectMomentum(key, entries, now).nodes).filter(n => ids.has(n.nodeId) && readyContinuationStep(n)) : [];
  const released = ready.find(n => n.nodeId === fresh.releasedNode && n.check.type !== 'owner-confirms');
  const step = released ?? ready[0];
  const current = now >= fresh.at && now - fresh.at <= FRESH_FOR_WAKE_MS;
  return {
    at: fresh.at,
    ...(released && current ? { released: true } : {}),
    state: fresh.verdict === 'stalled' && !step ? 'waiting' as const :
      step && current ? 'stalled' as const : 'other' as const,
    reason: released ? 'The wait ended for ' + released.title.slice(0, 180) + '.' : step ? 'Momentum found no verified change on the runnable step “' + step.title.slice(0, 180) + '”.' : '',
  };
}

function readyContinuationStep(node: FoldedNode): boolean {
  return node.runnable && node.dependenciesMet && !node.inCycle &&
    !node.heldByWait && !node.heldUnjudged && !node.idleNotReal;
}

/** How long a stall's wake may wait for a session that reads as working before it is sent anyway. */
const WORKING_HOLD_MAX_MS = 60 * 60_000;

export class MomentumWakeService {
  private ticking = false;
  constructor(private readonly d: WakeDeps) {}
  private now(): number { return this.d.now ? this.d.now() : Date.now(); }

  private wakeEvidenceCurrent(
    key: string, ep: StopEpisode, fresh: Record<string, unknown>, intentKey?: string, next?: FoldedNode,
  ): boolean {
    const current = this.d.readUnion();
    if (!current.complete) return false;
    const currentEpisode = openEpisode(current.entries, key);
    const currentFresh = latestFreshness(current.entries, key);
    if (currentEpisode?.episodeKey !== ep.episodeKey || currentEpisode.lastEventId !== ep.lastEventId ||
        !currentFresh || JSON.stringify(currentFresh) !== JSON.stringify(fresh) ||
        typeof currentFresh.at !== 'number' || this.now() - currentFresh.at > FRESH_FOR_WAKE_MS) return false;
    const news = next && currentFresh.releasedNode === next.nodeId;
    if (!this.d.linkedProgressAttempt) return false;
    const scope = this.d.linkedProgressAttempt(key, intentKey);
    if (!scope || scope.key !== currentFresh.fingerprintScope) return false;
    const stalled = currentFresh.verdict === 'stalled' || currentFresh.verdict === 'drifting';
    if (!next) return stalled;
    const eligibleVerdict = stalled || currentFresh.verdict === 'progress' || currentFresh.verdict === 'couldnt-check';
    if (!eligibleVerdict) return false;
    if (!news && (currentFresh.eventId !== currentEpisode.lastEventId ||
        currentFresh.lastTurnEndAt !== currentEpisode.lastTurnEndMs || !currentEpisode.stalledNodes.includes(next.nodeId))) return false;
    if (news && (!stalled || !Array.isArray(currentFresh.stalledNodes) || !currentFresh.stalledNodes.includes(next.nodeId))) return false;
    // A first turn has no progress baseline. The current binding and ready step admit the wake at ordinary pacing.
    const latest = foldProjectMomentum(key, current.entries, this.now()).nodes.find((node) => node.nodeId === next.nodeId);
    return !!latest && readyContinuationStep(latest) &&
      compareHlc(latest.revisionHlc, next.revisionHlc) === 0;
  }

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

  /** Per-key serialization (internal N4): a key one run holds is marked dirty and re-run once that run ends. */
  private readonly keyBusy = new Set<string>();
  private readonly dirty = new Set<string>();

  async tick(): Promise<{ sent: number; refused: number; checkedBack: number } | null> {
    if (this.ticking || !this.d.enabled() || !this.d.holdsLease()) return null;
    this.ticking = true;
    const rerun: string[] = [];
    try {
      const read = this.d.readUnion();
      if (!read.complete) return null;
      const now = this.now();
      const c = { sent: 0, refused: 0, checkedBack: 0 };
      const keys = [...new Set(read.entries.filter((e) => e.data.recordType === 'stop-record').map((e) => String(e.data.conversationKey)))];
      for (const key of keys) {
        // A key a tickOne holds is not dropped: it is marked dirty (re-run when that run ends) and the pass takes the next.
        if (this.keyBusy.has(key)) { this.dirty.add(key); continue; }
        this.keyBusy.add(key);
        try { await this.processKey(key, read, now, c); } finally { this.keyBusy.delete(key); }
        if (this.dirty.has(key)) rerun.push(key);
      }
      return { sent: c.sent, refused: c.refused, checkedBack: c.checkedBack };
    } finally {
      this.ticking = false;
      for (const k of rerun) void this.tickOne(k).catch(() => { /* @silent-fallback-ok: the next timer pass covers the key */ });
    }
  }

  /**
   * s10 §5: one wake pass for one conversation, run by the turn-end trigger (or a mesh nudge) on the lease holder.
   * Serialized per key: a call that arrives while a run for that key is in progress marks it dirty and is re-run once.
   */
  async tickOne(key: string): Promise<{ sent: number; refused: number; checkedBack: number } | null> {
    if (!this.d.enabled() || !this.d.holdsLease()) return null;
    if (this.keyBusy.has(key)) { this.dirty.add(key); return null; }
    this.keyBusy.add(key);
    const c = { sent: 0, refused: 0, checkedBack: 0 };
    try {
      let runs = 0;
      do {
        this.dirty.delete(key);
        const read = this.d.readUnion();
        if (!read.complete) break;
        await this.processKey(key, read, this.now(), c);
        runs++;
      } while (this.dirty.has(key) && runs < 3);
    } finally { this.keyBusy.delete(key); }
    return c;
  }

  private retryHeld(key: string): boolean {
    try { return this.d.retryHeld?.(key) === true; }
    catch { return true; } // @silent-fallback-ok: an unreadable decision cannot authorize a repeat
  }

  private s10Active(): boolean {
    try { return this.d.s10?.gateOpen() === true; } catch { return false; } // @silent-fallback-ok: an unreadable gate is closed (every binding S7)
  }

  /** The hold reason seen for an episode before its wake went out (§7.4); in memory, a signal only. */
  private readonly holdSeen = new Map<string, import('./ProjectMomentumRecords.js').HoldReason>();
  private readonly voidWritten = new Set<string>();

  /**
   * s10 §4.1 check-back and §5 wake pass for an S10 (or draining) binding. Every outstanding intent of the project settles
   * from the receipts and the reservation's replicated state, at once when they arrive (never waiting for checkBackAt):
   * consumed → turn-started (reason receipt); outcome-unknown → uncertain; cancelled → lost (not-received-cancelled);
   * held → no settlement and nothing minted. A draining binding settles only: the intake refuses every new nudge.
   */
  private async processS10(key: string, read: MomentumUnionRead, now: number, c: { sent: number; refused: number; checkedBack: number }, mode: 's10' | 'draining'): Promise<void> {
    const entries = read.entries;
    const res = replicatedReservation(entries, key);
    const resIds = res ? [String(res.deliveryId ?? ''), ...((res.aliases as string[] | undefined) ?? [])] : [];
    // 1. Settle every outstanding intent (any episode: a consumed wake's turn end opened a new one).
    const outstanding = new Map<string, WakeIntent & Record<string, unknown>>();
    for (const e of entries) {
      const dd = e.data as { recordType?: string; conversationKey?: string; writerRole?: string; body?: Record<string, unknown> };
      if (dd.recordType !== 'wake-intent' || dd.conversationKey !== key || dd.writerRole !== 'server' || !dd.body || typeof dd.body.id !== 'string') continue;
      const latest = wakeIntentById(entries, key, dd.body.id);
      if (latest && (latest.state === 'sent' || latest.state === 'minted')) outstanding.set(dd.body.id, latest as unknown as WakeIntent & Record<string, unknown>);
    }
    let heldHere = false;
    for (const w of outstanding.values()) {
      // This machine's own ledger answers first when it owns the binding: the replicated copy can lag, or be unwritten
      // while the gate is closed during a drain (reviewer 3, R119, R121).
      let local: string | null = null;
      try { local = this.d.s10?.localOutcome?.(key, w.id) ?? null; } catch { local = null; } // @silent-fallback-ok: no local outcome reads the replicated copy, as before
      const mine = !!local || (!!res && resIds.includes(w.id));
      const state = local ?? (res ? String(res.state) : null);
      const consumed = receiptsListing(entries, key, w.id).length > 0 || (mine && state === 'consumed');
      let poolOpen = false;
      try { poolOpen = this.d.s10?.poolGateOpen ? this.d.s10.poolGateOpen() === true : this.s10Active(); } catch { poolOpen = false; } // @silent-fallback-ok: a closed pool gate settles like lost (the record every peer reads)
      let next: { state: WakeIntent['state']; reason: string } | null = null;
      if (consumed) next = { state: 'turn-started', reason: 'receipt' };
      // `uncertain` is an S10 shape: written only when every pool machine reads it, otherwise `lost` (paced the same).
      else if (mine && state === 'outcome-unknown') next = { state: poolOpen ? 'uncertain' : 'lost', reason: 'outcome-unknown' };
      else if (mine && state === 'cancelled') next = { state: 'lost', reason: 'not-received-cancelled' };
      else if (mine && state === 'inject-failed') next = { state: 'lost', reason: 'inject-failed' };
      else if (!mine && typeof w.holdReason !== 'string' && now >= w.checkBackAt) {
        // An intent minted before the binding switched to S10 (S10 intents carry their hold reason) settles the S7 way.
        const fresh0 = latestFreshness(entries, key);
        const turnSince = typeof fresh0?.lastTurnEndAt === 'number' && fresh0.lastTurnEndAt > (w.sentAt ?? w.mintedAt);
        next = { state: turnSince ? 'turn-started' : 'lost', reason: 'pre-s10' };
      }
      if (!next) {
        heldHere = true;
        // R65, R81: a turn since the delivery whose receipt is unknown (or written but not yet here) reads receipt-unknown.
        const fr = latestFreshness(entries, key);
        const since = w.sentAt ?? w.mintedAt;
        // A turn end after the delivery whose receipt is unknown, not written (`not-needed` while a delivery is held), or
        // written but not here yet; or a gap in the owning machine's own turn sequence (R65, R81).
        const freshAfter = !!fr && typeof fr.at === 'number' && fr.at >= since;
        const missing = freshAfter && fr!.receiptScan === 'written' && typeof fr!.turnRef === 'string' && !entries.some((e) => e.data.recordType === 'wake-receipt' && e.data.conversationKey === key && (e.data.body as { turnId?: unknown } | undefined)?.turnId === fr!.turnRef);
        let localUnknown = false;
        try { localUnknown = this.d.s10?.scanUnknownSince?.(key, since) === true; } catch { localUnknown = false; } // @silent-fallback-ok: the evidence reason only; the intent stays held either way
        const unknownScan = (freshAfter && (fr!.receiptScan === 'unknown' || fr!.receiptScan === 'not-needed')) || missing || localUnknown;
        try { featureEvidence.recordAtMostEvery('projectMomentum', `held:${w.id}`, 24 * 3_600_000, { kind: 'held', reason: unknownScan || !mine ? 'receipt-unknown' : 'held', subject: key, context: {} }); } catch { /* @silent-fallback-ok: evidence is a signal */ }
        continue;
      }
      if (this.record(key, { ...w, state: next.state, reason: next.reason } as WakeIntent & Record<string, unknown>)) {
        this.evidence(key, w, next.state === 'turn-started' ? 'wake-turn-started' : next.state === 'uncertain' ? 'outcome-unknown' : 'wake-cancelled');
        c.checkedBack++;
      }
    }
    if (mode === 'draining' || heldHere) return;
    // 2. The open episode's wake.
    const ep = openEpisode(entries, key);
    if (!ep) return;
    const epx = ep as StopEpisode & { backgroundHold?: { untilMs: number }; ownerTurnHoldUntil?: number; backgroundLiveAttempt?: string };
    const resHeld = !!res && typeof res.state === 'string' && ['reserved', 'delivering', 'delivered'].includes(res.state as string);
    // R93: a lease successor that never saw W1's intent finds the owning machine's reservation for this episode's next
    // attempt id: it records that wake as sent (adopting it) and types nothing.
    if (resHeld) {
      const priorAttempt = latestWake(entries, key, ep.episodeKey)?.attempt ?? 0;
      for (const a of [priorAttempt, priorAttempt + 1]) {
        if (a < 1) continue;
        const id = mintWake(ep, a, now, this.d.intervalMs).id;
        if (res!.deliveryId === id && !wakeIntentById(entries, key, id)) {
          const at = this.now();
          if (this.record(key, { ...mintWake(ep, a, now, this.d.intervalMs), state: 'sent', reason: 'adopted-reservation', sentAt: at, checkBackAt: at + this.d.intervalMs, holdReason: 'none' } as WakeIntent & Record<string, unknown>)) c.sent++;
          return;
        }
      }
    }
    // Another source holds the binding: nothing is minted while that reservation is held (§4.1 check-back case 4).
    if (resHeld) {
      try { featureEvidence.recordAtMostEvery('projectMomentum', `held-by:${key}:${String(res.deliveryId)}`, 3_600_000, { kind: 'held', reason: 'held-by', subject: key, context: { source: String(res.source ?? 'unknown') } }); } catch { /* @silent-fallback-ok: evidence is a signal */ }
      this.holdSeen.set(ep.episodeKey, 'held');
      return;
    }
    const prior = latestWake(entries, key, ep.episodeKey);
    let attempt = 1;
    if (prior) {
      if (prior.state === 'turn-started') return; // consumed, its turn has not ended yet: that turn end opens the next episode
      if (prior.state === 'lost' || prior.state === 'uncertain') attempt = prior.attempt + 1;
      else if (prior.state === 'declined') {
        // Held by the Chief of Staff's pacing until its next-action time (re-read every pass: a chain link brings it in).
        let until = (prior.refusedAt ?? prior.mintedAt) + REFUSED_RETRY_MS;
        try { const t = this.d.nextActionAllowedAt?.(key) ?? null; if (t !== null && Number.isFinite(t)) until = Math.max((prior.refusedAt ?? prior.mintedAt) + 20_000, t); } catch { /* @silent-fallback-ok: the 30-minute floor still holds */ }
        if (now < until) return;
        attempt = prior.attempt;
      } else if (prior.state === 'refused') {
        const why = String(prior.reason ?? '');
        // A turn-running drop is not an attempt: the 20-second recheck re-runs it as the next attempt (its id was cancelled).
        if (/turn-running/.test(why)) { if (now - (prior.refusedAt ?? prior.mintedAt) < 20_000) return; attempt = prior.attempt + 1; }
        // Refused because another delivery was held: the same attempt, once the reservation is released.
        else if (/momentum-outstanding|draining|reservation-unknown/.test(why)) attempt = prior.attempt;
        else { if (now - (prior.refusedAt ?? prior.mintedAt) < REFUSED_RETRY_MS) return; attempt = prior.attempt + 1; }
      } else return;
    }
    if (attempt > MAX_WAKE_ATTEMPTS) return;
    let paused = true;
    try { paused = this.d.isOwnerPaused(key); } catch { paused = true; } // unreadable: don't wake (the safe side)
    if (paused) return;
    let parked = true;
    try { parked = this.d.isParked(key); } catch { parked = true; }
    if (parked) return;
    const fresh = latestFreshness(entries, key);
    if (!fresh || typeof fresh.at !== 'number' || now - fresh.at > FRESH_FOR_WAKE_MS) {
      if (this.d.reassess) { try { await this.d.reassess(key); } catch { /* @silent-fallback-ok: the next tick tries again */ } }
      this.dirty.add(key);
      return;
    }
    if (this.retryHeld(key)) return;
    // §5 holds computed at capture on the owning machine. No proxy working hold right after the turn end: the episode's
    // triggering turn end is the freshest record for the session (a newer one would have opened a new episode).
    if (epx.backgroundHold && now < epx.backgroundHold.untilMs) { this.holdSeen.set(ep.episodeKey, 'background-hold'); return; }
    if (epx.backgroundHold && epx.backgroundLiveAttempt && now >= epx.backgroundHold.untilMs && this.d.s10?.recordBackgroundLiveVoid && !this.voidWritten.has(ep.episodeKey)) {
      // No task-notification turn arrived within the bound: the provisional exclusion is undone (D1).
      const w = this.d.s10.recordBackgroundLiveVoid(key, epx.backgroundLiveAttempt);
      if (w.outcome === 'emitted' || w.outcome === 'disabled' || w.outcome === 'no-project') { this.voidWritten.add(ep.episodeKey); try { featureEvidence.record('projectMomentum', { kind: 'held', reason: 'background-live-void', subject: key, context: {} }); } catch { /* @silent-fallback-ok: evidence is a signal */ } }
    }
    if (typeof epx.ownerTurnHoldUntil === 'number' && now < epx.ownerTurnHoldUntil) { this.holdSeen.set(ep.episodeKey, 'owner-turn-hold'); return; }
    let allowedBy: 'none' | 'chain' | 'floor' | 'backoff' | null = null;
    try { allowedBy = this.d.s10?.allowedBy?.(key) ?? null; } catch { allowedBy = null; } // @silent-fallback-ok: no pacing reason is recorded as none
    const holdReason = this.holdSeen.get(ep.episodeKey) ?? (prior?.state === 'declined' ? (allowedBy === 'floor' ? 'repeat-wake-floor' : allowedBy === 'chain' ? 'chain' : 'restart-backoff') : allowedBy === 'chain' ? 'chain' : 'none');
    const nodes = foldProjectMomentum(key, entries, now).nodes;
    const news = nodes.find(n => n.nodeId === fresh.releasedNode && readyContinuationStep(n) && n.check.type !== 'owner-confirms');
    const next = news ?? nodes.find((node) =>
      ep.stalledNodes.includes(node.nodeId) && readyContinuationStep(node) && node.check.type !== 'owner-confirms');
    if (!next) {
      s10Evidence('no-runnable-step', key);
      return;
    }
    const beforeEffect = (intentKey?: string) => this.wakeEvidenceCurrent(key, ep, fresh, intentKey, next);
    if (!beforeEffect()) {
      this.dirty.add(key);
      return;
    }
    const w = { ...mintWake(ep, attempt, now, this.d.intervalMs), holdReason } as WakeIntent;
    if (!this.record(key, w as WakeIntent & Record<string, unknown>)) return; // the intent must be durable before the wake goes out
    let out: ClaimOutcome;
    try { out = await this.d.claim({ conversationKey: key, action: 'restart-inject', payload: { text: wakeBrief(ep, w.id, next, !!news), momentumWakeId: w.id, momentumEpisodeKey: ep.episodeKey }, beforeEffect }); } catch (err) {
      const at = this.now();
      if (this.record(key, { ...w, state: 'minted', reason: `claim-unconfirmed:${(err as Error)?.message ?? 'x'}`.slice(0, 120), sentAt: at, checkBackAt: at + this.d.intervalMs } as WakeIntent & Record<string, unknown>)) this.evidence(key, w as WakeIntent & Record<string, unknown>, 'wake-unconfirmed');
      return;
    }
    const v = claimVerdict(out);
    const at = this.now();
    const deferred = !v.sent && /next-action-not-allowed|retry-held/.test(v.reason ?? '');
    if (this.record(key, { ...w, state: v.sent ? 'sent' : deferred ? 'declined' : 'refused', reason: v.reason, sentAt: at, checkBackAt: at + this.d.intervalMs, ...(v.sent ? {} : { refusedAt: at }) })) {
      this.evidence(key, w as WakeIntent & Record<string, unknown>, v.sent ? 'wake-sent' : deferred ? 'wake-declined' : 'wake-refused');
    }
    if (v.sent) { c.sent++; this.holdSeen.delete(ep.episodeKey); } else c.refused++;
    // A turn-running drop re-runs this key after a 20-second recheck, never waiting for checkBackAt (R95c).
    if (!v.sent && /turn-running/.test(v.reason ?? '')) {
      const sched = this.d.s10?.schedule ?? ((fn: () => void, ms: number) => { const t = setTimeout(fn, ms); t.unref?.(); });
      sched(() => { void this.tickOne(key).catch(() => { /* @silent-fallback-ok: the timer pass covers the key */ }); }, 20_000);
    }
  }

  private async processKey(key: string, read: MomentumUnionRead, now: number, c: { sent: number; refused: number; checkedBack: number }): Promise<void> {
    // s10: a binding in S10 (or draining) mode settles by receipts and the reservation, never by turnSince.
    // A draining binding settles the S10 way even after the gate closed (§4.3), and mints nothing.
    if (this.d.s10) {
      const mode = this.d.s10.mode(read.entries, key);
      if (mode === 'draining' || (mode === 's10' && this.s10Active())) { await this.processS10(key, read, now, c, mode); return; }
    }
    const ep = openEpisode(read.entries, key);
    if (!ep) return;
    const prior = latestWake(read.entries, key, ep.episodeKey);
    const fresh = latestFreshness(read.entries, key);
    const lastTurnEnd = typeof fresh?.lastTurnEndAt === 'number' ? fresh.lastTurnEndAt : 0;
    let attempt = 1;
    if (prior) {
      if (prior.state === 'sent' || prior.state === 'minted') {
        // A mint whose send result was never recorded may have gone out: never resend it. Both settle at the
        // check-back: a turn end after the send means the wake landed; none means it is lost.
        // R119: a drain can finish (back to s7) once the reservation is terminal, before the S10 pass settled the
        // intent. This machine's ledger still holds that delivery's outcome, so it decides the intent the S10 way, at
        // once, never by turnSince (which would write `lost` with no reason).
        let local: string | null = null;
        try { local = this.d.s10?.localOutcome?.(key, prior.id) ?? null; } catch { local = null; } // @silent-fallback-ok: no local outcome settles the S7 way, as before
        if (local === 'consumed' || local === 'outcome-unknown' || local === 'cancelled' || local === 'inject-failed') {
          let poolOpen = false;
          try { poolOpen = this.d.s10?.poolGateOpen ? this.d.s10.poolGateOpen() === true : this.s10Active(); } catch { poolOpen = false; } // @silent-fallback-ok: a closed pool gate settles like lost (the record every peer reads)
          const consumed = local === 'consumed' || receiptsListing(read.entries, key, prior.id).length > 0;
          const next: { state: WakeIntent['state']; reason: string } =
            consumed ? { state: 'turn-started', reason: 'receipt' }
            : local === 'outcome-unknown' ? { state: poolOpen ? 'uncertain' : 'lost', reason: 'outcome-unknown' }
            : local === 'cancelled' ? { state: 'lost', reason: 'not-received-cancelled' }
            : { state: 'lost', reason: 'inject-failed' };
          if (!this.record(key, { ...prior, state: next.state, reason: next.reason } as WakeIntent & Record<string, unknown>)) return;
          this.evidence(key, prior as WakeIntent & Record<string, unknown>, next.state === 'turn-started' ? 'wake-turn-started' : next.state === 'uncertain' ? 'outcome-unknown' : 'wake-cancelled');
          c.checkedBack++;
          return; // paced like lost from the next pass (backoff, never the chain)
        }
        if (now < prior.checkBackAt) return;
        const turnSince = lastTurnEnd > (prior.sentAt ?? prior.mintedAt);
        // A long woken turn hasn't ended yet: not lost (that would spend another attempt and push toward park).
        if (!turnSince && this.d.sessionWorking) {
          let working: boolean | null = null;
          try { working = await this.d.sessionWorking(key); } catch { working = null; } // @silent-fallback-ok: unknown settles as before
          // Working at the check-back: the wake started a turn. Settle it as turn-started (never lost, which would
          // spend another attempt on an inject the receiver drops).
          if (working === true) {
            if (this.record(key, { ...prior, state: 'turn-started', reason: 'session-working' } as WakeIntent & Record<string, unknown>)) { this.evidence(key, prior as WakeIntent & Record<string, unknown>, prior.state === 'sent' ? 'wake-turn-started' : 'wake-unconfirmed-settled'); c.checkedBack++; }
            return;
          }
        }
        if (!this.record(key, { ...prior, state: turnSince ? 'turn-started' : 'lost' })) return;
        this.evidence(key, prior as WakeIntent & Record<string, unknown>, prior.state === 'sent' ? (turnSince ? 'wake-turn-started' : 'wake-lost') : 'wake-unconfirmed-settled');
        c.checkedBack++;
        if (turnSince) return; // the woken turn ended; the next tick treats it as turn-started
        attempt = prior.attempt + 1;
      } else if (prior.state === 'turn-started') {
        // The woken turn ended and the episode is still open (that turn made no progress): one interval later,
        // the next attempt may go out under the same brakes. A turn still running (no turn end since the wake) waits,
        // for at most an hour: a session that reads as working for good (a background process under its pane) must
        // not hide a stall, so after that the next attempt goes out and the attempts cap brings in the Chief of Staff.
        const since = prior.sentAt ?? prior.mintedAt;
        if (lastTurnEnd <= since) { if (now - since < WORKING_HOLD_MAX_MS) return; }
        else if (now - lastTurnEnd < this.d.intervalMs) return;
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
        if (now < until) return;
        attempt = prior.attempt;
      } else {
        // refused: retry no sooner than 30 minutes, as the next attempt
        if (now - (prior.refusedAt ?? prior.mintedAt) < REFUSED_RETRY_MS) return;
        attempt = prior.attempt + 1;
      }
    }
    if (attempt > MAX_WAKE_ATTEMPTS) return; // the episode's attempts are spent: the Chief of Staff's own checks take it from here
    let paused = true;
    try { paused = this.d.isOwnerPaused(key); } catch { paused = true; } // unreadable: don't wake (the safe side)
    if (paused) return;
    let parked = true;
    try { parked = this.d.isParked(key); } catch { parked = true; }
    if (parked) return; // the Chief of Staff's own brake: a parked project goes to the Chief of Staff, not woken
    // The attempt path refuses a lagging fold: refresh the assessment first when it is getting old.
    if (!fresh || typeof fresh.at !== 'number' || now - fresh.at > FRESH_FOR_WAKE_MS) {
      if (this.d.reassess) { try { await this.d.reassess(key); } catch { /* @silent-fallback-ok: the next tick tries again */ } }
      return;
    }
    if (this.retryHeld(key)) return;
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
      if (working === true && now - Math.max(ep.idleStartMs, lastTurnEnd) < WORKING_HOLD_MAX_MS) return;
    }
    const news = typeof fresh.releasedNode === 'string'
      ? foldProjectMomentum(key, read.entries, now).nodes.find(n => n.nodeId === fresh.releasedNode && readyContinuationStep(n) && n.check.type !== 'owner-confirms')
      : undefined;
    const beforeEffect = (intentKey?: string) => this.wakeEvidenceCurrent(key, ep, fresh, intentKey, news);
    let eligible = false;
    try { eligible = beforeEffect(); } catch { eligible = false; } // @silent-fallback-ok: unreadable wake evidence refuses
    if (!eligible) {
      if (this.d.reassess) { try { await this.d.reassess(key); } catch { /* @silent-fallback-ok: the wake remains withheld */ } }
      return;
    }
    const w = mintWake(ep, attempt, now, this.d.intervalMs);
    if (!this.record(key, w as WakeIntent & Record<string, unknown>)) return; // the intent must be durable before the wake goes out
    let out: ClaimOutcome;
    try { out = await this.d.claim({ conversationKey: key, action: 'restart-inject', payload: { text: wakeBrief(ep, w.id, news, !!news) }, beforeEffect }); } catch (err) {
      // The claim threw (a lost reply): the wake may have gone out. It stays minted, is never resent, and its
      // check-back settles it like a sent wake (a turn end after it means it landed).
      const at = this.now();
      if (this.record(key, { ...w, state: 'minted', reason: `claim-unconfirmed:${(err as Error)?.message ?? 'x'}`.slice(0, 120), sentAt: at, checkBackAt: at + this.d.intervalMs } as WakeIntent & Record<string, unknown>)) this.evidence(key, w as WakeIntent & Record<string, unknown>, 'wake-unconfirmed');
      return;
    }
    const v = claimVerdict(out);
    const at = this.now();
    const deferred = !v.sent && /next-action-not-allowed|retry-held/.test(v.reason ?? '');
    if (this.record(key, { ...w, state: v.sent ? 'sent' : deferred ? 'declined' : 'refused', reason: v.reason, sentAt: at, checkBackAt: at + this.d.intervalMs, ...(v.sent ? {} : { refusedAt: at }) })) {
      this.evidence(key, w as WakeIntent & Record<string, unknown>, v.sent ? 'wake-sent' : deferred ? 'wake-declined' : 'wake-refused');
    }
    if (v.sent) c.sent++; else c.refused++;
  }

}

/**
 * Recheck this project's latest assessment against its current tree. A
 * measurement can guide concrete work now. Only a recorded wait holds a
 * runnable step back. A date alone does not tell us when work can start.
 */
export function actionableStall(entries: ReadonlyArray<MomentumUnionEntry>, key: string, after: number, now: number): boolean {
  const fresh = latestFreshness(entries, key);
  if (!fresh || fresh.verdict !== 'stalled' || typeof fresh.at !== 'number' ||
      !(fresh.at > after && fresh.at <= now && now - fresh.at <= FRESH_FOR_WAKE_MS)) return false;
  const at = fresh.at;
  const ids = new Set(Array.isArray(fresh.stalledNodes) ? fresh.stalledNodes : []);
  return foldProjectMomentum(key, entries, now).nodes.some(n =>
    ids.has(n.nodeId) && n.revisionHlc.physical <= at && readyContinuationStep(n) &&
    n.check.type !== 'owner-confirms');
}
