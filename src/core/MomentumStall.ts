/**
 * Project Momentum stall detection and wakes, pure logic (docs/specs/project-momentum-registry-additions.md §6, §5.3).
 *
 * At each turn end of a bound project session:
 * - Progress for a node is a trusted output linked to it (a named commit or PR, its state, a CI or test result
 *   for it, or the named document's revision), newer than the session's previous turn end. Momentum's own
 *   scheduled check runs never count. A repeated test result for the same artifact revision doesn't count.
 *   Unlinked output is project activity: it can make the verdict `drifting`, never `progress`.
 * - A runnable node with no covering wait gets a durable next assessment one wait-check interval out,
 *   whether or not the turn made progress.
 * - A runnable node with no progress since the previous turn end, and no covering wait, opens or extends one
 *   stop episode. Its key is the conversation key plus the start of the idle stretch, so the stopgap and the
 *   server compute the same key; the server matches a stopgap key within one interval of its own start time.
 * - A stall wakes the project: a `wake-intent` with a stable id, through the Chief of Staff attempt path.
 *   One wake per episode. Each wake gets a check-back one interval later: no turn started by then means the
 *   attempt is asked to settle as lost, and the project may be woken again within the brakes.
 */
import crypto from 'node:crypto';

export interface TurnEnd { conversationKey: string; tmuxSession: string; at: number; framework: string }

export interface NodeProgressInputs {
  nodeId: string;
  runnable: boolean;
  coveredByWait: boolean;
  /** Times (ms) of trusted outputs linked to this node, excluding Momentum's own check runs and repeats. */
  linkedOutputsAt: number[];
  /** Progress couldn't be determined for this node (a source read failed, or no baseline yet): never a stall. */
  unknown?: boolean;
  /** Progress decided by comparing source fingerprints with the previous turn end's: no clock comparison. */
  progressed?: boolean;
}

export type ProgressVerdict = 'progress' | 'drifting' | 'stalled' | 'idle' | 'couldnt-check';

export interface TurnAssessment {
  verdict: ProgressVerdict;
  /** Runnable, uncovered nodes with no linked progress since the previous turn end. */
  stalledNodes: string[];
  /** Whether a next assessment must be scheduled (any runnable, uncovered node remains). */
  scheduleNext: boolean;
}

/**
 * Assess one turn end. `sinceMs` is the previous turn end (or the project's enrollment when none).
 * `unlinkedActivityAt` are times of project output not linked to any node.
 * A null `nodes` means the progress sources could not be read: couldn't-check, never stalled.
 */
export function assessTurn(nodes: NodeProgressInputs[] | null, sinceMs: number, unlinkedActivityAt: number[]): TurnAssessment {
  if (nodes === null) return { verdict: 'couldnt-check', stalledNodes: [], scheduleNext: true };
  const openAll = nodes.filter((n) => n.runnable && !n.coveredByWait);
  if (openAll.length === 0) return { verdict: 'idle', stalledNodes: [], scheduleNext: false };
  const open = openAll.filter((n) => !n.unknown);
  if (open.length === 0) return { verdict: 'couldnt-check', stalledNodes: [], scheduleNext: true };
  const moved = (n: NodeProgressInputs) => n.progressed === true || n.linkedOutputsAt.some((t) => t > sinceMs);
  const stalled = open.filter((n) => !moved(n)).map((n) => n.nodeId);
  const anyProgress = open.some(moved);
  if (anyProgress) return { verdict: 'progress', stalledNodes: stalled, scheduleNext: true };
  const activity = unlinkedActivityAt.some((t) => t > sinceMs);
  return { verdict: activity ? 'drifting' : 'stalled', stalledNodes: stalled, scheduleNext: true };
}

/** The shared stop-episode key: conversation key plus the idle stretch's start, to the minute. */
export function episodeKey(conversationKey: string, idleStartMs: number): string {
  const minute = Math.floor(idleStartMs / 60_000);
  return `${conversationKey}@${minute}`;
}

/** Does a stopgap's key name the same episode as the server's, within one wait-check interval? */
export function sameEpisode(serverKey: string, stopgapKey: string, intervalMs: number): boolean {
  const parse = (k: string) => { const i = k.lastIndexOf('@'); return i < 0 ? null : { conv: k.slice(0, i), minute: Number(k.slice(i + 1)) }; };
  const a = parse(serverKey); const b = parse(stopgapKey);
  if (!a || !b || a.conv !== b.conv || !Number.isFinite(a.minute) || !Number.isFinite(b.minute)) return false;
  return Math.abs(a.minute - b.minute) * 60_000 <= intervalMs;
}

export interface StopEpisode {
  episodeKey: string;
  conversationKey: string;
  idleStartMs: number;
  turnEnds: number;
  lastTurnEndMs: number;
  stalledNodes: string[];
  wakeIntentId: string | null;
  closedAtMs: number | null;
  /** The turn-end event last counted into this episode, so a retried event is never counted twice. */
  lastEventId?: string | null;
}

/**
 * Open or extend the stop episode for a stalled turn end; a turn with progress (or with nothing runnable)
 * closes it. Returns the new episode revision to write, or null when nothing changes.
 */
export function nextEpisode(current: StopEpisode | null, turn: TurnEnd & { eventId?: string }, a: TurnAssessment): StopEpisode | null {
  // Couldn't-check is neither a stall nor progress: the episode stays exactly as it is.
  if (a.verdict === 'couldnt-check') return null;
  const stalled = a.verdict === 'stalled' || a.verdict === 'drifting';
  if (!stalled) {
    if (current && current.closedAtMs === null) return { ...current, closedAtMs: turn.at };
    return null;
  }
  if (current && current.closedAtMs === null) {
    if (turn.eventId && current.lastEventId === turn.eventId) return null; // a retried event: already counted
    return { ...current, turnEnds: current.turnEnds + 1, lastTurnEndMs: turn.at, stalledNodes: [...new Set([...current.stalledNodes, ...a.stalledNodes])].sort(), lastEventId: turn.eventId ?? null };
  }
  return { episodeKey: episodeKey(turn.conversationKey, turn.at), conversationKey: turn.conversationKey, idleStartMs: turn.at, turnEnds: 1, lastTurnEndMs: turn.at, stalledNodes: [...a.stalledNodes].sort(), wakeIntentId: null, closedAtMs: null, lastEventId: turn.eventId ?? null };
}

/** A wake intent's stable id: the same episode and attempt always give the same id, across lease handoffs. */
export function wakeIntentId(episode: string, attempt: number): string {
  return crypto.createHash('sha256').update(`${episode}\u0000${attempt}`).digest('hex').slice(0, 32);
}

export interface WakeIntent {
  id: string;
  episodeKey: string;
  conversationKey: string;
  attempt: number;
  mintedAt: number;
  /** When the check-back is due: one wait-check interval after the wake is sent. */
  checkBackAt: number;
  /** `uncertain` (s10 §4.1): the delivery ended `outcome-unknown`; paced like `lost` (backoff, never the chain). */
  state: 'minted' | 'sent' | 'turn-started' | 'lost' | 'declined' | 'refused' | 'uncertain';
  reason: string | null;
  /** When the wake was handed to the Chief of Staff path; the check-back counts turn ends after this. */
  sentAt?: number;
  /** s10 §7.4: the hold reason before the send. */
  holdReason?: import('./ProjectMomentumRecords.js').HoldReason;
}

export function mintWake(episode: StopEpisode, attempt: number, now: number, intervalMs: number): WakeIntent {
  return { id: wakeIntentId(episode.episodeKey, attempt), episodeKey: episode.episodeKey, conversationKey: episode.conversationKey, attempt, mintedAt: now, checkBackAt: now + intervalMs, state: 'minted', reason: null };
}

/**
 * The check-back: due once `checkBackAt` has passed. A turn that started after the wake closes it; none means
 * the attempt is lost (only the owning machine's settle() writes `lost`), and a fresh wake may follow within
 * the Chief of Staff brakes.
 */
export function checkBack(w: WakeIntent, now: number, turnStartedSinceWake: boolean): { due: boolean; next: WakeIntent['state'] } {
  if (w.state !== 'sent' || now < w.checkBackAt) return { due: false, next: w.state };
  return { due: true, next: turnStartedSinceWake ? 'turn-started' : 'lost' };
}

/**
 * What the receiving side checks when a wake arrives: the project still has runnable work, isn't owner-paused,
 * has no turn running now, and this wake id (or another wake for the same episode) wasn't accepted already.
 */
export function acceptWake(args: { wakeId: string; episodeKey: string; seenWakeIds: ReadonlySet<string>; seenEpisodes: ReadonlySet<string>; runnable: boolean; ownerPaused: boolean; turnRunning: boolean }): { accept: boolean; why: string } {
  if (args.seenWakeIds.has(args.wakeId)) return { accept: false, why: 'duplicate-wake' };
  if (args.seenEpisodes.has(args.episodeKey)) return { accept: false, why: 'episode-already-woken' };
  if (args.ownerPaused) return { accept: false, why: 'owner-paused' };
  if (!args.runnable) return { accept: false, why: 'nothing-runnable' };
  if (args.turnRunning) return { accept: false, why: 'turn-running' };
  return { accept: true, why: 'ok' };
}
