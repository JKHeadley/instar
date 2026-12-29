/**
 * Since when nobody could read a tracked project (docs/specs/project-momentum-s12-states.md §3, the project alarms).
 *
 * Each machine notes it for the projects it has part in, in a record of its own (`momentum-state`, kind `unread`, under
 * the project's key) that replicates. The ordinary looks and their freshness record stay as they are: another machine
 * writes them too, and for a project it does not have they always fail, which means nothing.
 *
 * Pure. Three moments write a record: the time starts, a failed look 30 minutes later proves it, a successful look ends
 * it. In between nothing is written.
 */
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';

/** A project that could not be read for this long is told to the diagnosis conversation (MomentumOwnerFixService). */
export const UNREAD_ALARM_MS = 30 * 60_000;

/** The open time, if any, and when a look last succeeded. */
export interface UnreadTimes { since: number | null; at: number; readAt: number }

/** Any machine's end closes the time for all; of the records since then the earliest start and the latest failed look count. */
export function unreadTimes(entries: ReadonlyArray<MomentumUnionEntry>, key: string): UnreadTimes {
  const rows: Array<{ since: number | null; at: number; readAt: number }> = [];
  for (const { data: d } of entries) {
    if (d.recordType !== 'momentum-state' || d.conversationKey !== key || d.writerRole !== 'server') continue;
    const b = d.body as Record<string, unknown> | undefined;
    if (b?.kind !== 'unread' || typeof b.at !== 'number' || typeof b.readAt !== 'number') continue;
    rows.push({ since: typeof b.since === 'number' ? b.since : null, at: b.at, readAt: b.readAt });
  }
  const readAt = Math.max(0, ...rows.map((r) => r.readAt));
  const open = rows.filter((r): r is { since: number; at: number; readAt: number } => r.since !== null && r.since > readAt);
  return open.length ? { since: Math.min(...open.map((r) => r.since)), at: Math.max(...open.map((r) => r.at)), readAt } : { since: null, at: 0, readAt };
}

/** What a look at `now` has to write, or null. The clocks of two machines may differ a little: a start lies after the last end, an end after its start. */
export function unreadNote(times: UnreadTimes, readable: boolean, now: number): { kind: 'unread' } & UnreadTimes | null {
  const { since, at, readAt } = times;
  if (readable) return since === null ? null : { kind: 'unread', since: null, at: now, readAt: Math.max(now, since, at) };
  if (since === null) { const start = Math.max(now, readAt + 1); return { kind: 'unread', since: start, at: start, readAt }; }
  return now - since >= UNREAD_ALARM_MS && at - since < UNREAD_ALARM_MS ? { kind: 'unread', since, at: now, readAt } : null;
}
