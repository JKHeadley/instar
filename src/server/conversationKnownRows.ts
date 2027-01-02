/**
 * The rows that each other machine last gave for the list over all machines, one list per machine and reader.
 * They are shown only when the machine itself gives no answer. Every page that does answer replaces the stretch
 * of the list it covers, so a chat that moved, or is gone, does not stay behind.
 *
 * Memory only: bounded, never on disk, empty after a restart. Rows are kept as the route checked them, so who
 * may see a row, what was deleted and what was read are decided again at every read.
 */
export interface KnownPage<R> { rows: readonly R[]; more: boolean }

/** `ticket` = the order in which the machine was asked; `at` = when it answered. */
interface Known<R> { row: R; ticket: number; at: number }
/** The part of the list that one answer covered: after `from`, up to and with `end` (null = to the end). */
interface Stretch { from: string | null; end: string | null; ticket: number; at: number }
interface List<R> { machineId: string; reader: string; rows: Map<string, Known<R>>; whole: boolean; covered: Stretch[] }

const MAX_AGE_MS = 24 * 60 * 60_000;
/** No request runs this long, so no answer that is older than this can still come in. */
const LATEST_ANSWER_MS = 60_000;
const MAX_STRETCHES = 100;

export class ConversationKnownRows<R> {
  private readonly lists = new Map<string, List<R>>();
  private readonly voided = new Map<string, number>();
  private members: readonly string[] = [];
  private tickets = 0;
  private lastVoid = 0;

  /** `keyOf` names a chat; `isAfter` says whether a row stands strictly after a place in the list (null = its start). */
  constructor(
    private readonly keyOf: (row: R) => string,
    private readonly cursorOf: (row: R) => string,
    private readonly isAfter: (row: R, cursor: string | null) => boolean,
    private readonly maxRows = 20_000,
    private readonly now: () => number = Date.now,
  ) {}

  /** Taken before a machine is asked. It orders the answers: a late old one never undoes a newer one, or a refusal. */
  ticket(): number { return ++this.tickets; }

  /** Changes whenever rows of a machine became void. */
  get voids(): number { return this.lastVoid; }

  /** The machine refused, held nothing or left after this ticket was taken. */
  isVoid(machineId: string, ticket: number): boolean { return ticket < (this.voided.get(machineId) ?? 0); }

  /** A page as the machine answered it. */
  learn(machineId: string, reader: string, cursor: string | null, page: KnownPage<R>, ticket: number): void {
    if (this.isVoid(machineId, ticket)) return;
    const last = page.rows[page.rows.length - 1];
    if (page.more && !last) return; // it covers nothing that could be named
    const id = `${machineId}\n${reader}`;
    const list: List<R> = this.lists.get(id) ?? { machineId, reader, rows: new Map(), whole: false, covered: [] };
    const at = this.now();
    const end = page.more && last ? this.cursorOf(last) : null;
    let beyond = false;
    for (const [key, k] of list.rows) {
      if (end !== null && this.isAfter(k.row, end)) beyond = true;
      else if (k.ticket <= ticket && this.isAfter(k.row, cursor)) list.rows.delete(key);
    }
    const newer = list.covered.filter((s) => s.ticket > ticket);
    for (const row of page.rows) {
      const key = this.keyOf(row);
      if ((list.rows.get(key)?.ticket ?? 0) > ticket) continue;
      if (newer.some((s) => this.isAfter(row, s.from) && (s.end === null || !this.isAfter(row, s.end)))) continue;
      list.rows.set(key, { row, ticket, at });
    }
    if (end === null) list.whole = true;
    else if (!beyond) list.whole = false;
    list.covered = [...list.covered.filter((s) => at - s.at < LATEST_ANSWER_MS), { from: cursor, end, ticket, at }].slice(-MAX_STRETCHES);
    this.lists.delete(id);
    this.lists.set(id, list); // the list used last is dropped last
    let total = 0;
    for (const l of this.lists.values()) total += l.rows.size;
    for (const [other, l] of this.lists) {
      if (total <= this.maxRows) break;
      this.lists.delete(other);
      total -= l.rows.size;
    }
  }

  /** What the machine last gave after `cursor`, without the chats this list has `shown` already. `null` = nothing is known of this machine. */
  after(machineId: string, reader: string, cursor: string | null, shown: ReadonlySet<string>): { rows: R[]; more: boolean; at: number } | null {
    const list = this.lists.get(`${machineId}\n${reader}`);
    if (!list) return null;
    const oldest = this.now() - MAX_AGE_MS;
    const rows: R[] = [];
    let at = Infinity;
    for (const [key, k] of list.rows) {
      if (k.at < oldest || shown.has(key) || !this.isAfter(k.row, cursor)) continue;
      rows.push(k.row);
      at = Math.min(at, k.at);
    }
    return rows.length > 0 ? { rows, more: !list.whole, at } : null;
  }

  /** The machine refused, or answered that it has nothing: its rows are void, also those still on their way. */
  forget(machineId: string): void {
    this.voided.set(machineId, this.lastVoid = this.ticket());
    for (const [id, l] of this.lists) if (l.machineId === machineId) this.lists.delete(id);
  }

  /** Keep only what belongs to machines that are still in the pool. */
  retain(machineIds: readonly string[]): void {
    for (const id of this.members) if (!machineIds.includes(id)) this.forget(id);
    this.members = [...machineIds];
  }
}
