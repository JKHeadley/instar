/**
 * Chief of Staff measured done items (docs/specs/cos-measured-done-items.md, Chief 5f5c8f99 / dcacc18f).
 *
 * A pure fold over one project's lifecycle events: which judged done items the Chief moved to agents, each item's one
 * exclusive state (§2.4), and the project rule that follows from the CURRENT states (§2.5). It never certifies an
 * item, writes nothing and reads no clock of its own (the caller passes `nowMs`).
 *
 * An item is moved only when its newest designation is valid, newer than every owner restore, and the Chief's notice
 * for THAT designation is confirmed delivered (§2.3). A restore voids every older designation, so a late delivery
 * receipt or a retried notice can never revive it, in any arrival order.
 *
 * Signal vs. Authority: a `met` report is a symbol. It moves an item to "measured done, with evidence" and nothing
 * more; only the owner's taps close a project.
 */
import crypto from 'node:crypto';
import type { HlcTimestamp } from './HybridLogicalClock.js';
import { compareHlc } from './TopicPinReplicatedStore.js';

/** The lifecycle events this feature adds (all `binding-lifecycle` records). */
export const MEASURE_EVENTS = ['item-classification', 'measure-review', 'item-measured', 'move-notice', 'item-owner-decision', 'measure-requested'] as const;
/** Every lifecycle event this feature validates, including the project session's report (§2.2). */
export const MEASURE_RECORD_EVENTS = ['agent-item-report', ...MEASURE_EVENTS] as const;
export type MeasureRecordEvent = typeof MEASURE_RECORD_EVENTS[number];
/** Writers (§2.1). The server stamps these from the caller's place binding; a body field never names the writer. */
export const CHIEF_SESSION_WRITER = 'chief-of-staff-session';
export const CHIEF_LOOP_WRITER = 'chief-of-staff';
export const PROJECT_SESSION_WRITER = 'project-session';
export const REVIEW_WRITER = 'review-session';
/** §2.4 defaults when the Chief gives no dates. */
export const DEFAULT_FIRST_REPORT_MS = 24 * 3_600_000;
export const DEFAULT_EXPECTED_MS = 7 * 24 * 3_600_000;
/** Text bound (Decision points: the store's existing owner-field limit). */
export const MEASURE_TEXT_MAX = 2000;

/** The item states of §2.4, in evaluation order. */
export type ItemState = 'owner-checked' | 'owner-decision' | 'evidence-met' | 'measuring' | 'overdue';
/** The project rule of §2.5, from current states. `null` = measured behaviour is not active (existing path). */
export type MeasuredRule = 'decision' | 'measuring' | 'confirm' | 'complete' | null;

/** §2.5: one deadline's remeasure request is sent at most this many times (15 min, 30 min, 1 h, 2 h apart), counted from records. */
export const REMEASURE_MAX_ATTEMPTS = 5;
const REMEASURE_FIRST_GAP_MS = 15 * 60_000;
/** A machine that has just taken the lease sends nothing for this long, so the previous holder's recorded attempts can replicate to it. */
export const REMEASURE_TAKEOVER_WAIT_MS = 15 * 60_000;
/** What the message router knows of the newest send: it reached the session, is still held, there is no session now, or neither. */
export type RemeasureState = 'reached' | 'held' | 'no-session' | 'open';
/** @self-action-controller: cos-remeasure-request — the next step for one overdue item; pure, so a restart changes nothing. */
export function remeasureStep(state: RemeasureState, attemptsAtMs: readonly number[], nowMs: number): 'delivered' | 'send' | 'wait' | 'stop' {
  const n = attemptsAtMs.length;
  if (n > 0 && state === 'reached') return 'delivered';
  if (state === 'held' || state === 'no-session') return 'wait';
  if (n >= REMEASURE_MAX_ATTEMPTS) return 'stop';
  return n === 0 || nowMs - Math.max(...attemptsAtMs) >= REMEASURE_FIRST_GAP_MS * 2 ** (n - 1) ? 'send' : 'wait';
}
export interface RemeasureSender {
  state: (conversationKey: string, requestKey: string) => Promise<RemeasureState>;
  /** True only once the message reached the project's session. */
  send: (conversationKey: string, requestKey: string, subject: string, body: string) => Promise<boolean>;
}
export interface LifecycleEv { data: Record<string, unknown>; hlc: HlcTimestamp }
export interface JudgedItem { id: string; text: string; checkRef: string; personal?: boolean }

export interface Designation {
  id: string; condition: string; why: string; firstReportBy: string; expectedBy: string; at: string; session: string;
  reviewKey: string; reviewerConversation: string; restoreKey: string;
  /** The notice for THIS designation was confirmed delivered (§2.3). */
  noticeDelivered: boolean;
  /** A `delivered: true` notice record exists (Telegram accepted it once); such a notice is never re-sent. */
  noticeConfirmed: boolean;
}

export type Classification = 'technical' | 'personal' | 'ambiguous';

export interface MeasuredItemView {
  itemId: string;
  /** §2.1 protective classification: 'blocked' (any personal or ambiguous record, or the owner's mark), 'technical' (at
   *  least one technical record and none blocking), or 'unclassified'. Only 'technical' can ever move. */
  classification: 'blocked' | 'technical' | 'unclassified';
  text: string;
  state: ItemState;
  /** The newest valid designation (not restored, on the current binding and checkRef), delivered or not. */
  designation: Designation | null;
  /** The designation is live AND its notice was delivered: the item has left the owner's view. */
  moved: boolean;
  report: { key: string; itemState: 'met' | 'not-met'; evidence: string; at: string; nextCheckBy: string | null } | null;
  /** The current deadline for states measuring / overdue; null otherwise. */
  deadline: string | null;
  restored: boolean;
  /** The item's newest owner restore key, or 'none': a review and a designation must both name it (§2.3). */
  restoreKey: string;
}

export interface MeasuredProject {
  /** At least one moved, unchecked item and no stripped measured record: measured behaviour applies (§2.5). */
  active: boolean;
  /** A measured record for this project survived only in stripped form (mixed build): measured behaviour stays off. */
  stripped: boolean;
  items: MeasuredItemView[];
  /** The newest owner reopen's key, or 'none' (§2.2 generation). */
  reopenKey: string;
  /** Hash of every item-state input; folded into the loop's evidence hash so no verdict is carried across a change. */
  fingerprint: string;
  /** §2.5 rule from current states; null when not active. Rules 3 and 4 need passing deterministic checks. */
  rule: MeasuredRule;
  /** Live designations whose notice is not yet confirmed delivered: the item stays the owner's until it is (§2.3). */
  noticesPending: Array<{ itemId: string; assignmentId: string }>;
  /** State-5 items whose remeasure request for the current deadline has not been confirmed delivered (§2.5). */
  requestsDue: Array<{ itemId: string; requestKey: string; assignmentId: string; condition: string; deadline: string }>;
  /** Moved items unresolved past their designation's expectedBy (§2.4 one-time owner line). */
  pastExpected: Array<{ itemId: string; text: string; since: string; expectedBy: string }>;
}

export function hlcId(h: HlcTimestamp): string { return `${h.physical}.${h.logical}.${h.node}`; }
const isIso = (v: unknown): v is string => typeof v === 'string' && v.length >= 10 && v.length <= 40 && Number.isFinite(Date.parse(v));
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** A request is keyed by assignment, generation and deadline (§2.5), so a reopen always gets a fresh one. */
export function measureRequestKey(assignmentId: string, generation: string, deadline: string): string {
  return crypto.createHash('sha256').update(JSON.stringify([assignmentId, generation, deadline]), 'utf8').digest('hex');
}

/** One of ours, but missing the fields a full write always carries (an older build's stripped copy, or the validator's marker). */
function strippedCopy(d: Record<string, unknown>): boolean {
  if (d.stripped === true) return true;
  switch (d.event) {
    case 'item-classification': case 'measure-review': case 'item-measured': case 'item-owner-decision': case 'move-notice':
      return typeof d.itemId !== 'string' || typeof d.checkRef !== 'string';
    default: return false; // An old-shape report is not stripped: it is simply ignored (§1).
  }
}

export function conditionHash(condition: string): string {
  return crypto.createHash('sha256').update(condition, 'utf8').digest('hex');
}

/**
 * Check A (§2.3) over records: the designation's review exists on this binding, was written from a conversation that
 * is neither the root nor the project's, says `agree`, and matches item, checkRef, condition and restore key.
 */
export function reviewMatches(review: Record<string, unknown> | undefined, desig: Record<string, unknown>, ctx: { rootConversationKey: string; projectConversationKey: string }): boolean {
  if (!review || review.event !== 'measure-review' || review.by !== REVIEW_WRITER || review.verdict !== 'agree') return false;
  const rc = str(review.reviewerConversation);
  if (!rc || rc === ctx.rootConversationKey || rc === ctx.projectConversationKey) return false;
  return review.itemId === desig.itemId && review.checkRef === desig.checkRef && review.restoreKey === desig.restoreKey
    && review.conditionHash === conditionHash(str(desig.condition));
}

/** A classification counts only from a conversation other than the root and the project's (§2.1). Protection by
 *  default: any personal or ambiguous record blocks for good on this checkRef; no technical record = unclassified. */
export function classificationOf(records: Array<Record<string, unknown>>, ctx: { rootConversationKey: string; projectConversationKey: string; bindingHlc: HlcTimestamp }): 'blocked' | 'technical' | 'unclassified' {
  let technical = false;
  for (const d of records) {
    if (d.event !== 'item-classification' || d.by !== REVIEW_WRITER) continue;
    const rc = str(d.reviewerConversation);
    if (!rc || rc === ctx.rootConversationKey || rc === ctx.projectConversationKey) continue;
    // A block follows the item's checkRef across every binding (a rebind that keeps the item never clears it); a
    // technical classification counts only on the current binding.
    if (d.classification === 'personal' || d.classification === 'ambiguous') return 'blocked';
    const b = d.bindingHlc as HlcTimestamp | undefined;
    if (d.classification === 'technical' && b && typeof b === 'object' && compareHlc(b, ctx.bindingHlc) === 0) technical = true;
  }
  return technical ? 'technical' : 'unclassified';
}

/** The loop's re-check of the sources behind a move (§2.3): the receipt behind a `move-notice` with `delivered: true`.
 *  Pure callers (tests, the store's read) that pass none get "not verified", so nothing moves without it. */
export interface MoveVerifier { noticeReceipt(notice: Record<string, unknown>, assignmentId: string): boolean }

export interface FoldInput {
  events: LifecycleEv[];
  bindingHlc: HlcTimestamp;
  /** The project session's name; a review by it (or by the designating session) is not distinct (§2.1). */
  projectConversationKey: string;
  rootConversationKey: string;
  verifier?: MoveVerifier;
  judged: JudgedItem[];
  ownerChecked: ReadonlySet<string>;
  deterministicPass: boolean;
  nowMs: number;
}

/** §§2.3–2.5: the measured view of one bound project. */
export function foldMeasuredProject(input: FoldInput): MeasuredProject {
  const { events, bindingHlc, judged, ownerChecked, nowMs } = input;
  const sorted = [...events].sort((a, b) => compareHlc(a.hlc, b.hlc));
  const onBinding = (d: Record<string, unknown>): boolean => {
    const b = d.bindingHlc as HlcTimestamp | undefined;
    return !!b && typeof b === 'object' && compareHlc(b, bindingHlc) === 0;
  };
  let reopen: LifecycleEv | null = null;
  for (const ev of sorted) if (ev.data.event === 'reopened' && ev.data.by === 'owner-tap') reopen = ev;
  const reopenKey = reopen ? hlcId(reopen.hlc) : 'none';
  const stripped = sorted.some((ev) => onBinding(ev.data) && (MEASURE_RECORD_EVENTS as ReadonlyArray<string>).includes(String(ev.data.event)) && strippedCopy(ev.data));
  const requestDelivered = new Set<string>();
  for (const ev of sorted) if (ev.data.event === 'measure-requested' && ev.data.delivered === true && typeof ev.data.requestKey === 'string') requestDelivered.add(ev.data.requestKey);

  // Review records by key, and which review each designation cites first (§2.3: a review is spent once).
  const reviews = new Map<string, Record<string, unknown>>();
  const firstCiter = new Map<string, string>();
  for (const ev of sorted) {
    if (!onBinding(ev.data)) continue;
    if (ev.data.event === 'measure-review') reviews.set(hlcId(ev.hlc), ev.data);
    if (ev.data.event === 'item-measured' && typeof ev.data.reviewKey === 'string' && !firstCiter.has(ev.data.reviewKey)) firstCiter.set(ev.data.reviewKey, hlcId(ev.hlc));
  }
  const ctx = { rootConversationKey: input.rootConversationKey, projectConversationKey: input.projectConversationKey };
  const items: MeasuredItemView[] = [];
  const fp: unknown[] = [reopenKey, stripped];
  for (const it of judged) {
    const mine = sorted.filter((ev) => ev.data.itemId === it.id && ev.data.checkRef === it.checkRef && onBinding(ev.data));
    const restores = mine.filter((ev) => ev.data.event === 'item-owner-decision' && ev.data.by === 'owner-tap');
    const newestRestore = restores.length ? restores[restores.length - 1] : null;
    // §2.3: only the newest designation is the candidate; superseded never revives.
    const designs = mine.filter((ev) => ev.data.event === 'item-measured');
    const a = designs.length ? designs[designs.length - 1] : null;
    const personalMark = it.personal === true;
    const anyBinding = sorted.filter((ev) => ev.data.itemId === it.id && ev.data.checkRef === it.checkRef).map((ev) => ev.data);
    const classification = personalMark ? 'blocked' : classificationOf(anyBinding, { ...ctx, bindingHlc });
    const assignmentId = a ? hlcId(a.hlc) : '';
    const reviewKey = a ? str(a.data.reviewKey) : '';
    const review = reviewKey ? reviews.get(reviewKey) : undefined;
    const restoreKey = newestRestore ? hlcId(newestRestore.hlc) : 'none';
    const valid = !!(a && a.data.by === CHIEF_SESSION_WRITER && isIso(a.data.firstReportBy) && isIso(a.data.expectedBy)
      && (!newestRestore || compareHlc(a.hlc, newestRestore.hlc) > 0)
      && a.data.restoreKey === restoreKey                      // it saw the newest restore (§2.3)
      && firstCiter.get(reviewKey) === assignmentId            // its review was not already spent
      && reviewMatches(review, a.data, ctx)
      && classification === 'technical');                       // protected by default; a block always wins
    // A notice counts only for this exact designation, and only while the designation is live: a receipt that lands
    // after a restore cannot revive it, because the designation itself is then older than the restore (§2.3).
    const confirmedNotices = mine.filter((ev) => ev.data.event === 'move-notice' && ev.data.by === CHIEF_LOOP_WRITER
      && ev.data.assignmentId === assignmentId && ev.data.delivered === true);
    const noticeDelivered = valid && !!input.verifier && confirmedNotices.some((ev) => input.verifier!.noticeReceipt(ev.data, assignmentId));
    // Confirmed once (the loop recorded Telegram's acceptance): never re-sent, even when the receipt cannot be re-read
    // now (an old message on a restarted or new lease holder). The item then stays visible until the receipt is read
    // again; acceptance by Telegram is not a read by the owner, and nothing here claims one.
    const noticeConfirmed = confirmedNotices.length > 0;
    // A stripped record anywhere on the project keeps every item with the owner (fails toward visible, project-wide).
    const moved = valid && noticeDelivered && !stripped;
    let report: LifecycleEv | null = null;
    if (moved) {
      for (const ev of mine) {
        const d = ev.data;
        if (d.event !== 'agent-item-report' || d.by !== PROJECT_SESSION_WRITER) continue;
        if (d.assignmentId !== assignmentId || d.generation !== reopenKey) continue;
        if (d.itemState !== 'met' && d.itemState !== 'not-met') continue;
        report = ev;
      }
    }
    let state: ItemState;
    let deadline: string | null = null;
    if (ownerChecked.has(it.id)) state = 'owner-checked';
    else if (!moved) state = 'owner-decision';
    else if (report && report.data.itemState === 'met') state = 'evidence-met';
    else {
      const expected = a!.data.expectedBy as string;
      if (!report) deadline = a!.data.firstReportBy as string;
      else {
        const next = isIso(report.data.nextCheckBy) ? report.data.nextCheckBy as string : expected;
        deadline = Date.parse(next) < Date.parse(expected) ? next : expected;
      }
      state = nowMs > Date.parse(deadline) ? 'overdue' : 'measuring';
    }
    items.push({
      itemId: it.id, text: it.text, classification, state, moved, deadline, restored: restores.length > 0, restoreKey,
      designation: valid ? { id: assignmentId, condition: str(a!.data.condition), why: str(a!.data.why), firstReportBy: str(a!.data.firstReportBy),
        expectedBy: str(a!.data.expectedBy), at: str(a!.data.at), session: str(a!.data.session), reviewKey, reviewerConversation: str(review!.reviewerConversation), restoreKey, noticeDelivered, noticeConfirmed } : null,
      report: report ? { key: hlcId(report.hlc), itemState: report.data.itemState as 'met' | 'not-met', evidence: str(report.data.evidence), at: str(report.data.at), nextCheckBy: isIso(report.data.nextCheckBy) ? report.data.nextCheckBy as string : null } : null,
    });
    fp.push([it.id, it.checkRef, classification, state, assignmentId || null, valid, noticeDelivered, report ? hlcId(report.hlc) : null, restores.map((v) => hlcId(v.hlc)), deadline]);
  }
  const live = items.some((i) => i.moved && i.state !== 'owner-checked');
  const active = live && !stripped;
  let rule: MeasuredRule = null;
  if (active) {
    if (items.some((i) => i.state === 'owner-decision')) rule = 'decision';
    else if (items.some((i) => i.state === 'measuring' || i.state === 'overdue')) rule = 'measuring';
    else if (!input.deterministicPass) rule = null;
    else if (items.some((i) => i.state === 'owner-checked')) rule = 'confirm';
    else rule = 'complete';
  }
  const noticesPending = stripped ? [] : items.filter((i) => i.designation && !i.designation.noticeDelivered && !i.designation.noticeConfirmed && i.state !== 'owner-checked')
    .map((i) => ({ itemId: i.itemId, assignmentId: i.designation!.id }));
  const requestsDue = active ? items.filter((i) => i.state === 'overdue' && i.designation && i.deadline).map((i) => {
    const requestKey = measureRequestKey(i.designation!.id, reopenKey, i.deadline!);
    return { itemId: i.itemId, requestKey, assignmentId: i.designation!.id, condition: i.designation!.condition, deadline: i.deadline! };
  }).filter((r) => !requestDelivered.has(r.requestKey)) : [];
  const pastExpected = active ? items.filter((i) => i.moved && i.state !== 'evidence-met' && i.state !== 'owner-checked' && nowMs > Date.parse(i.designation!.expectedBy))
    .map((i) => ({ itemId: i.itemId, text: i.text, since: i.designation!.at, expectedBy: i.designation!.expectedBy })) : [];
  const fingerprint = crypto.createHash('sha256').update(JSON.stringify(fp), 'utf8').digest('hex');
  return { active, stripped, items, reopenKey, fingerprint, rule, noticesPending, requestsDue, pastExpected };
}

const SHA_RE = /^[0-9a-f]{64}$/;
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const ITEM_ID_MAX = 64;
const KEY_MAX = 200;

/**
 * Field validation for one measured-item lifecycle event (§2.2). Returns the fields to keep, or null to refuse.
 * An old-shape report (no assignment) is refused (§1). A copy that kept only the base fields (an older build's
 * stripped copy) is kept as `{ stripped: true }`, so the fold can keep measured behaviour off for that project.
 */
export function validateMeasureEvent(raw: Record<string, unknown>): Record<string, unknown> | null {
  const v = validateMeasureFields(raw);
  // The writer's request id lets the route read back the key it wrote; it carries no meaning in the fold.
  return v && !v.stripped && text(raw.requestId, KEY_MAX) ? { ...v, requestId: raw.requestId } : v;
}

function validateMeasureFields(raw: Record<string, unknown>): Record<string, unknown> | null {
  const by = raw.by;
  if (typeof by !== 'string' || by.length > 64) return null;
  const e = raw.event;
  if ((e === 'item-classification' || e === 'measure-review' || e === 'item-measured' || e === 'item-owner-decision' || e === 'move-notice') && raw.itemId === undefined && raw.checkRef === undefined) {
    return { by, stripped: true };
  }
  const item = (): boolean => text(raw.itemId, ITEM_ID_MAX) && typeof raw.checkRef === 'string' && SHA_RE.test(raw.checkRef);
  switch (e) {
    case 'item-classification':
      if (by !== REVIEW_WRITER || !item() || (raw.classification !== 'technical' && raw.classification !== 'personal' && raw.classification !== 'ambiguous')) return null;
      if (!text(raw.reason, MEASURE_TEXT_MAX) || !text(raw.reviewerConversation, KEY_MAX) || !text(raw.session, KEY_MAX)) return null;
      return { by, itemId: raw.itemId, checkRef: raw.checkRef, classification: raw.classification, reason: raw.reason, reviewerConversation: raw.reviewerConversation, session: raw.session };
    case 'measure-review':
      if (by !== REVIEW_WRITER || !item() || (raw.verdict !== 'agree' && raw.verdict !== 'dissent')) return null;
      if (typeof raw.conditionHash !== 'string' || !SHA_RE.test(raw.conditionHash) || !text(raw.restoreKey, KEY_MAX) || !text(raw.reviewerConversation, KEY_MAX) || !text(raw.session, KEY_MAX)) return null;
      if (raw.note !== undefined && (typeof raw.note !== 'string' || raw.note.length > MEASURE_TEXT_MAX)) return null;
      return { by, itemId: raw.itemId, checkRef: raw.checkRef, conditionHash: raw.conditionHash, restoreKey: raw.restoreKey, verdict: raw.verdict,
        reviewerConversation: raw.reviewerConversation, session: raw.session, ...(typeof raw.note === 'string' ? { note: raw.note } : {}) };
    case 'item-measured': {
      if (by !== CHIEF_SESSION_WRITER || !item() || !text(raw.condition, MEASURE_TEXT_MAX) || !text(raw.why, MEASURE_TEXT_MAX) || !text(raw.session, KEY_MAX)) return null;
      if (!isIso(raw.firstReportBy) || !isIso(raw.expectedBy) || Date.parse(raw.firstReportBy) > Date.parse(raw.expectedBy)) return null;
      if (!text(raw.reviewKey, KEY_MAX) || !text(raw.restoreKey, KEY_MAX)) return null;
      return { by, itemId: raw.itemId, checkRef: raw.checkRef, condition: raw.condition, why: raw.why, firstReportBy: raw.firstReportBy,
        expectedBy: raw.expectedBy, session: raw.session, reviewKey: raw.reviewKey, restoreKey: raw.restoreKey };
    }
    case 'move-notice':
      if (by !== CHIEF_LOOP_WRITER || !item() || !text(raw.assignmentId, KEY_MAX) || !text(raw.messageRef, KEY_MAX) || typeof raw.delivered !== 'boolean') return null;
      return { by, itemId: raw.itemId, checkRef: raw.checkRef, assignmentId: raw.assignmentId, messageRef: raw.messageRef, delivered: raw.delivered };
    case 'item-owner-decision':
      return by === 'owner-tap' && item() ? { by, itemId: raw.itemId, checkRef: raw.checkRef } : null;
    case 'agent-item-report': {
      if (by !== PROJECT_SESSION_WRITER || !item() || (raw.itemState !== 'met' && raw.itemState !== 'not-met')) return null;
      if (!text(raw.assignmentId, KEY_MAX) || !text(raw.generation, KEY_MAX) || !text(raw.evidence, MEASURE_TEXT_MAX) || !text(raw.session, KEY_MAX)) return null;
      if (raw.itemState === 'not-met' && !isIso(raw.nextCheckBy)) return null;
      return { by, itemId: raw.itemId, checkRef: raw.checkRef, itemState: raw.itemState, assignmentId: raw.assignmentId, generation: raw.generation,
        evidence: raw.evidence, session: raw.session, ...(raw.itemState === 'not-met' ? { nextCheckBy: raw.nextCheckBy } : {}) };
    }
    case 'measure-requested':
      if (by !== CHIEF_LOOP_WRITER || !text(raw.itemId, ITEM_ID_MAX) || typeof raw.requestKey !== 'string' || !SHA_RE.test(raw.requestKey) || typeof raw.delivered !== 'boolean') return null;
      return { by, itemId: raw.itemId, requestKey: raw.requestKey, delivered: raw.delivered };
    default: return null;
  }
}

/** The stable restore token for one designation (§2.3): every send and retry of its notice carries the same one. */
export function restoreToken(secret: string, conversationKey: string, assignmentId: string): string {
  return crypto.createHmac('sha256', secret).update(JSON.stringify(['cos-restore', conversationKey, assignmentId]), 'utf8').digest('hex').slice(0, 32);
}

/** One sent message as the messaging source recorded it. `messageRef` is the id the source assigned when it accepted
 *  the send, and `outbound` is true only for a message this agent sent (never an inbound copy of the same text). */
export interface NoticeReceipt { messageRef: string; outbound: boolean; status: string; conversationKey: string; text: string }

/**
 * The complete link stands in the text, by itself: before it the start or a space, then at most opening marks (or the
 * "](" of a named link); behind it at most closing marks, then a space or the end. Anything else is another link.
 */
function carriesLink(text: string, link: string): boolean {
  for (let at = text.indexOf(link); at >= 0; at = text.indexOf(link, at + 1)) {
    if (/(?:(?:^|\s)[(\[{<"'“„*]*|\]\()$/.test(text.slice(0, at)) && /^[)\]}>"'”“.,:;!?*]*(?:\s|$)/.test(text.slice(at + link.length))) return true;
  }
  return false;
}

/**
 * Check B (§2.3) over one receipt: delivered (not queued / pending / retrying) to the owner's root conversation, with
 * the complete restore link of this item's current designation, in a message that also says something. The link names
 * the item, so one plain message can tell about several; neither the item's text nor the reason is repeated word for word.
 */
export function receiptMatches(receipt: NoticeReceipt | null, want: { messageRef: string; root: string; restoreAction: string }): boolean {
  // Identity first: the receipt is for exactly the message the notice recorded, and it is our own outbound send. A
  // reader that returns a different message, or an inbound copy with the same text and link, never satisfies it.
  if (!receipt || !want.messageRef || receipt.messageRef !== want.messageRef || receipt.outbound !== true) return false;
  if (receipt.status !== 'delivered' || !want.root || receipt.conversationKey !== want.root) return false;
  const t = receipt.text ?? '';
  return !!want.restoreAction && /\p{L}{2,}/u.test(t.replace(/https?:\/\/\S+/g, ' ')) && carriesLink(t, want.restoreAction);
}

/**
 * Check B's source (§2.3) over the Telegram topic log. An outbound row (`fromUser: false`) is appended only after
 * Telegram accepted the send and returned its message id, so a row with that id IS the delivery receipt. The notice's
 * `messageRef` is that decimal id. An inbound row (the owner pasting the same text) is `outbound: false`; a row with
 * another id is not this notice. No row ⇒ null (not delivered, as far as this machine can prove).
 */
export function telegramNoticeReceipt(history: ReadonlyArray<{ messageId: number; topicId: number | null; text: string; fromUser: boolean }>, rootTopic: number | null, messageRef: string): NoticeReceipt | null {
  if (rootTopic === null || !/^[1-9]\d{0,15}$/.test(messageRef)) return null;
  const id = Number(messageRef);
  const row = history.find((e) => e.messageId === id && e.topicId === rootTopic && e.fromUser === false);
  if (!row) return null;
  return { messageRef, outbound: true, status: 'delivered', conversationKey: `telegram:${rootTopic}`, text: String(row.text ?? '') };
}
