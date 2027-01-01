/**
 * How the owner gets the dashboard PIN in their private chat: one decision and one wording for every place that tells
 * them (a tunnel that comes back, the backup relay, the new PIN after it, "fix dashboard").
 *
 * Where a paired phone can show this PIN right now, the message only points there. Where none can, the PIN itself goes
 * to the owner's private chat, as before: an owner who is away from the computer must never be left without a way in.
 */
import type { InstarConfig } from '../core/types.js';
import { persistDashboardPin } from '../core/dashboardPin.js';
import type { MobilePairingService } from './mobilePairingRoutes.js';
import { mayApprove } from './mobileApprover.js';
import { isPinRevealEnabled, revealablePin } from './mobileOwnerPresenceRoutes.js';

/**
 * Whether the Dashboard PIN page on one of the owner's phones would show exactly `pin` now: the page is on, the running
 * server compares against this PIN, and an owner phone that may approve is paired on an address this machine's settings
 * serve today (route eligibility, not a live probe; never while a backup relay carries the traffic). Anything unclear is a no, so the PIN is sent as before.
 */
export function phoneShowsPin(svc: MobilePairingService | null | undefined, config: InstarConfig, pin: string): boolean {
  try {
    if (!svc || !svc.enabled() || !isPinRevealEnabled(config) || revealablePin(config.dashboardPin) !== pin || svc.relayMayBeActive()) return false;
    return svc.devices.list().some((d) => mayApprove(svc, d.id) && svc.redeemHostEligible(d.host ?? null) !== null);
  } catch (err) {
    // @silent-fallback-ok — an unreadable phone list means "cannot tell": the owner gets the PIN as before
    console.warn(`[dashboard-pin] could not tell whether a phone shows the PIN: ${err instanceof Error ? err.name : 'unknown'}`);
    return false;
  }
}

/** Every step to the page, in the words that stand on the app's screen (no link opens it). */
const ON_PHONE = 'open the Instar app on your phone, tap Agent at the bottom, scroll to Settings and tap Dashboard PIN.';

/** The answer to an owner who asked for the PIN. */
export function dashboardPinAnswer(pin: string, onPhone: boolean): string {
  return onPhone ? `To see your dashboard PIN, ${ON_PHONE}` : `Your dashboard PIN: ${pin}`;
}

/** The line under a new dashboard link. The PIN has not changed, so an owner whose phone shows it hears nothing about it. */
export function dashboardPinUnderLink(pin: string, onPhone: boolean): string {
  return onPhone ? '' : `PIN: ${pin}`;
}

/**
 * After a backup relay: a new PIN and a new access token, stored where this agent keeps its secrets, live at once in
 * the running server, and one private message to the owner. When it runs is the tunnel manager's decision.
 */
export async function rotateDashboardCredentials(d: {
  config: InstarConfig;
  newPin: string;
  newToken: string;
  setConfig: (key: 'authToken' | 'dashboardPin', value: unknown) => void;
  pairing: () => MobilePairingService | null | undefined;
  tellOwner: ((text: string) => Promise<unknown>) | null;
  /** Tests only: the vault the PIN goes to. */
  openStore?: Parameters<typeof persistDashboardPin>[3];
}): Promise<void> {
  d.setConfig('authToken', d.newToken);
  persistDashboardPin(d.config.stateDir, d.newPin, (value) => d.setConfig('dashboardPin', value), d.openStore);
  // The running server reads these live: the old token and links signed with it are refused from here on.
  d.config.authToken = d.newToken;
  d.config.dashboardPin = d.newPin;
  if (!d.tellOwner) return;
  const onPhone = phoneShowsPin(d.pairing(), d.config, d.newPin);
  await d.tellOwner([
    `Security cleanup after the backup tunnel: I've rotated your dashboard PIN and access token.`,
    ``,
    onPhone ? `Your dashboard has a new PIN. To see it, ${ON_PHONE}` : `New dashboard PIN: ${d.newPin}`,
    ``,
    `Heads up: any dashboard tab you had open will need to sign in again with this new PIN, and any private view links you shared earlier no longer work. That's deliberate — it makes sure the backup operator can't reuse anything they may have seen while the backup was running.`,
  ].join('\n')).catch(() => { /* @silent-fallback-ok — best effort; the adapter logs its own failures */ });
}
