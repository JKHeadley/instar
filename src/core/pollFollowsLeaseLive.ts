/**
 * The one definition of "the lifeline's poll follows the lease, live" (enabled through the
 * development-agent gate and not in dry-run). Shared by the preferred-captain handback chokepoint
 * and the lease-lapse deferral's ingress gate (docs/specs/lease-lapse-deferred-role-restart.md
 * §2.1 rule 3) so the two can never drift apart.
 */
import { resolveDevAgentGate, type DevAgentGateConfig } from './devAgentGate.js';

export function resolvePollFollowsLeaseLive(config: DevAgentGateConfig & {
  multiMachine?: { pollFollowsLease?: { enabled?: boolean; dryRun?: boolean } };
}): boolean {
  return resolveDevAgentGate(config.multiMachine?.pollFollowsLease?.enabled, config)
    && config.multiMachine?.pollFollowsLease?.dryRun === false;
}
