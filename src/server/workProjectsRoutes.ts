/**
 * Projects on the Work door (docs/specs/work-front-doors.md §7 stage 2, slice 2a; plan:
 * .instar/lanes/work-front-doors-1114/stage2-plan.md). One read for the console, the phones and the Mac app:
 * the Chief of Staff's bound projects, where each stands, its done list, the topics with an active project in the
 * registry that nobody tracks (without checks or actions), and the work-board cards that belong
 * to it (a card's `projectKey` is the project's conversation key). Cards with no project are listed apart.
 *
 * Read-only; no new store. A source that cannot be read is named in `couldNotCheck`, never shown as empty.
 * Owner only in 2a: a member's or guest's phone gets no project names (spec §4.4) and an empty answer.
 */
import { cardConversationKey } from '../core/WorkCardStore.js';
import { stepWords } from '../../dashboard/console/project-step.js';
import { nextStep, readableMilestones } from './projectMomentumWatch.js';
import { openEpisode, latestWake } from '../core/MomentumCaptureService.js';
import type { MomentumUnionEntry } from '../core/ProjectMomentumFold.js';
import { createListReads, readListMomentum } from './projectListMomentum.js';
export { readListMomentum } from './projectListMomentum.js';
import { Cron } from 'croner';
import { createHash } from 'node:crypto';
import type { Request, Response, Router } from 'express';
import { needsViewer, type NeedsViewerRole } from './needsRoutes.js';
import { ownerDeviceOf, ownerDeviceOnly } from './mobilePairingRoutes.js';
import { sendWithSteadyTag } from './conversationPeerPages.js';
import { doneItemCheckRef, isValidConversationKey } from '../core/ChiefOfStaffStore.js';
import type { CheckNowResult } from '../core/ChiefOfStaffLoop.js';
import { activeRegistryTopics, continuedTopics, openAfterClosing, registryTopicId, type RegistryProjectRow } from '../core/workFrontDoorsGraph.js';
import { verifiedEntityName } from '../messaging/shared/channelIdentity.js';

/** Stays 1: the row fields of docs/specs/work-door-project-rows.md §3.1 are additive; a client detects them by `actions`. */
export const PROJECTS_SCHEMA_VERSION = 1;
/** One shared build for this long after it finishes (the owner's read; the union read is not free). */
export const PROJECTS_CACHE_MS = 10_000;
export const PROJECTS_MAX_CARDS_PER_PROJECT = 50;
/** "Last worked on": nothing older than this is shown, and no more than this many characters. */
export const LAST_WORK_MAX_AGE_MS = 3 * 60 * 60_000;
export const LAST_WORK_MAX_CHARS = 200;

import { dayWords, isWaitFacet, projectState, projectWaitWords, PROJECT_STATE_WORDS, type ProjectState, type ProjectWaitFacet } from '../core/projectStateWords.js';
export { dayWords, projectState, PROJECT_STATE_WORDS, WAIT_FACET_WORDS, type ProjectState, type ProjectWaitFacet } from '../core/projectStateWords.js';

/** Pinned order: what needs the person first, finished last. */
const STATE_ORDER: ProjectState[] = ['waiting-on-you', 'stopped-retrying', 'stalled', 'drifting', 'claims-done', 'moving', 'quiet', 'unknown', 'paused', 'done'];

export interface CosProjectRow {
  conversationKey: string; title: string; goal: string; lastVerdict: string | null; lastCheckAt: string | null; parked: boolean;
  /** The done list; `kind`/`certify` come from the loop's overview (an older loop leaves them out: every item then reads as an automatic check). */
  doneDefinition: Array<{ id: string; text: string; kind?: 'deterministic' | 'judgment'; certify?: 'owner-confirms' | 'agent-may-certify' }>; doneItems: Record<string, 'pass' | 'fail' | 'unknown'> | null;
  /** The owner's pause, from their logged words; it wins over the verdict. */
  pausedBy?: { who: string; at: string; quote: string; messageRef: string } | null;
  /** The tracker's newest check note (its own words), used to say why a project is "Not known yet". */
  lastNote?: string | null;
  // ── work-door-project-rows §3.1 (all optional: an older loop, or a test fixture, leaves them out) ──
  nextCheckAt?: string | null; breakerTripped?: boolean; restartsWithoutProgress?: number;
  ownerChecks?: Record<string, { at: string; who: string }>;
  bindingRef?: string | null;
  /** cos-measured-done-items §2.6 (absent when nothing is designated). */
  measured?: Array<{ id: string; state: string } & NonNullable<ProjectDoneItem['measured']>>;
  lastReport?: { at: string; note: string; verdict: string } | null;
  checkRequested?: boolean;
  // ── project-state-quiet-stalled (optional: an older loop leaves them out, and the row keeps the old "Not known yet") ──
  lastProgressAt?: string | null; lastEvidenceChangeAt?: string | null; lastCheckUnreadable?: boolean; cadenceHours?: number;
  /** The newest message in the project's own conversation (absent: not known): the date the words name. */
  lastMessageAt?: string;
  /** s12 §1 (optional: an older loop leaves it out): the Momentum wait facet the newest check recorded. */
  lastWaitFacet?: string | null;
  /** The agents must finish something before the owner can judge this item (absent: no such entry counts now). */
  agentWait?: { itemId: string; until: string; reason: string };
}

/** One done item as the row shows it (§3.1.3). */
export interface ProjectDoneItem {
  id: string; text: string; state: 'pass' | 'fail' | 'unknown';
  kind: 'check' | 'owner-judged' | 'agent-may-certify'; stateWords: string; checkedByYou: { at: string } | null;
  canMark: boolean; checkRef: string | null; why?: string;
  /** cos-measured-done-items §2.6: a designated item's measurement, with the owner's one-tap way to take it back. */
  measured?: { condition: string; why: string; moved: boolean; deadline: string | null; report: { met: boolean; evidence: string; at: string } | null; designatedAt: string; designatedBy: string; reviewedIn: string; noticeDelivered: boolean; restore: string | null };
}

export interface ProjectCard { id: string; title: string; lane: string; needLine: string | null; conversationKey: string | null }

export interface ProjectRow {
  /** Absent when unavailable or inactive. Null means the project has no upcoming step. */
  nextStep?: { text: string; cardId?: string; agentId?: string } | null;
  /** The conversation's own verified name; null: not known. Chats never take `title` for it. */
  conversationName?: string | null;
  key: string; title: string; goal: string; state: ProjectState; stateWords: string; lastCheckAt: string | null;
  /** For "quiet" and "stalled": the last time anything was seen happening (evidence changed, or progress), ISO. Null otherwise. */
  stateSince: string | null;
  /** s12 §1: the Momentum wait facet behind a `moving` state ("all steps waiting"), or null. Never progress. */
  waitFacet: ProjectWaitFacet | null;
  stopCause?: string;
  chatNeedsOwner?: boolean;
  /** Project progress still supplies Waiting. Working comes from the session's last activity. */
  chatActivity?: 'working' | 'waiting' | null;
  /** What the project's conversation last worked on, as its own summary says (a model wrote it: never the owner's words). */
  lastWork?: { text: string; at: string };
  /** Project apps (docs/specs/project-apps.md §3.3): present only when the feature is on. */
  apps?: unknown[]; offers?: unknown[]; answers?: unknown[]; addable?: unknown[];
  /** When paused: the owner's own words and when (shown under the state), and where the tap was made. */
  paused: { at: string; quote: string; via: 'app' | 'telegram' } | null;
  /** For "Not known yet" only: the tracker's last check note, shortened, so the gap reads as known, not blank. */
  why: string | null;
  done: { items: ProjectDoneItem[]; met: number; total: number; checkedByYou: number; waitingForYou: number };
  cards: ProjectCard[]; moreCards: number; conversationKey: string;
  workElsewhere?: { project: string } | { reviewedAt: string };
  /** Conversations that go on under this project now: their rows are left out, their cards stand here. Absent: none. */
  earlier?: Array<{ key: string; title: string }>;
  // ── work-door-project-rows §3.1 ──
  /** The Chief of Staff's newest report on the project; `confirmed: false` when that check's verdict was unknown. */
  latestReport: { text: string; at: string; confirmed: boolean } | null;
  /** Only when the state is "Waiting on you": what for, and the owner-judged items still unchecked. */
  waitingOnYou: { why: string; items: string[] } | null;
  checks: { last: string | null; next: string | null; nextWords: string | null; here: boolean; requested: { eligibleAt: string } | null };
  /** Only when the loop stopped retrying: why, in words. */
  stopped: { reason: 'no-progress' | 'breaker'; restarts: number; words: string } | null;
  /** The done list's version; a Finish tap signs it. */
  bindingRef: string | null;
  actions: { checkNow: { allowed: boolean; why: string | null; notBefore: string | null }; pause: 'pause' | 'resume' | null; finish: { allowed: boolean; why: string | null } };
}

/**
 * A topic with an active project in the registry that the Chief of Staff does not track. It has the shape an older
 * server gave: no checks and no actions, because every action needs a Chief of Staff binding.
 */
export type UntrackedProjectRow = Omit<ProjectRow, 'latestReport' | 'waitingOnYou' | 'checks' | 'stopped' | 'bindingRef' | 'actions'>;
/** The one app every active project has, also without tracking. */
const METRICS_REF = 'builtin:project-metrics';
const onlyMetrics = (list: unknown[]) => list.filter((a) => (a as { appRef?: unknown } | null)?.appRef === METRICS_REF);
/** Nothing checks such a project, so its state goes by the last message in its conversation; the opened row says so. */
export const UNTRACKED_WHY = "This status uses the last message and the last work in the conversation. It doesn't confirm that work was completed.";
export const UNTRACKED_UNKNOWN_WORDS = "Couldn't check: the last message in its conversation is not known here";
/** The registry's active topics with the name to show (null: none known), the recorded purpose, and what could not be read, in words. */
export interface RegistryTopics { projectsAsOf?: number; topics: Array<{ conversationKey: string; name?: string | null; title: string | null; goal?: string; lastMessageAt?: string | null; paused?: { at: string | null } }>; couldNotCheck: string[];
  /** Conversations that go on under another project: conversation key → that project's key (`continuedTopics`). */
  partOf?: ReadonlyMap<string, string>;
  workLinks?: ReadonlyMap<string, { topic: number } | { job: string }> }

interface WorkLinks {
  mayNameTopic?: (id: number) => boolean;
  reviewRunning?: (slug: string, runId: string, sessionId: string) => boolean;
  reviewJobs?: {
    getStatus(): { running: boolean; paused: boolean };
    getJobs(): Array<{ slug: string; enabled: boolean; schedule: string }>;
    getRunHistory(): { query(options: { slug: string; limit: number; excludeSideRuns: boolean }): {
      runs: Array<{ result: string; completedAt?: string; runId: string; sessionId: string; startedAt: string }>;
    } };
  } | null;
}

export interface ProjectsAnswer {
  projectsAsOf?: number;
  schemaVersion: number; viewer: { role: NeedsViewerRole };
  projects: Array<ProjectRow | UntrackedProjectRow>; notInProject: ProjectCard[];
  sources: Array<{ id: 'chiefOfStaff' | 'workBoard'; label: string; state: 'ok' | 'off' | 'failed'; detail?: string }>;
  complete: boolean; couldNotCheck: string[];
}

export const PROJECT_WHY_MAX = 160;
/** A check note cut to one short line at a word boundary. */
export function shortNote(note: string): string {
  const one = note.replace(/\s+/g, ' ').trim();
  if (REPORT_CODE_WORDS[one]) return REPORT_CODE_WORDS[one];
  // A bare internal code (e.g. "judge-unavailable") is not words a person can use.
  if (/^[a-z0-9]+(-[a-z0-9]+)+$/.test(one)) return "The tracker's last check could not run.";
  if (one.length <= PROJECT_WHY_MAX) return one;
  const cut = one.slice(0, PROJECT_WHY_MAX);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), PROJECT_WHY_MAX - 30)).replace(/[,;:.\s]+$/, '')}…`;
}

/** Reason codes the loop writes as a check note, in words (§3.1.1). */
const REPORT_CODE_WORDS: Record<string, string> = {
  'gather-failed': "The last check could not read the project's evidence.",
  'Momentum evidence is unknown here': "The last check could not read the project's evidence.",
  'Momentum enrollment could not be checked': "The last check could not read the project's settings.",
  'owner-confirmed': 'You confirmed it is done.',
  'every deterministic done item passes': 'Every automatic check passes.',
  'every deterministic done item passes; judgment items pending': 'Every automatic check passes; the items only you can judge are waiting for you.',
  'the agents must finish their part first': 'We must finish our part first; then I ask you.',
};

/** A check note as the owner reads it: codes in words, whitespace collapsed, never cut (§3.1.1). */
export function reportWords(note: string): string {
  const one = note.replace(/\s+/g, ' ').trim();
  if (REPORT_CODE_WORDS[one]) return REPORT_CODE_WORDS[one];
  if (/^[a-z0-9]+(-[a-z0-9]+)+$/.test(one)) return 'The last check could not run.';
  return one;
}

/** Context the read needs from the loop beyond the rows: whether checks run here, and the tick interval. */
export interface ProjectsContext extends WorkLinks { here: boolean; tickMs: number; now: number; /** The owner's IANA zone for day words; absent = this machine's. */ timeZone?: string;
  /** The day (YYYY-MM-DD) the owner started a project again, by conversation key. */ restartedOn?: Record<string, string>;
  /** When the conversation's own session last worked (ms); null: not known. */ workedAt?: (conversationKey: string) => number | null }

/** A project goes from quiet to stalled after this long with nothing happening while its done list is open. */
export const STALLED_MIN_HOURS = 48;
/** The quiet time after which an open project reads as stalled: two check cadences, at least two days. */
export function stalledAfterMs(cadenceHours: number | undefined): number {
  return Math.max(STALLED_MIN_HOURS, 2 * (cadenceHours && cadenceHours > 0 ? cadenceHours : 24)) * 3_600_000;
}

/** Something happened, or the conversation's own session worked, within the last day: moving. Later: quiet since that day. */
export const MOVING_MS = 24 * 3_600_000;
function movingOrQuiet(since: string, key: string, ctx: ProjectsContext): { state: ProjectState; stateWords: string; stateSince: string | null } {
  if (ctx.now - Math.max(Date.parse(since), ctx.workedAt?.(key) ?? 0) < MOVING_MS) return { state: 'moving', stateWords: PROJECT_STATE_WORDS.moving, stateSince: null };
  return { state: 'quiet', stateWords: `Quiet since ${dayWords(since, ctx.now, ctx.timeZone)}`, stateSince: since };
}

/** The state's words, with the day the owner started the project again (said until it is paused or done). */
function withRestart(words: string, state: ProjectState, key: string, ctx: ProjectsContext): string {
  const day = state === 'paused' || state === 'done' ? NaN : Date.parse(ctx.restartedOn?.[key] ?? '');
  return Number.isFinite(day) ? `${words} · Restarted by you, ${new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(day)}` : words;
}

/**
 * The state a person sees (pure). A verdict the judge could not call ("unknown") is settled from what the checks
 * did read: "Moving" when something happened within the last day, "Quiet since …" when nothing did, "Stalled since …" when nothing has happened for
 * stalledAfterMs while the done list is still open, and "unknown" only when the newest check could not read the
 * project's evidence (or none has run yet), with the reason in the words. "Moving" needs evidence too: when the newest
 * check found nothing new, it is settled the same way. The words name the day of the last message in the project's
 * conversation where that is known. Display only: no verdict changes.
 */
export function settleState(r: CosProjectRow, base: ProjectState, items: ProjectDoneItem[], ctx: ProjectsContext): { state: ProjectState; stateWords: string; stateSince: string | null; active?: true; waiting?: true } {
  const newest = (...xs: Array<string | null | undefined>) => xs.filter((x): x is string => typeof x === 'string' && x.length > 0).sort().pop() ?? null;
  const seen = newest(r.lastEvidenceChangeAt, r.lastProgressAt);
  const since = r.lastMessageAt ?? seen;
  const happened = newest(seen, r.lastMessageAt);
  const wait = base === 'moving' ? projectWaitWords(r.agentWait, r.lastWaitFacet, r.measured,
    items.every((i) => !stillOpen(i) || !!i.measured?.moved), ctx.now, ctx.timeZone) : null;
  if (wait) return { state: base, stateWords: wait.words, stateSince: null, ...(wait.ours ? { waiting: true as const } : {}) };
  // cos-measured-done-items §2.5 rule 4: every judged item met by measurement, every automatic check passing.
  const judged = items.filter((i) => i.kind !== 'check');
  if (base === 'moving' && judged.length > 0 && judged.every((i) => measuredMet(i)) && items.every((i) => i.kind !== 'check' || i.state === 'pass')) return { state: base, stateWords: 'Complete by measurement · Open', stateSince: null };
  if (base === 'stalled') return { state: base, stateWords: since ? `Stalled since ${dayWords(since, ctx.now, ctx.timeZone)}` : PROJECT_STATE_WORDS.stalled, stateSince: since };
  // A `moving` that was only carried forward (the newest check found nothing new) is settled like an unknown one.
  const measuring = items.some((i) => i.measured?.moved);
  const carried = base === 'moving' && !measuring && !!r.lastEvidenceChangeAt && !!r.lastCheckAt && !!happened && happened < r.lastCheckAt;
  // Checks have failed for a day: what the last readable one saw no longer shows that it moves.
  const blind = base === 'moving' && !measuring && !!r.lastCheckUnreadable && !!r.lastCheckAt && ctx.now - Date.parse(r.lastCheckAt) >= MOVING_MS;
  if (base === 'moving' && !carried && !blind) return { state: base, stateWords: PROJECT_STATE_WORDS.moving, stateSince: null, active: true };
  if (base !== 'unknown' && base !== 'moving') return { state: base, stateWords: PROJECT_STATE_WORDS[base], stateSince: null };
  // An older loop does not send what settles it: keep the old words rather than guess.
  if (r.lastEvidenceChangeAt === undefined) return { state: 'unknown', stateWords: PROJECT_STATE_WORDS.unknown, stateSince: null };
  if (r.lastCheckUnreadable && (base !== 'moving' || blind)) return { state: 'unknown', stateWords: "Couldn't check: the last check could not read the project's evidence", stateSince: null };
  if (!r.lastCheckAt) return { state: 'unknown', stateWords: 'Not checked yet: the first check runs on the next round', stateSince: null };
  // Checks stopped landing: what the old checks read is no longer news.
  const lastCheck = Date.parse(r.lastCheckAt);
  if (Number.isFinite(lastCheck) && ctx.now - lastCheck >= stalledAfterMs(r.cadenceHours)) return { state: 'unknown', stateWords: `Couldn't check: no check has run since ${dayWords(r.lastCheckAt, ctx.now, ctx.timeZone)}`, stateSince: null };
  if (!since || !happened) return { state: 'unknown', stateWords: "Couldn't check: no check has been able to read the project's evidence", stateSince: null };
  const open = items.some(stillOpen);
  if (open && ctx.now - Date.parse(happened) >= stalledAfterMs(r.cadenceHours)) return { state: 'stalled', stateWords: `Stalled since ${dayWords(since, ctx.now, ctx.timeZone)}`, stateSince: since };
  return movingOrQuiet(since, r.conversationKey, ctx);
}

const APP_REF = 'instar-app:';

const measuredMet = (i: ProjectDoneItem): boolean => !!i.measured?.moved && i.measured.report?.met === true;
/** The owner's own check, while the record says the agent finishes its part of that item first: not the owner's turn yet. */
const agentsTurn = (r: CosProjectRow, i: ProjectDoneItem): boolean => r.agentWait?.itemId === i.id && !i.checkedByYou;
const stillOpen = (i: ProjectDoneItem): boolean => i.state !== 'pass' && !i.checkedByYou && !measuredMet(i);
const MEASURED_WORDS: Record<string, string> = { measuring: 'Agents are measuring it', overdue: 'Agents are measuring it; a report is late', 'evidence-met': 'Met, measured by agents' };

function doneItemsOf(r: CosProjectRow, open: boolean): ProjectDoneItem[] {
  const ids = new Map<string, number>();
  for (const d of r.doneDefinition) ids.set(d.id, (ids.get(d.id) ?? 0) + 1);
  return r.doneDefinition.map((d) => {
    const k = d.kind ? { kind: d.kind, certify: d.certify } : null;
    const state = (r.doneItems?.[d.id] ?? 'unknown') as 'pass' | 'fail' | 'unknown';
    if (!k || k.kind === 'deterministic') {
      // "Not checked yet" only when no check ran; a check that could not read the item says so (an unknown is not a skip).
      const unknownWords = r.lastCheckAt ? 'Could not be checked at the last check' : 'Not checked yet';
      return { id: d.id, text: d.text, state, kind: 'check' as const, stateWords: state === 'pass' ? 'Passes' : state === 'fail' ? 'Fails' : unknownWords, checkedByYou: null, canMark: false, checkRef: null };
    }
    const kind = k.certify === 'agent-may-certify' ? 'agent-may-certify' as const : 'owner-judged' as const;
    const c = r.ownerChecks?.[d.id];
    const dup = (ids.get(d.id) ?? 0) > 1;
    const mv = r.measured?.find((x) => x.id === d.id);
    const stateWords = c ? 'Checked by you' : r.agentWait?.itemId === d.id ? 'We must finish our part first' : mv?.moved ? MEASURED_WORDS[mv.state] ?? 'Agents are measuring it' : kind === 'owner-judged' ? 'Waiting for you to check' : 'You let me certify this; until I can, it waits for you';
    return {
      id: d.id, text: d.text, state, kind, stateWords, checkedByYou: c ? { at: c.at } : null,
      ...(mv ? { measured: (({ id: _id, state: _state, ...rest }) => rest)(mv) } : {}),
      canMark: open && !dup, checkRef: dup ? null : doneItemCheckRef(r.goal, d.id, d.text),
      ...(dup ? { why: "This item's id is used twice in the done list, so it cannot be checked on its own; Finish still confirms it." } : {}),
    };
  });
}

const STOPPED_WORDS = {
  'no-progress': (n: number) => `I restarted it ${n} time${n === 1 ? '' : 's'} without progress, so I stopped. Unpark it from the Chief of Staff's note to let me try again.`,
  breaker: () => "It hit the weekly restart limit, so I stopped. Unpark it from the Chief of Staff's note to let me try again.",
};

/** The §3.1 fields of one row (pure). */
export function rowExtras(r: CosProjectRow, state: ProjectState, ctx: ProjectsContext): Pick<ProjectRow, 'latestReport' | 'waitingOnYou' | 'checks' | 'stopped' | 'bindingRef' | 'actions'> & { items: ProjectDoneItem[] } {
  // Every row is an open binding (a closed project is not listed); "Done" is a verdict word, so actions stay open:
  // a done-verified check under a lapsed check-in lease is still open and still takes Finish.
  const done = false;
  const paused = state === 'paused';
  const items = doneItemsOf(r, true);
  const report = r.lastReport && r.lastReport.note ? { text: reportWords(r.lastReport.note), at: r.lastReport.at, confirmed: r.lastReport.verdict !== 'unknown' } : null;
  const latestReport = report ? { ...report, text: report.confirmed ? report.text : `Not confirmed: ${report.text}` } : null;
  const checks = items.filter((i) => i.kind === 'check');
  const autoPass = checks.every((i) => i.state === 'pass');
  // Items still needing the owner's own check (an item with a shared id cannot be checked alone; Finish confirms it).
  const uncheckedAll = items.filter((i) => i.kind === 'owner-judged' && !i.checkedByYou && i.checkRef !== null && !i.measured?.moved);
  const unchecked = uncheckedAll.filter((i) => !agentsTurn(r, i));
  const ours = uncheckedAll.length > unchecked.length;
  const measuring = items.filter((i) => i.measured?.moved && !i.checkedByYou && !i.measured.report?.met);
  let waitingOnYou: ProjectRow['waitingOnYou'] = null;
  if (state === 'waiting-on-you') {
    const lead = checks.length ? 'Every automatic check passes. It' : 'There are no automatic checks; it';
    const why = autoPass && unchecked.length > 0 ? `${lead} needs you to check ${unchecked.length} item${unchecked.length === 1 ? '' : 's'}.`
      : autoPass && !ours && items.some((i) => i.kind !== 'check') ? `${checks.length ? 'Every automatic check passes and you' : 'You'} checked the rest. Tap Finish to close it.`
        : latestReport?.text ?? 'The Chief of Staff marked it as waiting on you but did not say why.';
    waitingOnYou = { why, items: unchecked.map((i) => i.id) };
  }
  const stopped = state === 'stopped-retrying' ? (r.breakerTripped ? { reason: 'breaker' as const, restarts: r.restartsWithoutProgress ?? 0, words: STOPPED_WORDS.breaker() } : { reason: 'no-progress' as const, restarts: r.restartsWithoutProgress ?? 0, words: STOPPED_WORDS['no-progress'](r.restartsWithoutProgress ?? 0) }) : null;
  const last = r.lastCheckAt;
  const eligible = last ? Date.parse(last) + ctx.tickMs : null;
  const checkNow = paused ? { allowed: false, why: 'It is paused.', notBefore: null } : done ? { allowed: false, why: 'It is finished.', notBefore: null }
    // notBefore applies only where checks run: elsewhere every tap is queued for the machine that runs them.
    : { allowed: true, why: null, notBefore: ctx.here && eligible !== null && eligible > ctx.now ? new Date(eligible).toISOString() : null };
  const finishWhy = done ? 'It is finished.' : unchecked.length ? `${unchecked.length} item${unchecked.length === 1 ? '' : 's'} still need${unchecked.length === 1 ? 's' : ''} your check.` : ours ? 'We must finish our part first. Your check comes after that.' : measuring.length ? `Agents are still measuring ${measuring.length} item${measuring.length === 1 ? '' : 's'}.` : !autoPass ? 'Not every automatic check passes yet.' : !items.length ? 'It has no done list.' : null;
  return {
    items,
    latestReport, waitingOnYou, stopped, bindingRef: r.bindingRef ?? null,
    // A queued "Ask for an update" moves the next check forward to its first eligible tick: show that, not the cadence.
    checks: {
      last, here: ctx.here,
      next: paused || done ? null : r.checkRequested ? new Date(Math.max(ctx.now, eligible ?? ctx.now)).toISOString() : r.nextCheckAt ?? null,
      nextWords: paused ? 'Paused, so it is not checked' : done ? 'Finished' : r.checkRequested ? 'You asked for an update; checked on the next round' : last ? null : 'Checked on the next round',
      requested: !paused && r.checkRequested ? { eligibleAt: new Date(Math.max(ctx.now, eligible ?? ctx.now)).toISOString() } : null,
    },
    actions: { checkNow, pause: done ? null : paused ? 'resume' : 'pause', finish: { allowed: finishWhy === null, why: finishWhy } },
  };
}

/** Candidates from the uncut board, kept separate from the public, capped project rows. */
interface Decisions {
  waiting: Map<string, ProjectCard[]>;
  complete: boolean;
}

/** The board answer's cards (owner view), skipping archived ones. */
function boardCards(board: { status: number; body: unknown } | null, decisions?: Decisions): { cards: Array<ProjectCard & { projectKey: string | null }>; state: 'ok' | 'off' | 'failed'; detail?: string } {
  if (!board) return { cards: [], state: 'off' };
  const err = (board.body as { error?: unknown } | null)?.error;
  if (board.status === 503 && (err === 'work-board-disabled' || err === 'work-board-off')) return { cards: [], state: 'off' };
  if (board.status !== 200) return { cards: [], state: 'failed', detail: typeof err === 'string' ? err : `answered ${board.status}` };
  const lanes = (board.body as { lanes?: unknown } | null)?.lanes;
  if (!Array.isArray(lanes)) return { cards: [], state: 'failed', detail: 'the answer could not be read' };
  const out: Array<ProjectCard & { projectKey: string | null }> = [];
  let cut = false;
  let waitingRead = false;
  for (const l of lanes as Array<{ lane?: unknown; cards?: unknown; more?: unknown; total?: unknown }>) {
    if (!l) { cut = true; continue; }
    if (l.lane === 'archived' || !Array.isArray(l.cards)) continue;
    // The board page cuts long lanes; the Projects read asks for every card, but if a lane still arrives cut,
    // its missing cards could belong to any project: name the gap instead of calling the list complete.
    const truncated = (typeof l.more === 'number' && l.more > 0) || (typeof l.total === 'number' && l.total > l.cards.length);
    if (truncated) cut = true;
    if (l.lane === 'waiting-on-you') waitingRead = !truncated;
    for (const c of l.cards as Array<Record<string, unknown>>) {
      if (!c || typeof c.id !== 'string') {
        if (l.lane === 'waiting-on-you') waitingRead = false;
        continue;
      }
      const card = {
        id: c.id, title: typeof c.title === 'string' ? c.title : '', lane: String(c.lane ?? l.lane ?? ''),
        needLine: typeof c.needLine === 'string' ? c.needLine : null,
        conversationKey: typeof c.conversationKey === 'string' ? c.conversationKey : null,
        projectKey: typeof c.projectKey === 'string' ? c.projectKey : null,
      };
      out.push(card);
      // Preserve the distinction between an explicitly chatless card and a missing or invalid binding.
      if (decisions && card.projectKey && card.lane === 'waiting-on-you' && card.id.trim() && card.title.trim()
          && (c.conversationKey === null || card.conversationKey?.startsWith('telegram:')
            || card.conversationKey === cardConversationKey(card.id))) {
        const { projectKey, ...candidate } = card;
        const group = decisions.waiting.get(projectKey) ?? [];
        group.push(candidate);
        decisions.waiting.set(projectKey, group);
      }
    }
  }
  if (decisions) decisions.complete = waitingRead;
  return cut ? { cards: out, state: 'failed', detail: 'some cards were cut from the read' } : { cards: out, state: 'ok' };
}

/** The registry's topics that the Chief of Staff does not track. One rule for the Work list and the Metrics page. */
const untrackedTopics = (rows: readonly Pick<CosProjectRow, 'conversationKey'>[], registry: RegistryTopics) => {
  const tracked = new Set(rows.map((r) => r.conversationKey));
  return registry.topics.filter((t) => !tracked.has(t.conversationKey));
};

/** Every project with a Metrics page: the tracked ones and the registry's topics, each once. A paused one keeps its page, so its pinned link still opens. None while the tracked ones cannot be read. */
export function metricsProjects(cos: readonly Pick<CosProjectRow, 'conversationKey' | 'title'>[] | null, registry: () => RegistryTopics): Array<{ key: string; title: string; paused?: boolean }> | null {
  if (!cos) return null;
  let others: RegistryTopics['topics'] = [];
  try { others = untrackedTopics(cos, registry()); } catch { /* @silent-fallback-ok — the Work list names an unreadable registry; the tracked projects keep their page */ }
  return [...cos.map((p) => ({ key: p.conversationKey, title: p.title })), ...others.map((t) => ({ key: t.conversationKey, title: t.title ?? '', ...(t.paused ? { paused: true } : {}) }))];
}

/**
 * Compose the owner's answer. `cos` is null when the Chief of Staff is off on this agent, 'failed' when its
 * record could not be read; `board` is the owner's board read (or null when the board is off).
 */
export function composeProjects(cos: CosProjectRow[] | null | 'failed', board: { status: number; body: unknown } | null, ctx: ProjectsContext = { here: false, tickMs: 15 * 60_000, now: Date.now() }, registry: RegistryTopics = { topics: [], couldNotCheck: [] }, decisions?: Decisions): Omit<ProjectsAnswer, 'viewer'> {
  const b = boardCards(board, decisions);
  const sources: ProjectsAnswer['sources'] = [
    { id: 'chiefOfStaff', label: 'the projects', state: cos === 'failed' ? 'failed' : cos === null ? 'off' : 'ok' },
    { id: 'workBoard', label: b.detail === 'some cards were cut from the read' ? 'every card on the work board' : 'the work board', state: b.state, ...(b.detail ? { detail: b.detail } : {}) },
  ];
  const rows = Array.isArray(cos) ? cos : [];
  const byKey = new Map<string, ProjectCard[]>();
  const notInProject: ProjectCard[] = [];
  const tracked = new Set(rows.map((r) => r.conversationKey));
  // When the tracked projects cannot be read, no topic can be called untracked: the answer already says it is incomplete.
  const untracked = cos === 'failed' ? [] : untrackedTopics(rows, registry);
  const keys = new Set([...tracked, ...untracked.map((t) => t.conversationKey)]);
  for (const c of b.cards) {
    const { projectKey, ...card } = c;
    if (projectKey && keys.has(projectKey)) (byKey.get(projectKey) ?? byKey.set(projectKey, []).get(projectKey)!).push(card);
    // A finished card goes with its project: once that is closed it is on the board's Done only. An open one stays in sight.
    else if (!projectKey || card.lane !== 'done' || cos === 'failed') notInProject.push(card);
  }
  const cardsOf = (key: string) => {
    const cards = byKey.get(key) ?? [];
    return { cards: cards.slice(0, PROJECTS_MAX_CARDS_PER_PROJECT), moreCards: Math.max(0, cards.length - PROJECTS_MAX_CARDS_PER_PROJECT) };
  };
  const pausedWords = (at: string | null) => (at ? `Paused since ${dayWords(at, ctx.now, ctx.timeZone)}` : 'Pause date unknown');
  const untrackedState = (key: string, at: string | null | undefined) => (at && Number.isFinite(Date.parse(at)) ? movingOrQuiet(at, key, ctx)
    : { state: 'unknown' as const, stateWords: UNTRACKED_UNKNOWN_WORDS, stateSince: null });
  const untrackedRows: UntrackedProjectRow[] = untracked.map((t) => ({ ...t, ...(t.paused ? { state: 'paused' as const, stateWords: pausedWords(t.paused.at), stateSince: null } : untrackedState(t.conversationKey, t.lastMessageAt)) })).map((t) => ({
    key: t.conversationKey, conversationName: t.name ?? null, title: t.title ?? '', goal: t.goal ?? '', state: t.state, stateWords: withRestart(t.stateWords, t.state, t.conversationKey, ctx), stateSince: t.stateSince, lastCheckAt: null,
    waitFacet: null, paused: null, why: t.state === 'unknown' || t.state === 'paused' ? null : UNTRACKED_WHY, done: { items: [], met: 0, total: 0, checkedByYou: 0, waitingForYou: 0 },
    chatNeedsOwner: byKey.get(t.conversationKey)?.some(c => c.lane === 'waiting-on-you') ?? false,
    ...cardsOf(t.conversationKey), conversationKey: t.conversationKey,
  }));
  // A pause in the project's own record is a pause, also when the check only sees that nothing happens or could not read anything.
  const pausedRecords = new Map(registry.topics.flatMap((t) => (t.paused ? [[t.conversationKey, t.paused.at] as const] : [])));
  const waiting = new Set<string>();
  const trackedRows: ProjectRow[] = rows.map((r) => {
    const base = projectState(r);
    // The extras (actions, waiting-on-you, stopped) key off the verdict's state; a settled quiet/stalled changes only the words.
    const { items, ...extras } = rowExtras(r, base, ctx);
    const settled = settleState(r, base, items, ctx);
    if (settled.waiting) waiting.add(r.conversationKey);
    // A message alone cannot lift a recorded pause. Recent evidence or progress can.
    const pausedAt = pausedRecords.get(r.conversationKey);
    const recentWork = pausedAt !== undefined && [r.lastEvidenceChangeAt, r.lastProgressAt].some(at => {
      const time = Date.parse(at ?? '');
      return time <= ctx.now && ctx.now - time < MOVING_MS && (!pausedAt || time > Date.parse(pausedAt));
    });
    const byRecord = (settled.state === 'stalled' || settled.state === 'quiet' || settled.state === 'unknown'
      || (settled.state === 'moving' && !settled.active && !recentWork && settled.stateWords === PROJECT_STATE_WORDS.moving)) && pausedRecords.has(r.conversationKey);
    const { state, stateWords, stateSince, active } = byRecord ? { ...settled, state: 'paused' as const, stateWords: pausedWords(pausedRecords.get(r.conversationKey) ?? null), stateSince: null } : settled;
    const cards = cardsOf(r.conversationKey);
    // A moving verdict can describe a hold, an owner decision or even measured completion.
    // Leave uncertain cases in the ordinary list. The existing owner strip owns all requests.
    const yours = (i: ProjectDoneItem) => i.kind === 'owner-judged' && !i.checkedByYou && !i.measured?.moved && !agentsTurn(r, i);
    const waitingForYou = items.filter(yours).length;
    // A point the owner judges at the end asks nothing while other points are open. Left alone, it is the owner's turn.
    const onlyYoursLeft = waitingForYou > 0 && !items.some((i) => !yours(i) && stillOpen(i));
    const canFold = state === 'moving' && !extras.waitingOnYou && r.lastWaitFacet !== 'owner'
      && !byKey.get(r.conversationKey)?.some((c) => c.lane !== 'done') && !onlyYoursLeft;
    const chatActivity: ProjectRow['chatActivity'] = !canFold ? null
      : settled.waiting || r.agentWait || r.lastWaitFacet === 'all-held' || r.lastWaitFacet === 'fix-in-progress' ? 'waiting'
      : active ? 'working' : null;
    return {
      key: r.conversationKey, title: r.title, goal: r.goal, state, stateWords: state === 'paused' && r.pausedBy ? `Paused by you since ${dayWords(r.pausedBy.at, ctx.now, ctx.timeZone)}` : withRestart(stateWords, state, r.conversationKey, ctx), stateSince, lastCheckAt: r.lastCheckAt,
      waitFacet: base === 'moving' && state === 'moving' && isWaitFacet(r.lastWaitFacet) ? r.lastWaitFacet : null,
      paused: state === 'paused' && r.pausedBy ? { at: r.pausedBy.at, quote: r.pausedBy.quote, via: r.pausedBy.messageRef.startsWith(APP_REF) ? 'app' as const : 'telegram' as const } : null,
      why: state === 'unknown' && r.lastNote ? shortNote(r.lastNote) : null,
      // `met` stays the count of passing items: an owner's check is shown in `checkedByYou`, never as a pass.
      done: { items, met: items.filter((i) => i.state === 'pass').length, total: items.length, checkedByYou: items.filter((i) => i.checkedByYou).length, waitingForYou },
      // Use every card here, including those beyond the display limit.
      chatNeedsOwner: !!extras.waitingOnYou || r.lastWaitFacet === 'owner' || onlyYoursLeft
        || !!byKey.get(r.conversationKey)?.some(c => c.lane === 'waiting-on-you'),
      ...cards, chatActivity,
      conversationKey: r.conversationKey,
      ...extras,
    };
  });
  const all: Array<ProjectRow | UntrackedProjectRow> = [...trackedRows, ...untrackedRows];
  // A project that goes on under another one is named there. Its row stays while it waits on the person, while its home has
  // no row, and while only the home is paused: work that goes on never disappears among the paused ones.
  // A point the person was to confirm does not keep a paused one: nothing is asked while it rests.
  const folded = new Set<string>();
  for (const [from, to] of registry.partOf ?? []) {
    const row = all.find((p) => p.key === from), home = all.find((p) => p.key === to);
    if (!row || !home || (home.state === 'paused' && row.state !== 'paused') || row.state === 'waiting-on-you' || (row.state !== 'paused' && row.done.waitingForYou) || byKey.get(from)?.some((c) => c.lane === 'waiting-on-you')) continue;
    folded.add(from);
    (home.earlier ??= []).push({ key: from, title: row.title });
    const cards = [...home.cards, ...row.cards];
    home.cards = cards.slice(0, PROJECTS_MAX_CARDS_PER_PROJECT);
    if (home.chatActivity && byKey.get(from)?.some((c) => c.lane !== 'done')) home.chatActivity = null; // an open card keeps the chat in sight
    home.moreCards += row.moreCards + Math.max(0, cards.length - PROJECTS_MAX_CARDS_PER_PROJECT);
  }
  const projects = all.filter((p) => !folded.has(p.key)).sort((x, y) => STATE_ORDER.indexOf(x.state) - STATE_ORDER.indexOf(y.state)
    || Number(waiting.has(x.key)) - Number(waiting.has(y.key)) || x.title.localeCompare(y.title));
  // Work elsewhere never changes a verdict, moves cards or combines rows.
  // Only owners reach this read. Check the destination's own audience as well.
  if (registry.workLinks?.size && !registry.couldNotCheck.length && cos !== 'failed') {
    const visible = new Map(projects.map(p => [p.key, p]));
    for (const [from, target] of registry.workLinks) {
      const row = visible.get(from);
      if (row?.state !== 'quiet') continue;
      try {
        if ('topic' in target) {
          const home = visible.get(`telegram:${target.topic}`);
          if (home?.state !== 'moving' || !home.stateWords.startsWith('Moving') || home.waitFacet || !ctx.mayNameTopic?.(target.topic)) continue;
          const project = verifiedEntityName(target.topic, home.title);
          if (project) row.workElsewhere = { project };
        } else {
          const jobs = ctx.reviewJobs;
          if (!jobs) continue;
          const status = jobs.getStatus();
          if (!status.running || status.paused) continue;
          const job = jobs.getJobs().find(j => j.slug === target.job);
          if (!job?.enabled) continue;
          // A job has one active run. A launch does not replace the last finished review.
          const { runs } = jobs.getRunHistory().query({ slug: job.slug, limit: 2, excludeSideRuns: true });
          const run = runs.find(r => r.completedAt);
          if (run?.result !== 'success' || !run.completedAt) continue;
          const end = Date.parse(run.completedAt);
          if (!Number.isFinite(end) || end > ctx.now) continue;
          const cron = new Cron(job.schedule, { paused: true });
          try {
            const [due, following] = cron.nextRuns(2, new Date(end));
            if (!due) continue;
            const latest = runs[0];
            // Only the current scheduled review may carry the time past its due date.
            // A stale pending entry, a missed run or another missed interval cannot.
            if (due.getTime() > ctx.now || (following && ctx.now < following.getTime()
              && latest.result === 'pending' && !latest.completedAt && Date.parse(latest.startedAt) >= due.getTime()
              && Date.parse(latest.startedAt) <= ctx.now && ctx.reviewRunning?.(job.slug, latest.runId, latest.sessionId))) {
              row.workElsewhere = { reviewedAt: run.completedAt };
            }
          } finally { cron.stop(); }
        }
      } catch { /* @silent-fallback-ok: no evidence of work elsewhere, keep the ordinary quiet row */ }
    }
  }
  const couldNotCheck = [...sources.filter((s) => s.state === 'failed').map((s) => s.label), ...registry.couldNotCheck];
  return { schemaVersion: PROJECTS_SCHEMA_VERSION, projects, notInProject, sources, complete: couldNotCheck.length === 0, couldNotCheck };
}

const REGISTRY_UNREAD = 'the project records';
const CLOSED_UNREAD = 'which projects are closed';

/** What the server hands over to read the registry's topics. */
export interface RegistryTopicSources {
  tracker: { list: (f: { kind?: 'project'; status?: 'paused' }) => readonly RegistryProjectRow[]; readStatus: () => { loadError: string | null; dropped: number } } | null;
  topicName: (topicId: number) => unknown;
  /** The newest message in the topic (null: not known on this computer). */
  lastMessageAt?: (topicId: number) => string | null; chiefOfStaffTopicId: number | null; otherMachine: () => boolean;
  /** Conversations whose tracking was closed and not opened again, with the time (ms); throws when unreadable. */
  closedProjects: () => ReadonlyMap<string, number>;
}

/**
 * The registry's active topics, each once. `name` is the topic's own verified name, or null: it alone may label a chat.
 * `title` heads the project's row on the Work page: that name, else the title its record holds.
 * The registry is this machine's own: an empty one next to another machine is not "no projects".
 * Closing a project ends its tracking but not its registry record, so a closed one is left out here; a record made
 * after the closing is a new start and is shown, and so is one without a readable date. Where a conversation has
 * several goals, closing one leaves the others open (`openAfterClosing`).
 * A paused record of any kind is listed as paused, unless the topic has an active project.
 */
export function readRegistryTopics(src: RegistryTopicSources): RegistryTopics {
  if (!src.tracker) return { topics: [], couldNotCheck: [REGISTRY_UNREAD] };
  const rows = src.tracker.list({ kind: 'project' });
  const status = src.tracker.readStatus();
  const couldNotCheck = status.loadError || status.dropped > 0 ? [REGISTRY_UNREAD]
    : !rows.length && src.otherMachine() ? ['the project records of your other machines'] : [];
  let namesFailed = false;
  let closed: ReadonlyMap<string, number> = new Map();
  try { closed = src.closedProjects(); } catch { couldNotCheck.push(CLOSED_UNREAD); } // @silent-fallback-ok — named in couldNotCheck; every topic is shown
  const notClosed = openAfterClosing(rows, closed);
  const open = rows.filter(notClosed);
  // A part can supply a missing purpose, but cannot replace its parent's words in the same chat.
  const described = open.filter(r => r.status === 'active' && typeof r.description === 'string' && r.description.trim());
  const describedTopics = new Map<string, number | null>();
  for (const r of described) if (typeof r.id === 'string') describedTopics.set(r.id, registryTopicId(r.telegramTopicId));
  const purposes = new Map<number | null, string>();
  for (const r of described) {
    const topicId = registryTopicId(r.telegramTopicId);
    if (typeof r.parentProjectId === 'string' && r.parentProjectId !== r.id && describedTopics.get(r.parentProjectId) === topicId) continue;
    purposes.set(topicId, String(r.description).trim());
  }
  const active = activeRegistryTopics(open, src.chiefOfStaffTopicId);
  const paused = new Map<number, RegistryProjectRow>(); // one row per topic: the newest record comes first
  for (const r of src.tracker.list({ status: 'paused' }).filter(notClosed)) {
    const id = registryTopicId(r.telegramTopicId);
    if (r.status === 'paused' && id !== null && id > 1 && id !== src.chiefOfStaffTopicId && !active.has(id) && !paused.has(id) && typeof r.title === 'string' && r.title.trim()) paused.set(id, r);
  }
  const namesOf = (topicId: number, recorded: unknown) => {
    let stored: unknown = null;
    try { stored = src.topicName(topicId); } catch { namesFailed = true; } // @silent-fallback-ok — named in couldNotCheck; the recorded title stands in on the Work page only
    const name = verifiedEntityName(topicId, stored);
    const title = verifiedEntityName(topicId, typeof recorded === 'string' ? recorded.replace(/\s+/g, ' ') : null)?.slice(0, 120) ?? null;
    return { name, title: name ?? (title?.toLowerCase() === 'untitled project' ? null : title) };
  };
  const topics: RegistryTopics['topics'] = [...active].map(([topicId, titles]) => {
    const conversationKey = `telegram:${topicId}`;
    let lastMessageAt: string | null = null;
    try { lastMessageAt = src.lastMessageAt?.(topicId) ?? null; } catch { /* @silent-fallback-ok: the row says that the last message is not known */ }
    return { conversationKey, ...namesOf(topicId, titles[0]), goal: purposes.get(topicId) ?? '', lastMessageAt };
  });
  for (const [topicId, r] of paused) {
    const at = typeof r.pausedAt === 'string' && Number.isFinite(Date.parse(r.pausedAt)) ? r.pausedAt : null;
    topics.push({ conversationKey: `telegram:${topicId}`, ...namesOf(topicId, r.title), goal: typeof r.description === 'string' ? r.description.trim() : '', paused: { at } });
  }
  // Like now-part-of, use the stable project id in the link ref, never the label.
  // Multiple active records for a topic must agree on the same destination.
  const ids = new Map<string, number>();
  const refs = new Map<number, string | null>();
  for (const r of open) {
    const id = registryTopicId(r.telegramTopicId);
    if (r.status !== 'active' || id === null || !active.has(id)) continue;
    if (typeof r.id === 'string') ids.set(r.id, id);
    const links = (Array.isArray(r.links) ? r.links : []).filter(l => typeof l?.ref === 'string' && l.ref.startsWith('work-goes-on-in:'));
    const ref = links.length === 1 ? links[0].ref.slice('work-goes-on-in:'.length) : null;
    refs.set(id, refs.has(id) && refs.get(id) !== ref ? null : ref);
  }
  const workLinks = new Map<string, { topic: number } | { job: string }>();
  for (const [from, ref] of refs) {
    if (!ref) continue;
    const topic = ids.get(ref);
    const job = /^job:([a-zA-Z0-9_-]{1,100})$/.exec(ref);
    if (job) workLinks.set(`telegram:${from}`, { job: job[1] });
    else if (topic && topic !== from) workLinks.set(`telegram:${from}`, { topic });
  }
  const partOf = new Map([...continuedTopics(open)].map(([from, to]) => [`telegram:${from}`, `telegram:${to}`] as const));
  return { topics, partOf, ...(workLinks.size ? { workLinks } : {}), couldNotCheck: namesFailed ? [...couldNotCheck, 'the topic names'] : couldNotCheck };
}

type WorkRecord = { data: Record<string, unknown>; asOf?: { at: number } };

/**
 * What a conversation's own session last did, and when: the newer of its last finished stretch and its current goal.
 * A goal counts only when the session's own tool results gave it: a message that only arrived is no work.
 */
export function newestWork(finished: WorkRecord | null, current: WorkRecord | null): { said: string; at: number } | null {
  const work = (text: unknown, at: number) => (typeof text === 'string' && text.trim() && Number.isFinite(at) ? [{ said: text.replace(/\s+/g, ' ').trim(), at }] : []);
  return [
    // The time is that of the work's last entry, never of the writing: a summary can be written many hours later.
    ...work(finished?.data.attempted, Date.parse(String((finished?.data.entryRange as { lastTs?: unknown } | null | undefined)?.lastTs))),
    ...(current?.data.origin === 'tool' ? work(current.data.goal, Number(current.asOf?.at)) : []),
  ].sort((a, b) => b.at - a.at)[0] ?? null;
}

/** The newest work as a row shows it; null when there is none or it is too old. */
export function lastWorkOf(work: ReturnType<typeof newestWork>, now: number): { text: string; at: string } | null {
  if (!work || now - work.at > LAST_WORK_MAX_AGE_MS) return null;
  const text = work.said.length <= LAST_WORK_MAX_CHARS ? work.said : `${work.said.slice(0, LAST_WORK_MAX_CHARS).replace(/\s+\S*$/, '')}…`;
  return { text, at: new Date(work.at).toISOString() };
}

// Only the resolved row can establish a pause. A wake describes an attempt, never a verdict.
export function projectStopCause(
  p: UntrackedProjectRow, r: CosProjectRow | undefined, ctx: ProjectsContext,
  records: () => readonly MomentumUnionEntry[] | undefined = () => undefined, offline = false, asOf?: number,
): string | undefined {
  if (r && r.conversationKey !== p.key) return;
  const still = p.state === 'quiet' || p.state === 'stalled';
  if (p.state === 'done' || p.state === 'claims-done') return;
  if (asOf !== undefined) {
    const when = new Date(asOf).toLocaleString('en-US', { timeZone: ctx.timeZone });
    const past = p.state === 'paused' ? 'This project was paused.' : still ? 'I couldn’t check the reason.' : null;
    return past ? `Last known (${when}). ${past}` : undefined;
  }
  if (!still && p.state !== 'moving' && p.state !== 'unknown') return;
  const progress = Math.max(0, ...[r?.lastProgressAt, r?.lastEvidenceChangeAt, p.lastWork?.at, ctx.restartedOn?.[p.key]]
    .map(at => Date.parse(at ?? '') || 0));
  const check = Date.parse(r?.lastCheckAt ?? '');
  const current = check >= progress && check <= ctx.now;
  // Leave the existing reason and the recorded wait words in place.
  const report = r?.lastReport;
  const reported = report?.note.trim() && Date.parse(report.at) === check;
  if (current && (p.waitFacet || (p.state === 'unknown' && p.why && (!report || reported)) ||
      (reported && (r?.lastCheckUnreadable || (still && report?.verdict === 'stalled'))))) return;
  const agent = r?.agentWait;
  const open = agent ? p.done.items.filter(stillOpen) : [];
  if (agent && r && projectState(r) === 'moving') return;
  const until = agent && open.length === 1 && open[0].id === agent.itemId && open[0].kind === 'owner-judged'
    ? Date.parse(agent.until) : NaN;
  if (until > ctx.now) {
    const day = new Date(until).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: ctx.timeZone });
    return `Waiting on us until ${day}.`;
  }
  if (still && offline && !p.workElsewhere) return 'I can’t reach the computer running this project.';
  if (p.state !== 'moving' && r?.lastCheckUnreadable && current)
    return 'I couldn’t read the evidence for the last check.';
  const entries = records();
  if (!entries) return still ? 'I couldn’t check the reason.' : undefined;
  const episode = openEpisode(entries, p.key);
  const wake = episode && latestWake(entries, p.key, episode.episodeKey);
  if (episode && episode.conversationKey === p.key && wake?.conversationKey === p.key && wake.state === 'declined' &&
      typeof wake.reason === 'string' && wake.reason.length > 0 && typeof wake.refusedAt === 'number' && wake.refusedAt >= episode.lastTurnEndMs &&
      wake.refusedAt >= progress && wake.refusedAt <= ctx.now)
    return wake.reason === 'next-action-not-allowed' ? 'The automatic restart was deferred.' : 'The last request to resume work was declined.';
  return still && !p.workElsewhere ? 'No reason recorded.' : undefined;
}

export interface ProjectsDeps extends WorkLinks {
  momentum?: (() => import('../core/ProjectMomentumUnion.js').MomentumUnionRead) | null;
  sessionOwner?: (key: string) => Pick<import('../core/SessionOwnership.js').SessionOwnershipRecord, 'sessionKey' | 'ownershipEpoch' | 'ownerMachineId' | 'status'> | null | undefined;
  capacity?: (id: string) => { machineId: string; online: boolean; routerReceivedAt?: string; liveness?: { state: string } } | null | undefined;
  milestones?: () => Promise<unknown>;
  inboxOwner?: (req: Request) => boolean;
  verifiedClosings?: import('../core/ChiefOfStaffLoop.js').ChiefOfStaffLoop['verifiedClosings'];
  inboxMarkers?: import('../core/ConversationReadMarkers.js').ConversationReadMarkerStore | null;
  /** The Chief of Staff's projects: null when it is off on this agent; throws or returns null-from-loop when unreadable. */
  projects: () => CosProjectRow[] | null | 'failed';
  /** The registry's active topics (work-front-doors "Projects registry placement"); absent = none are added. */
  registryTopics?: () => RegistryTopics;
  topicName?: RegistryTopicSources['topicName'];
  /** The board read as this caller (stage 1's exposeBoardRead); null when the board route is not up yet. */
  boardFor: (req: Request) => { status: number; body: unknown } | null;
  bearerOk: (req: Request) => boolean;
  now?: () => number;
  /** The newest finished summary of a topic's conversation; null: none here, or the conversation is not the owner's alone. */
  newestSummary?: (topicId: number) => WorkRecord | null;
  /** The goal the topic's conversation is on now; null as above. */
  currentWork?: (topicId: number) => WorkRecord | null;
  /** Project apps for one project (docs/specs/project-apps.md §3.3); null/absent when the feature is off. */
  appsFor?: (conversationKey: string) => { apps: unknown[]; offers: unknown[]; answers: unknown[]; addable: unknown[] } | null;
  /** Whether this machine runs the checks, and the "Ask for an update" gap (work-door-project-rows §3.1.4, §3.2). */
  checkContext?: () => { here: boolean; gapMs: number; restartedOn?: Record<string, string> };
  /** The owner's IANA zone for "Quiet since …" day words; absent = this machine's zone. */
  timeZone?: () => string | undefined;
  /** "Ask for an update" (work-door-project-rows §3.2); absent ⇒ 503 chief-of-staff-off. */
  checkNow?: (conversationKey: string, by: 'owner-tap' | 'chief-of-staff') => Promise<CheckNowResult>;
}

/** Each project refusal, its status and its words, shared by every project route (work-door-project-rows §3.2–3.5). */
export const PROJECT_REFUSALS: Record<string, { status: number; words: string }> = {
  'chief-of-staff-off': { status: 503, words: 'Projects need the Chief of Staff, which is not on for this agent.' },
  'union-unreadable': { status: 503, words: "I couldn't read the project's record just now. Try again in a moment." },
  'no-project': { status: 404, words: 'That project is not tracked any more. Pull to refresh.' },
  done: { status: 409, words: 'That project is finished.' },
  paused: { status: 409, words: 'That project is paused. Resume it first.' },
  'not-paused': { status: 409, words: 'That project is not paused.' },
  'no-item': { status: 404, words: 'That item is not on the done list any more. Pull to refresh.' },
  'duplicate-item-id': { status: 409, words: "This item's id is used twice in the done list, so it cannot be checked on its own; Finish still confirms it." },
  'not-owner-judged': { status: 409, words: 'That item is an automatic check; the Chief of Staff checks it itself.' },
  'item-changed': { status: 409, words: "This item or the project's goal changed since you saw it. Pull to refresh." },
  'project-changed': { status: 409, words: "The project's done list changed since you saw it. Pull to refresh." },
  'not-all-checked': { status: 409, words: 'Some items still need your check before you can finish it.' },
  'checks-fail': { status: 409, words: 'Not every automatic check passes, so nothing closed.' },
  'gather-failed': { status: 503, words: "I could not read the project's checks just now, so nothing closed. Try again in a minute." },
  'chief-of-staff-paused': { status: 503, words: 'Your check-in could not be recorded, so nothing closed. Try again in a moment.' },
  unreadable: { status: 503, words: "The check could not read the project's evidence just now. It is tried again by itself in about half an hour." },
  'not-recorded': { status: 503, words: "That couldn't be saved. Try again in a minute." },
  'write-failed': { status: 503, words: "That couldn't be saved. Try again in a minute." },
};

/** A refusal as a route answer, with its words. */
export function projectRefusal(reason: string, extra: Record<string, unknown> = {}): { status: number; body: Record<string, unknown> } {
  const r = PROJECT_REFUSALS[reason] ?? { status: 500, words: "That didn't work. Try again in a minute." };
  return { status: r.status, body: { error: reason, detail: r.words, ...extra } };
}

// A closed card or an unread count cannot prove that the project's outcome was verified.
export function settlementOptions(answer: Omit<ProjectsAnswer, 'viewer'>, store: ProjectsDeps['inboxMarkers'],
  closed: ReturnType<NonNullable<ProjectsDeps['verifiedClosings']>>, blocked: Set<string>) {
  if (!answer.complete || !store?.inboxReady()) return [];
  const active = new Set(answer.projects.map(p => p.conversationKey));
  return closed.flatMap(p => {
    if (active.has(p.key) || blocked.has(p.key) || closed.filter(c => c.key === p.key).length !== 1) return [];
    const ref = 'settled:' + createHash('sha256').update(JSON.stringify([p.key, p.binding, p.closing])).digest('hex');
    const choice = store.inboxChoice(ref);
    return [{ key: p.key, title: p.title, closedAt: p.closedAt, by: p.by, ref,
      changedMs: choice?.changedMs ?? 0, throughMs: choice?.throughMs ?? null }];
  });
}

function blockedProjects(board: ReturnType<ProjectsDeps['boardFor']>) {
  return new Set(boardCards(board).cards.flatMap(c => c.projectKey && c.lane !== 'done' ? [c.projectKey] : []));
}

function mayShowStep(key: string, ctx: WorkLinks): boolean {
  const topic = /^telegram:([1-9]\d{0,14})$/.exec(key);
  try { return !!topic && ctx.mayNameTopic?.(Number(topic[1])) === true; }
  catch { return false; } // @silent-fallback-ok: an unknown audience gets no step
}

function readBoard(deps: ProjectsDeps, req: Request) {
  try { return deps.boardFor(req); }
  catch { return { status: 503, body: { error: 'work-board-unreadable' } }; } // @silent-fallback-ok: reported as failed in sources
}

// The owner board already authorized each card's own app conversation. A separate topic needs its own check.
// Keep the capped slice intact in the cache. Select and promote together after the last asynchronous read.
async function withSteps<T extends ProjectRow | UntrackedProjectRow>(rows: T[], decisions: Decisions,
    ctx: ProjectsContext, read?: ProjectsDeps['milestones']): Promise<T[]> {
  const visible = (p: T) => p.state !== 'paused' && p.state !== 'done' && mayShowStep(p.key, ctx);
  const waiting = (p: T) => decisions.waiting.get(p.key)?.find(c =>
    !c.conversationKey?.startsWith('telegram:') || mayShowStep(c.conversationKey, ctx));
  let source: unknown;
  if (read && decisions.complete && rows.some(p => visible(p) && !waiting(p))) {
    try { source = await read(); }
    catch { /* @silent-fallback-ok: leave the step unknown, retaining any visible waiting cards */ }
  }
  return rows.map(p => {
    if (!visible(p)) return p;
    const card = waiting(p);
    if (card) {
      const cards = p.cards.some(c => c.id === card.id) ? p.cards : [...p.cards.slice(0, -1), card];
      return { ...p, cards, nextStep: { text: card.title, cardId: card.id } };
    }
    if (!decisions.complete) return p;
    const step = nextStep(source, p.key, ctx.now);
    if (!step) return readableMilestones(source, p.key) ? { ...p, nextStep: null } : p;
    try { return { ...p, nextStep: { text: stepWords(step, ctx.timeZone) } }; }
    catch { return p; } // @silent-fallback-ok: never give a deadline in an unknown zone
  });
}

export function mountProjectsRoutes(router: Router, deps: ProjectsDeps): { invalidate: () => void; rowFor: (req: Request, key: string) => Promise<ProjectRow | null> } {
  const now = () => (deps.now ? deps.now() : Date.now());
  let last: { at: number; decisions: Decisions; milestones?: Promise<unknown>; closed?: ReturnType<NonNullable<ProjectsDeps['verifiedClosings']>>; blocked: Set<string>; answer: Omit<ProjectsAnswer, 'viewer'> } | null = null;
  const workOf = (key: string) => {
    const topic = /^telegram:(\d+)$/.exec(key);
    return topic ? newestWork(deps.newestSummary?.(Number(topic[1])) ?? null, deps.currentWork?.(Number(topic[1])) ?? null) : null;
  };
  const workedAt = (key: string) => {
    try { return workOf(key)?.at ?? null; }
    catch { return null; } // @silent-fallback-ok — the status then uses the messages and checks alone
  };
  const ctxNow = (): ProjectsContext => {
    let c: { here: boolean; gapMs: number; restartedOn?: Record<string, string> } = { here: false, gapMs: 14 * 60_000 };
    try { c = deps.checkContext?.() ?? c; } catch { /* @silent-fallback-ok: an unreadable context shows checks as not running here; the action routes answer for themselves */ }
    let timeZone: string | undefined;
    try { timeZone = deps.timeZone?.() || undefined; } catch { timeZone = undefined; } // @silent-fallback-ok: day words read in this machine's zone
    return { mayNameTopic: deps.mayNameTopic, reviewJobs: deps.reviewJobs, reviewRunning: deps.reviewRunning, here: c.here, tickMs: c.gapMs, now: now(), workedAt, ...(timeZone ? { timeZone } : {}), ...(c.restartedOn ? { restartedOn: c.restartedOn } : {}) };
  };
  const closings = () => {
    try { return deps.verifiedClosings?.() ?? []; }
    catch { return []; } // @silent-fallback-ok: unknown closings leave every conversation visible and refuse writes
  };
  const handle = async (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    const role = needsViewer(req, deps.bearerOk);
    if (!role) { res.status(403).json({ error: 'projects-viewer-unknown', detail: 'This phone is not linked to a person on this agent.' }); return; }
    if (role !== 'owner') {
      // Spec §4.4: no project names for anyone but the owner in 2a. An empty, complete answer, not a refusal.
      res.json({ schemaVersion: PROJECTS_SCHEMA_VERSION, viewer: { role }, projects: [], notInProject: [], sources: [], complete: true, couldNotCheck: [] } satisfies ProjectsAnswer);
      return;
    }
    if (!last || now() - last.at >= PROJECTS_CACHE_MS) {
      let cos: CosProjectRow[] | null | 'failed';
      try { cos = deps.projects(); } catch { cos = 'failed'; } // @silent-fallback-ok — named in couldNotCheck, never shown as no projects
      let registry: RegistryTopics | undefined;
      try { registry = deps.registryTopics?.(); } catch { registry = { topics: [], couldNotCheck: [REGISTRY_UNREAD] }; } // @silent-fallback-ok — named in couldNotCheck, never shown as no projects
      const board = readBoard(deps, req);
      const decisions: Decisions = { waiting: new Map(), complete: false };
      const ctx = ctxNow();
      const composed = composeProjects(cos, board, ctx, registry, decisions);
      if (registry?.projectsAsOf && composed.projects.length) composed.projectsAsOf = registry.projectsAsOf;
      const reads = createListReads();
      const trackedByKey = new Map((Array.isArray(cos) ? cos : []).map(r => [r.conversationKey, r]));
      let index: Map<string, MomentumUnionEntry[]> | undefined;
      let reader = deps.momentum;
      const records = (key: string) => {
        if (reader) {
          const read = reader;
          reader = null; // A failed read must not retry on every row.
          const snapshot = reads.run(() => readListMomentum(read));
          if (snapshot.complete) {
            const visible = new Map<string, MomentumUnionEntry[]>(composed.projects.map(p => [p.key, []]));
            for (const e of snapshot.entries) {
              const { conversationKey: k, recordType } = e.data;
              if (typeof k === 'string' && (recordType === 'stop-record' || recordType === 'wake-intent')) visible.get(k)?.push(e);
            }
            index = visible;
          }
        }
        return index?.get(key);
      };
      const appsFor = deps.appsFor;
      if (appsFor) {
        for (const p of composed.projects) {
          const tracked = 'actions' in p;
          if (!tracked && p.state === 'paused') continue;
          let v: ReturnType<NonNullable<ProjectsDeps['appsFor']>> = null;
          try { v = reads.run(() => appsFor(p.key)); } catch { v = null; } // @silent-fallback-ok — apps are additive; a failed read leaves the row without them
          // Other apps can be added only to a tracked project.
          if (v) Object.assign(p, tracked ? v : { apps: onlyMetrics(v.apps), offers: [], answers: onlyMetrics(v.answers), addable: onlyMetrics(v.addable) });
        }
      }
      for (const p of composed.projects) {
        const topic = /^telegram:(\d+)$/.exec(p.key);
        if (topic && 'actions' in p && deps.topicName) {
          const id = Number(topic[1]);
          try { p.conversationName = verifiedEntityName(id, deps.topicName(id)); }
          catch {
            p.conversationName = null;
            composed.complete = false;
            if (!composed.couldNotCheck.includes('the topic names')) composed.couldNotCheck.push('the topic names');
          }
        }
        if (!topic || p.state === 'paused' || p.state === 'done') continue; // nobody works on these
        try {
          const work = lastWorkOf(workOf(p.key), now());
          if (work) p.lastWork = work;
        } catch { /* @silent-fallback-ok — the line is extra; a failed read leaves the row without it */ }
      }
      for (const p of composed.projects) {
        const topic = /^telegram:(\d+)$/.exec(p.key);
        try {
          const r = trackedByKey.get(p.key);
          const asOf = registry?.projectsAsOf;
          const copied = !r || (p.state === 'paused' && !p.paused);
          // read() returns the single effective epoch for this key, including transfers and releases.
          const allowed = !topic || deps.mayNameTopic?.(Number(topic[1])) !== false;
          const owner = allowed && topic && (p.state === 'quiet' || p.state === 'stalled') ? deps.sessionOwner?.(topic[1]) : null;
          const cap = owner?.status === 'active' && owner.sessionKey === topic?.[1] && owner.ownershipEpoch > 0
            ? deps.capacity?.(owner.ownerMachineId) : null;
          const offline = cap?.online === false && cap.machineId === owner?.ownerMachineId &&
            (!cap.liveness || cap.liveness.state === 'unreachable') && Date.parse(cap.routerReceivedAt ?? '') <= ctx.now;
          const cause = projectStopCause(p, allowed ? r : undefined, ctx, allowed ? () => records(p.key) : undefined, offline, copied ? asOf : undefined);
          if (cause) p.stopCause = cause;
        } catch { // @silent-fallback-ok: keep the verdict when supporting details are unreadable
          if (p.state === 'quiet' || p.state === 'stalled') p.stopCause = 'I couldn’t check the reason.';
        }
      }
      last = { at: now(), decisions, blocked: blockedProjects(board), answer: composed };
    }
    const admitted = req.path.toLowerCase().startsWith('/mobile/') ? ownerDeviceOf(req) : res.locals.dashboardScopedSession === true || deps.inboxOwner?.(req);
    const choices = req.get('X-Instar-Inbox') === '1' && admitted ? { settlements: settlementOptions(last.answer, deps.inboxMarkers, last.closed ??= closings(), last.blocked) } : {};
    const snapshot = last;
    const answer = snapshot.answer;
    const read = deps.milestones;
    const projects = await withSteps(answer.projects, snapshot.decisions, ctxNow(),
      read && (() => snapshot.milestones ??= read()));
    sendWithSteadyTag(res, { ...answer, projects, ...choices, viewer: { role } } satisfies ProjectsAnswer);
  };
  const settle = (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    if (res.locals.dashboardScopedSession !== true && !deps.inboxOwner?.(req)) { res.status(403).json({ error: 'owner-dashboard-required', proof: 'sign-in' }); return; }
    const store = deps.inboxMarkers;
    if (!store?.inboxReady()) { res.status(503).json({ error: 'inbox-unavailable' }); return; }
    const { ref, changedMs, throughMs } = req.body ?? {};
    if (typeof ref !== 'string' || !ref.startsWith('settled:') || !Number.isSafeInteger(changedMs) ||
        (throughMs !== null && !Number.isSafeInteger(throughMs))) { res.status(400).json({ error: 'invalid-settlement' }); return; }
    const projects = deps.projects();
    const board = deps.boardFor(req);
    const current = settlementOptions(composeProjects(projects, board, ctxNow(), deps.registryTopics?.()), store, closings(), blockedProjects(board)).find(c => c.ref === ref);
    if (!current || current.changedMs !== changedMs || (throughMs !== null && throughMs > Date.parse(current.closedAt))) { res.status(409).json({ error: 'result-changed' }); return; }
    const result = store.changeInbox(ref, null, changedMs, throughMs ?? undefined);
    if (result !== 'saved') { res.status(result === 'invalid' ? 400 : result === 'stale' ? 409 : 503).json({ error: result }); return; }
    last = null;
    res.json({ settlement: { ...current, changedMs: store.inboxChoice(ref)!.changedMs, throughMs } });
  };
  router.post('/work/projects/settle', settle);
  router.post('/mobile/work/projects/settle', ownerDeviceOnly, settle);
  router.get('/work/projects', handle);
  router.get('/mobile/work/projects', handle);

  /** One fresh row (the cache is dropped first): the answer every project action returns. */
  const rowFor = async (req: Request, key: string): Promise<ProjectRow | null> => {
    last = null;
    let cos: CosProjectRow[] | null | 'failed';
    try { cos = deps.projects(); } catch { cos = 'failed'; } // @silent-fallback-ok — a failed re-read answers without a row; the write itself already answered
    const ctx = ctxNow();
    let registry: RegistryTopics | undefined;
    try { registry = deps.registryTopics?.(); }
    catch { /* @silent-fallback-ok: return the tracked row without a step if its pause is unknown */ }
    const decisions: Decisions = { waiting: new Map(), complete: false };
    const composed = composeProjects(cos, readBoard(deps, req), ctx, registry && {
      topics: registry.topics.filter(t => t.conversationKey === key), couldNotCheck: registry.couldNotCheck,
    }, decisions);
    const p = composed.projects.find((x): x is ProjectRow => x.key === key && 'actions' in x) ?? null;
    if (p && deps.appsFor) { try { const v = deps.appsFor(p.key); if (v) Object.assign(p, v); } catch { /* @silent-fallback-ok — apps are additive */ } }
    return p && (!deps.registryTopics || registry) ? (await withSteps([p], decisions, ctx, deps.milestones))[0] : p;
  };

  // "Ask for an update" (work-door-project-rows §3.2): the owner's phone (device-signed, no Face ID) or the bearer.
  const check = async (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    const role = res.locals.dashboardScopedSession === true ? 'owner' : needsViewer(req, deps.bearerOk);
    if (role !== 'owner') { res.status(403).json({ error: 'owner-required', detail: 'Only the owner can ask for an update on a project.' }); return; }
    const key = (req.body as { key?: unknown } | undefined)?.key;
    if (typeof key !== 'string' || !isValidConversationKey(key)) { res.status(400).json({ error: 'bad-key', detail: 'Name the project by its conversation key.' }); return; }
    if (!deps.checkNow) { const r = projectRefusal('chief-of-staff-off'); res.status(r.status).json(r.body); return; }
    const by = deps.bearerOk(req) ? 'chief-of-staff' as const : 'owner-tap' as const;
    let r: CheckNowResult;
    try { r = await deps.checkNow(key, by); } catch { r = { ok: false, reason: 'not-recorded' }; } // @silent-fallback-ok — answered as not recorded, never as checked
    if (!r.ok) { const f = projectRefusal(r.reason); res.status(f.status).json(f.body); return; }
    const project = await rowFor(req, key);
    if (r.queued) {
      const mins = Math.max(1, Math.round((2 * (ctxNow().tickMs + 60_000)) / 60_000));
      res.status(202).json({ ok: true, queued: true, eligibleAt: r.eligibleAt, words: `The Chief of Staff will check it on its next round, within about ${mins} minutes.`, project });
      return;
    }
    res.json({ ok: true, queued: false, checkedAt: r.checkedAt, project });
  };
  router.post('/work/projects/check', check);
  router.post('/mobile/work/projects/check', check);
  return { invalidate: () => { last = null; }, rowFor };
}
