/**
 * Owner release: a saved sign-in that belongs to the owner alone leaves the vault only on the owner's own word.
 *
 * An entry carries a mark (`owner_only.<account>.<part>.<entry path>`: true) beside the saved entries. The helper
 * `secret-get.mjs` asks this machine's server before it hands a marked value out, and names the message in which the
 * owner allowed it. The machine that holds the lease decides, from its OWN record of the conversation: a message of the
 * owner, written by a person, not forwarded, at most 24 hours old. One message opens one account for one purpose of one
 * session, each part of the sign-in once. The use is written down first; the value is never part of any of this.
 *
 * Whether the message fits the purpose is for the asking session to judge. A program that opens the vault by itself, and
 * the server's own reads, do not come through here.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { ConfirmedOwnerMessage } from './ownerReleaseMessage.js';

export const OWNER_MESSAGE_MAX_AGE_MS = 24 * 60 * 60_000;
const CLOCK_SLACK_MS = 60_000;

export interface OwnerReleaseRequest {
  /** The key path asked for; written down, never compared. */
  entry: string;
  /** Names of one sign-in and of one part of it, from the mark. */
  account: string;
  part: string;
  /** `telegram:<topic>` or `app:<conversation>`. */
  conversation: string;
  message: string;
  purpose: string;
}
export interface OwnerReleaseAsker { session: string; machine: string }
export type OwnerReleaseReason = 'invalid' | 'no-such-message' | 'not-the-owner' | 'too-old' | 'before-this-machine' | 'already-used' | 'record-unavailable' | 'other-machine-unavailable';
export type OwnerReleaseAnswer = { allowed: true } | { allowed: false; reason: OwnerReleaseReason };

interface UseRow extends OwnerReleaseRequest, OwnerReleaseAsker { at: string; allowed: boolean; reason?: string }

export interface OwnerReleaseDeps {
  stateDir: string;
  /** The owner's message as this machine recorded it. */
  readMessage: (conversation: string, message: string) => Promise<ConfirmedOwnerMessage>;
  self: () => string;
  /** The machine that decides: this one, another one, or nobody known. */
  holder: () => string | null;
  /** Since when this machine decides. Uses before that stand in another machine's record. Null: it always did. */
  decidesSinceMs: () => number | null;
  askHolder: ((machineId: string, request: OwnerReleaseRequest, session: string) => Promise<unknown>) | null;
  now?: () => number;
}

const NAME = /^[A-Za-z0-9_-]{1,64}$/;
const ENTRY = /^[A-Za-z0-9_.[\]-]{1,200}$/;
const CONVERSATION = /^(?:telegram:\d{1,20}|app:[A-Za-z0-9_-]{1,120})$/;
const MESSAGE = /^[A-Za-z0-9_:-]{1,160}$/;

export function parseOwnerRelease(raw: unknown): OwnerReleaseRequest | null {
  const r = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const text = (key: string, shape: RegExp) => { const v = r[key]; return typeof v === 'string' && shape.test(v) ? v : null; };
  const entry = text('entry', ENTRY), account = text('account', NAME), part = text('part', NAME);
  const conversation = text('conversation', CONVERSATION), message = text('message', MESSAGE);
  const purpose = typeof r.purpose === 'string' ? r.purpose.replace(/\s+/g, ' ').trim() : '';
  if (!entry || !account || !part || !conversation || !message || purpose.length < 8 || purpose.length > 300) return null;
  return { entry, account, part, conversation, message, purpose };
}

export class OwnerRelease {
  constructor(private readonly deps: OwnerReleaseDeps) {}

  private get file(): string { return path.join(this.deps.stateDir, 'state', 'owner-releases.jsonl'); }
  private now(): number { return this.deps.now?.() ?? Date.now(); }

  /** A session of this machine asks. The session name is proven by the caller. */
  async ask(raw: unknown, session: string): Promise<OwnerReleaseAnswer> {
    const request = parseOwnerRelease(raw);
    if (!request) return { allowed: false, reason: 'invalid' };
    const holder = this.deps.holder();
    if (holder === this.deps.self()) return this.decide(request, { session, machine: this.deps.self() });
    if (!holder || !this.deps.askHolder) return { allowed: false, reason: 'other-machine-unavailable' };
    try {
      const answer = await this.deps.askHolder(holder, request, session) as Partial<{ allowed: boolean; reason: OwnerReleaseReason }> | undefined;
      if (answer?.allowed === true) return { allowed: true };
      return { allowed: false, reason: typeof answer?.reason === 'string' ? answer.reason : 'other-machine-unavailable' };
    } catch {
      return { allowed: false, reason: 'other-machine-unavailable' }; // @silent-fallback-ok: no answer keeps the entry closed, and the asker is told
    }
  }

  /** Decide here. For another machine's session, `asker.machine` is the verified sender of the signed command. */
  async decide(raw: unknown, asker: OwnerReleaseAsker): Promise<OwnerReleaseAnswer> {
    const request = parseOwnerRelease(raw);
    if (!request || !asker.session || !asker.machine) return { allowed: false, reason: 'invalid' };
    if (this.deps.holder() !== this.deps.self()) return { allowed: false, reason: 'other-machine-unavailable' };
    let found: ConfirmedOwnerMessage;
    try { found = await this.deps.readMessage(request.conversation, request.message); }
    catch { return this.refuse(request, asker, 'record-unavailable'); } // @silent-fallback-ok: an unreadable record keeps the entry closed, and the asker is told
    if (!found.ok) return this.refuse(request, asker, found.reason);
    const now = this.now();
    if (!Number.isFinite(found.atMs) || found.atMs > now + CLOCK_SLACK_MS || now - found.atMs > OWNER_MESSAGE_MAX_AGE_MS) return this.refuse(request, asker, 'too-old');
    // Everything below runs without a pause, so two asks cannot both find the message unused.
    if (this.deps.holder() !== this.deps.self()) return { allowed: false, reason: 'other-machine-unavailable' };
    const since = this.deps.decidesSinceMs();
    if (since !== null && found.atMs < since) return this.refuse(request, asker, 'before-this-machine');
    const uses = this.uses();
    if (!uses) return { allowed: false, reason: 'record-unavailable' };
    const same = uses.filter(u => u.allowed && u.conversation === request.conversation && u.message === request.message);
    if (same.some(u => u.account !== request.account || u.purpose !== request.purpose || u.session !== asker.session
      || u.machine !== asker.machine || u.part === request.part)) return this.refuse(request, asker, 'already-used');
    return this.write({ at: new Date(now).toISOString(), ...request, ...asker, allowed: true }) ? { allowed: true } : { allowed: false, reason: 'record-unavailable' };
  }

  private refuse(request: OwnerReleaseRequest, asker: OwnerReleaseAsker, reason: OwnerReleaseReason): OwnerReleaseAnswer {
    this.write({ at: new Date(this.now()).toISOString(), ...request, ...asker, allowed: false, reason });
    return { allowed: false, reason };
  }

  /** Every use so far; null when the record exists and cannot be read. */
  private uses(): UseRow[] | null {
    let text: string;
    try { text = fs.readFileSync(this.file, 'utf-8'); }
    catch (error) { return (error as NodeJS.ErrnoException).code === 'ENOENT' ? [] : null; } // @silent-fallback-ok: an unreadable record keeps the entry closed, and the asker is told
    return text.split('\n').flatMap((line) => {
      // A half-written line belongs to a use that was never allowed: the answer waits for the whole line.
      try { return line ? [JSON.parse(line) as UseRow] : []; } catch { return []; } // @silent-fallback-ok: see the line above
    });
  }

  private write(row: UseRow): boolean {
    let fd: number | null = null;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fd = fs.openSync(this.file, 'a', 0o600);
      fs.writeSync(fd, '\n' + JSON.stringify(row) + '\n'); // the first break ends a line that a crash cut off
      fs.fsyncSync(fd);
      return true;
    } catch {
      return false; // @silent-fallback-ok: a use that cannot be written down is not allowed, and the asker is told
    } finally {
      if (fd !== null) fs.closeSync(fd);
    }
  }
}
