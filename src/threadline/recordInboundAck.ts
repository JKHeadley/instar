/**
 * One delivery-accounting funnel for accepted Threadline messages.
 * A supplied reference can settle only its exact eligible row for the proven
 * transport peer. An absent reference selects one oldest same-peer thread row,
 * held last. Recorded admissions save the choice before updating the tracker;
 * disabled or unrecorded admissions use one tracker transaction without durable
 * duplicate suppression. Local checking-off accounting accepts exact same-thread
 * references, or the oldest thread row when absent; this is never peer proof.
 * Bookkeeping never throws into ordinary message dispatch.
 */

import type { AdmissionTicket } from './InboundIdLedger.js';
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
  opts?: { livenessBump?: boolean; notAfter?: string; admission?: AdmissionTicket | null; localVerificationOff?: boolean },
): void {
  const tracker = deps.a2aDeliveryTracker;
  if (!tracker) return;
  try {
    const ackThread = msg.threadId;
    const ownerFp = ackThread ? deps.threadResumeMap?.get(ackThread)?.remoteAgent : undefined;
    const livenessFp = ownerFp || msg.senderFingerprint;
    const peer = msg.authenticatedPeerFingerprint;
    const supplied = Object.prototype.hasOwnProperty.call(msg, 'inReplyTo');
    const localCompatibility = !peer && opts?.localVerificationOff === true && !!ackThread;
    const choice = peer && opts?.admission
      ? opts.admission.selectReplyAcknowledgement(peer, cutoff => tracker.selectReplyAck(peer, ackThread, msg.inReplyTo, supplied, cutoff))
      : localCompatibility && opts?.admission?.hasRow
        ? opts.admission.selectLocalThreadAcknowledgement(cutoff => tracker.selectLocalThreadAck(ackThread!, cutoff, msg.inReplyTo, supplied)) : null;
    // Re-admitted and cross-namespace copies preserve the original liveness time.
    if (livenessFp && opts?.livenessBump !== false && !opts?.admission?.replyAcknowledgementReplay) {
      tracker.recordInboundFrom(livenessFp, msg.senderName ?? null);
    }
    if (choice) tracker.recordSelectedReplyAck(choice);
    else if (peer && !opts?.admission?.hasRow) {
      tracker.recordUnrecordedReplyAck(peer, ackThread, msg.inReplyTo, Object.prototype.hasOwnProperty.call(msg, "inReplyTo"),
        opts?.notAfter ?? new Date().toISOString());
    } else if (localCompatibility && !opts?.admission?.hasRow) {
      // Existing local-only compatibility when checking is off, never a failed check.
      tracker.recordUnrecordedLocalReplyAck(ackThread!, msg.inReplyTo, supplied, opts?.notAfter ?? new Date().toISOString());
    }
  } catch (err) {
    // @silent-fallback-ok: recording-only — A2A delivery/liveness tracking must
    // never break inbound routing (the message was already accepted). Logged.
    console.warn(`[recordInboundAck] non-fatal: ${err instanceof Error ? err.message : String(err)}`);
  }
}
