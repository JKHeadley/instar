import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { registerSqliteHandle } from '../core/SqliteRegistry.js';
import { EMERGENCY_STOP_SCOPE_SENTENCE, emergencyStopUserMessage, withCommandsLeft } from './shared/emergencyStopUserMessage.js';
import type { StoppedCommands } from '../core/stoppedCommands.js';

export function telegramStopKey(chatId: number, topicId: number, messageId: number): string {
  return `telegram:${chatId}:${topicId}:${messageId}`;
}

const TELEGRAM_CLOCK_SKEW_MS = 30_000;
const TELEGRAM_STOP_MAX_AGE_MS = 120_000;

export function isFreshTelegramStop(sentAt: number, now = Date.now()): boolean {
  return Number.isFinite(sentAt) && sentAt > 0
    && sentAt <= now + TELEGRAM_CLOCK_SKEW_MS && now - sentAt <= TELEGRAM_STOP_MAX_AGE_MS;
}

export function telegramStopTargetsSession(startedAt: number, sentAt: number, now = Date.now()): boolean {
  if (!Number.isFinite(startedAt) || !isFreshTelegramStop(sentAt, now)) return false;
  // Telegram represents send time at whole-second precision. A slow local
  // clock can still make a newer session appear older than the request.
  return Math.floor(startedAt / 1000) <= Math.floor(Math.min(sentAt, now) / 1000);
}

export function unverifiedStopReceipt(original: string, withScope = false): string {
  const scope = withScope ? `\n\n${EMERGENCY_STOP_SCOPE_SENTENCE}` : '';
  return `I could not verify the result of this stop request. Send a new /stop if you still need to stop the current work.${scope}\n\nYour message:\n${original}`;
}

export function stopAuthorityUnavailable(): string {
  return 'I could not verify who sent this stop request, so I did not stop the session.';
}

export function staleStopReceipt(original: string): string {
  return `This stop request arrived too late to safely act on. Send a new /stop to stop the current work.\n\nYour message:\n${original}`;
}

export interface EmergencyStopRecord {
  key: string;
  topicId: number;
  messageId: string;
  original: string;
  sessionId: string | null;
  sessionName: string | null;
  judge: string;
  startedAt: number;
  finishedAt: number | null;
  outcome: 'stopped' | 'stopped-custody-unknown' | 'not-stopped' | 'no-session' | 'unknown' | 'stale' | 'replacement' | 'bot-identity-unavailable' | 'route-through' | null;
  acknowledgedAt: number | null;
  /** D1.3: the stop could not confirm this conversation's queued revivals were
   *  cancelled (the queue was unavailable or refused). Adds one sentence to the
   *  `no-session` and `not-stopped` replies. Not stored in the outcome database. */
  queueCustodyUnconfirmed?: boolean;
  /** Whether the commands of the stopped session have ended too. Kept in the claim, not in the outcome database. */
  commands?: StoppedCommands;
  /** Another machine runs this conversation: the outcome is open until that machine has answered. Kept in the claim only. */
  elsewhere?: StopElsewhere;
}

/** What one machine found when it carried out a stop. */
export interface StopPart {
  outcome: StopOutcome;
  hadSession: boolean;
  queueCustodyUnconfirmed?: boolean;
  commands?: StoppedCommands;
}

export interface StopElsewhere {
  machineId: string;
  chatId: number;
  fromUserId: number;
  sentAt: number;
  /** The command may have reached the other machine. */
  sent: boolean;
  /** The person has read that no answer came. */
  told: boolean;
  /** What the stop ended on this machine. */
  here: StopPart;
}

export type StopReservation = Omit<EmergencyStopRecord, 'finishedAt' | 'outcome' | 'acknowledgedAt'>;
export type StopOutcome = NonNullable<EmergencyStopRecord['outcome']>;

function recoveryOutcome(record: EmergencyStopRecord, wasKilled: (sessionId: string) => boolean): StopOutcome {
  return record.sessionId && wasKilled(record.sessionId) ? 'stopped-custody-unknown' : 'unknown';
}

/** Not interrupted: the answer of the machine that runs the conversation is still to come. */
function waitsElsewhere(record: EmergencyStopRecord): boolean {
  return record.outcome === null && !!record.elsewhere;
}

export function sessionWasStopped(outcome: EmergencyStopRecord['outcome']): boolean {
  return outcome === 'stopped' || outcome === 'stopped-custody-unknown';
}

function stopReceipt(record: EmergencyStopRecord): string {
  if (record.outcome === 'stale') return staleStopReceipt(record.original);
  if (record.outcome === 'bot-identity-unavailable') return 'I could not verify the bot name. Send plain /stop to stop the current session.';
  if (record.outcome === 'replacement') {
    return `I could not verify that this stop request targeted the current session. Send a new /stop if you still need to stop it.\n\nYour message:\n${record.original}`;
  }
  if (record.outcome === null) return unverifiedStopReceipt(record.original);
  // The session binding changed during the stop. Scope is reported separately
  // from the (unverified) outcome (reaper-open-work-revival-cmt2813 D1.3).
  if (record.outcome === 'unknown') return unverifiedStopReceipt(record.original, true);
  if (record.outcome === 'stopped-custody-unknown') {
    return withCommandsLeft(`Session terminated. I could not verify whether its queued work was cleared.\n\n${EMERGENCY_STOP_SCOPE_SENTENCE}\n\nYour message:\n${record.original}`, record.commands);
  }
  if (record.queueCustodyUnconfirmed === true && (record.outcome === 'no-session' || record.outcome === 'not-stopped')) {
    const base = emergencyStopUserMessage(record.sessionName, false);
    return `${base}\n\n${QUEUE_CUSTODY_UNCONFIRMED_SENTENCE}\n\nYour message:\n${record.original}`;
  }
  return emergencyStopUserMessage(record.sessionName, sessionWasStopped(record.outcome), record.original, record.commands);
}

export const QUEUE_CUSTODY_UNCONFIRMED_SENTENCE = 'I could not confirm queued work for this conversation was cleared.';

function deliveredReceipt(receipt: unknown): boolean {
  return !!receipt && typeof receipt === 'object' && 'messageId' in receipt
    && typeof receipt.messageId === 'number' && receipt.messageId > 0;
}

/** An exclusive local claim protects confirmed stops and receipts during a SQLite outage. */
export class EmergencyStopClaim {
  private readonly file: string;
  private readonly directory: string;
  private static readonly sending = new Set<string>();

  constructor(stateDir: string, key: string) {
    this.directory = path.join(stateDir, 'emergency-stop-claims');
    this.file = path.join(this.directory, createHash('sha256').update(key).digest('hex'));
  }

  reserve(record: StopReservation): boolean {
    fs.mkdirSync(this.directory, { recursive: true, mode: 0o700 });
    try {
      fs.writeFileSync(this.file, JSON.stringify({ ...record, finishedAt: null, outcome: null, acknowledgedAt: null }), {
        flag: 'wx', mode: 0o600,
      });
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
      throw error;
    }
  }

  get(): EmergencyStopRecord | undefined {
    try {
      return JSON.parse(fs.readFileSync(this.file, 'utf-8')) as EmergencyStopRecord;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
      throw new Error('Emergency-stop claim could not be read', { cause: error });
    }
  }

  finish(record: StopReservation, outcome: StopOutcome, queueCustodyUnconfirmed = false, commands?: StoppedCommands): EmergencyStopRecord {
    const finished: EmergencyStopRecord = { ...record, outcome, finishedAt: Date.now(), acknowledgedAt: null,
      ...(queueCustodyUnconfirmed ? { queueCustodyUnconfirmed: true } : {}), ...(commands ? { commands } : {}) };
    this.write(finished);
    return finished;
  }

  /**
   * The outcome is saved at once; how the session's commands ended is known a few seconds later.
   * Until then the claim says "unknown", so a restart in between never claims that all has ended.
   */
  async settleCommands(ending: Promise<StoppedCommands | null> | null | undefined): Promise<StoppedCommands | undefined> {
    if (!ending) return undefined;
    this.note({ state: 'unknown' });
    let commands: StoppedCommands;
    try {
      const ended = await ending;
      if (!ended) { this.note(undefined); return undefined; }
      commands = ended;
    } catch { commands = { state: 'unknown' }; } // @silent-fallback-ok — the person reads that it could not be checked
    this.note(commands);
    return commands;
  }

  /** The stop is open until the other machine answers. */
  noteElsewhere(elsewhere: StopElsewhere): void {
    const record = this.get();
    if (record && record.outcome === null) this.write({ ...record, elsewhere });
  }

  static waitingElsewhere(stateDir: string): EmergencyStopRecord[] {
    const directory = path.join(stateDir, 'emergency-stop-claims');
    let files: string[];
    try { files = fs.readdirSync(directory).filter((name) => /^[0-9a-f]{64}$/.test(name)); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }
    return files.flatMap((name) => {
      try {
        const record = JSON.parse(fs.readFileSync(path.join(directory, name), 'utf-8')) as EmergencyStopRecord;
        return record.outcome === null && record.elsewhere ? [record] : [];
      } catch { return []; } // @silent-fallback-ok — one unreadable claim never keeps the others waiting
    });
  }

  private note(commands: StoppedCommands | undefined): void {
    try {
      const record = this.get();
      if (record && record.acknowledgedAt === null) this.write({ ...record, commands });
    } catch { /* @silent-fallback-ok — the outcome itself is saved; the answer uses the value handed back */ }
  }

  private write(record: EmergencyStopRecord): void {
    const temporary = `${this.file}.${randomUUID()}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(record), { flag: 'wx', mode: 0o600 });
    fs.renameSync(temporary, this.file);
  }

  async acknowledge(record: EmergencyStopRecord, send: (text: string) => Promise<unknown>, degraded = false): Promise<void> {
    if (record.acknowledgedAt !== null || waitsElsewhere(record) || EmergencyStopClaim.sending.has(this.file)) return;
    EmergencyStopClaim.sending.add(this.file);
    try {
      const text = stopReceipt(record) + (degraded ? '\n\nThe stop history is temporarily unavailable.' : '');
      const receipt = await send(text);
      if (record.outcome !== null && deliveredReceipt(receipt)) this.write({ ...record, acknowledgedAt: Date.now() });
    } finally {
      EmergencyStopClaim.sending.delete(this.file);
    }
  }

  recover(record: EmergencyStopRecord, wasKilled: (sessionId: string) => boolean): EmergencyStopRecord {
    if (record.outcome !== null || waitsElsewhere(record)) return record;
    // Interrupted in the middle of the stop: nobody has looked after the session's commands.
    const outcome = recoveryOutcome(record, wasKilled);
    return this.finish(record, outcome, false, sessionWasStopped(outcome) ? { state: 'unknown' } : undefined);
  }
}

/** Reserve a stop before touching the session and preserve its outcome for delivery retries. */
export class EmergencyStopOutcomeStore {
  private readonly db: Database.Database;
  private readonly dbPath: string;
  private readonly unregister: () => void;
  private static readonly sending = new Set<string>();

  constructor(stateDir: string) {
    this.dbPath = path.join(stateDir, 'emergency-stop-outcomes.sqlite');
    this.db = new Database(this.dbPath);
    try {
      this.db.pragma('journal_mode = WAL');
      this.db.pragma('synchronous = FULL');
      this.db.exec(`CREATE TABLE IF NOT EXISTS emergency_stop (
        key TEXT PRIMARY KEY, topicId INTEGER NOT NULL, messageId TEXT NOT NULL,
        original TEXT NOT NULL, sessionId TEXT, sessionName TEXT, judge TEXT NOT NULL,
        startedAt INTEGER NOT NULL, finishedAt INTEGER, outcome TEXT, acknowledgedAt INTEGER
      )`);
    } catch (error) {
      this.db.close();
      throw error;
    }
    this.unregister = registerSqliteHandle(() => this.close());
  }

  close(): void {
    this.unregister();
    if (this.db.open) this.db.close();
  }

  recover(record: EmergencyStopRecord, wasKilled: (sessionId: string) => boolean): EmergencyStopRecord {
    if (record.outcome !== null) return record;
    const outcome = recoveryOutcome(record, wasKilled);
    this.finish(record.key, outcome, Date.now());
    return this.get(record.key) ?? record;
  }

  async acknowledge(record: EmergencyStopRecord, send: (text: string) => Promise<unknown>): Promise<void> {
    const operation = `${this.dbPath}:${record.key}`;
    if (record.acknowledgedAt !== null || record.outcome === 'route-through'
      || EmergencyStopOutcomeStore.sending.has(operation)) return;
    EmergencyStopOutcomeStore.sending.add(operation);
    try {
      const receipt = await send(stopReceipt(record));
      if (record.outcome !== null && deliveredReceipt(receipt)) {
        this.markAcknowledged(record.key, Date.now());
      }
    } finally {
      EmergencyStopOutcomeStore.sending.delete(operation);
    }
  }

  reserve(record: StopReservation,
    routeThrough = false): boolean {
    return this.db.prepare(`INSERT INTO emergency_stop
      (key, topicId, messageId, original, sessionId, sessionName, judge, startedAt, outcome, finishedAt)
      VALUES (@key, @topicId, @messageId, @original, @sessionId, @sessionName, @judge, @startedAt, @outcome, @finishedAt)
      ON CONFLICT(key) DO NOTHING`).run({
      ...record,
      original: routeThrough ? '' : record.original,
      outcome: routeThrough ? 'route-through' : null,
      finishedAt: routeThrough ? record.startedAt : null,
    }).changes === 1;
  }

  get(key: string): EmergencyStopRecord | undefined {
    return this.db.prepare('SELECT * FROM emergency_stop WHERE key = ?').get(key) as EmergencyStopRecord | undefined;
  }

  finish(key: string, outcome: StopOutcome, finishedAt: number): void {
    this.db.prepare('UPDATE emergency_stop SET outcome = ?, finishedAt = ? WHERE key = ? AND outcome IS NULL')
      .run(outcome, finishedAt, key);
  }

  markAcknowledged(key: string, acknowledgedAt: number): void {
    this.db.prepare('UPDATE emergency_stop SET acknowledgedAt = ? WHERE key = ? AND outcome IS NOT NULL AND acknowledgedAt IS NULL')
      .run(acknowledgedAt, key);
  }
}
