/**
 * MenuHeldMessages: a message for a session whose screen shows an open menu waits here until the menu is gone.
 *
 * Typed into a menu, a message is lost, and its Enter answers a question nobody meant to answer. The list stands
 * BESIDE the pane's write queue on purpose: a message waiting inside the queue would also hold back the key of the
 * person who wants to answer the menu. It is kept in a file, so a server restart loses nothing; a crash right after
 * typing can bring one message twice, never none. No time limit: a menu may wait for a person for hours.
 */
import fs from 'node:fs';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import type { LiteralSendSourceTag } from './tmuxLiteralSend.js';
import type { TelegramInboundIdentity } from './TelegramInboundHandoff.js';

const LOOK_EVERY_MS = 2_000;
/** After a refusal before typing: each try writes a log line, and the reason rarely ends within seconds. */
const AFTER_REFUSAL_MS = 30_000;
/** Claude Code closes its own permission question after two minutes; a menu older than this waits for somebody. */
const TELL_AFTER_MS = 3 * 60_000;

export interface HeldMessage {
  tmuxSession: string;
  /** What the pane was when the message was accepted: a later session of the same name must not get it. */
  incarnation: string | null;
  tmuxId: string | null;
  text: string;
  conversationId?: string;
  telegramInbound?: TelegramInboundIdentity;
  source?: LiteralSendSourceTag;
  heldAt: number;
}

export interface HeldCallbacks { onHandedOff?: () => void; onSubmitted?: () => void }

/** `state` tells an observer how it ended; the message itself is only in `message`. */
export interface HeldTicket { message: HeldMessage; callbacks: HeldCallbacks; state: 'waiting' | 'typed' | 'failed' }

export interface MenuHeldDeps {
  file: string;
  menuOpen(tmuxSession: string): boolean;
  /** Is the pane still the session the message was accepted for? `unknown`: tmux gave no answer, which proves nothing. */
  paneOf(message: HeldMessage): 'same' | 'replaced' | 'unknown';
  /** `later` and `refused`: nothing was typed, the message stays. `refused` is tried again after a longer pause. */
  type(message: HeldMessage, callbacks: HeldCallbacks): 'typed' | 'later' | 'refused' | 'failed';
  lost(tmuxSession: string, why: string): void;
  /** Once per open menu that nobody answered. It names the session, never a word of the screen or the message. */
  menuStaysOpen(tmuxSession: string): void;
}

export class MenuHeldMessages {
  private tickets: HeldTicket[] | undefined;
  private readonly told = new Set<string>();
  private readonly notBefore = new Map<string, number>();
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(private readonly deps: MenuHeldDeps) {}

  waitsFor(tmuxSession: string): boolean {
    return this.load().some((t) => t.message.tmuxSession === tmuxSession);
  }

  /** The pane refused the oldest message although no menu was open; it has not been tried again since. */
  refusedLast(tmuxSession: string): boolean {
    return this.waitsFor(tmuxSession) && this.notBefore.has(tmuxSession);
  }

  /** Takes the message, or answers null when it could not be written down: then its sender keeps it. */
  hold(message: HeldMessage, callbacks: HeldCallbacks = {}): HeldTicket | null {
    const ticket: HeldTicket = { message, callbacks, state: 'waiting' };
    const before = this.load();
    this.tickets = [...before, ticket];
    if (!this.save()) { this.tickets = before; return null; }
    if (!before.some((t) => t.message.tmuxSession === message.tmuxSession)) {
      console.log(`[MenuHeldMessages] ${message.tmuxSession} shows an open menu: messages for it wait until it is closed`);
    }
    this.start();
    return ticket;
  }

  /** Looks again as long as something waits; called at boot for what the last server process left. */
  start(): void {
    if (this.timer || this.load().length === 0) return;
    this.timer = setInterval(() => this.look(), LOOK_EVERY_MS);
    this.timer.unref?.();
  }

  /** One look: per session the oldest message goes in once its menu is gone; the next one follows with the next look. */
  look(now = Date.now()): void {
    const oldest = new Map<string, HeldTicket>();
    for (const ticket of this.load()) if (!oldest.has(ticket.message.tmuxSession)) oldest.set(ticket.message.tmuxSession, ticket);
    for (const [name, ticket] of oldest) {
      try { this.lookAt(name, ticket, now); } catch (err) {
        // @silent-fallback-ok: the message stays in the list and the next look tries again
        console.error(`[MenuHeldMessages] look at ${name} failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (this.load().length === 0 && this.timer) { clearInterval(this.timer); this.timer = undefined; }
  }

  private lookAt(name: string, ticket: HeldTicket, now: number): void {
    const paneNow = this.deps.paneOf(ticket.message);
    if (paneNow === 'unknown') return;
    if (paneNow === 'replaced') {
      this.notBefore.delete(name);
      this.finish(ticket, 'failed');
      this.deps.lost(name, 'the session ended or was replaced while an open menu held the message back');
      return;
    }
    if (this.deps.menuOpen(name)) {
      if (!this.told.has(name) && now - ticket.message.heldAt >= TELL_AFTER_MS) { this.told.add(name); this.deps.menuStaysOpen(name); }
      return;
    }
    this.told.delete(name);
    if (now < (this.notBefore.get(name) ?? 0)) return;
    this.notBefore.delete(name);
    const outcome = this.deps.type(ticket.message, ticket.callbacks);
    if (outcome === 'refused') this.notBefore.set(name, now + AFTER_REFUSAL_MS);
    if (outcome === 'later' || outcome === 'refused') return;
    this.finish(ticket, outcome);
    if (outcome === 'failed') this.deps.lost(name, 'the write failed after the menu was closed');
  }

  private finish(ticket: HeldTicket, state: 'typed' | 'failed'): void {
    ticket.state = state;
    this.tickets = this.load().filter((t) => t !== ticket);
    this.save();
  }

  private load(): HeldTicket[] {
    if (this.tickets) return this.tickets;
    let kept: HeldMessage[] = [];
    try {
      const read: unknown = JSON.parse(fs.readFileSync(this.deps.file, 'utf-8'));
      if (Array.isArray(read)) kept = read.filter((m) => typeof m?.tmuxSession === 'string' && typeof m.text === 'string');
    } catch (err) {
      // @silent-fallback-ok: no file means nothing waits; any other failure is reported as a loss
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') this.deps.lost('unknown', 'the list of held messages could not be read');
    }
    return (this.tickets = kept.map((message) => ({ message, callbacks: {}, state: 'waiting' })));
  }

  private save(): boolean {
    try {
      const messages = (this.tickets ?? []).map((t) => t.message);
      if (messages.length > 0) SafeFsExecutor.atomicWriteFileSync(this.deps.file, JSON.stringify(messages), { operation: 'MenuHeldMessages.save', mode: 0o600 });
      else if (fs.existsSync(this.deps.file)) SafeFsExecutor.safeUnlinkSync(this.deps.file, { operation: 'MenuHeldMessages.clear' });
      return true;
    } catch (err) {
      // @silent-fallback-ok: `false` makes hold() refuse, so the sender keeps the message
      console.error(`[MenuHeldMessages] the list could not be saved: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  }
}
