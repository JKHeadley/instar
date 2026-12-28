/** Identified, short-lived confirmation controls. Prose never grants consent.
 * With `file`, a delivered question survives a restart; it still confers nothing without its yes.
 * Only a single affirmative word + a delivered reply id grants consent.
 */
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import type { ProfilePatchInput } from './topicProfileValidation.js';
import type { ProfileWriteResult } from './topicProfileWriteSurface.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';

export interface ProfileProposal {
  id: string;
  source: string;
  target: string;
  patch: ProfilePatchInput;
  core: string;
  contextStamp: string;
  armedAt: number;
  consumed: boolean;
  receipts: Array<{ messageId: number; text: string }>;
}
interface Attempt { id: string; text: string; done: Promise<void>; finish: () => void }
interface Stored extends ProfileProposal { attempts: Map<string, Attempt>; ordinal: number }
export type ProposalSend = { ok: true; request: ProfileProposal; attemptId: string; text: string; created: boolean }
  | { ok: false; reason: 'send-budget' | 'fresh-proposal-needed' };
export interface ProposalReply { matched: boolean; result?: ProfileWriteResult; reason?: string }
/** The written form: no words beyond the question itself. */
type KeptQuestion = Omit<ProfileProposal, 'receipts'> & { ordinal: number; receipts: number[] };
const KEPT_KEYS = 'armedAt,consumed,contextStamp,core,id,ordinal,patch,receipts,source,target';
const isKeptQuestion = (v: unknown): v is KeptQuestion => {
  if (!v || typeof v !== 'object' || Object.keys(v).sort().join() !== KEPT_KEYS) return false;
  const q = v as Record<string, unknown>;
  return /^R-[0-9a-f]{16}$/.test(String(q.id)) && [q.source, q.target, q.core, q.contextStamp].every(x => typeof x === 'string' && x !== '')
    && !!q.patch && typeof q.patch === 'object' && !Array.isArray(q.patch) && typeof q.consumed === 'boolean'
    && Number.isSafeInteger(q.armedAt) && Number.isSafeInteger(q.ordinal) && Array.isArray(q.receipts) && q.receipts.length > 0
    && q.receipts.every(m => Number.isSafeInteger(m) && m > 0);
};
const NOT_WRITTEN_DOWN = 'I could not write your yes down, so I changed nothing. Please reply yes to the question again.';
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const canonical = (v: unknown): string => {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => `${JSON.stringify(k)}:${canonical(x)}`).join(',')}}`;
  return JSON.stringify(v);
};

/** One unqualified affirmative word; capitalization from a phone is immaterial. */
export function isExactProfileApproval(text: string): boolean {
  return /^yes$/i.test(text.trim());
}

/** The batch control word: only valid as a native reply to a delivered "Which change do you mean?"
 * list, and it covers only the requests that list named. A plain "yes" never batches. */
export function isBatchProfileApproval(text: string): boolean {
  return /^yes(?: to)? all$/i.test(text.trim().replace(/\s+/g, ' '));
}

/** A delivered clarification and the exact requests it showed, in the order shown. */
interface ShownList { messageId: number; shownAt: number; items: Array<{ id: string; summary: string }> }

export class ProfileProposalRequests {
  private requests = new Map<string, Stored>();
  private sends = new Map<string, number[]>();
  private replies = new Map<string, { at: number; complete: boolean; promise: Promise<ProposalReply> }>();
  private shown = new Map<string, ShownList[]>();
  private readonly now: () => number;
  constructor(private readonly options: {
    now?: () => number; ttlMs?: () => number; maxSends?: number; windowMs?: number;
    receiptWaitMs?: number;
    /** Where delivered questions are kept over a restart (owner-only, this machine only). Absent: memory only. */
    file?: string;
  } = {}) { this.now = options.now ?? Date.now; this.load(); }
  /** Read once, at the start. A question that is expired or not exactly in the written shape is left out. */
  private load(): void {
    if (!this.options.file) return;
    try {
      if (!fs.existsSync(this.options.file)) return;
      const file = JSON.parse(fs.readFileSync(this.options.file, 'utf8')) as { version?: unknown; questions?: unknown };
      if (file?.version !== 1 || !Array.isArray(file.questions)) throw new Error('unexpected shape');
      for (const q of file.questions) if (isKeptQuestion(q) && this.freshSource(q.armedAt)) {
        this.requests.set(q.id, { ...copy(q), receipts: q.receipts.map(messageId => ({ messageId, text: q.core })), attempts: new Map() });
      }
    } catch (err) {
      // @silent-fallback-ok: no questions is the safe side. A yes then changes nothing and is asked again.
      this.requests.clear();
      console.warn(`[topic-profile] the kept settings questions could not be read, starting without them: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  /** Only what was delivered and has not expired. Throws when the disk did not take it. */
  private save(): void {
    if (!this.options.file) return;
    const questions = [...this.requests.values()].filter(r => r.receipts.length && this.freshSource(r.armedAt)).map((r): KeptQuestion => ({
      id: r.id, source: r.source, target: r.target, patch: r.patch, core: r.core, contextStamp: r.contextStamp,
      armedAt: r.armedAt, consumed: r.consumed, ordinal: r.ordinal, receipts: r.receipts.map(x => x.messageId) }));
    SafeFsExecutor.atomicWriteFileSync(this.options.file, JSON.stringify({ version: 1, questions }), { mode: 0o600, operation: 'ProfileProposalRequests.save' });
  }
  /** Used up on disk BEFORE anything is applied, so that no crash in between lets one yes count twice. */
  private consume(r: Stored): boolean {
    r.consumed = true;
    try { this.save(); return true; } catch (err) {
      // @silent-fallback-ok: fails closed. Nothing is applied, the person is told, and the question stays open.
      r.consumed = false;
      console.warn(`[topic-profile] a yes could not be written down, so nothing was changed: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  }
  private ttl(): number { return this.options.ttlMs?.() ?? 1_800_000; }
  /** The original instruction cannot live longer than a question sent at that time. */
  freshSource(at: number): boolean {
    const age = this.now() - at;
    return age >= 0 && age <= this.ttl();
  }
  private snapshot(r: Stored): ProfileProposal {
    const { attempts: _attempts, ordinal: _ordinal, ...p } = r;
    return copy(p);
  }
  private cleanup(): void {
    const now = this.now();
    for (const [id, r] of this.requests) if (now - r.armedAt > this.ttl()) {
      for (const a of r.attempts.values()) a.finish();
      r.attempts.clear();
      // Keep the delivered receipt briefly after expiry so an exact native
      // reply gets an honest expiry answer. It confers no write authority.
      if (!r.receipts.length || now - r.armedAt > this.ttl() * 2) this.requests.delete(id);
    }
    // Keep the committed inbound result as long as its receipt tombstone, so
    // late redelivery reports the original outcome rather than rewriting history.
    for (const [id, r] of this.replies) if (r.complete && now - r.at > this.ttl() * 2) this.replies.delete(id);
    for (const [topic, lists] of this.shown) {
      const kept = lists.filter(l => now - l.shownAt <= this.ttl() * 2);
      if (kept.length) this.shown.set(topic, kept); else this.shown.delete(topic);
    }
    for (const [topic, times] of this.sends) {
      const kept = times.filter(t => now - t < (this.options.windowMs ?? 600_000));
      if (kept.length) this.sends.set(topic, kept); else this.sends.delete(topic);
    }
  }
  list(source: string): ProfileProposal[] {
    this.cleanup();
    return [...this.requests.values()].filter(r => r.source === source && !r.consumed && this.now() - r.armedAt <= this.ttl()).map(r => this.snapshot(r));
  }
  get(source: string, id: string): ProfileProposal | null {
    return this.list(source).find(r => r.id === id) ?? null;
  }
  /** Where an open question was asked, whatever conversation the caller looked in; null when it is gone. */
  openSourceOf(id: string): { source: string; target: string; contextStamp: string } | null {
    this.cleanup();
    const r = this.requests.get(id);
    return r && !r.consumed && this.now() - r.armedAt <= this.ttl()
      ? { source: r.source, target: r.target, contextStamp: r.contextStamp } : null;
  }
  /** False once this process no longer holds the question behind a delivered message (expired, or not kept over a restart). */
  remembers(source: string, messageId: number): boolean {
    return [...this.requests.values()].some(r => r.source === source && r.receipts.some(x => x.messageId === messageId));
  }
  validAtCommit(proposal: ProfileProposal): boolean {
    const r = this.requests.get(proposal.id);
    return !!r && r.source === proposal.source && this.now() - r.armedAt <= this.ttl();
  }
  begin(source: string, target: string, patch: ProfilePatchInput, core: string, contextStamp: string): ProposalSend {
    this.cleanup();
    let r = [...this.requests.values()].find(p => p.source === source && p.target === target && !p.consumed
      && this.now() - p.armedAt <= this.ttl() && p.contextStamp === contextStamp && p.core === core && canonical(p.patch) === canonical(patch));
    const created = !r;
    if (!r) {
      r = { id: `R-${randomBytes(8).toString('hex')}`, source, target, patch: copy(patch), core,
        contextStamp, armedAt: this.now(), consumed: false, receipts: [], attempts: new Map(), ordinal: 0 };
    }
    const send = this.attempt(r, created);
    if (send.ok) this.requests.set(r.id, r);
    return send;
  }
  remind(source: string, id: string, core: string, contextStamp: string): ProposalSend {
    this.cleanup();
    const r = this.requests.get(id);
    if (!r || r.source !== source || r.consumed || this.now() - r.armedAt > this.ttl()
      || r.core !== core || r.contextStamp !== contextStamp) return { ok: false, reason: 'fresh-proposal-needed' };
    return this.attempt(r, false);
  }
  private attempt(r: Stored, created: boolean): ProposalSend {
    if (!this.reserveNotice(r.source)) return { ok: false, reason: 'send-budget' };
    const ordinal = ++r.ordinal;
    const remainingMs = r.armedAt + this.ttl() - this.now();
    const timeLeft = remainingMs < 60_000 ? 'less than a minute' : `about ${Math.ceil(remainingMs / 60_000)} minutes`;
    const text = `${ordinal > 1 ? `Reminder ${ordinal}.\n` : ''}${r.core}\nRequest ${r.id}.\nReply Yes to this message to make the change above. If you do not approve it, today's setting stays. This question expires in ${timeLeft}.`;
    let finish!: () => void;
    const done = new Promise<void>(resolve => { finish = resolve; });
    const id = randomBytes(12).toString('hex');
    r.attempts.set(id, { id, text, done, finish });
    return { ok: true, request: this.snapshot(r), attemptId: id, text, created };
  }
  /** Clarification has delivery authority only and shares the question budget. */
  reserveNotice(source: string): boolean {
    const times = (this.sends.get(source) ?? []).filter(t => this.now() - t < (this.options.windowMs ?? 600_000));
    if (times.length >= (this.options.maxSends ?? 5)) return false;
    times.push(this.now()); this.sends.set(source, times);
    return true;
  }
  complete(source: string, id: string, attemptId: string, messageId: number | null): void {
    const r = this.requests.get(id);
    const a = r?.attempts.get(attemptId);
    if (!r || r.source !== source || !a) return;
    if (messageId !== null && Number.isSafeInteger(messageId) && messageId > 0) {
      r.receipts.push({ messageId, text: a.text });
      try { this.save(); } catch (err) {
        // @silent-fallback-ok: the question works as before until the next restart, and then its yes is asked again.
        console.warn(`[topic-profile] a settings question could not be kept for a restart: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    r.attempts.delete(attemptId); a.finish();
    if (!r.receipts.length && !r.attempts.size) this.requests.delete(id);
  }
  pending(source: string): boolean {
    return [...this.requests.values()].some(r => r.source === source && r.attempts.size > 0);
  }
  latestReceipt(source: string): number | null {
    const ids = [...this.requests.values()].filter(r => r.source === source).flatMap(r => r.receipts.map(x => x.messageId));
    return ids.length ? Math.max(...ids) : null;
  }
  async settle(source: string): Promise<boolean> {
    const waits = [...this.requests.values()].filter(r => r.source === source).flatMap(r => [...r.attempts.values()].map(a => a.done));
    if (!waits.length) return true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([Promise.all(waits).then(() => true), new Promise<false>(resolve => {
        timer = setTimeout(() => resolve(false), this.options.receiptWaitMs ?? 15_000);
      })]);
    } finally { if (timer) clearTimeout(timer); }
  }
  /** Reserve before any await. The cached result excludes acknowledgment delivery. */
  reply(source: string, input: { text: string; messageId: number; replyTo: number; forwarded: boolean },
    apply: (p: ProfileProposal) => Promise<ProfileWriteResult>,
    eligible?: (p: ProfileProposal) => boolean): Promise<ProposalReply> {
    if (input.forwarded || !isExactProfileApproval(input.text) || !Number.isSafeInteger(input.messageId) || input.messageId <= 0 || !Number.isSafeInteger(input.replyTo) || input.replyTo <= 0) return Promise.resolve({ matched: false, reason: 'not-exact-consent' });
    this.cleanup();
    const key = `${source}:${input.messageId}`;
    const old = this.replies.get(key);
    if (old) return old.promise;
    const promise = Promise.resolve().then(async (): Promise<ProposalReply> => {
      const find = () => [...this.requests.values()].find(p => p.source === source && p.receipts.some(x => x.messageId === input.replyTo));
      // A known native reply is independent of another request's pending send.
      let r = find();
      if (!r && !(await this.settle(source))) return { matched: true, reason: 'delivery-timeout', result: {
        ok: false, reply: 'I could not verify that delivery in time. Ask me for a fresh question if it has expired.', refusal: { reason: 'delivery-timeout' },
      } };
      r ??= find();
      if (!r) return { matched: false, reason: 'unknown-request' };
      if (this.now() - r.armedAt > this.ttl()) return {
        matched: true, reason: 'expired-request', result: { ok: false,
          reply: r.consumed
            ? 'That confirmation question expired. This reply made no additional change. Check the current settings if you need to confirm the earlier result.'
            : 'That confirmation question expired. This reply made no change. Please ask me to send a fresh question.',
          refusal: { reason: 'expired-request' } },
      };
      if (r.consumed || input.messageId <= input.replyTo) return {
        matched: true, reason: 'inactive-request', result: { ok: false,
          reply: r.consumed ? 'That question was already answered, so this reply made no further change. Check the current settings if you need to confirm the earlier result.'
            : 'I did not apply a profile change from this reply. Ask me for a fresh question if needed.', refusal: { reason: 'inactive-request' } },
      };
      if (eligible && !eligible(this.snapshot(r))) return { matched: true, reason: 'ineligible-owner', result: {
        ok: false, reply: 'I did not make that change because this reply was not authorized for the question.',
        refusal: { reason: 'ineligible-owner' },
      } };
      if (!this.consume(r)) return { matched: true, reason: 'not-written-down', result: {
        ok: false, reply: NOT_WRITTEN_DOWN, refusal: { reason: 'not-written-down' },
      } };
      return { matched: true, result: await apply(this.snapshot(r)) };
    }).catch((): ProposalReply => ({ matched: true, reason: 'write-failed', result: {
      ok: false, reply: 'I could not confirm that this change was saved. Ask me to check the current settings before trying again.',
      refusal: { reason: 'write-failed' },
    } }));
    const entry = { at: this.now(), complete: false, promise };
    this.replies.set(key, entry);
    void promise.then(() => { entry.complete = true; });
    return promise;
  }
  /** Record a delivered clarification that listed these requests. It grants nothing by itself:
   * it only bounds which requests a later "yes to all" reply to THIS message may name. */
  recordShownList(source: string, messageId: number, items: Array<{ id: string; summary: string }>): void {
    if (!Number.isSafeInteger(messageId) || messageId <= 0 || items.length < 2) return;
    this.cleanup();
    const lists = this.shown.get(source) ?? [];
    lists.push({ messageId, shownAt: this.now(), items: items.map(i => ({ id: i.id, summary: i.summary })) });
    this.shown.set(source, lists);
  }
  /** "yes to all" as a native reply to a delivered list: each listed request is still checked and
   * applied one by one through the same apply callback, with its own result line. A request
   * created after the list was shown is never named by it, so it is never applied. */
  replyAll(source: string, input: { text: string; messageId: number; replyTo: number; forwarded: boolean },
    apply: (p: ProfileProposal) => Promise<ProfileWriteResult>,
    eligible: (p: ProfileProposal) => boolean, authorized: () => boolean): Promise<ProposalReply> {
    if (input.forwarded || !isBatchProfileApproval(input.text) || !Number.isSafeInteger(input.messageId) || input.messageId <= 0 || !Number.isSafeInteger(input.replyTo) || input.replyTo <= 0) return Promise.resolve({ matched: false, reason: 'not-batch-consent' });
    this.cleanup();
    const list = (this.shown.get(source) ?? []).find(l => l.messageId === input.replyTo);
    if (!list) return Promise.resolve({ matched: false, reason: 'unknown-list' });
    const key = `${source}:${input.messageId}`;
    const old = this.replies.get(key);
    if (old) return old.promise;
    const promise = Promise.resolve().then(async (): Promise<ProposalReply> => {
      const refuse = (reason: string, reply: string): ProposalReply => ({ matched: true, reason, result: { ok: false, reply, refusal: { reason } } });
      if (input.messageId <= input.replyTo) return refuse('inactive-request', 'I did not apply a profile change from this reply.');
      let ok = false; let authorizedNow = false;
      try { authorizedNow = authorized(); } catch { authorizedNow = false; /* @silent-fallback-ok: an unreadable owner binding fails closed: nothing is applied and the refusal is returned */ }
      if (!authorizedNow) return refuse('ineligible-owner', 'I did not make any of these changes because this reply was not authorized for the question.');
      const lines: string[] = [];
      for (const item of list.items) {
        const label = `${item.summary} Request ${item.id}.`;
        const r = this.requests.get(item.id);
        if (!r || r.source !== source || this.now() - r.armedAt > this.ttl()) {
          lines.push(`${label} This question expired, so I did not make this change. Ask me for a fresh question if you still want it.`); continue;
        }
        if (r.consumed) { lines.push(`${label} This change was already answered, so this reply made no further change.`); continue; }
        let canApply = false;
        try { canApply = eligible(this.snapshot(r)); } catch { canApply = false; /* @silent-fallback-ok: an unreadable eligibility check fails closed for this one request and is named in its result line */ }
        if (!canApply) { lines.push(`${label} I did not make this change because this reply was not authorized for it.`); continue; }
        if (!this.consume(r)) { lines.push(`${label} I could not write your yes down, so I did not make this change. Please ask me again.`); continue; }
        try {
          const result = await apply(this.snapshot(r));
          if (result.ok) ok = true;
          lines.push(`${label} ${result.reply}`);
        } catch (err) {
          // @silent-fallback-ok: one failed write is named in its own line and logged; the others still run.
          console.warn(`[topic-profile] batch confirmation write failed for ${item.id}: ${err instanceof Error ? err.message : String(err)}`);
          lines.push(`${label} I could not confirm that this change was saved. Ask me to check the current settings before trying again.`);
        }
      }
      return { matched: true, result: { ok, reply: lines.join('\n\n'), ...(ok ? {} : { refusal: { reason: 'batch-none-applied' } }) } };
    });
    const entry = { at: this.now(), complete: false, promise };
    this.replies.set(key, entry);
    void promise.then(() => { entry.complete = true; });
    return promise;
  }
}
