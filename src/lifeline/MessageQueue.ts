/**
 * Message Queue — buffers Telegram messages when the server is down.
 *
 * Messages are persisted to disk so they survive lifeline restarts.
 * When the server comes back, queued messages are replayed in order.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { QueueReason } from './queueDeliveryNotice.js';
import { INVITE_PREFIX } from '../threadline/PairingInvite.js';
import { isEphemeralCredentialCommand } from './ephemeralCredentialCommand.js';
import { maskInbound } from '../messaging/inboundCredentialMask.js';
import { credentialScrubEnabledReader } from '../core/outputCredentialScrub.js';

export interface QueuedMessage {
  id: string;
  topicId: number;
  text: string;
  fromUserId: number;
  fromUsername?: string;
  fromFirstName: string;
  timestamp: string;
  /** Original Telegram coordinates and anti-spoof markers, retained for stop admission. */
  stopOrigin?: {
    chatId: number;
    chatType?: string;
    forwarded: boolean;
    viaBot: boolean;
    senderIsBot: boolean;
    senderChatId?: number;
  };
  /** The message this one answers, with the start of its text when it was one of ours. Missing in older entries. */
  replyTo?: { messageId: number; text?: string };
  /** Not a message: Telegram's notice that `fromUserId` made this topic, waiting for a server that takes it. */
  topicCreated?: { name: string };
  /** Why the initial delivery was queued. Missing means a legacy queue entry. */
  queueReason?: QueueReason;
  voiceFile?: string;
  albumId?: string;
  photoPath?: string;
  documentPath?: string;
  documentName?: string;
  /**
   * Strikes from genuine HTTP-400 rejections (message-specific / "poison").
   * Named `replayFailures` for on-disk back-compat with queues written before
   * the transient/poison split (2026-06-06); semantically the poison counter.
   */
  replayFailures?: number;
  /** Strikes from transient capacity/availability failures (timeout/5xx/down). */
  transientReplayFailures?: number;
  /**
   * SEC-164 §3.5: the kinds of key removed before this entry was written, never the values. Set only
   * when a key was removed, so the server can send the team-member notice when it delivers it.
   */
  credentialRemovedKinds?: string[];
}

export function queuedMessageIdentity(message: QueuedMessage): string {
  return message.stopOrigin ? `${message.stopOrigin.chatId}:${message.id}` : message.id;
}

/** Max delivered-ids remembered (bounded so the guard can't grow without limit). */
const MAX_DELIVERED_IDS = 2000;

export class MessageQueue {
  private queuePath: string;
  private queue: QueuedMessage[] = [];
  /**
   * Bounded FIFO set of ids already delivered (or deliberately dropped) in this
   * process. enqueue() consults it so a message that was already delivered can't
   * be re-queued and retried — the 2026-06-07 "stale already-delivered copies
   * kept getting retried, pushing the server into a restart loop" bug. Insertion
   * order = eviction order (oldest dropped first past the cap).
   */
  private deliveredIds = new Set<string>();

  /** Read fresh for every queued message: the lifeline loads its settings only once at start. */
  private readonly credentialScrubOn: () => boolean;

  constructor(stateDir: string, opts?: { credentialScrubEnabled?: () => boolean }) {
    this.queuePath = path.join(stateDir, 'lifeline-queue.json');
    this.credentialScrubOn = opts?.credentialScrubEnabled ?? credentialScrubEnabledReader(path.join(stateDir, '..'));
    this.load();
  }

  /**
   * Add a message to the queue. Idempotent on `id`:
   *  - skips a message whose id is already queued (no duplicate copies to retry), and
   *  - skips a message whose id was already delivered/dropped this process (the
   *    replay-of-already-delivered loop).
   * Returns true only after a durable write. Keep unsaved entries in memory for replay.
   */
  enqueue(msg: QueuedMessage): boolean {
    // A pairing invite carries a one-time secret: it is never written to disk here
    // (docs/specs/a2a-pairing-invite-link.md §6.1). The sender forwards it again later.
    if (typeof msg.text === 'string' && (msg.text.includes(INVITE_PREFIX)
      || isEphemeralCredentialCommand(msg.text))) return false;
    const identity = queuedMessageIdentity(msg);
    if (this.deliveredIds.has(identity)) return false;       // already handled — never re-queue
    if (this.queue.some(m => queuedMessageIdentity(m) === identity)) return false; // already queued — no duplicate copy
    // SEC-164 §3.5 (the lifeline rule): the raw text never reaches the queue file. The entry holds
    // exactly the text the server would have written, plus the kinds removed so the notice can follow.
    let enabled = false;
    try { enabled = this.credentialScrubOn(); } catch { enabled = false; } // @silent-fallback-ok — unreadable switch is off, as before
    if (enabled && typeof msg.text === 'string' && msg.text) {
      const r = maskInbound(msg.text, { enabled });
      if (r.outcome === 'masked' || r.outcome === 'fallback') {
        msg = { ...msg, text: r.text, credentialRemovedKinds: [...new Set([...(msg.credentialRemovedKinds ?? []), ...r.kinds])] };
      }
    }
    if (msg.replyTo?.text) {
      const { messageId, text } = msg.replyTo; // our own message can carry an invite too: then only its number stays
      msg = { ...msg, replyTo: { messageId, ...(text.includes(INVITE_PREFIX) ? {} : { text: enabled ? maskInbound(text, { enabled }).text : text }) } };
    }
    this.queue.push(msg);
    return this.save();
  }

  /**
   * Record that a message id was delivered (or deliberately dropped) so a later
   * redelivery of the SAME id is recognized and not re-queued. Also removes it
   * from the queue. Use this on the replay success/drop path instead of bare
   * remove() so the dedup guard is fed.
   */
  markDelivered(id: string): void {
    this.remember(id);
    this.remove(id);
  }

  private remember(id: string): void {
    if (this.deliveredIds.has(id)) return;
    this.deliveredIds.add(id);
    if (this.deliveredIds.size > MAX_DELIVERED_IDS) {
      // Evict oldest (Set preserves insertion order).
      const oldest = this.deliveredIds.values().next().value;
      if (oldest !== undefined) this.deliveredIds.delete(oldest);
    }
  }

  /**
   * Get all queued messages and clear the queue.
   */
  drain(): QueuedMessage[] {
    const messages = [...this.queue];
    this.queue = [];
    this.save();
    return messages;
  }

  /**
   * Peek at the queue without draining.
   */
  peek(): QueuedMessage[] {
    return [...this.queue];
  }

  /**
   * Remove a single message by id and persist. Used by durable replay: a
   * message is removed from the persisted queue ONLY after it has been
   * delivered or deliberately dropped — so a process exit mid-replay can never
   * lose an undelivered message (the 2026-06-06 topic-21487 untracked-loss bug,
   * where drain() emptied the disk queue before delivery confirmed).
   * Returns true if a message was removed.
   */
  remove(id: string): boolean {
    const before = this.queue.length;
    this.queue = this.queue.filter(m => queuedMessageIdentity(m) !== id);
    if (this.queue.length !== before) {
      this.save();
      return true;
    }
    return false;
  }

  /**
   * Patch the replay-strike counters of a queued message in place and persist.
   * Leaves the message ON DISK (durable) — used when a forward fails and the
   * message must be retried on the next replay tick. No-op if the id is gone.
   */
  updateReplayCounters(
    id: string,
    counters: { replayFailures: number; transientReplayFailures: number },
  ): void {
    const msg = this.queue.find(m => queuedMessageIdentity(m) === id);
    if (!msg) return;
    msg.replayFailures = counters.replayFailures;
    msg.transientReplayFailures = counters.transientReplayFailures;
    this.save();
  }

  get length(): number {
    return this.queue.length;
  }

  /** How many messages of people wait; a topic's creation notice is none. */
  get messageCount(): number {
    return this.queue.filter(m => !m.topicCreated).length;
  }

  private load(): void {
    try {
      if (fs.existsSync(this.queuePath)) {
        const data = JSON.parse(fs.readFileSync(this.queuePath, 'utf-8'));
        this.queue = Array.isArray(data) ? data.filter((row: QueuedMessage) =>
          typeof row?.text !== 'string' || !isEphemeralCredentialCommand(row.text)) : [];
        if (Array.isArray(data) && this.queue.length !== data.length) this.save();
      }
    } catch {
      this.queue = [];
    }
  }

  private save(): boolean {
    try {
      const tmpPath = `${this.queuePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.queue, null, 2));
      fs.renameSync(tmpPath, this.queuePath);
      return true;
    } catch (err) {
      // @silent-fallback-ok — logged here; the caller gets false and then makes no promise to the person.
      console.error(`[MessageQueue] Failed to save: ${err}`);
      return false;
    }
  }
}
