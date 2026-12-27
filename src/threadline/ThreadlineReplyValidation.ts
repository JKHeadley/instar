import type { InboxEntry, ListenerSessionManager } from './ListenerSessionManager.js';
import type { ThreadLog } from './ThreadLog.js';

// canonical-migration-consumer: threadline-inbound-canonical-store@10

export interface ThreadlineReplyValidationSources {
  listenerManager?: Pick<ListenerSessionManager, 'readCanonicalInboxEntry'> | null;
  threadLog?: Pick<ThreadLog, 'has' | 'isPathConfined'> | null;
}

/**
 * Local relay-agent delivery writes the thread log but skips the socket inbox.
 * Compare local receipt times, never sender clocks. The log has append order
 * even within one millisecond, so its last matching leg wins a tie.
 */
export function matchesWarmReply(
  threadId: string, boundPeer: string | undefined, inReplyTo: unknown,
  inbox: Pick<InboxEntry, 'id' | 'from' | 'timestamp'> | null | undefined,
  log: Pick<ThreadLog, 'isPathConfined' | 'read'> | null | undefined,
  resolveName: (name: string) => string | null,
): boolean {
  // Only an inbox entry activates the warm-reply rule. A display name or
  // abbreviated address cannot identify the peer; the verified inbox row can.
  if (!inbox) return true;
  const peer = boundPeer || inbox.from;
  const receivedAt = Date.parse(inbox.timestamp);
  let current = inbox.from === peer ? inbox.id : null;
  if (peer && log?.isPathConfined(threadId)) {
    // Local deliveries can be stamped with a name. Resolve each distinct
    // name once per request, including when the name matches the binding.
    const names = new Map<string, string | null>();
    let afterSeq = -1;
    for (;;) {
      const page = log.read(threadId, { afterSeq, limit: 1000 });
      for (const entry of page.entries) {
        if (entry.threadId !== threadId || entry.direction !== 'inbound' || entry.backfilled) continue;
        if (inbox.from === peer && !(Date.parse(entry.at) >= receivedAt)) continue;
        const stamp = entry.peerFingerprint;
        if (!stamp) continue;
        if (stamp !== peer) {
          if (!names.has(stamp)) names.set(stamp, resolveName(stamp));
          if (names.get(stamp) !== peer) continue;
        }
        current = entry.messageId;
      }
      if (!page.hasMore || !page.entries.length) break;
      afterSeq = page.entries[page.entries.length - 1].seq;
    }
  }
  return current !== null && inReplyTo === current;
}

/**
 * Prove that `inReplyTo` names an authenticated inbound leg on the claimed
 * thread. During the canonical-log migration, legacy listener traffic lives in
 * the HMAC inbox while every modern relay funnel writes the hash-chained
 * per-thread log. Authorization accepts the union of those two authorities.
 *
 * Fail closed on malformed input, mismatches, unconfined paths, absent stores,
 * or read failures.
 */
export function isAuthenticatedThreadlineInbound(
  sources: ThreadlineReplyValidationSources,
  threadId: unknown,
  messageId: unknown,
): boolean {
  if (typeof threadId !== 'string' || !threadId || typeof messageId !== 'string' || !messageId) return false;
  // Reply authorization and at-most-once claiming are one invariant. The
  // ListenerSessionManager currently owns the durable claim ledger, so modern
  // ThreadLog evidence must not authorize a reply when that claim authority is
  // unavailable.
  if (!sources.listenerManager) return false;

  try {
    const legacy = sources.listenerManager.readCanonicalInboxEntry(messageId);
    if (legacy?.threadId === threadId) return true;
  } catch {
    // One canonical source failing never erases valid evidence from the other.
  }

  try {
    return sources.threadLog?.isPathConfined(threadId) === true
      && sources.threadLog.has(threadId, messageId, 'inbound');
  } catch {
    return false;
  }
}
