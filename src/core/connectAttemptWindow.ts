/**
 * How long Node waits on one address of a host before it gives up on that address.
 *
 * Node's default is 250 ms. When a host has an IPv4 and an IPv6 address and this machine has no
 * IPv6 route, giving up on the IPv4 address ends the whole connection with ETIMEDOUT, although the
 * network is only slower than a quarter of a second. Measured on 2026-12-21 on one Mac, with
 * connections opened at the same moment to the same hosts on a slow line: 70 of 84 failed with
 * 250 ms, 3 of 84 with 2,000 ms and 3 of 84 with 5,000 ms.
 *
 * Why not longer: a host whose first address stays silent falls over to its second only after this
 * wait, and a caller whose own time limit is no longer than the wait fails instead of answering.
 * Most reads from other machines have limits of 2.5 s and more; 2,000 ms leaves them room. The Telegram
 * door keeps its own 5,000 ms (telegram-egress.ts). An address with no route or no listener is
 * still left at once.
 */
import net from 'node:net';

/** Node's own default; any other value was chosen by someone and is kept. */
const NODE_DEFAULT_MS = 250;

export const CONNECT_ATTEMPT_WINDOW_MS = 2_000;

/** Raise the process-wide default. Returns the value now in force. Safe to call again. */
export function widenConnectAttemptWindow(): number {
  if (net.getDefaultAutoSelectFamilyAttemptTimeout() === NODE_DEFAULT_MS) {
    net.setDefaultAutoSelectFamilyAttemptTimeout(CONNECT_ATTEMPT_WINDOW_MS);
  }
  return net.getDefaultAutoSelectFamilyAttemptTimeout();
}
