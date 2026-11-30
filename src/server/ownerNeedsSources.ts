import type { TrustAccountPathRuntime } from '../core/trustJourney/TrustJourneyRuntime.js';
import type { TrustChange } from '../core/trustJourney/TrustJourneyStore.js';
import type { NeedsDeps, OwnerNeedsSourceContext, OwnerNeedsSourceResult } from './needsRoutes.js';
import { ownerNeedsTrustApprovalCandidate } from './ownerNeedsTrustApproval.js';
import type { WorkBoardService } from '../core/WorkBoardService.js';
import { isServerOwnedCard } from '../core/WorkBoardService.js';
import { isAgentInternalCard, sha256Hex, type CardFold, type QuestionState } from '../core/WorkCardStore.js';
import type { OwnerNeedsCandidate } from '../core/OwnerNeedsCardAdmission.js';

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
  workBoard: 'adapter', // adapter (b): approvals and option questions admitted; agent-internal cards and confirm wait cards hidden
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
export function createOwnerNeedsSourceProvider(trust: TrustAccountPathRuntime | null | undefined, workBoard?: () => WorkBoardService | null): NonNullable<NeedsDeps['ownerCardCandidate']> {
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
        // A wait card that carries an open question (a project asked the owner before the wait turned into a confirm) is
        // still an ask: never hidden here (§6, Codex review round 2).
        if (b && b.serverOwned === true && b.waitKind === 'confirm' && b.hasQuestion !== true && Array.isArray(b.covers)
          && b.covers.some((k) => typeof k === 'string' && /^cos:waiting:/.test(k) && currentWaitKind(k, context) === 'confirm')) return undefined;
        // Adapter (b) (§6): an approval or an option question the board's own records prove; everything else as today.
        let svc: WorkBoardService | null = null;
        try { svc = workBoard?.() ?? null; } catch { svc = null; } // @silent-fallback-ok — no board here keeps the row as today
        if (!svc || !b || typeof b.cardId !== 'string') return OWNER_NEEDS_LEGACY;
        return workBoardCandidate(svc, b.cardId) ?? OWNER_NEEDS_LEGACY;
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

// ── adapter (b): Work Board approvals and option questions (needs-you-owner-source-adapters §6) ──

/** The admission schema's own bounds for an answer's options (OwnerNeedsCardAdmission): a question outside them stays as today. */
const ANSWER_OPTIONS_MAX = 12;
const ANSWER_OPTION_CHARS = 500;

/** The card's existing read, which the client fetches for the full disclosure before signing (§6). */
export function workCardRead(cardId: string): string { return `/work-board/cards/${cardId}`; }

/** A card the board's own fold says waits on the owner's approval now: needs-approval, not agent-internal, readable, standing. */
function approvalAsk(svc: WorkBoardService, cardId: string): CardFold | null {
  const v = svc.view(cardId);
  if (!v || v.status !== 'needs-approval') return null;
  const c = v.card;
  if (!c.created || c.redacted || c.unknown.length || c.holds.length || c.archives.length || c.done) return null;
  if (!c.approvalRequired || c.approvalValid || isAgentInternalCard(c) || !/^[0-9a-f]{64}$/.test(c.materialHash)) return null;
  return c;
}

/** Non-empty, non-blank, distinct (after trimming) and within the admission schema's bounds; otherwise null. */
function tappableOptions(q: QuestionState): string[] | null {
  const o = q.options;
  if (!Array.isArray(o) || o.length === 0 || o.length > ANSWER_OPTIONS_MAX) return null;
  if (!o.every((x) => typeof x === 'string' && x.trim().length > 0 && x.length <= ANSWER_OPTION_CHARS)) return null;
  if (new Set(o.map((x) => x.trim())).size !== o.length) return null;
  return [...o];
}

/**
 * The card's open question when it is an owner ask this adapter can admit: principal = the owner's person key; writer = a
 * session bound to this card's own conversation, or the project session of the Chief of Staff project this server-owned
 * card covers, for the card's current open `answer` episode; and tappable options. A question written before the writer
 * field existed, by the bearer, or by a session bound elsewhere is not admitted (kept as today).
 */
function questionAsk(svc: WorkBoardService, cardId: string): { card: CardFold; q: QuestionState; options: string[] } | null {
  const v = svc.view(cardId);
  if (!v || v.status !== 'waiting-on-person') return null;
  const c = v.card;
  const q = c.openQuestion;
  if (!q || q.state !== 'open' || !c.created || c.redacted || c.unknown.length || c.holds.length || c.archives.length || c.done || c.currentClaim) return null;
  const owner = svc.ownerKey();
  if (!owner || typeof q.principal !== 'object' || q.principal.personKey !== owner) return null;
  const w = q.writer;
  if (!w) return null;
  if (w.via === 'session') {
    if (w.conversationKey !== c.conversationKey) return null;
  } else if (w.via === 'project-session') {
    const m = c.mirror;
    if (!isServerOwnedCard(c) || !c.covers.includes(`cos:waiting:${w.conversationKey}`)) return null;
    if (!m || m.cleared || m.waitKind !== 'answer' || !m.waitRef || q.waitRef !== m.waitRef) return null;
  } else return null;
  const options = tappableOptions(q);
  return options ? { card: c, q, options } : null;
}

/** Adapter (b)'s candidate for one waiting card, or null (kept as today). The verifier re-reads the board's live index. */
export function workBoardCandidate(svc: WorkBoardService, cardId: string): OwnerNeedsCandidate | null {
  const approval = approvalAsk(svc, cardId);
  if (approval) {
    const materialHash = approval.materialHash;
    const requestId = `card:${cardId}:approve:${materialHash}`;
    return {
      responsibility: 'owner-required', ownerAction: 'approve', presentation: 'work-card-approval', handoffs: [],
      actions: [{ kind: 'approval', requestId }],
      detail: { cardTitle: approval.title, titleHash: sha256Hex(approval.title), materialHash, cardRead: workCardRead(cardId) },
      verifiesCurrentOwnerRequest: (a) => {
        const now = approvalAsk(svc, cardId);
        if (!now) return false; // approved, withdrawn, removed: resolved since the row was built
        // Edited but still waiting for approval: still a real ask, just not this hash. Unknown, not "no": kept as today.
        if (now.materialHash !== materialHash) throw new Error('card changed since the row was built');
        return a.kind === 'approval' && a.requestId === requestId;
      },
    };
  }
  const ask = questionAsk(svc, cardId);
  if (!ask) return null;
  const { card, q, options } = ask;
  const titleHash = sha256Hex(card.title);
  return {
    responsibility: 'owner-required', ownerAction: 'approve', presentation: 'work-card-question', handoffs: [],
    actions: [{ kind: 'answer', cardId, questionId: q.id, options, titleHash }],
    detail: { cardId, cardTitle: card.title, titleHash, question: q.text, cardRead: workCardRead(cardId) },
    verifiesCurrentOwnerRequest: (a) => {
      if (a.kind !== 'answer' || a.cardId !== cardId || a.questionId !== q.id || a.titleHash !== titleHash) return false;
      const now = questionAsk(svc, cardId);
      if (now && now.q.id === q.id && sha256Hex(now.card.title) === titleHash && now.options.length === options.length && now.options.every((o, i) => o === options[i])) return true;
      // A question still open on the card (replaced, retitled, or no longer admissible): still an ask, kept as today.
      const open = svc.view(cardId)?.card.openQuestion;
      if (open && typeof open.principal === 'object') throw new Error('question changed since the row was built');
      return false; // answered or withdrawn: resolved
    },
  };
}
