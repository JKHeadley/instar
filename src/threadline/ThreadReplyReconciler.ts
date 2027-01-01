/** Read metadata, never prose, before an automatic retry or a claim of silence. */
import type { A2ADeliveryEntry, A2ADeliveryTracker } from './A2ADeliveryTracker.js';
import { isValidMessageId, fingerprintOfSenderKey, storedReplyAcknowledgements, type InboundIdLedger } from './InboundIdLedger.js';
import type { ThreadLog, ThreadLogEntry } from './ThreadLog.js';

export type ThreadReplyReading =
  | { kind: 'pending'; reason: 'complete-history' }
  | { kind: 'received'; reason: 'proven-receipt'; at: string }
  | { kind: 'unknown'; reason: 'history-unavailable' | 'history-incomplete' | 'reference-uncertain' }
  | { kind: 'answered'; reason: 'exact-reference'; at: string };

export interface ThreadReplyReconcilerDeps {
  threadLog?: ThreadLog | null;
  inboundLedger?: InboundIdLedger | null | (() => InboundIdLedger | null | undefined);
  tracker: A2ADeliveryTracker;
}

type HistoryLeg = Pick<ThreadLogEntry, 'seq' | 'threadId' | 'messageId' | 'direction' | 'peerFingerprint' | 'backfilled' | 'at'>;

export class ThreadReplyReconciler {
  private sweepHistory: Map<string, { head: string; rows: HistoryLeg[] | null }> | undefined;
  constructor(private readonly deps: ThreadReplyReconcilerDeps) {}
  beginSweep(): void { this.sweepHistory = new Map(); }
  endSweep(): void { this.sweepHistory = undefined; }

  private history(log: ThreadLog, thread: string): HistoryLeg[] | null {
    const before = log.head(thread).headHash;
    const cached = this.sweepHistory?.get(thread);
    if (cached?.head === before) return cached.rows;
    let rows: HistoryLeg[] | null = null;
    if (log.verify(thread).ok) {
      const first = log.read(thread, { limit: 1000 });
      const second = first.hasMore ? log.read(thread, { limit: 1000, afterSeq: first.entries.at(-1)!.seq }) : null;
      if (!second?.hasMore && before === log.head(thread).headHash) rows = [...first.entries, ...(second?.entries ?? [])].map(row => ({ seq: row.seq, threadId: row.threadId, messageId: row.messageId, direction: row.direction, peerFingerprint: row.peerFingerprint, backfilled: row.backfilled, at: row.at }));
    }
    if (this.sweepHistory && !this.sweepHistory.has(thread) && this.sweepHistory.size >= 32) this.sweepHistory.delete(this.sweepHistory.keys().next().value!);
    this.sweepHistory?.set(thread, { head: before, rows });
    return rows;
  }

  read(entry: A2ADeliveryEntry, checkPastReceipt = false): ThreadReplyReading {
    const { threadLog } = this.deps;
    try {
      const current = this.deps.tracker.get(entry.messageId);
      if (!current || current.peerFp !== entry.peerFp || current.threadId !== entry.threadId) return { kind: 'unknown', reason: 'history-unavailable' };
      entry = current;
      // Retry needs only receipt. A missing-answer notice also needs the history AFTER it.
      const receipt = entry.readAt ?? (['queued', 'waiting', 'unacknowledged'].includes(entry.heldState ?? '') ? entry.heldAt : null)
        ?? (entry.state !== 'acked' ? entry.handedOffAt : null);
      if (receipt && !checkPastReceipt) return { kind: 'received', reason: 'proven-receipt', at: receipt };
      const inboundLedger = typeof this.deps.inboundLedger === 'function' ? this.deps.inboundLedger() : this.deps.inboundLedger;
      if (!threadLog || !inboundLedger?.isOperational() || !entry.threadId) return { kind: 'unknown', reason: 'history-unavailable' };
      const thread = entry.threadId;
      const rows = this.history(threadLog, thread);
      if (!rows) return { kind: 'unknown', reason: 'history-incomplete' };
      const anchor = rows.find(row => row.direction === 'outbound' && row.messageId === entry.messageId
        && row.peerFingerprint === entry.peerFp && !row.backfilled);
      const sentMs = Date.parse(entry.sentAt);
      if (!anchor || !Number.isFinite(sentMs) || rows[0]?.seq !== 0) return { kind: 'unknown', reason: 'history-incomplete' };
      let previous = -1;
      let uncertain = !!entry.receiptUncertainAt;
      let answeredAt: string | undefined;
      for (const row of rows) {
        if (row.seq !== previous + 1 || row.threadId !== thread) return { kind: 'unknown', reason: 'history-incomplete' };
        previous = row.seq;
        if (row.direction !== 'inbound' || row.peerFingerprint !== entry.peerFp) continue;
        const receivedMs = Date.parse(row.at);
        if (!Number.isFinite(receivedMs)) { uncertain = true; continue; }
        if (receivedMs < sentMs) continue;
        if (row.backfilled) { uncertain = true; continue; }
        const admission = inboundLedger.getReplyEvidence(entry.peerFp, row.messageId);
        if (!admission || admission.thread_id !== thread || fingerprintOfSenderKey(admission.sender_key) !== entry.peerFp
          || !admission.reply_ack_decided || admission.reply_ack_peer !== entry.peerFp
          || admission.disposition === 'refused') { uncertain = true; continue; }
        const cutoff = admission.reply_ack_admitted_at ?? admission.admitted_at;
        // A resent old message cannot become an answer to a newer question.
        const admittedMs = Date.parse(cutoff);
        if (!Number.isFinite(admittedMs)) { uncertain = true; continue; }
        if (admittedMs < sentMs) continue;
        if (!admission.reply_reference_evidence) { uncertain = true; continue; }
        const proof: unknown = JSON.parse(admission.reply_reference_evidence);
        const references = proof && typeof proof === 'object' && 'references' in proof ? proof.references : null;
        if (proof && typeof proof === 'object' && 'receiptOnly' in proof && proof.receiptOnly === true) {
          if (!checkPastReceipt || !receipt) uncertain = true;
          continue;
        }
        if (!Array.isArray(references) || !references.length || !references.every(isValidMessageId)) { uncertain = true; continue; }
        if (storedReplyAcknowledgements(admission, entry.peerFp).some(selection => selection.messageId === entry.messageId)) {
          answeredAt = cutoff;
        }
        // A valid exact answer to another question changes nothing for this one.
      }
      if (answeredAt) return { kind: 'answered', reason: 'exact-reference', at: answeredAt };
      if (receipt && !uncertain) return { kind: 'received', reason: 'proven-receipt', at: receipt };
      return uncertain ? { kind: 'unknown', reason: 'reference-uncertain' } : { kind: 'pending', reason: 'complete-history' };
    } catch {
      // @silent-fallback-ok: unreadable evidence suppresses retry and silence; it never manufactures an answer.
      return { kind: 'unknown', reason: 'history-unavailable' };
    }
  }

  /** Only the current dark-warning delivery set must be conclusively pending. */
  peerMayBeReportedSilent(peer: string): boolean {
    try {
      const page = this.deps.tracker.unansweredForPeer(peer);
      return !page.hasMore && page.entries.length > 0 && page.entries.every(entry => this.read(entry).kind === 'pending');
    } catch {
      // @silent-fallback-ok: unavailable peer history is unknown, so no silence claim is made.
      return false;
    }
  }
}

/** Shared production composition: lifecycle tests call exactly the server's wiring. */
export function createThreadReplyChecks(deps: ThreadReplyReconcilerDeps) {
  const reader = new ThreadReplyReconciler(deps);
  return {
    beginReplySweep: () => reader.beginSweep(),
    endReplySweep: () => reader.endSweep(),
    noticeReading: (entry: A2ADeliveryEntry) => reader.read(entry, true),
    reconcileReply: (entry: A2ADeliveryEntry) => reader.read(entry),
    peerMayBeReportedSilent: (peer: string) => reader.peerMayBeReportedSilent(peer),
  };
}
