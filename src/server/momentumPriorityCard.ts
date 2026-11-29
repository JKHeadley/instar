/**
 * Project Momentum's daily priority card on the Work Board (spec §2): open it as a server card with one question to
 * the owner, read its state back, and ask again when an answer can't be read. Kept apart from the runtime so the
 * same calls run against the real WorkBoardService in tests.
 */
import type { WorkBoardService } from '../core/WorkBoardService.js';

const SERVER_CARD = { kind: 'agent', server: true } as const;

export function priorityCardOps(svc: () => WorkBoardService | null) {
  return {
    openCard(i: { cardId: string; title: string; need: string; question: string; recommendation: string; whyYou: string }): { ok: boolean; error?: string } {
      const s = svc();
      if (!s) return { ok: false, error: 'work-board-off' };
      if (s.view(i.cardId)?.card.created) return { ok: false, error: 'exists' };
      // A server card: a `wc_` id derived from the date (as the Chief of Staff's wait cards do), no covers key.
      const c = s.createCard(SERVER_CARD as never, { title: i.title, need: i.need, recommendation: i.recommendation, whyYou: i.whyYou, carrier: 'owner', outward: false, links: [],
        doneWhen: [{ id: 'answered', text: 'The owner answered which suggestions they agree with.', certify: 'agent-may-certify' }] }, { cardId: i.cardId, counted: true });
      if (!c.ok) return { ok: false, error: (c as { error?: string }).error ?? 'refused' };
      const q = s.setWaitingOn(SERVER_CARD as never, i.cardId, { principal: 'owner', question: { text: i.question } });
      return q.ok ? { ok: true } : { ok: false, error: (q as { error?: string }).error ?? 'question-refused' };
    },
    readCard(cardId: string): { answers: string[]; approved: boolean; closed: boolean; openQuestion: boolean } | null {
      const v = svc()?.view(cardId);
      if (!v || !v.card.created) return null;
      const c = v.card;
      return {
        answers: c.questions.filter((q) => q.state === 'answered' && typeof q.answer === 'string').map((q) => q.answer as string),
        approved: !!c.approvedBy && c.approvedBy.source === 'tap', closed: !!c.closeout || c.done || c.archives.length > 0 || !!c.redacted, openQuestion: !!c.openQuestion,
      };
    },
    askAgain(cardId: string, question: string): { ok: boolean } {
      const s = svc();
      const cur = s?.view(cardId)?.card;
      if (!s || !cur || cur.closeout || cur.done || cur.archives.length > 0 || cur.redacted) return { ok: false }; // never re-ask on a closed card
      const open = cur.openQuestion;
      const r = s.setWaitingOn(SERVER_CARD as never, cardId, { principal: 'owner', question: { text: question }, ...(open ? { supersedes: open.id, reason: 'The answer could not be read.' } : {}) });
      return { ok: r.ok };
    },
  };
}
