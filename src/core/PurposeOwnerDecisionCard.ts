/**
 * Project Momentum S11: the owner's asks (docs/specs/project-momentum-s11-purpose-review.md §8 Lifecycle actions, "The
 * card", F8a, F22; case 77).
 *
 * Two pass extensions:
 * - `closePolicyCardExtension` (Open question 2, F22): before the dispatch cutover, and only once, one Work Board decision
 *   card asks the owner whether review-proposed closes keep waiting for him. The hold stays until he answers; his verified
 *   answer is recorded as a `purpose-close-policy` entry on `momentum-state`, and that record is the setting.
 * - `heldDecisionExtension` (§8): in dispatch mode only, a review-proposed close or merge becomes a `purpose-held-decision`
 *   with one card in the fixed vocabulary; it is applied only on the owner's verified yes. Pause, resume, rebind and split
 *   are carried out only when the recorded role covers them, and are otherwise reported as proposals. Nothing happens in
 *   observe mode.
 *
 * The cards go through the Work Board's server-card calls (src/server/momentumPriorityCard.ts `priorityCardOps`); a card's
 * "verified" answer is the board's own record of the owner's tap or typed answer, never a session's claim.
 */
import { sha256Hex } from './PurposeReviewRecords.js';
import { buildHeldDecisionCard } from './PurposeBrief.js';
import { closePolicy, cutoverMode } from './PurposeCutover.js';
import type { LifecycleProposal } from './PurposeVerdict.js';
import type { PurposeExtension, PurposePassContext, PurposeProjectResult } from './PurposeReviewService.js';
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';

/** The Work Board calls (priorityCardOps). */
export interface OwnerCardOps {
  openCard(i: { cardId: string; title: string; need: string; question: string; recommendation: string; whyYou: string }): { ok: boolean; error?: string };
  readCard(cardId: string): { answers: string[]; approved: boolean; closed: boolean; openQuestion: boolean } | null;
  askAgain(cardId: string, question: string): { ok: boolean };
}

export const CLOSE_POLICY_CHOICES = {
  hold: 'Keep holding review-proposed closes for you',
  'cos-may-close': 'Let the Chief of Staff close projects the review finds abandoned',
} as const;
export const CLOSE_POLICY_QUESTION = `When the daily purpose review proposes closing a project, should it keep waiting for you? Reply A to keep holding review-proposed closes for you, or B to let the Chief of Staff close projects the review finds abandoned. Merges always wait for you.`;
/** Server cards use a `wc_` id (the Work Board refuses others, as the S8 card found). */
export const CLOSE_POLICY_CARD_ID = `wc_${sha256Hex('purpose-close-policy').slice(0, 24)}`;

const bodies = (entries: ReadonlyArray<MomentumUnionEntry>, type: string) => entries.filter((e) => e.data.recordType === type).map((e) => (e.data.body ?? {}) as Record<string, unknown>);

/** Read the owner's answer strictly: A / B, or the choice words; an approving tap is the recommendation (hold). */
export function parseClosePolicyAnswer(card: { answers: string[]; approved: boolean } | null): 'hold' | 'cos-may-close' | 'unreadable' | null {
  if (!card) return null;
  const a = card.answers.at(-1)?.trim().toLowerCase() ?? '';
  if (a) {
    if (/^(a|a\.|keep|hold|keep holding\b.*)$/.test(a) || a.startsWith('keep holding')) return 'hold';
    if (/^(b|b\.)$/.test(a) || a.startsWith('let the chief of staff')) return 'cos-may-close';
    return 'unreadable';
  }
  return card.approved ? 'hold' : null;
}

export function closePolicyCardExtension(d: { cards: () => OwnerCardOps | null }): PurposeExtension {
  return {
    name: 'closePolicyCard',
    onTick: (ctx: PurposePassContext) => {
      if (closePolicy(ctx.entries)) return; // answered: the recorded answer is the setting
      if (cutoverMode(ctx.entries) === 'builtin' && !asked(ctx.entries)) return; // asked only before cutover
      const cards = d.cards();
      if (!cards) return;
      if (!asked(ctx.entries)) {
        const r = cards.openCard({
          cardId: CLOSE_POLICY_CARD_ID, title: 'Daily purpose review: should proposed closes wait for you?',
          need: 'One answer from you before the review starts acting on its findings.', question: CLOSE_POLICY_QUESTION,
          recommendation: CLOSE_POLICY_CHOICES.hold, whyYou: 'Closing a project ends its tracking until it is reopened; only you can decide whether the Chief of Staff may do that on the review\'s word.',
        });
        if (r.ok || r.error === 'exists') ctx.write({ type: 'momentum-state', conversationKey: 'momentum:agent', keyParts: ['purpose-close-policy-asked'], body: { kind: 'purpose-close-policy-asked', at: ctx.now, cardId: CLOSE_POLICY_CARD_ID } });
        return;
      }
      const ans = parseClosePolicyAnswer(cards.readCard(CLOSE_POLICY_CARD_ID));
      if (ans === 'hold' || ans === 'cos-may-close') {
        ctx.write({ type: 'momentum-state', conversationKey: 'momentum:agent', keyParts: ['purpose-close-policy', String(ctx.now)], body: { kind: 'purpose-close-policy', policy: ans, at: ctx.now, cardId: CLOSE_POLICY_CARD_ID } });
      } else if (ans === 'unreadable') cards.askAgain(CLOSE_POLICY_CARD_ID, `${CLOSE_POLICY_QUESTION} (Please reply A or B.)`);
    },
  };
}

function asked(entries: ReadonlyArray<MomentumUnionEntry>): boolean {
  return bodies(entries, 'momentum-state').some((b) => b.kind === 'purpose-close-policy-asked');
}

/** The stable id and card id of one held decision (one card per project, action and target). */
export function heldDecisionIds(key: string, action: string, target: string | null): { decisionId: string; cardId: string } {
  const h = sha256Hex(`purpose-held\u0000${key}\u0000${action}\u0000${target ?? ''}`);
  return { decisionId: `hd-${h.slice(0, 32)}`, cardId: `wc_${h.slice(0, 24)}` };
}

const YES = /^(yes|y|approve|approved|ok|okay|do it|go ahead)\b/i;
const NO = /^(no|n|decline|declined|don't|do not|keep it)\b/i;

export interface HeldDecisionDeps {
  cards: () => OwnerCardOps | null;
  /** The parsed lifecycle proposal for a project's verdict (the verdict call's `lifecycleProposal`). */
  proposalFor: (r: PurposeProjectResult) => LifecycleProposal | null;
  /** A registry project's display name, for the card's fixed vocabulary. */
  nameOf: (key: string) => string;
  /** Does the agent's recorded role, or a standing owner policy, cover this reversible action? */
  roleCovers: (action: 'pause' | 'resume' | 'rebind' | 'split', key: string) => boolean;
  /** Carry out a lifecycle action (the Chief of Staff's lifecycle path). Called only on the owner's yes or a covered role. */
  applyLifecycle: (key: string, action: LifecycleProposal['action'], target: string | null) => Promise<{ ok: boolean }> | { ok: boolean };
  /** Hand a close to the Chief of Staff when the owner chose `cos-may-close` (F22). */
  cosRequest?: (key: string, text: string) => void;
}

export function heldDecisionExtension(d: HeldDecisionDeps): PurposeExtension {
  return {
    name: 'heldDecisions',
    afterProject: async (ctx: PurposePassContext, r: PurposeProjectResult) => {
      if (ctx.mode !== 'dispatch') return; // observe mode: no card, no lifecycle action (F19)
      const p = d.proposalFor(r);
      if (!p) return;
      const target = p.target ?? null;
      if (p.action === 'close' || p.action === 'merge-into') {
        // A merge is always held (irreversible). A close is held unless the owner chose to let the Chief of Staff close.
        if (p.action === 'close' && closePolicy(ctx.entries) === 'cos-may-close' && d.cosRequest) {
          d.cosRequest(r.key, `The daily purpose review proposes closing ${d.nameOf(r.key)}. The owner's standing answer lets you decide; close it under your recorded role only if you verify it is abandoned.`);
          ctx.write({ type: 'purpose-outcome', conversationKey: r.key, keyParts: ['close-to-cos', r.slot.slotId], body: { subjectType: 'verdict', subjectRef: r.verdictRef, leaseEpoch: ctx.epoch, outcome: 'close-handed-to-chief-of-staff', at: ctx.now } });
          return;
        }
        const ids = heldDecisionIds(r.key, p.action, target);
        const already = bodies(ctx.entries, 'purpose-held-decision').some((b) => b.decisionId === ids.decisionId);
        if (already) return; // one card per decision, deduplicated across slots
        const card = buildHeldDecisionCard({ action: p.action, projectName: d.nameOf(r.key), targetName: target ? d.nameOf(target) : null, note: r.reviewerNote });
        const cards = d.cards();
        const opened: { ok: boolean; error?: string } = cards ? cards.openCard({ cardId: ids.cardId, title: card.title, need: 'Your yes or no on one action the daily purpose review proposes.', question: card.question, recommendation: `Reviewer's note: ${card.reviewerNote || '(none)'}`, whyYou: p.action === 'merge-into' ? 'A merge cannot be undone.' : 'A review-proposed close waits for you (your recorded choice).' }) : { ok: false };
        // No card (the board off or refusing): no record either, so the next slot asks again; never a silent hold.
        if (!opened.ok && opened.error !== 'exists') return;
        ctx.write({ type: 'purpose-held-decision', conversationKey: r.key, keyParts: [ids.decisionId, 'open'], body: { conversationKey: r.key, decisionId: ids.decisionId, leaseEpoch: ctx.epoch, action: p.action === 'close' ? 'close' : 'merge-into', targets: [r.key, ...(target ? [target] : [])], cardId: ids.cardId, note: card.reviewerNote, state: 'open', at: ctx.now } });
        return;
      }
      // Reversible actions: within the recorded role only, always reported; otherwise reported as a proposal.
      const covered = d.roleCovers(p.action, r.key);
      if (covered) await d.applyLifecycle(r.key, p.action, target);
      ctx.write({ type: 'purpose-outcome', conversationKey: r.key, keyParts: ['lifecycle', p.action, r.slot.slotId], body: { subjectType: 'verdict', subjectRef: r.verdictRef, leaseEpoch: ctx.epoch, outcome: covered ? `lifecycle-done:${p.action}` : `lifecycle-proposal:${p.action}`, at: ctx.now } });
    },
    onTick: async (ctx: PurposePassContext) => {
      if (ctx.mode !== 'dispatch') return;
      const cards = d.cards();
      if (!cards) return;
      const rows = bodies(ctx.entries, 'purpose-held-decision');
      const settled = new Set(rows.filter((b) => b.state === 'approved' || b.state === 'declined').map((b) => String(b.decisionId)));
      for (const b of rows.filter((x) => x.state === 'open' && !settled.has(String(x.decisionId)))) {
        const c = cards.readCard(String(b.cardId));
        if (!c) continue;
        const last = c.answers.at(-1)?.trim() ?? '';
        const yes = c.approved || YES.test(last);
        const no = !yes && (NO.test(last) || (c.closed && !c.approved));
        if (!yes && !no) continue;
        const key = String(b.conversationKey);
        const targets = Array.isArray(b.targets) ? b.targets as string[] : [];
        if (yes) await d.applyLifecycle(key, b.action === 'close' ? 'close' : 'merge-into', targets[1] ?? null);
        ctx.write({ type: 'purpose-held-decision', conversationKey: key, keyParts: [String(b.decisionId), yes ? 'approved' : 'declined'], body: { ...b, leaseEpoch: ctx.epoch, state: yes ? 'approved' : 'declined', at: ctx.now } });
      }
    },
  };
}
