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
import { isOpen } from './IntentLedger.js';
import { receiptKeyOf } from './IntentRecords.js';
import { QUESTION_AGE_MS } from './takeoverQuestions.js';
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

/** The words of an ask for a reader: the person's own, and behind them the piece of OUR message a go-ahead answers, always marked as ours. */
export function wordsWithOurs(v: { quotes: string[]; proposed?: string[] }): string[] {
  const p = v.proposed;
  if (!p) return v.quotes;
  const ours = !p.length ? 'a go-ahead to something the agent had offered; what it was is in the conversation'
    : `${p.length > 1 ? 'the agent had offered several things, and which one is meant is open' : 'the agent had offered'}: "${p.join('" or "')}"`;
  return [...v.quotes, `(${ours})`];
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
  /** The agent's own row (a reply), as opposed to a person's. */
  fromAgent: boolean;
  /** The agent's row is a notice of the system (a delivery mark, a standby line), so it answers nobody. */
  notice?: boolean;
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

export class IntentIntake {
  readonly queue: LaneQueue;
  readonly stats = { receipted: 0, skippedMirror: 0, judged: 0, pendingRetry: 0, unknownAfterRejudge: 0, replies: 0, promises: 0, errors: 0, deferredBudget: 0, reidentified: 0 };
  constructor(private readonly s: IntakeSeams) {
    this.queue = new LaneQueue(2, (e) => { this.stats.errors++; this.s.log?.('intent-intake-error', { error: (e as Error)?.message }); });
  }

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
      aliases: [], identity: v.person ? 'verified' : v.reason === 'unproven-provenance' ? 'pending' : 'unproven',
      ...(v.person ? {} : { identityReason: v.reason }),
      requester: v.person?.personKey ?? null, role: v.person ? (v.person.isOwner ? 'owner' : 'member') : null,
      textHash: keyedTextHash(key, text), status: 'pending', attempts: 0, rejudged: false, asks: [],
      confined: this.s.isConfined(row.conversationKey), backfill: row.backfill === true, identityPasses: 0,
      sealedText: seal(key, text),
    };
    this.s.store.put(rec);
    this.stats.receipted++;
    if (rec.requester) this.enqueueClassify(rec, row.backfill ? 'backfill' : rec.role === 'owner' ? 'intake-owner' : 'intake-member');
    return rec;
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
    if (row.notice) return null;
    // Only replies into conversations with open requests or pending receipts are receipted (§4), and every answer within
    // an hour of a message: after a takeover its receipt is the proof that the message was answered.
    const hasOpen = [...fold.requests.values()].some((r) => isOpen(r) && !r.standingRule && r.places.includes(row.conversationKey));
    const hasPending = fold.receipts.some((r) => r.conversationKey === row.conversationKey && r.status === 'pending');
    const at = Date.parse(row.at);
    const answers = fold.receipts.some((r) => r.conversationKey === row.conversationKey && at - Date.parse(r.at) >= 0 && at - Date.parse(r.at) <= QUESTION_AGE_MS);
    if (!hasOpen && !hasPending && !answers) return null;
    if (fold.replies.some((r) => r.sourceKey === sourceKey)) return null;
    const key = this.s.keys.keyFor(sourceKey); if (!key) return null;
    this.s.onKeyCreated?.(sourceKey);
    const rec: ReplyRecord = {
      t: 'reply', sourceKey, provider: row.provider, conversationKey: row.conversationKey, nativeId: row.nativeId, at: row.at,
      textHash: keyedTextHash(key, text), status: 'pending', attempts: 0, promises: [], sealedText: seal(key, text),
    };
    this.s.store.put(rec);
    this.stats.replies++;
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
  candidatesFor(requester: string, conversationKey: string, text: string, limit = 25, oldAt: string | null = null): IntakeCandidate[] {
    const fold = this.s.store.fold(false);
    const isOld = oldAt === null ? null : oldRequests(fold);
    const recentFloor = this.now() - 30 * 86_400_000;
    const mine = [...fold.requests.values()].filter((r) => r.requester === requester && (isOld === null || (isOld(r) && Date.parse(r.createdAt) <= Date.parse(oldAt!))) && (isOpen(r) || Date.parse(r.checkedAt ?? r.createdAt) >= recentFloor));
    const scored = mine.map((r) => ({ r, summary: this.summaryOf(r, fold) })).map((x) => ({ ...x, score: (x.r.places.includes(conversationKey) ? 1 : 0) + similarity(text, x.summary) }));
    scored.sort((a, b) => b.score - a.score || (a.r.createdAt < b.r.createdAt ? 1 : -1));
    return scored.slice(0, limit).map((x) => ({ id: x.r.id, summary: x.summary, state: x.r.state, conversationKey: x.r.conversationKey }));
  }

  /** A request's summary for a judge: its first quotes, unsealed here (scrubbed already), else "words unavailable". */
  summaryOf(req: IntentRequest, fold: ReturnType<IntentStore['fold']>): string {
    const first = req.sources[0] ?? null;
    const rc = first ? fold.receipts.find((r) => r.sourceKey === first.sourceKey) : null;
    const ask = rc?.asks.find((a) => a.requestId === req.id || a.targetId === req.id);
    const key = rc ? this.s.keys.get(rc.sourceKey) : null;
    const v = key && ask?.sealed ? unseal<{ quotes: string[]; proposed?: string[] }>(key, ask.sealed) : null;
    return v?.quotes?.length ? wordsWithOurs(v).join(' / ').slice(0, 400) : 'words unavailable';
  }

  private contextFor(conversationKey: string, beforeIso: string, fold: ReturnType<IntentStore['fold']>, budgetChars = 4000): { lines: Array<{ who: 'person' | 'agent'; text: string }>; omitted: number } {
    const rows = [
      ...fold.receipts.filter((r) => r.conversationKey === conversationKey && r.at < beforeIso).map((r) => ({ at: r.at, who: 'person' as const, sk: r.sourceKey, blob: r.sealedText })),
      ...fold.replies.filter((r) => r.conversationKey === conversationKey && r.at < beforeIso).map((r) => ({ at: r.at, who: 'agent' as const, sk: r.sourceKey, blob: r.sealedText })),
    ].sort((a, b) => (a.at < b.at ? 1 : -1));
    const lines: Array<{ who: 'person' | 'agent'; text: string }> = []; let used = 0; let omitted = 0; let ours = false;
    for (const r of rows) {
      const key = this.s.keys.get(r.sk); const t = key && r.blob ? unseal<string>(key, r.blob) : null;
      if (!t) { omitted++; continue; }
      // Our last message stays whole: what it offers or asks usually stands at its end, and the person's message answers it.
      if (r.who === 'agent' && !ours && lines.length < 12) { ours = true; lines.unshift({ who: 'agent', text: plain(t).slice(-budgetChars) }); used += Math.min(t.length, 1200); continue; }
      if (used + t.length > budgetChars || lines.length >= 12) { omitted++; continue; }
      lines.unshift({ who: r.who, text: (r.who === 'agent' ? plain(t) : t).slice(0, 1200) }); used += t.length;
    }
    return { lines, omitted };
  }

  /** Classify one receipt. `frontier` = the re-judge. Failure keeps it pending; a second failure after the re-judge records `unknown`. */
  async classify(sourceKey: string, frontier: boolean): Promise<void> {
    const fold = this.s.store.fold(false);
    const rc = fold.receipts.find((r) => r.sourceKey === sourceKey);
    if (!rc || !rc.requester) return;
    if (rc.status !== 'pending' && !frontier) return;
    const text = await this.textOf(sourceKey, rc.sealedText);
    if (text === null) return; // words unavailable: re-read later from an untombstoned source
    const candidates = this.candidatesFor(rc.requester, rc.conversationKey, text, 25, isRescuedReceipt(rc) ? rc.at : null);
    const ctx = this.contextFor(rc.conversationKey, rc.at, fold);
    const prompt = intakePrompt({ text, context: ctx.lines, omitted: ctx.omitted, candidates, nowIso: new Date(this.now()).toISOString(), timeZone: this.s.timeZone() });
    let reply: string;
    try { reply = await this.s.ask(prompt, frontier ? 'frontier' : 'fast', frontier ? 'intent-intake-rejudge' : 'intent-intake'); } catch (e) {
      // A budget refusal or provider failure defers, never drops (§14): the receipt stays pending.
      this.stats.deferredBudget++; this.s.log?.('intent-intake-deferred', { error: (e as Error)?.message });
      return;
    }
    const checked = checkIntake(parseJsonObject(reply), text, new Set(candidates.map((c) => c.id)), this.now(), ctx.lines.filter((l) => l.who === 'agent').map((l) => l.text));
    const key = this.s.keys.get(sourceKey); if (!key) return;
    const latest = (this.s.store.fold(false).receipts.find((r) => r.sourceKey === sourceKey)) ?? rc;
    if (!checked.ok) {
      const attempts = latest.attempts + 1;
      if (frontier || attempts >= 3) {
        if (frontier) {
          // Still failing after the re-judge: a new request in `unknown`, listed for confirmation.
          this.s.store.put({ ...latest, attempts, status: 'unknown', rejudged: true, asks: [{ kind: 'new-request', requestId: requestIdFor(sourceKey, 0), projectTag: null, dueAt: null, priorityWeight: 0 }] });
          this.stats.unknownAfterRejudge++;
          return;
        }
        this.s.store.put({ ...latest, attempts });
        this.queue.push('review', () => this.classify(sourceKey, true));
        return;
      }
      this.s.store.put({ ...latest, attempts });
      this.stats.pendingRetry++;
      this.queue.push(latest.backfill ? 'backfill' : 'intake-member', () => this.classify(sourceKey, false));
      return;
    }
    // What extends a request that is already closed is a request of its own: hung on the closed one, nobody would
    // own it. The closed one stays named on it. A message judged again keeps the request it was put with while open.
    const closed = new Set(candidates.filter((c) => c.state === 'done' || c.state === 'withdrawn').map((c) => c.id));
    const heldBefore = new Set(rc.asks.filter((a) => a.kind === 'more-of').map((a) => a.targetId));
    const own = checked.asks.map((a: JudgedAsk): JudgedAsk => (
      a.kind === 'more-of' && a.targetId && closed.has(a.targetId) && !heldBefore.has(a.targetId) ? { ...a, kind: 'new-request' } : a));
    const asks: ReceiptAsk[] = own.map((a: JudgedAsk, i: number) => ({
      kind: a.kind,
      ...(a.kind === 'new-request' || a.kind === 'standing-rule' ? { requestId: requestIdFor(sourceKey, i) } : {}),
      ...(a.targetId ? { targetId: a.targetId } : {}),
      projectTag: a.projectTag, dueAt: a.dueAt, priorityWeight: a.priorityWords.length,
      sealed: seal(key, { quotes: a.quotes, priorityWords: a.priorityWords, timing: a.timing, reason: a.reason, ...(a.proposed ? { proposed: a.proposed } : {}) }),
    }));
    this.s.store.put({ ...latest, status: 'judged', attempts: latest.attempts + 1, rejudged: frontier || latest.rejudged, asks });
    this.stats.judged++;
    try { this.s.jevShadow?.(text, asks.some((a) => a.kind !== 'conversation')); } catch { /* @silent-fallback-ok — the shadow never changes the verdict */ }
  }

  /** Promise capture for one reply receipt (§4). */
  async capture(sourceKey: string): Promise<void> {
    const fold = this.s.store.fold(false);
    const rp = fold.replies.find((r) => r.sourceKey === sourceKey);
    if (!rp || rp.status !== 'pending') return;
    // Receipts pending in this conversation are classified first.
    if (fold.receipts.some((r) => r.conversationKey === rp.conversationKey && r.status === 'pending' && r.requester && r.attempts < 3) && rp.attempts < 5) {
      this.s.store.put({ ...rp, attempts: rp.attempts + 1 });
      this.queue.push('capture', async () => { await new Promise((r) => setTimeout(r, 50)); await this.capture(sourceKey); });
      return;
    }
    const text = await this.textOf(sourceKey, rp.sealedText); if (text === null) return;
    // Candidates: the conversation's open requests, then the closest by meaning, all under the audience rule.
    const open = [...fold.requests.values()].filter((r) => isOpen(r) && !r.standingRule);
    const here = open.filter((r) => r.places.includes(rp.conversationKey));
    // Audience rule: a request elsewhere is a candidate only if every place it came from is this conversation.
    const audienceOk = open.filter((r) => !here.includes(r) && r.places.every((p) => p === rp.conversationKey));
    const pool = [...here, ...audienceOk].map((r) => ({ id: r.id, summary: this.summaryOf(r, fold), state: r.state, conversationKey: r.conversationKey }));
    if (!pool.length) { this.s.store.put({ ...rp, status: 'judged', attempts: rp.attempts + 1 }); return; }
    let reply: string;
    try { reply = await this.s.ask(capturePrompt({ text, candidates: pool, nowIso: new Date(this.now()).toISOString(), timeZone: this.s.timeZone() }), 'fast', 'intent-capture'); } catch (e) { this.stats.deferredBudget++; this.s.log?.('intent-capture-deferred', { error: (e as Error)?.message }); return; }
    const checked = checkCapture(parseJsonObject(reply), text, new Set(pool.map((c) => c.id)), this.now());
    const key = this.s.keys.get(sourceKey); if (!key) return;
    if (!checked.ok) {
      this.s.store.put({ ...rp, attempts: rp.attempts + 1, status: rp.attempts + 1 >= 3 ? 'unknown' : 'pending' });
      if (rp.attempts + 1 < 3) this.queue.push('capture', () => this.capture(sourceKey));
      return;
    }
    // Idempotent on (reply, request, quote).
    const seen = new Set<string>(); const promises: PromiseEntry[] = [];
    for (const it of checked.items) {
      const k = `${it.requestId}\u0000${it.quote}`; if (seen.has(k)) continue; seen.add(k);
      promises.push({ requestId: it.requestId, dueAt: it.dueAt, claim: it.claim, commitment: null, sealed: seal(key, { quote: it.quote, statedTime: it.statedTime }) });
    }
    this.s.store.put({ ...rp, status: 'judged', attempts: rp.attempts + 1, promises });
    this.stats.promises += promises.length;
  }
}
