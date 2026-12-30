/**
 * What a conversation waits for without having registered it: an order it gave, and a pull request
 * that one of its open commitments names. SessionWaits looks at registered waits; this class reads
 * the same facts from the stores that already hold them, so nobody has to register anything.
 *
 * - Orders come in ONE bulk read per pass, open and closed ones alike. An order that opened and
 *   closed between two passes, in a pause or during a change of lead is therefore still found.
 * - Only two things are replicated: the time this began (endings before it are never told) and one
 *   row per letter with the results it carries. A wait itself gets no row.
 * - Told is only what another party delivered without a letter. Every other ending is only noted.
 * - Letters of one conversation are collected. A named closer's result may go out once in two hours,
 *   one without a name once in four, and everything that waits goes along.
 * - A closed pull request is evidence for the session. It never fulfils the commitment.
 *
 * The looks themselves stay in two files on the leading machine: hashed ids, times and counts, no
 * text and no conversation. They are the proof of the rhythm, never an input of a decision.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { neutralizeUntrusted } from '../orders/orderModel.js';
import type { OrderService } from '../orders/OrderService.js';
import type { Commitment } from '../monitoring/CommitmentTracker.js';
import { maybeRotateJsonlSegment } from '../utils/jsonl-rotation.js';
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';
import { buildMomentumRecordData, momentumRecordKey, PROJECT_MOMENTUM_STORE_KEY } from './ProjectMomentumRecords.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';

const HOUR = 3_600_000;
const NAMED_EVERY = 2 * HOUR;
const UNNAMED_EVERY = 4 * HOUR;
/** An ending older than this is noted only when the wait was being looked at. */
const NOTE_WINDOW = 48 * HOUR;
const LATE_AFTER = 6 * 60_000;
const RESULTS_PER_LETTER = 100;
const TIME_FOR_LETTERS = 7_000;

/** A look at a source outside this process. `at` is when it ended, where the source says so. */
export interface SourceAnswer { ok: boolean; state: string; at?: number }
type Kind = 'order' | 'unconfirmed' | 'pr';
interface Row { derivedWait: true; start?: number; batch?: string; items?: Array<[string, string]>; sentAt?: number; uncertain?: boolean }
interface Batch { key: string; id: string; items: Array<[string, string]>; sentAt?: number }
interface Result { item: string; result: string; at: number; named: boolean }
/** First look, last look, looks, longest gap in ms (-1: only one look so far), gaps nobody measured (1: change of lead, 2: pause). */
type Look = [number, number, number, number, number];
/** `ended`: when the ending was noted; negative while a pull request's result still waits for its letter and is read again for it. */
interface Looks { epoch: number | null; open: Record<string, Look>; ended: Record<string, number> }

export interface DerivedWaitPorts {
  /** Every order of every machine, or null while orders are off. */
  orders?: () => Promise<Awaited<ReturnType<OrderService['list']>> | null>;
  openCommitments?: () => readonly Commitment[];
  /** The state folder for the looks; without it they are only kept in memory. */
  looksDir?: string;
  emit: (store: string, key: string, build: ReturnType<typeof buildMomentumRecordData>) => boolean;
  tell: (key: string, id: string, line: string, current: () => boolean) => Promise<boolean | 'uncertain'>;
}
export interface DerivedWaitDeps {
  repo?: string;
  now: () => number;
  epoch: () => number | null;
  isOwnerPaused: (key: string) => boolean;
}

/** The conversation a commitment belongs to, or null when its owner is not certain. */
export function commitmentConversation(c: Commitment): string | null {
  if (c.order || c.boundTuple) return null;
  const owner = c.topicId && c.topicId > 0 ? 'telegram:' + c.topicId : c.sourceVerified ? c.sourceConversationKey ?? null : null;
  return c.sourceConversationKey && c.sourceConversationKey !== owner ? null : owner;
}

/** Pull requests a text names outright: a link into our repository, or "PR" / "pull request" and its number. A bare number names nothing. */
export function namedPullRequests(text: string, repo: string): string[] {
  const link = `github\\.com/${repo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/pull/([1-9]\\d{0,6})\\b`;
  return [...new Set([...text.matchAll(new RegExp(link, 'gi')), ...text.matchAll(/\b(?:PR|pull request)\s*#?([1-9]\d{0,6})\b/gi)].map((m) => m[1]))];
}

const opaque = (item: string) => createHash('sha256').update(item).digest('hex').slice(0, 16);

/** The beginning of what an order asked for, on one line, so its giver need not look it up. */
function wanted(text: string): string {
  const all = [...neutralizeUntrusted(text.replace(/\s+/g, ' ').replaceAll('"', "'").trim())];
  return all.length > 80 ? all.slice(0, 79).join('') + '…' : all.join('');
}

function sentence([item, result]: [string, string], wants: ReadonlyMap<string, string>): string {
  const [kind, id, commitment] = item.split('/'), want = wants.get(item);
  return kind === 'pr' ? `Pull request ${id}, named in your open commitment ${commitment}, is ${result}. The commitment itself stays open.` : `The order ${id}${want ? ` ("${wanted(want)}")` : ''} is ${result}.`;
}

function fold(entries: readonly MomentumUnionEntry[]) {
  let start: number | null = null;
  const batches = new Map<string, Batch>();
  for (const { data: d } of entries) {
    const b = d.body as Row | undefined;
    if (d.recordType !== 'momentum-state' || d.writerRole !== 'server' || typeof d.conversationKey !== 'string' || b?.derivedWait !== true) continue;
    // The earliest start counts. A new leader that has not received it yet may write a later one; that one then never counts.
    if (typeof b.start === 'number') start = Math.min(start ?? b.start, b.start);
    if (typeof b.batch !== 'string' || !Array.isArray(b.items)) continue;
    if (!batches.get(b.batch)?.sentAt) batches.set(b.batch, { key: d.conversationKey, id: b.batch, items: b.items, sentAt: b.sentAt });
  }
  return { start, batches };
}

/** `<conversation>|<item>` of every result a letter carries; with `sent`, only of letters that went out. */
export function derivedResults(entries: readonly MomentumUnionEntry[], sent = false): Set<string> {
  return new Set([...fold(entries).batches.values()].filter((b) => !sent || b.sentAt).flatMap((b) => b.items.map(([item]) => `${b.key}|${item}`)));
}

export class DerivedWaits {
  private looks: Looks | null = null;
  private turn = 0;
  constructor(private d: DerivedWaitDeps, private ports: DerivedWaitPorts) {}

  private save(key: string, parts: string[], body: Omit<Row, 'derivedWait'>): boolean {
    const recordKey = momentumRecordKey('momentum-state', key, ['derived-wait', ...parts]);
    return this.ports.emit(PROJECT_MOMENTUM_STORE_KEY, recordKey, buildMomentumRecordData({
      type: 'momentum-state', writerRole: 'server', conversationKey: key, recordKey, body: { derivedWait: true, ...body } }));
  }

  /** One pass. `registered` holds `<conversation>|<kind>/<id>` of explicit waits, which SessionWaits reports itself. */
  async check(entries: readonly MomentumUnionEntry[], registered: ReadonlySet<string>, read: (pr: string) => Promise<SourceAnswer>, maxReads: number, until: number, current: () => boolean): Promise<void> {
    const now = this.d.now(), began = Date.now();
    const listed = await this.ports.orders?.() ?? null;
    if (!current()) return;
    const orders = listed?.orders ?? [];
    const { start, batches } = fold(entries);
    if (start === null) {
      // The row needs some conversation as its address; which one does not matter, every reader looks for the row itself.
      const address = orders[0]?.block.issuer.conversationKey ?? this.ports.openCommitments?.().map(commitmentConversation).find((key) => key);
      if (address) this.save(address, ['start', String(now)], { start: now });
      return;
    }
    const looks = this.load();
    const sameLead = looks.epoch === this.d.epoch();
    const pauses = new Map<string, boolean | null>();
    const paused = (key: string) => {
      if (!pauses.has(key)) {
        try { pauses.set(key, this.d.isOwnerPaused(key)); }
        catch { pauses.set(key, null); /* @silent-fallback-ok: an unreadable pause counts as unreadable in the pass line and tells nothing */ }
      }
      return pauses.get(key)!;
    };
    const count = { order: { open: 0, looked: 0, ended: 0 }, unconfirmed: { open: 0, looked: 0, ended: 0 }, pr: { open: 0, looked: 0, ended: 0 } };
    const pass = { at: now, ...count, paused: 0, unreadable: 0, putOff: 0, late: 0, collected: 0, letters: 0, machinesUnreadable: listed?.unreadable.length ?? 0 };
    const lines: unknown[] = [];
    const held = derivedResults(entries);
    const results = new Map<string, Result[]>();
    const seen = new Set<string>();

    const skip = (key: string, id: string) => {
      const p = paused(key);
      if (p === false) return false;
      if (p) { pass.paused++; if (looks.open[id]) looks.open[id][4] |= 2; } else pass.unreadable++;
      return true;
    };
    const look = (id: string) => {
      const at = this.d.now(), l = looks.open[id];
      if (!l) { looks.open[id] = [at, at, 1, -1, 0]; return; }
      if (!sameLead) l[4] |= 1; else if (!(l[4] & 2)) l[3] = Math.max(l[3], at - l[1]);
      // A pause ends one gap only: what is measured after it counts again, and the mark stays in the closing line.
      if (l[4] & 2) l[4] = (l[4] & ~2) | 4;
      l[1] = at; l[2]++;
    };
    const end = (kind: Kind, id: string, since: number, at: number, outcome: string, told: 'letter' | 'collected' | 'registered' | 'no') => {
      look(id);
      const l = looks.open[id];
      count[kind].ended++;
      lines.push({ wait: id, kind, since, first: l[0], last: l[1], looks: l[2], longestGapMs: l[3] < 0 ? null : l[3],
        ...(l[4] & 1 ? { gapUnknown: 'change-of-lead' } : {}), ...(l[4] & 4 ? { paused: true } : {}), endedAt: at, outcome, told });
      delete looks.open[id];
      looks.ended[id] = kind === 'pr' && told === 'collected' ? -now : now;
    };

    for (const { block, view } of orders) {
      const key = block.issuer.conversationKey, item = 'order/' + block.orderId, id = opaque(item);
      const given = !block.unconfirmed || block.history.some((e) => e.kind === 'confirm');
      const kind: Kind = given ? 'order' : 'unconfirmed';
      seen.add(id);
      const closing = view.closingEvent, at = closing ? Date.parse(closing.at) : NaN;
      if (closing && !(at >= start)) continue;
      const fresh = !!closing && !looks.ended[id] && (!!looks.open[id] || at >= now - NOTE_WINDOW);
      const toTell = !!closing && given && view.state === 'delivered' && !closing.eventId.startsWith('letter:')
        && closing.actor.conversationKey !== key && !held.has(`${key}|${item}`) && !registered.has(`${key}|${item}`);
      if (closing && !fresh && !toTell) continue;
      if (!closing) count[kind].open++;
      if (skip(key, id)) continue;
      if (!closing || fresh) count[kind].looked++;
      if (!closing) { look(id); continue; }
      if (fresh) end(kind, id, Math.max(start, Date.parse(block.createdAt)), at, view.state, toTell ? 'collected' : closing.eventId.startsWith('letter:') ? 'letter' : registered.has(`${key}|${item}`) ? 'registered' : 'no');
      if (toTell) results.set(key, [...results.get(key) ?? [], { item, result: view.state, at, named: !!closing.actor.conversationKey }]);
    }

    const waits: Array<{ key: string; pr: string; item: string; id: string; since: number }> = [];
    if (this.d.repo) for (const c of this.ports.openCommitments?.() ?? []) {
      const key = c.status === 'pending' ? commitmentConversation(c) : null;
      if (!key) continue;
      for (const pr of namedPullRequests(`${c.userRequest}\n${c.agentResponse}`, this.d.repo)) {
        const item = `pr/${pr}/${c.id}`, id = opaque(item);
        seen.add(id);
        if (looks.ended[id] > 0 || held.has(`${key}|${item}`) || registered.has(`${key}|pr/${pr}`)) continue;
        count.pr.open++;
        if (!skip(key, id)) waits.push({ key, pr, item, id, since: Math.max(start, Date.parse(c.createdAt)) });
      }
    }
    waits.sort((a, b) => (looks.open[a.id]?.[1] ?? 0) - (looks.open[b.id]?.[1] ?? 0));
    const asked = new Set<string>();
    for (const w of waits) {
      if (!current()) return;
      if ((!asked.has(w.pr) && asked.size >= maxReads) || Date.now() >= until - TIME_FOR_LETTERS) { pass.putOff++; continue; }
      asked.add(w.pr);
      const r = await read(w.pr);
      if (!r.ok) { pass.unreadable++; continue; }
      const noted = !!looks.ended[w.id];
      count.pr.looked++;
      if (!r.state) { delete looks.ended[w.id]; look(w.id); continue; }
      // A pull request that had ended before the commitment named it is history, not something to wait for.
      if (!(r.at !== undefined && r.at >= w.since)) { end('pr', w.id, w.since, r.at ?? 0, r.state, 'no'); continue; }
      if (!noted) end('pr', w.id, w.since, r.at, r.state, 'collected');
      results.set(w.key, [...results.get(w.key) ?? [], { item: w.item, result: r.state, at: r.at, named: true }]);
    }

    for (const [id, l] of Object.entries(looks.open)) {
      // Gone although every machine answered: the row itself no longer exists, so there is nothing left to look at.
      if (!seen.has(id) && listed && !listed.unreadable.length) delete looks.open[id];
      else if (this.d.now() - l[1] > LATE_AFTER && !(l[4] & 2)) pass.late++;
    }
    for (const [id, at] of Object.entries(looks.ended)) if (now - Math.abs(at) > NOTE_WINDOW) delete looks.ended[id];
    looks.epoch = this.d.epoch();

    // Read at the moment of sending, never stored. A closed order keeps its text, so a repeated letter reads the same.
    const wants = new Map(orders.map(({ block }) => ['order/' + block.orderId, block.expectedResult]));
    const complete = !!listed && !listed.unreadable.length;
    await this.letters(batches, results, { of: wants, complete }, until, paused, current, (batch) => {
      pass.letters++;
      for (const [item] of batch.items) lines.push({ wait: opaque(item), told: 'letter', receipt: batch.id, at: batch.sentAt });
    });
    pass.collected = [...results.values()].reduce((n, r) => n + r.length, 0);
    this.store(looks, [{ ...pass, tookMs: Date.now() - began }, ...lines]);
  }

  private async letters(batches: Map<string, Batch>, results: Map<string, Result[]>, wants: { of: ReadonlyMap<string, string>; complete: boolean }, until: number, paused: (key: string) => boolean | null, current: () => boolean, sent: (b: Batch) => void) {
    const byKey = new Map<string, Batch[]>();
    for (const b of batches.values()) byKey.set(b.key, [...byKey.get(b.key) ?? [], b]);
    const keys = [...new Set([...results.keys(), ...[...batches.values()].filter((b) => !b.sentAt).map((b) => b.key)])].sort();
    const from = this.turn;
    for (let i = 0; i < keys.length && Date.now() < until && current(); i++) {
      this.turn = from + i + 1;
      const key = keys[(from + i) % keys.length], own = byKey.get(key) ?? [], waiting = results.get(key) ?? [];
      if (paused(key) !== false) continue;
      let batch = own.find((b) => !b.sentAt);
      if (!batch) {
        const since = this.d.now() - Math.max(0, ...own.map((b) => b.sentAt!));
        if (!waiting.length || since < (waiting.some((r) => r.named) ? NAMED_EVERY : UNNAMED_EVERY)) continue;
        const items = waiting.sort((a, b) => a.at - b.at || (a.item < b.item ? -1 : 1)).slice(0, RESULTS_PER_LETTER).map((r): [string, string] => [r.item, r.result]);
        batch = { key, items, id: opaque(JSON.stringify([key, items])) };
        // Written before it is sent: after a crash the same letter goes out again under the same number, never a second one.
        if (!this.save(key, ['letter', batch.id, 'open'], { batch: batch.id, items })) continue;
      }
      // Another text would be another letter to the router, so this one waits until the machine that holds the order answers.
      if (!wants.complete && batch.items.some(([item]) => item.startsWith('order/') && !wants.of.has(item))) continue;
      try {
        const answer = await this.ports.tell(key, 'derived/' + batch.id, batch.items.map((item) => sentence(item, wants.of)).join('\n'), current);
        if (!answer || !current()) continue;
        batch.sentAt = this.d.now();
        this.save(key, ['letter', batch.id, 'sent'], { batch: batch.id, items: batch.items, sentAt: batch.sentAt, uncertain: answer === 'uncertain' });
        sent(batch);
      } catch { /* @silent-fallback-ok: no acceptance leaves the letter open for the next pass */ }
    }
  }

  private load(): Looks {
    if (this.looks) return this.looks;
    let looks: Looks = { epoch: null, open: {}, ended: {} };
    if (this.ports.looksDir) try {
      const j = JSON.parse(fs.readFileSync(path.join(this.ports.looksDir, 'state', 'machine-local', 'wait-looks.json'), 'utf8')) as Looks;
      if (j && typeof j.open === 'object' && typeof j.ended === 'object' && j.open && j.ended) looks = j;
    } catch { /* @silent-fallback-ok: without the file the looks begin anew; no decision rests on them */ }
    return this.looks = looks;
  }

  private store(looks: Looks, lines: unknown[]) {
    if (!this.ports.looksDir) return;
    try {
      SafeFsExecutor.atomicWriteFileSync(path.join(this.ports.looksDir, 'state', 'machine-local', 'wait-looks.json'), JSON.stringify(looks), { operation: 'DerivedWaits:looks', mode: 0o600 }); /* state-registry: wait-looks */
      const log = path.join(this.ports.looksDir, 'logs', 'wait-looks.jsonl');
      fs.mkdirSync(path.dirname(log), { recursive: true });
      maybeRotateJsonlSegment(log, { maxBytes: 2 * 1024 * 1024, keepSegments: 4 });
      fs.appendFileSync(log, lines.map((l) => JSON.stringify(l) + '\n').join(''), { mode: 0o600 }); /* state-registry: wait-looks */
    } catch { /* @silent-fallback-ok: a full disk costs the note of this pass, never the check or a letter */ }
  }
}
