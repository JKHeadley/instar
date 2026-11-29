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
import { foldProjectMomentum, type MomentumUnionEntry } from './ProjectMomentumFold.js';
import type { MomentumUnionRead } from './ProjectMomentumUnion.js';
import { assessTurn, nextEpisode, mintWake, type StopEpisode, type WakeIntent } from './MomentumStall.js';
import type { MomentumTurnEndQueue, TurnEndEvent } from './MomentumTurnEndQueue.js';
import { compareHlc } from './TopicPinReplicatedStore.js';
import crypto from 'node:crypto';
import type { HlcTimestamp } from './HybridLogicalClock.js';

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
  scrub: (text: string) => { text: string; error?: unknown; truncated?: unknown };
  /** A reference to the session's latest transcript checkpoint, or null (replication off or none yet). */
  checkpointRef: (claudeSessionId: string | null) => Record<string, unknown> | null;
  /** Called when an event is skipped after repeated failures (a degradation report). */
  onSkipped?: (e: TurnEndEvent, failures: number) => void;
  intervalMs: number;
  now?: () => number;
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
  async reassess(conversationKey: string): Promise<boolean> {
    return (await this.assess(conversationKey, null)) === 'ok';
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
      return typeof f.nextAssessmentAt === 'number' && f.nextAssessmentAt <= now;
    }).sort();
  }

  private async assess(key: string, turn: { eventId: string; at: number; tmuxSession: string; framework: string; lastMessage: string | null; claudeSessionId: string | null } | null): Promise<'ok' | 'retry' | 'failed'> {
    const read = this.d.readUnion();
    if (!read.complete) return 'retry';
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
    // The baseline is the fingerprints at the previous TURN END (§6: progress is newer than the previous turn end).
    // A re-assessment compares against it and carries it forward unchanged, so a mid-turn look never uses up the
    // turn's progress. A retried turn end compares against the baseline its first attempt used.
    const fpOf = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, string>;
    const turnBase = fpOf(latest?.turnFingerprints ?? latest?.fingerprints);
    const lastFp = fpOf(latest?.fingerprints);
    // A re-assessment compares a source with no turn baseline against the last look instead, for its own close
    // decision only; it never writes that source into the turn baseline (a first turn-end look stays couldn't-check).
    const prevFp = turn ? (latest?.eventId === turn.eventId ? fpOf(latest.baseFingerprints) : turnBase) : { ...lastFp, ...turnBase };
    const prevTurnEndAt = turn && latest?.eventId === turn.eventId ? latest.baseLastTurnEndAt : latest?.lastTurnEndAt;
    // Source ids are read raw; a long one is stored under a bounded key.
    const rawLinked = new Map(view.nodes.map((n) => [n.nodeId, linkedSources(n, view.waits)]));
    const rawIds = [...new Set([...rawLinked.values()].flat())];
    let rawCur: Map<string, string | null>;
    try { rawCur = await this.d.readFingerprints(rawIds); } catch { rawCur = new Map(); }
    const cur = new Map<string, string | null>([...rawCur].map(([id, fp]) => [boundSourceId(id), fp]));
    const linked = new Map([...rawLinked].map(([n, ids]) => [n, ids.map(boundSourceId)]));
    const ids = [...new Set([...linked.values()].flat())];
    const inputs: Parameters<typeof assessTurn>[0] = view.nodes.map((n) => {
      const nids = linked.get(n.nodeId) ?? [];
      // A node with no linked sources can never show progress: no progress is the truth, not unknown.
      if (nids.length === 0) return { nodeId: n.nodeId, runnable: n.runnable, coveredByWait: n.heldByWait, linkedOutputsAt: [] };
      const failed = nids.some((id) => !cur.get(id));
      const noBaseline = nids.every((id) => prevFp[id] === undefined);
      const moved = nids.some((id) => prevFp[id] !== undefined && !!cur.get(id) && cur.get(id) !== prevFp[id]);
      // Progress is decided by fingerprint alone (no clock comparison across machines). Otherwise a failed read
      // or a first look (no baseline yet) is unknown, never a stall.
      return { nodeId: n.nodeId, runnable: n.runnable, coveredByWait: n.heldByWait, linkedOutputsAt: [], progressed: moved, unknown: !moved && (failed || noBaseline) };
    });
    const a = assessTurn(inputs, 0, []);
    // Only the current linked sources are kept; a failed read keeps the last known fingerprint.
    const fingerprints: Record<string, string> = {};
    for (const id of ids) { const fp = cur.get(id) || lastFp[id] || prevFp[id]; if (fp) fingerprints[id] = fp.slice(0, 200); }
    // The turn baseline moves only at a turn end; a re-assessment carries it forward (pruned to current sources).
    const turnFingerprints: Record<string, string> = {};
    for (const id of ids) { const fp = turn ? (cur.get(id) || prevFp[id]) : turnBase[id]; if (fp) turnFingerprints[id] = fp.slice(0, 200); }
    const lastTurnEndAt = turn ? turn.at : (typeof latest?.lastTurnEndAt === 'number' ? latest.lastTurnEndAt : now);
    // Re-assessments back off: one interval after a turn end, then doubling to an hour while nothing changes.
    // The backoff resets at a turn end, or when this look saw a change since the LAST look (not since the turn
    // baseline, which a re-assessment never moves: comparing to it would keep reading progress every interval).
    const changedSinceLastLook = ids.some((id) => !!cur.get(id) && lastFp[id] !== undefined && cur.get(id) !== lastFp[id]);
    const step = turn || changedSinceLastLook ? 0 : Math.min((typeof latest?.reassessStep === 'number' ? latest.reassessStep : 0) + 1, 5);
    const nextAssessmentAt = a.scheduleNext ? now + Math.min(this.d.intervalMs * 2 ** step, REASSESS_MAX_MS) : null;
    const fresh = this.d.write({
      type: 'momentum-freshness', conversationKey: key, keyParts: ['freshness'],
      body: {
        conversationKey: key, at: now, lastTurnEndAt, verdict: a.verdict, stalledNodes: a.stalledNodes, nextAssessmentAt, fingerprints, turnFingerprints, reassessStep: step,
        eventId: turn ? turn.eventId : (typeof latest?.eventId === 'string' ? latest.eventId : null),
        baseFingerprints: turn ? prevFp : (latest?.baseFingerprints ?? {}),
        baseLastTurnEndAt: turn ? (typeof prevTurnEndAt === 'number' ? prevTurnEndAt : null) : (latest?.baseLastTurnEndAt ?? null),
      },
    });
    if (fresh.outcome !== 'emitted') return 'failed';
    const curEpisode = openEpisode(read.entries, key);
    let next: StopEpisode | null;
    if (turn) {
      next = nextEpisode(curEpisode, { conversationKey: key, tmuxSession: turn.tmuxSession, at: turn.at, framework: turn.framework, eventId: turn.eventId }, a);
    } else {
      // A re-assessment only closes an open episode on progress or when nothing is runnable.
      next = curEpisode && (a.verdict === 'progress' || a.verdict === 'idle') ? { ...curEpisode, closedAtMs: now } : null;
    }
    if (!next) return 'ok';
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

/** Source ids are record keys; a long one is bound to the validator's limit by a stable hash. */
export function boundSourceId(id: string): string {
  return id.length <= 120 ? id : `${id.slice(0, 40)}#${crypto.createHash('sha256').update(id).digest('hex').slice(0, 32)}`;
}

export interface WakeDeps {
  enabled: () => boolean;
  holdsLease: () => boolean;
  readUnion: () => MomentumUnionRead;
  write: (r: CaptureRecord) => { outcome: string };
  /** The Chief of Staff attempt path. */
  claim: (input: { conversationKey: string; action: 'restart-inject'; payload: { text: string } }) => Promise<ClaimOutcome>;
  isOwnerPaused: (conversationKey: string) => boolean;
  /** True when the Chief of Staff has parked this project (its own brake). */
  isParked: (conversationKey: string) => boolean;
  /** Refresh a project's freshness (the capture service's reassessment), so a wake isn't refused as lagging. */
  reassess?: (conversationKey: string) => Promise<boolean>;
  /** The Chief of Staff's next-action time for this project (ms), or null: a deferral is held until then. */
  nextActionAllowedAt?: (conversationKey: string) => number | null;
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

export class MomentumWakeService {
  private ticking = false;
  constructor(private readonly d: WakeDeps) {}
  private now(): number { return this.d.now ? this.d.now() : Date.now(); }

  private record(key: string, w: WakeIntent & Record<string, unknown>): boolean {
    return this.d.write({ type: 'wake-intent', conversationKey: key, keyParts: ['wake', w.id], body: w }).outcome === 'emitted';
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
            if (!this.record(key, { ...prior, state: turnSince ? 'turn-started' : 'lost' })) continue;
            checkedBack++;
            if (turnSince) continue; // the woken turn ended; the next tick treats it as turn-started
            attempt = prior.attempt + 1;
          } else if (prior.state === 'turn-started') {
            // The woken turn ended and the episode is still open (that turn made no progress): one interval later,
            // the next attempt may go out under the same brakes.
            if (now - lastTurnEnd < this.d.intervalMs) continue;
            attempt = prior.attempt + 1;
          } else if (prior.state === 'lost') {
            attempt = prior.attempt + 1;
          } else if (prior.state === 'declined') {
            // Deferred by the Chief of Staff's backoff (next-action-not-allowed): held until that time, at least
            // 30 minutes, and retried as the SAME attempt, so a long backoff doesn't spend the episode's attempts.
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
        const w = mintWake(ep, attempt, now, this.d.intervalMs);
        if (!this.record(key, w as WakeIntent & Record<string, unknown>)) continue; // the intent must be durable before the wake goes out
        let out: ClaimOutcome;
        try { out = await this.d.claim({ conversationKey: key, action: 'restart-inject', payload: { text: wakeBrief(ep, w.id) } }); } catch (err) { out = { outcome: 'rejected', reason: `claim-error:${(err as Error).message ?? 'x'}`.slice(0, 120) }; }
        const v = claimVerdict(out);
        const at = this.now();
        const deferred = !v.sent && /next-action-not-allowed/.test(v.reason ?? '');
        this.record(key, { ...w, state: v.sent ? 'sent' : deferred ? 'declined' : 'refused', reason: v.reason, sentAt: at, checkBackAt: at + this.d.intervalMs, ...(v.sent ? {} : { refusedAt: at }) });
        if (v.sent) sent++; else refused++;
      }
      return { sent, refused, checkedBack };
    } finally { this.ticking = false; }
  }
}
