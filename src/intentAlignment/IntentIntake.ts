/**
 * Intake at acceptance and promise capture (docs/specs/user-intent-alignment.md §3, §4).
 *
 * Receipt first, no model, never blocks delivery: each accepted row is identified (identifySource), scrubbed, its
 * words sealed under a new per-source key, and a `pending` receipt written. Classification runs afterwards on a
 * queue. Every hook entry point is synchronous, never throws, and does its work off the delivery path.
 */
import crypto from 'node:crypto';
import type { IntentStore } from './IntentStore.js';
import type { SourceKeyStore } from './SealedQuotes.js';
import { seal, unseal, keyedTextHash } from './SealedQuotes.js';
import { identifySource, type IdentifyDeps, type IdentifyRow } from './identifySource.js';
import {
  intakePrompt, checkIntake, capturePrompt, checkCapture, parseJsonObject, similarity,
  type AskModel, type IntakeCandidate, type JudgedAsk,
} from './IntentJudges.js';
import { isOpen, resolveId } from './IntentLedger.js';
import { receiptKeyOf, recordKeyOf } from './IntentRecords.js';
import type { Provider, ReceiptRecord, ReplyRecord, ReceiptAsk, PromiseEntry, IntentRequest, SealedBlob } from './types.js';

export interface IntakeSeams {
  store: IntentStore;
  keys: SourceKeyStore;
  identify: IdentifyDeps;
  scrub: (text: string) => string;
  ask: AskModel;
  now?: () => number;
  timeZone: () => string;
  /** Is the conversation confined (memory privacy)? Its words never reach an agent-wide output. */
  isConfined: (conversationKey: string) => boolean;
  /** The account part of a source key per provider (bot / workspace / agent). */
  accountOf?: (provider: Provider) => string;
  repeatMode?: () => ReceiptRecord['repeatCheck'];
  /** Schedule work off the delivery path (default setImmediate). */
  defer?: (fn: () => void) => void;
  /** Jev-first shadow on "does this message make a request?" (the incumbent decides). */
  jevShadow?: (state: string, incumbent: boolean) => void;
  /** A key was created for a source: push it to live peers (SourceKeyExchange). */
  onKeyCreated?: (sourceKey: string) => void;
  /** Look up the sealed text of an earlier receipt from a peer when its key is not here. */
  fetchKey?: (sourceKey: string) => Promise<boolean>;
  log?: (event: string, detail: Record<string, unknown>) => void;
  /** Is the feature on (read live)? */
  enabled: () => boolean;
}

/** Our own message without its text marks, so that a piece the judge copies from it is found in it again. */
const plain = (t: string): string => t.replace(/<\/?(?:b|i|u|s|code|pre|em|strong)>|\*\*|__|`/g, '');

/** An attachment is judged with our answer; without one after this time the message is filed as it is. */
export const ANSWER_WAIT_MS = 30 * 60_000;
/** A picture without words this close to another message of the person belongs to that message (an album). */
const ALBUM_MS = 10_000;
/** An answer that comes after the wait still lifts the mark "not read", for this long. */
const LATE_ANSWER_MS = 24 * 3_600_000;
/** After a failed try a waiting message rests this long, unless a new answer comes. */
const RETRY_MS = 10 * 60_000;

/** What the adapters write in place of something that was sent along and that the text does not say. */
const ATTACHMENT_MARK = /\[(?:photo|voice note|video note|video|document|sticker)\]|\[(?:image|document|video|voice|file):[^\]\n]*\]|\[The user sent a [^\]\n]*could not be downloaded\.?\]|\[voice\](?= \(transcription unavailable)/g;
export const withoutMarks = (t: string): string => t.replace(ATTACHMENT_MARK, '').trim();
/** Does the message carry its meaning in something the judge cannot see: a picture, a voice note, a file, or nothing but links? */
export const hasAttachment = (t: string): boolean => t.search(ATTACHMENT_MARK) >= 0 || /^(?:https?:\/\/\S+\s*)+$/i.test(t.trim());

/** The sealed words of an ask. `proposed` and `understood` are pieces of OUR messages. */
export interface AskWords { quotes: string[]; proposed?: string[]; understood?: string[]; unread?: true }

/** The words of an ask for a reader: the person's own, and behind them the pieces of OUR messages it rests on, always marked as ours. */
export function wordsWithOurs(v: AskWords): string[] {
  const p = v.proposed;
  const seen = v.unread ? ['(attachment not read)'] : v.understood?.length ? [`(with an attachment, about which the agent wrote: "${v.understood.join('" and "')}")`] : [];
  if (!p) return [...v.quotes, ...seen];
  const ours = !p.length ? 'a go-ahead to something the agent had offered; what it was is in the conversation'
    : `${p.length > 1 ? 'the agent had offered several things, and which one is meant is open' : 'the agent had offered'}: "${p.join('" or "')}"`;
  return [...v.quotes, `(${ours})`, ...seen];
}

export function requestIdFor(sourceKey: string, index: number): string {
  return `ir-${crypto.createHash('sha256').update(`${sourceKey}#${index}`).digest('hex').slice(0, 20)}`;
}

export function sourceKeyOf(provider: Provider, account: string, conversation: string, nativeId: string): string {
  const clean = (s: string) => s.replace(/[^A-Za-z0-9_.:@#+-]/g, '_').slice(0, 120); // bounded-input-reviewed: an identifier part of the source key (account, conversation, message id), never message text; 120 exceeds every native id
  return `${provider}:${clean(account)}:${clean(conversation)}:${clean(nativeId)}`;
}

/** One accepted row, normalised from any adapter. */
export interface AcceptedRow {
  provider: Provider;
  conversationKey: string;
  nativeId: string;
  at: string;
  text: string;
  /** The row as identifySource reads it. */
  identifyRow: IdentifyRow;
  /** Something was sent along that the text does not mark (an app message with a file). */
  attachment?: boolean;
  /** The agent's own row (a reply), as opposed to a person's. */
  fromAgent: boolean;
  /** A channel row that mirrors an app event: skipped, kept as an alias on the app receipt. */
  mirrorsAppEventId?: string | null;
  backfill?: boolean;
}

type Lane = 'intake-owner' | 'intake-member' | 'capture' | 'review' | 'backfill';
const LANE_ORDER: Lane[] = ['intake-owner', 'intake-member', 'capture', 'review', 'backfill'];

/** A small priority work queue: live intake first, owner before member, then capture, review, backfill (§14). */
export class LaneQueue {
  private lanes = new Map<Lane, Array<() => Promise<void>>>(LANE_ORDER.map((l) => [l, []]));
  private running = 0;
  constructor(private readonly concurrency = 2, private readonly onError?: (err: unknown) => void) {}
  push(lane: Lane, job: () => Promise<void>): void { this.lanes.get(lane)!.push(job); this.pump(); }
  size(): number { let n = 0; for (const l of this.lanes.values()) n += l.length; return n; }
  idle(): boolean { return this.size() === 0 && this.running === 0; }
  private next(): (() => Promise<void>) | null { for (const l of LANE_ORDER) { const q = this.lanes.get(l)!; if (q.length) return q.shift()!; } return null; }
  private pump(): void {
    while (this.running < this.concurrency) {
      const job = this.next(); if (!job) return;
      this.running++;
      void job().catch((e) => this.onError?.(e)).finally(() => { this.running--; this.pump(); });
    }
  }
  /** Wait until the queue is empty (tests). */
  async drain(): Promise<void> { while (!this.idle()) await new Promise((r) => setTimeout(r, 5)); }
}

/** A receipt stamped 'no-requester' that is still waiting: the one kind a later identity source can rescue. */
export function isRescuableReceipt(r: ReceiptRecord): boolean {
  return r.identity === 'unproven' && r.identityReason === 'no-requester' && r.status === 'pending' && !r.requester;
}

/** A rescued receipt keeps its old reason beside the verified identity. That marks it as old: the review stays silent about it. */
export function isRescuedReceipt(r: ReceiptRecord): boolean {
  return r.identity === 'verified' && r.identityReason === 'no-requester';
}

/**
 * Is a request old: does every message it came from belong to the rescued ones? They were written while nobody could
 * be recognised as their sender, so the review records them but never writes to anyone about them. One later message
 * about the same request makes it a current one.
 */
export function oldRequests(fold: ReturnType<IntentStore['fold']>): (r: IntentRequest) => boolean {
  const rescued = new Set(fold.receipts.filter(isRescuedReceipt).map((r) => r.sourceKey));
  return (r) => r.sources.length > 0 && r.sources.every((s) => rescued.has(s.sourceKey));
}

/** How many earlier rows one look opens at most once our last message is found. */
const CONTEXT_ROWS_OPENED = 100;

export class IntentIntake {
  readonly queue: LaneQueue;
  readonly stats = { receipted: 0, skippedMirror: 0, judged: 0, pendingRetry: 0, unknownAfterRejudge: 0, replies: 0, promises: 0, errors: 0, deferredBudget: 0, reidentified: 0 };
  constructor(private readonly s: IntakeSeams) {
    this.queue = new LaneQueue(2, (e) => { this.stats.errors++; this.s.log?.('intent-intake-error', { error: (e as Error)?.message }); });
  }

  /** Waiting messages: when last tried and how many attachment replies were available. Null marks an unanswered text reading. */
  private readonly tried = new Map<string, { at: number; answers: number | null }>();
  private readonly judging = new Set<string>();

  private now(): number { return (this.s.now ?? Date.now)(); }
  private defer(fn: () => void): void { (this.s.defer ?? ((f) => setImmediate(f)))(fn); }

  /** The hook entry point: synchronous, never throws, does nothing on the delivery path. */
  accept(row: AcceptedRow): void {
    try {
      if (!this.s.enabled()) return;
      this.defer(() => { try { this.receipt(row); } catch (e) { this.stats.errors++; this.s.log?.('intent-receipt-failed', { error: (e as Error)?.message }); } });
    } catch { /* @silent-fallback-ok — intake must never affect delivery */ }
  }

  private sourceKey(row: Pick<AcceptedRow, 'provider' | 'conversationKey' | 'nativeId'>): string {
    return sourceKeyOf(row.provider, this.s.accountOf?.(row.provider) ?? 'default', row.conversationKey, row.nativeId);
  }

  /** Write the receipt for one row (idempotent on its source key). Returns the receipt written, if any. */
  receipt(row: AcceptedRow): ReceiptRecord | ReplyRecord | null {
    const fold = this.s.store.fold(false);
    if (row.mirrorsAppEventId) {
      // One message is one receipt: a channel row mirroring an app event keeps its id as an alias on the app receipt.
      const appKey = fold.receipts.find((r) => r.provider === 'app' && r.nativeId === row.mirrorsAppEventId);
      if (appKey) {
        if (!appKey.aliases.includes(this.sourceKey(row)) && appKey.aliases.length < 8) this.s.store.put({ ...appKey, aliases: [...appKey.aliases, this.sourceKey(row)] });
        this.stats.skippedMirror++;
        return null;
      }
      // No app receipt for it (an app message typed into a Telegram or Slack chat): identified by its device below.
    }
    const sourceKey = this.sourceKey(row);
    if (fold.tombstones.has(sourceKey) || this.s.keys.isRevoked(sourceKey)) return null;
    const text = this.s.scrub(row.text ?? '');
    if (row.fromAgent) return this.replyReceipt(row, sourceKey, text, fold);
    if (fold.receipts.some((r) => r.sourceKey === sourceKey || r.aliases.includes(sourceKey))) return null;
    const v = identifySource(row.identifyRow, this.s.identify);
    if (!v.person && (v.reason === 'agent-row' || v.reason === 'relay-row')) return null;
    const key = this.s.keys.keyFor(sourceKey); if (!key) return null;
    this.s.onKeyCreated?.(sourceKey);
    const rec: ReceiptRecord = {
      t: 'receipt', sourceKey, provider: row.provider, conversationKey: row.conversationKey, nativeId: row.nativeId, at: row.at,
      repeatCheck: row.backfill ? undefined : this.s.repeatMode?.(),
      aliases: [], identity: v.person ? 'verified' : v.reason === 'unproven-provenance' ? 'pending' : 'unproven',
      ...(v.person ? {} : { identityReason: v.reason }),
      requester: v.person?.personKey ?? null, role: v.person ? (v.person.isOwner ? 'owner' : 'member') : null,
      textHash: keyedTextHash(key, text), status: 'pending', attempts: 0, rejudged: false, asks: [],
      confined: this.s.isConfined(row.conversationKey), backfill: row.backfill === true, identityPasses: 0,
      sealedText: seal(key, text),
      ...(row.attachment || hasAttachment(text) ? { attachment: 'waiting' as const } : {}),
    };
    if (rec.requester) this.joinAlbum(rec, text, fold);
    this.s.store.put(rec);
    this.stats.receipted++;
    if (rec.requester && !rec.partOf) this.enqueueClassify(rec, row.backfill ? 'backfill' : rec.role === 'owner' ? 'intake-owner' : 'intake-member');
    return rec;
  }

  private bare(r: ReceiptRecord): boolean {
    const key = this.s.keys.get(r.sourceKey); const t = key && r.sealedText ? unseal<string>(key, r.sealedText) : null;
    return t !== null && (!!r.attachment || hasAttachment(t)) && !withoutMarks(t);
  }

  /** The person's messages within seconds of this one in the same conversation, the closest first. */
  private sentWith(rec: ReceiptRecord, fold: ReturnType<IntentStore['fold']>): ReceiptRecord[] {
    const apart = (r: ReceiptRecord) => Math.abs(Date.parse(r.at) - Date.parse(rec.at));
    return fold.receipts.filter((r) => r.sourceKey !== rec.sourceKey && r.conversationKey === rec.conversationKey && r.requester === rec.requester && !r.partOf && apart(r) <= ALBUM_MS)
      .sort((a, b) => apart(a) - apart(b));
  }

  private part(r: ReceiptRecord, main: string): ReceiptRecord { return { ...r, partOf: main, status: 'judged', asks: [{ kind: 'conversation' }] }; }

  /**
   * A picture came to a message that may be judged already: it is judged again with it. The need stands in the record,
   * so neither a failed call nor a restart loses it; the verdict it has stays until a clear one comes.
   */
  private wantsAnother(main: ReceiptRecord): void {
    if (main.status === 'pending') { if (!main.attachment) this.s.store.put({ ...main, attachment: 'waiting' }); return; }
    this.s.store.put({ ...main, attachment: 'unread', answersRead: 0 });
    this.tried.delete(main.sourceKey);
  }

  /** The parts of a message that came later than its album. */
  private laterParts(rc: ReceiptRecord, fold: ReturnType<IntentStore['fold']>): ReceiptRecord[] {
    return fold.receipts.filter((r) => r.partOf === rc.sourceKey && Date.parse(r.at) - Date.parse(rc.at) > ALBUM_MS);
  }

  /** A picture without words within seconds of another message of the same person is a part of it: one message, one verdict. */
  private joinAlbum(rec: ReceiptRecord, text: string, fold: ReturnType<IntentStore['fold']>): void {
    const near = this.sentWith(rec, fold);
    if (!near.length) return;
    if (rec.attachment && !withoutMarks(text)) {
      const main = near.find((r) => !this.bare(r)) ?? near[0];
      Object.assign(rec, this.part(rec, main.sourceKey));
      this.wantsAnother(main);
      return;
    }
    const parts = near.filter((r) => r.status === 'pending' && this.bare(r));
    for (const r of parts) this.s.store.put(this.part(r, rec.sourceKey));
    if (parts.length) rec.attachment = 'waiting';
  }

  /** What we wrote after a message with an attachment and after its parts, oldest first: within the wait, and not past the person's next attachment, unless only then we answered. */
  answersTo(rc: ReceiptRecord, fold: ReturnType<IntentStore['fold']>): ReplyRecord[] {
    const here = fold.receipts.filter((r) => r.conversationKey === rc.conversationKey && r.requester === rc.requester);
    const ours = fold.replies.filter((r) => r.conversationKey === rc.conversationKey).sort((a, b) => (a.at < b.at ? -1 : 1));
    const found = new Set<ReplyRecord>();
    const starts = [rc, ...this.laterParts(rc, fold)];
    for (const from of starts) {
      const end = new Date(Date.parse(from.at) + (rc.attachment === 'unread' ? LATE_ANSWER_MS : ANSWER_WAIT_MS)).toISOString();
      const after = ours.filter((r) => r.at > from.at && r.at <= end);
      const next = here.filter((r) => r.at > from.at && !!r.attachment && r.partOf !== rc.sourceKey).map((r) => r.at).sort()[0];
      const before = next ? after.filter((r) => r.at < next) : after;
      // A picture that came later keeps its share of the eight.
      for (const r of (before.length ? before : after).slice(0, Math.max(2, Math.floor(8 / starts.length)))) found.add(r);
    }
    return [...found].sort((a, b) => (a.at < b.at ? -1 : 1)).slice(0, 8);
  }

  private waitOver(rc: Pick<ReceiptRecord, 'at'>): boolean { return this.now() >= Date.parse(rc.at) + ANSWER_WAIT_MS; }

  /**
   * Judge the messages of this machine whose answer has come or whose time is over. Runs on the runtime's timer and
   * also retries unanswered first readings. After a restart the full pass recovers pending text receipts.
   */
  wakeWaiting(mayJudgeOld?: () => boolean): number {
    const fold = this.s.store.fold(false); let n = 0;
    for (const rc of fold.receipts) {
      if (!rc.attachment) {
        const last = this.tried.get(rc.sourceKey);
        if (last?.answers !== null || this.now() - last.at < RETRY_MS) continue;
        if (!rc.requester || rc.partOf || rc.status !== 'pending' || this.judging.has(rc.sourceKey)) continue;
        if (!this.s.store.ownRecord('receipt', receiptKeyOf(rc.sourceKey))) continue;
        this.tried.delete(rc.sourceKey);
        this.enqueueClassify(rc, rc.backfill ? 'backfill' : rc.role === 'owner' ? 'intake-owner' : 'intake-member');
        n++;
        continue;
      }
      const late = rc.attachment === 'unread' && !rc.partOf && this.now() - Math.max(...[rc, ...this.laterParts(rc, fold)].map((r) => Date.parse(r.at))) < LATE_ANSWER_MS;
      if (!late && (rc.attachment !== 'waiting' || rc.status !== 'pending')) continue;
      if (!rc.requester || this.judging.has(rc.sourceKey)) continue;
      if (!this.s.store.ownRecord('receipt', receiptKeyOf(rc.sourceKey))) continue;
      const answers = this.answersTo(rc, fold).length;
      if ((late || !this.waitOver(rc)) && answers <= (rc.answersRead ?? 0)) continue;
      const last = this.tried.get(rc.sourceKey);
      if (last && last.answers === answers && this.now() - last.at < RETRY_MS) continue;
      this.tried.set(rc.sourceKey, { at: this.now(), answers });
      if (late) this.queue.push('review', () => this.classify(rc.sourceKey, true, true));
      else this.enqueueClassify(rc, rc.role === 'owner' ? 'intake-owner' : 'intake-member');
      n++;
    }
    // Only the periodic wake supplies the old-work allowance. Offer one reply at a time.
    if (mayJudgeOld && this.queue.idle() && this.queueOldReply(fold, mayJudgeOld)) n++;
    return n;
  }

  private nextReply = 0;
  private nextOldTryAt = 0;

  private queueOldReply(fold: ReturnType<IntentStore['fold']>, allowed: () => boolean): boolean {
    if (this.now() < this.nextOldTryAt) return false;
    const rows = fold.replies;
    for (let i = 0; i < rows.length; i++) {
      const index = (this.nextReply + i) % rows.length;
      const rp = rows[index];
      if (rp.status !== 'judged' || rp.firstPromises !== undefined || !rp.sealedText || fold.tombstones.has(rp.sourceKey)) continue;
      if (!rp.promises.some((p) => {
        const req = fold.requests.get(resolveId(fold.aliases, p.requestId));
        return req && req.createdAt <= rp.at && isOpen(req) && !req.standingRule && req.places.includes(rp.conversationKey);
      })) continue;
      if (this.s.store.ownRecord('reply', recordKeyOf(rp)) !== rp || !this.s.keys.get(rp.sourceKey)) continue;
      if (!allowed()) return false;
      this.nextReply = index + 1; // An unavailable reply must not starve the rest.
      this.queue.push('backfill', () => this.readReply(rp, fold, allowed));
      return true;
    }
    return false;
  }

  /** The requests a message made that other messages were put with. */
  private usedByOthers(m: ReceiptRecord, fold: ReturnType<IntentStore['fold']>): string[] {
    return m.asks.map((a) => a.requestId).filter((id): id is string => { const r = id ? fold.requests.get(fold.aliases.get(id) ?? id) : null; return !!r && (r.aliases.length > 0 || r.sources.some((x) => x.sourceKey !== m.sourceKey)); });
  }

  /** The person's message of the last day that lacked its picture: the latest one that has the words the judge named. */
  private lackedPicture(rc: ReceiptRecord, words: string, fold: ReturnType<IntentStore['fold']>): ReceiptRecord | null {
    if (words.trim().length < 3) return null;
    const has = (r: ReceiptRecord): boolean => { const key = this.s.keys.get(r.sourceKey); return !!key && !!r.sealedText && plain(unseal<string>(key, r.sealedText) ?? '').includes(words.trim()); };
    return fold.receipts.filter((r) => r.conversationKey === rc.conversationKey && r.requester === rc.requester && !r.partOf && r.at < rc.at && Date.parse(rc.at) - Date.parse(r.at) < LATE_ANSWER_MS).sort((a, b) => (a.at < b.at ? 1 : -1)).find(has) ?? null;
  }

  /**
   * Judge one filed message again, by its source key. The verdict before stays readable on the record. A new
   * verdict is not written when it would take away a request that other messages build on.
   */
  judgeAgain(sourceKey: string): 'queued' | 'not-found' | 'part-of-another' | 'not-judged-yet' {
    const fold = this.s.store.fold(false);
    const rc = fold.receipts.find((r) => r.sourceKey === sourceKey);
    if (!rc || !rc.requester || this.s.keys.isRevoked(sourceKey)) return 'not-found';
    if (rc.partOf) return 'part-of-another';
    if (rc.status === 'pending') return 'not-judged-yet';
    // Filed before pictures were put together: they are now, and the message with the words is the one that is judged.
    const near = this.sentWith(rc, fold);
    const main = this.bare(rc) ? near.find((r) => !this.bare(r)) ?? rc : rc;
    const parts = [rc, ...near].filter((r) => r !== main && this.bare(r) && r.status !== 'pending' && !this.usedByOthers(r, fold).length);
    if (main.status === 'pending') return 'not-judged-yet';
    for (const r of parts) this.s.store.put({ ...this.part(r, main.sourceKey), earlier: this.before(r) });
    this.queue.push('review', () => this.classify(main.sourceKey, true, true));
    return 'queued';
  }

  /**
   * Re-run identity for a receipt stamped 'no-requester' when its row is seen again (the catch-up's one-pass sweep).
   * Only that reason is retried: the verdict still comes from identifySource on recorded row fields. The receipt keeps
   * its reason, which marks it as old (isRescuedReceipt). Reads this machine's own record by key, never the whole
   * ledger. Returns the upgraded receipt, or null when the row still names no one.
   */
  reidentify(row: AcceptedRow): ReceiptRecord | null {
    const sourceKey = this.sourceKey(row);
    const rc = this.s.store.ownRecord('receipt', receiptKeyOf(sourceKey));
    if (!rc || !isRescuableReceipt(rc) || this.s.keys.isRevoked(sourceKey)) return null;
    const v = identifySource(row.identifyRow, this.s.identify);
    if (!v.person) return null;
    const up: ReceiptRecord = { ...rc, identity: 'verified', requester: v.person.personKey, role: v.person.isOwner ? 'owner' : 'member', backfill: true };
    this.s.store.put(up);
    this.stats.reidentified++;
    this.enqueueClassify(up, 'backfill');
    return up;
  }

  /** This intake's source key for a row (the account-qualified key receipts are stored under). */
  keyOf(row: Pick<AcceptedRow, 'provider' | 'conversationKey' | 'nativeId'>): string { return this.sourceKey(row); }

  private replyReceipt(row: AcceptedRow, sourceKey: string, text: string, fold: ReturnType<IntentStore['fold']>): ReplyRecord | null {
    // Only replies into conversations with open requests or pending receipts are receipted (§4).
    const hasOpen = [...fold.requests.values()].some((r) => isOpen(r) && !r.standingRule && r.places.includes(row.conversationKey));
    const hasPending = fold.receipts.some((r) => r.conversationKey === row.conversationKey && r.status === 'pending');
    if (!hasOpen && !hasPending) return null;
    if (fold.replies.some((r) => r.sourceKey === sourceKey)) return null;
    const key = this.s.keys.keyFor(sourceKey); if (!key) return null;
    this.s.onKeyCreated?.(sourceKey);
    const rec: ReplyRecord = {
      t: 'reply', sourceKey, provider: row.provider, conversationKey: row.conversationKey, nativeId: row.nativeId, at: row.at,
      textHash: keyedTextHash(key, text), status: 'pending', attempts: 0, promises: [], sealedText: seal(key, text),
    };
    this.s.store.put(rec);
    this.stats.replies++;
    this.wakeWaiting(); // an answer may show what an attachment was about
    this.queue.push(row.backfill ? 'backfill' : 'capture', () => this.capture(rec.sourceKey));
    return rec;
  }

  enqueueClassify(rec: Pick<ReceiptRecord, 'sourceKey' | 'role'>, lane: Lane): void {
    this.queue.push(lane, () => this.classify(rec.sourceKey, false));
  }

  /** The words of a receipt, if a key is held here (or fetched from a peer). */
  async textOf(sourceKey: string, blob: SealedBlob | undefined): Promise<string | null> {
    if (!blob) return null;
    let key = this.s.keys.get(sourceKey);
    if (!key && this.s.fetchKey && !this.s.keys.isRevoked(sourceKey)) { try { if (await this.s.fetchKey(sourceKey)) key = this.s.keys.get(sourceKey); } catch { key = null; /* @silent-fallback-ok — no peer holds the key: words unavailable */ } }
    return key ? unseal<string>(key, blob) : null;
  }

  /**
   * The requester's open and recent requests, closest by meaning first (same conversation, then similarity).
   * `oldAt` is the time of a rescued message. It is compared only with requests that are old themselves and existed
   * then, so it never changes a current request.
   */
  candidatesFor(requester: string, conversationKey: string, text: string, limit = 25, oldAt: string | null = null, self: Pick<ReceiptRecord, 'sourceKey' | 'at' | 'asks'> | null = null, answers: string[] | null = null): IntakeCandidate[] {
    const fold = this.s.store.fold(false);
    const isOld = oldAt === null ? null : oldRequests(fold);
    const recentFloor = this.now() - 30 * 86_400_000;
    const own = new Set(self?.asks.map((a) => a.requestId));
    const mine = [...fold.requests.values()].filter((r) => r.requester === requester && (isOld === null || (isOld(r) && Date.parse(r.createdAt) <= Date.parse(oldAt!))) && (isOpen(r) || Date.parse(r.checkedAt ?? r.createdAt) >= recentFloor))
      // A message judged again is never compared with its own request, nor with one that came later.
      .filter((r) => !self || (r.createdAt <= self.at && !own.has(r.id) && r.sources.some((x) => x.sourceKey !== self.sourceKey)));
    const scored = mine.map((r) => ({ r, summary: this.summaryOf(r, fold) })).map((x) => ({ ...x, score: (x.r.places.includes(conversationKey) ? 1 : 0) + Math.max(...[text, ...(answers ?? [])].map((t) => similarity(t, x.summary))) }));
    scored.sort((a, b) => b.score - a.score || (a.r.createdAt < b.r.createdAt ? 1 : -1));
    // What was sent along often goes on with the last things said here, in words that no longer name them.
    const last = answers ? scored.filter((x) => x.r.places.includes(conversationKey)).sort((a, b) => (a.r.createdAt < b.r.createdAt ? 1 : -1)).slice(0, 8) : [];
    return [...new Set([...last, ...scored])].slice(0, limit).map((x) => ({ id: x.r.id, summary: x.summary, state: x.r.state, conversationKey: x.r.conversationKey }));
  }

  /** A request's summary for a judge: its first quotes, unsealed here (scrubbed already), else "words unavailable". */
  summaryOf(req: IntentRequest, fold: ReturnType<IntentStore['fold']>): string {
    const first = req.sources[0] ?? null;
    const rc = first ? fold.receipts.find((r) => r.sourceKey === first.sourceKey) : null;
    const ask = rc?.asks.find((a) => a.requestId === req.id || a.targetId === req.id);
    const key = rc ? this.s.keys.get(rc.sourceKey) : null;
    const v = key && ask?.sealed ? unseal<AskWords>(key, ask.sealed) : null;
    return v && wordsWithOurs(v).length ? wordsWithOurs(v).join(' / ').slice(0, 400) : 'words unavailable';
  }

  /** The words before this message, newest first until the space is used. Each row opens a key file, so what lies further back only counts as left out. */
  private contextFor(conversationKey: string, beforeIso: string, fold: ReturnType<IntentStore['fold']>, budgetChars = 4000): { lines: Array<{ who: 'person' | 'agent'; text: string }>; omitted: number } {
    const rows = [
      ...fold.receipts.filter((r) => r.conversationKey === conversationKey && r.at < beforeIso).map((r) => ({ at: r.at, who: 'person' as const, sk: r.sourceKey, blob: r.sealedText })),
      ...fold.replies.filter((r) => r.conversationKey === conversationKey && r.at < beforeIso).map((r) => ({ at: r.at, who: 'agent' as const, sk: r.sourceKey, blob: r.sealedText })),
    ].sort((a, b) => (a.at < b.at ? 1 : -1));
    const lines: Array<{ who: 'person' | 'agent'; text: string }> = []; let used = 0; let opened = 0; let ours = false;
    for (const r of rows) {
      // Our last message is wanted even over the budget, so without it the look goes on.
      if (lines.length >= 12 || (ours && (used >= budgetChars || opened >= CONTEXT_ROWS_OPENED))) break;
      opened++;
      const key = this.s.keys.get(r.sk); const t = key && r.blob ? unseal<string>(key, r.blob) : null;
      if (!t) continue;
      // Our last message stays whole: what it offers or asks usually stands at its end, and the person's message answers it.
      if (r.who === 'agent' && !ours) { ours = true; lines.unshift({ who: 'agent', text: plain(t).slice(-budgetChars) }); used += Math.min(t.length, 1200); continue; }
      if (used + t.length > budgetChars) continue;
      lines.unshift({ who: r.who, text: (r.who === 'agent' ? plain(t) : t).slice(0, 1200) }); used += t.length;
    }
    return { lines, omitted: rows.length - lines.length };
  }

  /** Classify one receipt. Both passes use the frontier tier. The flag selects the separate re-judge. */
  async classify(sourceKey: string, frontier: boolean, again = false): Promise<void> {
    if (this.judging.has(sourceKey)) return; // its answer, its timer and the review may all call for it
    this.judging.add(sourceKey);
    let next: (() => void) | void;
    try { next = await this.judge(sourceKey, frontier, again); } finally { this.judging.delete(sourceKey); }
    next?.();
  }

  /** One try. Returns the next try, if one is due: it starts when this one is over. */
  private async judge(sourceKey: string, frontier: boolean, again: boolean): Promise<(() => void) | void> {
    const fold = this.s.store.fold(false);
    const rc = fold.receipts.find((r) => r.sourceKey === sourceKey);
    if (!rc || !rc.requester || rc.partOf) return;
    if (rc.status !== 'pending' && !frontier) return;
    if (!frontier && !rc.attachment) {
      const last = this.tried.get(sourceKey);
      if (last?.answers === null && this.now() - last.at < RETRY_MS) return;
      this.tried.delete(sourceKey);
    }
    const over = this.waitOver(rc);
    if (rc.attachment && rc.status === 'pending' && !over && this.answersTo(rc, fold).length <= (rc.answersRead ?? 0)) return;
    const text = await this.textOf(sourceKey, rc.sealedText);
    if (text === null) return; // words unavailable: re-read later from an untombstoned source
    // Something was sent along that the judge cannot see: our answers say what it was. Until one does, the message waits.
    const replies = rc.attachment || (again && (hasAttachment(text) || fold.receipts.some((r) => r.partOf === sourceKey))) ? this.answersTo(rc, fold) : null;
    const now = again ? Date.parse(rc.at) : this.now(); // judged again: "tomorrow" is the day after it was written
    const answers = replies ? (await Promise.all(replies.map((r) => this.textOf(r.sourceKey, r.sealedText)))).filter((t): t is string => !!t).map((t) => plain(t).slice(0, 2000)) : null; // bounded-input-reviewed: our own answers, never the person's words; the first 2,000 characters say what the attachment was
    // What the attachment shows finds the request it belongs to; "[photo]" alone is like every other one.
    const candidates = this.candidatesFor(rc.requester, rc.conversationKey, text, 25, isRescuedReceipt(rc) ? rc.at : null, frontier || replies ? rc : null, answers);
    const ctx = this.contextFor(rc.conversationKey, rc.at, fold);
    const prompt = intakePrompt({ text, context: ctx.lines, omitted: ctx.omitted, candidates, nowIso: new Date(now).toISOString(), timeZone: this.s.timeZone(), ...(answers ? { answers } : {}) });
    if (answers && !answers.length) { if (over || again) this.fileUnread(rc, text, again); return; } // nobody has said what it was: no model can tell
    let reply: string;
    try {
      reply = await this.s.ask(prompt, 'frontier', frontier ? 'intent-intake-rejudge' : 'intent-intake');
      if (!reply?.trim()) throw new Error('intent-intake-empty');
    } catch (e) {
      // A budget refusal or provider failure defers, never drops (§14): the receipt stays pending.
      if (!frontier && !rc.attachment) this.tried.set(sourceKey, { at: this.now(), answers: null });
      this.stats.deferredBudget++; this.s.log?.('intent-intake-deferred', { error: (e as Error)?.message });
      return;
    }
    const raw = parseJsonObject(reply);
    const checked = checkIntake(raw, text, new Set(candidates.map((c) => c.id)), now, ctx.lines.filter((l) => l.who === 'agent').map((l) => l.text), answers);
    const key = this.s.keys.get(sourceKey); if (!key) return;
    const latest = (this.s.store.fold(false).receipts.find((r) => r.sourceKey === sourceKey)) ?? rc;
    // While the model read the words alone, a picture came that belongs to them.
    if (latest.partOf || (latest.attachment && !replies)) return;
    if (answers && raw && raw.attachment !== 'clear') {
      if ((rc.status === 'pending' && !over) || rc.attachment === 'unread') this.s.store.put({ ...latest, answersRead: replies!.length });
      else if (rc.status === 'pending' || again) this.fileUnread(latest, text, again);
      return;
    }
    const main = answers && typeof raw?.completes === 'string' && !fold.receipts.some((r) => r.partOf === sourceKey) && !this.usedByOthers(latest, this.s.store.fold(false)).length ? this.lackedPicture(rc, plain(raw.completes), fold) : null;
    if (main) {
      this.s.store.put({ ...this.part(latest, main.sourceKey), attachment: 'read', ...(again ? { earlier: this.before(latest) } : {}) });
      this.releaseReplies(latest.conversationKey);
      this.wantsAnother(main);
      return () => { this.wakeWaiting(); };
    }
    if (!checked.ok) {
      if (again) { // the verdict it has stays; the same answers are not read again
        this.s.log?.('intent-again-failed', { reason: checked.reason });
        if (rc.attachment === 'unread') this.s.store.put({ ...latest, answersRead: replies!.length });
        return;
      }
      const attempts = latest.attempts + 1;
      if (frontier || attempts >= 3) {
        if (frontier) {
          // Still failing after the re-judge: a new request in `unknown`, listed for confirmation.
          this.s.store.put({ ...latest, attempts, status: 'unknown', rejudged: true, ...(latest.attachment ? { attachment: 'unread' as const } : {}), asks: [{ kind: 'new-request', requestId: requestIdFor(sourceKey, 0), projectTag: null, dueAt: null, priorityWeight: 0 }] });
          this.stats.unknownAfterRejudge++;
          this.releaseReplies(latest.conversationKey);
          return;
        }
        this.s.store.put({ ...latest, attempts });
        return () => this.queue.push('review', () => this.classify(sourceKey, true));
      }
      this.s.store.put({ ...latest, attempts });
      this.stats.pendingRetry++;
      return () => this.queue.push(latest.backfill ? 'backfill' : 'intake-member', () => this.classify(sourceKey, false));
    }
    // What extends a request that is already closed is a request of its own: hung on the closed one, nobody would
    // own it. The closed one stays named on it. A message judged again keeps the request it was put with while open.
    const closed = new Set(candidates.filter((c) => c.state === 'done' || c.state === 'withdrawn' || c.state === 'over').map((c) => c.id));
    const heldBefore = new Set(rc.asks.filter((a) => a.kind === 'more-of').map((a) => a.targetId));
    const own = checked.asks.map((a: JudgedAsk): JudgedAsk => (
      a.kind === 'more-of' && a.targetId && closed.has(a.targetId) && !heldBefore.has(a.targetId) ? { ...a, kind: 'new-request' } : a));
    const asks: ReceiptAsk[] = own.map((a: JudgedAsk, i: number) => ({
      kind: a.kind,
      ...(a.kind === 'new-request' || a.kind === 'standing-rule' ? { requestId: requestIdFor(sourceKey, i) } : {}),
      ...(a.targetId ? { targetId: a.targetId } : {}),
      projectTag: a.projectTag, dueAt: a.dueAt, priorityWeight: a.priorityWords.length,
      sealed: seal(key, { quotes: a.quotes.filter((q) => withoutMarks(q)), priorityWords: a.priorityWords, timing: a.timing, reason: a.reason, ...(a.proposed ? { proposed: a.proposed } : {}), ...(a.understood?.length ? { understood: a.understood } : {}) }),
    }));
    this.file(latest, asks, { rejudged: frontier || latest.rejudged, ...(answers ? { attachment: 'read' as const } : {}) }, again);
    this.stats.judged++;
    try { this.s.jevShadow?.(text, asks.some((a) => a.kind !== 'conversation')); } catch { /* @silent-fallback-ok — the shadow never changes the verdict */ }
  }

  /** Nobody said what came with the message: a request of its own, marked, never hung on another one. */
  private fileUnread(rc: ReceiptRecord, text: string, again: boolean): void {
    const key = this.s.keys.get(rc.sourceKey); if (!key) return;
    const own = withoutMarks(text).slice(0, 2000); // bounded-input-reviewed: the quote of a filed request; the whole message stays sealed on the receipt
    this.file(rc, [{ kind: 'new-request', requestId: requestIdFor(rc.sourceKey, 0), projectTag: null, dueAt: null, priorityWeight: 0, sealed: seal(key, { quotes: own ? [own] : [], priorityWords: [], timing: null, reason: 'attachment not read', unread: true }) }], { attachment: 'unread' }, again);
    this.stats.judged++;
  }

  /** Write a verdict. A second one keeps the first beside it, and promises made in our answers follow the message to its new request. */
  private file(rc: ReceiptRecord, asks: ReceiptAsk[], more: Partial<ReceiptRecord>, again: boolean): void {
    const fold = this.s.store.fold(false);
    // Its own request may since have been joined with another one: being put with that one keeps it too.
    const kept = again ? this.usedByOthers(rc, fold).filter((id) => !asks.some((a) => a.requestId === id || (a.targetId && a.targetId === fold.aliases.get(id)))) : [];
    if (kept.length) { this.s.log?.('intent-again-kept', { requests: kept, instead: asks.map((a) => a.kind) }); if (rc.attachment === 'unread') this.s.store.put({ ...rc, answersRead: 8 }); return; }
    const earlier = again ? this.before(rc) : rc.earlier;
    this.s.store.put({ ...rc, status: 'judged', attempts: rc.attempts + 1, asks, ...more, ...(earlier ? { earlier } : {}) });
    this.tried.delete(rc.sourceKey);
    if (again) this.movePromises(rc, asks);
    if (rc.attachment === 'waiting') this.releaseReplies(rc.conversationKey);
  }

  private before(rc: ReceiptRecord): NonNullable<ReceiptRecord['earlier']> { return [...(rc.earlier ?? []), { at: new Date(this.now()).toISOString(), asks: rc.asks }].slice(-4); }

  private movePromises(rc: ReceiptRecord, asks: ReceiptAsk[]): void {
    const fold = this.s.store.fold(false);
    const now = new Set(asks.map((a) => a.requestId ?? a.targetId));
    const to = asks.map((a) => a.requestId ?? a.targetId).find(Boolean);
    const left = new Set(rc.asks.map((a) => a.requestId ?? a.targetId).filter((id): id is string => !!id && !now.has(id)));
    if (!to || !left.size) return;
    const near = new Set(this.answersTo(rc, fold).map((r) => r.sourceKey));
    // A promise that would stand nowhere moves, however late we made it. One whose request is still there moves only
    // from an answer to this message, and only if there is a single ask it can mean.
    const moves = (rp: ReplyRecord, id: string): boolean => left.has(id) && (!fold.requests.has(fold.aliases.get(id) ?? id) || (asks.length === 1 && near.has(rp.sourceKey)));
    for (const rp of fold.replies) {
      if (rp.conversationKey !== rc.conversationKey || rp.at <= rc.at || !rp.promises.some((p) => moves(rp, p.requestId))) continue;
      this.s.store.put({ ...rp, promises: rp.promises.map((p) => (moves(rp, p.requestId) ? { ...p, requestId: to, movedFrom: p.requestId } : p)) });
    }
  }

  /** Our answers are read for promises after the message they answer has its request. */
  private releaseReplies(conversationKey: string): void {
    for (const rp of this.s.store.fold(false).replies) if (rp.conversationKey === conversationKey && rp.status === 'pending') this.queue.push('capture', () => this.capture(rp.sourceKey));
  }

  /** Promise capture for one reply receipt (§4). */
  async capture(sourceKey: string): Promise<void> {
    const fold = this.s.store.fold(false);
    const rp = fold.replies.find((r) => r.sourceKey === sourceKey);
    if (!rp || rp.status !== 'pending') return;
    // A message still waits for the answer that shows its attachment: this reply is read when that one is filed.
    if (fold.receipts.some((r) => r.conversationKey === rp.conversationKey && r.attachment === 'waiting' && r.status === 'pending' && r.requester && r.at < rp.at && !this.waitOver(r))) return;
    // Receipts pending in this conversation are classified first.
    if (fold.receipts.some((r) => r.conversationKey === rp.conversationKey && r.status === 'pending' && r.requester && r.attempts < 3) && rp.attempts < 5) {
      this.s.store.put({ ...rp, attempts: rp.attempts + 1 });
      this.queue.push('capture', async () => { await new Promise((r) => setTimeout(r, 50)); await this.capture(sourceKey); });
      return;
    }
    await this.readReply(rp, fold);
  }

  private async readReply(rp: ReplyRecord, fold: ReturnType<IntentStore['fold']>, mayJudgeOld?: () => boolean): Promise<void> {
    const { sourceKey } = rp;
    const text = await this.textOf(sourceKey, rp.sealedText); if (text === null || (mayJudgeOld && !text)) return;
    // Candidates: the conversation's open requests, then the closest by meaning, all under the audience rule.
    const open = [...fold.requests.values()].filter((r) => isOpen(r) && !r.standingRule && r.createdAt <= rp.at);
    const here = open.filter((r) => r.places.includes(rp.conversationKey));
    // Audience rule: a request elsewhere is a candidate only if every place it came from is this conversation.
    const audienceOk = open.filter((r) => !here.includes(r) && r.places.every((p) => p === rp.conversationKey));
    const pool = [...here, ...audienceOk].map((r) => ({ id: r.id, summary: this.summaryOf(r, fold), state: r.state, conversationKey: r.conversationKey }));
    if (!pool.length) {
      if (!mayJudgeOld) this.s.store.put({ ...rp, status: 'judged', attempts: rp.attempts + 1 });
      return;
    }
    const openIds = new Set(pool.map((c) => c.id));
    const target = (id: string) => resolveId(fold.aliases, id);
    // A sentence about a closed request still needs its own candidate on a second reading.
    if (mayJudgeOld) {
      for (const id of new Set(rp.promises.map((p) => target(p.requestId)))) {
        const r = fold.requests.get(id);
        if (!r || isOpen(r) || r.standingRule || r.createdAt > rp.at || !r.places.includes(rp.conversationKey)) continue;
        pool.push({ id, summary: this.summaryOf(r, fold), state: r.state, conversationKey: r.conversationKey });
      }
    }
    const ids = new Set(pool.map((c) => c.id));
    const answeredHere = new Set<string>();
    // Receipts are ordered by time. A conversation-only message also ends the previous turn.
    for (let i = fold.receipts.length - 1; i >= 0; i--) {
      const rc = fold.receipts[i];
      if (rc.conversationKey !== rp.conversationKey || rc.at >= rp.at) continue;
      const main = rc.partOf
        ? fold.receipts.find((r) => r.sourceKey === rc.partOf && r.conversationKey === rp.conversationKey && r.at < rp.at)
        : rc;
      for (const a of main?.asks ?? []) {
        const id = a.requestId ?? a.targetId;
        if (id && ids.has(target(id))) answeredHere.add(target(id));
      }
      break;
    }
    if (mayJudgeOld) {
      if (!this.s.enabled() || this.now() < this.nextOldTryAt || !mayJudgeOld()) return;
      // Space attempts even when the provider fails and no spend is recorded.
      this.nextOldTryAt = this.now() + 30 * 60_000;
    }
    const when = mayJudgeOld ? Date.parse(rp.at) : this.now();
    let reply: string;
    try { reply = await this.s.ask(capturePrompt({ text, candidates: pool, answeredHere, nowIso: new Date(when).toISOString(), timeZone: this.s.timeZone() }), 'frontier', 'intent-capture', 60_000); } catch (e) { this.stats.deferredBudget++; this.s.log?.('intent-capture-deferred', { error: (e as Error)?.message }); return; }
    if (!reply.trim()) return;
    const current = this.s.store.fold(false);
    const latest = current.replies.find((r) => r.sourceKey === sourceKey);
    if (current.tombstones.has(sourceKey) || (mayJudgeOld ? latest !== rp : latest?.status !== 'pending')) return;
    const checked = checkCapture(parseJsonObject(reply), text, ids, when);
    const key = this.s.keys.get(sourceKey); if (!key) return;
    if (!checked.ok) {
      if (mayJudgeOld) {
        this.s.store.put({ ...rp, firstPromises: rp.promises });
        return;
      }
      this.s.store.put({ ...rp, attempts: rp.attempts + 1, status: rp.attempts + 1 >= 3 ? 'unknown' : 'pending' });
      if (rp.attempts + 1 < 3) this.queue.push('capture', () => this.capture(sourceKey));
      return;
    }
    // Idempotent on (reply, request, quote).
    const seen = new Set<string>();
    // Keep closed requests out of the correction, even on a reply that also covers open ones.
    const promises = rp.promises.filter((p) => !openIds.has(target(p.requestId)));
    if (mayJudgeOld) {
      for (const id of openIds) {
        const req = current.requests.get(id);
        if (!req || !isOpen(req)) return;
      }
    }
    for (const it of checked.items) {
      if (!openIds.has(it.requestId)) continue;
      const k = `${it.requestId}\u0000${it.quote}`; if (seen.has(k)) continue; seen.add(k);
      const same = rp.promises.find((p) => target(p.requestId) === it.requestId && p.sealed && unseal<{ quote: string }>(key, p.sealed)?.quote === it.quote);
      promises.push({ ...same, requestId: it.requestId, dueAt: it.dueAt, claim: it.claim, commitment: same?.commitment ?? null, sealed: seal(key, { quote: it.quote, statedTime: it.statedTime }) });
    }
    if (mayJudgeOld) {
      this.s.store.put({ ...rp, firstPromises: rp.promises, promises: promises.length <= 20 ? promises : rp.promises });
      return;
    }
    this.s.store.put({ ...rp, status: 'judged', attempts: rp.attempts + 1, firstPromises: null, promises });
    this.stats.promises += promises.length;
  }
}
