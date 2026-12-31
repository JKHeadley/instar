/**
 * attention-lifecycle-close-on-cause §3.3/§3.4 — the sign-in repair producer's
 * authoritative "is this attention row's condition over?" answer, used by the
 * hourly reconciliation pass.
 *
 * A row is recognised by its producer `conditionKey`
 * (`subscription-relogin:<accountId>:<machineId>`) or, for rows raised before
 * condition keys existed, by its legacy id
 * (`subscription-relogin-<episode uuid>-<kind>…`, the delivery key with its
 * colons replaced). Anything else is `unknown` — not this resolver's row.
 *
 * `cleared` only on VERIFIED recovery: the episode reached `succeeded`, the
 * operator cancelled it, it was resolved elsewhere, or the LOCAL pool cell for
 * that account is VERIFIED healthy (pool active, matching identity, live login
 * check ok — the caller's `localCellHealthy`). `failed` / `refused` / a live attempt keep the
 * row `active` (the operator still has something to do). No episode on disk
 * and no healthy cell → `unknown` (never "probably fine").
 */

import type { SubscriptionReloginEpisode } from './SubscriptionReloginStore.js';
import { FRAMEWORK_DISPLAY_NAMES } from './IdentityRenderer.js';

export interface SubscriptionReloginAttentionDeps {
  getEpisode: (id: string) => SubscriptionReloginEpisode | null;
  /** Newest first. */
  listEpisodes: (accountId: string) => SubscriptionReloginEpisode[];
  /** This machine's pool id; a healthy local cell clears only rows about THIS machine. */
  localMachineId: string | null;
  localCellHealthy: (accountId: string) => boolean;
}

export const SUBSCRIPTION_RELOGIN_CONDITION_PREFIX = 'subscription-relogin:';
const LEGACY_ID = /^subscription-relogin-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-/i;

export function subscriptionReloginConditionKey(episode: Pick<SubscriptionReloginEpisode, 'accountId' | 'machineId'>): string {
  return `${SUBSCRIPTION_RELOGIN_CONDITION_PREFIX}${episode.accountId}:${episode.machineId}`;
}

function verdictOf(episode: SubscriptionReloginEpisode): 'cleared' | 'active' {
  if (episode.state === 'succeeded' || episode.state === 'cancelled' || episode.failureClass === 'resolved-elsewhere') return 'cleared';
  return 'active';
}

export function resolveSubscriptionReloginAttention(
  item: { id: string; conditionKey?: string; sourceContext?: string },
  deps: SubscriptionReloginAttentionDeps,
): 'cleared' | 'active' | 'unknown' {
  // EnrollmentWizard uses "this machine" for a local completion. Other nicknames
  // cannot establish locality unless they identify this pool machine directly.
  if (item.sourceContext === 'account-follow-me-email-gate') {
    const match = /^agent:account-follow-me-email:([^:\s]+):([^:\s]+)$/.exec(item.id);
    if (!match || !deps.localMachineId || (item.conditionKey != null && item.conditionKey !== item.id)) return 'unknown';
    const [, accountId, machine] = match;
    if (machine !== 'this-machine' && machine !== deps.localMachineId) return 'unknown';
    // A completed repair episode alone says nothing about this enrollment.
    try {
      return deps.localCellHealthy(accountId) ? 'cleared' : 'active';
    } catch {
      return 'unknown';
    }
  }
  const key = item.conditionKey?.trim();
  if (key && key.startsWith(SUBSCRIPTION_RELOGIN_CONDITION_PREFIX)) {
    const rest = key.slice(SUBSCRIPTION_RELOGIN_CONDITION_PREFIX.length);
    const sep = rest.indexOf(':');
    if (sep <= 0) return 'unknown';
    const accountId = rest.slice(0, sep);
    const machineId = rest.slice(sep + 1);
    if (deps.localMachineId && machineId === deps.localMachineId && deps.localCellHealthy(accountId)) return 'cleared';
    const episode = deps.listEpisodes(accountId).find((e) => e.machineId === machineId);
    return episode ? verdictOf(episode) : 'unknown';
  }
  const legacy = LEGACY_ID.exec(item.id);
  if (legacy) {
    const episode = deps.getEpisode(legacy[1]);
    if (!episode) return 'unknown';
    if (deps.localMachineId && episode.machineId === deps.localMachineId && deps.localCellHealthy(episode.accountId)) return 'cleared';
    return verdictOf(episode);
  }
  return 'unknown';
}

export type AttentionConditionClear = (
  match: { conditionKey?: string; idPrefix?: string },
  resolution: string,
) => { closed: number };

/**
 * A failed or refused repair whose account×machine cell is now verified signed in: close every
 * open attention row about that condition — the producer's `conditionKey` row, plus any row for
 * this episode raised before condition keys existed (legacy id prefix). Returns rows closed.
 * Idempotent: rows already closed are not touched.
 */
export function clearRecoveredReloginAttention(
  episode: Pick<SubscriptionReloginEpisode, 'id' | 'accountId' | 'machineId' | 'framework'>,
  clear: AttentionConditionClear,
): number {
  // Plain engine name from the shared table (no framework-id literal here: framework-name ratchet).
  const doorway = (FRAMEWORK_DISPLAY_NAMES[episode.framework] ?? 'Claude Code').replace(/ CLI$/, '');
  const resolution = `${doorway} subscription is signed in again (verified on this machine); the earlier repair failure no longer needs you`;
  let closed = clear({ conditionKey: subscriptionReloginConditionKey(episode) }, resolution).closed;
  closed += clear({ idPrefix: `subscription-relogin-${episode.id}-` }, resolution).closed;
  return closed;
}
