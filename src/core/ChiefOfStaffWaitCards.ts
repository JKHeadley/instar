/**
 * ChiefOfStaffWaitCards — the Chief of Staff's own Work Board cards (docs/specs/work-board-cards-appear.md §1).
 *
 * One card per tracked project, with a fixed id. When the Chief of Staff records that a project waits on the
 * owner, the card is opened (or reopened by a server-owned rewrite); when a later Chief of Staff record clears
 * the wait (a newer verdict that is neither waiting nor unknown, the owner's pause, the binding's close), the card
 * is closed on the agent's own evidence, citing that record. Nothing here reads or writes a binding: a card never
 * advances, finishes or pauses a project.
 *
 * Runs inside the Chief of Staff tick (lease holder only), never on the grace tick after a holder change.
 *
 * Fencing (§1): a card carries `mirror` — the Chief of Staff record it last reflected and that record's HLC. Sync
 * acts on a card only when the project's newest Chief of Staff record has a NEWER HLC than `mirror`, so a holder
 * whose Chief of Staff data is behind the card writes nothing, and person taps (which never touch `mirror`) never
 * delay a close. A close is keyed by the record it rests on, so a retried or raced close is one record.
 *
 * Signal vs. Authority: the card mirrors the Chief of Staff's recorded verdict (itself the authority's output);
 * only a person's tap approves anything on the board, and a card done here is labelled as the agent's own evidence.
 */

import { createHash } from 'node:crypto';
import type { HlcTimestamp } from './HybridLogicalClock.js';
import { compareHlc, COS_NOT_YET, COS_YES_CLOSE, isCosCloseQuestion, isCosNotYetQuestion, sameValue, SCHEMA_MAX, sha256Hex, type QuestionWriter } from './WorkCardStore.js';
import { foldBindingState, hlcKey, isUnreadCheck, ownerDecisionView, type BindingState, type ProjectCheckState, type UnionEntry, type CosVerdict } from './ChiefOfStaffStore.js';
import { deriveOwnerNeedsAskIdentity } from './OwnerNeedsWithdrawal.js';
import type { WorkBoardService, WorkPrincipal } from './WorkBoardService.js';
import type { BriefCheckStatus, By, CardBrief, CardFold, QuestionState } from './WorkCardStore.js';

export const WAIT_CARD_ITEM = 'wait-cleared';
/** The server's own writer: no route can build this principal. */
const SERVER: WorkPrincipal = { kind: 'agent', server: true };
/** The Chief of Staff store keeps at most this much of a check note (buildCheckEvent's slice). */
const STORED_NOTE_MAX = 500;
const CARRY_FORWARD_NOTE = 'no new evidence';

export function waitCardId(conversationKey: string): string {
  return 'wc_' + createHash('sha256').update(`cos-wait:${conversationKey}`).digest('hex').slice(0, 16);
}

export function waitCoverKey(conversationKey: string): string { return `cos:waiting:${conversationKey}`; }

export interface WaitCardProject {
  conversationKey: string;
  title: string;
  goal: string;
  doneDefinition: Array<{ id: string; kind: string; text: string }>;
  measured?: WaitMeasured | null;
}

export interface WaitCardsDeps {
  enabled: () => boolean;
  board: () => WorkBoardService | null;
  /** Create the card's conversation (idempotent; the key is derived from the card id). */
  ensureConversation?: (cardId: string) => void;
  log?: (event: string, detail: Record<string, unknown>) => void;
  /** Writes the owner's answer tapped in Telegram (`answerCardQuestion` in server/workCardTelegramTap.ts, the one writer of that proof). Absent: such a tap records nothing. */
  telegramAnswer?: (svc: WorkBoardService, personKey: string, cardId: string, questionId: string, answer: string) => { ok: boolean };
  /** The owner's name, so an item written about them is asked as "Do you …?". Null or absent: it is quoted instead. */
  ownerName?: () => string | null;
  /**
   * s12 §2b Admission: the project has a Project Momentum owner wait. Momentum asks the owner itself, so a legacy
   * `answer` wait card still open for it is closed once (a confirm-done card is the loop's own and is unchanged).
   * Absent or false: unchanged.
   */
  momentumOwnerWait?: (conversationKey: string) => boolean;
  /**
   * s12 Rollback: Project Momentum is switched off (`projectMomentum.enabled` false). Every Momentum owner card still
   * open on the board is closed, on the agent's own evidence, with the feature-off text. Absent: never swept.
   */
  momentumOff?: () => boolean;
}

export interface WaitCardsSyncInput {
  union: UnionEntry[];
  /** Bound, confirmed, not-closed projects (boundProjects); closed bindings are read from the union. */
  projects: WaitCardProject[];
  states: Map<string, ProjectCheckState>;
}

export interface WaitCardsSyncResult { opened: string[]; edited: string[]; reopened: string[]; closed: string[]; skipped: Array<{ cardId: string; reason: string }> }

interface SourceRec { ref: string; hlc: HlcTimestamp; kind: 'check' | 'lifecycle'; at: string; verdict?: CosVerdict; event?: string; by?: string; bindingHlc?: HlcTimestamp; note?: string; askId?: string; complete?: boolean; effective?: boolean; waitFacet?: string; /** The owner's Yes a close rests on. */ tapRef?: string }

/**
 * Every Chief of Staff record per project that can open or clear a wait, oldest first by HLC, from one pass over
 * the union. One record per key (a re-emit keeps the newest), as every fold does.
 */
function sourcesByProject(union: UnionEntry[]): Map<string, SourceRec[]> {
  const byRef = new Map<string, SourceRec & { ck: string }>();
  for (const e of union) {
    const d = ownerDecisionView(e.data);
    if (typeof d.conversationKey !== 'string' || typeof d.recordKey !== 'string' || !isHlc(d.hlc) || isUnreadCheck(d)) continue;
    let rec: (SourceRec & { ck: string }) | null = null;
    if (d.recordType === 'check-event') rec = { ck: d.conversationKey, ref: d.recordKey, hlc: d.hlc, kind: 'check', at: String(d.at ?? ''), verdict: d.verdict as CosVerdict, note: typeof d.note === 'string' ? d.note : undefined, ...(typeof d.waitFacet === 'string' ? { waitFacet: d.waitFacet } : {}) };
    else if (d.recordType === 'binding-lifecycle') rec = { ck: d.conversationKey, ref: d.recordKey, hlc: d.hlc, kind: 'lifecycle', at: String(d.at ?? ''), event: String(d.event ?? ''), by: String(d.by ?? ''), ...(isHlc(d.bindingHlc) ? { bindingHlc: d.bindingHlc } : {}),
      ...(typeof d.tapRef === 'string' ? { tapRef: d.tapRef } : {}), ...(typeof d.askId === 'string' ? { askId: d.askId } : {}), complete: typeof d.who === 'string' && typeof d.quote === 'string' && typeof d.messageRef === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(String(d.at ?? '')) };
    if (!rec) continue;
    const cur = byRef.get(rec.ref);
    if (!cur || compareHlc(rec.hlc, cur.hlc) > 0) byRef.set(rec.ref, rec);
  }
  const out = new Map<string, SourceRec[]>();
  for (const r of byRef.values()) (out.get(r.ck) ?? out.set(r.ck, []).get(r.ck)!).push(r);
  for (const list of out.values()) {
    list.sort((a, b) => compareHlc(a.hlc, b.hlc));
    // An owner pause or resume takes effect as foldBindingState decides: an owner tap, one decision per ask
    // (a redelivered callback is ignored), and a pause only with its who / when / quote / message.
    const seenAsks = new Set<string>();
    for (const r of list) {
      if (r.kind !== 'lifecycle' || (r.event !== 'owner-pause' && r.event !== 'owner-resume')) continue;
      if (r.by !== 'owner-tap' || !r.askId || seenAsks.has(r.askId)) { r.effective = false; continue; }
      seenAsks.add(r.askId);
      r.effective = r.event === 'owner-resume' || r.complete === true;
    }
  }
  return out;
}

function isHlc(v: unknown): v is HlcTimestamp {
  const h = v as Record<string, unknown> | null;
  return !!h && typeof h === 'object' && Number.isFinite(h.physical) && Number.isInteger(h.logical) && typeof h.node === 'string';
}

/**
 * A clearing record, read as foldBindingState reads it: a check verdict that is neither waiting nor unknown; an
 * owner pause written by the owner's own tap; a close of the CURRENT binding (an older binding's close does not count).
 */
function clears(s: SourceRec, bindingHlc: HlcTimestamp | null): boolean {
  // A check that carries a Project Momentum wait facet (s12 §1) says `moving` only because every step is waiting: it
  // never clears a wait card (an owner wait is still owed, whatever the facet's verdict word).
  if (s.kind === 'check') return !s.waitFacet && !!s.verdict && s.verdict !== 'waiting-on-user' && s.verdict !== 'unknown';
  if (s.event === 'owner-pause') return s.effective === true;
  if (s.event === 'closed' || s.event === 'owner-ask-completed') return !!bindingHlc && !!s.bindingHlc && compareHlc(s.bindingHlc, bindingHlc) === 0;
  return false;
}

const VERDICT_WORDS: Record<string, string> = {
  moving: 'moving', stalled: 'stalled', drifting: 'drifting', 'claims-done': 'says it is done', 'done-verified': 'finished and verified',
};

/**
 * Where the current wait started: the first `waiting-on-user` check after the newest record that ended the last
 * one (a clearing record, or an owner resume). Its note: the newest real note among the waiting checks since.
 */
function waitingChecks(sources: SourceRec[], bindingHlc: HlcTimestamp | null, after: HlcTimestamp | null): SourceRec[] {
  let from = 0;
  for (let i = sources.length - 1; i >= 0; i--) {
    const s = sources[i];
    const boundary = clears(s, bindingHlc) || (s.event === 'owner-resume' && s.effective) || (s.event === 'unpark' && s.by === 'owner-tap') || (after !== null && compareHlc(s.hlc, after) <= 0);
    if (boundary) { from = i + 1; break; }
  }
  return sources.slice(from).filter((s) => s.kind === 'check' && s.verdict === 'waiting-on-user');
}

function waitStart(sources: SourceRec[], bindingHlc: HlcTimestamp | null, after: HlcTimestamp | null = null): { rec: SourceRec; note: string | null } | null {
  const waiting = waitingChecks(sources, bindingHlc, after);
  if (!waiting.length) return null;
  const real = [...waiting].reverse().find((s) => s.note && s.note !== CARRY_FORWARD_NOTE);
  return { rec: waiting[0], note: real?.note ?? null };
}

/** Resolve an open wait from the complete journal and the source's current trusted disclosure. */
export function resolveOwnerNeedsWaitIdentity(
  union: UnionEntry[], conversationKey: string, disclosure: { revision: string; action: unknown },
) {
  // The source supplies a durable revision, including when a changed disclosure restores earlier wording.
  if (!disclosure.revision) return null;
  const binding = foldBindingState(union).get(conversationKey);
  if (!binding?.confirmed || !binding.bindingHlc || binding.closed || binding.pausedBy) return null;
  const sources = sourcesByProject(union).get(conversationKey) ?? [];
  const latestCheck = sources.slice().reverse().find(source => source.kind === 'check');
  if (latestCheck?.verdict !== 'waiting-on-user') return null;
  const waiting = waitingChecks(sources, binding.bindingHlc, binding.bindingHlc);
  const opening = waiting[0];
  if (!opening) return null;

  let wording = opening;
  let note: string | undefined;
  for (const source of waiting) {
    if (!source.note || source.note === CARRY_FORWARD_NOTE || source.note === note) continue;
    wording = source;
    note = source.note;
  }
  return deriveOwnerNeedsAskIdentity({
    project: conversationKey,
    bindingVersion: hlcKey(binding.bindingHlc),
    episodeRecord: opening.ref,
    requestRecord: wording.ref,
    disclosure,
  });
}

/** The evidence a close rests on, in words, from the clearing record itself (so a retry writes the same text). */
function clearingText(kind: 'closed' | 'paused' | 'parked' | 'verdict' | 'momentum', rec: SourceRec): string {
  const day = rec.at.slice(0, 10) || 'a recorded date';
  if (kind === 'momentum') return 'Project Momentum now tracks this wait and asks you itself, with one direct step, only when you are really needed.';
  if (kind === 'closed') return rec.tapRef ? `Your Yes closed the project on ${day}.` : `The project was closed on ${day}.`;
  if (kind === 'paused') return `You paused this project on ${day}.`;
  if (kind === 'parked') return 'The Chief of Staff parked this project; its own line in Needs you asks you to unpark it.';
  return `The Chief of Staff's check at ${minuteUtc(rec.at)} no longer marks it waiting on you (it reads ${VERDICT_WORDS[String(rec.verdict)] ?? String(rec.verdict)}).`;
}

/**
 * Plain text with no Markdown escapes, safe to show as typed. Whitespace collapses; the few sequences that would make
 * a Markdown renderer show a link, an image or an HTML tag are broken with a space (`](` and `![`) or a look-alike
 * angle bracket before a tag, so a note that quotes a link reads as text without any backslash showing.
 */
export function inertText(text: string): string {
  return String(text ?? '').replace(/\s+/g, ' ').trim()
    .replace(/!\[/g, '! [')
    .replace(/\]\(/g, '] (')
    .replace(/<(?=[A-Za-z/!?])/g, '\u2039');
}

/**
 * The current wait episode of a project, from the Chief of Staff's own records (needs-you-owner-source-adapters §6): the
 * ref of the record that started the open `waiting-on-user` wait, or null when the project does not wait on the owner now
 * (closed, paused, newest check not waiting, nothing recorded). The wait card's `mirror.waitRef` names the same record.
 */
export function currentWaitRef(union: UnionEntry[], conversationKey: string): string | null {
  return waitRefOf(foldBindingState(union).get(conversationKey), sourcesByProject(union).get(conversationKey) ?? []);
}

function waitRefOf(binding: BindingState | undefined, sources: SourceRec[]): string | null {
  if (!binding?.confirmed || !binding.bindingHlc || binding.closed || binding.pausedBy) return null;
  const latestCheck = sources.slice().reverse().find((s) => s.kind === 'check');
  if (latestCheck?.verdict !== 'waiting-on-user') return null;
  return waitStart(sources, binding.bindingHlc)?.rec.ref ?? null;
}

/** A wait episode's public id (16 hex of its record ref): served on reads so a projection can match episodes without the ref. */
export function waitEpisodeId(ref: string): string { return createHash('sha256').update(`wait-episode|${ref}`).digest('hex').slice(0, 16); }

/** The fixed reason a project's new question gives when it replaces its own open one (§6). */
export const PROJECT_QUESTION_SUPERSEDE_REASON = 'The project asked a newer question in its place.';

export interface ProjectQuestionInput {
  conversationKey: string;
  text: unknown;
  options: unknown;
  idempotencyKey: unknown;
  /** The open wait episode's public id (`waitEpisode` from the question read), never the record ref itself. */
  expectedWaitEpisode: unknown;
  /** The open question id the caller saw, or null for none. */
  expectedQuestionId: unknown;
}

export type ProjectQuestionResult =
  | { ok: true; questionId: string; replay: boolean }
  | { ok: false; status: number; error: string; detail?: Record<string, unknown> };

/**
 * The question's record key prefix, from the project and the caller's idempotency key; the full key adds a hash of the
 * request itself. The record IS the idempotency record: the same key with the same request is that record; the same key
 * with another request is refused here, and on two holders of a split lease it becomes two records with two ids (the fold
 * shows the newer and marks the older replaced), never one id carrying two texts.
 */
export function projectQuestionKeyPrefix(cardId: string, conversationKey: string, idempotencyKey: string): string {
  return `wc:${cardId}:q:p${sha256Hex(`cos-question|${conversationKey}|${idempotencyKey}`).slice(0, 24)}`;
}
export function projectQuestionContent(request: { text: string; options: string[]; expectedWaitEpisode: string; expectedQuestionId: string | null }): string {
  return sha256Hex(JSON.stringify([request.text, request.options, request.expectedWaitEpisode, request.expectedQuestionId])).slice(0, 24);
}
/** The full key also names the lease epoch: the same request accepted under two epochs is two records, and the fold fences the older. */
export function projectQuestionKey(cardId: string, conversationKey: string, idempotencyKey: string, request: { text: string; options: string[]; expectedWaitEpisode: string; expectedQuestionId: string | null }, leaseEpoch: number): string {
  return `${projectQuestionKeyPrefix(cardId, conversationKey, idempotencyKey)}:${projectQuestionContent(request)}:e${leaseEpoch}`;
}

/** The Chief of Staff's own current wait for a project, read fresh: its starting record and kind; null when it does not wait on the owner (closed, paused, parked, breaker tripped, newest check not waiting). */
export type CurrentWait = { ref: string; kind: WaitKind } | null;

/** How many question records may wait for the journal's on-disk confirmation at once on this machine. */
export const PENDING_DURABLE_MAX = 1000;
const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9_.:-]{8,128}$/;

/** The close evidence keeps its original wording: a retried close under the same record key writes the same text. */
function minuteUtc(iso: string): string {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? `${new Date(t).toISOString().slice(0, 16).replace('T', ' ')} UTC` : iso;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * A time as a person reads it ("Nov 17, 2026, 10:15 PM UTC"). Always UTC and named so: every machine that holds the
 * lease writes the same words (a card's text is material; a machine-local zone would make holders rewrite each other).
 * Clients format `brief.waitingSince` in the reader's own zone.
 */
export function humanTimeUtc(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return 'a recorded time';
  const d = new Date(t);
  const h = d.getUTCHours();
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}, ${h % 12 === 0 ? 12 : h % 12}:${mm} ${h < 12 ? 'AM' : 'PM'} UTC`;
}

/** A short id of the Chief of Staff record that started a wait (logs and internal metadata only; never card text). */
export function waitIdOf(ref: string): string { return createHash('sha256').update(ref).digest('hex').slice(0, 8); }

export type WaitKind = 'answer' | 'confirm';

/**
 * The one rule for a wait's kind (needs-you-owner-source-adapters §6): `confirm` when the project has at least one
 * automatic done item, every automatic item passes, and a judgment item is left; else `answer`. The wait-card writer
 * stores it; the Chief of Staff read serves it.
 *
 * A project whose done list has only judgment items is always `answer`: with no automatic item there is no evidence
 * the work is finished, so its wait may be a real question (Design Standards ruling, 2026-11-30, applying
 * the Chief of Staff's rule). Needs you shows both kinds.
 * Scope: the stored and served wait kind that decides Needs-you visibility. The daily note's own confirm-done offer
 * (`ChiefOfStaffLoop.derivedNeeds`) is a separate action, not a visibility rule, and is unchanged.
 *
 * cos-measured-done-items §2.5 rule 1: while agents measure some items and the owner still has one to decide, nothing
 * "looks done": the wait is a real decision, so it is `answer` and never hidden.
 */
export function waitKindOf(doneDefinition: ReadonlyArray<{ id: string; kind: string }>, lastDoneItems: Record<string, string> | null, measured?: WaitMeasured | null): WaitKind {
  if (measured?.decide.length) return 'answer';
  const det = doneDefinition.filter((i) => i.kind === 'deterministic');
  const allPass = det.length > 0 && lastDoneItems !== null && det.every((i) => lastDoneItems[i.id] === 'pass');
  return allPass && doneDefinition.some((i) => i.kind === 'judgment') ? 'confirm' : 'answer';
}
export type WaitCardBrief = CardBrief;

/** Where a project's judged items stand while agents measure at least one of them (absent: nothing has moved, and every text is as before). */
export interface WaitMeasured {
  /** Items only the owner can decide (rule 1); empty when none is left. */
  decide: string[];
  /** Items agents are still measuring. */
  measuring: string[];
  /** Items agents measured as met, with the newest evidence. */
  met: Record<string, string>;
}

const ASK_MAX = 300;
const BRIEF_ITEMS_MAX = 30;
const BRIEF_GOAL_MAX = 2000;

/**
 * The one sentence a wait card asks of the owner. When the Chief of Staff's own note names a decision for the owner
 * ("waiting for the owner to choose whether to …", "needs your decision on …"), that clause becomes the ask; otherwise
 * a fixed sentence for the kind of wait. Display only: nothing decides on it.
 */
export function waitAsk(kind: WaitKind, note: string | null): string {
  if (kind === 'confirm') return 'Confirm this project is done.';
  const text = note ? inertText(note) : '';
  const sentence = (verb: string, rest: string) => {
    const body = `${verb.charAt(0).toUpperCase()}${verb.slice(1).toLowerCase()} ${rest.trim().replace(/[,;:\s]+$/, '')}`;
    return body.length + 1 <= ASK_MAX ? `${body}.` : null;
  };
  if (text) {
    const who = '(?:the owner|the operator|the user|the person|you)';
    const direct = new RegExp(`\\b${who}\\s+(?:to\\s+)?(choose|decide|pick|select|approve|confirm)\\b\\s+([^.?!]{3,})`, 'i').exec(text);
    if (direct) { const s = sentence(direct[1], direct[2]); if (s) return s; }
    const decision = new RegExp(`\\b(?:${who}'s|your)\\s+(?:choice|decision|answer)\\s+((?:on|about|of|whether|between)\\b[^.?!]{3,})`, 'i').exec(text);
    if (decision) { const s = sentence('decide', decision[1]); if (s) return s; }
  }
  return 'Answer what the project needs next.';
}

/** How long an owner's "Not yet" keeps the question away while the project's done list stays the same. */
export const NOT_YET_DAYS = 14;

/** What an item says the owner thinks or accepts ("<owner> finds …"), so it can be asked of the owner directly. */
const OWNER_SAYS = '(confirm|find|like|accept|approve|want)s\\s+(?:that\\s+)?(\\S.*)';

/** The item's own words name the owner as the one who judges it ("<owner> finds …"); null for a fact somebody else can check. */
function ownerSays(text: string, ownerName?: string | null, says = OWNER_SAYS): RegExpExecArray | null {
  const name = (ownerName ?? '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^(?:the (?:owner|operator)${name ? `|${name}` : ''})\\s+${says}$`, 'i').exec(text);
}

/**
 * The card's own ask: the first open item as a question to the owner. "<owner> finds the report useful" becomes "Do you
 * find the report useful?"; "<owner> confirms the layout works" asks whether the layout works; any other item is quoted
 * as it stands. The daily note keeps `decideAsk`: that line's text is what counts how often it asked, so a new wording
 * there would ask the owner all over again.
 */
export function cardAsk(own: ReadonlyArray<{ text: string }>, ownerName?: string | null): string {
  const more = own.length > 1 ? ` (and ${own.length - 1} more)` : '';
  const text = inertText(own[0].text).replace(/[.\s]+$/, '');
  const ask = (before: string, t: string, after: string) => {
    const room = ASK_MAX - before.length - after.length - more.length;
    return `${before}${t.length > room ? `${t.slice(0, room - 1)}…` : t}${after}${more}`;
  };
  const says = ownerSays(text, ownerName);
  if (!says) return ask('Is this true? “', text, '.”');
  const verb = says[1].toLowerCase(); const what = says[2].replace(/\bas (?:he|she|they) wants?\b/gi, 'as you want');
  return verb === 'confirm' ? ask('Is this true? “', `${what.charAt(0).toUpperCase()}${what.slice(1)}`, '.”') : ask(`Do you ${verb} `, what, '?');
}

/** Rule 1's ask: the first item to decide, and how many more there are. */
export function decideAsk(own: ReadonlyArray<{ text: string }>): string {
  const more = own.length > 1 ? ` (and ${own.length - 1} more)` : '';
  const text = inertText(own[0].text).replace(/[.\s]+$/, ''); const room = ASK_MAX - 'Decide: .'.length - more.length;
  return `Decide: ${text.length > room ? `${text.slice(0, room - 1)}…` : text}${more}.`;
}

/**
 * The one judged point left on a project whose automatic checks all pass, as the question whose Yes closes the project.
 * Null when there is more than one such point, or while agents measure some of them: one Yes answers one point. Null too
 * when the point is too long to stand on the card and in its checklist in full: nobody says Yes to words left out.
 */
export function closeQuestion(p: WaitCardProject): { ask: string; text: string } | null {
  const judged = p.doneDefinition.filter((d) => d.kind === 'judgment');
  if (p.measured || judged.length !== 1 || !judged[0].id || !inertText(judged[0].text)) return null;
  const item = inertText(judged[0].text).replace(/[.\s]+$/, '');
  if (itemText(judged[0]) !== inertText(judged[0].text)) return null;
  const ask = `Last open point of ${inertText(p.title)}: “${item}”. Is that true?`;
  return { ask, text: `${ask} Yes closes the project. You can reopen it at any time. With ${COS_NOT_YET} I ask again in ${NOT_YET_DAYS} days.` };
}

const short = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 12);
/** The ids of the close questions asked for one version of the project's list, and for one wait on it. */
const closeListPrefix = (cardId: string, binding: HlcTimestamp): string => `wc:${cardId}:q:cos-close-${short(hlcKey(binding))}-`;
const closeAskPrefix = (cardId: string, binding: HlcTimestamp, waitRef: string, p: WaitCardProject): string =>
  `${closeListPrefix(cardId, binding)}${short(JSON.stringify([waitRef, p.doneDefinition.filter((d) => d.kind === 'judgment').map((d) => [d.id, d.text])]))}-`;
/** The id of the finish a close with the owner's Yes gives the card: it names that one close, so a later Reopen can too. */
const yesClaimId = (cardId: string, closeRef: string, reopens: string[]): string => `wc:${cardId}:c:cos-yes-${createHash('sha256').update(`${closeRef}|${reopens.join(',')}`).digest('hex').slice(0, 16)}`;
/** The owner's own tap, stamped by the server that took it (on this machine or a paired one), also under the project's question in Telegram. */
const byOwner = (by: By): boolean => by.kind === 'person' && by.isOwner === true && (by.proof === 'pin' || by.proof === 'presence' || by.proof === 'device' || by.proof === 'telegram');
/** A question's short name on its Telegram buttons, whose data holds 64 bytes. */
const questionRef = (id: string): string => sha256Hex(id).slice(0, 8);
export interface CardAnswer { state: 'recorded' | 'answered' | 'gone' | 'failed'; answer?: string; at?: string }

/**
 * The owner's Yes standing on the card: the newest answer to its newest question decides, so a later "Not yet" or a
 * newer question wins in whatever order the records arrive.
 */
function yesOn(card: CardFold): { question: QuestionState; tapId: string } | null {
  const question = card.questions.filter((q) => q.state !== 'replaced').at(-1);
  if (!question || card.openQuestion || !isCosCloseQuestion(question)) return null;
  const last = card.taps.filter((t) => t.action === 'answer' && t.questionId === question.id && byOwner(t.by)).sort((a, b) => compareHlc(a.hlc, b.hlc)).at(-1);
  return last?.answer === COS_YES_CLOSE ? { question, tapId: last.id } : null;
}

const ITEM_MAX = 200;
/** One checklist item as the card shows it. */
const itemText = (d: { text: string }) => { const raw = inertText(String(d.text)); return raw.length > ITEM_MAX ? `${raw.slice(0, ITEM_MAX - 1)}…` : raw; };

/** The card's text, a pure function of the wait (no clock time beyond the wait's own start). */
export function composeWaitCard(p: WaitCardProject, kind: WaitKind, doneItems: Record<string, 'pass' | 'fail' | 'unknown'> | null, note: string | null, waitSince: string, _waitRef: string, limits: { need: number; title: number } = { need: 4000, title: 300 }, opts: { again?: boolean; ownerName?: string | null } = {}): { title: string; need: string; recommendation: string; whyYou: string; brief: WaitCardBrief } {
  const m = p.measured ?? null;
  const own = m ? p.doneDefinition.filter((d) => m.decide.includes(d.id)) : [];
  // Passing automatic checks do not show that a project is done while an item is still the owner's to judge: ask that item.
  const asks = own.length || kind !== 'confirm' || m ? own : p.doneDefinition.filter((d) => d.kind === 'judgment' && d.id && d.text);
  const fullTitle = asks.length ? `${p.title} needs your decision` : kind === 'confirm' ? `${p.title} looks done and needs your OK` : `${p.title} is waiting on you`;
  const title = fullTitle.length <= limits.title ? fullTitle : (asks.length ? 'A project needs your decision' : kind === 'confirm' ? 'A project looks done and needs your OK' : 'A project is waiting on you').slice(0, limits.title);
  const status = (d: { id: string; kind: string }): BriefCheckStatus => {
    if (d.kind === 'judgment') return !m || m.decide.includes(d.id) ? 'needs-you' : m.met[d.id] !== undefined ? 'passes' : m.measuring.includes(d.id) ? 'unknown' : own.length ? 'passes' : 'needs-you';
    const v = doneItems?.[d.id];
    return v === 'pass' ? 'passes' : v === 'fail' ? 'fails' : 'unknown';
  };
  const STATUS_WORDS: Record<BriefCheckStatus, string> = { passes: 'passes', fails: 'fails', unknown: 'not checked yet', 'needs-you': 'needs your judgment' };
  const items = p.doneDefinition.filter((d) => d && d.id && d.text);
  /** What agents say about an item they measure; null for every other item. */
  const agents = (d: { id: string }): string | null => {
    if (!m) return null;
    if (m.met[d.id] !== undefined) { const e = inertText(m.met[d.id]); return `measured by agents: ${e.length > ITEM_MAX ? `${e.slice(0, ITEM_MAX - 1)}…` : e}`; }
    return m.measuring.includes(d.id) ? 'being measured by agents' : null;
  };
  const itemLine = (d: { id: string; kind: string; text: string }) => `- ${itemText(d)} (${agents(d) ?? STATUS_WORDS[status(d)]})`;
  const goal = p.goal.trim() ? inertText(p.goal) : '';
  const said = note && note.trim() ? inertText(note) : '';
  const lines: string[] = [];
  lines.push(own.length
    ? 'Agents are measuring some items of this project. The items marked as needing your judgment are yours to decide.'
    : kind === 'confirm'
    ? 'Every automatic check of this project passes. The items below that need your judgment are yours to check.'
    : 'The Chief of Staff marks this project waiting on you.');
  if (goal) lines.push(`Goal: ${goal}`);
  const checklistAt = lines.length;
  if (items.length) lines.push(['Done when:', ...items.map(itemLine)].join('\n'));
  if (said) {
    const cut = note!.length >= STORED_NOTE_MAX;
    lines.push(`The Chief of Staff's check said: "${said}"${cut ? ' (shortened; the project conversation has the rest)' : ''}`);
  }
  lines.push(`Waiting on you${opts.again ? ' again' : ''} since ${humanTimeUtc(waitSince)}.`);
  // Within the owner-set need limit (work-board-asks, Fixed limits; a write over it is refused, never cut): drop
  // checklist items from the end, saying how many and where the whole list is, then shorten the goal.
  const fits = () => lines.join('\n\n').length <= limits.need;
  if (!fits() && items.length) {
    for (let keep = items.length - 1; keep >= 0 && !fits(); keep--) {
      lines[checklistAt] = ['Done when:', ...items.slice(0, keep).map(itemLine), `- and ${items.length - keep} more item${items.length - keep === 1 ? '' : 's'} on the project's own page`].join('\n');
    }
  }
  if (!fits() && goal) lines[1] = 'Goal: see the project conversation.';
  if (!fits()) { const i = lines.findIndex((l) => l.startsWith('The Chief of Staff\'s check said')); if (i >= 0) lines[i] = 'The Chief of Staff\'s check left a note too long to show here; the project conversation has it.'; }
  // Name only a way that exists on every device: the card has no confirm button, and a computer cannot check an item.
  const recommendation = own.length
    ? 'In the project\'s conversation, say which items marked as needing your judgment are done and what is missing. Your reply leaves the project open.'
    : kind === 'confirm'
    ? 'If every item is done, write "Close it" in the project\'s conversation. That closes the project. Otherwise, say there what is missing.'
    : 'Reply in the project\'s conversation with your decision on what the check names; its next check picks it up.';
  const whyYou = own.length
    ? 'These items are your own judgment. Agents measure the others and do not ask you about them.'
    : kind === 'confirm'
    ? 'Finishing a project you judge is your sign-off. The Chief of Staff checks the automatic items but never closes such a project itself.'
    : 'The Chief of Staff marks a project waiting on you only when its next step needs your answer. It does not decide for you.';
  const since = Date.parse(waitSince);
  const brief: WaitCardBrief = {
    ask: (kind === 'confirm' ? closeQuestion(p)?.ask : null) ?? (asks.length ? cardAsk(asks, opts.ownerName) : waitAsk(kind, note)),
    ...(goal ? { goal: goal.length > BRIEF_GOAL_MAX ? `${goal.slice(0, BRIEF_GOAL_MAX - 1)}…` : goal } : {}),
    ...(items.length ? { checks: items.slice(0, BRIEF_ITEMS_MAX).map((d) => ({ text: itemText(d), status: status(d) })).map((c, i) => { const a = agents(items[i]); return a ? { ...c, text: `${c.text} (${a})` } : c; }) } : {}),
    ...(said ? { chiefSaid: said } : {}),
    ...(Number.isFinite(since) ? { waitingSince: new Date(since).toISOString() } : {}),
  };
  return { title, need: lines.join('\n\n'), recommendation, whyYou, brief };
}

function sameBrief(a: CardBrief | null | undefined, b: CardBrief): boolean { return sameValue(a ?? null, b); }

const qRefuse = (status: number, error: string, detail?: Record<string, unknown>): ProjectQuestionResult => ({ ok: false, status, error, ...(detail ? { detail } : {}) });

export class ChiefOfStaffWaitCards {
  /** Refusals already logged, so a standing refusal is one log line per project and reason (machine-local, logging only). */
  private logged = new Set<string>();
  /** Question records this process appended and has not yet seen confirmed on disk (key → journal seq; machine-local). */
  private pendingDurable = new Map<string, number>();
  /** The Chief of Staff record a create was refused at, per project (machine-local brake: retried on a newer record only). */
  private refusedAt = new Map<string, string>();

  /** A feature-off sweep left no open Momentum card (reset when Momentum is back on). */
  private momentumSwept = false;

  constructor(private readonly d: WaitCardsDeps) {}

  private momentumOwns(ck: string): boolean {
    if (!this.d.momentumOwnerWait) return false;
    try { return this.d.momentumOwnerWait(ck) === true; } catch { return false; } // @silent-fallback-ok: unreadable leaves the legacy card as it was
  }

  private once(key: string, event: string, detail: Record<string, unknown>): void {
    if (this.logged.has(key)) return;
    this.logged.add(key);
    if (this.logged.size > 2000) this.logged.delete(this.logged.values().next().value as string);
    this.d.log?.(event, detail);
  }

  sync(input: WaitCardsSyncInput): WaitCardsSyncResult {
    const out: WaitCardsSyncResult = { opened: [], edited: [], reopened: [], closed: [], skipped: [] };
    // s12 Rollback: with Momentum off, its owner cards close (they are not the Chief of Staff's own cards, so this runs
    // whatever `workBoard.chiefOfStaffCards` says). With none on the board it writes nothing.
    let off = false;
    try { off = this.d.momentumOff?.() === true; } catch { off = false; } // @silent-fallback-ok: an unreadable switch leaves Momentum's cards as they are
    // One clean sweep is remembered (machine-local): the board is scanned again only once Momentum has been back on.
    if (!off) this.momentumSwept = false;
    else if (!this.momentumSwept) {
      try {
        const r = momentumCardOps(this.d.board).sweepFeatureOff();
        out.closed.push(...r.closed);
        if (r.failed === 0 && r.scanned) this.momentumSwept = true;
      } catch (err) { this.once('momentum-sweep', 'cos-momentum-card-sweep-failed', { error: (err as Error)?.message }); } // @silent-fallback-ok: retried at the next sync
    }
    if (!this.d.enabled()) return out;
    const svc = this.d.board();
    if (!svc) return out;
    const bindings = foldBindingState(input.union);
    const sources = sourcesByProject(input.union);
    const byKey = new Map(input.projects.map((p) => [p.conversationKey, p]));
    for (const [ck, bs] of bindings) {
      if (!bs.confirmed || !bs.binding) continue;
      try { this.syncOne(svc, ck, bs, byKey.get(ck) ?? null, sources.get(ck) ?? [], input, out); this.offerNotYet(svc, ck, waitKindOf(byKey.get(ck)?.doneDefinition ?? [], input.states.get(ck)?.lastDoneItems ?? null, byKey.get(ck)?.measured) === 'confirm', bs, byKey.get(ck) ?? null, sources.get(ck) ?? []); }
      catch (err) { /* @silent-fallback-ok: one project's failure is logged and retried next tick; it never stops the others or the tick */
        this.once(`${ck}:threw`, 'cos-wait-card-failed', { conversationKey: ck, error: (err as Error)?.message });
      }
    }
    return out;
  }

  /**
   * A card on which only the owner's own judgment is open carries the answer "Not yet", and with one single point open
   * also the Yes that closes the project (a person's word on the card wins).
   */
  private offerNotYet(svc: WorkBoardService, ck: string, checksPass: boolean, bs: BindingState, project: WaitCardProject | null, sources: SourceRec[]): void {
    const cardId = waitCardId(ck);
    const card = svc.view(cardId)?.card;
    const m = card?.mirror;
    if (!card?.created || !m || m.cleared || card.done || card.currentClaim || card.redacted || card.archives.length || card.holds.length) return;
    const open = card.openQuestion;
    if (open && !isCosNotYetQuestion(open)) return; // the project's own question
    if (!checksPass) { // a check fails again, or the card asks for a decision beside measured items (a holder behind the card leaves it)
      if (open && m.waitKind === 'answer') svc.setWaitingOn(SERVER, cardId, { principal: 'agent', supersedes: open.id, reason: 'The open point changed.' });
      return;
    }
    const last = this.notYet(ck);
    if (last && compareHlc(last.hlc, m.hlc) > 0) return; // answered: the next check reads it
    const close = project ? closeQuestion(project) : null; const wait = close ? waitRefOf(bs, sources) : null;
    if (close && wait) {
      const prefix = closeAskPrefix(cardId, bs.bindingHlc!, wait, project!);
      if (open?.text === close.text && open.id.startsWith(prefix)) return;
      if (yesOn(card)?.question.id.startsWith(prefix)) return; // answered: the loop closes the project
      const n = card.questions.filter((q) => q.id.startsWith(prefix)).length;
      const asked = svc.setWaitingOn(SERVER, cardId, { principal: 'owner', question: { text: close.text, options: [COS_YES_CLOSE, COS_NOT_YET] }, ...(open ? { supersedes: open.id, reason: 'The open point changed.' } : {}) }, { recordKey: `${prefix}${n}` });
      if (!asked.ok) this.once(`${ck}:close:${asked.error}`, 'cos-wait-card-edit-refused', { conversationKey: ck, step: 'close-question', reason: asked.error });
      return;
    }
    const text = `${card.brief?.ask ?? card.title} If not, tap "${COS_NOT_YET}": this leaves your list and is asked again in ${NOT_YET_DAYS} days.`;
    if (open?.text === text) return;
    const r = svc.setWaitingOn(SERVER, cardId, { principal: 'owner', question: { text, options: [COS_NOT_YET] }, ...(open ? { supersedes: open.id, reason: 'The open point changed.' } : {}) });
    if (!r.ok) this.once(`${ck}:not-yet:${r.error}`, 'cos-wait-card-edit-refused', { conversationKey: ck, step: 'not-yet', reason: r.error });
  }

  /** A standing owner close answers only the confirmation they saw, never the project itself. */
  confirmedDone(ck: string, ref: string, binding: HlcTimestamp): boolean {
    const card = this.d.enabled() ? this.d.board()?.view(waitCardId(ck))?.card : null;
    const mirror = card?.mirror;
    const close = card?.closeout;
    return !!card && !card.redacted && !!mirror && !mirror.cleared && mirror.waitKind === 'confirm'
      && mirror.waitRef === ref && compareHlc(mirror.hlc, binding) > 0
      && close?.as === 'done' && close.by.kind === 'person' && close.by.isOwner === true;
  }

  private cardOf(ck: string): CardFold | null {
    const card = this.d.enabled() ? this.d.board()?.view(waitCardId(ck))?.card : null;
    return card?.created && !card.redacted ? card : null;
  }

  /** Cheap first look: is there a Yes or a Reopen of the owner's on this project's card at all? */
  ownerActed(ck: string): boolean {
    const card = this.cardOf(ck);
    return !!card && (yesOn(card) !== null || card.taps.some((t) => t.action === 'reopen'));
  }

  /**
   * The owner's Yes that closes this project NOW: given to the question asked for exactly this list and this wait. Its
   * tap id; 'list-changed' when the list is no longer the one the Yes was given for; null for everything else (no Yes,
   * an earlier wait, a card a person has closed or put on hold).
   */
  standingYes(union: UnionEntry[], p: WaitCardProject): string | null {
    const card = this.cardOf(p.conversationKey); const yes = card && yesOn(card);
    if (!card || !yes || card.done || card.currentClaim || card.archives.length || card.holds.length) return null;
    const bs = foldBindingState(union).get(p.conversationKey);
    if (!bs?.confirmed || !bs.bindingHlc || bs.closed || bs.pausedBy) return null;
    if (!yes.question.id.startsWith(closeListPrefix(card.cardId, bs.bindingHlc))) return card.mirror?.cleared === true ? null : 'list-changed';
    const wait = waitRefOf(bs, sourcesByProject(union).get(p.conversationKey) ?? []);
    return wait && closeQuestion(p) && yes.question.id.startsWith(closeAskPrefix(card.cardId, bs.bindingHlc, wait, p)) ? yes.tapId : null;
  }

  /**
   * The close to undo: the owner tapped Reopen on the finish that their own Yes gave this card, and the project is still
   * closed by that very close. A close without its link, a later close and a finish for any other reason give null.
   */
  standingReopen(union: UnionEntry[], ck: string): HlcTimestamp | null {
    const card = this.cardOf(ck); const bs = foldBindingState(union).get(ck);
    if (!card || !bs?.confirmed || !bs.bindingHlc || !bs.closed) return null;
    const close = (sourcesByProject(union).get(ck) ?? []).filter((s) => s.kind === 'lifecycle' && s.event !== 'owner-pause' && clears(s, bs.bindingHlc)).at(-1);
    if (!close?.tapRef || !card.taps.some((t) => t.id === close.tapRef && t.answer === COS_YES_CLOSE && byOwner(t.by))) return null;
    const claim = card.claims.find((c) => c.id === yesClaimId(card.cardId, close.ref, c.reopens));
    return claim && card.taps.some((t) => t.action === 'reopen' && t.claimId === claim.id && byOwner(t.by)) ? close.hlc : null;
  }

  /** One sentence on the card about what became of the owner's answer. Not part of what an approval covers. `found`: their Yes made the open point true, or these checks do not pass. `instead`: only where this sentence stands. */
  say(ck: string, line: string, found: { confirmed: true } | { failing: string[] } | null = null, instead?: string): void {
    const card = this.cardOf(ck);
    if (!card || card.brief?.ask === line || (instead !== undefined && card.brief?.ask !== instead)) return;
    // The checklist under the sentence says the same as the sentence.
    const failing = found && 'failing' in found ? new Set(found.failing.map((text) => itemText({ text }))) : null;
    const checks = found ? card.brief?.checks?.map((c) => (failing ? (failing.has(c.text) ? { ...c, status: 'fails' as const } : c) : c.status === 'needs-you' ? { ...c, status: 'passes' as const } : c)) : undefined;
    const r = this.d.board()!.edit(SERVER, card.cardId, { brief: { ...(card.brief ?? {}), ask: line, ...(checks ? { checks } : {}) } });
    if (!r.ok) this.once(`${ck}:say:${r.error}`, 'cos-wait-card-edit-refused', { conversationKey: ck, step: 'say', reason: r.error });
  }

  /** The owner's newest "Not yet" on this project's card (a person's tap only), or null. */
  notYet(ck: string): { at: number; hlc: HlcTimestamp } | null {
    const card = this.d.enabled() ? this.d.board()?.view(waitCardId(ck))?.card : null;
    const tap = (card?.taps ?? []).filter((t) => t.action === 'answer' && t.by.kind === 'person' && t.answer === COS_NOT_YET && card!.questions.some((q) => q.id === t.questionId && isCosNotYetQuestion(q)))
      .sort((a, b) => compareHlc(a.hlc, b.hlc)).pop();
    return tap && Number.isFinite(Date.parse(tap.at)) ? { at: Date.parse(tap.at), hlc: tap.hlc } : null;
  }

  /**
   * The Yes / Not yet question open on this project's card, as Telegram may ask it too. Null when there is none, or when
   * its point is a fact agents can check: that stays on the card. 'off': no cards here, none for this project (the
   * limit of open cards or of cards a day), or one the owner closed with a Done that no longer counts, because a check
   * failed since: the Chief of Staff asks alone.
   */
  telegramQuestion(ck: string, point: string): { ref: string } | 'off' | null {
    const svc = this.d.enabled() ? this.d.board() : null;
    if (!svc || svc.recordsOf(waitCardId(ck)).length === 0) return 'off';
    const card = this.cardOf(ck); const q = card?.openQuestion;
    if (!card || card.currentClaim || card.holds.length) return null;
    if (!ownerSays(inertText(point).replace(/[.\s]+$/, ''), this.d.ownerName?.() ?? null, `(?:${OWNER_SAYS}|is (?:happy|satisfied|pleased) with .+)`)) return null;
    if (card.archives.length && card.closeout?.as === 'done' && card.closeout.by.kind === 'person' && card.closeout.by.isOwner === true) return 'off'; // a Done that still counts never gets here
    return q && isCosCloseQuestion(q) && !card.done && !card.archives.length ? { ref: questionRef(q.id) } : null;
  }

  /** The owner's tap under that Telegram message: the same answer to the same question as on the card. Only the first one is recorded. */
  answerFromTelegram(ck: string, ref: string, yes: boolean): CardAnswer {
    const svc = this.d.enabled() ? this.d.board() : null; const card = svc?.view(waitCardId(ck))?.card; const personKey = svc?.ownerKey();
    // Not here yet (its records may still be on their way from another machine) is not the same as over.
    if (!svc || !personKey || !card?.created || !this.d.telegramAnswer) return { state: 'failed' };
    if (card.redacted) return { state: 'gone' };
    const q = card.questions.find((x) => isCosCloseQuestion(x) && questionRef(x.id) === ref);
    if (!q) return { state: 'failed' };
    if (q.state === 'answered') return { state: 'answered', answer: q.answer, at: card.taps.find((t) => t.action === 'answer' && t.questionId === q.id)?.at };
    if (card.openQuestion?.id !== q.id || card.done || card.currentClaim || card.archives.length || card.holds.length) return { state: 'gone' };
    const answer = yes ? COS_YES_CLOSE : COS_NOT_YET;
    return this.d.telegramAnswer(svc, personKey, card.cardId, q.id, answer).ok ? { state: 'recorded', answer } : { state: 'failed' };
  }

  private syncOne(svc: WorkBoardService, ck: string, bs: BindingState, project: WaitCardProject | null, sources: SourceRec[], input: WaitCardsSyncInput, out: WaitCardsSyncResult): void {
    const cardId = waitCardId(ck);
    const newest = sources[sources.length - 1];
    if (!newest) return; // nothing recorded yet: nothing to mirror
    const st = input.states.get(ck) ?? null;
    // What the newest record says. `unknown`, or a project this read cannot see, changes nothing (absence is not evidence).
    let wait: { kind: WaitKind } | null = null;
    let clearing: 'closed' | 'paused' | 'parked' | 'verdict' | 'momentum' | null = null;
    if (bs.closed) clearing = 'closed';
    else if (bs.pausedBy) clearing = 'paused';
    else if (!project || !st || !st.lastVerdict || st.lastVerdict === 'unknown') return;
    else if (st.parked || st.breakerTripped) clearing = 'parked';
    else if (st.lastVerdict === 'waiting-on-user') {
      wait = { kind: waitKindOf(project.doneDefinition, st.lastDoneItems, project.measured) };
      // s12 §2b: a project with a Momentum owner wait gets Momentum's own card; the legacy answer card closes once.
      // A decision beside measured items is always its own card (cos-measured-done-items §2.5).
      if (wait.kind === 'answer' && !project.measured?.decide.length && this.momentumOwns(ck)) { wait = null; clearing = 'momentum'; }
    } else clearing = 'verdict';
    // s12 §2b: the feature turned on while a legacy answer card was open (the verdict now reads moving with the owner facet).
    if (clearing === 'verdict' && this.momentumOwns(ck)) clearing = 'momentum';

    const v = svc.view(cardId);
    const exists = svc.recordsOf(cardId).length > 0;
    const card = v?.card;
    // Its conversation, every sync (idempotent, an existence check): a crash between the create and this step heals here, not only at boot.
    if (card?.created && !card.redacted) { try { this.d.ensureConversation?.(cardId); } catch { /* @silent-fallback-ok: retried next sync and at boot */ } }
    // Fence: act only on a Chief of Staff record newer than the one the card last reflected. One repair passes it:
    // a card closed on a clearing record (cleared mirror) that reads open with no claim (a competing `created` with
    // other material voided its claim) is closed again; after an owner's reopen that waits for a newer clearing record.
    const repair = !!card?.created && card.mirror?.cleared === true && !card.done && !card.currentClaim && !!clearing;
    if (card?.created && card.mirror && compareHlc(newest.hlc, card.mirror.hlc) <= 0 && !repair) {
      // Backfill (needs-you-owner-source-adapters §6): a card that already reflects the newest record but predates the
      // stored wait kind gets it once, keeping the same ref and hlc so the fence does not move. Only when the card's
      // mirror IS the newest record (equal hlc): a holder whose data is behind writes nothing.
      if (wait && compareHlc(newest.hlc, card.mirror.hlc) === 0 && card.mirror.cleared !== true && card.mirror.waitKind === undefined
        && !card.redacted && !card.archives.length && !card.holds.length) {
        const k = svc.edit(SERVER, cardId, { mirror: { ...card.mirror, waitKind: wait.kind } });
        if (!k.ok) this.once(`${ck}:wait-kind:${k.error}`, 'cos-wait-card-edit-refused', { conversationKey: ck, step: 'wait-kind', reason: k.error });
        else out.edited.push(cardId);
      }
      return;
    }
    if (card && (card.redacted || card.archives.length || card.holds.length)) return; // a person's word wins

    if (wait && project) {
      // The record that started this wait (not merely the newest record) and the newest real note since.
      // After a close the new wait starts after the record the card was closed at (a park leaves no record of its own).
      const start = waitStart(sources, bs.bindingHlc, card?.mirror?.cleared ? card.mirror.hlc : null) ?? { rec: newest, note: null };
      const realNote = start.note;
      const mirrorOf = { ref: newest.ref, hlc: newest.hlc };
      const ownerName = this.d.ownerName?.() ?? null;
      if (!exists) {
        if (this.refusedAt.get(ck) === newest.ref) { out.skipped.push({ cardId, reason: 'waiting-for-a-newer-record' }); return; }
        if (svc.atSoftBudget()) {
          this.refusedAt.set(ck, newest.ref); this.once(`${ck}:soft-budget`, 'cos-wait-card-not-opened', { conversationKey: ck, reason: 'soft-open-cards' }); out.skipped.push({ cardId, reason: 'soft-open-cards' }); return; }
        const since = start.rec.at || newest.at;
        const text = composeWaitCard(project, wait.kind, st?.lastDoneItems ?? null, realNote, since, start.rec.ref, svc.limits(), { ownerName });
        const r = svc.createCard(SERVER, {
          ...text, doneWhen: [{ id: WAIT_CARD_ITEM, text: 'The Chief of Staff no longer marks this project waiting on you.', certify: 'agent-may-certify' }],
          carrier: 'owner', outward: false, links: [], projectKey: ck, covers: [waitCoverKey(ck)],
          mirror: { ...mirrorOf, waitSince: since, waitRef: start.rec.ref, ...(realNote ? { note: realNote } : {}), waitKind: wait.kind },
        }, { cardId, counted: true });
        if (!r.ok) {
          // Brake: a capacity refusal (the daily ceiling) is tried again only once a newer Chief of Staff record arrives
          // (its check cadence), never every tick. Other refusals (no owner wired yet, the store briefly unavailable) retry next tick.
          if (r.error === 'daily-card-ceiling') this.refusedAt.set(ck, newest.ref);
          this.once(`${ck}:${r.error}`, 'cos-wait-card-not-opened', { conversationKey: ck, reason: r.error }); out.skipped.push({ cardId, reason: r.error }); return;
        }
        try { this.d.ensureConversation?.(cardId); } catch (err) { /* @silent-fallback-ok: the card exists; its chat is created at the next write or boot (the key is derived) */ this.d.log?.('cos-wait-card-conversation-failed', { cardId, error: (err as Error)?.message }); }
        out.opened.push(cardId);
        return;
      }
      if (!card?.created) return; // records exist but no readable `created` yet (still replicating): wait
      // A new wait episode: the card finished (or waits on a confirm) for an earlier wait, or a clearing record
      // lies between the record the card reflects and now (a wait that cleared and came back between syncs).
      const finished = card.done || !!card.currentClaim;
      const clearedBetween = !!card.mirror && sources.some((s) => clears(s, bs.bindingHlc) && compareHlc(s.hlc, card.mirror!.hlc) > 0);
      // A card the person finished while the project still waits stays finished until a genuinely new wait starts.
      const newEpisode = clearedBetween || !card.mirror || card.mirror.cleared === true || (finished && start.rec.ref !== card.mirror.waitRef);
      if (finished && !newEpisode) {
        // The brief is not material: refreshing it on a finished card voids nothing and reopens nothing. Written only
        // when it differs, so a card carries the brief from the first newer check after an upgrade, then stays quiet.
        const keepText = composeWaitCard(project, wait.kind, st?.lastDoneItems ?? null, card.mirror?.note ?? realNote, card.mirror?.waitSince ?? start.rec.at, card.mirror?.waitRef ?? start.rec.ref, svc.limits(), { ownerName });
        // No wait kind here: this card is finished (never in the owner's waiting lane) and its mirror names an older
        // record than the kind computed now, so writing it would pair a kind with the wrong revision. A new wait
        // episode reopens the card through the branch below, which writes the kind with its own record.
        if (!sameBrief(card.brief, keepText.brief)) {
          const b = svc.edit(SERVER, cardId, { brief: keepText.brief });
          if (!b.ok) this.once(`${ck}:brief:${b.error}`, 'cos-wait-card-edit-refused', { conversationKey: ck, step: 'brief', reason: b.error });
          else out.edited.push(cardId);
        }
        return;
      }
      const since = newEpisode ? (start.rec.at || newest.at) : (card.mirror?.waitSince ?? start.rec.at);
      const waitRef = newEpisode ? start.rec.ref : (card.mirror?.waitRef ?? start.rec.ref);
      const note = newEpisode ? realNote : (card.mirror?.note ?? realNote);
      let text = composeWaitCard(project, wait.kind, st?.lastDoneItems ?? null, note, since, waitRef, svc.limits(), { ownerName });
      // A new wait on a finished card must change its material, so the earlier finish stops counting. The text no
      // longer carries a wait id, so when the new wait reads word for word like the old one, say "again".
      if (newEpisode && finished && text.need === card.need) text = composeWaitCard(project, wait.kind, st?.lastDoneItems ?? null, note, since, waitRef, svc.limits(), { ownerName, again: !card.need.includes('Waiting on you again since') });
      const changed = text.title !== card.title || text.need !== card.need || text.recommendation !== card.recommendation || text.whyYou !== card.whyYou || !sameBrief(card.brief, text.brief);
      if (!changed && !newEpisode && card.mirror?.waitKind === wait.kind) return;
      const r = svc.edit(SERVER, cardId, { ...text, mirror: { ...mirrorOf, waitSince: since, waitRef, ...(note ? { note } : {}), waitKind: wait.kind } }, { serverOwnedRewrite: finished });
      if (!r.ok) { this.once(`${ck}:edit:${r.error}`, 'cos-wait-card-edit-refused', { conversationKey: ck, reason: r.error }); out.skipped.push({ cardId, reason: r.error }); return; }
      (newEpisode && finished ? out.reopened : out.edited).push(cardId);
      return;
    }

    // The wait cleared: close the card once, on the FIRST clearing record after the one the card reflects (and,
    // after an owner's reopen, after that reopen). Evidence and claim keys and the evidence text derive from that
    // record and the card's reopen generation, so a retry after a crash between the writes, or a second holder,
    // writes the same records. `mirror` then moves to the NEWEST record, marked `cleared`, so the fence holds again
    // and a holder that lacks these records cannot read a later waiting check as a new wait.
    if (!clearing || !card?.created) return;
    if (!card.done && !card.currentClaim) {
      const lastReopen = card.taps.filter((t) => t.action === 'reopen').map((t) => t.hlc).sort(compareHlc).pop() ?? null;
      // The close rests on a clearing record after the wait it ends: after `mirror` while the card reflects that
      // wait, or after the wait's own start once the mirror already moved past the close; and after any reopen.
      const startHlc = card.mirror?.cleared ? (sources.find((s) => s.ref === card.mirror!.waitRef)?.hlc ?? card.mirror.hlc) : (card.mirror?.hlc ?? null);
      const after = (h: HlcTimestamp) => (!startHlc || compareHlc(h, startHlc) > 0) && (!lastReopen || compareHlc(h, lastReopen) > 0);
      const clearRec = clearing === 'parked' || clearing === 'momentum'
        ? (after(newest.hlc) ? newest : null)
        // A close with the owner's Yes is named itself (its own check stands before it), so a Reopen can be tied to it.
        : (clearing === 'closed' ? sources.filter((s) => s.tapRef && clears(s, bs.bindingHlc) && after(s.hlc)).at(-1) : undefined)
          ?? sources.find((s) => clears(s, bs.bindingHlc) && after(s.hlc)) ?? null;
      if (!clearRec) return; // nothing newer than the reopen yet: the next clearing record closes it
      const tag = createHash('sha256').update(`${clearRec.ref}|${card.reopens.join(',')}`).digest('hex').slice(0, 16);
      const counting = card.evidence.some((e) => e.itemId === WAIT_CARD_ITEM && e.counts);
      if (!counting) {
        const e = svc.addEvidence(SERVER, cardId, { itemId: WAIT_CARD_ITEM, text: clearingText(clearing, clearRec) }, { recordKey: `wc:${cardId}:v:cos-${tag}` });
        if (!e.ok) { this.once(`${ck}:evidence:${e.error}`, 'cos-wait-card-close-refused', { conversationKey: ck, step: 'evidence', reason: e.error }); out.skipped.push({ cardId, reason: e.error }); return; }
      }
      const c = svc.claimDone(SERVER, cardId, { recordKey: clearing === 'closed' && clearRec.tapRef ? yesClaimId(cardId, clearRec.ref, card.reopens) : `wc:${cardId}:c:cos-${tag}` });
      if (!c.ok) { this.once(`${ck}:claim:${c.error}`, 'cos-wait-card-close-refused', { conversationKey: ck, step: 'claim', reason: c.error }); out.skipped.push({ cardId, reason: c.error }); return; }
      out.closed.push(cardId);
    }
    if (card.mirror?.cleared !== true) {
      // Non-material: it voids nothing, and is allowed on a finished card. Written once per close, never per later check.
      const m = svc.edit(SERVER, cardId, { mirror: { ref: newest.ref, hlc: newest.hlc, cleared: true, ...(card.mirror?.waitSince ? { waitSince: card.mirror.waitSince } : {}), ...(card.mirror?.waitRef ? { waitRef: card.mirror.waitRef } : {}), ...(card.mirror?.note ? { note: card.mirror.note } : {}) } });
      if (!m.ok) this.once(`${ck}:mirror:${m.error}`, 'cos-wait-card-close-refused', { conversationKey: ck, step: 'mirror', reason: m.error });
    }
  }

  /**
   * The Chief of Staff question action (needs-you-owner-source-adapters §6): a project's own session puts one question
   * with fixed options on its wait card. The caller's binding is checked by the route; here: the lease holder only (the
   * epoch is captured at the check), a current open `answer` episode equal to the one the caller names (the card's mirror
   * AND the Chief of Staff's own current records, read fresh), the open question the caller expects, and an idempotency key.
   * The same checks run again inside the append (the board's fence), and the call is acknowledged only once the record is
   * durable, so a restart before the acknowledgement finds the record and a retry returns its id.
   */
  async askQuestion(input: ProjectQuestionInput, ctx: { holds: () => boolean; epoch: () => number; currentWait: () => CurrentWait; awaitDurable?: (seq: number) => Promise<void> }): Promise<ProjectQuestionResult> {
    const svc = this.d.board();
    if (!this.d.enabled() || !svc) return qRefuse(503, 'wait-cards-off');
    if (!ctx.holds()) return qRefuse(409, 'not the holder');
    let epoch: number;
    try { epoch = ctx.epoch(); } catch { epoch = -1; } // @silent-fallback-ok — an unreadable epoch refuses below
    if (!Number.isSafeInteger(epoch) || epoch < 0) return qRefuse(409, 'not the holder');
    const ck = input.conversationKey;
    if (typeof input.idempotencyKey !== 'string' || !IDEMPOTENCY_KEY_RE.test(input.idempotencyKey)) return qRefuse(400, 'idempotency-key-required');
    if (typeof input.expectedWaitEpisode !== 'string' || !/^[0-9a-f]{16}$/.test(input.expectedWaitEpisode)) return qRefuse(400, 'expected-wait-required');
    if (input.expectedQuestionId !== null && typeof input.expectedQuestionId !== 'string') return qRefuse(400, 'expected-question-required');
    if (typeof input.text !== 'string' || !input.text.trim() || input.text.length > SCHEMA_MAX.question) return qRefuse(400, 'question-text-invalid');
    if (!Array.isArray(input.options) || input.options.length === 0 || input.options.length > 64
      || !input.options.every((o) => typeof o === 'string' && o.trim().length > 0 && o.length <= SCHEMA_MAX.optionText)) return qRefuse(400, 'question-options-invalid');
    const text = input.text; const options = [...input.options] as string[];
    const expectedWaitEpisode = input.expectedWaitEpisode; const expectedQuestionId = input.expectedQuestionId as string | null;
    const cardId = waitCardId(ck);
    const prefix = projectQuestionKeyPrefix(cardId, ck, input.idempotencyKey);
    const request = { text, options, expectedWaitEpisode, expectedQuestionId };
    const key = projectQuestionKey(cardId, ck, input.idempotencyKey, request, epoch);
    // Replay first, whatever the wait now says: an acknowledgement lost before the wait ended is still recoverable. The same
    // request recorded under any epoch is a replay (the newest epoch's record answers); any other request is a mismatch.
    const prior = svc.recordsWithPrefix(cardId, `${prefix}:`);
    if (prior.length) {
      const same = prior.filter((r) => r.id.startsWith(`${prefix}:${projectQuestionContent(request)}:e`)
        && (r.d.writer as QuestionWriter | undefined)?.via === 'project-session' && (r.d.writer as { conversationKey?: string }).conversationKey === ck)
        .sort((a, b) => Number(b.d.leaseEpoch ?? -1) - Number(a.d.leaseEpoch ?? -1));
      if (!same.length) return qRefuse(409, 'idempotency-key-reused');
      const recorded = same[0].id;
      // A record this process appended and has not yet seen on disk is replayed only once it is (a concurrent retry, or a
      // retry after not-confirmed-durable). After a restart the index is rebuilt from disk, so the record is durable.
      const pending = this.pendingDurable.get(recorded);
      if (pending !== undefined && ctx.awaitDurable) {
        try { await ctx.awaitDurable(pending); this.pendingDurable.delete(recorded); }
        catch { return qRefuse(503, 'not-confirmed-durable', { questionId: recorded, message: 'The question was recorded but not yet confirmed on disk. Send the same call again; it returns this id once it is.' }); } // @silent-fallback-ok — named, retryable
      }
      return { ok: true, questionId: recorded, replay: true };
    }
    const owner = svc.ownerKey();
    if (!owner) return qRefuse(409, 'no-team-owner');
    // Unconfirmed records are never forgotten (a forgotten one could be replayed from memory): past the bound, ask later.
    if (this.pendingDurable.size >= PENDING_DURABLE_MAX) return qRefuse(503, 'too-many-unconfirmed', { message: 'Too many questions are still waiting to be confirmed on disk here. Try again shortly.' });
    // The episode and the expected open question, from the Chief of Staff's current records and the card, now and at the append.
    const check = (): string | null => {
      if (svc.recordsWithPrefix(cardId, `${prefix}:`).length) return 'idempotency-key-reused';
      const card = svc.view(cardId)?.card;
      if (!card?.created || card.redacted || card.archives.length || card.holds.length) return 'no-open-answer-wait';
      const m = card.mirror;
      if (card.done || card.currentClaim || !m || m.cleared || m.waitKind !== 'answer' || !m.waitRef) return 'no-open-answer-wait';
      const now = ctx.currentWait();
      if (!now || now.kind !== 'answer') return 'no-open-answer-wait';
      if (now.ref !== m.waitRef || waitEpisodeId(m.waitRef) !== expectedWaitEpisode) return 'wait-episode-changed';
      const open = card.openQuestion;
      if ((open?.id ?? null) !== expectedQuestionId) return 'question-changed';
      // Only the project's own question is replaced (a server-owned card takes no other writer's question).
      if (open && !isCosNotYetQuestion(open) && !(open.writer?.via === 'project-session' && open.writer.conversationKey === ck)) return 'question-not-replaceable';
      // The lease LAST, after every read (the complete read above can take time): a lease that ended meanwhile refuses.
      if (!ctx.holds() || ctx.epoch() !== epoch) return 'not the holder';
      return null;
    };
    let first: string | null;
    try { first = check(); } catch { first = 'not the holder'; } // @silent-fallback-ok — an unreadable lease or record refuses
    if (first) {
      const card = svc.view(cardId)?.card;
      return qRefuse(409, first, first === 'question-changed' ? { currentQuestionId: card?.openQuestion?.id ?? null } : undefined);
    }
    const r = svc.setWaitingOn({ kind: 'agent', server: true }, cardId, {
      principal: { personKey: owner }, question: { text, options },
      ...(expectedQuestionId ? { supersedes: expectedQuestionId, reason: PROJECT_QUESTION_SUPERSEDE_REASON } : {}),
    }, { projectSession: { conversationKey: ck, waitRef: svc.view(cardId)!.card.mirror!.waitRef!, leaseEpoch: epoch }, recordKey: key, fence: check });
    if (!r.ok) return qRefuse(r.status, r.error, r.detail);
    // Acknowledged only once durable: a crash before that leaves no acknowledged id behind, and a retry finds the record or writes it.
    if (r.seq !== undefined && ctx.awaitDurable) {
      this.pendingDurable.set(r.questionId, r.seq);
      try { await ctx.awaitDurable(r.seq); this.pendingDurable.delete(r.questionId); }
      catch { return qRefuse(503, 'not-confirmed-durable', { questionId: r.questionId, message: 'The question was recorded but not yet confirmed on disk. Send the same call again; it returns this id once it is.' }); } // @silent-fallback-ok — named, retryable
    }
    this.d.log?.('cos-project-question', { conversationKey: ck, cardId, questionId: r.questionId, waitEpisode: expectedWaitEpisode });
    return { ok: true, questionId: r.questionId, replay: false };
  }

  /**
   * What the project's session needs before it asks (§6): the open wait's public episode id and kind, and the question open
   * on the card now. Read on the lease holder only (the route refuses elsewhere). Null fields mean "no open wait" / "no question".
   */
  questionState(conversationKey: string, currentWait: CurrentWait): { waitEpisode: string | null; waitKind: WaitKind | null; openQuestion: { id: string; text: string; options: string[]; ownQuestion: boolean } | null } {
    const svc = this.d.board();
    const card = svc?.view(waitCardId(conversationKey))?.card;
    const m = card?.created && !card.redacted && !card.done ? card.mirror : null;
    const open = !!m && !m.cleared && !!m.waitRef && m.waitKind === 'answer' && currentWait?.kind === 'answer' && currentWait.ref === m.waitRef;
    const q = card?.openQuestion ?? null;
    return {
      waitEpisode: open ? waitEpisodeId(m!.waitRef!) : null,
      waitKind: open ? m!.waitKind ?? null : null,
      openQuestion: q ? { id: q.id, text: q.text, options: q.options ?? [], ownQuestion: q.writer?.via === 'project-session' && q.writer.conversationKey === conversationKey } : null,
    };
  }
}

// ── Project Momentum owner cards (docs/specs/project-momentum-s12-states.md §2b) ──────────────────────────────────

/** The one done item a Momentum card carries: the agent certifies it only from the judge's look. */
export const MOMENTUM_CARD_ITEM = 'momentum-owner-step';
const MOMENTUM_DONE_QUESTION = 'Tap Done once you have done this step.';
const MOMENTUM_NOT_DONE_QUESTION = 'That step does not read as done yet. Tap Done again once it is.';

/**
 * A Momentum owner card's text: the existing `answer` kind, with the need text the judge's one validated instruction
 * line (inert, credential-scrubbed). Never "open the dashboard", never the session's objective text.
 */
export function composeMomentumOwnerCard(projectTitle: string, instruction: string, scrub: (t: string) => string = (t) => t): { title: string; need: string; recommendation: string; whyYou: string; brief: WaitCardBrief } {
  const step = inertText(scrub(instruction)).slice(0, 200) || 'One step needs you.';
  const name = inertText(projectTitle).slice(0, 120) || 'A project';
  return {
    title: `${name} needs one step from you`.slice(0, 300),
    need: step,
    recommendation: 'Do the step, then tap Done. The agent checks it and the project carries on.',
    whyYou: 'Only you can do this step. Everything an agent can do or decide is handled without you.',
    brief: { ask: step },
  };
}

export interface MomentumCardOps {
  /** Open the card (server-owned, carried by the owner) and ask the one Done question. */
  open(input: { boardCardId: string; conversationKey: string; projectTitle: string; instruction: string }): { ok: true } | { ok: false; error: string };
  /** Close the card on the agent's own evidence (the wait ended, or it is no longer eligible). Idempotent per tag. */
  close(boardCardId: string, text: string, tag: string): { ok: boolean; error?: string };
  /** The owner's Done taps (answers to the card's questions), oldest first. */
  doneTaps(boardCardId: string): Array<{ tapId: string; at: number }>;
  /** After a look that read unresolved: say so, and ask for Done again. */
  notDoneYet(boardCardId: string): { ok: boolean; error?: string };
  /** The card exists and is not finished, removed, held or archived by a person. */
  isOpen(boardCardId: string): boolean;
  /** Why a card that is no longer open closed: the feature-off sweep, the agent's own close, or a person. Null: still open. */
  closedHow(boardCardId: string): 'feature-off' | 'agent' | 'person' | null;
  /** Close every Momentum card still open (the feature was switched off): the closed card ids, how many closes failed, and whether the board could be read. */
  sweepFeatureOff(): { closed: string[]; failed: number; scanned: boolean };
}

/** The evidence a feature-off close carries (also how the next pass recognises it and records `feature-off`). */
export const MOMENTUM_FEATURE_OFF_TEXT = 'Project Momentum was switched off, so this step is no longer tracked here.';
const MOMENTUM_COVER_PREFIX = 'cos:waiting:momentum-owner:';

/** The Momentum cards on the Work Board, through the existing Needs-you path the legacy wait cards feed. */
export function momentumCardOps(board: () => WorkBoardService | null, scrub: (t: string) => string = (t) => t): MomentumCardOps {
  const svc = () => { const b = board(); if (!b) throw new Error('board-unavailable'); return b; };
  return {
    open(input) {
      let b: WorkBoardService;
      try { b = svc(); } catch { return { ok: false, error: 'board-unavailable' }; } // @silent-fallback-ok: no board is a refusal the pass logs and retries
      const seen = b.view(input.boardCardId)?.card;
      if (seen?.created) {
        if (seen.openQuestion || seen.taps.some((t) => t.action === 'answer' && t.by.kind === 'person')
          || seen.done || seen.currentClaim || seen.redacted || seen.archives.length || seen.holds.length) return { ok: true };
      } else {
        if (b.atSoftBudget()) return { ok: false, error: 'soft-open-cards' };
        const text = composeMomentumOwnerCard(input.projectTitle, input.instruction, scrub);
        const r = b.createCard(SERVER, {
          ...text, doneWhen: [{ id: MOMENTUM_CARD_ITEM, text: 'The step reads as done at the agent\'s next look.', certify: 'agent-may-certify' }],
          carrier: 'owner', outward: false, links: [], projectKey: input.conversationKey, covers: [`cos:waiting:momentum-owner:${input.conversationKey}`],
        }, { cardId: input.boardCardId, counted: true });
        if (!r.ok) return { ok: false, error: r.error };
      }
      const q = b.setWaitingOn(SERVER, input.boardCardId, { principal: 'owner', question: { text: MOMENTUM_DONE_QUESTION } });
      if (!q.ok) return { ok: false, error: `question:${q.error}` };
      return { ok: true };
    },
    close(boardCardId, text, tag) {
      let b: WorkBoardService;
      try { b = svc(); } catch { return { ok: false, error: 'board-unavailable' }; } // @silent-fallback-ok: no board is a refusal the pass logs and retries
      const v = b.view(boardCardId);
      if (!v?.card.created) return { ok: true };
      if (v.card.done || v.card.currentClaim || v.card.redacted) return { ok: true };
      const t = createHash('sha256').update(tag).digest('hex').slice(0, 16);
      if (!v.card.evidence.some((e) => e.itemId === MOMENTUM_CARD_ITEM && e.counts)) {
        const e = b.addEvidence(SERVER, boardCardId, { itemId: MOMENTUM_CARD_ITEM, text }, { recordKey: `wc:${boardCardId}:v:mo-${t}` });
        if (!e.ok) return { ok: false, error: e.error };
      }
      const c = b.claimDone(SERVER, boardCardId, { recordKey: `wc:${boardCardId}:c:mo-${t}` });
      return c.ok ? { ok: true } : { ok: false, error: c.error };
    },
    doneTaps(boardCardId) {
      let b: WorkBoardService;
      try { b = svc(); } catch { return []; } // @silent-fallback-ok: no board reads no taps; they are read at the next pass
      const v = b.view(boardCardId);
      if (!v?.card.created) return [];
      return v.card.taps.filter((t) => t.action === 'answer' && t.by.kind === 'person').map((t) => ({ tapId: t.id, at: Date.parse(t.at) })).filter((t) => Number.isFinite(t.at)).sort((x, y) => x.at - y.at);
    },
    notDoneYet(boardCardId) {
      let b: WorkBoardService;
      try { b = svc(); } catch { return { ok: false, error: 'board-unavailable' }; } // @silent-fallback-ok: no board is a refusal the pass logs and retries
      const v = b.view(boardCardId);
      if (!v?.card.created || v.card.openQuestion) return { ok: true };
      const q = b.setWaitingOn(SERVER, boardCardId, { principal: 'owner', question: { text: MOMENTUM_NOT_DONE_QUESTION } });
      return q.ok ? { ok: true } : { ok: false, error: q.error };
    },
    isOpen(boardCardId) {
      let b: WorkBoardService;
      try { b = svc(); } catch { return false; } // @silent-fallback-ok: no board reads as no open card
      const v = b.view(boardCardId);
      return !!v?.card.created && !v.card.done && !v.card.currentClaim && !v.card.redacted && v.card.archives.length === 0 && v.card.holds.length === 0;
    },
    closedHow(boardCardId) {
      let b: WorkBoardService;
      try { b = svc(); } catch { return null; } // @silent-fallback-ok: no board: unknown, the record stays as it is
      const v = b.view(boardCardId);
      if (!v?.card.created) return null;
      const open = !v.card.done && !v.card.currentClaim && !v.card.redacted && v.card.archives.length === 0 && v.card.holds.length === 0;
      if (open) return null;
      if (v.card.evidence.some((e) => e.itemId === MOMENTUM_CARD_ITEM && e.counts && e.text === MOMENTUM_FEATURE_OFF_TEXT)) return 'feature-off';
      if (v.card.redacted || v.card.archives.length || v.card.holds.length) return 'person';
      return 'agent';
    },
    sweepFeatureOff() {
      let b: WorkBoardService;
      try { b = svc(); } catch { return { closed: [], failed: 0, scanned: false }; } // @silent-fallback-ok: no board: nothing swept, tried again next sync
      const ids = new Set<string>();
      for (const e of b.entries()) {
        const d = e.data;
        if (d.recordType === 'created' && typeof d.cardId === 'string' && Array.isArray(d.covers) && (d.covers as unknown[]).some((c) => typeof c === 'string' && c.startsWith(MOMENTUM_COVER_PREFIX))) ids.add(d.cardId);
      }
      const closed: string[] = []; let failed = 0;
      for (const id of ids) {
        const v = b.view(id);
        if (!v?.card.created || v.card.done || v.card.currentClaim || v.card.redacted || v.card.archives.length || v.card.holds.length) continue; // a person's word wins
        const r = this.close(id, MOMENTUM_FEATURE_OFF_TEXT, `${id}|feature-off`);
        if (r.ok) closed.push(id); else failed++;
      }
      return { closed, failed, scanned: true };
    },
  };
}
