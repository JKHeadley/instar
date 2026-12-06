/**
 * Project Momentum S11 §5: the server side of each instrumented reply path stamps `purposeReplyOf` on the stored record
 * of the outgoing message. Called only after the send has succeeded, so it can never refuse, delay or change a send.
 * With the hub's reply-link seam unset (S11 not running) or the gate closed, it does nothing and reads nothing.
 */
import { purposeReviewHub } from './purposeReviewRuntime.js';

export type StampPath = 'telegram-reply' | 'app-reply' | 'messages-send';

/** Returns the stamped id, or null. Never throws. */
export function stampPurposeReply(path: StampPath, conversationKey: string | null, sessionName: string | null, outgoingMessageId: unknown, candidate: unknown): string | null {
  try {
    const seam = purposeReviewHub.replyLink();
    if (!seam) return null;
    if (outgoingMessageId === undefined || outgoingMessageId === null || outgoingMessageId === '') return null;
    const stamp = seam.stampFor({ sessionName, candidate, path });
    if (!stamp) return null;
    seam.attach?.({ path, conversationKey, outgoingMessageId: String(outgoingMessageId), sessionName, purposeReplyOf: stamp });
    return stamp;
  } catch {
    // @silent-fallback-ok: the reply already went out; a failed stamp leaves it unlinked ("no requester recorded"), never lost
    return null;
  }
}
