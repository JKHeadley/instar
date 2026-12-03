import { z } from 'zod';
import { isOwnerNeedsAskWithdrawn, type OwnerNeedsAskIdentity, type OwnerNeedsWithdrawal } from './OwnerNeedsWithdrawal.js';

const reference = z.string().regex(/^[A-Za-z0-9_.:-]{1,200}$/);
/** A Work Board card id (the board's own id shape). */
const cardId = z.string().regex(/^wc_[0-9a-f]{16}$/);
/** A choice the owner can tap: non-blank, bounded. Distinctness is checked on the list. */
const option = z.string().min(1).max(500).refine((s) => s.trim().length > 0);

/**
 * Fixed steps per reviewed instruction template (needs-you-owner-source-adapters §3). The map is closed:
 * a template not listed here is never rendered, and no source supplies its own steps.
 */
export const OWNER_NEEDS_INSTRUCTION_TEMPLATES = {
  'update-instar-phone': [
    'Open TestFlight on your iPhone and select Instar.',
    'Tap Update if TestFlight offers an update. If you see Open, you already have the latest version available to you.',
    'Open Instar again.',
  ],
  'subscription-signin-phone': [
    'Open the sign-in prompt on your phone.',
    'Approve it.',
    'Wait here; this item clears by itself.',
  ],
} as const satisfies Record<string, readonly string[]>;
export type OwnerNeedsInstructionTemplate = keyof typeof OWNER_NEEDS_INSTRUCTION_TEMPLATES;
const templateKeys = Object.keys(OWNER_NEEDS_INSTRUCTION_TEMPLATES) as [OwnerNeedsInstructionTemplate, ...OwnerNeedsInstructionTemplate[]];

const ownerAction = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('approval'), requestId: reference }),
  z.strictObject({ kind: z.literal('approval-batch'), disclosureId: reference }),
  z.strictObject({ kind: z.literal('credential'), requestId: reference }),
  z.strictObject({ kind: z.literal('instructions'), template: z.enum(templateKeys) }),
  // A choice among a Work Board question's fixed options; executed through `work-card-tap` `answer` (§3).
  z.strictObject({
    kind: z.literal('answer'), cardId, questionId: reference,
    options: z.array(option).min(1).max(12).refine((o) => new Set(o.map((s) => s.trim())).size === o.length),
    titleHash: z.string().regex(/^[0-9a-f]{64}$/),
  }),
]);

export type OwnerNeedsActionKind = 'approve' | 'credential' | 'physical';

type SourceAction = z.infer<typeof ownerAction>;
/** Every validated source action; instructions carry their template, never steps, until admitted. */
export type OwnerNeedsSourceAction = SourceAction;
type OwnerNeedsReferenceAction = Exclude<SourceAction, { kind: 'instructions' }>;
export type OwnerNeedsAction = OwnerNeedsReferenceAction |
  { kind: 'instructions'; steps: string[] };

const presentations = {
  'trust-change': { action: 'approval', title: 'Review a trust change', why: 'Your device approval is required before this change can be applied.' },
  'project-completion': { action: 'approval-batch', title: 'Review project completion', why: 'Your decision is needed to finish the projects in this request.' },
  'credential-request': { action: 'credential', title: 'Provide a credential', why: 'The agent needs you to enter a credential in the protected form.' },
  'update-instar-phone': { action: 'instructions', title: 'Update Instar on your phone', why: 'This update requires you to open TestFlight.' },
  // needs-you-owner-source-adapters §3: copy is fixed per key (Frontloaded Decision 9).
  'code-owner-approval': { action: 'approval', title: 'Approve a change only you can approve', why: 'These files need your review before the change can merge.' },
  'work-card-approval': { action: 'approval', title: 'Approve a card before the agent starts', why: 'The agent needs your approval to start this work.' },
  'work-card-question': { action: 'answer', title: 'Answer a question about your project', why: 'The project needs your choice to continue.' },
  'subscription-signin-phone': { action: 'instructions', title: 'Approve the sign-in on your phone', why: 'Only you can approve this sign-in.' },
} as const;

export type OwnerNeedsPresentation = keyof typeof presentations;
/** The presentation keys whose schema 2 row carries a typed `detail` object (§3). */
export const OWNER_NEEDS_DETAIL_PRESENTATIONS: ReadonlySet<OwnerNeedsPresentation> = new Set(['work-card-approval', 'work-card-question', 'subscription-signin-phone', 'code-owner-approval']);

export function ownerNeedsPresentation(template: unknown, action: OwnerNeedsAction['kind']) {
  if (typeof template !== 'string' || !Object.hasOwn(presentations, template)) return null;
  const copy = presentations[template as OwnerNeedsPresentation];
  if (copy.action !== action) return null;
  return { key: template as OwnerNeedsPresentation, title: copy.title, why: copy.why, detail: null };
}

/**
 * Schema 2's typed `detail` (§3, appendix). Quoted data from the source record, never copy: the untruncated
 * card title and its hash, the question text, and the card's existing read path. The code-owner row carries
 * the pull request fields the Apple app needs before it offers its approve button.
 */
export type OwnerNeedsDetail =
  | { cardId?: string; cardTitle: string; titleHash: string; materialHash?: string; question?: string; cardRead: string }
  | { account: string; machine: string }
  | { pr: number; headSha: string; prTitle: string; prSummary: string; githubUrl: string; approveAvailable: boolean };

export interface OwnerNeedsCandidate {
  /** Resolved by the source's authority rather than supplied by untrusted card text. */
  responsibility: 'agent' | 'owner-required' | 'unknown';
  actions: readonly unknown[];
  ownerAction?: OwnerNeedsActionKind;
  /** Reviewed, action-specific copy selected by the source for the exact request. */
  presentation?: OwnerNeedsPresentation;
  /** Typed detail for presentations that carry one (schema 2 only). */
  detail?: OwnerNeedsDetail;
  /** Resolve the validated reference against current request and owner authority on each read; called for every kind. */
  verifiesCurrentOwnerRequest?: (action: SourceAction) => boolean;
  /** Legacy destination or alternate action that would still send the owner away. */
  handoffs: readonly string[];
  /** The source supplies the exact current identity and its verified withdrawal lookup. */
  withdrawal?: { ask: OwnerNeedsAskIdentity; record: OwnerNeedsWithdrawal | null };
}

export type OwnerNeedsAdmission =
  | { disposition: 'show'; ownerAction: OwnerNeedsActionKind; action: OwnerNeedsAction; /** The reviewed template an instructions action came from. */ template?: OwnerNeedsInstructionTemplate }
  | { disposition: 'route-to-agent' | 'withdrawn' }
  | { disposition: 'hold'; reason: 'owner-dependency-unknown' | 'handoff' | 'action-required' | 'invalid-action' | 'request-unavailable' | 'source-unavailable' };

/** Shared owner projection floor. A hold never edits or authorizes the source. */
export function admitOwnerNeedsCard(candidate: OwnerNeedsCandidate): OwnerNeedsAdmission {
  if (candidate.withdrawal && isOwnerNeedsAskWithdrawn(candidate.withdrawal.ask, candidate.withdrawal.record)) {
    return { disposition: 'withdrawn' };
  }
  if (candidate.responsibility === 'agent') return { disposition: 'route-to-agent' };
  if (candidate.responsibility !== 'owner-required') return { disposition: 'hold', reason: 'owner-dependency-unknown' };
  if (candidate.handoffs.length > 0) return { disposition: 'hold', reason: 'handoff' };
  if (candidate.actions.length !== 1) return { disposition: 'hold', reason: 'action-required' };

  const action = ownerAction.safeParse(candidate.actions[0]);
  if (!action.success) return { disposition: 'hold', reason: 'invalid-action' };
  const kind: OwnerNeedsActionKind = action.data.kind === 'instructions' ? 'physical' : action.data.kind === 'credential' ? 'credential' : 'approve';
  if (candidate.ownerAction !== kind) return { disposition: 'hold', reason: 'invalid-action' };
  // Every kind, instructions included, is re-checked against the source's live request (§3).
  try {
    if (candidate.verifiesCurrentOwnerRequest?.(action.data) !== true) return { disposition: 'hold', reason: 'request-unavailable' };
  } catch {
    return { disposition: 'hold', reason: 'source-unavailable' };
  }
  if (action.data.kind === 'instructions') {
    return { disposition: 'show', ownerAction: kind, action: { kind: 'instructions', steps: [...OWNER_NEEDS_INSTRUCTION_TEMPLATES[action.data.template]] }, template: action.data.template };
  }
  return { disposition: 'show', ownerAction: kind, action: action.data };
}
