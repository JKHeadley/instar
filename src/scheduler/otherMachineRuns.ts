/**
 * After a takeover: did another machine already run a job at the time this one missed?
 * The answer comes from that machine's own `GET /jobs`. A machine without the lead has no
 * scheduler and an empty job list, so it adds `lastRuns` from its stored job states.
 */

import { Cron } from 'croner';

/** Two clocks may differ this much; the doubt counts as "it ran", never as a second run. */
const CLOCK_TOLERANCE_MS = 60_000;

/** When each job last started there, or null when the answer does not say (an older version). */
export function lastRunsOf(body: unknown): Record<string, string | null> | null {
  if (!body || typeof body !== 'object') return null;
  const { lastRuns, jobs } = body as { lastRuns?: unknown; jobs?: unknown };
  const out: Record<string, string | null> = {};
  if (lastRuns && typeof lastRuns === 'object' && !Array.isArray(lastRuns)) {
    for (const [slug, at] of Object.entries(lastRuns)) out[slug] = typeof at === 'string' ? at : null;
    return out;
  }
  if (!Array.isArray(jobs) || jobs.length === 0) return null;
  for (const row of jobs as Array<{ slug?: unknown; state?: { lastRun?: unknown } | null }>) {
    if (typeof row?.slug === 'string') out[row.slug] = typeof row.state?.lastRun === 'string' ? row.state.lastRun : null;
  }
  return out;
}

export function ranSince(lastRun: string | null | undefined, dueMs: number): boolean {
  return !!lastRun && !(Date.parse(lastRun) < dueMs - CLOCK_TOLERANCE_MS); // an unreadable time counts as "it ran"
}

/** The newest scheduled time that has passed, or null when none lies within about a year. */
export function latestDueTime(task: { nextRun(from?: Date): Date | null }, now: number): number | null {
  for (let back = 60 * 60_000; back <= 400 * 24 * 60 * 60_000; back *= 2) {
    let due = task.nextRun(new Date(now - back))?.getTime() ?? Infinity;
    if (due > now) continue;
    for (let next = due; next <= now; next = task.nextRun(new Date(due))?.getTime() ?? Infinity) due = next;
    return due;
  }
  return null;
}

/**
 * Only the lead starts these jobs. When the machine this one took over from already led at the
 * missed time, no other can have run the job; otherwise every other machine is asked.
 */
export function machinesToAsk(previousLead: { holder: string; since: number } | null, dueMs: number, others: string[] | null, self: string): string[] | null {
  const asked = previousLead && previousLead.since <= dueMs - CLOCK_TOLERANCE_MS ? [previousLead.holder] : others;
  return asked?.filter(id => id !== self) ?? null;
}

/** False also for a schedule that cannot be read: the save itself reports that. */
export function comesOnceADayOrLess(schedule: string): boolean {
  try {
    const [first, second] = new Cron(schedule, { paused: true }).nextRuns(2);
    return !!first && (!second || second.getTime() - first.getTime() >= 23 * 60 * 60_000); // 23 h: the day the clocks change
  } catch { return false; } // @silent-fallback-ok — only a hint is left out
}
