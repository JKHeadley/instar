/**
 * Project Momentum: the stopgap bridge (docs/specs/project-momentum-registry-additions.md §5.3 "Wake authority
 * switches once per project, at once", §7 Surfaces).
 *
 * Pure planning for the three stopgap-facing routes: the enrolled list, coverage, and a wake request. The server
 * mints every record itself; nothing a client sends is stored as a record.
 */
import { foldProjectMomentum, type MomentumUnionEntry } from './ProjectMomentumFold.js';
import { FRESH_FOR_WAKE_MS, latestFreshness, latestWake, openEpisode, MAX_WAKE_ATTEMPTS, REFUSED_RETRY_MS } from './MomentumCaptureService.js';
import { MOMENTUM_AGENT_KEY } from './ProjectMomentumRecords.js';
import { compareHlc } from './TopicPinReplicatedStore.js';
import { episodeKey, type StopEpisode } from './MomentumStall.js';

/** Enrolled = has at least one node in its tree. Agent-wide keys are never projects. */
export function enrolledKeys(entries: ReadonlyArray<MomentumUnionEntry>, now: number, visit?: (key: string, nodes: ReturnType<typeof foldProjectMomentum>['nodes']) => void): string[] {
  const keys = new Set<string>();
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string };
    if (d.recordType === 'milestone-node' && typeof d.conversationKey === 'string' && !d.conversationKey.startsWith('momentum:')) keys.add(d.conversationKey);
  }
  return [...keys].filter((key) => {
    const { nodes } = foldProjectMomentum(key, entries, now);
    if (nodes.length) visit?.(key, nodes);
    return nodes.length > 0;
  }).sort();
}

/** The newest server heartbeat (ms, the writer's HLC physical time), or null. */
export function latestHeartbeatAt(entries: ReadonlyArray<MomentumUnionEntry>): number | null {
  return latestHeartbeat(entries)?.at ?? null;
}

/** The newest server heartbeat with whether its pass completed, or null. */
export function latestHeartbeat(entries: ReadonlyArray<MomentumUnionEntry>): { at: number; passComplete: boolean } | null {
  let best: { physical: number; logical: number; node: string } | null = null;
  let complete = false;
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; writerRole?: string; body?: { kind?: string }; hlc?: { physical: number; logical: number; node: string } };
    if (d.recordType !== 'momentum-state' || d.conversationKey !== MOMENTUM_AGENT_KEY || d.writerRole !== 'server' || d.body?.kind !== 'heartbeat' || !d.hlc) continue;
    if (!best || compareHlc(d.hlc as never, best as never) > 0) { best = d.hlc; complete = (d.body as { passComplete?: unknown }).passComplete === true; }
  }
  return best ? { at: best.physical, passComplete: complete } : null;
}

export interface Coverage {
  heartbeatAgeMs: number | null;
  /** Whether the newest heartbeat's pass completed (an incomplete pass skipped projects it couldn't read). */
  heartbeatPassComplete: boolean | null;
  projects: Array<{ key: string; nextAssessmentAt: number | null; overdueMs: number }>;
}

/** The physical time of a project's first momentum record (its enrollment, as the fold sees it), or null. */
function firstRecordAt(entries: ReadonlyArray<MomentumUnionEntry>, key: string): number | null {
  let first: number | null = null;
  for (const e of entries) {
    if (e.data.conversationKey !== key) continue;
    const p = (e.data.hlc as { physical?: unknown } | undefined)?.physical;
    if (typeof p === 'number' && (first === null || p < first)) first = p;
  }
  return first;
}

export function coverage(entries: ReadonlyArray<MomentumUnionEntry>, now: number): Coverage {
  const hb = latestHeartbeat(entries);
  return {
    heartbeatAgeMs: hb === null ? null : Math.max(0, now - hb.at),
    heartbeatPassComplete: hb === null ? null : hb.passComplete,
    projects: enrolledKeys(entries, now).map((key) => {
      const f = latestFreshness(entries, key);
      // A project never assessed is due from its enrollment (its first momentum record): enrollment reconciliation
      // makes its first look due at once, so a scheduler frozen before that look shows as overdue, never as 0.
      const next = typeof f?.nextAssessmentAt === 'number' ? f.nextAssessmentAt : f ? null : firstRecordAt(entries, key);
      return { key, nextAssessmentAt: next, overdueMs: next === null ? 0 : Math.max(0, now - next) };
    }),
  };
}

/** Past this many intervals overdue the newest assessment is too old for Momentum's own wake pass (FRESH_FOR_WAKE_MS). */
export const OVERDUE_INTERVALS = 4;
/** A lease heartbeat older than this is missing: no pass has finished for that long (§5.3, the stopgap's own limit). */
export const HEARTBEAT_MISSING_MS = 30 * 60_000;

/**
 * The runnable steps no wait holds, when nobody is looking at the project any more; otherwise none. Worked out from the
 * records alone: the next look is overdue, or the lease heartbeat is missing and the last look is too old for Momentum's
 * own wake pass. A last look that scheduled no next one (idle, waiting) never counts; a project never looked at is due
 * from its enrollment.
 *
 * After a start (`startedAt`, the server's own) looks from before it are old without anybody having failed to look. They
 * count once a pass has completed since the start, or after four intervals, whichever comes first.
 */
export function overdueRunnable(entries: ReadonlyArray<MomentumUnionEntry>, key: string, now: number, intervalMs: number, startedAt: number): string[] {
  const p = coverage(entries, now).projects.find((x) => x.key === key);
  if (!p || p.nextAssessmentAt === null) return [];
  const at = latestFreshness(entries, key)?.at;
  const lookedAt = typeof at === 'number' ? at : null;
  const hb = latestHeartbeat(entries);
  if (now - startedAt < OVERDUE_INTERVALS * intervalMs && (lookedAt ?? 0) < startedAt && !(hb?.passComplete && hb.at >= startedAt)) return [];
  // With no heartbeat ever, the project's enrollment stands in for it: a server just switched on has not failed yet.
  const missing = now - (hb?.at ?? firstRecordAt(entries, key) ?? now) > HEARTBEAT_MISSING_MS && lookedAt !== null && now - lookedAt > FRESH_FOR_WAKE_MS;
  if (!missing && p.overdueMs <= OVERDUE_INTERVALS * intervalMs) return [];
  return foldProjectMomentum(key, entries, now).nodes.filter((n) => n.runnable && !n.heldByWait).map((n) => n.nodeId).sort();
}

export type WakeRequestPlan =
  /**
   * The look is overdue, so no wake pass will send: the caller delivers this episode's wake itself, as `attempt`. It is
   * applied before the send (no `phase`: the attempt is held until its check-back) and again with what became of it.
   */
  | { action: 'deliver'; episode: StopEpisode; isOpen: boolean; attempt: number; phase?: 'sent' | 'not-sent' }
  | { action: 'use-episode'; episode: StopEpisode }
  | { action: 'open-episode'; episode: StopEpisode }
  | { action: 'already-woken'; episode: StopEpisode }
  | { action: 'refused'; reason: 'not-enrolled' | 'turn-running' | 'turn-state-unknown' | 'not-stalled' | 'bad-request' | 'already-sent' | 'attempts-spent' | 'wake-refused' };

/**
 * Plan a stopgap wake request. A request matches the open episode when the two idle-start times fall within one
 * interval. With no open episode, one opens only when the stall rule holds: no live turn, and the newest
 * assessment found runnable work with no linked progress.
 *
 * `staleIdle` is a fresh look at an idle session whose assessment is overdue. The word alone changes nothing: only when
 * the records show the look overdue is the wake planned for delivery. A receipt (`alreadyWoken`) never starts a wake.
 */
export function planWakeRequest(
  entries: ReadonlyArray<MomentumUnionEntry>,
  key: string,
  req: { idleStartMs: unknown; alreadyWoken?: unknown; staleIdle?: unknown },
  ctx: { now: number; intervalMs: number; turnState: 'running' | 'idle' | 'unknown'; startedAt: number },
): WakeRequestPlan {
  const idle = req.idleStartMs;
  if (typeof idle !== 'number' || !Number.isFinite(idle) || idle <= 0 || idle > ctx.now + ctx.intervalMs) return { action: 'refused', reason: 'bad-request' };
  if (!enrolledKeys(entries, ctx.now).includes(key)) return { action: 'refused', reason: 'not-enrolled' };
  const already = req.alreadyWoken === true;
  // Any open episode is this stall: an episode keeps its first idle start while later stalled turns extend it, so
  // the stopgap's own idle start (its last screen change) can be far later. Only progress closes an episode.
  const open = openEpisode(entries, key);
  const overdue = req.staleIdle === true && !already ? overdueRunnable(entries, key, ctx.now, ctx.intervalMs, ctx.startedAt) : [];
  if (open && !overdue.length) return already ? { action: 'already-woken', episode: open } : { action: 'use-episode', episode: open };
  if (ctx.turnState === 'running') return { action: 'refused', reason: 'turn-running' };
  if (ctx.turnState === 'unknown') return { action: 'refused', reason: 'turn-state-unknown' };
  const f = latestFreshness(entries, key);
  if (overdue.length) {
    const episode: StopEpisode = open ?? { episodeKey: episodeKey(key, idle), conversationKey: key, idleStartMs: idle, turnEnds: 0, lastTurnEndMs: typeof f?.lastTurnEndAt === 'number' ? f.lastTurnEndAt : idle, stalledNodes: overdue, wakeIntentId: null, closedAtMs: null };
    const last = latestWake(entries, key, episode.episodeKey);
    // Momentum's own sent wake stays sent until its check-back settles it; any other one holds until that time.
    if (last && ((last.state === 'sent' && last.reason !== 'stopgap-direct') || ((last.state === 'sent' || last.state === 'minted') && ctx.now < last.checkBackAt))) return { action: 'refused', reason: 'already-sent' };
    if (typeof last?.refusedAt === 'number' && (last.state === 'refused' || last.state === 'declined') && ctx.now - last.refusedAt < REFUSED_RETRY_MS) return { action: 'refused', reason: 'wake-refused' };
    // A declined attempt never went out, so it is made again; one whose outcome is unknown counts.
    const attempt = last?.state === 'declined' ? last.attempt : (last?.attempt ?? 0) + 1;
    if (attempt > MAX_WAKE_ATTEMPTS) return { action: 'refused', reason: 'attempts-spent' };
    return { action: 'deliver', episode, isOpen: !!open, attempt };
  }
  // A drifting stretch (activity, but nothing linked moving) is a stall too, as nextEpisode counts it.
  if (!f || (f.verdict !== 'stalled' && f.verdict !== 'drifting')) return { action: 'refused', reason: 'not-stalled' };
  const stalledNodes = Array.isArray(f.stalledNodes) ? (f.stalledNodes as string[]) : [];
  const lastTurnEnd = typeof f.lastTurnEndAt === 'number' ? f.lastTurnEndAt : idle;
  const episode: StopEpisode = { episodeKey: episodeKey(key, idle), conversationKey: key, idleStartMs: idle, turnEnds: 0, lastTurnEndMs: lastTurnEnd, stalledNodes, wakeIntentId: null, closedAtMs: null };
  return already ? { action: 'already-woken', episode } : { action: 'open-episode', episode };
}

/** The marker a wake message carries, so the session intake can drop a second wake for the same episode. */
export function wakeKeyMarker(episodeKey: string): string { return `[momentum-episode ${episodeKey}]`; }
export function readWakeKey(text: string): string | null {
  const m = /\[momentum-episode ([^\]\s]{1,200})\]/.exec(text);
  return m ? m[1] : null;
}
