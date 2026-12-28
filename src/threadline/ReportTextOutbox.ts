/**
 * The sender's side of approved report texts: offers ONE report's words to the agent that collects them, only while the
 * stored words are still exactly the approved ones, and takes them back. Nothing here asks or approves: `approve` is
 * called with the mark of what the owner saw and tapped (ReportTextQuestion).
 *
 * One small record per report under `state/machine-local/` (no backup, sync, commit or file route takes that folder). It
 * holds the approval and no words: those stay in the feedback store and are read again before every try. A report has
 * one approval, ever; the receiver remembers its number.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { detectOutboundCredential } from '../messaging/outbound-credential-guard.js';
import { REPORT_TEXT_KEEP_MS, REPORT_TEXT_MAX_LIFE_MS } from './ReportTextInbox.js';
import { REPORT_TEXT_OP, REPORT_TEXT_WITHDRAW_OP, approvalDigest, type ApprovedReport } from './reportTextWire.js';

const HOUR_MS = 3_600_000;
/** Offered for this long, then "I couldn't confirm delivery". One day less than the receiver allows, for clocks that differ. */
export const REPORT_TEXT_OFFER_MS = REPORT_TEXT_MAX_LIFE_MS - 24 * HOUR_MS;
const RETRY_MS = 6 * HOUR_MS;
/** By then the receiver has deleted whatever it kept, so the record and an unconfirmed withdrawal can end. */
const RECORD_MS = REPORT_TEXT_MAX_LIFE_MS + REPORT_TEXT_KEEP_MS;
/** Sealing and packing make it a third larger; the receiver's gate takes 64 KB. */
const MAX_BYTES = 40_000;
const OPERATION = 'src/threadline/ReportTextOutbox.ts';
const KEY = /^[0-9a-f]{64}$/;
const FILE = /^(fb-[a-f0-9]{8}-[a-f0-9]{3})\.json$/;

/**
 * sending: offered, no receipt yet. kept: the receiver confirmed it. refused: it said no. unconfirmed: no receipt in
 * time, it may still have been kept. stopped: the stored words are no longer the approved ones; an
 * earlier copy may have arrived. withdrawing: taken back here, not confirmed yet. withdrawn: confirmed.
 */
export type ReportTextState = 'sending' | 'kept' | 'refused' | 'unconfirmed' | 'stopped' | 'withdrawing' | 'withdrawn';
/** One person's private chat with the agent, in one workspace. */
export interface SlackPlace { owner: string; team: string; chat: string }
export interface ReportTextRecord {
  reportId: string; receiverKey: string; digest: string; use: string; aiMayRead: boolean;
  /** As the owner saw them; later copies carry the same. */
  type: string; instarVersion: string;
  /** The private Slack chat where the owner said yes; only there, and only while it is still theirs, is the end told. Absent: Telegram. */
  slack?: SlackPlace;
  /** The owner has read how it ended. */
  told?: boolean;
  approvedAt: string; expiresAt: string; state: ReportTextState; lastTriedAt?: string; reason?: string;
}
export interface ReportTextApproval { reportId: string; use: string; aiMayRead: boolean; mark: string; slack?: SlackPlace }
/** Everything the owner is shown. `mark` stands for all of it. */
export interface ReportTextOffer { report: ApprovedReport; digest: string; type: string; version: string; mark: string }
export type ReportTextRefusal = 'unknown-report' | 'other-text' | 'too-long' | 'holds-a-credential' | 'already-approved' | 'no-receiver';

export interface ReportTextOutboxDeps {
  stateDir: string;
  /** The stored report as it is NOW. */
  report: (id: string) => { title: string; description: string; type: string; instarVersion?: string } | null;
  /** The identity key of the one agent that collects texts; null while there is none. Asked again before every offer. */
  receiver: () => string | null;
  /** The feedback switch. Off stops every offer; a withdrawal still goes out. */
  maySend: () => boolean;
  /** For a report that does not say on which version it was written. */
  version: string;
  now?: () => number;
}

export class ReportTextOutbox {
  readonly dir: string;
  private readonly now: () => number;
  /** Taken back, but the disk did not take the note yet. Nothing is offered for these, and every look tries the note again. */
  private readonly halted = new Set<string>();
  private send: ((receiverKey: string, op: string, body: Record<string, unknown>) => void) | null = null;

  /** An approval reached an end: kept, refused, unconfirmed, stopped or withdrawn. Called again every half hour until it answers true. */
  onSettled: ((r: ReportTextRecord) => Promise<boolean>) | null = null;
  private readonly telling = new Set<string>();

  constructor(private readonly deps: ReportTextOutboxDeps) {
    this.dir = path.join(deps.stateDir, 'state', 'machine-local', 'report-texts-out');
    this.now = deps.now ?? Date.now;
  }

  /** The relay's sealed send. There is no other way out. */
  connect(send: (receiverKey: string, op: string, body: Record<string, unknown>) => void): void { this.send = send; }

  /** What the owner would see for this report, or why it cannot be offered. Read-only: for the question before the tap. */
  preview(reportId: string, use: string, aiMayRead: boolean): ReportTextOffer | ReportTextRefusal {
    if (!use.trim()) throw new Error('an approval names what the words are used for');
    const now = this.deps.report(reportId);
    if (!FILE.test(`${reportId}.json`) || !now || !now.title.trim() || !now.description.trim()) return 'unknown-report';
    if (this.read(reportId) !== null) return 'already-approved';
    const report: ApprovedReport = { title: now.title, text: now.description, use, aiMayRead };
    if (report.title.length > 500 || report.text.length > 10_000 || use.length > 1_000 || Buffer.byteLength(JSON.stringify(JSON.stringify(report))) > MAX_BYTES) return 'too-long';
    // The one wall for outgoing words, here so that no caller can forget it: an approval does not lift it.
    if (detectOutboundCredential(`${report.title}\n${report.text}\n${use}`).detected) return 'holds-a-credential';
    const digest = approvalDigest(report), version = now.instarVersion || this.deps.version;
    return { report, digest, type: now.type, version, mark: createHash('sha256').update(JSON.stringify([digest, now.type, version])).digest('hex') };
  }

  /** After the owner's tap. Written down first, then tried at once. */
  approve(a: ReportTextApproval): ReportTextRecord | ReportTextRefusal {
    const receiverKey = this.deps.receiver();
    if (!receiverKey || !KEY.test(receiverKey)) return 'no-receiver';
    const seen = this.preview(a.reportId, a.use, a.aiMayRead);
    if (typeof seen === 'string') return seen;
    if (seen.mark !== a.mark) return 'other-text';
    const at = this.now();
    this.write({ reportId: a.reportId, receiverKey, digest: seen.digest, use: a.use, aiMayRead: a.aiMayRead, type: seen.type, instarVersion: seen.version, ...(a.slack ? { slack: a.slack } : {}),
      approvedAt: new Date(at).toISOString(), expiresAt: new Date(at + REPORT_TEXT_OFFER_MS).toISOString(), state: 'sending' });
    return this.step(a.reportId) ?? 'unknown-report';
  }

  /** Stops every further offer before anything else happens; then says so to the receiver until it confirms. Throws when that could not be written down. */
  withdraw(reportId: string): ReportTextRecord | null {
    const r = this.read(reportId);
    if (r === 'unreadable') throw new Error('the record of this report cannot be read');
    if (!r || r.state === 'withdrawn' || r.state === 'withdrawing') return r;
    this.halted.add(reportId);
    return this.step(reportId);
  }

  /** A receipt whose seal and sender the relay client has proven. Anything that does not fit this one approval is ignored. */
  receipt(fromKey: string, body: Record<string, unknown>): void {
    const id = typeof body.reportId === 'string' ? body.reportId : '';
    const r = this.read(id);
    if (!r || r === 'unreadable' || r.receiverKey !== fromKey || r.digest !== body.digest) return;
    const reason = typeof body.reason === 'string' && /^[a-z-]{1,20}$/.test(body.reason) ? body.reason : undefined;
    if (r.state === 'withdrawing') {
      // Only this word ends it: a refusal may be the late answer to an earlier offer while a later one was kept.
      if (body.state === 'withdrawn') this.settle({ ...r, state: 'withdrawn' });
    } else if (r.state === 'sending' || r.state === 'unconfirmed' || (r.state === 'stopped' && body.state === 'kept')) {
      if (body.state === 'kept') this.settle({ ...r, state: 'kept', reason: undefined });
      else if (body.state === 'refused' && reason !== 'too-many') this.settle({ ...r, state: 'refused', reason });
    }
  }

  /** Every record once: when the relay connects and every half hour. One that fails never holds the others. Never throws. */
  tick(): void {
    let ids: string[] = [];
    try { ids = this.ids(); } catch (err) { console.warn(`[report-texts] the records wait for the next look: ${err instanceof Error ? err.message : String(err)}`); }
    for (const id of ids) {
      try { this.step(id); } catch (err) { console.warn(`[report-texts] ${id} waits for its next try: ${err instanceof Error ? err.message : String(err)}`); }
    }
  }

  find(id: string): ReportTextRecord | null { const r = this.read(id); return r === 'unreadable' ? null : r; }

  list(): Array<ReportTextRecord | { reportId: string; state: 'unreadable' }> {
    return this.ids().flatMap((id) => { const r = this.read(id); return r === null ? [] : [r === 'unreadable' ? { reportId: id, state: 'unreadable' as const } : r]; });
  }

  private step(id: string): ReportTextRecord | null {
    let r = this.read(id);
    if (!r || r === 'unreadable') return null;
    if (this.halted.has(id)) {
      r = this.write({ ...r, state: 'withdrawing', lastTriedAt: undefined, reason: undefined });
      this.halted.delete(id);
    }
    const now = this.now();
    if (now - Date.parse(r.approvedAt) >= RECORD_MS) { SafeFsExecutor.safeUnlinkSync(this.fileOf(id), { operation: OPERATION }); return null; }
    if (r.state !== 'sending' && r.state !== 'withdrawing') { if (!r.told) this.tell(r); return r; }
    if (r.state === 'sending') {
      if (now >= Date.parse(r.expiresAt)) return this.settle({ ...r, state: 'unconfirmed' });
      const words = this.deps.report(id);
      if (!words) return r; // Not readable now is no other text; the last day still ends it.
      if (approvalDigest({ title: words.title, text: words.description, use: r.use, aiMayRead: r.aiMayRead }) !== r.digest) return this.settle({ ...r, state: 'stopped' });
      if (!this.due(r, now) || !this.deps.maySend() || this.deps.receiver() !== r.receiverKey) return r;
      return this.offer(r, REPORT_TEXT_OP, { reportId: id, digest: r.digest, title: words.title, text: words.description, use: r.use, aiMayRead: r.aiMayRead, expiresAt: r.expiresAt, type: r.type, instarVersion: r.instarVersion });
    }
    return this.due(r, now) ? this.offer(r, REPORT_TEXT_WITHDRAW_OP, { reportId: id, digest: r.digest }) : r;
  }

  private settle(r: ReportTextRecord): ReportTextRecord {
    const ended = this.write({ ...r, told: undefined });
    this.tell(ended);
    return ended;
  }

  /** Written down first; whoever is told about it can never undo it. */
  private tell(r: ReportTextRecord): void {
    if (!this.onSettled || this.telling.has(r.reportId)) return;
    this.telling.add(r.reportId);
    void this.onSettled(r).then((arrived) => {
      const now = this.read(r.reportId);
      if (arrived && now && now !== 'unreadable' && now.state === r.state) this.write({ ...now, told: true });
    }).catch((err: unknown) => console.warn(`[report-texts] the end of ${r.reportId} is told at the next look: ${err instanceof Error ? err.message : String(err)}`))
      .finally(() => { this.telling.delete(r.reportId); });
  }

  private due(r: ReportTextRecord, now: number): boolean { return !r.lastTriedAt || now - Date.parse(r.lastTriedAt) >= RETRY_MS; }

  /** A try that did not leave this machine is not counted, so the next half hour tries again. */
  private offer(r: ReportTextRecord, op: string, body: Record<string, unknown>): ReportTextRecord {
    if (!this.send) return r;
    try { this.send(r.receiverKey, op, body); } catch (err) {
      console.warn(`[report-texts] ${op} for ${r.reportId} did not leave: ${err instanceof Error ? err.message : String(err)}`);
      return r;
    }
    const tried = { ...r, lastTriedAt: new Date(this.now()).toISOString() };
    // It has left. If only the time of this try cannot be written down, it is offered again sooner; that harms nothing.
    try { return this.write(tried); } catch (err) { console.warn(`[report-texts] the try for ${r.reportId} was not noted: ${err instanceof Error ? err.message : String(err)}`); return tried; }
  }

  private ids(): string[] {
    try { return fs.readdirSync(this.dir).flatMap((n) => FILE.exec(n)?.[1] ?? []); } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw err;
    }
  }

  private fileOf(id: string): string { return path.join(this.dir, `${id}.json`); }

  private read(id: string): ReportTextRecord | 'unreadable' | null {
    if (!FILE.test(`${id}.json`)) return null;
    try {
      const r = JSON.parse(fs.readFileSync(this.fileOf(id), 'utf8')) as ReportTextRecord | null;
      return r && r.reportId === id && [r.receiverKey, r.digest].every((h) => KEY.test(h)) && [r.approvedAt, r.expiresAt].every((t) => Number.isFinite(Date.parse(t))) ? r : 'unreadable';
    } catch (err) {
      return (err as NodeJS.ErrnoException).code === 'ENOENT' ? null : 'unreadable';
    }
  }

  private write(r: ReportTextRecord): ReportTextRecord {
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    fs.chmodSync(this.dir, 0o700);
    // Written beside and read back first: a write that stopped short must not replace the only record.
    const next = `${this.fileOf(r.reportId)}.next`;
    SafeFsExecutor.atomicWriteJsonSync(next, r, { operation: OPERATION, mode: 0o600 });
    if (fs.readFileSync(next, 'utf8') !== JSON.stringify(r, null, 2)) throw new Error('the record was not written completely');
    fs.renameSync(next, this.fileOf(r.reportId));
    return r;
  }
}
