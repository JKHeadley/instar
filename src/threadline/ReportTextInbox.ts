/**
 * The collecting agent's side of approved report texts: keeps a text, takes it back, and
 * says which. Off unless `feedback.receiveTexts` is true. The sorting of reports gives a
 * model the texts whose owner allowed an AI to read them (feedback-factory/agreedReports.ts); nothing else reads the
 * folder, and the owner reads the texts on the dashboard after the PIN.
 *
 * One file per sender and report under `state/machine-local/`, a folder that backups, git-sync, commits and the file
 * routes already refuse. A withdrawal REPLACES the text in the same file, so a later copy finds the refusal, also after
 * a restart. Nothing is written about a text that is refused.
 */
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { REPORT_TEXT_OP, REPORT_TEXT_WITHDRAW_OP, approvalDigest } from './reportTextWire.js';

const DAY_MS = 86_400_000;
export const REPORT_TEXT_KEEP_MS = 90 * DAY_MS;
/** A sender fixes the end of its report at most this far ahead, so a late copy can never outlive our record of it. */
export const REPORT_TEXT_MAX_LIFE_MS = 8 * DAY_MS;
const MAX_FILES = 2000;
const MAX_FILES_PER_SENDER = 200;
const MAX_PER_SENDER_A_DAY = 20;
const SENDER = /^[0-9a-f]{32}$/;
const REPORT = /^fb-[a-f0-9]{8}-[a-f0-9]{3}$/;
const DIGEST = /^[0-9a-f]{64}$/;
const FILE = /^([0-9a-f]{32})\.(fb-[a-f0-9]{8}-[a-f0-9]{3})\.json$/;
/** What the atomic write leaves behind when the process ends in the middle of it: it can hold words. */
const HALF_WRITTEN = /^\.([0-9a-f]{32})\.(fb-[a-f0-9]{8}-[a-f0-9]{3})\.json\.\d+\.\d+\.tmp$/;
const OPERATION = 'src/threadline/ReportTextInbox.ts';

export type ReportTextRow =
  | { state: 'kept'; receivedAt: string; digest: string; title: string; text: string; use: string; aiMayRead: boolean; type: string; instarVersion: string }
  | { state: 'withdrawn'; receivedAt: string; digest: string };
/** Bound to the report and the approval it answers (null only where the message named no valid one); the sealed envelope binds it to sender and receiver. */
export interface ReportTextReceipt { reportId: string; digest: string | null; state: 'kept' | 'withdrawn' | 'refused'; reason?: 'expired' | 'invalid' | 'another-text' | 'too-many' }

const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const isDigest = (v: unknown): v is string => typeof v === 'string' && DIGEST.test(v);
/** The approved fields are all there and are exactly the ones the digest stands for: at arrival and again at every read. */
function approved(r: Record<string, unknown>): r is Record<string, unknown> & { digest: string; title: string; text: string; use: string; aiMayRead: boolean } {
  return text(r.title, 500) && text(r.text, 10_000) && text(r.use, 1_000) && typeof r.aiMayRead === 'boolean'
    && r.digest === approvalDigest({ title: r.title, text: r.text, use: r.use, aiMayRead: r.aiMayRead });
}

export class ReportTextInbox {
  readonly dir: string;
  constructor(stateDir: string, private readonly now: () => number = Date.now) {
    this.dir = path.join(stateDir, 'state', 'machine-local', 'report-texts');
  }

  /** The receipt to send back, or null when nothing can be said truthfully: the sender then asks again. */
  take(from: string, op: string, body: Record<string, unknown>): ReportTextReceipt | null {
    const reportId = body.reportId;
    if (!SENDER.test(from) || typeof reportId !== 'string' || !REPORT.test(reportId)) return null;
    if (op === REPORT_TEXT_WITHDRAW_OP) return isDigest(body.digest) ? this.withdraw(from, reportId, body.digest) : null;
    return op === REPORT_TEXT_OP ? this.keep(from, reportId, body) : null;
  }

  private keep(from: string, reportId: string, body: Record<string, unknown>): ReportTextReceipt | null {
    const refuse = (reason: ReportTextReceipt['reason']): ReportTextReceipt => ({ reportId, digest: isDigest(body.digest) ? body.digest : null, state: 'refused', reason });
    if (!approved(body)) return refuse('invalid');
    const { title, text: words, use, aiMayRead, digest, expiresAt } = body;
    const ends = typeof expiresAt === 'string' ? Date.parse(expiresAt) : NaN;
    if (!Number.isFinite(ends) || ends > this.now() + REPORT_TEXT_MAX_LIFE_MS) return refuse('invalid');
    const known = this.read(from, reportId);
    if (known === 'unreadable') return null;
    if (known) return known.digest === digest ? { reportId, digest, state: known.state } : refuse('another-text');
    if (ends <= this.now()) return refuse('expired');
    if (!this.hasRoom(from)) return refuse('too-many');
    this.write(from, reportId, { state: 'kept', receivedAt: new Date(this.now()).toISOString(), digest, title, text: words, use, aiMayRead,
      type: text(body.type, 20) ? body.type : 'other', instarVersion: text(body.instarVersion, 40) ? body.instarVersion : 'unknown' });
    return { reportId, digest, state: 'kept' };
  }

  /** Written before it is confirmed, also when no text came yet. Needs no room for a text we hold: it makes one smaller. */
  private withdraw(from: string, reportId: string, digest: string): ReportTextReceipt | null {
    const known = this.read(from, reportId);
    if (known && known !== 'unreadable' && known.digest !== digest) return { reportId, digest, state: 'refused', reason: 'another-text' };
    if (known === null && !this.hasRoom(from)) return null;
    this.removeHalfWritten((f, r) => f === from && r === reportId);
    if (known === null || known === 'unreadable' || known.state === 'kept') this.write(from, reportId, { state: 'withdrawn', receivedAt: new Date(this.now()).toISOString(), digest });
    return { reportId, digest, state: 'withdrawn' };
  }

  private removeHalfWritten(which: (from: string, reportId: string) => boolean): void {
    for (const name of this.names()) {
      const m = HALF_WRITTEN.exec(name);
      if (m && which(m[1], m[2])) SafeFsExecutor.safeUnlinkSync(path.join(this.dir, name), { operation: OPERATION });
    }
  }

  /** Ends every record after 90 days, at a start and once a day, also when receiving is off. A record we cannot read ends by the time of its file. */
  sweep(): void {
    let stuck: unknown;
    // One process, one write at a time: none of them is in use now. One that stays must not keep the old records.
    try { this.removeHalfWritten(() => true); } catch (err) { stuck = err; }
    for (const { from, reportId, file } of this.files()) {
      const row = this.read(from, reportId);
      let since = row && row !== 'unreadable' ? Date.parse(row.receivedAt) : NaN;
      try {
        if (!Number.isFinite(since)) since = fs.statSync(file).mtimeMs;
        if (this.now() - since >= REPORT_TEXT_KEEP_MS) SafeFsExecutor.safeUnlinkSync(file, { operation: OPERATION });
      } catch { /* @silent-fallback-ok: tried again on the next day */ }
    }
    if (stuck) throw stuck;
  }

  private hasRoom(from: string): boolean {
    const all = this.files();
    const own = all.filter((f) => f.from === from);
    if (all.length >= MAX_FILES || own.length >= MAX_FILES_PER_SENDER) return false;
    const today = own.filter((f) => { const r = this.read(from, f.reportId); return r === 'unreadable' || (r !== null && this.now() - Date.parse(r.receivedAt) < DAY_MS); });
    return today.length < MAX_PER_SENDER_A_DAY;
  }

  private files(): Array<{ from: string; reportId: string; file: string }> {
    return this.names().flatMap((name) => { const m = FILE.exec(name); return m ? [{ from: m[1], reportId: m[2], file: path.join(this.dir, name) }] : []; });
  }

  private names(): string[] {
    try { return fs.readdirSync(this.dir); } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw err;
    }
  }

  /** The texts we hold, newest first, for the page behind the owner's PIN. A record that cannot be read is counted, never dropped silently. */
  kept(limit = 200): { texts: Array<{ from: string; reportId: string } & Extract<ReportTextRow, { state: 'kept' }>>; more: boolean; unreadable: number } {
    let unreadable = 0;
    const all = this.files().flatMap(({ from, reportId }) => {
      const row = this.read(from, reportId);
      if (row === 'unreadable') unreadable += 1;
      return row && row !== 'unreadable' && row.state === 'kept' ? [{ from, reportId, ...row }] : [];
    }).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
    return { texts: all.slice(0, limit), more: all.length > limit, unreadable };
  }

  /** Whether there is anything to look at: also after receiving was switched off. */
  hasRecords(): boolean { return this.files().length > 0; }

  read(from: string, reportId: string): ReportTextRow | 'unreadable' | null {
    try {
      const row = JSON.parse(fs.readFileSync(this.fileOf(from, reportId), 'utf8')) as ReportTextRow | null;
      const whole = row && Number.isFinite(Date.parse(row.receivedAt)) && (row.state === 'withdrawn' ? isDigest(row.digest) : row.state === 'kept' && approved({ ...row }));
      return whole ? row : 'unreadable';
    } catch (err) {
      return (err as NodeJS.ErrnoException).code === 'ENOENT' ? null : 'unreadable';
    }
  }

  private fileOf(from: string, reportId: string): string { return path.join(this.dir, `${from}.${reportId}.json`); }

  private write(from: string, reportId: string, row: ReportTextRow): void {
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    fs.chmodSync(this.dir, 0o700);
    const file = this.fileOf(from, reportId);
    SafeFsExecutor.atomicWriteJsonSync(file, row, { operation: OPERATION, mode: 0o600 });
    // Read back before anybody is told: a write that stopped short is no record. Its rest goes, so the next try starts clean.
    if (JSON.stringify(this.read(from, reportId)) === JSON.stringify(row)) return;
    SafeFsExecutor.safeUnlinkSync(file, { operation: OPERATION });
    throw new Error('the record was not written completely');
  }
}
