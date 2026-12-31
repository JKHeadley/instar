export type ProjectState = 'paused' | 'done' | 'claims-done' | 'waiting-on-you' | 'moving' | 'stalled' | 'drifting' | 'stopped-retrying' | 'quiet' | 'unknown';

/** The words a person sees for each state. The server owns them so every surface says the same thing. */
export const PROJECT_STATE_WORDS: Record<ProjectState, string> = {
  paused: 'Paused by you',
  done: 'Done',
  'claims-done': "Says it's done, not confirmed yet",
  'waiting-on-you': 'Waiting on you',
  moving: 'Moving',
  stalled: 'Stalled',
  drifting: 'Drifting',
  'stopped-retrying': 'I stopped retrying: needs a look',
  quiet: 'Quiet',
  unknown: 'Not known yet',
};

/**
 * Project Momentum's wait facet as a person reads it (docs/specs/project-momentum-s12-states.md §1). A check that
 * recorded a facet says `moving`, but the row never calls it progress: these words replace "Moving".
 */
export type ProjectWaitFacet = 'all-held' | 'owner' | 'fix-in-progress';
export const WAIT_FACET_WORDS: Record<ProjectWaitFacet, string> = {
  'all-held': 'All steps waiting',
  'fix-in-progress': 'Held: fix in progress',
  owner: 'Waiting on you',
};
export const isWaitFacet = (v: unknown): v is ProjectWaitFacet => v === 'all-held' || v === 'owner' || v === 'fix-in-progress';

/** A Chief of Staff verdict (and the loop's own parked flag) as one plain state. Parked is the loop giving up, never an owner pause. */
export function projectState(row: { lastVerdict: string | null; parked: boolean; pausedBy?: unknown }): ProjectState {
  if (row.lastVerdict === 'done-verified') return 'done';
  if (row.pausedBy) return 'paused';
  if (row.parked) return 'stopped-retrying';
  switch (row.lastVerdict) {
    case 'claims-done': return 'claims-done';
    case 'waiting-on-user': return 'waiting-on-you';
    case 'moving': case 'moving-under-existing-owner': return 'moving';
    case 'stalled': return 'stalled';
    case 'drifting': return 'drifting';
    default: return 'unknown';
  }
}

/** A time as a person says it, in the owner's zone: "9:14 AM" today, "yesterday", else "Nov 13". */
export function dayWords(iso: string, now: number, timeZone?: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return 'an unknown time';
  const fmt = (o: Intl.DateTimeFormatOptions, ms: number) => {
    try { return new Intl.DateTimeFormat('en-US', { ...o, ...(timeZone ? { timeZone } : {}) }).format(new Date(ms)); }
    catch { return new Intl.DateTimeFormat('en-US', o).format(new Date(ms)); } // @silent-fallback-ok: an invalid zone reads in this machine's zone
  };
  const day = (ms: number) => fmt({ year: 'numeric', month: '2-digit', day: '2-digit' }, ms);
  if (day(t) === day(now)) return fmt({ hour: 'numeric', minute: '2-digit' }, t);
  if (day(t) === day(now - 86_400_000)) return 'yesterday';
  return fmt({ month: 'short', day: 'numeric' }, t);
}

/**
 * What a `moving` project only waits for; the verdict still controls every action. `ours`: the agents' own wait, never
 * progress and never the person's turn. A measurement counts only when nothing else is left (`onlyMeasuringLeft`).
 */
export function projectWaitWords(
  wait: { until?: string | null; reason: string } | null | undefined,
  facet: unknown,
  measured: readonly { state: string; moved: boolean; deadline: string | null }[] | undefined,
  onlyMeasuringLeft: boolean, now: number, timeZone?: string,
): { words: string; ours: boolean } | null {
  if (wait) {
    const until = wait.until && Number.isFinite(Date.parse(wait.until)) ? ` until ${dayWords(wait.until, now, timeZone)}` : '';
    return { words: `Waiting on us${until}: ${wait.reason}`, ours: true };
  }
  if (isWaitFacet(facet)) return { words: WAIT_FACET_WORDS[facet], ours: facet !== 'owner' };
  if (!onlyMeasuringLeft) return null;
  const pending = measured?.filter(i => i.moved && (i.state === 'measuring' || i.state === 'overdue'));
  if (!pending?.length) return null;
  const due = pending.flatMap(i => i.deadline && Number.isFinite(Date.parse(i.deadline)) ? [i.deadline] : [])
    .sort((x, y) => Date.parse(x) - Date.parse(y))[0];
  return { words: due ? `Agents are measuring it · Report due ${dayWords(due, now, timeZone)}` : 'Agents are measuring it', ours: true };
}
