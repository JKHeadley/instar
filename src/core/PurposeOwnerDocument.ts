/**
 * Project Momentum S11: the owner document and the shadow document (docs/specs/project-momentum-s11-purpose-review.md
 * §10 "Owner surface and accuracy", F8; §5 "Findings go to the requester").
 *
 * After each daily full review, one plain-language document per owner, covering only the projects that owner owns or
 * has a signed share for. Anything built from a source the reader cannot read is absent: no placeholder, date or count.
 * The document is informational: it carries no decision ask and never enters Needs-you (held decisions appear only by
 * reference; their asks live on their own cards). During the paired run it goes to Project Alignment instead of the
 * owner (the shadow document). The summary goes to the notification feed under the `purpose-review` category; whether it
 * is pushed into a conversation is the category's setting, never this code's.
 */
import { safeFailureClass } from './safeErrorDetail.js';
import type { PurposeExtension, PurposePassContext, PurposeProjectResult } from './PurposeReviewService.js';
import type { SlotPlan } from './PurposeSchedule.js';
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';
import { trendFindings, routedRequesters } from './PurposeVerdict.js';
import { accuracySummary } from './PurposeOutcomes.js';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';

export interface OwnerDocumentDeps {
  /** The owners (and signed-share holders) of a project; empty means no one gets it. */
  ownersFor: (conversationKey: string) => string[];
  /** May this person read material carrying this access scope? Unknown is no. */
  mayRead: (owner: string, access: unknown) => boolean;
  /** The documents feature (DocumentService behind POST /docs, src/server/documentRoutes.ts). */
  publishDoc: (input: { owner: string; title: string; markdown: string }) => { ok: boolean; id?: string };
  /** During the paired run: Project Alignment's recipient id, or null when none is set (then nothing is published). */
  shadowRecipient: () => string | null;
  /** The notification feed (category `purpose-review`): feed by default, pushed only if the owner turned it on. */
  notify: (category: 'purpose-review', text: string) => void;
  /** A project's registry name (the registry's title, never a session name). */
  titleOf?: (conversationKey: string) => string | null;
}

const bodiesOf = (entries: ReadonlyArray<MomentumUnionEntry>, type: string) => entries.filter((e) => e.data.recordType === type).map((e) => (e.data.body ?? {}) as Record<string, unknown>);

/** The paired run is on until the cutover record says the built-in has taken over (§Retirement step 3). */
export function pairedRunActive(entries: ReadonlyArray<MomentumUnionEntry>): boolean {
  const cut = entries.filter((e) => e.data.recordType === 'momentum-state' && (e.data.body as { kind?: unknown } | undefined)?.kind === 'cutover')
    .map((e) => e.data.body as { mode?: unknown; at?: unknown }).sort((a, b) => Date.parse(String(b.at)) - Date.parse(String(a.at)))[0];
  return !cut || cut.mode !== 'builtin';
}

/** Plain language only: no commands, file paths, code marks or session-looking names (§10). */
export function plain(text: string): string {
  return String(text ?? '')
    .replace(/`+/g, '')
    .replace(/(^|\s)(?:~|\.{1,2})?\/[\w.\-/]+/g, '$1')
    .replace(/\b(?:curl|git|gh|npm|pnpm|node)\s+\S+/gi, '')
    .replace(/\bhttps?:\/\/\S+/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const VERDICT_WORDS: Record<string, string> = {
  aligned: 'on purpose', partly: 'partly on purpose: on-purpose work shipped alongside substantial side work',
  drifted: 'drifting from its purpose', 'no-delivery-observed': 'nothing shipped in this period', 'not-started': 'not started yet',
  unreachable: 'its session could not be reached, so nothing could be read from it',
  finished: 'finished', paused: 'paused', closed: 'closed', 'couldnt-check': 'could not be checked today',
};

/** The verdict sentence, with the two required qualifications (§5 Precedence, Support-only delivery). */
export function verdictSentence(verdict: string, held: ReadonlyArray<string>, supportOnly: boolean): string {
  let s = VERDICT_WORDS[verdict] ?? verdict;
  if (verdict === 'drifted' && held.includes('partly')) s = 'drifting, though some on-purpose work shipped';
  if (supportOnly) s += '. Only support work shipped';
  return `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;
}

const REQUESTER_WORDS = (r: string, titleOf: (k: string) => string | null) =>
  r === 'chief-of-staff' ? 'the Chief of Staff' : r === 'owner' ? 'you' : r === 'momentum' ? 'Project Momentum' : r.startsWith('project:') ? (titleOf(r.slice(8)) ?? 'another project') : 'someone';

interface ProjectView { key: string; title: string; lines: string[] }

/** One project's section for one reader, or null when the reader may not see it. */
export function projectSection(owner: string, r: PurposeProjectResult, entries: ReadonlyArray<MomentumUnionEntry>, d: Pick<OwnerDocumentDeps, 'mayRead' | 'titleOf'>): ProjectView | null {
  const titleOf = (k: string) => d.titleOf?.(k) ?? null;
  // The verdict carries the most restrictive access of its sources (§3): a reader without it sees nothing of the project.
  if (!d.mayRead(owner, r.facts.access)) return null;
  const title = plain(titleOf(r.key) ?? 'A project');
  const lines: string[] = [];
  const quotes = r.facts.direction.filter((q) => q.verified && d.mayRead(owner, q.access));
  if (quotes.length) {
    lines.push('What you asked for, in your words:');
    for (const q of quotes.slice(0, 4)) lines.push(`> ${q.text}`);
  }
  lines.push(verdictSentence(r.outcome.verdict, r.outcome.held, r.outcome.supportOnly));
  if (r.outcome.couldntCheck) lines.push(`Why it could not be checked: ${plain(r.outcome.couldntCheck)}.`);
  const dels = bodiesOf(entries, 'purpose-deliverable').filter((b) => b.conversationKey === r.key && b.state !== 'closed').slice(-3);
  for (const del of dels) lines.push(`Next deliverable proposed: ${plain(String(del.what))}, by ${String(del.proposedDate)} (not yet confirmed by the project).`);
  const blockers = (bodiesOf(entries, 'purpose-verdict').find((v) => v.slotId === r.slot.slotId && v.conversationKey === r.key)?.blockers as unknown[] | undefined) ?? [];
  if (blockers.length) lines.push('It is held up by something outside its own work, which is not counted as drift.');
  const unattributed = ((r.evidence.coverage as { unattributed?: unknown[] }).unattributed ?? []).length;
  if (unattributed) lines.push(`${unattributed} merged change${unattributed === 1 ? '' : 's'} in this period could not be credited to any project.`);
  const substantial = r.outcome.held.includes('drifted') || r.outcome.held.includes('partly');
  for (const req of routedRequesters(r.outcome, substantial)) {
    lines.push(`Requests from ${REQUESTER_WORDS(req, titleOf)} pulled this project off its purpose; that work belongs elsewhere.`);
  }
  // Trend against the previous daily review of the same project.
  const prev = bodiesOf(entries, 'purpose-verdict').filter((v) => v.conversationKey === r.key && typeof v.slotId === 'string' && v.slotId.startsWith('daily-') && v.slotId < r.slot.slotId)
    .sort((a, b) => String(b.slotId).localeCompare(String(a.slotId)))[0];
  const sideNow = r.outcome.items.filter((i) => i.class === 'side-quest').length;
  const trends = trendFindings({ verdict: r.outcome.verdict, supportOnly: r.outcome.supportOnly, sideQuestCount: sideNow, missedDate: false, commitmentsUnknown: r.outcome.held.includes('commitments-unknown') },
    prev ? { verdict: String(prev.verdict), supportOnly: prev.supportOnly === true, sideQuestCount: Array.isArray(prev.items) ? (prev.items as Array<{ class?: unknown }>).filter((i) => i.class === 'side-quest').length : 0 } : null);
  const TREND: Record<string, string> = { 'missed-date': 'A deliverable date was missed.', 'worsened-verdict': 'This is worse than yesterday.', 'grown-side-quest': 'Side work grew since yesterday.', 'support-only-consecutive': 'Only support work shipped on consecutive days.' };
  for (const t of trends) lines.push(TREND[t] ?? t);
  const held = bodiesOf(entries, 'purpose-held-decision').filter((h) => h.conversationKey === r.key && (h.state === undefined || h.state === 'open'));
  // By reference only: the ask is on its card, never here.
  if (held.length) lines.push(`A decision about this project is waiting on its own card (${held.map((h) => String(h.action).replace(/-/g, ' ')).join(', ')}).`);
  return { key: r.key, title, lines };
}

/** Build one reader's document. Returns null when the reader may see no project at all. */
export function buildOwnerDocument(input: { owner: string; slot: SlotPlan; results: ReadonlyArray<PurposeProjectResult>; entries: ReadonlyArray<MomentumUnionEntry>; ownersFor: OwnerDocumentDeps['ownersFor']; mayRead: OwnerDocumentDeps['mayRead']; titleOf?: OwnerDocumentDeps['titleOf']; slotVerdicts: ReadonlyArray<Record<string, unknown>> }): { title: string; markdown: string; projects: number } | null {
  const mine = input.results.filter((r) => input.ownersFor(r.key).includes(input.owner));
  const sections = mine.map((r) => projectSection(input.owner, r, input.entries, input)).filter((s): s is ProjectView => !!s);
  const mineCouldnt = input.slotVerdicts.filter((v) => v.verdict === 'couldnt-check' && input.ownersFor(String(v.conversationKey)).includes(input.owner) && input.mayRead(input.owner, v.access));
  const allCouldnt = input.slotVerdicts.length > 0 && input.slotVerdicts.every((v) => v.verdict === 'couldnt-check');
  if (!sections.length && !mineCouldnt.length && !allCouldnt) return null;
  const date = input.slot.folderDate ?? input.slot.slotId.replace(/^daily-/, '');
  const pretty = /^\d{8}$/.test(date) ? `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}` : date;
  const out: string[] = [`# Daily purpose review, ${pretty}`, '', 'This is for your information. Nothing here needs an answer.', ''];
  if (allCouldnt) out.push('Today\'s review could not judge any project. Momentum is still reading yesterday\'s review until it is more than 36 hours old.', '');
  for (const s of sections) { out.push(`## ${s.title}`, '', ...s.lines, ''); }
  if (mineCouldnt.length && !allCouldnt) out.push(`${mineCouldnt.length} of your project${mineCouldnt.length === 1 ? '' : 's'} could not be checked today.`, '');
  const acc = accuracySummary(input.entries, new Set(mine.map((r) => r.key)));
  if (acc.total) {
    out.push('## How accurate the review has been', '');
    out.push(`Of the verdicts you looked at, ${acc.corrected} of ${acc.assessed} were later corrected (${acc.assessed} assessed out of ${acc.total}; the other ${acc.unknown} are unknown, not counted as right).`);
    if (acc.briefsSettled) out.push(`${acc.briefsFollowedByDelivery} of ${acc.briefsSettled} corrections sent to projects were followed by delivery. That shows they happened together, not that the correction caused it.`);
    out.push('');
  }
  return { title: `Daily purpose review, ${pretty}`, markdown: out.join('\n').trim() + '\n', projects: sections.length };
}

/** The afterSlot extension: on daily slots, one document per owner (or to Project Alignment during the paired run). */
export function ownerDocumentExtension(d: OwnerDocumentDeps): PurposeExtension {
  return {
    name: 'owner-document',
    afterSlot: (ctx: PurposePassContext, slot: SlotPlan, results: PurposeProjectResult[]) => {
      if (slot.kind !== 'daily') return;
      const slotVerdicts = bodiesOf(ctx.entries, 'purpose-verdict').filter((v) => v.slotId === slot.slotId);
      const owners = [...new Set([...results.map((r) => r.key), ...slotVerdicts.map((v) => String(v.conversationKey))].flatMap((k) => d.ownersFor(k)))];
      const shadow = pairedRunActive(ctx.entries);
      const recipient = shadow ? d.shadowRecipient() : null;
      let docs = 0; let onPurpose = 0; let drifting = 0;
      for (const r of results) { if (r.outcome.verdict === 'aligned' || r.outcome.verdict === 'partly') onPurpose++; if (r.outcome.verdict === 'drifted') drifting++; }
      for (const owner of owners) {
        const doc = buildOwnerDocument({ owner, slot, results, entries: ctx.entries, ownersFor: d.ownersFor, mayRead: d.mayRead, titleOf: d.titleOf, slotVerdicts });
        if (!doc) continue;
        if (shadow && !recipient) continue; // paired run with no Project Alignment recipient: nothing reaches the owner
        try {
          const r = d.publishDoc({ owner: shadow ? recipient! : owner, title: shadow ? `${doc.title} (shadow for ${owner})` : doc.title, markdown: doc.markdown });
          if (r.ok) docs++;
        } catch (e) {
          momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.ownerDocument', primary: 'Publish the daily purpose review document', fallback: 'Skip this reader\'s document for today', reason: safeFailureClass(e), impact: 'This reader gets no purpose review document today; the records are unchanged.' }, owner);
        }
      }
      if (docs && !shadow) {
        try { d.notify('purpose-review', `Today's purpose review is ready: ${onPurpose} project${onPurpose === 1 ? '' : 's'} on purpose, ${drifting} drifting.`); } catch { /* @silent-fallback-ok: a failed feed notice leaves the document itself in place */ }
      }
    },
  };
}
