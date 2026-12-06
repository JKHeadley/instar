/**
 * Project Momentum S11 §5: start the `purposeReplyOf` reply-link tracker and register it in the hub.
 *
 * Called once from the S11 runtime start (never from server.ts main()). Deliveries reach the tracker from three places:
 * the SessionManager's `telegramMessageDelivered` event (Telegram topic injects), the MessageDelivery `onDelivered` hook
 * (session-to-session), and app-conversation deliveries through `purposeReviewHub.replyLink()?.delivered(...)`. The
 * turn boundary is the parent's turn-end capture: the native Stop hook's `instar_session`, the same signal Momentum's
 * capture runtime uses (projectMomentumCaptureRuntime.ts).
 */
import { PurposeReplyLinkTracker, wirePurposeReplyLink } from '../core/PurposeReplyLink.js';
import { purposeReviewHub } from './purposeReviewRuntime.js';

export function startPurposeReplyLink(d: {
  stateDir: string;
  gateOpen: () => boolean;
  sessionEvents: Parameters<typeof wirePurposeReplyLink>[0]['sessionEvents'] | null;
  isOwnerTelegramUser: (telegramUserId: number | null) => boolean;
  subscribeStop: ((cb: (payload: Record<string, unknown>) => void) => void) | null;
  log?: (m: string) => void;
}): { tracker: PurposeReplyLinkTracker; stop: () => void } {
  const tracker = new PurposeReplyLinkTracker({ stateDir: d.stateDir, gateOpen: d.gateOpen, log: d.log });
  const stop = d.sessionEvents ? wirePurposeReplyLink({
    tracker,
    sessionEvents: d.sessionEvents,
    isOwnerTelegramUser: d.isOwnerTelegramUser,
    subscribeTurnEnd: d.subscribeStop
      ? (cb) => d.subscribeStop!((payload) => { const tmux = typeof payload.instar_session === 'string' ? payload.instar_session : null; if (tmux) cb(tmux); })
      : undefined,
  }) : () => {};
  purposeReviewHub.register({ replyLink: tracker });
  return { tracker, stop };
}
