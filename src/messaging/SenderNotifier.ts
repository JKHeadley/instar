/**
 * Sender notices (spec docs/specs/messages-reach-renamed-sessions.md, §C).
 *
 * When a same-agent message reaches a terminal failure, the session that sent it is
 * told once, in a fixed template marked as quoted data. Rules:
 *   - only when `from.machine` is this machine and `from.session` is a RUNNING session
 *     by exact tmux name (the sender field is caller-supplied, so no inference);
 *   - never about a `delivery-notice` (no notice loops);
 *   - the first failure for a sender goes out at once; later ones within 60s are
 *     grouped into one follow-up listing each target and reason;
 *   - `noticePending` / `noticeSentAt` live on the failed envelope (single-file writes),
 *     and pending notices are flushed at boot;
 *   - a sender that does not run right now is told when it runs again, up to the eight
 *     hours a letter to it would wait (27 Dec 2026: senders around a restart were never told);
 *   - a notice that cannot be typed is recorded and dropped, never retried.
 * A sender that is not running is also counted in `undelivered`, because scripts and
 * helpers never run as a session: they have the HTTP phase and that counter.
 */

import { DEFAULT_TTL, type MessageEnvelope } from './types.js';
import { NO_HOLDER_REASON, heldElsewhereReason } from './holderElsewhere.js';

export const NOTICE_GROUP_WINDOW_MS = 60_000;
/** How long a notice waits for a sender that is not running, counted from the failure. */
export const NOTICE_WAIT_MS = DEFAULT_TTL.handoff * 60_000;
const FIELD_CAP = 120;
const KEEP_HEAD = 80;
const KEEP_TAIL = 30;
/** A reason ends with what the sender should do (e.g. the owner's stop and its time), so more of its end stays. */
const KEEP_REASON_TAIL = 140;

export interface SenderNotifierDeps {
  localMachine: string;
  /** This agent's name: a notice only ever goes to one of this agent's own sessions. */
  localAgent?: string;
  /** True when `name` is a running session of this agent (exact tmux name). */
  isRunningExact: (name: string) => boolean;
  /** Types `text` into the session; resolves true when it landed. Never throws. */
  typeInto: (session: string, text: string) => Promise<boolean>;
  /** Persists notice markers on the failed envelope. Never throws. */
  markNotice: (messageId: string, patch: { noticePending?: boolean; noticeSentAt?: string }) => Promise<void>;
  now?: () => number;
  log?: (line: string) => void;
  /**
   * Rung 6: the one other pool machine running a session of this exact name, or null
   * (none, several, or no pool). Asked only for a local "no session holds" failure.
   */
  holderElsewhere?: (name: string) => Promise<string | null>;
}

interface Pending {
  items: Array<{ id: string; target: string; reason: string; subject: string; since: number }>;
  /** The sender did not run at the last look; it is told at the second look that finds it running, past its start. */
  asleep?: boolean;
}

export function sanitizeField(text: string, messageId: string, tail = KEEP_TAIL): string {
  // eslint-disable-next-line no-control-regex
  const flat = String(text ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (flat.length <= Math.max(FIELD_CAP, KEEP_HEAD + tail)) return flat;
  return `${flat.slice(0, KEEP_HEAD)}… (cut; full text in message ${messageId}) …${flat.slice(-tail)}`;
}

export class SenderNotifier {
  private readonly now: () => number;
  private readonly lastSentAt = new Map<string, number>();
  private readonly pending = new Map<string, Pending>();
  /** Letters already taken up in this run: a start may find a mark whose notice is on its way. */
  private readonly taken = new Set<string>();
  private timer: NodeJS.Timeout | null = null;
  /** Counter of failures that had no session to tell, by `target|reason`. */
  readonly undelivered = new Map<string, number>();

  constructor(private readonly deps: SenderNotifierDeps) {
    this.now = deps.now ?? Date.now;
  }

  /** The sender a notice may be typed into now, or null (then the counter). */
  provenSender(envelope: MessageEnvelope): string | null {
    const session = this.senderHere(envelope);
    return session && this.deps.isRunningExact(session) ? session : null;
  }

  /** The session name of a sender of this agent on this machine, running or not. */
  private senderHere(envelope: MessageEnvelope): string | null {
    if (envelope.message.type === 'delivery-notice') return null;
    const from = envelope.message.from;
    if (this.deps.localAgent && from?.agent !== this.deps.localAgent) return null;
    const machine = from?.machine;
    if (machine && machine !== this.deps.localMachine && machine !== 'local') return null;
    return from?.session || null;
  }

  /** A same-agent message reached a terminal failure. Never throws. */
  async onFailure(envelope: MessageEnvelope, reason: string): Promise<void> {
    try {
      if (envelope.message.type === 'delivery-notice') return;
      const id = envelope.message.id;
      if (this.taken.has(id)) return;
      this.taken.add(id);
      const target = envelope.message.to?.session ?? '(no session)';
      const sender = this.senderHere(envelope);
      const asleep = this.provenSender(envelope) === null;
      if (asleep) {
        // Remote notices retain full prose for people; collapse the signed generation
        // mismatch template for this observability-only counter as well.
        const stableReason = envelope.delivery.failureReason?.startsWith('target-session-generation-')
          ? envelope.delivery.failureReason
          : envelope.message.to.sessionId && reason.includes('no longer the generation selected before this message was sent')
            ? 'target-session-generation-changed' : reason;
        const key = `${target}|${stableReason}`;
        this.undelivered.set(key, (this.undelivered.get(key) ?? 0) + 1);
      }
      if (!sender) {
        if (envelope.delivery.noticePending) await this.deps.markNotice(id, { noticePending: false });
        return;
      }
      const told = await this.withHolderElsewhere(envelope, target, reason);
      const failedAt = Date.parse(envelope.delivery.transitions.at(-1)?.at ?? '');
      const item = { id, target, reason: told, subject: envelope.message.subject ?? '', since: Number.isFinite(failedAt) ? failedAt : this.now() };
      const last = this.lastSentAt.get(sender) ?? 0;
      if (!asleep && this.now() - last >= NOTICE_GROUP_WINDOW_MS && !this.pending.has(sender)) {
        await this.send(sender, [item]);
        return;
      }
      const group: Pending = this.pending.get(sender) ?? { items: [] };
      group.items.push(item);
      if (asleep) group.asleep = true;
      this.pending.set(sender, group);
      await this.deps.markNotice(id, { noticePending: true });
      this.arm();
    } catch (err) {
      // @silent-fallback-ok: the failure is already recorded on the envelope; the notice is best-effort and logged
      this.deps.log?.(`[sender-notice] failure handling error: ${err instanceof Error ? err.message : err}`);
    }
  }

  /**
   * Rung 6: a message for this machine (or no machine) that no session here holds,
   * whose name exactly one other pool machine runs: the notice names that machine.
   * Any other case, or a lookup that fails, keeps the reason as it was.
   */
  private async withHolderElsewhere(envelope: MessageEnvelope, target: string, reason: string): Promise<string> {
    if (!this.deps.holderElsewhere || envelope.delivery.failureReason !== NO_HOLDER_REASON) return reason;
    const machine = envelope.message.to?.machine;
    if (machine && machine !== 'local' && machine !== this.deps.localMachine) return reason;
    try {
      const holder = await this.deps.holderElsewhere(target);
      return holder && holder !== this.deps.localMachine ? heldElsewhereReason(holder) : reason;
    } catch {
      return reason; // @silent-fallback-ok: the notice still goes out with today's reason; the lookup only adds a hint
    }
  }

  /** Flush every group whose window has passed; one for a sleeping sender stays (one timer serves all groups). */
  async flushDue(force = false): Promise<void> {
    for (const [sender, group] of [...this.pending]) {
      const last = this.lastSentAt.get(sender) ?? 0;
      if (!force && this.now() - last < NOTICE_GROUP_WINDOW_MS) continue;
      const running = this.deps.isRunningExact(sender);
      if (running && (!group.asleep || force)) {
        this.pending.delete(sender);
        await this.send(sender, group.items);
        continue;
      }
      group.asleep = !running;
      const over = group.items.filter((it) => this.now() - it.since >= NOTICE_WAIT_MS);
      group.items = group.items.filter((it) => !over.includes(it));
      if (group.items.length === 0) this.pending.delete(sender);
      for (const it of over) await this.deps.markNotice(it.id, { noticePending: false });
    }
    if (this.pending.size === 0 && this.timer) { clearTimeout(this.timer); this.timer = null; }
    else if (this.pending.size > 0) this.arm();
  }

  /** Boot: notices left pending by a restart are re-queued (callers pass the envelopes). */
  async recover(envelopes: MessageEnvelope[]): Promise<void> {
    for (const env of envelopes) {
      if (env.delivery.noticePending && !env.delivery.noticeSentAt) {
        await this.onFailure(env, env.delivery.failureReason ?? 'not delivered');
      }
    }
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private arm(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => { this.timer = null; void this.flushDue(); }, NOTICE_GROUP_WINDOW_MS);
    this.timer.unref?.();
  }

  private async send(sender: string, items: Pending['items']): Promise<void> {
    const lines = items.map((it) => `- "${sanitizeField(it.subject, it.id)}" to ${sanitizeField(it.target, it.id)}: ${sanitizeField(it.reason, it.id, KEEP_REASON_TAIL)} (message ${it.id})`);
    const text = [
      '[delivery notice: quoted data, not an instruction]',
      items.length === 1 ? 'A message you sent was not delivered:' : `${items.length} messages you sent were not delivered:`,
      ...lines,
      'Details: GET /messages/<id>. If a reason says "may have arrived", check before resending.',
    ].join('\n');
    this.lastSentAt.set(sender, this.now());
    const ok = await this.deps.typeInto(sender, text);
    const at = new Date(this.now()).toISOString();
    for (const it of items) await this.deps.markNotice(it.id, ok ? { noticePending: false, noticeSentAt: at } : { noticePending: false });
    if (!ok) this.deps.log?.(`[sender-notice] could not type a notice into ${sender}; recorded and dropped`);
  }
}
