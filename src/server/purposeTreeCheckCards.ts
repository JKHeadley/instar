/**
 * Project Momentum S11: the tree check's owner card on the Work Board (docs/specs/project-momentum-s11-purpose-review.md
 * §8 "The card"). One server card per node (its id from src/core/PurposeTreeCheck.ts treeCardId), one question, one
 * Approve/Decline answer. An existing card is never created twice: a later slot that finds the same mismatch sends no
 * new notice. Mirrors priorityCardOps (momentumPriorityCard.ts) so the same calls run against the real board in tests.
 */
import type { WorkBoardService } from '../core/WorkBoardService.js';
import type { TreeCheckCards } from '../core/PurposeTreeCheck.js';

const SERVER_CARD = { kind: 'agent', server: true } as const;

export function treeCheckCardOps(svc: () => WorkBoardService | null): TreeCheckCards {
  return {
    open(i) {
      const s = svc();
      if (!s) return { ok: false };
      if (s.view(i.cardId)?.card.created) return { ok: true }; // one card per node: kept, updated by the board, no repeat notice
      const c = s.createCard(SERVER_CARD as never, {
        title: i.title, need: i.reviewerNote ? `Reviewer's note: ${i.reviewerNote}` : 'The purpose review found this plan item contradicts the plan you approved.',
        recommendation: 'Approve the change, or decline to keep the plan as approved.', whyYou: 'This node is an item of a plan you approved; only you can change it.',
        carrier: 'owner', outward: false, links: [],
        doneWhen: [{ id: 'answered', text: 'The owner approved or declined the plan change.', certify: 'agent-may-certify' }],
      }, { cardId: i.cardId, counted: true });
      if (!c.ok) return { ok: false };
      const q = s.setWaitingOn(SERVER_CARD as never, i.cardId, { principal: 'owner', question: { text: i.question } });
      return { ok: q.ok };
    },
    read(cardId) {
      const v = svc()?.view(cardId);
      if (!v || !v.card.created) return null;
      const c = v.card;
      const answers = c.questions.filter((q) => q.state === 'answered' && typeof q.answer === 'string').map((q) => q.answer as string);
      const tapped = !!c.approvedBy && c.approvedBy.source === 'tap';
      const yes = answers.some((a) => /^\s*(yes|approve|approved|ok)\b/i.test(a));
      return { answered: tapped || answers.length > 0, approved: tapped || yes };
    },
  };
}
