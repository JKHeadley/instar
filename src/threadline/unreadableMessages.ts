/**
 * Messages we could not open, counted by sender and reason, in memory since the start.
 *
 * We answer nothing: when a message cannot be opened, nothing proves who sent it, and it may
 * itself be a receipt. Sender and id are therefore what the relay said, not proven.
 */
export type UnreadableReason = 'no-keys' | 'cannot-open';

export interface UnreadableSender {
  from: string;
  count: number;
  reasons: Partial<Record<UnreadableReason, number>>;
  lastReason: UnreadableReason;
  lastAt: string;
  lastMessageId: string | null;
}

const MAX_SENDERS = 64;
const plain = (v: unknown, max: number): string => String(v ?? '').replace(/[^\x20-\x7e]/g, '?').slice(0, max);

export function createUnreadableLog(now: () => number = Date.now) {
  const since = new Date(now()).toISOString();
  const senders = new Map<string, UnreadableSender>();
  return {
    record(envelope: { from?: unknown; messageId?: unknown }, reason: UnreadableReason): UnreadableSender {
      const from = plain(envelope.from, 64) || 'unknown';
      const old = senders.get(from);
      const row: UnreadableSender = {
        from,
        count: (old?.count ?? 0) + 1,
        reasons: { ...old?.reasons, [reason]: (old?.reasons[reason] ?? 0) + 1 },
        lastReason: reason,
        lastAt: new Date(now()).toISOString(),
        lastMessageId: envelope.messageId ? plain(envelope.messageId, 128) : null,
      };
      senders.delete(from); // newest last, so the first one is the one heard longest ago
      senders.set(from, row);
      if (senders.size > MAX_SENDERS) senders.delete(senders.keys().next().value!);
      return row;
    },
    snapshot: () => ({ since, sendersAreUnproven: true as const, senders: [...senders.values()].reverse() }),
  };
}

/** One per process (one relay client per server), shown in the signed-in /health. */
export const unreadableMessages = createUnreadableLog();
