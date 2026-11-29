/**
 * Project Momentum: the stopgap bridge (docs/specs/project-momentum-registry-additions.md §5.3 "Wake authority
 * switches once per project, at once", §7 Surfaces).
 *
 * Pure planning for the three stopgap-facing routes: the enrolled list, coverage, and a wake request. The server
 * mints every record itself; nothing a client sends is stored as a record.
 */
import { foldProjectMomentum, type MomentumUnionEntry } from './ProjectMomentumFold.js';
import { latestFreshness, openEpisode } from './MomentumCaptureService.js';
import { MOMENTUM_AGENT_KEY } from './ProjectMomentumRecords.js';
import { compareHlc } from './TopicPinReplicatedStore.js';
import { episodeKey, type StopEpisode } from './MomentumStall.js';

/** Enrolled = has at least one node in its tree. Agent-wide keys are never projects. */
export function enrolledKeys(entries: ReadonlyArray<MomentumUnionEntry>, now: number): string[] {
  const keys = new Set<string>();
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string };
    if (d.recordType === 'milestone-node' && typeof d.conversationKey === 'string' && !d.conversationKey.startsWith('momentum:')) keys.add(d.conversationKey);
  }
  return [...keys].filter((k) => foldProjectMomentum(k, entries, now).nodes.length > 0).sort();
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

export type WakeRequestPlan =
  | { action: 'use-episode'; episode: StopEpisode }
  | { action: 'open-episode'; episode: StopEpisode }
  | { action: 'already-woken'; episode: StopEpisode }
  | { action: 'refused'; reason: 'not-enrolled' | 'turn-running' | 'turn-state-unknown' | 'not-stalled' | 'bad-request' };

/**
 * Plan a stopgap wake request. A request matches the open episode when the two idle-start times fall within one
 * interval. With no open episode, one opens only when the stall rule holds: no live turn, and the newest
 * assessment found runnable work with no linked progress.
 */
export function planWakeRequest(
  entries: ReadonlyArray<MomentumUnionEntry>,
  key: string,
  req: { idleStartMs: unknown; alreadyWoken?: unknown },
  ctx: { now: number; intervalMs: number; turnState: 'running' | 'idle' | 'unknown' },
): WakeRequestPlan {
  const idle = req.idleStartMs;
  if (typeof idle !== 'number' || !Number.isFinite(idle) || idle <= 0 || idle > ctx.now + ctx.intervalMs) return { action: 'refused', reason: 'bad-request' };
  if (!enrolledKeys(entries, ctx.now).includes(key)) return { action: 'refused', reason: 'not-enrolled' };
  const already = req.alreadyWoken === true;
  // Any open episode is this stall: an episode keeps its first idle start while later stalled turns extend it, so
  // the stopgap's own idle start (its last screen change) can be far later. Only progress closes an episode.
  const open = openEpisode(entries, key);
  if (open) return already ? { action: 'already-woken', episode: open } : { action: 'use-episode', episode: open };
  if (ctx.turnState === 'running') return { action: 'refused', reason: 'turn-running' };
  if (ctx.turnState === 'unknown') return { action: 'refused', reason: 'turn-state-unknown' };
  const f = latestFreshness(entries, key);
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
