/**
 * Row mapping and history catch-up (docs/specs/user-intent-alignment.md §3, §5).
 *
 * Every machine catches up only its OWN logs (where identifySource can prove the sender): the Telegram log, the
 * Slack log and the app-store events this machine accepted. A cursor (file identity, offset, last message id) is
 * kept in the replicated store; a rotated file is rescanned and de-duplicated by source key. Backfill runs newest
 * first, a bounded number of rows per step, and never closes a request by age.
 */
import fs from 'node:fs';
import type { AcceptedRow, IntentIntake } from './IntentIntake.js';
import { isRescuableReceipt } from './IntentIntake.js';
import type { IntentStore } from './IntentStore.js';
import type { CursorRecord } from './types.js';

/** Telegram rows older than its 30-day verification window cannot be proven and are not backfilled. */
export const TELEGRAM_VERIFY_DAYS = 30;
export const BACKFILL_ROWS_PER_STEP = 200;
/** Old receipts rescued in one step at most: each one is then read by a model. */
export const RESCUES_PER_STEP = 10;

type Tg = { messageId: number; topicId: number | null; text: string; fromUser: boolean; timestamp: string; telegramUserId?: number; forwarded?: boolean; via?: string; deviceId?: string; eventId?: string; senderRole?: 'owner' | 'msp' | 'team'; senderPerson?: { machineId: string; userId: string }; rowOrigin?: string; teamPhone?: boolean };
type Sl = { messageId: number | string; channelId: number | string | null; text: string; fromUser: boolean; timestamp: string; platformUserId?: string; via?: string; deviceId?: string; eventId?: string; threadTs?: string; rowOrigin?: string; senderRole?: 'owner' | 'msp' | 'team'; senderPerson?: { machineId: string; userId: string } };
type Ap = { attachments?: Array<{ transcript?: string }>; eventId: string; kind: string; conversationKey: string; at: string; machineId: string; role?: 'operator' | 'agent'; text?: string; origin?: { deviceId?: string }; senderRole?: 'owner' | 'msp' | 'team'; senderPerson?: { machineId: string; userId: string }; messageId?: string };

export function fromTelegram(e: Tg, backfill = false): AcceptedRow | null {
  if (typeof e?.messageId !== 'number' || e.topicId === null || e.topicId === undefined || typeof e.text !== 'string') return null;
  return {
    provider: 'telegram', conversationKey: `telegram:${e.topicId}`, nativeId: String(e.messageId), at: normIso(e.timestamp), text: e.text,
    fromAgent: !e.fromUser,
    identifyRow: { provider: 'telegram', row: { fromUser: e.fromUser, forwarded: e.forwarded, telegramUserId: e.telegramUserId, via: e.via, deviceId: e.deviceId, eventId: e.eventId, senderRole: e.senderRole, senderPerson: e.senderPerson, rowOrigin: e.rowOrigin } },
    mirrorsAppEventId: e.eventId ?? null, backfill,
  };
}

export function fromSlack(e: Sl, backfill = false): AcceptedRow | null {
  if (e?.messageId === undefined || e.channelId === null || e.channelId === undefined || typeof e.text !== 'string') return null;
  const conv = `slack:${e.channelId}${e.threadTs ? `:${e.threadTs}` : ''}`;
  return {
    provider: 'slack', conversationKey: conv, nativeId: String(e.messageId), at: normIso(e.timestamp), text: e.text,
    fromAgent: !e.fromUser || !!e.rowOrigin,
    identifyRow: { provider: 'slack', row: { user: e.platformUserId, bot: !e.fromUser, fromUser: e.fromUser, via: e.via, deviceId: e.deviceId, eventId: e.eventId, senderRole: e.senderRole, senderPerson: e.senderPerson } },
    mirrorsAppEventId: e.eventId ?? null, backfill,
  };
}

export function appConversationKey(k: string): string { return k.startsWith('app:') ? k : `app:${k}`; }

export function fromApp(ev: Ap, backfill = false): AcceptedRow | null {
  if (!ev || (ev.kind !== 'message' && ev.kind !== 'media-message') || typeof ev.text !== 'string' || !ev.role) return null;
  return {
    provider: 'app', conversationKey: appConversationKey(ev.conversationKey), nativeId: ev.eventId, at: normIso(ev.at), text: ev.text,
    fromAgent: ev.role === 'agent',
    ...(ev.kind === 'media-message' && !(ev.attachments ?? []).every((a) => a.transcript && ev.text!.includes(a.transcript)) ? { attachment: true } : {}),
    identifyRow: { provider: 'app', row: { role: ev.role, eventId: ev.eventId, deviceId: ev.origin?.deviceId ?? null, senderRole: ev.senderRole, senderPerson: ev.senderPerson } },
    backfill,
  };
}

function normIso(t: string): string {
  const ms = Date.parse(t);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : new Date(0).toISOString();
}

export interface CatchUpSeams {
  store: IntentStore;
  intake: IntentIntake;
  machineId: string;
  now?: () => number;
  telegramLogPath: () => string | null;
  slackLogPath: () => string | null;
  /** May this step rescue old receipts? False while messages wait to be judged or the day's share for old ones is used (default yes). */
  mayRescue?: () => boolean;
  /** Newest-first page of this machine's app message index, and the event behind a row. */
  appIndexPage?: (beforeRow: number | null, limit: number) => Array<{ row: number; canonicalKey: string; eventId: string }>;
  appEvent?: (conversationKey: string, eventId: string) => Ap | null;
}

function fileId(p: string): { id: string; size: number } | null {
  try { const st = fs.statSync(p); return { id: `${st.dev}:${st.ino}:${Math.floor(st.birthtimeMs)}`, size: st.size }; } catch { return null; }
}

/** One machine's catch-up over its own logs. Call `step()` on a timer until it reports idle. */
export class IntentCatchUp {
  readonly stats = { rows: 0, receipted: 0, rescans: 0, reidentified: 0 };
  private appBefore: number | null | 'done' = null;
  /** One pass per boot over the Telegram log to rescue receipts stamped 'no-requester' (never moves the cursor). */
  private sweep: { offset: number; keys: Set<string> } | 'done' | null = null;
  constructor(private readonly s: CatchUpSeams) {}
  private now(): number { return (this.s.now ?? Date.now)(); }

  private cursor(log: CursorRecord['log']): CursorRecord | null {
    return this.s.store.fold(false).cursors.find((c) => c.machineId === this.s.machineId && c.log === log) ?? null;
  }

  private putCursor(c: Omit<CursorRecord, 't' | 'machineId' | 'updatedAt'>): void {
    this.s.store.put({ t: 'cursor', machineId: this.s.machineId, updatedAt: new Date(this.now()).toISOString(), ...c });
  }

  /** Read a JSONL log from a byte offset; a rotated file (new identity or shorter) is rescanned from the start. */
  private scanLog(log: 'telegram' | 'slack', p: string | null, map: (row: unknown) => AcceptedRow | null): number {
    if (!p) return 0;
    const f = fileId(p); if (!f) return 0;
    const cur = this.cursor(log);
    let offset = cur && cur.fileId === f.id && cur.offset <= f.size ? cur.offset : 0;
    // A rotation (new file identity, or shorter than our offset) may have dropped rows written after our last read
    // of the old file. This machine cannot tell whether it had read the old file to the end, so every rotation records
    // the interval from its last read to now as unverified (merged with any earlier one), named on the coverage line.
    let unverifiedSince = cur?.unverifiedSince ?? null;
    let unverifiedUntil = cur?.unverifiedUntil ?? null;
    if (cur && offset === 0 && cur.offset > 0) { this.stats.rescans++; unverifiedSince ??= cur.updatedAt; unverifiedUntil = new Date(this.now()).toISOString(); }
    if (offset >= f.size) { if (!cur || cur.fileId !== f.id) this.putCursor({ log, fileId: f.id, offset: f.size, lastMessageId: cur?.lastMessageId ?? null, coveredFrom: cur?.coveredFrom ?? null, unverifiedSince, unverifiedUntil }); return 0; }
    const fd = fs.openSync(p, 'r');
    const chunk = Math.min(f.size - offset, 512 * 1024);
    const buf = Buffer.alloc(chunk);
    try { fs.readSync(fd, buf, 0, chunk, offset); } finally { fs.closeSync(fd); }
    const text = buf.toString('utf8');
    const lastNl = text.lastIndexOf('\n');
    if (lastNl < 0) return 0;
    const lines = text.slice(0, lastNl).split('\n');
    const floor = new Date(this.now() - TELEGRAM_VERIFY_DAYS * 86_400_000).toISOString();
    const rows: AcceptedRow[] = [];
    let coveredFrom = cur?.coveredFrom ?? null;
    for (const line of lines) {
      if (!line.trim()) continue;
      let row: AcceptedRow | null = null;
      try { row = map(JSON.parse(line)); } catch { row = null; /* @silent-fallback-ok — a malformed log line is skipped */ }
      if (!row) continue;
      if (log === 'telegram' && row.at < floor) continue; // outside the verification window: counted as unknown on coverage
      if (!coveredFrom || row.at < coveredFrom) coveredFrom = row.at;
      rows.push(row);
    }
    // Newest first, bounded per step; dedupe by source key happens inside intake.receipt.
    rows.reverse();
    let n = 0;
    let waits = false;
    for (const r of rows) { const rc = this.s.intake.receipt(r); if (rc) n++; if (rc?.t === 'receipt' && rc.attachment === 'waiting') waits = true; this.stats.rows++; }
    // Newest first, an answer comes before the message it answers and is not kept yet: a message that waits for it needs it.
    if (waits) for (const r of rows) if (r.fromAgent && this.s.intake.receipt(r)) n++;
    this.stats.receipted += n;
    const last = rows[0]?.nativeId ?? cur?.lastMessageId ?? null;
    this.putCursor({ log, fileId: f.id, offset: offset + Buffer.byteLength(text.slice(0, lastNl + 1)), lastMessageId: last, coveredFrom, unverifiedSince, unverifiedUntil });
    offset = 0;
    return n;
  }

  private scanApp(): number {
    if (!this.s.appIndexPage || !this.s.appEvent || this.appBefore === 'done') return 0;
    const page = this.s.appIndexPage(this.appBefore, BACKFILL_ROWS_PER_STEP);
    if (!page.length) { this.appBefore = 'done'; const cur = this.cursor('app'); this.putCursor({ log: 'app', fileId: null, offset: 0, lastMessageId: cur?.lastMessageId ?? null, coveredFrom: cur?.coveredFrom ?? null }); return 0; }
    let n = 0; let oldest: string | null = null; let newestId: string | null = null;
    for (const r of page) {
      const ev = this.s.appEvent(r.canonicalKey, r.eventId);
      if (!ev || ev.machineId !== this.s.machineId) continue; // only events this machine accepted
      const row = fromApp(ev, true); if (!row) continue;
      if (this.s.intake.receipt(row)) n++;
      newestId ??= row.nativeId;
      if (!oldest || row.at < oldest) oldest = row.at;
    }
    this.appBefore = page[page.length - 1].row;
    const cur = this.cursor('app');
    this.putCursor({ log: 'app', fileId: null, offset: 0, lastMessageId: cur?.lastMessageId ?? newestId, coveredFrom: oldest && (!cur?.coveredFrom || oldest < cur.coveredFrom) ? oldest : (cur?.coveredFrom ?? null) });
    this.stats.receipted += n;
    return n;
  }

  /**
   * One bounded step of the re-identify sweep: reads the Telegram log from the start in 512 KB chunks, on its own
   * offset (the cursor is untouched), and hands each row whose receipt was stamped 'no-requester' back to intake.
   * Starts only when such receipts exist; rescues at most RESCUES_PER_STEP a step and goes on behind the last row read;
   * ends at the end of the file.
   */
  private sweepStep(): number {
    if (this.sweep === 'done') return 0;
    const p = this.s.telegramLogPath();
    if (!p) { this.sweep = 'done'; return 0; }
    if (this.sweep === null) {
      const keys = new Set(this.s.store.fold(false).receipts.filter((r) => r.provider === 'telegram' && isRescuableReceipt(r)).map((r) => r.sourceKey));
      if (!keys.size) { this.sweep = 'done'; return 0; }
      this.sweep = { offset: 0, keys };
    }
    if (this.s.mayRescue && !this.s.mayRescue()) return 0;
    const f = fileId(p);
    if (!f || this.sweep.offset >= f.size) { this.sweep = 'done'; return 0; }
    const chunk = Math.min(f.size - this.sweep.offset, 512 * 1024);
    const buf = Buffer.alloc(chunk);
    const fd = fs.openSync(p, 'r');
    try { fs.readSync(fd, buf, 0, chunk, this.sweep.offset); } finally { fs.closeSync(fd); }
    const text = buf.toString('utf8');
    const lastNl = text.lastIndexOf('\n');
    if (lastNl < 0) { this.sweep = 'done'; return 0; }
    let n = 0; let read = 0;
    for (const line of text.slice(0, lastNl).split('\n')) {
      if (n >= RESCUES_PER_STEP) break;
      read += Buffer.byteLength(line) + 1;
      if (!line.trim()) continue;
      let row: AcceptedRow | null = null;
      try { row = fromTelegram(JSON.parse(line) as Tg, true); } catch { row = null; /* @silent-fallback-ok — a malformed log line is skipped */ }
      if (!row || !this.sweep.keys.has(this.s.intake.keyOf(row))) continue;
      if (this.s.intake.reidentify(row)) n++;
    }
    this.sweep.offset += read;
    this.stats.reidentified += n;
    return n;
  }

  /** One bounded catch-up step across all three logs. */
  step(): { receipted: number } {
    let receipted = 0;
    this.sweepStep();
    receipted += this.scanLog('telegram', this.s.telegramLogPath(), (r) => fromTelegram(r as Tg, true));
    receipted += this.scanLog('slack', this.s.slackLogPath(), (r) => fromSlack(r as Sl, true));
    receipted += this.scanApp();
    return { receipted };
  }
}
