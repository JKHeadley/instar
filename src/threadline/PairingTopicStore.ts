/**
 * Which Telegram topic each pairing invite belongs to (docs/specs/a2a-pairing-invite-link.md §11.8).
 *
 * Pairing notices go to the topic where the invite was made (inviter) or forwarded (recipient), not
 * to the Lifeline topic. The record must survive a restart, because an invite can be accepted an hour
 * after it was made. One JSON file, mode 0600, `<stateDir>/threadline/pairing-topics.json`. It holds
 * the invite id, the topic id, the role, expiry, optional owner message number and the owner's own-agent
 * tap: never the invite text or its secret.
 * Entries are dropped 48 hours after their invite expires.
 *
 * Machine-local by design: the invite store it annotates is machine-local too (standalone spec D11).
 * A file that cannot be read or parsed starts empty (notices then fall back to Lifeline) and is
 * reported; it is never a reason to refuse a pairing step.
 */

import fs from 'node:fs';
import path from 'node:path';

export const PAIRING_TOPICS_FILE = 'pairing-topics.json';
const RETAIN_AFTER_EXPIRY_MS = 48 * 60 * 60_000;
const MAX_ENTRIES = 500;

export interface PairingTopicEntry {
  iid: string;
  topicId: number;
  role: 'inviter' | 'recipient';
  exp: string;
  at: string;
  inboundMessageId?: string;
  /** Inviter: the Telegram id of the owner who tapped "It's one of my agents" (§11.6). No secret, no button code. */
  ownAgentBy?: number;
}

export class PairingTopicStore {
  private readonly file: string;
  private entries = new Map<string, PairingTopicEntry>();

  constructor(
    stateDir: string,
    private readonly now: () => number = () => Date.now(),
    private readonly report: (problem: string) => void = (p) => console.warn(`[pairing-topics] ${p}`),
  ) {
    this.file = path.join(stateDir, 'threadline', PAIRING_TOPICS_FILE);
    this.load();
  }

  private load(): void {
    let raw: string;
    try { raw = fs.readFileSync(this.file, 'utf-8'); } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') this.report(`could not read ${this.file}: ${err instanceof Error ? err.message : String(err)}; notices use the Lifeline topic until it can be read`);
      return;
    }
    try {
      const j = JSON.parse(raw) as { entries?: PairingTopicEntry[] };
      for (const e of j.entries ?? []) {
        if (e && /^[0-9a-f]{32}$/.test(String(e.iid)) && Number.isSafeInteger(e.topicId)) this.entries.set(e.iid, e);
      }
    } catch (err) {
      this.report(`${this.file} is not valid JSON (${err instanceof Error ? err.message : String(err)}); starting empty, notices use the Lifeline topic`);
    }
  }

  private save(): boolean {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ entries: [...this.entries.values()] }, null, 2), { mode: 0o600 });
      fs.chmodSync(tmp, 0o600);
      fs.renameSync(tmp, this.file);
      return true;
    } catch (err) {
      this.report(`could not save ${this.file}: ${err instanceof Error ? err.message : String(err)}; the topic is kept in memory until a restart`);
      return false;
    }
  }

  private prune(): void {
    const now = this.now();
    for (const [iid, e] of this.entries) {
      const exp = Date.parse(e.exp);
      if (Number.isFinite(exp) && now - exp > RETAIN_AFTER_EXPIRY_MS) this.entries.delete(iid);
    }
    while (this.entries.size > MAX_ENTRIES) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }

  set(iid: string, topicId: number, role: 'inviter' | 'recipient', exp: string, messageId?: number): void {
    const id = String(iid).toLowerCase();
    if (!/^[0-9a-f]{32}$/.test(id) || !Number.isSafeInteger(topicId)) return;
    const inboundMessageId = role === 'recipient' && messageId !== undefined && Number.isSafeInteger(messageId) && messageId > 0
      ? String(messageId) : undefined;
    const prev = this.entries.get(id);
    if (prev && prev.topicId === topicId && prev.role === role && prev.inboundMessageId === inboundMessageId) return;
    this.entries.delete(id);
    const ownAgentBy = prev?.role === 'inviter' && role === 'inviter' && prev.exp === exp ? prev.ownAgentBy : undefined;
    this.entries.set(id, { iid: id, topicId, role, exp, inboundMessageId, ownAgentBy, at: new Date(this.now()).toISOString() });
    this.prune();
    this.save();
  }

  /** A later notice belongs to the owner's exact invitation in this topic. Older records have no anchor. */
  outcomeAnchor(iid: string, topicId: number): string | undefined {
    const entry = this.entries.get(iid.toLowerCase());
    const id = entry?.inboundMessageId;
    return entry?.role === 'recipient' && entry.topicId === topicId && typeof id === 'string' && /^[1-9]\d{0,15}$/.test(id)
      && Number.isSafeInteger(Number(id)) ? id : undefined;
  }

  /** Keep the owner's own-agent tap beside this agent's own invite. False when it is not on disk. */
  keepOwnAgentTap(iid: string, ownerUserId: number): boolean {
    const entry = this.entries.get(String(iid).toLowerCase());
    if (entry?.role !== 'inviter' || !Number.isSafeInteger(ownerUserId) || ownerUserId <= 0) return false;
    entry.ownAgentBy = ownerUserId;
    if (this.save()) return true;
    delete entry.ownAgentBy;
    return false;
  }

  /** The kept own-agent taps. The caller checks each against the invite store and today's owner. */
  ownAgentTaps(): Array<{ iid: string; exp: string; by: number }> {
    return [...this.entries.values()].flatMap((e) => (e.role === 'inviter' && Number.isSafeInteger(e.ownAgentBy)
      ? [{ iid: e.iid, exp: e.exp, by: e.ownAgentBy as number }] : []));
  }

  get(iid: string): number | undefined {
    return this.entries.get(String(iid).toLowerCase())?.topicId;
  }
}
