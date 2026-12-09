/**
 * threadline-machine-local-pairing-policy, enforcement item 6 — the operator side of the
 * supervisor's restore/spawn hold.
 *
 * The supervisor holds the server (no promotion of `shadow-install.previous`, no spawn) on a
 * restricted host when the build to run does not declare the `machine-local-pairing-policy`
 * capability, and emits `policyHold` (once per distinct decision) and `policyHoldCleared`.
 * The lifeline keeps running, so it is the channel that tells the operator: one plain-words
 * message per distinct incident, one message when the hold lifts, and a degradation record for
 * the security-class incident.
 *
 * The texts are FIXED: no build path, version, reason code or file name reaches the operator.
 * The incident's own detail stays in the supervisor's durable log.
 */

import type { EventEmitter } from 'node:events';
import type { PairingPolicyHoldIncident } from './ServerSupervisor.js';

/** Degradation feature name for the hold (security class). */
export const POLICY_HOLD_DEGRADATION_FEATURE = 'Threadline.machinePolicy.serverHold';

export const POLICY_HOLD_MESSAGE =
  '🔒 My server on this machine is on hold.\n\n' +
  'The only build available to start here does not carry this machine\'s pairing lock, and ' +
  'starting it would undo that lock, so I am keeping the server stopped on purpose.\n\n' +
  'Your messages still reach me through this lifeline and are kept until the server is back. ' +
  'Scheduled jobs on this machine wait until then.\n\n' +
  'Installing a build that carries the pairing lock clears the hold, and the server then starts on its own.';

export const POLICY_HOLD_CLEARED_MESSAGE =
  '✅ The hold on my server on this machine is lifted. A build that carries the pairing lock is in ' +
  'place (or the lock no longer applies here), so the server is starting again. Waiting messages ' +
  'will be delivered and jobs on this machine resume.';

export interface PolicyHoldAlertDeps {
  /** Send a fixed notice to the operator's lifeline topic. Failures are swallowed by the caller of this module. */
  send(text: string): Promise<void>;
  /** Record the security-class degradation (DegradationReporter.report shape). Optional. */
  reportDegradation?(event: { feature: string; primary: string; fallback: string; reason: string; impact: string }): void;
  /** Mark the degradation resolved (DegradationReporter.resolveFeature). Optional. */
  resolveDegradation?(feature: string): void;
  log?(line: string): void;
}

/** The same decision key the supervisor dedupes on. */
export function policyHoldIncidentKey(incident: Pick<PairingPolicyHoldIncident, 'stage' | 'buildPackageJson' | 'buildVersion'>): string {
  return `${incident.stage}|${incident.buildPackageJson}|${incident.buildVersion ?? 'unreadable'}`;
}

/**
 * Wire the supervisor's hold events to the operator channel. Returns a handle exposing the
 * currently-alerted key (tests) and an `unwire` for cleanup.
 */
export function wirePolicyHoldAlerts(supervisor: EventEmitter, deps: PolicyHoldAlertDeps): {
  alertedKey(): string | null;
  unwire(): void;
} {
  let alerted: string | null = null;
  const log = deps.log ?? ((line: string) => console.error(line));

  const onHold = (incident: PairingPolicyHoldIncident): void => {
    const key = policyHoldIncidentKey(incident);
    // The supervisor already raises once per distinct decision; this guard keeps the operator
    // channel at one message per incident even if the event is re-emitted.
    if (alerted === key) return;
    alerted = key;
    log(`[Lifeline] SECURITY: server held by the machine-local pairing policy (${incident.stage})`);
    try {
      deps.reportDegradation?.({
        feature: POLICY_HOLD_DEGRADATION_FEATURE,
        primary: 'Server runs a build that carries the machine-local pairing policy',
        fallback: 'Server held stopped by the lifeline supervisor; the lifeline keeps relaying messages',
        reason: `security: pairing-policy hold at ${incident.stage}; the build to run does not declare the policy capability`,
        impact: 'Server and scheduled jobs on this machine stay stopped until a build carrying the policy is installed here.',
      });
    } catch (err) {
      log(`[Lifeline] could not record the pairing-policy hold degradation: ${err instanceof Error ? err.message : String(err)}`);
    }
    deps.send(POLICY_HOLD_MESSAGE).catch((err) => {
      log(`[Lifeline] could not send the pairing-policy hold notice: ${err instanceof Error ? err.message : String(err)}`);
    });
  };

  const onCleared = (): void => {
    if (alerted === null) return;
    alerted = null;
    log('[Lifeline] pairing-policy server hold lifted');
    try { deps.resolveDegradation?.(POLICY_HOLD_DEGRADATION_FEATURE); } catch { /* @silent-fallback-ok — bookkeeping only */ }
    deps.send(POLICY_HOLD_CLEARED_MESSAGE).catch((err) => {
      log(`[Lifeline] could not send the pairing-policy hold-lifted notice: ${err instanceof Error ? err.message : String(err)}`);
    });
  };

  supervisor.on('policyHold', onHold);
  supervisor.on('policyHoldCleared', onCleared);
  return {
    alertedKey: () => alerted,
    unwire: () => {
      supervisor.off('policyHold', onHold);
      supervisor.off('policyHoldCleared', onCleared);
    },
  };
}
