/**
 * Project Momentum S11: briefs and held-decision cards from fixed templates (spec §8 "Briefs come from a fixed
 * template", "The card", F8a).
 *
 * A brief has five fixed headings in a fixed order. Only verified direction spans (each with its message reference),
 * structured verdict fields, the deliverable record, registry project names and ONE labelled reviewer's note (at most
 * 600 characters, passed through the inert-text and credential scrubbers) appear. No project-written text and no evidence
 * excerpt ever does. Every item must pass the source-access check for everyone in the brief's conversation; an item that
 * fails is left out.
 */
import { inertText } from './ChiefOfStaffWaitCards.js';
import { scrubForStore } from './durableSecretScrub.js';
import { sha256Hex } from './PurposeReviewRecords.js';

/** The reviewer's note cap: may be lowered, never raised, and only through a reviewed change (Fixed limits). */
export const REVIEWER_NOTE_MAX = 600;
export const BRIEF_HEADINGS = [
  'The purpose, in the owner\'s words',
  'What was found',
  'The next deliverable and date',
  'Where side-quest work belongs',
  'Reviewer\'s note',
] as const;

export type BriefStage = 'drifted' | 'not-started' | 'correction' | 'requester' | 're-ask';

/** One brief per audience per project per slot: the stable id (§8 Sending a brief). */
export function briefIdFor(conversationKey: string, slotId: string, stage: BriefStage, audience: string): string {
  return `brief-${sha256Hex(`purpose-brief\u0000${conversationKey}\u0000${slotId}\u0000${stage}\u0000${audience}`).slice(0, 40)}`;
}

export interface BriefInput {
  /** Verified direction spans only; a failing quote arrives already replaced by its placeholder. */
  purpose: Array<{ messageId: string; text: string; verified: boolean; access: unknown }>;
  verdict: string;
  /** Items by reference and class only (never their excerpts). */
  items: Array<{ ref: string; class: string; access: unknown }>;
  nextDeliverable: { what: string; date: string | null } | null;
  /** Registry project names only. */
  sideQuestHomes: string[];
  reviewerNote: string;
  /** May everyone in the destination conversation read this source? False or unknown leaves the item out. */
  audienceMayRead: (access: unknown) => boolean;
}

/** Scrub the one free-text field: inert (no live markup or commands), credentials removed, capped. */
export function scrubReviewerNote(note: string): string {
  const inert = inertText(String(note ?? ''));
  const s = scrubForStore(inert, { maxBytes: 4 * 1024 }).text;
  return s.length > REVIEWER_NOTE_MAX ? `${s.slice(0, REVIEWER_NOTE_MAX - 1)}…` : s;
}

/** Build the brief text. Model text appears only under the labelled last heading. */
export function buildBrief(b: BriefInput): { text: string; leftOut: number } {
  let leftOut = 0;
  const quotes = b.purpose.filter((q) => { const ok = b.audienceMayRead(q.access); if (!ok) leftOut++; return ok; });
  const items = b.items.filter((i) => { const ok = b.audienceMayRead(i.access); if (!ok) leftOut++; return ok; });
  const ref = (s: string) => s.replace(/[^\w.:#/-]/g, '').slice(0, 120);
  const lines: string[] = ['[Project Momentum purpose review: automated, not the owner\'s words except where quoted]'];
  lines.push(`## ${BRIEF_HEADINGS[0]}`);
  if (!quotes.length) lines.push('(no verified owner direction to quote)');
  for (const q of quotes) lines.push(q.verified ? `> "${q.text}" (message ${ref(q.messageId)})` : `> quote could not be verified (message ${ref(q.messageId)})`);
  lines.push(`## ${BRIEF_HEADINGS[1]}`);
  lines.push(`Verdict: ${ref(b.verdict)}`);
  for (const i of items) lines.push(`- ${ref(i.ref)}: ${ref(i.class)}`);
  lines.push(`## ${BRIEF_HEADINGS[2]}`);
  lines.push(b.nextDeliverable ? `${inertText(b.nextDeliverable.what).slice(0, 400)}${b.nextDeliverable.date ? ` by ${b.nextDeliverable.date}` : ' (no date confirmed yet; confirm it with a milestone node carrying its purposeDeliverableId)'}` : '(none proposed)');
  lines.push(`## ${BRIEF_HEADINGS[3]}`);
  lines.push(b.sideQuestHomes.length ? b.sideQuestHomes.map((n) => inertText(n).slice(0, 120)).join(', ') : '(no side-quest work found)');
  lines.push(`## ${BRIEF_HEADINGS[4]} (written by the reviewer, not the owner)`);
  lines.push(scrubReviewerNote(b.reviewerNote) || '(none)');
  return { text: lines.join('\n'), leftOut };
}

/** The held-decision card's fixed vocabulary (§8 The card). */
export const HELD_ACTION_LABELS = { close: 'close', 'merge-into': 'merge into', 'accept-plan-change': 'accept plan change' } as const;

export function buildHeldDecisionCard(input: { action: keyof typeof HELD_ACTION_LABELS; projectName: string; targetName?: string | null; note: string }): { title: string; question: string; reviewerNote: string } {
  const label = HELD_ACTION_LABELS[input.action];
  const target = input.targetName ? ` ${inertText(input.targetName).slice(0, 120)}` : '';
  return {
    title: `${label}: ${inertText(input.projectName).slice(0, 120)}${target}`,
    question: `Approve "${label}" for ${inertText(input.projectName).slice(0, 120)}${target}?`,
    reviewerNote: scrubReviewerNote(input.note),
  };
}

/** Re-ask spacing (§8 Re-asks): the gap doubles each time; after 3 unanswered re-asks the breaker hands over. */
export function reaskDecision(unanswered: number, lastAskAt: number | null, now: number, baseGapMs: number, coveredByRealWait: boolean): 'ask' | 'wait' | 'hand-to-stall' | 'held-blocked' {
  if (unanswered >= 3) return coveredByRealWait ? 'held-blocked' : 'hand-to-stall';
  if (lastAskAt === null) return 'ask';
  return now - lastAskAt >= baseGapMs * 2 ** Math.max(0, unanswered - 1) ? 'ask' : 'wait';
}
