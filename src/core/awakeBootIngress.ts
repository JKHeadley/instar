/**
 * Awake-boot actors and their live gates (docs/specs/lease-lapse-deferred-role-restart.md §2.1 rule 3).
 *
 * Some components are built only when the server boots as the lease holder. A role-restart deferral
 * keeps that awake-built process alive in standby, so it is allowed only when every such component
 * that keeps acting after boot has a LIVE role gate. Anything ungated blocks the deferral and the
 * demote restarts exactly as today.
 *
 * Every construction site in src/commands/server.ts gated on `coordinator.isAwake`, the derived
 * `bootAwake`, or `coordinatorAwake` carries an `// awake-boot-ingress: <id>` marker naming an entry
 * below (or a NON_ACTOR id with its reason). tests/unit/awake-boot-ingress-scan.test.ts fails on an
 * unmarked site, so a new awake-boot actor cannot ship without a decision here.
 */
import type { IngressGateSnapshot } from './roleFollowRestart.js';

/** Awake-boot actors that keep acting after boot, each with the live gate that stops it in standby. */
export const AWAKE_BOOT_INGRESS_GATED = [
  { id: 'scheduler', gate: "roleChange listener pauses the scheduler on demote (src/commands/server.ts)" },
  { id: 'telegram-poll', gate: 'lifeline-owned polling follows the published poll intent only while pollFollowsLease is live; server-owned polling has no role gate' },
  { id: 'test-line-lead', gate: 'the test line, its status loop and the merge watcher read the live lease (holdsLease) before every act (src/localVerify/leadEligibility.ts)' },
] as const;

/** Awake-boot sites that are not actors after boot, each with the reason it is inert while fenced. */
export const AWAKE_BOOT_NON_ACTORS = [
  { id: 'boot-git-sync', reason: 'one pull at boot; nothing keeps running from this branch' },
  { id: 'topic-name-backfill', reason: 'telegramLead only selects a one-time backfill at boot' },
  { id: 'live-role-check', reason: 'a closure that reads coordinator.isAwake at each call, so it follows the live role' },
  { id: 'deferral-wiring', reason: 'the role-restart bookkeeping itself (bootAwake, reconcileRole)' },
  { id: 'lease-boot-role', reason: 'records the boot role for the lease medium; no actor' },
  { id: 'standby-branch', reason: 'builds standby-only behaviour, which a deferral (standby) correctly has' },
  { id: 'dashboard-topic', reason: 'one-time Dashboard topic ensure and URL pin at boot on the lead only; later pins read the live role (live-role-check)' },
] as const;

export type AwakeBootIngressId = typeof AWAKE_BOOT_INGRESS_GATED[number]['id'] | typeof AWAKE_BOOT_NON_ACTORS[number]['id'];

export interface AwakeBootIngressContext {
  /** True once the Telegram startup topology has been resolved at boot (late-bound). */
  topologyResolved: boolean;
  telegramConfigured: boolean;
  /** resolveTelegramStartupTopology().mode, when Telegram is configured. */
  telegramMode: 'server-polling' | 'send-only' | null;
  lifelineOwnsPolling: boolean;
  pollFollowsLeaseLive: boolean;
}

/**
 * Evaluate every gated entry. Fails toward `ok:false` (restart as today) whenever the facts are not
 * known yet or a component has no live gate.
 */
export function evaluateAwakeBootIngress(ctx: AwakeBootIngressContext): IngressGateSnapshot {
  const telegram = ((): { gated: boolean; gate: string } => {
    if (!ctx.topologyResolved) return { gated: false, gate: 'topology not resolved yet' };
    if (!ctx.telegramConfigured) return { gated: true, gate: 'telegram not configured' };
    if (ctx.telegramMode === 'server-polling') return { gated: false, gate: 'server-owned polling (no role gate)' };
    if (ctx.lifelineOwnsPolling) {
      return ctx.pollFollowsLeaseLive
        ? { gated: true, gate: 'lifeline follows the poll intent (pollFollowsLease live)' }
        : { gated: false, gate: 'lifeline polling without pollFollowsLease live' };
    }
    return { gated: true, gate: 'send-only' };
  })();
  const entries = [
    { id: 'scheduler', gated: true, gate: AWAKE_BOOT_INGRESS_GATED[0].gate },
    { id: 'telegram-poll', gated: telegram.gated, gate: telegram.gate },
    { id: 'test-line-lead', gated: true, gate: AWAKE_BOOT_INGRESS_GATED[2].gate },
  ];
  return { ok: entries.every((e) => e.gated), entries };
}
