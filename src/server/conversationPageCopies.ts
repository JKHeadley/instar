import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';

/**
 * The newest page of each chat, and the first page of the list, as another machine gave them, on this machine's disk:
 * a chat stands in the list and opens with its messages while that machine is away, also after a restart here.
 * One owner-only file for each machine and chat, and one for its list.
 *
 * It holds what the machine answered and when, nothing about who may read it: rights are decided at every read.
 * It is a copy only. A write that fails, a full disk or a broken file costs the copy and never the read.
 * Questions overlap, so each takes a ticket first: an answer to an older one never undoes a newer answer, a refusal or a removal.
 */
export interface PageCopy<T> { value: T; at: number }

const NAME = /^([A-Za-z0-9_-]{1,80})\.(\d{1,15}|list)\.json$/;
const MACHINE = /^[A-Za-z0-9_-]{1,80}$/;
const TMP = '.tmp';
/** An open chat is read every few seconds: the same page is not written again before this time. */
const SAME_AGAIN_MS = 5 * 60_000;
type What = number | 'list';

export class ConversationPageCopies {
  /** File name → its size and the time of its page; the oldest page goes first. */
  private readonly files = new Map<string, { bytes: number; at: number; sha?: string }>();

  private tickets = 0;
  /** File name, or a machine for all its files → the ticket from which on an answer still counts. */
  private readonly since = new Map<string, number>();
  /** The same names → when the machine last said that nothing is there, or went, and the ticket of that moment. */
  private readonly gone = new Map<string, { at: number; ticket: number }>();

  constructor(
    private readonly dir: string,
    private readonly limits: { maxFiles: number; maxBytes: number; maxAgeMs: number } = { maxFiles: 400, maxBytes: 32 * 1024 * 1024, maxAgeMs: 7 * 24 * 60 * 60_000 },
    private readonly now: () => number = Date.now,
  ) {
    try {
      fs.chmodSync(dir, 0o700); // one that was there before may stand open to others on this computer
      for (const name of fs.readdirSync(dir)) {
        // A write that was cut off left this: it holds text of a chat and is no copy.
        if (name.endsWith(TMP) && NAME.test(name.slice(0, -TMP.length))) { this.removeFile(name); continue; }
        if (!NAME.test(name)) continue;
        const file = path.join(dir, name), stat = fs.statSync(file);
        if (stat.mode & 0o077) fs.chmodSync(file, 0o600);
        this.files.set(name, { bytes: stat.size, at: stat.mtimeMs });
      }
    } catch { /* @silent-fallback-ok — no folder yet: there are no copies */ }
    this.trim();
  }

  get<T>(machineId: string, what: What): PageCopy<T> | null {
    const name = fileOf(machineId, what);
    if (!name || !this.files.has(name)) return null;
    try {
      const copy = JSON.parse(fs.readFileSync(path.join(this.dir, name), 'utf8')) as Partial<PageCopy<T>> | null;
      if (copy && typeof copy.at === 'number' && copy.value && typeof copy.value === 'object' && this.now() - copy.at <= this.limits.maxAgeMs) return { value: copy.value, at: copy.at };
    } catch { /* @silent-fallback-ok — a broken copy is removed below and fetched again */ }
    this.removeFile(name);
    return null;
  }

  /** When the copy was taken; null = none. Reads no file. */
  takenAt(machineId: string, what: What): number | null {
    const name = fileOf(machineId, what);
    return name ? this.files.get(name)?.at ?? null : null;
  }

  /** Taken before a machine is asked. */
  ticket(): number { return ++this.tickets; }

  private tooLate(machineId: string, name: string, ticket: number): boolean {
    return ticket < Math.max(this.since.get(name) ?? 0, this.since.get(machineId) ?? 0);
  }

  /** Rows remembered elsewhere before this time are void too; 0 = it never said so. */
  goneAt(machineId: string, what: What): number {
    return Math.max(this.gone.get(fileOf(machineId, what) ?? '')?.at ?? 0, this.gone.get(machineId)?.at ?? 0);
  }

  /** The machine said so after this ticket was taken: rows that were asked for with it are not shown any more. */
  isVoid(machineId: string, what: What, ticket: number): boolean {
    return ticket < Math.max(this.gone.get(fileOf(machineId, what) ?? '')?.ticket ?? 0, this.gone.get(machineId)?.ticket ?? 0);
  }

  put(machineId: string, what: What, value: unknown, ticket = this.ticket()): void {
    const name = fileOf(machineId, what);
    if (!name || this.tooLate(machineId, name, ticket)) return;
    this.since.set(name, ticket);
    const at = this.now(), page = JSON.stringify(value), sha = crypto.createHash('sha256').update(page).digest('hex');
    const held = this.files.get(name);
    if (held?.sha === sha && at - held.at < SAME_AGAIN_MS) return;
    const text = `{"at":${at},"value":${page}}`, bytes = Buffer.byteLength(text);
    if (bytes > this.limits.maxBytes) return;
    try {
      fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
      fs.chmodSync(this.dir, 0o700);
      const file = path.join(this.dir, name);
      fs.writeFileSync(file + TMP, text, { mode: 0o600, flag: 'wx' });
      fs.renameSync(file + TMP, file);
      this.files.set(name, { bytes, at, sha });
      fs.utimesSync(file, at / 1000, at / 1000);
      this.trim();
    } catch { this.removeFile(name + TMP); /* @silent-fallback-ok — no copy this time; the reader already has the answer */ }
  }

  /** It holds nothing there any more, or refuses. With a `ticket` an answer to an older question removes nothing newer: false. */
  remove(machineId: string, what: What, ticket?: number): boolean {
    const name = fileOf(machineId, what);
    if (!name) return true;
    if (ticket !== undefined && this.tooLate(machineId, name, ticket)) return false;
    this.since.set(name, this.ticket()); // questions still on their way are older than this answer
    this.gone.set(name, { at: this.now(), ticket: this.tickets });
    if (this.files.has(name)) this.removeFile(name);
    return true;
  }

  /** A machine that left the pool, or that this one may not ask any more, leaves nothing here. */
  forget(machineId: string): void {
    this.since.set(machineId, this.ticket());
    this.gone.set(machineId, { at: this.now(), ticket: this.tickets });
    for (const name of [...this.files.keys()]) if (NAME.exec(name)?.[1] === machineId) this.removeFile(name);
  }

  machines(): string[] { return [...new Set([...this.files.keys()].map((name) => NAME.exec(name)![1]))]; }

  private trim(): void {
    const oldest = [...this.files].sort((a, b) => a[1].at - b[1].at);
    let bytes = oldest.reduce((sum, [, f]) => sum + f.bytes, 0);
    for (const [name, f] of oldest) {
      if (this.files.size <= this.limits.maxFiles && bytes <= this.limits.maxBytes && this.now() - f.at <= this.limits.maxAgeMs) break;
      this.removeFile(name);
      bytes -= f.bytes;
    }
  }

  private removeFile(name: string): void {
    this.files.delete(name);
    const file = path.join(this.dir, name);
    try { SafeFsExecutor.safeRmSync(file, { force: true, operation: 'ConversationPageCopies.remove' }); } catch {
      // A file that stays would be a copy again after a restart: at least its content goes.
      try { fs.truncateSync(file); } catch { /* @silent-fallback-ok — not served by this run; the age limit ends it */ }
    }
  }
}

const fileOf = (machineId: string, what: What): string | null => MACHINE.test(machineId) && (what === 'list' || (Number.isSafeInteger(what) && what > 0)) ? `${machineId}.${what}.json` : null;

/** Only a machine that may lead answers for the others: any other keeps no copies, and its old ones go. */
export function openChatCopies(dir: string, mayLead: boolean): ConversationPageCopies | null {
  const copies = new ConversationPageCopies(dir);
  if (mayLead) return copies;
  for (const id of copies.machines()) copies.forget(id);
  return null;
}
