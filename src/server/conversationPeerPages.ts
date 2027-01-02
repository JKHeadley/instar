import { createHash } from 'node:crypto';
import type { Response } from 'express';
import { CONVERSATION_PEER_DEADLINE_MS } from './conversationPeerDeadline.js';

/**
 * The last good first page of each other machine, so a list over all machines does not stand still for one
 * silent machine. A machine that is not back after a short wait is shown from its last page; its request goes
 * on in the background and renews that page. Memory only: bounded, never on disk, empty after a restart.
 *
 * It knows nothing about lists, addresses or the way to a machine: one instance serves one kind of read, and a
 * caller gives the path (or any key that names the question) and a function that asks one machine and checks
 * the form of what came back. Pages are kept as that check gave them, so who may see a row, what was deleted
 * and what was read are decided again at every read. The same value is handed out more than once: a caller
 * never writes into it.
 */

/** What one machine answered. `silent` = no answer from the machine itself (time limit, no connection, 5xx). */
export type PeerAnswer<T> =
  | { kind: 'page'; value: T; bytes: number }
  | { kind: 'empty' } // it proved that it holds nothing
  | { kind: 'absent' } // it has no such read (404)
  | { kind: 'failed'; reason: string; silent: boolean; unreachable?: boolean; httpStatus?: number };

/** One machine's part of a read: its answer of now, or its last page (null = none) and why it is not fresh. */
export type PeerPart<T> =
  | { machineId: string; fresh: Exclude<PeerAnswer<T>, { kind: 'failed' }> }
  | { machineId: string; state: 'answering' | 'failed'; reason: string; failure?: Extract<PeerAnswer<T>, { kind: 'failed' }>; page: { value: T; at: number } | null };

/** A machine whose rows are not fresh in an answer, for an app that asked with `waiting=1`. */
export interface WaitingMachine { machineId: string; state: 'answering' | 'failed'; rowsAt: string | null }
/** An app may ask the same question again after this time, while a machine is still answering. */
export const READ_AGAIN_MS = 1000;
/** Every machine that is not fresh, and when to ask again; no field at all when all of them are. */
export function waitingFields(parts: ReadonlyArray<PeerPart<unknown>>): { waiting?: WaitingMachine[]; readAgainMs?: number } {
  const waiting = parts.flatMap((p) => 'fresh' in p ? [] : [{ machineId: p.machineId, state: p.state, rowsAt: p.page ? new Date(p.page.at).toISOString() : null }]);
  return waiting.length === 0 ? {} : { waiting, ...(waiting.some((w) => w.state === 'answering') ? { readAgainMs: READ_AGAIN_MS } : {}) };
}

/** The part of an answer that says which machine gave what; each read has the fields it knows. */
interface PoolPart {
  failed?: ReadonlyArray<{ machineId: string; error?: string; reason?: string }>;
  waiting?: WaitingMachine[];
  readAgainMs?: number;
  via?: Readonly<Record<string, unknown>>;
  truncated?: ReadonlyArray<{ machineId: string }>;
  asleepOrUnreachable?: ReadonlyArray<Record<string, unknown>>;
}

type AppWithTime = { summary: { asOf: unknown } };
const hasTime = (app: unknown): app is AppWithTime => (app as Partial<AppWithTime> | null)?.summary?.asOf !== undefined;

/**
 * Sends an answer, mostly one over all machines, with an ETag that changes only when something is new for the
 * reader, who then gets 304 instead of the same rows. The ETag leaves out what moves by itself: when kept rows were read (that there are such rows
 * still counts), when a machine was last seen, who answered first, and for a machine named in `waiting` the reason.
 * A machine that is only late, with its rows in the answer, is nothing new either: the ETag of the same answer with that
 * machine there, or failed, still holds. For a project's app it leaves out when the summary was made, except for the hour: a
 * page calls a summary older than a day "last updated" on a date, so the time a reader keeps must not fall that far behind
 * while the summary is still made anew. Made from this reader's own answer, and weak, so the answer is still packed.
 */
export function sendWithSteadyTag<B extends { pool?: PoolPart; projects?: ReadonlyArray<{ apps?: unknown[] }> }>(res: Response, body: B): void {
  const rest = JSON.stringify({ ...body, pool: undefined, projects: body.projects?.map((p) => ({ ...p,
    apps: p.apps?.map((a) => hasTime(a) ? { ...a, summary: { ...a.summary, asOf: String(a.summary.asOf).slice(0, 13) } } : a) })) });
  const { waiting: named = [], readAgainMs: _followsFromTheStates, ...pool }: PoolPart = body.pool ?? {};
  const others = <M extends { machineId?: unknown }>(list: readonly M[] | undefined) => list?.filter((m) => !named.some((w) => w.machineId === m.machineId));
  const tag = (waiting: WaitingMachine[]): void => {
    const parts = JSON.stringify([waiting.map((w) => ({ ...w, rowsAt: w.rowsAt !== null })), { ...pool,
      failed: others(pool.failed),
      asleepOrUnreachable: others(pool.asleepOrUnreachable)?.map((m) => ({ ...m, lastSeen: undefined })),
      via: pool.via && Object.entries(pool.via).sort(byName),
      truncated: pool.truncated?.map((t): [string, unknown] => [t.machineId, t]).sort(byName) }]);
    res.setHeader('ETag', `W/"${createHash('sha256').update(rest).update(parts).digest('base64url')}"`);
  };
  const isLate = (w: WaitingMachine) => w.state === 'answering' && w.rowsAt !== null;
  if (named.some(isLate)) {
    for (const as of [named.filter((w) => !isLate(w)), named.map((w) => isLate(w) ? { ...w, state: 'failed' as const } : w)]) {
      tag(as);
      // Only for a 304: a whole answer never carries the ETag of another one.
      if (res.req.fresh) { res.json(body); return; }
    }
  }
  tag(named);
  res.json(body);
}
const byName = (a: readonly [string, unknown], b: readonly [string, unknown]): number => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0;

/** A machine with a last page is waited for this long, if it answered last time. Without one this holds only for a
 *  reader that asks again by itself (`asksAgain`). */
export const PAGE_WAIT_MS = 500;
/** Wait briefly while the machine is still silent and has no saved page. */
export const SILENT_WAIT_MS = 400;
/** A machine that answered again may still need up to two seconds to return its rows. */
const RECOVERED_WAIT_MS = 2000;
/** The limit of the request itself, which goes on after the answer is sent. */
export const BACKGROUND_LIMIT_MS = 10_000;
/** The longest pause before a silent machine is asked again. */
export const MAX_PAUSE_MS = 30_000;
const RECENT_SILENCE_MS = 10 * 60_000;
const MAX_AGE_MS = 24 * 60 * 60_000;

/** `stale`: the machine's pages were dropped while this request was running, so its page is not kept.
 *  `dropped`: the caller dropped them, so a reader still waiting for it is not shown it either. */
interface Run<T> { startedAt: number; done: Promise<PeerAnswer<T>>; stale?: true; dropped?: true }
interface Machine<T> {
  running: Map<string, Run<T>>;
  /** Silences in a row, one for each full normal wait; the running request counts too (see `silences`). */
  missed: number;
  lastSilenceAt?: number;
  /** Requests in a row that ended without an answer. */
  fails: number;
  /** Why the last request failed; null after an answer. */
  failure: Extract<PeerAnswer<T>, { kind: 'failed' }> | null;
  nextAt: number;
  /** When the last request ended; an older request that ends later says nothing new. */
  settledAt: number;
}
interface Page<T> { machineId: string; value: T; bytes: number; at: number }
/** One machine's part of a read over several machines that is not put together yet. */
interface Open<T> { machineId: string; path: string; part: PeerPart<T> | null; dropped: boolean }

export class ConversationPeerPages<T> {
  private readonly machines = new Map<string, Machine<T>>();
  private readonly pages = new Map<string, Page<T>>();
  private readonly open = new Set<Open<T>>();

  /** `limits`: how much this kind of read may keep, the page used longest ago goes first; `pageWaitMs`, if not PAGE_WAIT_MS;
   *  and `waitMs`, the normal wait for a machine without a page. With `maxPages: 0` nothing is kept, only the wait gets shorter. */
  constructor(private readonly limits: { maxPages: number; maxBytes: number; pageWaitMs?: number; waitMs?: number } = { maxPages: 64, maxBytes: 8 * 1024 * 1024 }, private readonly now: () => number = Date.now) {}

  private get waitMs(): number { return this.limits.waitMs ?? CONVERSATION_PEER_DEADLINE_MS; }

  /** Keep only what belongs to machines that are still in the pool. `whole`: the names are the whole pool and not a part
   *  of it, so a reader still waiting for a machine that left is not shown its answer. */
  retain(machineIds: readonly string[], whole = false): void {
    for (const id of [...this.machines.keys()]) if (!machineIds.includes(id)) { if (whole) this.drop(id); this.forget(id); }
  }

  /** Drop everything known of a machine; a request still running for it is not kept either. */
  forget(machineId: string): void {
    this.machines.delete(machineId);
    this.dropPages(machineId);
  }

  /** Its pages are void, also those of requests still running. What is known of its silences stays. */
  drop(machineId: string): void { this.dropIf(machineId, () => true); }

  /** Some of its pages are void, also of requests still running (their `value` is not known yet: null) and in a `readAll` that still waits for others. */
  dropIf(machineId: string, isVoid: (path: string, value: T | null) => boolean): void {
    for (const [path, run] of this.machines.get(machineId)?.running ?? []) if (isVoid(path, null)) run.stale = run.dropped = true;
    for (const [k, p] of this.pages) if (p.machineId === machineId && isVoid(k.slice(machineId.length + 1), p.value)) this.pages.delete(k);
    for (const o of this.open) {
      const value = o.machineId === machineId ? pageIn(o.part) : null;
      if (value !== null && isVoid(o.path, value)) o.dropped = true;
    }
  }

  /** Reads several machines at once. A page that became void while another machine was still answering is left out, and so
   *  is one of a machine that is not among `members` any more, asked for when all have answered. */
  async readAll(asks: ReadonlyArray<{ machineId: string; path: string; ask: (limitMs: number) => Promise<PeerAnswer<T>> }>, members: () => readonly string[], asksAgain = false): Promise<PeerPart<T>[]> {
    const open = asks.map((a): Open<T> => ({ machineId: a.machineId, path: a.path, part: null, dropped: false }));
    for (const o of open) this.open.add(o);
    try {
      const parts = await Promise.all(asks.map(async (a, i) => (open[i].part = await this.read(a.machineId, a.path, a.ask, asksAgain))));
      const still = members();
      return parts.map((part, i) => {
        if (pageIn(part) === null || (!open[i].dropped && still.includes(part.machineId))) return part;
        return 'fresh' in part ? this.missing(part.machineId, this.machines.get(part.machineId)?.failure ?? null, null) : { ...part, page: null };
      });
    } finally { for (const o of open) this.open.delete(o); }
  }

  private missing(machineId: string, failure: Extract<PeerAnswer<T>, { kind: 'failed' }> | null, page: { value: T; at: number } | null): PeerPart<T> {
    return { machineId, state: failure ? 'failed' : 'answering', reason: failure?.reason ?? 'deadline', ...(failure ? { failure } : {}), page };
  }

  /** `asksAgain`: the reader reads once more while a machine is still answering, so it need not stand still for the first page. */
  async read(machineId: string, path: string, ask: (limitMs: number) => Promise<PeerAnswer<T>>, asksAgain = false): Promise<PeerPart<T>> {
    let m = this.machines.get(machineId);
    if (!m) this.machines.set(machineId, m = { running: new Map(), missed: 0, fails: 0, failure: null, nextAt: 0, settledAt: 0 });
    const now = this.now();
    let run = m.running.get(path);
    // Only the first read of a question is short. The next one has nothing to hurry for: it waits for the answer as every read does.
    const short = asksAgain && !run;
    // The pause is never longer than its cap, also when the clock was set back.
    if (!run && (now >= m.nextAt || m.nextAt - now > MAX_PAUSE_MS)) run = this.start(m, machineId, path, ask);
    const answer = run ? await within(run.done, this.waitFor(m, run, this.pageOf(machineId, path) !== null, short)) : null;
    if (answer && answer.kind !== 'failed' && !(answer.kind === 'page' && run?.dropped)) return { machineId, fresh: answer };
    return this.missing(machineId, answer?.kind === 'failed' ? answer : m.failure, this.pageOf(machineId, path));
  }

  private waitFor(m: Machine<T>, run: Run<T>, hasPage: boolean, short: boolean): number {
    const missed = this.silences(m);
    const pageWaitMs = this.limits.pageWaitMs ?? PAGE_WAIT_MS;
    if (hasPage) return missed > 0 ? 0 : Math.max(0, pageWaitMs - (this.now() - run.startedAt));
    // A quick answer clears the backoff but does not erase a recent silence on another read.
    const age = m.lastSilenceAt === undefined ? Infinity : this.now() - m.lastSilenceAt;
    if (missed > 0 || (age >= 0 && age < RECENT_SILENCE_MS)) {
      const limit = missed > 0 ? SILENT_WAIT_MS : RECOVERED_WAIT_MS;
      return Math.min(limit, this.waitMs, short ? pageWaitMs : Infinity);
    }
    // Only this wait is shorter. What counts as a silence stays the normal wait, so a machine that needs 1.1 s is not silent.
    return short ? Math.min(pageWaitMs, this.waitMs) : this.waitMs;
  }

  private silences(m: { missed: number; running: ReadonlyMap<string, { startedAt: number }> }): number {
    let oldest = this.now();
    for (const r of m.running.values()) if (r.startedAt < oldest) oldest = r.startedAt;
    return m.missed + Math.floor((this.now() - oldest) / this.waitMs);
  }

  private start(m: Machine<T>, machineId: string, path: string, ask: (limitMs: number) => Promise<PeerAnswer<T>>): Run<T> {
    const startedAt = this.now();
    const done = ask(BACKGROUND_LIMIT_MS)
      .catch((): PeerAnswer<T> => ({ kind: 'failed', reason: 'unreachable', silent: true })) // @silent-fallback-ok — the machine is named as failed in the answer
      .then((answer) => {
        const before = m.missed;
        // One silence for each full normal wait that this request took.
        const missed = this.silences({ ...m, running: new Map([[path, { startedAt }]]) });
        const newest = startedAt >= m.settledAt;
        m.running.delete(path);
        // Forgotten meanwhile (left the pool, address refused): nothing of it is kept.
        if (this.machines.get(machineId) === m) this.settle(m, machineId, path, startedAt, answer, run.stale === true);
        // An answer that came after the wait is taken in, but the next read does not stand still for this machine again.
        if (missed > before) m.missed = newest ? missed : before;
        return answer;
      });
    const run: Run<T> = { startedAt, done };
    m.running.set(path, run);
    return run;
  }

  private settle(m: Machine<T>, machineId: string, path: string, startedAt: number, answer: PeerAnswer<T>, stale: boolean): void {
    const now = this.now();
    if (now - startedAt >= this.waitMs || (answer.kind === 'failed' && answer.silent)) {
      m.lastSilenceAt = now;
    }
    if (answer.kind === 'failed' && answer.silent) {
      if (startedAt < m.settledAt) return;
      m.missed += Math.max(1, Math.floor((now - startedAt) / this.waitMs));
      m.fails += 1;
      m.failure = answer;
      // Asked again at the next read, then after 2, 4, 8, 16 and at most 30 seconds.
      m.nextAt = m.fails < 2 ? 0 : now + Math.min(MAX_PAUSE_MS, 1000 * 2 ** Math.min(m.fails - 1, 5));
      m.settledAt = now;
      return;
    }
    Object.assign(m, { missed: 0, fails: 0, nextAt: 0, settledAt: now, failure: answer.kind === 'failed' ? answer : null });
    if (answer.kind !== 'page') { // it answered, and not with rows: its old rows are void
      for (const run of m.running.values()) run.stale = true;
      this.dropPages(machineId);
      return;
    }
    if (stale) return;
    const key = keyOf(machineId, path);
    this.pages.delete(key);
    this.pages.set(key, { machineId, value: answer.value, bytes: answer.bytes, at: now });
    let bytes = 0;
    for (const p of this.pages.values()) bytes += p.bytes;
    for (const [k, p] of this.pages) {
      if (this.pages.size <= this.limits.maxPages && bytes <= this.limits.maxBytes) break;
      this.pages.delete(k);
      bytes -= p.bytes;
    }
  }

  private pageOf(machineId: string, path: string): Page<T> | null {
    const key = keyOf(machineId, path);
    const page = this.pages.get(key);
    if (!page) return null;
    this.pages.delete(key);
    if (this.now() - page.at > MAX_AGE_MS) return null;
    this.pages.set(key, page); // the page used last is dropped last
    return page;
  }

  private dropPages(machineId: string): void {
    for (const [k, p] of this.pages) if (p.machineId === machineId) this.pages.delete(k);
  }
}

const pageIn = <T>(part: PeerPart<T> | null): T | null => part === null ? null : 'fresh' in part ? (part.fresh.kind === 'page' ? part.fresh.value : null) : part.page?.value ?? null;

const keyOf = (machineId: string, path: string): string => `${machineId}\n${path}`;

/** The result, or null when the time is over first. */
async function within<R>(work: Promise<R>, ms: number): Promise<R | null> {
  if (ms <= 0) return null;
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([work, new Promise<null>((resolve) => { timer = setTimeout(resolve, ms, null); })]);
  } finally { clearTimeout(timer); }
}
