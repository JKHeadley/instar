/**
 * Quiet agent chats: old Telegram chats in which no message of a person was found may stand folded in the owner's list.
 *
 * For display only. A folded chat is still listed, found by search and one tap away; the mark grants nothing, moves
 * nothing and never stands in for the strict proof `agentWorkOnly`. What is not known keeps a chat visible.
 */
const IDS_MAX = 20_000;

/** The chats in which one machine's whole retained log shows a person; null while any part of it is unread. */
export interface TopicHistoryScan { humans: ReadonlySet<number>; from: string | null }

const timeOf = (v: unknown): number | null => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(v)) return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : t;
};
const ids = (v: unknown): Set<number> | null => (Array.isArray(v) && v.length <= IDS_MAX
  && v.every((n) => Number.isSafeInteger(n) && n > 1) ? new Set(v as number[]) : null);

/** What another machine of this agent is told: numbers of listed chats only, no text, name or time. */
export const sendTopicHistory = (scan: TopicHistoryScan, inUse: ReadonlySet<number>, listed: (id: number) => boolean): { humans: number[]; inUse: number[] } => {
  const own = (set: ReadonlySet<number>) => [...set].filter((id) => Number.isSafeInteger(id) && id > 1 && listed(id));
  return { humans: own(scan.humans), inUse: own(inUse) };
};
/** Another machine's answer, checked; null when it has none, so that nothing is folded on it. */
export function readTopicHistory(raw: unknown): { humans: Set<number>; inUse: Set<number> } | null {
  if (!raw || typeof raw !== 'object') return null;
  const humans = ids((raw as Record<string, unknown>).humans), inUse = ids((raw as Record<string, unknown>).inUse);
  return humans && inUse ? { humans, inUse } : null;
}

/**
 * Was nothing written in this chat since the records were read? This machine's log must run without a gap from that
 * reading on. A chat without any date had no message the log knows of.
 */
export function silentSince(checkedAt: unknown, lastActivity: string | null, logFrom: string | null, now: number): boolean {
  const checked = timeOf(checkedAt), from = timeOf(logFrom), seen = timeOf(lastActivity);
  return checked !== null && checked <= now && from !== null && from <= checked
    && (lastActivity === null || (seen !== null && seen <= checked));
}

/**
 * The newest date any machine gave for a Telegram chat this machine lists too. Without it a chat that another machine
 * dates and this one does not stands in the list twice: once at its date and once, undated, at the very end.
 */
export class KnownTopicDates {
  /** About as long as one list is read, page by page. */
  static readonly SETTLED_MS = 120_000;
  private readonly dates = new Map<number, { at: string; learned: number; from: string }>();
  private readonly missed = new Map<string, number>();

  learn(id: number, at: string | null, from: string, now: number): void {
    const t = timeOf(at), held = timeOf(this.dates.get(id)?.at);
    if (t !== null && (held === null || t > held)) this.dates.set(id, { at: at as string, learned: now, from });
  }
  /** A machine did not answer: a list being read now may lack what it dates. */
  missing(machine: string, now: number): void { this.missed.set(machine, now); }
  /** The newest date known, for any question about age. */
  newest(id: number, own: string | null): string | null {
    const known = this.dates.get(id);
    return known && (timeOf(known.at) as number) > (timeOf(own) ?? -Infinity) ? known.at : own;
  }
  /**
   * The date to list a chat at. On a later page the chat may only stand at an earlier place if that page surely showed
   * it there: not when its message just arrived, nor when the machine that dates it was missing while the list was read.
   */
  at(id: number, own: string | null, laterPage: boolean, now: number): string | null {
    const known = this.dates.get(id);
    if (!known) return own;
    const recent = (t: number | undefined) => t !== undefined && Math.abs(now - t) < KnownTopicDates.SETTLED_MS;
    if (laterPage && (recent(timeOf(known.at) as number) || (recent(known.learned) && recent(this.missed.get(known.from))))) return own;
    return this.newest(id, own);
  }
}
