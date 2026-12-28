/**
 * One delivery-accounting funnel for accepted Threadline messages.
 * A supplied reference can settle only its exact eligible row for the proven
 * transport peer. An absent reference leaves each pending question unknown; it never selects
 * an oldest same-peer row. Recorded admissions save the choice before updating the tracker;
 * disabled or unrecorded admissions use one tracker transaction without durable
 * duplicate suppression. Local checking-off accounting accepts exact same-thread
 * references, or the oldest thread row when absent; this is never peer proof.
 * Bookkeeping never throws into ordinary message dispatch.
 */

import { explicitReplyReferences, isValidMessageId, type AdmissionTicket } from './InboundIdLedger.js';
import type { A2ADeliveryTracker } from './A2ADeliveryTracker.js';

/** Minimal view of the thread-owner lookup (avoids a hard ThreadResumeMap import). */
export interface ThreadOwnerLookup {
  get(threadId: string): { remoteAgent?: string } | null | undefined;
}

export interface InboundAckDeps {
  a2aDeliveryTracker?: A2ADeliveryTracker | null;
  /** Resolves a thread's canonical peer fingerprint (preferred liveness key). */
  threadResumeMap?: ThreadOwnerLookup | null;
}

export interface InboundAckMessage {
  /** Only the principal verified by the admitted transport, never a name/thread owner. */
  authenticatedPeerFingerprint?: string;
  /** Presence differs from validity: invalid supplied references never select by thread. */
  inReplyTo?: unknown;
  /** Optional explicit list; presence must never enter the missing-reference fallback. */
  inReplyToIds?: unknown;
  /** The thread the inbound message belongs to (the ack key). */
  threadId?: string;
  /** The sender's canonical fingerprint, when known (liveness fallback). */
  senderFingerprint?: string;
  /** The sender's display name, when known. */
  senderName?: string | null;
}

/** Thread-owner lookup remains a liveness key, never proof for exact settlement. */
export function recordInboundAck(
  deps: InboundAckDeps,
  msg: InboundAckMessage,
  opts?: { livenessBump?: boolean; notAfter?: string; admission?: AdmissionTicket | null; localVerificationOff?: boolean; receiptOnly?: boolean },
): void {
  const tracker = deps.a2aDeliveryTracker;
  if (!tracker) return;
  try {
    const ackThread = msg.threadId;
    const ownerFp = ackThread ? deps.threadResumeMap?.get(ackThread)?.remoteAgent : undefined;
    const livenessFp = ownerFp || msg.senderFingerprint;
    const peer = msg.authenticatedPeerFingerprint;
    const supplied = Object.prototype.hasOwnProperty.call(msg, 'inReplyTo');
    const listSupplied = Object.prototype.hasOwnProperty.call(msg, 'inReplyToIds');
    const references = listSupplied ? explicitReplyReferences(msg.inReplyTo, msg.inReplyToIds) : null;
    const evidence = (cutoff: string) => {
      const ids = listSupplied ? references : supplied && isValidMessageId(msg.inReplyTo) ? [msg.inReplyTo] : null;
      return { references: ids && peer && ackThread && tracker.replyReferenceScope(peer, ackThread, ids, cutoff) ? ids : null };
    };
    if (opts?.receiptOnly) {
      if (peer && ackThread) {
        try {
          const decision = opts.admission?.recordReceiptEvidence(peer,
            cutoff => { const ids = evidence(cutoff).references; return ids ? tracker.selectReplyAcks(peer, ackThread, ids, cutoff) : []; }, evidence);
          if (decision) {
            for (const selected of decision.selected) tracker.recordSelectedReceipt(peer, ackThread, selected.messageId, selected.admittedAt);
            if (decision.references === null) tracker.recordReceiptUncertainty(peer, ackThread, decision.admittedAt);
          } else {
            // Unrecorded or inconclusive evidence cannot identify a particular question.
            tracker.recordReceiptUncertainty(peer, ackThread, opts.notAfter ?? new Date().toISOString());
          }
        } catch {
          // @silent-fallback-ok: failed receipt bookkeeping proves no exact question, so all earlier candidates remain uncertain.
          tracker.recordReceiptUncertainty(peer, ackThread, opts.notAfter ?? new Date().toISOString());
          console.warn('[recordInboundAck] receipt evidence unavailable; pending thread receipt status is unknown');
        }
      }
      if (livenessFp && opts.livenessBump !== false && !opts.admission?.replyAcknowledgementReplay) tracker.recordInboundFrom(livenessFp, msg.senderName ?? null);
      return;
    }
    const localCompatibility = !peer && opts?.localVerificationOff === true && !!ackThread;
    // Lists require a proven peer and a durable admission. If recording is unavailable,
    // ordinary delivery continues but no list is settled or re-selected without a record.
    const choices = listSupplied
      ? peer && opts?.admission?.hasRow
        ? opts.admission.selectReplyAcknowledgements(peer,
          cutoff => references ? tracker.selectReplyAcks(peer, ackThread, references, cutoff) : [], evidence) : []
      : peer && opts?.admission
        ? opts.admission.selectReplyAcknowledgements(peer, cutoff => {
          const selected = supplied ? tracker.selectReplyAck(peer, ackThread, msg.inReplyTo, true, cutoff) : null;
          return selected ? [selected] : [];
        }, evidence)
        : localCompatibility && opts?.admission?.hasRow
          ? opts.admission.selectLocalThreadAcknowledgements(cutoff => tracker.selectLocalThreadAck(ackThread!, cutoff, msg.inReplyTo, supplied)) : [];
    // Re-admitted and cross-namespace copies preserve the original liveness time.
    if (livenessFp && opts?.livenessBump !== false && !opts?.admission?.replyAcknowledgementReplay) {
      tracker.recordInboundFrom(livenessFp, msg.senderName ?? null);
    }
    if (choices.length && (supplied || listSupplied || localCompatibility)) {
      for (const selected of choices) tracker.recordSelectedReplyAck(selected);
    } else if (!listSupplied && supplied && peer && !opts?.admission?.hasRow) {
      tracker.recordUnrecordedReplyAck(peer, ackThread, msg.inReplyTo, Object.prototype.hasOwnProperty.call(msg, "inReplyTo"),
        opts?.notAfter ?? new Date().toISOString());
    } else if (!listSupplied && localCompatibility && !opts?.admission?.hasRow) {
      // Existing local-only compatibility when checking is off, never a failed check.
      tracker.recordUnrecordedLocalReplyAck(ackThread!, msg.inReplyTo, supplied, opts?.notAfter ?? new Date().toISOString());
    }
  } catch (err) {
    // @silent-fallback-ok: recording-only — A2A delivery/liveness tracking must
    // never break inbound routing (the message was already accepted). Logged.
    console.warn(`[recordInboundAck] non-fatal: ${err instanceof Error ? err.message : String(err)}`);
  }
}
