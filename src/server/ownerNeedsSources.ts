import type { TrustAccountPathRuntime } from '../core/trustJourney/TrustJourneyRuntime.js';
import type { TrustChange } from '../core/trustJourney/TrustJourneyStore.js';
import type { NeedsDeps, OwnerNeedsSourceContext, OwnerNeedsSourceResult } from './needsRoutes.js';
import { ownerNeedsTrustApprovalCandidate } from './ownerNeedsTrustApproval.js';

const OWNER_TRUST_CHANGES = new Set<TrustChange['kind']>([
  'autonomy-profile', 'board-policy', 'config-patch', 'slack-role', 'trust-grant', 'trust-recovery',
]);
/** One-off operations are agent coordination, not an owner ask (needs-you-owner-source-adapters §2). */
const AGENT_TRUST_CHANGES = new Set<TrustChange['kind']>(['one-action']);

/** Kept as today: the source is not migrated for this kind of row, or a fact the adapter needs is unknown. */
export const OWNER_NEEDS_LEGACY: OwnerNeedsSourceResult = Object.freeze({ legacy: true as const });

/**
 * Every composer source's declared disposition with the gate on (§2 table). `hidden` sources are proven agent
 * work; `mixed` sources hide only rows a stored source fact proves are not owner asks and keep the rest as
 * today; `adapter` sources may admit in place. A source absent from this table is legacy (§1), so nothing new
 * is hidden by default.
 */
export const OWNER_NEEDS_SOURCE_DISPOSITIONS: Readonly<Record<string, 'hidden' | 'mixed' | 'adapter' | 'legacy'>> = Object.freeze({
  attention: 'legacy',
  promises: 'legacy',
  health: 'mixed', // hidden when ownerAction === false
  repos: 'hidden',
  // E2E-PAIRING: EXEMPT — one disposition value in an existing provider; no route added; GET /needs stays covered by
  // tests/e2e/needs-read-alive.test.ts and the composed read is tested in tests/unit/needs-owner-source-adapters.test.ts.
  // Legacy, not hidden (Design Standards ruling 2026-11-30, correcting the spec's §2 row): agent-only stops are already
  // dropped by agentOwnedStop before this provider, so a merging row that reaches it waits on the owner's PIN.
  merging: 'legacy',
  'shipping-approvals': 'legacy', // adapter (a), piece 2
  feedback: 'legacy',
  accounts: 'legacy', // adapter (c), piece 4; automatic repair produces no row today
  agents: 'legacy',
  'trust-requests': 'adapter', // one-off operations hidden
  approvals: 'legacy',
  plans: 'legacy',
  'chief-of-staff': 'mixed', // lease rows and confirm waits hidden
  workBoard: 'mixed', // agent-internal cards and confirm wait cards hidden; adapter (b), piece 3
  'document-decisions': 'legacy',
  secrets: 'legacy',
  spending: 'legacy',
  'skill-learning-proposals': 'legacy',
  'learned-pending': 'legacy',
  context: 'mixed', // hidden when requiresUserAction === false
  'action-approvals': 'legacy',
});

export function ownerNeedsSourceDisposition(source: string): 'hidden' | 'mixed' | 'adapter' | 'legacy' {
  return Object.hasOwn(OWNER_NEEDS_SOURCE_DISPOSITIONS, source) ? OWNER_NEEDS_SOURCE_DISPOSITIONS[source] : 'legacy';
}

const COS_LEASE_ROWS = new Set(['need:cos:paused', 'need:cos:expiring']);

type Rec = Record<string, unknown>;
const boardOf = (row: Rec | undefined): Rec | null => (row && row.board && typeof row.board === 'object' ? row.board as Rec : null);

/**
 * The current wait kind of the Chief of Staff project `coverKey` names, from this read's Chief of Staff rows (its own
 * record, never a card that may lag). Null when the project's row is not in this read: unknown keeps the card as today.
 */
function currentWaitKind(coverKey: string, context: OwnerNeedsSourceContext | undefined): string | null {
  for (const { row, source } of context?.rows ?? []) {
    if (source === 'chief-of-staff' && row.key === `need:${coverKey}`) return typeof row.waitKind === 'string' ? row.waitKind : null;
  }
  return null;
}

/**
 * Source facts only: a known negative hides a row, an unknown fact keeps it as today, and only an adapter's
 * verified candidate admits one in place. No title or wording test (§ Decision points).
 */
export function createOwnerNeedsSourceProvider(trust: TrustAccountPathRuntime | null | undefined): NonNullable<NeedsDeps['ownerCardCandidate']> {
  return (item, request, context) => {
    const row = context?.row;
    switch (ownerNeedsSourceDisposition(item.source)) {
      case 'hidden':
        return undefined;
      case 'legacy':
        return OWNER_NEEDS_LEGACY;
      default:
        break;
    }
    switch (item.source) {
      case 'health':
      case 'context':
        return row?.ownerAction === false ? undefined : OWNER_NEEDS_LEGACY;
      case 'chief-of-staff': {
        if (COS_LEASE_ROWS.has(item.id)) return undefined;
        // A "looks done" confirmation, by the Chief of Staff's current record (Chief of Staff, msg 4ef061c4).
        return /^need:cos:waiting:/.test(item.id) && row?.waitKind === 'confirm' ? undefined : OWNER_NEEDS_LEGACY;
      }
      case 'workBoard': {
        if (row?.ownerAction === false) return undefined;
        const b = boardOf(row);
        // The wait card hides only when its stored kind AND the Chief of Staff's current record both say confirm:
        // a card that lags a new answer wait, or a project this read could not check, stays as today.
        if (b && b.serverOwned === true && b.waitKind === 'confirm' && Array.isArray(b.covers)
          && b.covers.some((k) => typeof k === 'string' && /^cos:waiting:/.test(k) && currentWaitKind(k, context) === 'confirm')) return undefined;
        return OWNER_NEEDS_LEGACY;
      }
      case 'trust-requests': {
        if (!trust || item.refs.length !== 1) return OWNER_NEEDS_LEGACY;
        const source = trust.store.request(item.refs[0]);
        const kind = source?.change?.kind;
        if (kind && AGENT_TRUST_CHANGES.has(kind)) return undefined;
        if (!source || !kind || !OWNER_TRUST_CHANGES.has(kind) || !request) return OWNER_NEEDS_LEGACY;
        return ownerNeedsTrustApprovalCandidate(trust.service, request, source) ?? OWNER_NEEDS_LEGACY;
      }
      default:
        return OWNER_NEEDS_LEGACY;
    }
  };
}
