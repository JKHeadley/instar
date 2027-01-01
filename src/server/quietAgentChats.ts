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

/** What is known of one Telegram chat when it is asked whether it may stand folded. */
export interface QuietChatFacts {
  /** When its records were read through without a message of a person; undefined = never. */
  checkedAt: string | undefined;
  /** The newest message any machine knows of. */
  lastActivity: string | null;
  /** Since when this machine's log runs without a gap. */
  logFrom: string | null;
  /** Each reason that keeps it in sight. One is enough; what could not be read is true. */
  keeps: Readonly<Record<string, boolean>>;
}
/** The one rule, for the list and for the topics answer, which knows more reasons. */
export const mayStandFolded = (f: QuietChatFacts, now: number): boolean => f.checkedAt !== undefined
  && !Object.values(f.keeps).some(Boolean) && silentSince(f.checkedAt, f.lastActivity, f.logFrom, now);

/**
 * The newest date any machine gave for a Telegram chat this machine lists too. Without it a chat that another machine
 * dates and this one does not stands in the list twice: once at its date and once, undated, at the very end.
 */
export class KnownTopicDates {
  private readonly dates = new Map<number, string>();

  learn(id: number, at: string | null): void {
    const t = timeOf(at), held = timeOf(this.dates.get(id));
    if (t !== null && (held === null || t > held)) this.dates.set(id, at as string);
  }
  newest(id: number, own: string | null): string | null {
    const known = this.dates.get(id);
    return known !== undefined && (timeOf(known) as number) > (timeOf(own) ?? -Infinity) ? known : own;
  }
}

const CLOSED_CARDS = new Set(['done', 'archived', 'removed']);
/**
 * Chats with an open question to the owner, and those the owner placed: they stay in the topics answer. `null` for a
 * source means that it could not be read, and then nothing is known.
 */
export function topicsKeptOpen(from: {
  notices: ReadonlyArray<{ open: boolean; topicId?: number; contextTopicIds?: readonly number[] }>;
  promises: ReadonlyArray<{ blockedOn?: string; topicId?: number }>;
  cards: ReadonlyArray<{ status: string; conversationKey: string | null }> | null;
  placedByOwner: ReadonlySet<string> | null;
}): ReadonlySet<number> | null {
  if (!from.cards || !from.placedByOwner) return null;
  const keys = [...from.placedByOwner, ...from.cards.filter((c) => !CLOSED_CARDS.has(c.status)).map((c) => c.conversationKey)];
  return new Set([
    ...from.notices.filter((n) => n.open).flatMap((n) => [n.topicId, ...(n.contextTopicIds ?? [])]),
    ...from.promises.filter((p) => p.blockedOn === 'user-input' || p.blockedOn === 'user-authorization').map((p) => p.topicId),
    ...keys.map((k) => Number(/^telegram:([1-9]\d*)$/.exec(k ?? '')?.[1])),
  ].filter((id): id is number => Number.isSafeInteger(id)));
}

/** One page of another machine's own list, as far as it says something about Telegram chats. */
export interface PeerChatPage {
  rows: ReadonlyArray<{ id: number; lastActivity: string | null; keep: boolean }>;
  /** Null: the machine knows the question and could not read its log. Undefined: a version that does not know it. */
  history: { humans: ReadonlySet<number>; inUse: ReadonlySet<number> } | null | undefined;
  /** The date of the page's last row of any kind, and the cursor of the page behind it. */
  lastAt: string | null;
  next: string | null;
  unreadBehind: boolean;
}
/** `nothing`: it holds no list. `silent`: no answer came from it. `refused`: every other answer. */
export type PeerChatAnswer = PeerChatPage | 'nothing' | 'silent' | 'refused';
interface PeerChats { keep: ReadonlySet<number>; dates: KnownTopicDates; /** The chats it listed; null = it was read to where nothing open can follow. */ only: ReadonlySet<number> | null }

/**
 * What the other machines and the records say about old chats, for the topics answer. Read in the background at most
 * every ten minutes, only while an app reads, one round at a time for all of them. No answer ever waits for it: until
 * the first round is through nothing is known, and a machine that falls silent keeps what was last known of it. Each
 * list is read to its end, because the caller also remembers its rows.
 */
export class PeerChatFacts {
  static readonly EVERY_MS = 10 * 60_000;
  private static readonly PAGES_MAX = 8;
  private readonly machines = new Map<string, PeerChats | null>();
  private kept: ReadonlySet<number> | null = null;
  private startedAt: number | null = null;
  private running = false;
  private ended = 0;
  constructor(private readonly now: () => number = Date.now) {}

  /** How many rounds are through. */
  get rounds(): number { return this.ended; }

  /** `since`: only a chat with something newer than this, or unread, has to stay. A list too long to be read to its end
   *  still answers for every chat when it was read that far; null = nothing can be said of the rest. */
  look(machineIds: readonly string[], since: string | null, ask: (machineId: string, cursor: string | null) => Promise<PeerChatAnswer>,
    kept: () => Promise<ReadonlySet<number> | null>): ((id: number) => { keep: boolean; newest: string | null }) | null {
    const age = this.startedAt === null ? Infinity : this.now() - this.startedAt;
    if (!this.running && (age < 0 || age >= PeerChatFacts.EVERY_MS || machineIds.some((id) => !this.machines.has(id)))) {
      this.startedAt = this.now();
      this.running = true;
      void Promise.all([
        ...machineIds.map((id) => this.readMachine(id, since, ask)),
        kept().catch(() => null).then((k) => { this.kept = k; }), // @silent-fallback-ok: unread records leave every chat in sight.
      ]).then(() => {
        for (const id of this.machines.keys()) if (!machineIds.includes(id)) this.machines.delete(id);
      }).finally(() => { this.running = false; this.ended++; });
    }
    const known = machineIds.map((id) => this.machines.get(id) ?? null), open = this.kept;
    if (!open || known.includes(null)) return null;
    const all = known as PeerChats[];
    return (id) => ({
      keep: open.has(id) || all.some((m) => m.keep.has(id) || (m.only !== null && !m.only.has(id))),
      newest: all.reduce<string | null>((at, m) => m.dates.newest(id, at), null),
    });
  }

  private async readMachine(id: string, since: string | null, ask: (machineId: string, cursor: string | null) => Promise<PeerChatAnswer>): Promise<void> {
    const keep = new Set<number>(), listed = new Set<number>(), dates = new KnownTopicDates();
    const set = (only: ReadonlySet<number> | null): void => { this.machines.set(id, { keep, dates, only }); };
    let cursor: string | null = null, far = false;
    for (let page = 0; page < PeerChatFacts.PAGES_MAX; page++) {
      const a: PeerChatAnswer = await ask(id, cursor).catch(() => 'silent' as const); // @silent-fallback-ok: counts like a machine that did not answer.
      if (a === 'nothing') { set(null); return; }
      if (a === 'refused') { this.machines.set(id, null); return; }
      if (a === 'silent' || a.history === null) {
        // What was last known of it stays. A machine never heard is not waited for, as in the list; an unread log is.
        if (!this.machines.get(id)) { if (a === 'silent') set(null); else this.machines.set(id, null); }
        return;
      }
      for (const r of a.rows) { listed.add(r.id); dates.learn(r.id, r.lastActivity); if (r.keep) keep.add(r.id); }
      for (const n of [...(a.history?.humans ?? []), ...(a.history?.inUse ?? [])]) keep.add(n);
      if (!a.next) { set(null); return; }
      far ||= since !== null && !a.unreadBehind && !((timeOf(a.lastAt) ?? 0) > (timeOf(since) ?? Infinity));
      cursor = a.next;
    }
    set(far ? null : listed);
  }
}
