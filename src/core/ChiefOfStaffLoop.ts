import { projectState, projectWaitWords, PROJECT_STATE_WORDS } from './projectStateWords.js';
import { unenrolledPacing } from './MomentumEnrollment.js';
import type { ChiefOfStaffDashboardUnion } from './ChiefOfStaffDashboardJournal.js';
import { activeAgentWait, agentWaitCovers, agentWaitTurnedSince, reasonKey, AGENT_WAIT_EVENT, AGENT_WAIT_MAX_DAYS, AGENT_WAIT_MAX_MS, AGENT_WAIT_REASON_MAX, type AgentWait } from './ChiefOfStaffAgentWait.js';
import { foldMeasuredProject, MEASURE_TEXT_MAX, PROJECT_SESSION_WRITER, REVIEW_WRITER, CHIEF_SESSION_WRITER, CHIEF_LOOP_WRITER, DEFAULT_FIRST_REPORT_MS, DEFAULT_EXPECTED_MS,
  conditionHash, classificationOf, reviewMatches, receiptMatches, restoreToken, hlcId, remeasureStep, REMEASURE_TAKEOVER_WAIT_MS, type RemeasureSender, type RemeasureState, type ItemState, type MeasuredProject, type MeasureRecordEvent, type MoveVerifier, type NoticeReceipt } from './ChiefOfStaffMeasuredItems.js';
import { projectProgressStatus, type VerifiedProgress, type ProjectProgressStatus, type ProjectProgressEvidence } from './ChiefOfStaffProjectProgress.js';
import { CreationPlacementSnapshot, placementsIn, type CreationPlacementView } from './CreationPlacementSnapshot.js';
import { ChatPlacements } from './ChatPlacements.js';
/**
 * ChiefOfStaffLoop — the check-in loop of docs/specs/chief-of-staff-topic.md (§2.1–§2.9, §3, §4).
 *
 * Runs on the lease holder only. Each tick: derive the operator lease; for every DUE bound project
 * gather deterministic evidence, detect PROGRESS vs ACTIVITY (§2.3), skip the judge when nothing
 * changed, call the judge (a SIGNAL), apply the authority floors in code, act through the §2.4
 * action protocol within the brakes (§2.7) and the per-tick cap (§2.8), record a `check-event`,
 * mirror the initiative status, settle open intents, write `last-tick`. Separately: compose the
 * note (§3) on its cadence, and send at most `immediateMessagesPerDay` immediate messages.
 *
 * Everything that talks to the world is an injected seam so the decision logic is unit-testable
 * with fakes; the pure pieces (`applyVerdictFloors`, `detectProgress`, `planDue`, `composeNote`)
 * are exported. Every seam failure resolves to `unknown` / no action / "can't see" — never to action.
 *
 * Signal vs. Authority: the judge's verdict is a signal; the floors below and the protocol's own
 * invariants hold the authority. The judge can never start a run or close a project on its own.
 */

import { ownerNeedsAskKey, type OwnerNeedsAskIdentity, type OwnerNeedsWithdrawal } from './OwnerNeedsWithdrawal.js';
import type { TapAnswer } from '../messaging/settledCard.js';
import { COS_NOT_YET, COS_YES_CLOSE } from './WorkCardStore.js';
import { resolveOwnerNeedsWaitIdentity, waitKindOf, NOT_YET_DAYS, decideAsk, type WaitMeasured, currentWaitRef, waitEpisodeId, type WaitKind, type ProjectQuestionInput, type ProjectQuestionResult, type CurrentWait, waitCardId, type WaitCardProject } from './ChiefOfStaffWaitCards.js';
import { FRESH_FOR_WAKE_MS } from './MomentumCaptureService.js';
import { opensTelegramConversation } from './messageLinks.js';
import { findGraduation, measureGraduation, type GraduationRecord } from './ChiefOfStaffGraduation.js';
import crypto from 'node:crypto';
import { createListReads } from '../server/projectListMomentum.js';
import { readPriorities, type PriorityRecord } from './MomentumPriorityRegister.js';
import {
  foldBindingState, foldProjectCheckState, projectCheckFolds, deriveLeaseExpiry, foldIntentState, latestPerKey,
  buildOwnerNeedsCompletion, buildOwnerNeedsWithdrawal, findOwnerNeedsCompletion, findOwnerNeedsWithdrawal, ownerNeedsCompletionRecordKey, type OwnerNeedsCompletionReceipt, type CheckEventInput, buildCheckEvent, buildLastTick, buildGraduation, buildLifecycleEvent, buildOwnerPauseEvent, buildOwnerItemCheckEvent, buildMeasureEvent, UNPARK_REASON_MAX, buildCheckRequestedEvent, doneItemCheckRef, hlcKey, compareHlc, isHlc, ownerPauseEventForAsk, unknownLifecycleEvents, buildRenewal,
  type BindingState, COS_RECORD_TYPES, buildOwnerWordEvent, lastOwnerDecisionTime, ownerDecidedAfter, newestNoteWith, ownerGoOnTime, ownerWordRecorded, type OwnerPauseRecord, OWNER_PAUSE_FIELD_MAX, OWNER_PAUSE_QUOTE_MAX, type ProjectCheckState, type CosVerdict, type UnionEntry, type IntentState, foldLastTicks, foldTreeState, foldTreeRecords, type TreeNode, type TreeRecord, buildTreePut, foldNoteState, buildNoteSent, lateDeliveries, noteTriedSince, lastOwnerActionAt, verdictSince, trailingUnknownChecks, noteRecordKey, buildBindingPut,
  UNREAD_EVIDENCE_HASH, isUnreadCheck, type CheckStateConfig, type CosWaitFacet, boundProgressEvidenceIds, buildLinkedProgressEvent, linkedProgressRecordKey, linkedProgressScope, type LinkedProgressScope, type LinkedProgressRecord, foldLinkedProgress, buildChainLinkEvent, chainLinkRecordKey, foldChainLinks, buildBackgroundLiveEvent, backgroundLiveRecordKey } from './ChiefOfStaffStore.js';
import type { HlcTimestamp } from './HybridLogicalClock.js';
import { composePauseAsk, type OwnerPauseSource } from './cosOwnerPauseSource.js';
import { clearOwnerComment, clearOwnerMessage, readOwnerOrder, type NamedConversation, ownerWordId, ownerWordLine, plainlyAgrees, speaksOfDecision, type OwnerWordAction } from './cosOwnerWord.js';
import type { ChiefOfStaffActionProtocol, CosProtocolOutcome } from './ChiefOfStaffActionProtocol.js';

// ── config ───────────────────────────────────────────────────────────────────

export interface ChiefOfStaffLoopConfig {
  tickMinutes: number;
  defaultCadenceHours: number;
  minCadenceHours: number;
  maxRunHours: number;
  operatorLeaseHours: number;
  noteCadenceHours: number;
  /** "HH:MM" in the agent's timezone (the caller resolves the timezone; the loop compares local hours). */
  noteTime: string;
  maxRestartsWithoutProgress: number;
  breakerRestartsPerWeek: number;
  immediateMessagesPerDay: number;
  restartsPerTick: number;
  dirtyGapMinutes: number;
  progressLinesThreshold: number;
  unknownStreakForNote: number;
  noteSectionCap: number;
  /** The projects whose work the loop may start again by itself (conversation keys). Null (not set): every tracked project. */
  restartProjects: string[] | null;
  /** The day the owner started a named project again (`telegram:<topic>@YYYY-MM-DD` in the same list), by conversation key. */
  restartedOn: Record<string, string>;
}

export const CHIEF_OF_STAFF_LOOP_DEFAULTS: ChiefOfStaffLoopConfig = {
  tickMinutes: 15, defaultCadenceHours: 24, minCadenceHours: 1, maxRunHours: 4, operatorLeaseHours: 72,
  noteCadenceHours: 24, noteTime: '08:00', maxRestartsWithoutProgress: 3, breakerRestartsPerWeek: 5,
  immediateMessagesPerDay: 3, restartsPerTick: 2, dirtyGapMinutes: 30, progressLinesThreshold: 20,
  unknownStreakForNote: 3, noteSectionCap: 5, restartProjects: null, restartedOn: {},
};

/** Clamp any operator-supplied value to its floor (§Fixed limits). The floors are the invariants. */
export function clampLoopConfig(c: Partial<ChiefOfStaffLoopConfig>): ChiefOfStaffLoopConfig {
  const d = CHIEF_OF_STAFF_LOOP_DEFAULTS;
  const num = (v: unknown, def: number, min: number, max?: number) => {
    const n = typeof v === 'number' && Number.isFinite(v) ? v : def;
    return Math.min(max ?? Number.POSITIVE_INFINITY, Math.max(min, n));
  };
  const tickMinutes = num(c.tickMinutes, d.tickMinutes, 5);
  return {
    tickMinutes,
    defaultCadenceHours: num(c.defaultCadenceHours, d.defaultCadenceHours, 1),
    minCadenceHours: num(c.minCadenceHours, d.minCadenceHours, 1),
    maxRunHours: num(c.maxRunHours, d.maxRunHours, 0.25),
    operatorLeaseHours: num(c.operatorLeaseHours, d.operatorLeaseHours, 1),
    noteCadenceHours: num(c.noteCadenceHours, d.noteCadenceHours, 1),
    noteTime: typeof c.noteTime === 'string' && /^\d{2}:\d{2}$/.test(c.noteTime) ? c.noteTime : d.noteTime,
    maxRestartsWithoutProgress: num(c.maxRestartsWithoutProgress, d.maxRestartsWithoutProgress, 1),
    // Upper bound: a tenth of the ticks in a week (§Fixed limits) so a very high value cannot disable the breaker.
    breakerRestartsPerWeek: num(c.breakerRestartsPerWeek, d.breakerRestartsPerWeek, 1, Math.floor((7 * 24 * 60) / tickMinutes / 10)),
    immediateMessagesPerDay: num(c.immediateMessagesPerDay, d.immediateMessagesPerDay, 0),
    restartsPerTick: num(c.restartsPerTick, d.restartsPerTick, 1),
    dirtyGapMinutes: num(c.dirtyGapMinutes, d.dirtyGapMinutes, 2 * tickMinutes),
    progressLinesThreshold: num(c.progressLinesThreshold, d.progressLinesThreshold, 1),
    unknownStreakForNote: num(c.unknownStreakForNote, d.unknownStreakForNote, 1),
    noteSectionCap: num(c.noteSectionCap, d.noteSectionCap, 1),
    ...restartEntries(c.restartProjects),
  };
}

/** The restart list's entries: the conversation keys, and the day where an entry ends in `@YYYY-MM-DD`. No list: null. */
function restartEntries(list: unknown): Pick<ChiefOfStaffLoopConfig, 'restartProjects' | 'restartedOn'> {
  if (!Array.isArray(list)) return { restartProjects: null, restartedOn: {} };
  const entries = list.filter((k): k is string => typeof k === 'string').map((k) => k.split('@'));
  return { restartProjects: entries.map(([key]) => key!), restartedOn: Object.fromEntries(entries.filter(([, day]) => /^\d{4}-\d{2}-\d{2}$/.test(day ?? ''))) };
}

/** s12 §7 pacing for a Momentum-enrolled project (docs/specs/project-momentum-s12-states.md, Fixed limits, F1). */
export const MOMENTUM_PACING_DEFAULTS = { repeatWakeFloorHours: 1, floorWakesPerWeek: 10, fixWakesPerWeek: 14 } as const;

/** The pacing keys as configured (`projectMomentum.repeatWakeFloorHours` and the two weekly caps), any of them absent. */
export interface MomentumPacingInput {
  /** Read only at the point of considering a repeat or an alarm. */
  retryEvidence?: (after: number) => 'actionable' | 'movement' | 'unknown';
  observation?: CheckStateConfig['momentumObservation'];
  repeatWakeFloorHours?: unknown; floorWakesPerWeek?: unknown; fixWakesPerWeek?: unknown;
  /** s10 §7.2: `projectMomentum.chainedWakesPerDay` (clamped [0, 48], default 24). */
  chainedWakesPerDay?: unknown;
  /** s10: the S10 version gate is open (the chain rule and the `momentum-outstanding` refusal apply only then). */
  s10GateOpen?: boolean;
}
export type MomentumEnrollment = MomentumPacingInput | null | 'unknown' | 'inspect-only';

/**
 * Each new key clamped (s12 §7): the floor to [minCadenceHours, 24 h], the weekly caps to [0, 28]. A missing or
 * non-numeric value takes its default. Nullish-safe: 0 is a real cap (no floor wakes at all), never "unset".
 */
export function clampMomentumPacing(raw: MomentumPacingInput | null | undefined, minCadenceHours: number): { repeatWakeFloorHours: number; floorWakesPerWeek: number; fixWakesPerWeek: number; chainedWakesPerDay: number } {
  const d = MOMENTUM_PACING_DEFAULTS;
  const num = (v: unknown, def: number, min: number, max: number) => {
    const n = typeof v === 'number' && Number.isFinite(v) ? v : def;
    return Math.min(max, Math.max(min, n));
  };
  const floorMin = Math.min(24, Math.max(1, Number.isFinite(minCadenceHours) ? minCadenceHours : 1));
  return {
    repeatWakeFloorHours: num(raw?.repeatWakeFloorHours, d.repeatWakeFloorHours, floorMin, 24),
    floorWakesPerWeek: Math.floor(num(raw?.floorWakesPerWeek, d.floorWakesPerWeek, 0, 28)),
    fixWakesPerWeek: Math.floor(num(raw?.fixWakesPerWeek, d.fixWakesPerWeek, 0, 28)),
    // s10 §7.2: contested-cheap, dark behind the flag; 0 turns the chain off.
    chainedWakesPerDay: Math.floor(num(raw?.chainedWakesPerDay, MOMENTUM_CHAINED_WAKES_PER_DAY_DEFAULT, 0, 48)),
  };
}

/** s10 §7.2: the progress-chained continuation's daily cap default (about one an hour around the clock). */
export const MOMENTUM_CHAINED_WAKES_PER_DAY_DEFAULT = 24;

/**
 * The one builder of `CheckStateConfig` for every call site of `foldProjectCheckState` (s12 §7). Intended change:
 * the per-project jitter now applies on every path, including five read paths that folded without it before
 * (actionGate, projectsSummary, projectDetail, confirm-done, the check-now re-read). Jitter moves only `nextCheckAt`,
 * never `nextActionAllowedAt`, so those reads now show the same next check the tick uses. The project's
 * cadence floored at the minimum, the brakes, the per-project jitter, and the repeat-wake floor when the project is
 * Momentum-enrolled and Momentum is on (`momentum` null otherwise, so the pacing is exactly the Chief of Staff's own).
 */
export function checkStateConfigFor(cfg: ChiefOfStaffLoopConfig, project: { checkCadenceHours?: number } | null | undefined, conversationKey: string, momentum: MomentumPacingInput | null): CheckStateConfig {
  const pacing = momentum ? clampMomentumPacing(momentum, cfg.minCadenceHours) : null;
  return {
    checkCadenceHours: Math.max(cfg.minCadenceHours, project?.checkCadenceHours || cfg.defaultCadenceHours),
    maxRestartsWithoutProgress: cfg.maxRestartsWithoutProgress,
    breakerRestartsPerWeek: cfg.breakerRestartsPerWeek,
    jitter: jitterFor(conversationKey),
    ...(momentum?.observation ? { momentumObservation: momentum.observation } : {}),
    momentum: pacing ? { floorHours: pacing.repeatWakeFloorHours, floorWakesPerWeek: pacing.floorWakesPerWeek, ...(momentum?.s10GateOpen === true ? { chain: { chainedWakesPerDay: pacing.chainedWakesPerDay } } : {}) } : null,
  };
}

/**
 * Project Momentum's wait facet for one project (s12 §1), computed once per tick from the Momentum fold. `facet` is
 * `all-held` when every runnable node is covered by a counting wait (S12a produces only this one); `owner` and
 * `fix-in-progress` are typed for S12b. Uncovered nodes keep the Chief of Staff's own assessment.
 */
export interface MomentumFacetInput {
  facet: CosWaitFacet | null;
  coveredNodes: string[];
  uncoveredNodes: string[];
  /**
   * s12 §1 (S12b): the project has a Momentum owner wait (eligible, couldn't-check, routed to the Chief of Staff, or
   * withdrawn within 24 h). The judge's verdict list then omits waiting-on-user, and a returned waiting-on-user is
   * recorded as `moving` with the facet `owner`. Absent or false: unchanged.
   */
  ownerWait?: boolean;
}

/** The facets that are applied before the judge call: the check records `moving`, costs no call and restarts nothing. */
const FACETS_BEFORE_JUDGE: ReadonlySet<CosWaitFacet> = new Set<CosWaitFacet>(['all-held', 'fix-in-progress', 'owner']);

/** The words a check note carries for a facet (never progress). */
export const WAIT_FACET_NOTE: Readonly<Record<CosWaitFacet, string>> = { 'all-held': 'all steps waiting', 'fix-in-progress': 'held: fix in progress', owner: 'waiting on you' };

// ── evidence ─────────────────────────────────────────────────────────────────

export type EvidenceSource = 'prs' | 'diff' | 'done-item' | 'run' | 'session' | 'commitments' | 'owner-message' | 'agent-message' | 'digest';

export interface EvidenceItem {
  id: string;
  source: EvidenceSource;
  /** Age of the observation in ms (how stale the read is), or null when unknown. */
  ageMs: number | null;
  /** The observation; `unknown` when the source could not be read. */
  value: unknown;
  unknown: boolean;
  /** Conversation text (untrusted) — never counts as non-conversation evidence. */
  conversation?: boolean;
}

export interface EvidenceBundle {
  conversationKey: string;
  items: EvidenceItem[];
  /** Net diff (non-whitespace, non-generated lines) of the linked branches against the default branch, or null. */
  netDiffLines: number | null;
  /** Merged PRs into the default branch since the last check. */
  mergedPrsSinceLastCheck: number | null;
  /**
   * s12 §6: the numbers of those merged PRs, when the read listed them (absent otherwise). Not part of the evidence
   * hash; used only to name progress evidence as `pr:<N>`, the id Momentum's nodes name their PRs by.
   */
  mergedPrNumbers?: number[];
  /** Deterministic done items: id → pass | fail | unknown. */
  doneItems: Record<string, 'pass' | 'fail' | 'unknown'>;
  liveSession: boolean | null;
  /** Bounded, newest-first conversation tails (untrusted). */
  conversationTail: string[];
  lastOwnerMessageAt: string | null;
  lastAgentMessageAt: string | null;
  overdueCommitments: number | null;
}

export function evidenceHash(b: EvidenceBundle): string {
  const stable = { netDiffLines: b.netDiffLines, merged: b.mergedPrsSinceLastCheck, done: b.doneItems, live: b.liveSession, owner: b.lastOwnerMessageAt, agent: b.lastAgentMessageAt, overdue: b.overdueCommitments, tail: b.conversationTail.slice(0, 5) };
  return crypto.createHash('sha256').update(JSON.stringify(stable)).digest('hex');
}

/** §2.3: progress = a deterministic done item flipped to pass, a merged PR, or the net diff exceeding
 *  its previous high-water mark by the threshold. Everything else is activity. */
export function detectProgress(b: EvidenceBundle, prev: ProjectCheckState | null, threshold: number, prevDoneItems: Record<string, 'pass' | 'fail' | 'unknown'> | null): { progress: boolean; highWater: number } {
  const highWaterBefore = prev?.netDiffHighWater ?? 0;
  const merged = (b.mergedPrsSinceLastCheck ?? 0) > 0;
  // No durable baseline (first check, or the previous check predates doneItems) ⇒ no flip credit (P20: absence is not evidence).
  const flipped = prevDoneItems !== null && Object.entries(b.doneItems).some(([id, v]) => v === 'pass' && prevDoneItems[id] !== 'pass');
  const net = b.netDiffLines ?? 0;
  const grew = net - highWaterBefore >= threshold;
  return { progress: merged || flipped || grew, highWater: Math.max(highWaterBefore, net) };
}

/**
 * s12 §6: the evidence ids a check saw as progress (the items behind detectProgress's answer): a linked repo's merged
 * PRs, a done item that flipped to pass, and the diff items when the net diff grew past its threshold. Never a
 * conversation item: session chat text is never activity.
 */
export function progressEvidenceIds(b: EvidenceBundle, prev: ProjectCheckState | null, threshold: number, prevDoneItems: Record<string, 'pass' | 'fail' | 'unknown'> | null): string[] {
  const out: string[] = [];
  const usable = b.items.filter((i) => !i.conversation && !i.unknown);
  // A merged PR is named `pr:<N>` (Momentum's own id for a node's PR) when the read listed its number; else the repo item.
  const numbers = (b.mergedPrNumbers ?? []).filter((n) => Number.isInteger(n) && n > 0);
  if (numbers.length) for (const n of numbers) out.push(`pr:${n}`);
  else for (const i of usable) if (i.source === 'prs' && typeof i.value === 'number' && i.value > 0) out.push(i.id);
  if (prevDoneItems !== null) for (const [id, v] of Object.entries(b.doneItems)) if (v === 'pass' && prevDoneItems[id] !== 'pass') out.push(`done:${id}`);
  if ((b.netDiffLines ?? 0) - (prev?.netDiffHighWater ?? 0) >= threshold) for (const i of usable) if (i.source === 'diff' && typeof i.value === 'number' && i.value > 0) out.push(i.id);
  return [...new Set(out)];
}

// ── judge (signal) + floors (authority) ──────────────────────────────────────

export interface JudgeInput {
  conversationKey: string;
  goal: string;
  doneDefinition: unknown;
  bundle: EvidenceBundle;
  /** The disclosed bound the tails were cut to (P24). */
  tailBoundBytes: number;
  /** s12 §1: the project has a Project Momentum owner wait, so the verdict list omits waiting-on-user. Absent: unchanged. */
  omitWaitingOnUser?: boolean;
}

export interface JudgeOutput {
  verdict: CosVerdict;
  citedIds: string[];
  reason: string;
  /** The decision-quality correlation id when the router minted one. */
  decisionRef?: string;
}

export type FlooredVerdict = { verdict: CosVerdict; reason: string; floored?: string };

/** §2.5: authority floors applied AFTER the judge, in code. */
export function applyVerdictFloors(out: JudgeOutput | null, bundle: EvidenceBundle, laggingMs: number): FlooredVerdict {
  if (!out) return { verdict: 'unknown', reason: 'judge-unavailable', floored: 'no-judge' };
  const byId = new Map(bundle.items.map((i) => [i.id, i]));
  const cited = out.citedIds.map((id) => byId.get(id));
  if (cited.some((i) => !i)) return { verdict: 'unknown', reason: out.reason, floored: 'unresolvable-citation' };
  const freshNonConversation = (cited as EvidenceItem[]).some((i) => !i.conversation && !i.unknown && i.ageMs !== null && i.ageMs <= laggingMs);
  if ((out.verdict === 'stalled' || out.verdict === 'drifting') && !freshNonConversation) return { verdict: 'unknown', reason: out.reason, floored: 'conversation-only-evidence' };
  if (out.verdict === 'done-verified') return { verdict: 'claims-done', reason: out.reason, floored: 'judge-cannot-verify-done' };
  return { verdict: out.verdict, reason: out.reason };
}

// ── planning (pure) ──────────────────────────────────────────────────────────

export interface BoundProject {
  conversationKey: string;
  binding: BindingState;
  goal: string;
  doneDefinition: Array<{ id: string; kind: 'deterministic' | 'judgment'; text: string; certify?: string }>;
  checkCadenceHours: number;
  linked: { repos: string[]; branches: string[]; domains: string[] };
  initiativeId?: string;
}

/**
 * The owner's pause on a project: BindingState.pausedBy, folded from the owner's own Telegram tap on a pause ask
 * (spec cos-owner-pause-record; fb-c35a437b-e9c). A binding record never carries a pause (its validator drops the
 * field), so `binding.pausedBy` stays unset; both are read for safety. This reader only refuses incomplete records
 * { who, at, quote, messageRef }: anything malformed reads as no pause.
 */
export function ownerPause(binding: Record<string, unknown> | null | undefined): { who: string; at: string; quote: string; messageRef: string } | null {
  const p = binding?.pausedBy as Record<string, unknown> | null | undefined;
  if (!p || typeof p !== 'object') return null;
  const ok = (v: unknown, max = OWNER_PAUSE_FIELD_MAX) => typeof v === 'string' && v.length > 0 && v.length <= max;
  // The quote is the owner's whole message, up to Telegram's own limit (spec cos-owner-pause-record §3.5).
  if (!ok(p.who) || !ok(p.at) || !ok(p.quote, OWNER_PAUSE_QUOTE_MAX) || !ok(p.messageRef)) return null;
  return { who: String(p.who), at: String(p.at), quote: String(p.quote), messageRef: String(p.messageRef) };
}

export function boundProjects(union: UnionEntry[]): BoundProject[] {
  const out: BoundProject[] = [];
  for (const bs of foldBindingState(union).values()) {
    if (!bs.confirmed || bs.closed || !bs.binding) continue;
    const b = bs.binding;
    out.push({
      conversationKey: bs.conversationKey, binding: bs, goal: String(b.goal ?? ''), doneDefinition: (b.doneDefinition as BoundProject['doneDefinition']) ?? [],
      checkCadenceHours: Number(b.checkCadenceHours ?? 24), linked: (b.linked as BoundProject['linked']) ?? { repos: [], branches: [], domains: [] },
      ...(typeof b.initiativeId === 'string' ? { initiativeId: b.initiativeId } : {}),
    });
  }
  return out;
}

/** A check that could not be made is tried again at the first round at least this long after the failed try. */
const UNREAD_RETRY_MS = 30 * 60_000;
/** One run of failed tries stores its first two, then one a day: these records are never deleted. */
const UNREAD_RECORDS_IN_A_ROW = 2;
const UNREAD_RECORD_AGAIN_MS = 24 * 3_600_000;

/** §2.1: which projects are due this tick (cadence elapsed, or dirty and past the gap). */
export function planDue(projects: BoundProject[], states: Map<string, ProjectCheckState>, dirty: Set<string>, now: number, gapMinutes: number, tickMinutes?: number, unreadTries?: ReadonlyMap<string, number>): BoundProject[] {
  const due: BoundProject[] = [];
  for (const p of projects) {
    // The owner paused it (spec cos-owner-pause-record §3.3): no check, no judge spend, no restart, no redirect.
    if (p.binding?.pausedBy) continue;
    const st = states.get(p.conversationKey);
    const last = st?.lastCheckAt ? Date.parse(st.lastCheckAt) : null;
    // The newest try could not read the evidence: the check is still outstanding, and only the pause decides.
    const unreadAt = Math.max(st?.lastUnreadAt ? Date.parse(st.lastUnreadAt) : 0, unreadTries?.get(p.conversationKey) ?? 0);
    if (unreadAt > (last ?? 0)) { if (now - unreadAt >= UNREAD_RETRY_MS) due.push(p); continue; }
    const nextAt = st?.nextCheckAt ? Date.parse(st.nextCheckAt) : null;
    const cadenceDue = last === null || (nextAt !== null && now >= nextAt);
    const dirtyDue = dirty.has(p.conversationKey) && (last === null || now - last >= gapMinutes * 60_000);
    // "Ask for an update" that was queued (work-door-project-rows §3.2): a request newer than the last check is due
    // once that check is at least one tick old — the same eligibility as the run-now path, never sooner.
    const reqHlc = p.binding?.lastCheckRequestHlc ?? null;
    const newer = reqHlc !== null && (!st?.lastCheckHlc || compareHlc(reqHlc, st.lastCheckHlc) > 0);
    const requestDue = tickMinutes !== undefined && newer && (last === null || now - last >= tickMinutes * 60_000);
    if (cadenceDue || dirtyDue || requestDue) due.push(p);
  }
  return due;
}

// ── note (§3) ────────────────────────────────────────────────────────────────

/** A project that looks finished and needs the owner's OK. */
export interface ConfirmBlock {
  /** Short project name (word-boundary cut, never mid-word). */
  title: string;
  /** How many automatic (deterministic) checks passed; every one did, or this block would not exist. */
  checksPassed: number;
  /** The judgment items the owner is asked to judge, quoted from the done definition. */
  judgment: string[];
  /** cos-measured-done-items §2.5: items agents measured, each with the evidence reported for it (absent when none moved). */
  measured?: Array<{ text: string; evidence: string }>;
  /** A link to the project that opens on a phone, or null when no public link exists yet. */
  url: string | null;
}

/** `ask`: whose question it is and what makes the same words a new question: the owner acting on the project, also a new
 *  verdict, or a check-in. */
export interface NoteItem { kind: 'needs-you' | 'result' | 'cant-see'; text: string; action?: { label: string; id: string }; confirm?: ConfirmBlock; receipt?: string; ask?: { project: string; verdict?: CosVerdict; evidence?: string; reason?: string; failed?: Array<{ id: string; text: string }>; until: 'owner' | 'verdict' | 'check-in' } }

/** An ask leaves the note after this many delivered notes without an answer (Justin, 2026-12-06). */
export const ASK_REPORTS_MAX = 2;
const sha256 = (text: string): string => crypto.createHash('sha256').update(text).digest('hex');
const noteItemKey = (text: string): string => sha256(text).slice(0, 16);

/** Collapse whitespace and cut at a word boundary (never mid-word), with an ellipsis when anything was cut. */
export function cutAtWord(text: string, max: number): string {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const room = t.slice(0, Math.max(1, max - 1));
  // When the cut lands right before a space, the last word is whole and stays.
  const sp = t[room.length] === ' ' ? room.length : room.lastIndexOf(' ');
  // A single very long word is the only case cut inside a word.
  const base = (sp >= Math.floor(max / 3) ? room.slice(0, sp) : room).replace(/[\s,;:.\-–—(]+$/, '');
  return `${base}…`;
}

/** A short project name from its goal. A goal written "Name: what done means" (or "Name — …", or a first
 *  sentence) leads with its name, so that lead is the title; otherwise the goal is cut at a word boundary. */
export function shortProjectTitle(goal: string, max = 60): string {
  const g = String(goal ?? '').replace(/\s+/g, ' ').trim();
  if (!g) return 'Untitled project';
  const m = /^(.{3,}?)(?::\s|\s[—–-]\s|[.!?]\s)/.exec(g);
  return cutAtWord(m && m[1].length <= max ? m[1] : g, max);
}

// A quiet receipt consumes the same repeat allowance as a delivery. Tag the first
// hash (25 characters of 160) so even a full list keeps all 64 keys. A question's
// cadence marker is the second key and remains readable by noteTriedSince.
const RECORDED_PREFIX = 'recorded:';
function noteLimitKeys(d: Record<string, unknown>): string[] {
  if (d.recordType !== 'note' || d.kind !== 'note' || !Array.isArray(d.itemKeys)) return [];
  const [first, ...rest] = d.itemKeys;
  if (typeof first === 'string' && first.startsWith(RECORDED_PREFIX)) return [first.slice(RECORDED_PREFIX.length), ...rest];
  return d.delivered === false ? [] : d.itemKeys;
}

function noteLimitCount(union: UnionEntry[], key: string, since: string): number {
  let count = 0;
  for (const { data } of latestPerKey(union).values()) {
    if (typeof data.at === 'string' && data.at >= since && noteLimitKeys(data).includes(key)) count++;
  }
  return count;
}

/** Stands on the record of every such message, so that one day has one. */
const QUESTION_MARK = 'telegram-project-question';
/** On the record of a question with Done alone: only the newest of them can still close its project. */
const DONE_ALONE_MARK = 'telegram-done-alone';

/** Telegram takes 4,096 characters; the rest is room for its marks. */
const QUESTION_MAX = 3900;

/** One project that may be finished, as its own message. `notYet`: its card takes that answer too. `pageUrl`: where the rest stands if it is too long for one message. */
export function composeProjectQuestion(c: ConfirmBlock, notYet: boolean, pageUrl: string | null = null): string {
  const facts: string[] = [];
  if (c.judgment.length) facts.push(c.judgment.length === 1 ? 'The last open point:' : 'The open points:', ...c.judgment.map((j) => `“${j}”`));
  if (c.measured?.length) facts.push('Measured by agents:', ...c.measured.map((m) => `“${m.text}”: ${m.evidence}`));
  const checks = c.checksPassed > 1 ? `All ${c.checksPassed} automatic checks pass.` : c.checksPassed === 1 ? 'Its one automatic check passes.' : 'It has no automatic checks.';
  const message = (middle: string[]): string => [
    `Is ${c.title} finished?`, '', ...middle, checks, '',
    `Done closes the project. You can reopen it at any time.${notYet ? ` With Not yet it stays open and I ask again in ${NOT_YET_DAYS} days.` : ''}`,
    ...(c.url ? ['', `${opensTelegramConversation(c.url) ? 'Conversation' : 'Details'}: ${c.url}`] : []),
  ].join('\n');
  const whole = message(facts);
  if (whole.length <= QUESTION_MAX) return whole;
  const note = `This is shortened, because it is too long for one message. The rest ${pageUrl ? `is here: ${pageUrl}` : 'is on the Chief of Staff page.'}`;
  return message([cutAtWord(facts.join('\n'), QUESTION_MAX - message([note]).length - 1), note]);
}

export function composeNote(items: NoteItem[], cap: number, statusUrl: string | null, leaseExpiresInMs: number | null): string | null {
  const section = (list: NoteItem[], title: string) => {
    if (list.length === 0) return '';
    const shown = list.slice(0, cap).map((i) => `• ${i.text}`);
    const more = list.length > cap ? `\n• +${list.length - cap} more${statusUrl ? `: ${statusUrl}` : ' on the Chief of Staff page'}` : '';
    return `${title}\n${shown.join('\n')}${more}\n\n`;
  };
  // A project that may be finished is a message of its own (composeProjectQuestion). What the checks could not see asks
  // nothing of the owner: it stands on the Chief of Staff page and in the log.
  const body = section(items.filter((i) => i.kind === 'needs-you' && !i.confirm), 'Needs you')
    + section(items.filter((i) => i.kind === 'result'), 'Results');
  if (body.trim().length === 0) {
    // Nothing changed and nothing needs the operator ⇒ no note, except the one actionable line before a pause.
    if (leaseExpiresInMs !== null && leaseExpiresInMs > 0 && leaseExpiresInMs <= 24 * 3_600_000) {
      return `Nothing new needs you. I pause in about ${Math.max(1, Math.round(leaseExpiresInMs / 3_600_000))}h unless you check in here.`;
    }
    return null;
  }
  return body.trim();
}

// ── deps ─────────────────────────────────────────────────────────────────────

type OwnerNeedsDecisionWrite =
  | { kind: 'withdrawal'; record: OwnerNeedsWithdrawal }
  | { kind: 'completion'; bindingHlc: HlcTimestamp; check: Pick<CheckEventInput, 'evidenceHash' | 'evidenceIds' | 'netDiffHighWater' | 'machine' | 'at' | 'doneItems'> };

type OwnerNeedsRecordBuilder = Parameters<ChiefOfStaffLoopDeps['journal']['emit']>[1];

export interface ChiefOfStaffLoopDeps {
  now: () => number;
  /** When the newest message in a project's conversation was written (ISO), or null when not known. Display only. */
  lastMessageAt?: (conversationKey: string) => string | null;
  /**
   * Project Momentum (spec §5.3 "Fresh fold"): when this project is enrolled, the time (ms) of its newest
   * `momentum-freshness` record, or null. A fresh Momentum assessment counts as a fresh fold for the action
   * gate, so Momentum's wakes aren't refused as lagging. Nothing else in the fold reads it. Absent: unchanged.
   */
  momentumFreshAt?: (conversationKey: string) => number | null;
  /**
   * Project Momentum S12 §1: the project's wait facet from the Momentum fold, or null (not enrolled, Momentum off, or
   * unreadable). Read once per tick for each due project. Absent: unchanged.
   */
  momentumFacet?: (conversationKey: string) => MomentumFacetInput | null;
  /**
   * Project Momentum S12 §7: the repeat-wake floor's pacing keys for a Momentum-enrolled project while Momentum is on,
   * or null for ordinary pacing. Both string states block actions. Only inspect-only permits a check.
   */
  momentumPacing?: (conversationKey: string) => MomentumEnrollment;
  dashboardMomentumPacing?: () => MomentumPacingInput | null | 'unknown';
  dashboardMachines?: () => ReadonlyArray<{ machineId: string }> | undefined;
  momentumOwnedLocally?: (conversationKey: string) => boolean | null;
  machineId: string;
  enabled: () => boolean;
  holdsLease: () => boolean;
  /** The Chief of Staff lease coordinator's current epoch (the question action's fence, needs-you-owner-source-adapters §6). Absent ⇒ 0 (one machine). */
  leaseEpoch?: () => number;
  /** Resolve once the work-card journal made `seq` durable; the question action acknowledges only then. Absent ⇒ no wait. */
  waitCardsDurable?: (seq: number) => Promise<void>;
  config: () => ChiefOfStaffLoopConfig;
  journal: {
    emit(recordKey: string, build: (hlc: HlcTimestamp, origin: string, observed?: HlcTimestamp) => Record<string, unknown> | null): { outcome: string; seq?: number };
    loadUnion(): UnionEntry[];
    readDashboard?: () => Promise<ChiefOfStaffDashboardUnion>;
    /**
     * The union from a COMPLETE read of this machine's journal (every archive and the current file, in full, plus
     * peer streams); null when it could not be read completely. loadUnion() reads only the newest tail, so a
     * decision that "nothing is there" must come from this read instead.
     */
    loadUnionComplete?(): UnionEntry[] | null;
    /** Non-flushing creation projection read and strict current source signature. */
    loadUnionCompleteReadOnly?(): UnionEntry[] | null;
    loadMomentumEvidence?(): UnionEntry[] | null;
    /** Hold the coordinator writer fence through the durable append. Invoke prepare inside that fence. */
    appendOwnerNeedsDecision?(leaseEpoch: number, prepare: () => { key: string; build: OwnerNeedsRecordBuilder } | null): Promise<boolean>;
    creationSourceVersion?(): string | null;
    /** Resolve once `seq` is fsynced (CoherenceJournal.awaitDurableSeq). The loop awaits the check-event before it claims, so the owner's action gate reads a fresh fold (§2.4 step 2c). */
    awaitDurable?(seq: number): Promise<void>;
  };
  /** Verify a renewal record's machine signature (the receiving machine signed it). */
  verifyRenewal: (renewal: Record<string, unknown>) => boolean;
  gather: (project: BoundProject, prev: ProjectCheckState | null) => Promise<EvidenceBundle>;
  readProjectProgress?: (projects: readonly BoundProject[]) => Promise<Map<string, ProjectProgressEvidence>>;
  /** The LLM judge (signal). Null when the budget refused or the call failed. */
  judge: (input: JudgeInput) => Promise<JudgeOutput | null>;
  protocol: Pick<ChiefOfStaffActionProtocol, 'claim' | 'standDown' | 'settleOpenIntent' | 'operatorLeaseLive'>;
  /** Mirror the initiative status (binding is the authority). */
  mirrorInitiativeStatus: (initiativeId: string, status: 'completed' | 'active') => void;
  /**
   * Project roster daily record (project-roster-shadow-inventory spec): called at the end of a tick on the lease
   * holder while the operator lease is live, after this tick's own writes are durable. It decides for itself whether
   * it is switched on and whether today already has a run. Optional; never fails the tick.
   */
  rosterDaily?: { due(): boolean; record(): unknown };
  /** The note; `actions` are the one-tap buttons for the Needs-you items (`cos:<action>:<key>` ids), in order. */
  sendNote: (text: string, actions: Array<{ label: string; id: string }>) => Promise<void | 'recorded'>;
  sendImmediate: (text: string) => Promise<void | 'recorded'>;
  /** Internal session delivery only. Never use the owner note or immediate channels. */
  chiefSessionAvailable?: () => boolean;
  sendStallToChief?: (text: string, key: string, kind?: 'park') => Promise<boolean>;
  /** Automated messages in the conversation's history on this machine (a held note that arrived later is there with its Telegram id). */
  sentHistory?: () => Array<{ messageId: number; at: string; text: string }>;
  /** The Chief of Staff page as a link that opens on a phone (the public tunnel), or null when none exists. Never a localhost link. */
  statusUrl: () => string | null;
  /** One project's conversation (in Telegram) or page as a phone-openable link, or null (neither has an address yet). */
  projectUrl?: (conversationKey: string) => string | null;
  /** A real short name for a project (its initiative title or conversation name), or null to derive one from the goal. */
  projectTitle?: (project: BoundProject) => string | null;
  /** Hours in the agent's timezone (0–23) for the note time. */
  localHour: (nowMs: number) => number;
  timeZone?: string;
  /** Sign a renewal canonical with this machine's key (§4: the receiving machine signs the record). Required for `checkIn`. */
  sign?: (canonical: string) => string;
  /** §4: whether an owner principal can resolve at all; false ⇒ the lease can never be renewed and the note says so. */
  ownerResolvable?: () => boolean;
  /** §1.1: the CoS conversation's own key; the loop writes its root `tree` record once it exists. */
  rootConversationKey?: () => string | null;
  /** cos-measured-done-items §2.3 check B: the messaging layer's receipt for one sent message id (status, the conversation
   *  it went to, the text sent), or null when unknown. Absent ⇒ no notice is ever verified and nothing moves. */
  /** The exact receipt for one sent message id, read from the durable message log (not a recent-message window);
   *  `sinceIso` bounds the read to messages no older than the notice record. */
  noticeReceipt?: (messageRef: string, sinceIso?: string) => NoticeReceipt | null;
  /** The server secret the stable restore tokens are derived from (§2.3). Absent ⇒ no restore action, so nothing moves. */
  /** cos-measured-done-items §2.5: asks the project's own session to measure an overdue item again. Absent ⇒ no request. */
  remeasure?: RemeasureSender;
  restoreSecret?: () => string | null;
  /** The owner-facing link for one restore token (the console restore page). */
  restoreLink?: (conversationKey: string, itemId: string, token: string) => string;
  /** Grade a judge decision later (decision-quality meter); best-effort. */
  gradeDecision?: (decisionRef: string, grade: 'right' | 'wrong', note: string) => void;
  /** The owner pause / resume ask (spec cos-owner-pause-record §3.2). Wired only on the machine that receives
   *  Telegram button presses; absent elsewhere, so an ask can never be sent from a machine its tap cannot reach. */
  pauseAsk?: PauseAskDeps;
  log?: (line: string) => void;
  /** The Chief of Staff's own Work Board cards (docs/specs/work-board-cards-appear.md §1), synced at the end of each tick. */
  waitCards?: Pick<import('./ChiefOfStaffWaitCards.js').ChiefOfStaffWaitCards, 'sync'> & Partial<Pick<import('./ChiefOfStaffWaitCards.js').ChiefOfStaffWaitCards, 'askQuestion' | 'questionState' | 'notYet' | 'confirmedDone' | 'ownerActed' | 'standingYes' | 'standingReopen' | 'say' | 'telegramQuestion' | 'answerFromTelegram'>>;
}

/** One open ask, machine-local (it lives where the owner's callback for that exact message arrives). */
export interface PauseAsk { key: string; action: OwnerWordAction; marker: string; ownerText: string; writtenIn: string | null; sentAt: string; chatId: string; askMessageId: number }

export interface PauseAskDeps {
  /** Send the ask with its one button; returns the chat and message actually used, 'unconfirmed' when the send was
   *  held or its outcome is unknown, null when it failed. `ownerTextFirst` is sent whole, first, when given. */
  send: (text: string, button: { label: string; id: string }, ownerTextFirst?: string) => Promise<{ chatId: string; messageId: number } | 'unconfirmed' | null>;
  /** Best-effort: remove the button from an ask that was replaced or answered. */
  removeButtons?: (chatId: string, messageId: number) => Promise<void>;
  store: { load: () => Record<string, PauseAsk>; save: (asks: Record<string, PauseAsk>) => void };
  ownerName: () => string | null;
  /** Machines whose reported build is older than this one (a warning to the owner, never a block). */
  olderMachines: () => string[];
  /** The display name of the conversation a cited message was written in, when known. */
  conversationName: (conversation: string) => string | null;
  /** One plain line into the project's own conversation, once the owner's written word has decided. False when it failed. */
  tell?: (conversationKey: string, text: string) => Promise<boolean>;
  /** Every conversation's name, tracked or not: a name in a message is compared with all of them (§3.2b). */
  conversations?: () => NamedConversation[];
  /** When a message was logged (its row's own time), or null when the log does not hold it. */
  loggedAt?: (conversation: string, messageId: string) => string | null;
  /** End the work running in a project's conversation, as a stop written there would. `elsewhere`: it runs on another machine. */
  endWork?: (conversationKey: string) => 'ended' | 'none' | 'failed' | 'elsewhere';
  /** `chiefOfStaff.ownerPause.asks` (default on): off refuses pausing and closing only. */
  asksEnabled: () => boolean;
  /** Whether THIS machine receives the owner's button presses (it polls Telegram, or its lifeline does and forwards). */
  receivesCallbacks: () => boolean;
}

/** One project row's Chief of Staff facts (Work door read; work-door-project-rows §3.1). */
export interface ProjectOverviewRow {
  conversationKey: string; title: string; goal: string; lastVerdict: CosVerdict | null; lastCheckAt: string | null; parked: boolean;
  doneDefinition: Array<{ id: string; text: string; kind: 'deterministic' | 'judgment'; certify?: 'owner-confirms' | 'agent-may-certify' }>; doneItems: Record<string, 'pass' | 'fail' | 'unknown'> | null;
  pausedBy: { who: string; at: string; quote: string; messageRef: string } | null; lastNote: string | null;
  nextCheckAt: string | null; breakerTripped: boolean; restartsWithoutProgress: number;
  /** The owner's checks on judged items, on the current binding only. */
  ownerChecks: Record<string, { at: string; who: string }>;
  /** cos-measured-done-items §2.6: designated items; absent when there are none. `restore` is the notice's own link. */
  measured?: Array<{ id: string; state: ItemState; moved: boolean; condition: string; why: string; deadline: string | null; report: { met: boolean; evidence: string; at: string } | null; designatedAt: string; designatedBy: string; reviewedIn: string; noticeDelivered: boolean; restore: string | null }>;
  /** What Finish signs: the binding version the row shows, plus a digest of the item states while an item is moved. */
  bindingRef: string | null;
  /** The newest check note that says something, with its check's time and recorded verdict. */
  lastReport: { at: string; note: string; verdict: string } | null;
  /** A queued "Ask for an update" not yet answered by a check. */
  checkRequested: boolean;
  // ── project-state-quiet-stalled: what lets the Work door name a project the judge could not call (all display-only) ──
  /** The newest check that saw progress (a done item flipped, a merged PR, the diff grew), or null. */
  lastProgressAt: string | null;
  /** The newest message in the project's own conversation; absent when it is not known. */
  lastMessageAt?: string;
  /** The newest check whose read evidence differed from the check before it (the first readable check counts), or null. */
  lastEvidenceChangeAt: string | null;
  /** True when the newest check could not read the project's evidence at all (a failed gather). */
  lastCheckUnreadable: boolean;
  /** The project's check cadence in hours (the binding's, else the default, floored at the minimum). */
  cadenceHours: number;
  /** s12 §1: the wait facet the newest check recorded (rendered as "all steps waiting", never as progress). */
  lastWaitFacet?: CosWaitFacet | null;
  /** The agents must finish something first (ChiefOfStaffAgentWait); absent when no entry counts now. */
  agentWait?: AgentWait;
}

type ProjectSummaryRow = Pick<ProjectOverviewRow,
  'conversationKey' | 'goal' | 'title' | 'lastVerdict' | 'lastCheckAt' | 'nextCheckAt' |
  'restartsWithoutProgress' | 'parked' | 'breakerTripped' | 'pausedBy'
> & ProjectProgressStatus & {
  stateWords: string;
  activity: 'moving' | 'waiting' | null;
  progressWords: string | null;
  timing: 'known' | 'not-known'; nextActionAllowedAt: string | null; waitKind?: WaitKind; waitEpisode?: string; waitDone?: true; };

/**
 * When a project's read evidence last changed (pure): walk its checks oldest first, skip the ones that could not
 * read anything, and keep the time of each check whose evidence hash differs from the previous readable one (the
 * first readable check counts: tracking began then). `newestUnreadable` is whether the newest check read nothing.
 */
export function evidenceChange(checks: Array<{ at: string; hash: string; note: string }>): { lastChangeAt: string | null; newestUnreadable: boolean } {
  const sorted = [...checks].sort((a, b) => a.at.localeCompare(b.at));
  const unread = (c: { hash: string; note: string }) => c.note === 'gather-failed' || c.hash === UNREAD_EVIDENCE_HASH || !c.hash;
  let prev: string | null = null; let lastChangeAt: string | null = null;
  for (const c of sorted) {
    if (unread(c)) continue;
    if (prev === null || c.hash !== prev) lastChangeAt = c.at;
    prev = c.hash;
  }
  const newest = sorted.length ? sorted[sorted.length - 1]! : null;
  return { lastChangeAt, newestUnreadable: newest !== null && unread(newest) };
}

/**
 * Whether the loop may start a project's work again by itself (chief-of-staff-topic §2.6): every project without
 * `restartProjects`; with it, the ones it names, and any project its owner resumed or reopened. Their own decision
 * needs no second entry in the list. (A later pause or close stops the checks themselves.)
 */
export function mayRestart(b: Pick<BindingState, 'conversationKey' | 'lastOwnerDecisionAt' | 'pausedBy' | 'measureEvents'>, list: string[] | null): boolean {
  if (list === null || list.includes(b.conversationKey)) return true;
  const resumed = !!b.lastOwnerDecisionAt && !b.pausedBy; // that field counts only pauses and resumes
  return resumed || (b.measureEvents ?? []).some((e) => e.data.event === 'reopened');
}

/** Why "Ask for an update" did not run (work-door-project-rows §3.2). */
export type CheckNowResult =
  | { ok: true; queued: false; checkedAt: string }
  | { ok: true; queued: true; eligibleAt: string }
  | { ok: false; reason: 'chief-of-staff-off' | 'union-unreadable' | 'no-project' | 'paused' | 'done' | 'not-recorded' | 'unreadable' };

export type AppTapRefusal = 'union-unreadable' | 'no-project' | 'project-changed' | 'done' | 'not-paused' | 'no-item' | 'not-owner-judged' | 'item-changed' | 'duplicate-item-id' | 'not-all-checked' | 'write-failed';
export type AppTapResult = { ok: true; bs: BindingState } | { ok: false; reason: AppTapRefusal };

/** A phone tap's message reference: the owner device that signed it (work-door-project-rows §3.4). */
export const APP_MESSAGE_REF_PREFIX = 'instar-app:';
export const APP_PAUSE_QUOTE = 'Paused in the Instar app.';
export const APP_RESUME_QUOTE = 'Resumed in the Instar app.';

/**
 * cos-measured-done-items §§2.3–2.5: the measured view of one bound project. The verifier re-reads the receipt behind
 * every delivered move notice; without one (or when the root is unknown) nothing has moved and the project takes the
 * existing path.
 */
export function measuredView(p: BoundProject, opts: { root: string | null; verifier?: MoveVerifier; deterministicPass: boolean; now: number }): MeasuredProject {
  const judged = p.doneDefinition.filter((i) => i.kind === 'judgment')
    .map((i) => ({ id: i.id, text: i.text, checkRef: doneItemCheckRef(p.goal, i.id, i.text), ...((i as { personal?: boolean }).personal === true ? { personal: true } : {}) }));
  return foldMeasuredProject({
    events: p.binding.measureEvents ?? [], bindingHlc: p.binding.bindingHlc!, projectConversationKey: p.conversationKey,
    rootConversationKey: opts.root ?? '', verifier: opts.root ? opts.verifier : undefined, judged,
    ownerChecked: new Set(Object.keys(p.binding.ownerChecks ?? {})), deterministicPass: opts.deterministicPass, nowMs: opts.now,
  });
}

/** The binding's done item, by id. */
function itemOf(bs: BindingState, itemId: string): { id: string; kind: string; text: string } | null {
  const list = Array.isArray(bs.binding?.doneDefinition) ? bs.binding!.doneDefinition as Array<Record<string, unknown>> : [];
  const it = list.find((d) => d && d.id === itemId);
  return it ? { id: String(it.id), kind: String(it.kind ?? ''), text: String(it.text ?? '') } : null;
}

export type PauseAskResult =
  /** `decided`: the owner's written word was enough (§3.2a). `button`: it was not, and why; the owner was asked. */
  | { ok: true; askId: string; olderMachines: string[]; button?: string; decided?: { line: string; told: boolean; already: boolean; projectLine?: string } }
  | { ok: false; status: 422 | 503; reason: string };

/** What an owner's message did before a stop is judged (§3.2b). `here`: the project of the conversation it was written in. */
export type OwnerOrderResult = { kind: 'none' | 'mention' } | { kind: 'unclear'; reason: string } | { kind: 'paused'; here: boolean };
/** A stop must not wait: after this long nothing is entered any more. */
const OWNER_ORDER_LIMIT_MS = 2_000;

/** Re-check outcomes that mean "could not look", not "the source changed": they never block the owner's tap. */
const RECHECK_UNAVAILABLE: ReadonlySet<string> = new Set(['unreachable', 'unverifiable', 'not-found', 'pinned-copy', 'owner-unknown', 'identity-unverified']);

/** The button of an ask, by what it asks for. */
const ASK_WORDS: Record<OwnerWordAction, { button: string; code: string }> = { pause: { button: 'Pause', code: 'p' }, resume: { button: 'Resume', code: 'r' }, close: { button: 'Close', code: 'c' }, reopen: { button: 'Reopen', code: 'o' } };

/** What a Chief of Staff tap did; the adapter turns it into the owner's one-line answer. */
export type OwnerTapResult = 'ok' | 'ignored' | 'paused' | 'resumed' | 'closed' | 'reopened' | 'recheck-failed' | 'write-failed';

// ── the loop ─────────────────────────────────────────────────────────────────

/** The machine that wrote the newest last-tick record, or null when no tick has ever been recorded. */
export function newestTickMachine(union: UnionEntry[]): string | null {
  let best: { machine: string; at: string } | null = null;
  for (const [machine, at] of foldLastTicks(union)) if (!best || at > best.at) best = { machine, at };
  return best?.machine ?? null;
}

/** A claim counts as a restart only when a run actually STARTED — locally, or on the owner machine behind a routed command. */
export function outcomeStarted(r: CosProtocolOutcome): boolean {
  if (r.outcome === 'started') return true;
  if (r.outcome === 'routed') { const inner = (r as { result?: { outcome?: string } }).result; return inner?.outcome === 'started'; }
  return false;
}
/** The rejection reason of a claim, local or behind a routed command; null when it was not rejected. */
export function rejectionReason(r: CosProtocolOutcome): string | null {
  if (r.outcome === 'rejected') return (r as { reason?: string }).reason ?? 'rejected';
  if (r.outcome === 'routed') { const inner = (r as { result?: { outcome?: string; reason?: string } }).result; if (inner?.outcome === 'rejected') return inner.reason ?? 'rejected'; if (inner?.outcome && inner.outcome !== 'started') return inner.outcome; }
  return null;
}

export interface LoopHealth {
  lastTickAt: string | null;
  lastTickMachine: string | null;
  ticks: number;
  lastError: string | null;
  lease: { live: boolean; expiresAt: string | null; renewedAt: string | null };
  projects: number;
  lastNoteAt: string | null;
  immediateSentToday: number;
  /** The dated maturation record, once this machine has read or written it. */
  graduation?: GraduationRecord;
}

/** The complete read is the costly one: at most four times a day while no record exists. */
const GRADUATION_RETRY_MS = 6 * 3_600_000;

export class ChiefOfStaffLoop {
  /** The router creates a thread before it knows whether the session can receive the alert. */
  static async sendProjectAlert(
    store: Pick<import('../messaging/MessageStore.js').MessageStore, 'getThread' | 'get'>,
    agent: string, machine: string, sessionForTopic: () => string | null | undefined,
    send: import('../messaging/MessageRouter.js').MessageRouter['send'],
    text: string, key: string, kind?: 'park',
  ): Promise<boolean> {
    const threadId = 'cos-stall-' + key;
    const arrived = (d?: import('../messaging/types.js').DeliveryState) => !!d && (d.phase === 'delivered' || d.phase === 'read'
      || (d.phase === 'received' && !d.deliveryPending && !d.holderPending && !d.heldUntil));
    const id = (await store.getThread(threadId))?.messageIds.at(-1);
    if (id) {
      const delivery = (await store.get(id))?.delivery;
      if (!delivery) return false; // Recheck later. Missing evidence proves neither failure nor delivery.
      if (arrived(delivery)) return true;
      // Still on its way: the router carries it on. No second letter, and no receipt before it arrived or failed.
      if (!['failed', 'expired', 'dead-lettered'].includes(delivery.phase)) return false;
      if (delivery.typingStartedAt || delivery.failureReason?.startsWith('outcome unknown')) return false;
    }
    const session = sessionForTopic();
    if (!session) return false;
    const subject = kind === 'park' ? 'Automatic project restarts stopped' : 'Project stalled after three wakes';
    const result = await send({ agent, session: 'server', machine }, { agent, session, machine: 'local' },
      'alert', 'high', subject, text, { threadId });
    return arrived((await store.get(result.messageId))?.delivery);
  }

  private dirty = new Set<string>();
  /** s10 §4.2: projects whose restart was refused `momentum-outstanding`, noted once while the delivery stays held. */
  private momentumOutstandingNoted = new Set<string>();
  private pendingNote: NoteItem[] = [];
  private unknownStreak = new Map<string, number>();
  /** When this process last tried a check that could not read the evidence (ms). */
  private unreadTries = new Map<string, number>();
  private refuted = new Map<string, number>();
  private health: LoopHealth = { lastTickAt: null, lastTickMachine: null, ticks: 0, lastError: null, lease: { live: false, expiresAt: null, renewedAt: null }, projects: 0, lastNoteAt: null, immediateSentToday: 0 };
  private timer: ReturnType<typeof setInterval> | null = null;
  private ticking = false;

  private graduationTriedAt = Number.NEGATIVE_INFINITY;

  private readonly creationPlacement: CreationPlacementSnapshot;
  /** Chats the agent placed under their project, and the owner's own moves. */
  readonly placements: ChatPlacements;
  constructor(private readonly d: ChiefOfStaffLoopDeps) {
    this.creationPlacement = new CreationPlacementSnapshot({ enabled: d.enabled, version: () => d.journal.creationSourceVersion?.() ?? null, load: () => d.journal.loadUnionCompleteReadOnly?.() ?? null, now: d.now });
    this.placements = new ChatPlacements({
      enabled: d.enabled, holdsLease: d.holdsLease, now: d.now, root: () => this.rootKey(),
      emit: (key, build) => { this.memo = null; return d.journal.emit(key, build); },
      loadComplete: () => d.journal.loadUnionComplete?.() ?? null,
      ...(d.journal.awaitDurable ? { awaitDurable: async (seq: number) => { await d.journal.awaitDurable!(seq); this.memo = null; } } : {}),
    });
  }

  /** Where the chats stand, for a list or a page to draw (`shown`). A decision asks `placementsNow`. */
  creationPlacementSnapshot(): CreationPlacementView {
    return this.creationPlacement.shown(() => new Map([...this.tree()].map(([key, node]) => [key, node.parentConversationKey])));
  }

  /** The same view for an act of the owner, who must not be told to wait for the next complete read: read now when the held one is behind.
   *  'off' when the Chief of Staff is off; null when the records could not be read completely. */
  placementsNow(): Pick<CreationPlacementView, 'parents' | 'confirmedProjects' | 'groups'> | 'off' | null {
    if (!this.d.enabled()) return 'off';
    const held = this.creationPlacement.get();
    if (held.complete) return held;
    try { const union = this.d.journal.loadUnionComplete?.() ?? null; return union && placementsIn(union); }
    catch { return null; } // @silent-fallback-ok: null is the reported answer; the caller answers that it cannot be read now
  }

  start(): void {
    if (this.timer) return;
    this.creationPlacement.refresh();
    const ms = Math.max(5, this.d.config().tickMinutes) * 60_000;
    this.timer = setInterval(() => { void this.tick(); }, ms);
    (this.timer as unknown as { unref?: () => void }).unref?.();
  }
  stop(): void { if (this.timer) { clearInterval(this.timer); this.timer = null; } }

  /** An external event (run ended, PR changed, commitment overdue) makes a project due on the next tick. */
  markDirty(conversationKey: string): void { this.dirty.add(conversationKey); }

  /**
   * s12 §2a: a Project Momentum request the Chief of Staff session did not acknowledge after its passes falls back to
   * the loop's daily note, so it is never silent. Held with the note's other transient items until the note goes out.
   */
  noteFromMomentum(conversationKey: string, text: string): void {
    if (!this.safe(() => this.d.enabled(), false)) return;
    const url = this.projectUrl(conversationKey);
    const line = `${cutAtWord(text, 400)}${url ? ` ${url}` : ''}`;
    if (this.pendingNote.some((n) => n.text === line)) return;
    this.pendingNote.push({ kind: 'needs-you', text: line }); // the last voice of a request that may be the owner's: never only logged
  }

  private retrySupported(p: BoundProject, state: ProjectCheckState, entries: UnionEntry[], now: number): boolean {
    const after = state.stalledRetry?.latestWakeAt;
    if (after === undefined) return true;
    const live = this.momentumEnrollment(p.conversationKey);
    if (!live || typeof live === 'string') return false;
    if (live.observation && (live.observation.state !== 'stalled' || live.observation.at <= after)) return false;
    const at = this.verifiedProgress(p, entries, now).lastProgressAt;
    if (at && Date.parse(at) > after) return false;
    return !live.retryEvidence || live.retryEvidence(after) === 'actionable';
  }

  /** Only the project owner can prove the delivery history. A tail can suggest a check,
   * but only complete authority and evidence reads can authorize a new notice. */
  private async notifyStall(p: BoundProject, cfg: ChiefOfStaffLoopConfig, now: number): Promise<void> {
    const { journal, sendStallToChief } = this.d;
    if (!sendStallToChief || !journal.awaitDurable || !this.d.momentumOwnedLocally?.(p.conversationKey)) return;
    const complete = journal.loadUnionComplete?.();
    const local = journal.loadMomentumEvidence?.();
    if (!complete || !local) return;
    const current = boundProjects(complete).find(x => x.conversationKey === p.conversationKey);
    if (!current || !mayRestart(current.binding, cfg.restartProjects) || current.binding.pausedBy || activeAgentWait(current.binding, now)) return;
    const facet = this.facetFor(p.conversationKey);
    if (facet?.ownerWait || facet?.facet) return;
    const state = foldProjectCheckState(local, p.conversationKey, this.stateCfg(cfg, current, p.conversationKey), new Date(now), current.binding);
    const retry = state.stalledRetry;
    if (!retry?.thirdIntent || !this.retrySupported(current, state, local, now)) return;
    const key = sha256('stall:' + retry.thirdIntent);
    const reserved = ({ data }: UnionEntry) => data.recordType === 'note' && data.kind === 'stall' &&
      Array.isArray(data.itemKeys) && data.itemKeys.includes(key);
    if (complete.some(reserved) || local.some(reserved) || !this.d.holdsLease()) return;
    if (this.d.chiefSessionAvailable && !this.d.chiefSessionAvailable()) return;
    // Reserve before handing off. A crash after delivery can never reopen this run on takeover.
    const n = { machine: this.d.machineId, at: new Date(now).toISOString(), kind: 'stall' as const, nonce: key.slice(0, 16) };
    const r = journal.emit(noteRecordKey(n), buildNoteSent({ ...n, itemKeys: [key], delivered: false }));
    if (r.seq === undefined || !await this.durable(r) || !this.d.holdsLease()) return;
    const text = this.label(current) + ' received three wake requests without verified progress. ' +
      cutAtWord(retry.reason, 300) + ' Please check what is blocking this step. Automatic retries will continue.';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const accepted = await Promise.race([
      sendStallToChief(text, key),
      new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 5000); }),
    ]).finally(() => clearTimeout(timer));
    if (accepted === null) this.d.log?.('[chief-of-staff] The stall notice is unconfirmed after five seconds.');
    else if (!accepted) this.d.log?.('[chief-of-staff] The Chief session did not accept the stall notice.');
  }

  /** A park ends on work or release. Only another start attempt can park the project again.
   * The sender also uses this key for its thread if delivery precedes the journal write. */
  private async notifyParks(projects: BoundProject[], states: Map<string, ProjectCheckState>, union: UnionEntry[], intents: Map<string, IntentState>, cfg: ChiefOfStaffLoopConfig, now: number): Promise<void> {
    const { journal, sendStallToChief } = this.d;
    if (!sendStallToChief || !projects.some(p => states.get(p.conversationKey)?.parked)) return;
    if (this.d.chiefSessionAvailable && !this.d.chiefSessionAvailable()) return;
    const parkKey = (ck: string, attempts: Map<string, IntentState>) => {
      const latest = [...attempts.values()].filter(a => a.conversationKey === ck &&
        (a.state === 'started' || a.state === 'lost') && ['restart-run', 'restart-inject', 'redirect'].includes(a.action))
        .sort((a, b) => a.leaseEpoch - b.leaseEpoch || a.sequence - b.sequence).at(-1);
      return latest && sha256('park:' + latest.intentKey);
    };
    const receipts = (entries: UnionEntry[]) => new Set(entries.flatMap(({ data }) => data.recordType === 'note' && data.kind === 'stall' &&
      data.delivered === true && Array.isArray(data.itemKeys) ? data.itemKeys : []));
    const recent = receipts(union);
    if (!projects.some(p => states.get(p.conversationKey)?.parked && !p.binding.pausedBy && mayRestart(p.binding, cfg.restartProjects) &&
      !recent.has(parkKey(p.conversationKey, intents)))) return;
    const complete = journal.loadUnionComplete ? journal.loadUnionComplete() : union;
    if (!complete) return;
    const sent = receipts(complete);
    const shared = projectCheckFolds(complete);
    for (const p of boundProjects(complete)) {
      const ck = p.conversationKey;
      if (p.binding.pausedBy || !mayRestart(p.binding, cfg.restartProjects) || !states.get(ck)?.parked) continue;
      const st = foldProjectCheckState(complete, ck, this.stateCfg(cfg, p, ck), new Date(now), p.binding, shared);
      if (!st.parked) continue;
      const key = parkKey(ck, shared.intents);
      if (!key || sent.has(key) || !this.d.holdsLease()) continue;
      const count = st.breakerTripped ? st.restartsInWindow : st.restartsWithoutProgress;
      const span = st.breakerTripped ? 'in the last seven days' : 'without progress';
      const words = this.label(p) + ' stopped retrying after ' + count + ' start attempts ' + span +
        '. Please check what is blocking it. A landed change, a kept order or a report from the project session resumes retries. ' +
        'You or the project session can also lift this hold by recording a reason.';
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        // A slow hand-off never holds up the tick. The next one asks again with the same key, which the sender recognises.
        if (!await Promise.race([sendStallToChief(words, key, 'park'), new Promise<false>(resolve => { timer = setTimeout(() => resolve(false), 5000); })])) continue;
      } catch (error) { // @silent-fallback-ok: leave this park open for retry without blocking other projects
        this.d.log?.('[chief-of-staff] Park handoff failed: ' + String(error));
        continue;
      } finally { clearTimeout(timer); }
      const n = { machine: this.d.machineId, at: new Date(now).toISOString(), kind: 'stall' as const, nonce: key.slice(0, 16) };
      if (!await this.durable(journal.emit(noteRecordKey(n), buildNoteSent({ ...n, itemKeys: [key], delivered: true })))) {
        this.d.log?.('[chief-of-staff] Park notice accepted but its receipt was not saved.');
      }
    }
  }

  private momentumEnrollment(conversationKey: string): MomentumEnrollment {
    try { return this.d.momentumPacing?.(conversationKey) ?? null; }
    catch { return 'unknown'; } // @silent-fallback-ok: unknown enrollment withholds restart
  }

  /** The pacing of many projects from one read of the progress journal. For one answer only: the next one reads again. */
  private pacingOnce(): (conversationKey: string) => MomentumEnrollment {
    const reads = createListReads();
    return (key) => reads.run(() => this.momentumEnrollment(key));
  }

  private stateCfg(cfg: ChiefOfStaffLoopConfig, project: { checkCadenceHours?: number; binding?: BindingState } | null | undefined, conversationKey: string, enrollment = this.momentumEnrollment(conversationKey)): CheckStateConfig {
    const state = checkStateConfigFor(cfg, project, conversationKey, typeof enrollment === 'string' ? null : enrollment);
    if (project?.binding && !mayRestart(project.binding, cfg.restartProjects)) state.stalledRetries = false;
    return state;
  }

  private momentumOn(conversationKey: string): boolean {
    const enrollment = this.momentumEnrollment(conversationKey);
    return enrollment !== null && typeof enrollment === 'object';
  }

  /** s12 §1: the project's Momentum wait facet, or null (absent, off, or unreadable: the Chief of Staff's own assessment stands). */
  private facetFor(conversationKey: string): MomentumFacetInput | null {
    try { return this.d.momentumFacet?.(conversationKey) ?? null; } catch { return null; } // @silent-fallback-ok: no facet means the judge runs as before
  }

  /** Loop health with the lease derived NOW from the records (a check-in shows live at once, not after the next tick). */
  status(): LoopHealth & { unknownLifecycleEvents: Record<string, number> } {
    return this.statusFrom(() => this.unionMemo());
  }

  private statusFrom(read: () => UnionEntry[]): LoopHealth & { unknownLifecycleEvents: Record<string, number> } {
    let lease = { ...this.health.lease };
    let unknown: Record<string, number> = {};
    try {
      const union = read();
      const l = this.lease(this.d.now(), union); lease = { live: l.live, expiresAt: l.expiresAt, renewedAt: l.renewedAt };
      // Lifecycle events this build does not know (kept, ignored by every fold): visible by name, never silent.
      unknown = unknownLifecycleEvents(union);
    } catch { /* @silent-fallback-ok: an unreadable union leaves the last tick's lease in the status; lastError carries the cause on the next tick */ }
    return { ...this.health, lease, unknownLifecycleEvents: unknown };
  }

  /** When the owner last let this project go on (resumed or reopened it), '' when that is not the newest decision. */
  ownerGoOnAt(conversationKey: string): string { return ownerGoOnTime(this.d.journal.loadUnion(), conversationKey); }

  /** §2.4 step 2(c) input for the protocol: the derived action gate for one conversation. */
  actionGate(conversationKey: string): { retryHeld?: boolean; nextActionAllowedAt: string | null; newestCheckAgeMs: number | null; paused: boolean; allowedBy?: import('./ChiefOfStaffStore.js').CosAdmittedBy } {
    let union: UnionEntry[] = [];
    try { union = this.d.journal.loadUnion(); } catch { /* @silent-fallback-ok: an unreadable union reads as a lagging fold ⇒ the protocol rejects (safe side) */ return { nextActionAllowedAt: null, newestCheckAgeMs: Number.POSITIVE_INFINITY, paused: false }; }
    const cfg = this.d.config();
    const p = boundProjects(union).find((x) => x.conversationKey === conversationKey);
    const enrollment = this.momentumEnrollment(conversationKey);
    const blocked = { nextActionAllowedAt: null, newestCheckAgeMs: Number.POSITIVE_INFINITY, paused: false };
    if (typeof enrollment === 'string') return blocked;
    let authorityUnion = union;
    if (enrollment) {
      try {
        if (!this.d.momentumOwnedLocally?.(conversationKey)) return blocked;
        const local = this.d.journal.loadMomentumEvidence?.();
        const authority = this.d.journal.loadUnionComplete?.();
        if (!local || !authority) return blocked;
        union = local;
        authorityUnion = authority;
      } catch { return blocked; } // @silent-fallback-ok: unknown evidence refuses the restart
    }
    // The binding and the pause are authority, so both may come from another machine; the evidence stays local.
    const binding = foldBindingState(authorityUnion).get(conversationKey);
    const st = foldProjectCheckState(union, conversationKey, this.stateCfg(cfg, p, conversationKey, enrollment), new Date(this.d.now()), binding);
    // Momentum's own wake reaches the protocol without going through checkProject.
    // Stop before minting, and also on the protocol's last read before injection.
    let retryHeld = false;
    if (st.stalledRetry?.latestWakeAt !== undefined && enrollment?.retryEvidence) {
      const current = boundProjects(authorityUnion).find(x => x.conversationKey === conversationKey);
      retryHeld = !current || !this.retrySupported(current, st, union, this.d.now());
    }
    const paused = !!binding?.pausedBy;
    const checkAge = st.lastCheckAt ? this.d.now() - Date.parse(st.lastCheckAt) : null;
    let momentumAge: number | null = null;
    try { const at = this.d.momentumFreshAt?.(conversationKey) ?? null; momentumAge = at !== null && Number.isFinite(at) ? Math.max(0, this.d.now() - at) : null; } catch { momentumAge = null; } // @silent-fallback-ok: an unreadable freshness leaves the Chief of Staff's own check age, the existing behaviour
    // The newer of the two counts; with no check-event at all the gate keeps its existing null (passes).
    const newestCheckAgeMs = checkAge === null ? checkAge : momentumAge === null ? checkAge : Math.min(checkAge, momentumAge);
    return { nextActionAllowedAt: st.nextActionAllowedAt, newestCheckAgeMs, paused, ...(retryHeld ? { retryHeld } : {}), ...(st.allowedBy ? { allowedBy: st.allowedBy } : {}) };
  }

  /** True when the owner has paused this conversation's project (reconciler / backstop stand-down, spec §3.3).
   *  THROWS when the union is unreadable, so a caller that stands down on a throwing read does exactly that. */
  isOwnerPaused(conversationKey: string): boolean {
    return !!foldBindingState(this.unionMemo()).get(conversationKey)?.pausedBy;
  }

  /** The binding over every machine's records: it may have been confirmed on another one. THROWS when they can't all be read.
   *  A COMPLETE read: the tail read can drop an older binding, which would refuse a real project. */
  private completeBinding(conversationKey: string): BindingState | undefined {
    const union = this.d.journal.loadUnionComplete?.() ?? null;
    if (!union) throw new Error('chief-of-staff union could not be read completely');
    return foldBindingState(union).get(conversationKey);
  }

  /** A conversation's binding for Project Momentum's write routes (docs/specs/project-momentum-registry-additions.md §7):
   *  null when it is not a confirmed project. THROWS when the union can't be read completely, so a write is refused rather than allowed. */
  bindingSummary(conversationKey: string): { closed: boolean; paused: boolean } | null {
    const bs = this.completeBinding(conversationKey);
    if (!bs || !bs.confirmed) return null;
    return { closed: bs.closed, paused: !!bs.pausedBy };
  }

  /** Only for writing a milestone after a written choice has been verified.
   * Unlike closedProjects(), this must never substitute an empty set for a missing journal. */
  closedForMilestone(conversationKey: string): boolean {
    const union = this.d.journal.loadUnionComplete?.() ?? null;
    if (!union) throw new Error('chief-of-staff union could not be read completely');
    return foldBindingState(union).get(conversationKey)?.closed === true;
  }

  /** Projects closed and not opened again, with the time of their closing: a list built from the projects registry
   *  leaves them out, so a project the owner closed never comes back as one that nobody tracks. Empty when the records
   *  cannot be read. */
  closedProjects(): ReadonlyMap<string, number> {
    return this.safe(() => this.closedProjectTimes(), new Map<string, number>());
  }

  /** The same projects with the time of their closing (ms). THROWS when the records cannot be read, so that a list can say so. */
  closedProjectTimes(): ReadonlyMap<string, number> {
    return new Map([...foldBindingState(this.unionMemo())].filter(([, bs]) => bs.closed).map(([key, bs]) => [key, bs.closedAtMs ?? 0]));
  }

  /** Only a verified result in this binding and opening can be put away.
   * Later checks do not rename a closing. Use the journal directly even on
   * a write immediately after a reopen, before the overview memo expires. */
  verifiedClosings() {
    const entries = this.d.journal.loadUnion();
    const bindings = foldBindingState(entries);
    const checks = new Map<string, { hlc: NonNullable<BindingState['bindingHlc']>; verified: boolean }>();
    for (const { data } of entries) {
      if (data.recordType !== 'check-event' || isUnreadCheck(data) || typeof data.conversationKey !== 'string' || !isHlc(data.hlc)) continue;
      const key = data.conversationKey;
      const closing = bindings.get(key)?.closing;
      if (!closing || compareHlc(data.hlc, closing.since) <= 0 || compareHlc(data.hlc, closing.hlc) >= 0) continue;
      const previous = checks.get(key);
      if (!previous || compareHlc(data.hlc, previous.hlc) > 0) checks.set(key, { hlc: data.hlc, verified: data.verdict === 'done-verified' });
    }
    const now = this.d.now();
    return [...bindings.values()].flatMap(b => {
      if (!b.closed || !b.confirmed || !b.closing || !b.bindingHlc || !checks.get(b.conversationKey)?.verified ||
          !b.closedAtMs || b.closedAtMs > now || now - b.closedAtMs > 30 * 86400000) return [];
      return [{ key: b.conversationKey, title: shortProjectTitle(String(b.binding?.goal ?? ''), 60),
        by: b.closing.by, closedAt: new Date(b.closedAtMs).toISOString(),
        binding: hlcKey(b.bindingHlc), closing: hlcKey(b.closing.hlc) }];
    }).sort((a, b) => b.closedAt.localeCompare(a.closedAt) || a.key.localeCompare(b.key)).slice(0, 100);
  }

  /** Read-path memo (2 s): the app list and the console poll these; the union fold must not run per request. Carrier for the durable fix: CMT-1415 (store compaction). */
  private memo: { at: number; union: UnionEntry[]; restoreProjects?: Map<string, BoundProject> } | null = null;
  private unionMemo(): UnionEntry[] {
    const now = this.d.now();
    if (this.memo && now - this.memo.at < 2_000) return this.memo.union;
    const union = this.d.journal.loadUnion();
    this.memo = { at: now, union };
    return union;
  }

  /** §1.4: the tree (parent link per conversation) for the app list and the console. Empty when the union is unreadable. */
  tree(): Map<string, TreeNode> {
    try { return foldTreeState(this.withWholeTree(this.unionMemo())); } catch { /* @silent-fallback-ok: an unreadable union draws no tree; the loop health shows lastError on its next tick */ return new Map(); }
  }

  /** The recent records with the last complete tree in front: a place does not end when its record leaves the recent part. */
  private withWholeTree(recent: UnionEntry[]): UnionEntry[] {
    this.creationPlacement.get(); // asks for a new complete read when the source changed
    return [...this.creationPlacement.treeEntries(), ...recent];
  }

  /** The live tree records with the HLC and origin of each winning write (the graph import, work-front-doors §3.1).
   *  Without the chats the agent placed itself: in the graph they would outlive their undo here.
   *  Null when the union is unreadable, so a caller can tell "no tree" from "could not read it". Read fresh, not memoized:
   *  the importer re-checks a record under the graph lock just before it writes. */
  treeRecords(): TreeRecord[] | null {
    try { return foldTreeRecords(this.withWholeTree(this.d.journal.loadUnion())).filter((r) => !r.importBatch); } catch { /* @silent-fallback-ok: an unreadable union imports nothing; the importer reports tree-unreadable */ return null; }
  }

  /**
   * Bound project goals by conversation key, or null when the journal could not be read. A read that fails
   * CLOSED: "no projects" must never be inferred from an unreadable journal (conversation-groups-phone §3,
   * whose confirm would otherwise overwrite an existing binding).
   */
  boundProjectContents(): Map<string, { goal: string; doneDefinition: Array<{ id: string; kind: string; text: string; certify?: string }>; repos: string[] }> | null {
    // Only a complete read may say "not bound" (the tail read loadUnion() makes drops older bindings). No complete
    // reader wired, unreadable, or incomplete: null, and the caller refuses (fail closed).
    let union: UnionEntry[] | null;
    try { union = this.d.journal.loadUnionComplete?.() ?? null; } catch { /* @silent-fallback-ok: null IS the reported answer; the caller refuses with could-not-check */ return null; }
    if (!union) return null;
    return new Map(boundProjects(union).map((p) => [p.conversationKey, { goal: p.goal, doneDefinition: p.doneDefinition, repos: p.linked?.repos ?? [] }]));
  }

  ownerNeedsWithdrawal(ask: OwnerNeedsAskIdentity) {
    return this.readOwnerNeedsRecord<OwnerNeedsWithdrawal>(union => findOwnerNeedsWithdrawal(union, ask));
  }

  ownerNeedsCompletion(ask: OwnerNeedsAskIdentity) {
    return this.readOwnerNeedsRecord<OwnerNeedsCompletionReceipt>(union => findOwnerNeedsCompletion(union, ask));
  }

  /** Read the exact request and its outcome from one complete coordinator snapshot. */
  ownerNeedsDecision(
    ask: OwnerNeedsAskIdentity, disclosure: Parameters<typeof resolveOwnerNeedsWaitIdentity>[2],
  ) {
    return this.readOwnerNeedsRecord(union => {
      const withdrawal = findOwnerNeedsWithdrawal(union, ask);
      const completion = findOwnerNeedsCompletion(union, ask);
      if (withdrawal && completion) throw new Error('conflicting owner request decisions');
      if (withdrawal) return { status: 'withdrawn', withdrawal } as const;
      if (completion) return { status: 'completed', completion } as const;
      const current = resolveOwnerNeedsWaitIdentity(union, ask.project, disclosure);
      return current && ownerNeedsAskKey(current) === ownerNeedsAskKey(ask)
        ? { status: 'pending', ask: current } as const
        : { status: 'stale' } as const;
    });
  }

  /** Called by an authenticated decision transaction after evidence collection. */
  appendOwnerNeedsDecision(
    ask: OwnerNeedsAskIdentity, leaseEpoch: number,
    disclosure: () => Parameters<typeof resolveOwnerNeedsWaitIdentity>[2] | null,
    decision: OwnerNeedsDecisionWrite,
  ): Promise<boolean> {
    const journal = this.d.journal;
    if (!journal.appendOwnerNeedsDecision || !Number.isSafeInteger(leaseEpoch) || leaseEpoch < 1) return Promise.resolve(false);
    return journal.appendOwnerNeedsDecision(leaseEpoch, () => {
      if (!this.checksHere()) return null;
      const currentDisclosure = disclosure();
      if (!currentDisclosure) return null;
      const current = this.ownerNeedsDecision(ask, currentDisclosure);
      if (!current.available || current.record?.status !== 'pending') return null;
      if (decision.kind === 'completion') {
        if (hlcKey(decision.bindingHlc) !== ask.bindingVersion) return null;
        // cos-measured-done-items §2.5: this ask carries no picture of moved items, so it never closes over one; Finish
        // and Confirm-done, which do, stay available.
        this.memo = null;
        const p = boundProjects(this.d.journal.loadUnion()).find((x) => x.conversationKey === ask.project);
        if (p && this.measuredFor(p, true, this.d.now()).active) return null;
        return { key: ownerNeedsCompletionRecordKey(ask), build: buildOwnerNeedsCompletion(ask, decision.bindingHlc, leaseEpoch, decision.check) };
      }
      const { record } = decision;
      if (record.leaseEpoch !== leaseEpoch || record.key !== ownerNeedsAskKey(ask) || ownerNeedsAskKey(record.ask) !== record.key) return null;
      return { key: 'owner-ask-withdrawal:' + record.key, build: buildOwnerNeedsWithdrawal(record) };
    });
  }

  /** Absence is meaningful only after reading the complete authenticated journal. */
  private readOwnerNeedsRecord<T>(lookup: (union: UnionEntry[]) => T | null):
    { available: true; record: T | null } | { available: false } {
    try {
      const union = this.d.journal.loadUnionCompleteReadOnly?.();
      return union ? { available: true, record: lookup(union) } : { available: false };
    } catch {
      // @silent-fallback-ok: the consumer receives explicit unavailability.
      return { available: false };
    }
  }

  private progressSample: {
    at: number;
    values: Map<string, ProjectProgressEvidence & { binding: string }>;
  } | null = null;
  private progressReading = false;
  private lastProgressReadStart: number | null = null;

  private refreshProjectProgress(now: number): void {
    const read = this.d.readProjectProgress;
    if (!read || this.progressReading || (this.lastProgressReadStart !== null && now - this.lastProgressReadStart < 3_600_000)) return;
    this.lastProgressReadStart = now;
    let union: UnionEntry[] | null = null;
    try { union = this.d.journal.loadUnionCompleteReadOnly?.() ?? null; }
    catch { /* Unavailable coverage is displayed as incomplete. */ }
    if (!union) {
      if (this.progressSample) {
        for (const row of this.progressSample.values.values()) row.complete = false;
      }
      return;
    }
    const projects = boundProjects(union);
    this.progressReading = true;
    void read(projects).then((results) => {
      if (!this.safe(() => this.d.holdsLease(), false)) return;
      const values = new Map<string, ProjectProgressEvidence & { binding: string }>();
      for (const project of projects) {
        const result = results.get(project.conversationKey);
        if (result && project.binding.bindingHlc) {
          const binding = hlcKey(project.binding.bindingHlc);
          const previous = this.progressSample?.values.get(project.conversationKey);
          const evidence = [...result.evidence];
          if (previous?.binding === binding) {
            evidence.push(...previous.evidence);
            const moved = Object.entries(result.doneItems ?? {}).some(([id, status]) =>
              status === 'pass' && previous.doneItems?.[id] === 'fail');
            if (moved) evidence.push({ at: new Date(this.d.now()).toISOString(), kind: 'done-item' });
          }
          evidence.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
          values.set(project.conversationKey, { ...result, evidence: evidence.slice(-1), binding });
        }
      }
      this.progressSample = { at: this.d.now(), values };
    }).catch((error: unknown) => {
      this.d.log?.(`[chief-of-staff] could not refresh project progress: ${String(error)}`);
    }).finally(() => { this.progressReading = false; });
  }

  private verifiedProgress(project: BoundProject, union: UnionEntry[], now: number): ProjectProgressStatus {
    const binding = project.binding.bindingHlc;
    const linked = this.progressSample?.values.get(project.conversationKey);
    const sample = linked && binding && linked.binding === hlcKey(binding) ? linked : null;
    const evidence = [...sample?.evidence ?? []];
    for (const check of Object.values(project.binding.ownerChecks ?? {})) evidence.push({ at: check.at, kind: 'done-item' });
    const baseline = typeof project.binding.binding?.confirmedAt === 'string' ? project.binding.binding.confirmedAt : null;
    const checks = union.filter(({ data }) => data.recordType === 'check-event' && data.conversationKey === project.conversationKey &&
      typeof data.at === 'string' && baseline !== null && Date.parse(data.at) >= Date.parse(baseline))
      .map(({ data }) => data).sort((a, b) => String(a.at).localeCompare(String(b.at)));
    const deterministic = project.doneDefinition.filter((item) => item.kind === 'deterministic');
    const passed = new Set<string>();
    const known = new Set<string>();
    for (const check of checks) {
      if (!check.doneItems || typeof check.doneItems !== 'object') continue;
      const done = check.doneItems as Record<string, unknown>;
      for (const { id } of deterministic) {
        if (done[id] === 'fail') known.add(id);
        if (done[id] !== 'pass' || passed.has(id)) continue;
        if (known.has(id)) evidence.push({ at: check.at as string, kind: 'done-item' });
        passed.add(id);
      }
    }
    const currentChecklistReadable = deterministic.every(({ id }) =>
      sample?.doneItems?.[id] === 'pass' || sample?.doneItems?.[id] === 'fail');
    return projectProgressStatus(now, baseline, evidence, sample?.waitingOn ?? [],
      sample ? this.progressSample!.at : null, sample?.complete === true &&
      currentChecklistReadable && !project.binding.pausedBy && this.safe(() => this.d.holdsLease(), false));
  }

  /** A binding's absence is meaningful only in a complete, non-flushing union. */
  bindingPreviewKeys(): ReadonlySet<string> | null {
    const snapshot = this.readOwnerNeedsRecord((union) => new Set(boundProjects(union).map((project) => project.conversationKey)));
    return snapshot.available ? snapshot.record : null;
  }

  /**
   * The Chief of Staff question action (needs-you-owner-source-adapters §6). The route has checked that the caller is a
   * session bound to this project's conversation. Written only here on the lease holder, under its lease epoch; any other
   * machine refuses "not the holder" and never forwards or writes locally.
   */
  async projectQuestion(input: ProjectQuestionInput): Promise<ProjectQuestionResult> {
    if (!this.d.waitCards?.askQuestion) return { ok: false, status: 503, error: 'wait-cards-off' };
    if (!this.checksHere()) return { ok: false, status: 409, error: 'not the holder' };
    // An unreadable epoch is -1, which the wait cards refuse ("not the holder"): never compared equal to itself.
    const epochOf = (): number => { const e = this.safe(() => this.d.leaseEpoch?.() ?? 0, -1); return Number.isSafeInteger(e) && e >= 0 ? e : -1; };
    return this.d.waitCards.askQuestion(input, {
      holds: () => this.checksHere(), epoch: epochOf,
      currentWait: () => this.currentWait(input.conversationKey),
      ...(this.d.waitCardsDurable ? { awaitDurable: this.d.waitCardsDurable } : {}),
    });
  }

  /** The question read for the project's own session (§6): lease holder only, like the action. */
  projectQuestionState(conversationKey: string): { ok: true; state: ReturnType<import('./ChiefOfStaffWaitCards.js').ChiefOfStaffWaitCards['questionState']> } | { ok: false; status: number; error: string } {
    if (!this.d.waitCards?.questionState) return { ok: false, status: 503, error: 'wait-cards-off' };
    if (!this.checksHere()) return { ok: false, status: 409, error: 'not the holder' };
    let wait: CurrentWait;
    try { wait = this.currentWait(conversationKey); } catch { return { ok: false, status: 503, error: 'could-not-check' }; } // @silent-fallback-ok — named refusal; nothing is written
    return { ok: true, state: this.d.waitCards.questionState(conversationKey, wait) };
  }

  /**
   * The project's current wait from a FRESH read of the Chief of Staff records (§6): the record that started it and its
   * kind, by the same rules the wait-card writer and the Chief of Staff read use. Null when the project is not bound, is
   * closed or paused, or its newest check does not wait on the owner. Throws when the
   * records cannot be read (the caller refuses).
   */
  private currentWait(conversationKey: string): CurrentWait {
    // A complete read: "not closed, not paused" must not be inferred from a tail that may miss those records.
    // The complete read that first writes this machine's queued records to disk (so an owner pause or close accepted a
    // moment ago is seen), merged with the live read; folds keep one record per key, the newest. No complete reader, or an
    // incomplete read, refuses.
    const j = this.d.journal;
    const complete = j.loadUnionComplete ? j.loadUnionComplete() : null;
    if (!complete) throw new Error('chief-of-staff records could not be read completely');
    const union = [...complete, ...this.unionFresh()];
    const p = boundProjects(union).find((x) => x.conversationKey === conversationKey);
    if (!p || p.binding.pausedBy) return null;
    const cfg = this.d.config();
    const st = foldProjectCheckState(union, conversationKey, this.stateCfg(cfg, p, conversationKey), new Date(this.d.now()), p.binding);
    if (st.lastVerdict !== 'waiting-on-user') return null;
    const ref = currentWaitRef(union, conversationKey);
    return ref ? { ref, kind: waitKindOf(p.doneDefinition ?? [], st.lastDoneItems, this.waitMeasured(p)) } : null;
  }

  /** A fresh read of the union (no memo): the question action decides on the current records. */
  private unionFresh(): UnionEntry[] { const u = this.d.journal.loadUnion(); this.memo = { at: this.d.now(), union: u }; return u; }

  /**
   * Project Momentum's priority register (spec §2): the owner-confirmed priorities PR 3678 stores in this journal,
   * read only. `available` is false while this build's store doesn't carry that record type (PR 3678 not merged).
   * THROWS when the union is unreadable, so the register can say "couldn't read" rather than "not set".
   */
  priorityRegister(): { available: boolean; priorities: Map<string, PriorityRecord> } {
    const available = (COS_RECORD_TYPES as ReadonlyArray<string>).includes('project-priority');
    return { available, priorities: available ? readPriorities(this.unionMemo() as never) : new Map() };
  }

  /**
   * The confirmed, non-closed bindings from a complete, non-flushing read, or null when that read is
   * unavailable or incomplete (project-roster-shadow-inventory spec). Unlike projectsSummary(), which
   * reads the stream's tail and answers [] on failure, a null here can never be mistaken for an empty roster.
   */
  rosterBindingsComplete(): Array<{ conversationKey: string; initiativeId: string | null; bindingHlc: unknown; goal: string; title: string }> | null {
    // Bracket the fold with the journal's source version: a write waiting to become durable makes the
    // version null, and a stream that changes during the fold makes the two versions differ. Either way
    // the answer is unavailable, never a roster missing the newest binding. The fold is cached per version.
    const versionOf = this.d.journal.creationSourceVersion;
    // Without a version hook a fold cannot be proven current, so the roster is unavailable rather than unversioned.
    if (typeof versionOf !== 'function') return null;
    let before: string | null = null;
    try { before = versionOf.call(this.d.journal); } catch { before = null; }
    if (before === null) return null;
    // Each caller gets its own row objects, so one caller changing a row can never change the cached fold.
    if (this.rosterCache && this.rosterCache.version === before) return this.rosterCache.rows.map((r) => structuredClone(r));
    const snapshot = this.readOwnerNeedsRecord((union) => boundProjects(union).map((p) => ({
      conversationKey: p.conversationKey,
      initiativeId: typeof p.initiativeId === 'string' ? p.initiativeId : null,
      bindingHlc: p.binding.bindingHlc ?? null,
      goal: p.goal,
      title: this.label(p),
    })));
    if (!snapshot.available) return null;
    const rows = snapshot.record ?? [];
    let after: string | null = null;
    try { after = versionOf.call(this.d.journal); } catch { after = null; }
    if (after === null || after !== before) return null;
    this.rosterCache = { version: before, rows };
    return rows.map((r) => structuredClone(r));
  }
  private rosterCache: { version: string; rows: Array<{ conversationKey: string; initiativeId: string | null; bindingHlc: unknown; goal: string; title: string }> } | null = null;

  // Keyed by the union OBJECT, not the read promise: the journal makes a new promise per poll but hands back the
  // same union while nothing changed, and a promise key re-folded every project on the main thread on every poll.
  private readonly dashboardProjections = new WeakMap<
    ChiefOfStaffDashboardUnion,
    { at: number; value: Omit<LoopHealth, 'projects'> & { unknownLifecycleEvents: Record<string, number>; projects: ProjectSummaryRow[]; coverageComplete: boolean } }
  >();

  async dashboardSnapshot() {
    if (!this.d.journal.readDashboard) throw new Error('Chief of Staff dashboard reader is unavailable');
    const union = await this.d.journal.readDashboard();
    const at = this.d.now();
    const existing = this.dashboardProjections.get(union);
    // 10 s limit: the projection also reads the clock, loop health, config and the progress sample, which
    // would otherwise stay frozen for as long as the journal is unchanged. abs(): a clock set back must not extend it.
    if (existing && Math.abs(at - existing.at) < 10_000) return existing.value;
    const { complete, recent, momentumProjects, momentumObservations } = union;
    const enrolled = new Set(momentumProjects);
    const pacing = this.safe(() => this.d.dashboardMomentumPacing?.() ?? null, 'unknown' as const);
    const machines = pacing ? this.safe(() => this.d.dashboardMachines?.(), undefined) : undefined;
    const unfolded = new Set(union.unfoldedProjects);
    // The gate reads local evidence and the complete binding. The worker already read both.
    const local = complete && union.localCount !== undefined
      ? union.localCount === complete.length ? complete : complete.slice(0, union.localCount)
      : null;
    const value = {
      ...this.statusFrom(() => recent),
      projects: this.summarizeProjects(complete ?? recent, (key) => {
        if (pacing === 'unknown' || (!momentumProjects && (pacing || union.localCount !== undefined))) return 'unknown';
        if (!enrolled.has(key)) return pacing ? unenrolledPacing(machines, this.d.machineId, unfolded.has(key)) : null;
        const seen = momentumObservations?.[key];
        // Keep the replicated observation for the parked status even on a machine that cannot state the local gate time.
        if (!pacing) return 'unknown';
        if (!seen) return pacing;
        const aged = seen.state === 'stalled' && at - seen.at > FRESH_FOR_WAKE_MS;
        return { ...pacing, observation: aged ? { at: seen.at, state: 'other', reason: seen.reason } : seen };
      }, undefined, local),
      coverageComplete: complete !== null,
      checkInHours: this.d.config().operatorLeaseHours,
    };
    this.dashboardProjections.set(union, { at, value });
    return value;
  }

  /** §5: one row per bound project (no evidence text; titles are the owner's). With `only`, that project's row alone:
   *  each row reads Project Momentum's whole journal, so a question about one project must not build them all. */
  projectsSummary(only?: string): ProjectSummaryRow[] {
    try { return this.summarizeProjects(this.d.journal.loadUnion(), this.pacingOnce(), only); }
    catch { /* @silent-fallback-ok: an unreadable legacy union shows no projects. */ return []; }
  }

  /** Coverage can assert a missing binding only after the complete journal was read. */
  projectsSummaryComplete(): ProjectSummaryRow[] | null {
    try {
      const union = this.d.journal.loadUnionCompleteReadOnly?.();
      return union ? this.summarizeProjects(union, this.pacingOnce()) : null;
    } catch { /* @silent-fallback-ok: the coverage view reports unavailable. */ return null; }
  }

  private confirmationDone(p: BoundProject, ref: string | null): boolean {
    const binding = p.binding.bindingHlc;
    // An unreadable board leaves the independent reminder visible.
    return !!ref && !!binding && this.safe(() => this.d.waitCards?.confirmedDone?.(p.conversationKey, ref, binding) === true, false);
  }

  private summarizeProjects(union: UnionEntry[], pacing = (key: string) => this.momentumEnrollment(key), only?: string, local?: UnionEntry[] | null): ProjectSummaryRow[] {
    const cfg = this.d.config(); const now = new Date(this.d.now());
    // Folded once for all projects: per project it cost two whole-union passes on the server's main thread.
    const shared = projectCheckFolds(union);
    const own = local && local !== union ? projectCheckFolds(local) : shared;
    const inspected = new Set(local === union ? union.filter(e => e.data.recordType === 'project-inspection').map(e => e.data.conversationKey) : []);
    return boundProjects(union).filter((p) => only === undefined || p.conversationKey === only).map((p) => {
      const enrollment = pacing(p.conversationKey);
      const config = this.stateCfg(cfg, p, p.conversationKey, enrollment);
      const st = foldProjectCheckState(union, p.conversationKey, { ...config, includeInspections: true }, now, p.binding, shared);
      // Inspections remain visible on the page but never influence the gate.
      const unknownTime = local !== undefined && (typeof enrollment === 'string' ||
        (enrollment !== null && (!local || !enrollment.observation || !this.safe(() => this.d.momentumOwnedLocally?.(p.conversationKey), false))));
      // The check deadline follows tick(): inspections count toward check cadence.
      // Wake permission still uses only the action evidence, without inspections.
      const checkTiming = unknownTime ? null : local && local !== union
        ? foldProjectCheckState(local, p.conversationKey, { ...config, includeInspections: true }, now, p.binding, own) : st;
      const timing = unknownTime ? null
        : local && enrollment && (local !== union || inspected.has(p.conversationKey)) ? foldProjectCheckState(local, p.conversationKey, config, now, p.binding, own) : st;
      const waiting = st.lastVerdict === 'waiting-on-user';
      const waitKind = waiting ? waitKindOf(p.doneDefinition ?? [], st.lastDoneItems, this.waitMeasured(p)) : null;
      const ref = waiting ? this.safe(() => currentWaitRef(union, p.conversationKey), null) : null;
      const done = waitKind === 'confirm' && this.confirmationDone(p, ref);
      const state = projectState({ lastVerdict: st.lastVerdict, parked: st.parked, pausedBy: p.binding.pausedBy });
      const measured = state === 'moving' && p.binding.measureEvents?.length
        ? this.measuredFor(p, p.doneDefinition.every(i => i.kind !== 'deterministic' || st.lastDoneItems?.[i.id] === 'pass'), now.getTime())
        : null;
      const onlyMeasuringLeft = p.doneDefinition.every(i => st.lastDoneItems?.[i.id] === 'pass'
        || (measured?.items.find(m => m.itemId === i.id)?.state ?? 'owner-decision') !== 'owner-decision');
      const wait = state === 'moving' ? projectWaitWords(activeAgentWait(p.binding, now.getTime()), st.lastWaitFacet,
        measured?.items, onlyMeasuringLeft, now.getTime(), this.d.timeZone) : null;
      const progress = this.verifiedProgress(p, union, now.getTime());
      const progressWords = state === 'paused' || state === 'done' ? null
        : st.lastUnreadAt ? 'The last check could not read the evidence.'
        : progress.lastProgressAt || !st.lastCheckAt || st.lastProgressAt === st.lastCheckAt ? null
        : progress.progressCheckedAt && !progress.progressEvidenceComplete ? 'The progress evidence is incomplete.'
        : 'No progress has been verified.';
      const complete = measured?.rule === 'complete';
      const stateWords = wait?.words ?? (complete ? 'Complete by measurement · Open'
        : state === 'moving' && st.lastUnreadAt ? PROJECT_STATE_WORDS.unknown : PROJECT_STATE_WORDS[state]);
      const activity = wait ? (wait.ours ? 'waiting' as const : null) : state === 'moving' && !complete && !st.lastUnreadAt ? 'moving' as const : null;
      return { conversationKey: p.conversationKey, goal: p.goal, title: this.label(p), lastVerdict: st.lastVerdict, lastCheckAt: st.lastCheckAt, nextCheckAt: checkTiming?.nextCheckAt ?? null, restartsWithoutProgress: st.restartsWithoutProgress, parked: st.parked, breakerTripped: st.breakerTripped, timing: timing ? 'known' as const : 'not-known' as const, nextActionAllowedAt: timing?.nextActionAllowedAt ?? null, pausedBy: p.binding.pausedBy ?? null, ...progress,
        stateWords, activity, progressWords,
        ...(waitKind ? { waitKind } : {}), ...(ref ? { waitEpisode: waitEpisodeId(ref) } : {}),
        ...(done ? { waitDone: true as const } : {}) };
    }).sort((a, b) => Number(a.activity === 'waiting') - Number(b.activity === 'waiting'));
  }

  /**
   * Work front doors stage 2a: every bound project with its done list and where each item stands, from ONE
   * union read (projectDetail reads the union per project). Null when the union is unreadable, so a caller
   * can say "could not check" instead of showing no projects.
   */
  projectsOverview(): ProjectOverviewRow[] | null {
    let union: UnionEntry[] = [];
    try { union = this.d.journal.loadUnion(); } catch { /* @silent-fallback-ok: null tells the caller the projects could not be read; the loop health shows lastError */ return null; }
    const cfg = this.d.config(); const now = new Date(this.d.now());
    // The newest check note per project (one pass), so a project with no verdict can say why.
    const notes = new Map<string, { at: string; note: string; verdict: string }>();
    // A check that could not be made explains itself only while it is the newest one.
    const unreadNotes: typeof notes = new Map();
    // Every check per project (the same pass), for when its evidence last changed and whether the newest one could read it.
    const checksBy = new Map<string, Array<{ at: string; hash: string; note: string }>>();
    for (const e of union) {
      const d = e.data as { recordType?: unknown; conversationKey?: unknown; at?: unknown; note?: unknown };
      const finding = d.recordType === 'check-event' || d.recordType === 'project-inspection';
      if (finding && typeof d.conversationKey === 'string' && typeof d.at === 'string') {
        const list = checksBy.get(d.conversationKey) ?? checksBy.set(d.conversationKey, []).get(d.conversationKey)!;
        list.push({ at: d.at, hash: String((e.data as { evidenceHash?: unknown }).evidenceHash ?? ''), note: typeof d.note === 'string' ? d.note : '' });
      }
      if (!finding || typeof d.conversationKey !== 'string' || typeof d.note !== 'string' || !d.note) continue;
      // A carried-forward check says only "no new evidence"; the newest note that says something explains more.
      if (/^\s*no new evidence\s*$/i.test(d.note)) continue;
      const into = isUnreadCheck(e.data) ? unreadNotes : notes;
      const at = String(d.at ?? ''); const prev = into.get(d.conversationKey);
      if (!prev || at > prev.at) into.set(d.conversationKey, { at, note: d.note, verdict: d.recordType === 'project-inspection' && e.data.verdict === 'waiting-on-user' ? 'unknown' : String(e.data.verdict ?? '') });
    }
    const shared = projectCheckFolds(union); // once for all projects, as in summarizeProjects
    const pacing = this.pacingOnce();
    return boundProjects(union).map((p) => {
      const cadenceHours = Math.max(cfg.minCadenceHours, p.checkCadenceHours || cfg.defaultCadenceHours);
      const ev = evidenceChange(checksBy.get(p.conversationKey) ?? []);
      const may = mayRestart(p.binding, cfg.restartProjects);
      const messageAt = this.safe(() => this.d.lastMessageAt?.(p.conversationKey) ?? null, null);
      // The same per-project jitter tick() uses, so the shown next check is the real one (work-door-project-rows §3.1.4).
      const st = foldProjectCheckState(union, p.conversationKey, { ...this.stateCfg(cfg, p, p.conversationKey, pacing(p.conversationKey)), includeInspections: true }, now, p.binding, shared);
      const report = (ev.newestUnreadable && !st.lastInspection ? unreadNotes.get(p.conversationKey) : undefined) ?? notes.get(p.conversationKey) ?? null;
      const done = (Array.isArray(p.doneDefinition) ? p.doneDefinition : []).map((d: { id?: unknown; text?: unknown; kind?: unknown; certify?: unknown }) => ({ id: String(d.id ?? ''), text: String(d.text ?? ''), kind: d.kind === 'judgment' ? 'judgment' as const : 'deterministic' as const, ...(d.kind === 'judgment' ? { certify: d.certify === 'agent-may-certify' ? 'agent-may-certify' as const : 'owner-confirms' as const } : {}) })).filter((d) => d.id && d.text);
      return {
        conversationKey: p.conversationKey, title: this.label(p), goal: p.goal, lastVerdict: st.lastVerdict, lastCheckAt: st.lastCheckAt, parked: may && st.parked, doneDefinition: done, doneItems: st.lastDoneItems,
        pausedBy: ownerPause(p.binding as unknown as Record<string, unknown>) ?? ownerPause(p.binding.binding), lastNote: report?.note ?? null,
        nextCheckAt: st.nextCheckAt, breakerTripped: may && st.breakerTripped, restartsWithoutProgress: st.restartsWithoutProgress,
        ownerChecks: { ...(p.binding.ownerChecks ?? {}) }, bindingRef: this.closeRef(p), ...this.measuredRow(p),
        // A queued "Ask for an update" newer (by HLC) than the last check (work-door-project-rows §3.1.4).
        checkRequested: p.binding.lastCheckRequestHlc !== null && (!st.lastCheckHlc || compareHlc(p.binding.lastCheckRequestHlc, st.lastCheckHlc) > 0),
        lastReport: report,
        ...(messageAt ? { lastMessageAt: messageAt } : {}),
        lastProgressAt: st.lastProgressAt, lastEvidenceChangeAt: ev.lastChangeAt, lastCheckUnreadable: ev.newestUnreadable, cadenceHours,
        lastWaitFacet: st.lastWaitFacet,
        ...(activeAgentWait(p.binding, now.getTime()) ? { agentWait: p.binding.agentWait! } : {}),
      };
    });
  }

  /** §2.6: the designated items as the Projects page shows them, delivered notice or not. Nothing when none is designated. */
  private measuredRow(p: BoundProject): Pick<ProjectOverviewRow, 'measured'> {
    if (!(p.binding.measureEvents ?? []).length) return {};
    const items = this.measuredFor(p, true, this.d.now()).items.filter((i) => i.designation);
    if (!items.length) return {};
    return { measured: items.map((i) => ({
      id: i.itemId, state: i.state, moved: i.moved, condition: i.designation!.condition, why: i.designation!.why, deadline: i.deadline,
      report: i.report ? { met: i.report.itemState === 'met', evidence: i.report.evidence, at: i.report.at } : null,
      designatedAt: i.designation!.at, designatedBy: i.designation!.session, reviewedIn: i.designation!.reviewerConversation, noticeDelivered: i.designation!.noticeDelivered,
      restore: this.restoreAction(p.conversationKey, i.itemId, i.designation!.id),
    })) };
  }

  /** §5: one project with its cited evidence ids and intent history (owner-only route). */
  projectDetail(conversationKey: string): Record<string, unknown> | null {
    let union: UnionEntry[] = [];
    try { union = this.d.journal.loadUnion(); } catch { /* @silent-fallback-ok: unreadable ⇒ not found; health shows lastError */ return null; }
    const p = boundProjects(union).find((x) => x.conversationKey === conversationKey);
    if (!p) return null;
    const cfg = this.d.config();
    const st = foldProjectCheckState(union, conversationKey, { ...this.stateCfg(cfg, p, conversationKey), includeInspections: true }, new Date(this.d.now()), p.binding);
    const checks = union.filter((e) => (e.data.recordType === 'check-event' || e.data.recordType === 'project-inspection') && e.data.conversationKey === conversationKey).map((e) => ({ at: e.data.at, verdict: e.data.verdict, evidenceIds: e.data.evidenceIds, progressSeen: e.data.progressSeen, note: e.data.note })).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 50);
    const intents = [...foldIntentState(union).values()].filter((s) => s.conversationKey === conversationKey).map((s) => ({ intentKey: s.intentKey, action: s.action, state: s.state, runId: s.runId, open: s.open }));
    return { conversationKey, goal: p.goal, doneDefinition: p.doneDefinition, linked: p.linked, checkCadenceHours: p.checkCadenceHours, state: st, pausedBy: p.binding.pausedBy ?? null, checks, intents,
      measured: this.measuredFor(p, p.doneDefinition.filter((i) => i.kind === 'deterministic').every((i) => st.lastDoneItems?.[i.id] === 'pass'), this.d.now()) };
  }

  /** The Chief of Staff root conversation key, or null when unknown. */
  rootKey(): string | null { return this.safe(() => this.d.rootConversationKey?.() ?? null, null); }

  /** cos-measured-done-items: the measured view, with the loop's receipt verifier and the root conversation. */
  measuredFor(p: BoundProject, deterministicPass: boolean, now: number): MeasuredProject {
    const root = this.safe(() => this.d.rootConversationKey?.() ?? null, null);
    return measuredView(p, { root, verifier: { noticeReceipt: (n: Record<string, unknown>, id: string) => this.safe(() => this.verifyNotice(p, root, n, id), false) }, deterministicPass, now });
  }

  /** The restore action a notice for this designation must carry, or null without a secret or link (§2.3). */
  restoreAction(conversationKey: string, itemId: string, assignmentId: string): string | null {
    const secret = this.safe(() => this.d.restoreSecret?.() ?? null, null);
    if (!secret || !this.d.restoreLink) return null;
    return this.safe(() => this.d.restoreLink!(conversationKey, itemId, restoreToken(secret, conversationKey, assignmentId)), null);
  }

  /** Check B, re-run on every fold: the receipt behind a `delivered: true` notice, and its restore action works. */
  private verifyNotice(p: BoundProject, root: string | null, notice: Record<string, unknown>, assignmentId: string): boolean {
    if (!root || !this.d.noticeReceipt || typeof notice.messageRef !== 'string' || typeof notice.itemId !== 'string') return false;
    const item = p.doneDefinition.find((i) => i.id === notice.itemId);
    const desig = (p.binding.measureEvents ?? []).find((ev) => ev.data.event === 'item-measured' && hlcId(ev.hlc) === assignmentId);
    const action = this.restoreAction(p.conversationKey, String(notice.itemId), assignmentId);
    if (!item || !desig || !action) return false;
    if (!this.restoreCheck(p.conversationKey, String(notice.itemId), action.split('/').pop()!.split('=').pop()!, assignmentId)) return false;
    // Bound to the exact restore action: a changed link or secret makes a new key, so the receipt is read again and
    // must carry the new action, which the delivered text does not; the item then shows to the owner (no re-send).
    const cacheKey = JSON.stringify([p.conversationKey, assignmentId, notice.messageRef, root, action]);
    // A matched receipt never stops being true (Telegram does not un-accept a message), so a match is remembered for
    // this process; a restart or a new lease holder reads the log again.
    if (this.receiptOk.has(cacheKey)) return true;
    // The search anchor is the earliest of the designation and the ORIGINAL send record (never the confirmation
    // record's own time), so a confirmation written late still finds the row after a restart.
    const sentAts = (p.binding.measureEvents ?? []).filter((ev) => ev.data.event === 'move-notice' && ev.data.assignmentId === assignmentId && ev.data.messageRef === notice.messageRef)
      .map((ev) => Date.parse(String(ev.data.at ?? ''))).filter((t) => Number.isFinite(t));
    // The designation is recorded before its notice is sent, so its time is a safe lower bound too.
    const dAt = Date.parse(String(desig.data.at ?? ''));
    if (Number.isFinite(dAt)) sentAts.push(dAt);
    const at = sentAts.length ? new Date(Math.min(...sentAts) - 10 * 60_000).toISOString() : undefined;
    const ok = receiptMatches(this.d.noticeReceipt(notice.messageRef, at), { messageRef: notice.messageRef, root, restoreAction: action });
    if (ok) this.receiptOk.add(cacheKey);
    return ok;
  }

  /** The restore route's check-only form (§2.3 check B): the token is this designation's stable one. */
  restoreCheck(conversationKey: string, itemId: string, token: string, assignmentId: string): boolean {
    const secret = this.safe(() => this.d.restoreSecret?.() ?? null, null);
    if (!secret || !/^[0-9a-f]{32}$/.test(token)) return false;
    const want = restoreToken(secret, conversationKey, assignmentId);
    return want.length === token.length && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(token)) && !!itemId;
  }

  /** The check-only restore form: the token is the stable one for some designation of this item (§2.3). */
  restoreCheckFor(conversationKey: string, itemId: string, token: string): boolean {
    if (!/^[0-9a-f]{32}$/.test(token)) return false;
    let union: UnionEntry[];
    try { union = this.unionMemo(); } catch { return false; } // @silent-fallback-ok — unreadable ⇒ the check fails (no restore written)
    // Index only journal entries. The index expires with this snapshot, including on local writes.
    const projects = this.memo!.restoreProjects ??= new Map(boundProjects(union).map(p => [p.conversationKey, p]));
    const p = projects.get(conversationKey);
    return !!p && this.matchesRestore(p, itemId, token);
  }

  private matchesRestore(p: BoundProject, itemId: string, token: string): boolean {
    return (p.binding.measureEvents ?? []).some((ev) => ev.data.event === 'item-measured' && ev.data.itemId === itemId && this.restoreCheck(p.conversationKey, itemId, token, hlcId(ev.hlc)));
  }

  private receiptOk = new Set<string>();
  private measureLocks = new Map<string, Promise<unknown>>();
  /** One designation at a time per project conversation, so the review-spend check and the append are one step (§2.3). */
  private withMeasureLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.measureLocks.get(key) ?? Promise.resolve();
    const run = prev.then(fn, fn);
    this.measureLocks.set(key, run.catch(() => undefined));
    return run;
  }

  private async writeMeasure(ck: string, event: MeasureRecordEvent | typeof AGENT_WAIT_EVENT, bindingHlc: HlcTimestamp, fields: Record<string, unknown>): Promise<string | null> {
    const requestId = crypto.randomUUID();
    const r = this.d.journal.emit(`lifecycle:${ck}:${this.d.now()}`, buildMeasureEvent(ck, event, bindingHlc, { ...fields, requestId }));
    if (!(await this.durable(r))) return null;
    this.memo = null;
    let union: UnionEntry[] = [];
    try { union = this.d.journal.loadUnion(); } catch { return null; } // @silent-fallback-ok — written but key unreadable: the caller re-reads
    const e = union.find((x) => x.data.event === event && x.data.requestId === requestId);
    const h = e?.data.hlc as HlcTimestamp | undefined;
    return h && typeof h === 'object' ? hlcId(h) : null;
  }

  /** The project and one of its judged items, or a named refusal. */
  private measureTarget(ck: string, itemId: string, anyMachine = false): { ok: true; p: BoundProject; item: { id: string; text: string; kind: string }; checkRef: string } | { ok: false; status: number; error: string } {
    if (anyMachine ? !this.safe(() => this.d.enabled(), false) : !this.checksHere()) return { ok: false, status: 409, error: 'not the holder' };
    this.memo = null;
    let union: UnionEntry[];
    try { union = this.d.journal.loadUnion(); } catch { return { ok: false, status: 503, error: 'could-not-check' }; } // @silent-fallback-ok — named refusal; nothing is written
    const p = boundProjects(union).find((x) => x.conversationKey === ck);
    if (!p || !p.binding.bindingHlc) return { ok: false, status: 404, error: 'no-project' };
    if (p.binding.closed) return { ok: false, status: 409, error: 'done' };
    const item = p.doneDefinition.find((i) => i.id === itemId);
    if (!item) return { ok: false, status: 404, error: 'no-item' };
    if (p.doneDefinition.filter((i) => i.id === itemId).length > 1) return { ok: false, status: 409, error: 'duplicate-item-id' };
    return { ok: true, p, item, checkRef: doneItemCheckRef(p.goal, item.id, item.text) };
  }

  /**
   * Ends a park, which is this program's own hold: asked with a reason by the project's own session or the Chief's (the
   * route has checked which), or by the server when the project's session kept an order or reported. Any machine may write
   * it. The owner's pause is another record: it is refused here and nothing in this event could lift it.
   */
  async agentUnpark(input: { conversationKey: string; by: typeof PROJECT_SESSION_WRITER | typeof CHIEF_SESSION_WRITER; reason: unknown }): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
    const reason = typeof input.reason === 'string' ? input.reason.replace(/\s+/g, ' ').trim() : '';
    if (!reason || reason.length > UNPARK_REASON_MAX) return { ok: false, status: 400, error: `reason is required (1-${UNPARK_REASON_MAX} characters)` };
    if (!this.safe(() => this.d.enabled(), false)) return { ok: false, status: 503, error: 'chief-of-staff-off' };
    this.memo = null;
    let union: UnionEntry[];
    try { union = this.unionMemo(); } catch { return { ok: false, status: 503, error: 'could-not-check' }; } // @silent-fallback-ok — named refusal; nothing is written
    const p = boundProjects(union).find((x) => x.conversationKey === input.conversationKey);
    if (!p || !p.binding.bindingHlc) return { ok: false, status: 404, error: 'no-project' };
    if (p.binding.closed) return { ok: false, status: 409, error: 'done' };
    if (p.binding.pausedBy) return { ok: false, status: 409, error: 'paused' };
    const now = this.d.now();
    if (!foldProjectCheckState(union, p.conversationKey, this.stateCfg(this.d.config(), p, p.conversationKey), new Date(now), p.binding).parked) return { ok: false, status: 409, error: 'not-parked' };
    const r = this.d.journal.emit(`lifecycle:${p.conversationKey}:${now}`, buildMeasureEvent(p.conversationKey, 'agent-unpark', p.binding.bindingHlc, { by: input.by, at: new Date(now).toISOString(), reason }));
    if (!(await this.durable(r))) return { ok: false, status: 503, error: 'write-failed' };
    this.memo = null;
    this.dirty.add(p.conversationKey);
    return { ok: true };
  }

  /** The item's newest owner restore key, or 'none' (§2.3). */
  private restoreKeyOf(p: BoundProject, itemId: string, checkRef: string): string {
    let k = 'none';
    for (const ev of [...(p.binding.measureEvents ?? [])].sort((a, b) => compareHlc(a.hlc, b.hlc))) {
      if (ev.data.event === 'item-owner-decision' && ev.data.by === 'owner-tap' && ev.data.itemId === itemId && ev.data.checkRef === checkRef) k = hlcId(ev.hlc);
    }
    return k;
  }

  /**
   * §2.1 "record the review": a session in a conversation other than the root and the project's (the route stamps
   * `reviewerConversation` from the token's place binding) records agree or dissent on one proposed designation.
   */
  async measureReview(input: { conversationKey: string; itemId: string; checkRef?: unknown; verdict: unknown; condition: unknown; restoreKey: unknown; note?: unknown; reviewerConversation: string; session: string }): Promise<{ ok: true; reviewKey: string } | { ok: false; status: number; error: string }> {
    if (input.verdict !== 'agree' && input.verdict !== 'dissent') return { ok: false, status: 400, error: 'verdict must be agree or dissent' };
    if (typeof input.condition !== 'string' || !input.condition.trim() || input.condition.length > MEASURE_TEXT_MAX) return { ok: false, status: 400, error: 'condition is required' };
    if (typeof input.restoreKey !== 'string' || !input.restoreKey) return { ok: false, status: 400, error: 'restoreKey is required' };
    const root = this.safe(() => this.d.rootConversationKey?.() ?? null, null);
    if (!root) return { ok: false, status: 503, error: 'no-root' };
    if (input.reviewerConversation === root || input.reviewerConversation === input.conversationKey) return { ok: false, status: 403, error: 'review-not-distinct' };
    const t = this.measureTarget(input.conversationKey, input.itemId);
    if (!t.ok) return t;
    if (t.item.kind !== 'judgment') return { ok: false, status: 409, error: 'not-a-judged-item' };
    if (input.verdict === 'agree' && input.checkRef !== t.checkRef) return { ok: false, status: 409, error: 'item-changed' };
    const key = await this.writeMeasure(input.conversationKey, 'measure-review', t.p.binding.bindingHlc!, {
      by: REVIEW_WRITER, at: new Date(this.d.now()).toISOString(), itemId: t.item.id, checkRef: t.checkRef, conditionHash: conditionHash(input.condition),
      restoreKey: input.restoreKey, verdict: input.verdict, reviewerConversation: input.reviewerConversation, session: input.session,
      ...(typeof input.note === 'string' && input.note.trim() ? { note: input.note.slice(0, MEASURE_TEXT_MAX) } : {}),
    });
    return key ? { ok: true, reviewKey: key } : { ok: false, status: 503, error: 'write-failed' };
  }

  /**
   * §2.1 protective classification: a session in a conversation other than the root and the project's records one item
   * as technical, personal or ambiguous, with a reason. Personal or ambiguous blocks the item for good on its checkRef.
   */
  async classifyItem(input: { conversationKey: string; itemId: string; checkRef?: unknown; classification: unknown; reason: unknown; reviewerConversation: string; session: string }): Promise<{ ok: true; key: string } | { ok: false; status: number; error: string }> {
    if (input.classification !== 'technical' && input.classification !== 'personal' && input.classification !== 'ambiguous') return { ok: false, status: 400, error: 'classification must be technical, personal or ambiguous' };
    if (typeof input.reason !== 'string' || !input.reason.trim() || input.reason.length > MEASURE_TEXT_MAX) return { ok: false, status: 400, error: 'reason is required' };
    const root = this.safe(() => this.d.rootConversationKey?.() ?? null, null);
    if (!root) return { ok: false, status: 503, error: 'no-root' };
    if (input.reviewerConversation === root || input.reviewerConversation === input.conversationKey) return { ok: false, status: 403, error: 'review-not-distinct' };
    // The classification, the review and the designation of a project are written on the lease holder only, one at a
    // time, so no designation is accepted while a block for the same project is being written.
    return this.withMeasureLock(input.conversationKey, async () => {
    const t = this.measureTarget(input.conversationKey, input.itemId);
    if (!t.ok) return t;
    if (t.item.kind !== 'judgment') return { ok: false as const, status: 409, error: 'not-a-judged-item' };
    // A personal or ambiguous classification only protects, so it is accepted for the current item whatever the
    // reviewer read; a technical one must name the checkRef the reviewer read, so an edit in between is never cleared.
    if (input.classification === 'technical' && input.checkRef !== t.checkRef) return { ok: false as const, status: 409, error: 'item-changed' };
    const key = await this.writeMeasure(input.conversationKey, 'item-classification', t.p.binding.bindingHlc!, {
      by: REVIEW_WRITER, at: new Date(this.d.now()).toISOString(), itemId: t.item.id, checkRef: t.checkRef, classification: input.classification,
      reason: (input.reason as string).trim(), reviewerConversation: input.reviewerConversation, session: input.session,
    });
    return key ? { ok: true as const, key } : { ok: false as const, status: 503, error: 'write-failed' };
    });
  }

  /**
   * §2.1 "designate": the Chief's session (the route has checked its binding names the root) moves one judged item to
   * agents, citing one agreeing review (check A), the restore key it saw, a condition and dates. The item leaves the
   * owner's view only after the notice for this designation is delivered and verified (check B).
   */
  async designate(input: { conversationKey: string; itemId: string; condition: unknown; why: unknown; firstReportBy?: unknown; expectedBy?: unknown; reviewKey: unknown; restoreKey: unknown; session: string }): Promise<{ ok: true; assignmentId: string; retry: boolean } | { ok: false; status: number; error: string }> {
    const condition = typeof input.condition === 'string' ? input.condition.trim() : '';
    const why = typeof input.why === 'string' ? input.why.trim() : '';
    if (!condition || condition.length > MEASURE_TEXT_MAX || !why || why.length > MEASURE_TEXT_MAX) return { ok: false, status: 400, error: 'condition and why are required' };
    if (typeof input.reviewKey !== 'string' || !input.reviewKey) return { ok: false, status: 400, error: 'review-not-found' };
    if (typeof input.restoreKey !== 'string' || !input.restoreKey) return { ok: false, status: 400, error: 'restoreKey is required' };
    for (const d of [input.firstReportBy, input.expectedBy]) if (d !== undefined && (typeof d !== 'string' || !Number.isFinite(Date.parse(d)))) return { ok: false, status: 400, error: 'dates must be ISO' };
    return this.withMeasureLock(input.conversationKey, async () => {
      const t = this.measureTarget(input.conversationKey, input.itemId);
      if (!t.ok) return t;
      const { p, item, checkRef } = t;
      if (item.kind !== 'judgment') return { ok: false as const, status: 409, error: 'not-a-judged-item' };
      // §2.1: a personal decision is never moved; the owner's marks are deterministic and win over any review.
      const def = p.doneDefinition.find((i) => i.id === item.id) as Record<string, unknown> | undefined;
      if (def?.personal === true || (p.binding.binding as Record<string, unknown> | undefined)?.personal === true) return { ok: false as const, status: 409, error: 'personal-judgment' };
      const root = this.safe(() => this.d.rootConversationKey?.() ?? null, null);
      if (!root) return { ok: false as const, status: 503, error: 'no-root' };
      const evs = [...(p.binding.measureEvents ?? [])].sort((a, b) => compareHlc(a.hlc, b.hlc));
      // Protection by default (Chief ac12a2ef): a personal or ambiguous record blocks for good on this checkRef; with no
      // technical record the item is unclassified and stays the owner's.
      const cls = classificationOf(evs.filter((ev) => ev.data.itemId === item.id && ev.data.checkRef === checkRef).map((ev) => ev.data), { rootConversationKey: root, projectConversationKey: p.conversationKey, bindingHlc: p.binding.bindingHlc! });
      if (cls === 'blocked') return { ok: false as const, status: 409, error: 'personal-judgment' };
      if (cls !== 'technical') return { ok: false as const, status: 409, error: 'not-classified-technical' };
      const designations = evs.filter((ev) => ev.data.event === 'item-measured');
      const spent = designations.find((ev) => ev.data.reviewKey === input.reviewKey);
      // Retry identity: the whole normalized payload, with omitted dates resolved against the stored designation's time.
      if (spent) {
        const d = spent.data; const base = Date.parse(String(d.at ?? ''));
        const first = input.firstReportBy ?? new Date(base + DEFAULT_FIRST_REPORT_MS).toISOString();
        const expected = input.expectedBy ?? new Date(base + DEFAULT_EXPECTED_MS).toISOString();
        const same = d.itemId === item.id && d.checkRef === checkRef && d.condition === condition && d.why === why && d.firstReportBy === first
          && d.expectedBy === expected && d.restoreKey === input.restoreKey && d.session === input.session;
        return same ? { ok: true as const, assignmentId: hlcId(spent.hlc), retry: true } : { ok: false as const, status: 409, error: 'review-spent' };
      }
      if (input.restoreKey !== this.restoreKeyOf(p, item.id, checkRef)) return { ok: false as const, status: 409, error: 'review-mismatch' };
      const review = evs.find((ev) => ev.data.event === 'measure-review' && hlcId(ev.hlc) === input.reviewKey && compareHlc((ev.data.bindingHlc as HlcTimestamp), p.binding.bindingHlc!) === 0);
      if (!review) return { ok: false as const, status: 409, error: 'review-not-found' };
      const draft = { itemId: item.id, checkRef, condition, restoreKey: input.restoreKey };
      if (!reviewMatches(review.data, draft, { rootConversationKey: root, projectConversationKey: p.conversationKey })) return { ok: false as const, status: 409, error: 'review-mismatch' };
      const now = this.d.now();
      const firstReportBy = (input.firstReportBy as string | undefined) ?? new Date(now + DEFAULT_FIRST_REPORT_MS).toISOString();
      const expectedBy = (input.expectedBy as string | undefined) ?? new Date(now + DEFAULT_EXPECTED_MS).toISOString();
      if (Date.parse(firstReportBy) > Date.parse(expectedBy)) return { ok: false as const, status: 400, error: 'firstReportBy is after expectedBy' };
      const id = await this.writeMeasure(p.conversationKey, 'item-measured', p.binding.bindingHlc!, {
        by: CHIEF_SESSION_WRITER, at: new Date(now).toISOString(), itemId: item.id, checkRef, condition, why, firstReportBy, expectedBy,
        reviewKey: input.reviewKey, restoreKey: input.restoreKey, session: input.session,
      });
      if (!id) return { ok: false as const, status: 503, error: 'write-failed' };
      this.dirty.add(p.conversationKey);
      return { ok: true as const, assignmentId: id, retry: false };
    });
  }

  /**
   * "Waiting on us until": the Chief's session (the route has checked its binding names the root) records that the agents
   * must finish something before the owner can judge this item, or ends such an entry early (`until: null`). Refused when
   * the owner has anything to decide today: a check that does not pass, another open item, or an item already checked.
   */
  async setAgentWait(input: { conversationKey: string; itemId: string; until: unknown; reason: unknown; session: string }): Promise<{ ok: true; until: string | null; retry: boolean } | { ok: false; status: number; error: string }> {
    const reason = typeof input.reason === 'string' ? input.reason.replace(/\s+/g, ' ').trim() : '';
    if (!reason || reason.length > AGENT_WAIT_REASON_MAX) return { ok: false, status: 400, error: `reason is required (1-${AGENT_WAIT_REASON_MAX} characters)` };
    const untilMs = typeof input.until === 'string' ? Date.parse(input.until) : NaN;
    if (input.until !== null && !Number.isFinite(untilMs)) return { ok: false, status: 400, error: 'until must be an ISO time, or null to end the entry' };
    return this.withMeasureLock(input.conversationKey, async () => {
      const t = this.measureTarget(input.conversationKey, input.itemId);
      if (!t.ok) return t;
      const { p, item, checkRef } = t;
      const now = this.d.now();
      const current = activeAgentWait(p.binding, now);
      const until = input.until === null ? null : new Date(untilMs).toISOString();
      if (until === null) {
        if (current?.itemId !== item.id) return { ok: false, status: 409, error: 'no-wait' };
      } else {
        if (current && current.itemId === item.id && current.until === until && current.reason === reason) return { ok: true, until, retry: true };
        if (untilMs <= now || untilMs - now > AGENT_WAIT_MAX_MS) return { ok: false, status: 400, error: `until must be in the next ${AGENT_WAIT_MAX_DAYS} days` };
        if (p.binding.pausedBy) return { ok: false, status: 409, error: 'paused' };
        if (item.kind !== 'judgment') return { ok: false, status: 409, error: 'not-a-judged-item' };
        if (p.binding.ownerChecks?.[item.id]) return { ok: false, status: 409, error: 'owner-checked' };
        const union = this.unionMemo();
        const cfg = this.d.config();
        const st = foldProjectCheckState(union, p.conversationKey, this.stateCfg(cfg, p, p.conversationKey), new Date(now), p.binding);
        const open = p.doneDefinition.filter((i) => i.kind === 'judgment');
        if (waitKindOf(p.doneDefinition, st.lastDoneItems, this.waitMeasured(p)) !== 'confirm' || !agentWaitCovers({ itemId: item.id, until, reason, at: '' }, open, p.binding.ownerChecks)) return { ok: false, status: 409, error: 'owner-can-decide' };
        // Each entry needs its own reason, so one excuse cannot keep a question away for good.
        if (union.some((e) => e.data.event === AGENT_WAIT_EVENT && e.data.conversationKey === p.conversationKey && typeof e.data.until === 'string' && reasonKey(String(e.data.reason ?? '')) === reasonKey(reason))) return { ok: false, status: 409, error: 'reason-used' };
      }
      const id = await this.writeMeasure(p.conversationKey, AGENT_WAIT_EVENT, p.binding.bindingHlc!, {
        by: CHIEF_SESSION_WRITER, at: new Date(now).toISOString(), itemId: item.id, checkRef, until, reason, session: input.session,
      });
      if (!id) return { ok: false, status: 503, error: 'write-failed' };
      this.dirty.add(p.conversationKey);
      return { ok: true, until, retry: false };
    });
  }

  /** §2.1 "send the move notice": the Chief session sent one line to the owner; the loop records its message id, and
   *  `delivered: true` follows only from a verified receipt (check B), never from this call. */
  async recordMoveNotice(input: { conversationKey: string; itemId: string; assignmentId: unknown; messageRef: unknown }): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
    if (typeof input.assignmentId !== 'string' || typeof input.messageRef !== 'string' || !input.messageRef) return { ok: false, status: 400, error: 'assignmentId and messageRef are required' };
    const t = this.measureTarget(input.conversationKey, input.itemId);
    if (!t.ok) return t;
    const view = this.measuredFor(t.p, true, this.d.now()).items.find((i) => i.itemId === t.item.id);
    if (!view?.designation || view.designation.id !== input.assignmentId) return { ok: false, status: 409, error: 'stale-designation' };
    const id = await this.writeMeasure(t.p.conversationKey, 'move-notice', t.p.binding.bindingHlc!, {
      by: CHIEF_LOOP_WRITER, at: new Date(this.d.now()).toISOString(), itemId: t.item.id, checkRef: t.checkRef, assignmentId: input.assignmentId, messageRef: input.messageRef, delivered: false,
    });
    if (!id) return { ok: false, status: 503, error: 'write-failed' };
    this.dirty.add(t.p.conversationKey);
    return { ok: true };
  }

  /** Each tick: a recorded notice whose receipt now verifies gets its `delivered: true` record (check B). */
  async confirmNotices(p: BoundProject): Promise<boolean> {
    let confirmed = false;
    const root = this.safe(() => this.d.rootConversationKey?.() ?? null, null);
    const evs = p.binding.measureEvents ?? [];
    for (const n of evs.filter((ev) => ev.data.event === 'move-notice' && ev.data.delivered === false)) {
      const aid = String(n.data.assignmentId ?? '');
      if (evs.some((ev) => ev.data.event === 'move-notice' && ev.data.delivered === true && ev.data.assignmentId === aid && ev.data.messageRef === n.data.messageRef)) continue;
      if (!this.safe(() => this.verifyNotice(p, root, n.data, aid), false)) continue;
      if (!(await this.writeMeasure(p.conversationKey, 'move-notice', p.binding.bindingHlc!, { ...n.data, delivered: true, at: new Date(this.d.now()).toISOString() }))) continue;
      this.dirty.add(p.conversationKey); // the item has just left the owner's list: check the project now, not at its next daily check
      confirmed = true;
    }
    return confirmed;
  }

  /** The lease epoch this process last saw, and since when (§2.5 takeover wait). */
  private remeasureEpoch: { epoch: number; since: number } | null = null;
  /** The current epoch while this machine may send a remeasure request, else null. A new holder waits first, so the previous holder's attempts can replicate. */
  private remeasureFence(): number | null {
    if (!this.checksHere()) return null;
    if (!this.d.leaseEpoch) return 0; // one machine: there is no takeover
    const epoch = this.safe(() => this.d.leaseEpoch!(), -1);
    if (!Number.isSafeInteger(epoch) || epoch < 0) return null;
    if (this.remeasureEpoch?.epoch !== epoch) this.remeasureEpoch = { epoch, since: this.d.now() };
    return this.d.now() - this.remeasureEpoch.since >= REMEASURE_TAKEOVER_WAIT_MS ? epoch : null;
  }

  /**
   * §2.5: an overdue item goes back to the project's own session, at most `REMEASURE_MAX_ATTEMPTS` recorded times for one
   * deadline. Everything that can change during a wait (lease, epoch, attempts, the item itself) is read again in the same
   * synchronous step that writes the attempt, and the lease once more before the send. An attempt whose lease was lost
   * in between stays spent and is not sent.
   */
  async requestRemeasures(p0: BoundProject): Promise<void> {
    const ask = this.d.remeasure;
    if (!ask || !p0.binding.measureEvents?.length || p0.binding.pausedBy || p0.binding.closed) return;
    const epoch = this.remeasureFence();
    if (epoch === null) return;
    for (const { requestKey } of this.measuredFor(p0, true, this.d.now()).requestsDue) {
      let state: RemeasureState;
      try { state = await ask.state(p0.conversationKey, requestKey); } catch { continue; } // @silent-fallback-ok: an unreadable message state sends nothing; the next tick reads it again
      // No await from here until the attempt is written.
      if (this.remeasureFence() !== epoch) return;
      this.memo = null;
      let union: UnionEntry[];
      try { union = this.d.journal.loadUnion(); } catch { return; } // @silent-fallback-ok: attempts unreadable, so nothing is sent
      const p = boundProjects(union).find((x) => x.conversationKey === p0.conversationKey);
      if (!p || p.binding.pausedBy || p.binding.closed) return;
      const view = this.measuredFor(p, true, this.d.now());
      const r = view.requestsDue.find((x) => x.requestKey === requestKey);
      if (!r) continue;
      const item = view.items.find((i) => i.itemId === r.itemId)!;
      const record = (delivered: boolean) => this.writeMeasure(p.conversationKey, 'measure-requested', p.binding.bindingHlc!, { by: CHIEF_LOOP_WRITER, itemId: r.itemId, requestKey, at: new Date(this.d.now()).toISOString(), delivered });
      const attempts = (p.binding.measureEvents ?? []).filter((ev) => ev.data.event === 'measure-requested' && ev.data.requestKey === requestKey && ev.data.delivered === false).map((ev) => Date.parse(String(ev.data.at)));
      const step = remeasureStep(state, attempts, this.d.now());
      if (step === 'delivered') { await record(true); continue; }
      if (step !== 'send' || !(await record(false))) continue;
      if (this.remeasureFence() !== epoch) return;
      const body = `Please measure this done item again. Its last report was due ${r.deadline}.\n\nItem: ${item.text}\nCondition: ${r.condition}\n\nReport met or not met, with evidence, to POST /chief-of-staff/projects/${encodeURIComponent(p.conversationKey)}/items/${encodeURIComponent(r.itemId)}/agent-report (assignmentId ${r.assignmentId}, generation ${view.reopenKey}; a not-met report also needs nextCheckBy). This is agent work: do not ask the owner for it.`;
      let sent = false;
      try { sent = await ask.send(p.conversationKey, requestKey, `Measure again: ${cutAtWord(item.text, 80)}`, body); } catch (e) { /* @silent-fallback-ok: not delivered; a later attempt within the cap sends it again */ this.d.log?.(`[chief-of-staff] remeasure request for ${p.conversationKey} failed: ${(e as Error)?.message}`); }
      if (sent) await record(true);
    }
  }

  /**
   * §2.5 "the freshness check": a short digest of every item state, only while an item is moved. It rides on what the
   * owner taps (the binding version Finish signs, the Confirm button's id), so a tap on an older picture is refused.
   */
  private closeSig(m: MeasuredProject): string | null { return m.active ? m.fingerprint.slice(0, 12) : null; }
  private closeRef(p: BoundProject): string | null {
    if (!p.binding.bindingHlc) return null;
    const sig = this.closeSig(this.measuredFor(p, true, this.d.now()));
    return `${hlcKey(p.binding.bindingHlc)}${sig ? `--${sig}` : ''}`;
  }
  /** §2.5: the item states a waiting card, its kind and the note are worded from; null while nothing has moved. */
  private waitMeasured(p: BoundProject): WaitMeasured | null {
    const m = this.measuredFor(p, true, this.d.now());
    if (!m.active) return null;
    const ids = (...states: string[]) => m.items.filter((i) => states.includes(i.state)).map((i) => i.itemId);
    return { decide: ids('owner-decision'), measuring: ids('measuring', 'overdue'), met: Object.fromEntries(m.items.filter((i) => i.state === 'evidence-met').map((i) => [i.itemId, i.report?.evidence ?? ''])) };
  }

  /** Why a close must be refused from the current item states, or null. `shown` is the digest the tap carried, if any. */
  private measuredCloseRefusal(p: BoundProject, shown: string | null): 'item-changed' | 'not-all-checked' | null {
    const m = this.measuredFor(p, true, this.d.now());
    const sig = this.closeSig(m);
    if (!sig) return shown ? 'item-changed' : null;
    if (!shown || !sig.startsWith(shown)) return 'item-changed';
    if (m.items.some((i) => i.state === 'measuring' || i.state === 'overdue')) return 'item-changed';
    return m.items.some((i) => i.state === 'owner-decision') ? 'not-all-checked' : null;
  }

  /** §2.1 "restore": the owner's one tap (from the Projects page, or the notice's action with a valid token). A restore
   *  voids every older designation of the item, in any arrival order. */
  async restoreItem(input: { conversationKey: string; itemId: string; token?: string }): Promise<{ ok: true; checked: boolean } | { ok: false; status: number; error: string }> {
    // Any machine may record the owner's restore: it only returns an item to the owner, wins in every arrival order and
    // replicates to the holder, so a link opened on a machine that no longer serves is never lost.
    const { conversationKey, itemId, token } = input;
    const refused = { ok: false, status: 403, error: 'bad-restore-token' } as const;
    if (token !== undefined && !this.restoreCheckFor(conversationKey, itemId, token)) return refused;
    const t = this.measureTarget(conversationKey, itemId, true);
    if (!t.ok) return t;
    if (token !== undefined && !this.matchesRestore(t.p, itemId, token)) return refused;
    // A second tap with no designation since the last restore changes nothing, so it writes nothing.
    if (!this.restored(t.p, t.item.id, t.checkRef)) {
      const id = await this.writeMeasure(t.p.conversationKey, 'item-owner-decision', t.p.binding.bindingHlc!, { by: 'owner-tap', at: new Date(this.d.now()).toISOString(), itemId: t.item.id, checkRef: t.checkRef });
      if (!id) return { ok: false, status: 503, error: 'write-failed' };
    }
    // §2.6: the project is recomputed before the tap returns. Where it cannot be (another machine holds the lease, or a
    // check is already running) the restore stands and a check is requested; `dirty` covers a check that failed.
    const r = await this.checkNow(t.p.conversationKey, 'owner-tap', { now: true });
    const checked = r.ok && !r.queued;
    if (checked) this.syncWaitCards(); else this.dirty.add(t.p.conversationKey);
    return { ok: true, checked };
  }

  /** The item's newest designation is older than its newest owner restore (nothing is moved for it now). */
  private restored(p: BoundProject, itemId: string, checkRef: string): boolean {
    let last: string | null = null;
    for (const ev of [...(p.binding.measureEvents ?? [])].sort((a, b) => compareHlc(a.hlc, b.hlc))) {
      if (ev.data.itemId !== itemId) continue;
      if (ev.data.event === 'item-measured') last = 'item-measured';
      if (ev.data.event === 'item-owner-decision' && ev.data.by === 'owner-tap' && ev.data.checkRef === checkRef) last = 'restored';
    }
    return last === 'restored';
  }

  /** The Work Board cards, brought in line with the verdicts just written (the tick does the same at its own end). */
  private syncWaitCards(): void {
    if (!this.d.waitCards || !this.checksHere()) return;
    try {
      this.memo = null;
      const union = this.d.journal.loadUnion();
      const now = new Date(this.d.now()); const cfg = this.d.config();
      const projects = boundProjects(union); const shared = projectCheckFolds(union);
      const states = new Map(projects.map((p) => [p.conversationKey, foldProjectCheckState(union, p.conversationKey, this.stateCfg(cfg, p, p.conversationKey), now, p.binding, shared)] as const));
      this.d.waitCards.sync({ union, projects: projects.map((p) => ({ conversationKey: p.conversationKey, title: this.label(p), goal: p.goal, doneDefinition: p.doneDefinition, measured: this.waitMeasured(p) })), states });
    } catch (e) { /* @silent-fallback-ok: the next tick syncs the cards again */ this.d.log?.(`[chief-of-staff] card sync after a restore failed: ${(e as Error)?.message}`); }
  }

  /**
   * What the notice's restore page shows (§2.3): null unless the token is a stable one for this item. `current` means the
   * link belongs to the item's newest designation and no restore came after it: only then may opening the page restore
   * by itself, so an old tab or an old notice never undoes a later designation without a tap.
   */
  restoreView(conversationKey: string, itemId: string, token: string): { itemText: string; projectTitle: string; state: 'current' | 'restored' | 'superseded' } | null {
    if (!this.restoreCheckFor(conversationKey, itemId, token)) return null;
    const t = this.measureTarget(conversationKey, itemId, true);
    if (!t.ok || !this.matchesRestore(t.p, itemId, token)) return null;
    const newest = (t.p.binding.measureEvents ?? []).filter((ev) => ev.data.event === 'item-measured' && ev.data.itemId === itemId).sort((a, b) => compareHlc(a.hlc, b.hlc)).at(-1);
    const state = this.restored(t.p, itemId, t.checkRef) ? 'restored' as const : newest && this.restoreCheck(conversationKey, itemId, token, hlcId(newest.hlc)) ? 'current' as const : 'superseded' as const;
    return { itemText: t.item.text, projectTitle: this.label(t.p), state };
  }

  /**
   * cos-measured-done-items §2.2–2.3: the project's OWN session (the route has checked its binding) reports on one item
   * the Chief moved (designated, reviewed, notice delivered and verified): `not-met` with `nextCheckBy`, or `met`, both
   * with evidence. It must name the current assignment and generation; anything else is refused and never written.
   * It never certifies an item, edits the done list or closes the project. Written on the lease holder only.
   */
  async agentItemReport(input: { conversationKey: string; itemId: string; state: unknown; evidence: unknown; assignmentId: unknown; generation: unknown; nextCheckBy: unknown; session: string }): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
    if (!this.checksHere()) return { ok: false, status: 409, error: 'not the holder' };
    if (input.state !== 'not-met' && input.state !== 'met') return { ok: false, status: 400, error: 'state must be not-met or met' };
    const evidence = typeof input.evidence === 'string' ? input.evidence.trim() : '';
    if (!evidence || evidence.length > MEASURE_TEXT_MAX) return { ok: false, status: 400, error: `evidence is required (1-${MEASURE_TEXT_MAX} characters)` };
    if (typeof input.assignmentId !== 'string' || !input.assignmentId || typeof input.generation !== 'string' || !input.generation) return { ok: false, status: 400, error: 'assignmentId and generation are required' };
    const nextCheckBy = typeof input.nextCheckBy === 'string' && Number.isFinite(Date.parse(input.nextCheckBy)) ? input.nextCheckBy : null;
    if (input.state === 'not-met' && !nextCheckBy) return { ok: false, status: 400, error: 'nextCheckBy is required on not-met' };
    this.memo = null;
    let union: UnionEntry[];
    try { union = this.d.journal.loadUnion(); } catch { return { ok: false, status: 503, error: 'could-not-check' }; } // @silent-fallback-ok — named refusal; nothing is written
    const p = boundProjects(union).find((x) => x.conversationKey === input.conversationKey);
    if (!p || !p.binding.bindingHlc) return { ok: false, status: 404, error: 'no-project' };
    if (p.binding.closed) return { ok: false, status: 409, error: 'done' };
    const item = p.doneDefinition.find((i) => i.id === input.itemId);
    if (!item) return { ok: false, status: 404, error: 'no-item' };
    // One snapshot for every check below. Only an item that has actually moved (§2.3) can be reported on: deterministic,
    // personal, undesignated, still waiting for its notice, or on a project with a stripped record are all refused.
    const snap = this.measuredFor(p, true, this.d.now());
    const view = snap.items.find((i) => i.itemId === item.id);
    if (snap.stripped || !view || !view.moved || !view.designation) return { ok: false, status: 409, error: 'item-not-technical' };
    const reopenKey = snap.reopenKey;
    if (input.assignmentId !== view.designation.id || input.generation !== reopenKey) return { ok: false, status: 409, error: 'stale-report' };
    const at = new Date(this.d.now()).toISOString();
    const checkRef = doneItemCheckRef(p.goal, item.id, item.text);
    const fields = { by: PROJECT_SESSION_WRITER, at, itemId: item.id, checkRef, itemState: input.state, assignmentId: input.assignmentId, generation: input.generation, evidence, session: input.session, ...(input.state === 'not-met' ? { nextCheckBy } : {}) };
    const r = this.d.journal.emit(`lifecycle:${input.conversationKey}:${this.d.now()}`, buildMeasureEvent(input.conversationKey, 'agent-item-report', p.binding.bindingHlc, fields));
    if (!(await this.durable(r))) return { ok: false, status: 503, error: 'write-failed' };
    this.memo = null;
    this.dirty.add(input.conversationKey);
    return { ok: true };
  }

  /** §4: the derived operator lease (shared with the protocol's `operatorLeaseLive`). */
  lease(now = this.d.now(), given?: UnionEntry[]) {
    let union: UnionEntry[] = [];
    try { union = given ?? this.d.journal.loadUnion(); } catch { /* @silent-fallback-ok: an unreadable union derives an EXPIRED lease (paused), the safe side */ return { renewedAt: null, expiresAt: null, live: false, ignored: 0 }; }
    return deriveLeaseExpiry(union, this.d.verifyRenewal, this.d.config().operatorLeaseHours, new Date(now));
  }

  /** §4: record an owner check-in. The CALLER has already verified the principal on the inbound event. */
  /**
   * §1.3: the owner binds a conversation as a project (the route has verified the owner principal / PIN — a binding
   * is written ONLY by an owner tap). Writes the confirmed `binding` record and the `tree` link under the CoS root
   * (or under `parentConversationKey` for a sub-topic). Validation is the store schema's: an invalid binding is refused,
   * nothing is written.
   */
  bindProject(input: { conversationKey: string; goal: string; doneDefinition: Array<{ id: string; kind: 'deterministic' | 'judgment'; text: string; certify?: 'owner-confirms' | 'agent-may-certify' }>; checkCadenceHours?: number; linked?: { repos?: string[]; branches?: string[]; domains?: string[] }; initiativeId?: string; parentConversationKey?: string | null }): { ok: true; conversationKey: string } | { ok: false; reason: 'invalid-binding' | 'write-refused' } {
    const cfg = this.d.config();
    const at = new Date(this.d.now()).toISOString();
    const binding = { conversationKey: input.conversationKey, goal: String(input.goal ?? '').trim(), doneDefinition: input.doneDefinition, checkCadenceHours: Math.max(cfg.minCadenceHours, Number(input.checkCadenceHours) || cfg.defaultCadenceHours), linked: { repos: input.linked?.repos ?? [], branches: input.linked?.branches ?? [], domains: input.linked?.domains ?? [] }, ...(input.initiativeId ? { initiativeId: input.initiativeId } : {}), confirmedBy: 'owner' as const, confirmedAt: at };
    this.memo = null;
    const r = this.d.journal.emit(`binding:${input.conversationKey}`, buildBindingPut(binding));
    if (r.outcome !== 'emitted' && r.outcome !== 'accepted') return { ok: false, reason: r.outcome.startsWith('dropped') ? 'invalid-binding' : 'write-refused' };
    const root = this.safe(() => this.d.rootConversationKey?.() ?? null, null);
    const parent = input.parentConversationKey === undefined ? root : input.parentConversationKey;
    if (parent !== null) this.d.journal.emit(input.conversationKey, buildTreePut(input.conversationKey, parent, parent === root ? 'project' : 'sub-topic'));
    this.dirty.add(input.conversationKey); // first check on the next tick
    return { ok: true, conversationKey: input.conversationKey };
  }

  /** §4: an owner check-in from the app or the console (the route has already verified the owner principal / PIN). */
  checkIn(input: { renewedVia: 'app' | 'console'; principal: string; eventRef?: string }): { ok: true; lease: ReturnType<ChiefOfStaffLoop['lease']> } | { ok: false; reason: 'no-signer' | 'write-refused' } {
    if (!this.d.sign) return { ok: false, reason: 'no-signer' };
    const sign = this.d.sign;
    if (!this.recordRenewal({ ...input, sign })) return { ok: false, reason: 'write-refused' };
    return { ok: true, lease: this.lease() };
  }

  recordRenewal(input: { renewedVia: 'telegram' | 'app' | 'console'; principal: string; eventRef?: string; sign: (canonical: string) => string }): boolean {
    const renewedAt = new Date(this.d.now()).toISOString();
    const canonical = `cos-renewal:${renewedAt}:${input.renewedVia}:${input.principal}:${this.d.machineId}`;
    this.memo = null; // a renewal must be visible to the next status/lease read at once
    const r = this.d.journal.emit(`renewal:${renewedAt}:${this.d.machineId}`, buildRenewal({ renewedAt, renewedVia: input.renewedVia, principal: input.principal, ...(input.eventRef ? { eventRef: input.eventRef } : {}), machine: this.d.machineId, machineSignature: input.sign(canonical) }));
    return r.outcome === 'emitted' || r.outcome === 'accepted';
  }

  /**
   * Maturation plan: one dated record once the first project is 14 days old. "None written yet" is decided from the
   * complete read, never from the recent tail; an incomplete read writes nothing and is tried again later. It sends
   * nothing and changes no switch.
   */
  private recordGraduation(now: number): void {
    if (this.health.graduation || !this.d.journal.loadUnionComplete || now - this.graduationTriedAt < GRADUATION_RETRY_MS) return;
    this.graduationTriedAt = now;
    try {
      const all = this.d.journal.loadUnionComplete();
      if (!all) return;
      const found = findGraduation(all);
      if (found) { this.health.graduation = found; return; }
      const m = measureGraduation(all, now);
      if (!m) return;
      const date = new Date(now).toISOString().slice(0, 10);
      const metrics = m.metrics as unknown as Record<string, unknown>;
      const { outcome } = this.d.journal.emit(`graduation:${date}`, buildGraduation(date, metrics, m.decision));
      if (outcome === 'emitted' || outcome === 'accepted') this.health.graduation = { date, decision: m.decision, metrics };
      else this.d.log?.(`[chief-of-staff] maturation record not stored: ${outcome}`);
    } catch (e) { /* @silent-fallback-ok: logged; nothing was recorded and a later tick tries again */ this.d.log?.(`[chief-of-staff] maturation record failed: ${(e as Error)?.message}`); }
  }

  async tick(): Promise<void> {
    this.creationPlacement.refresh();
    // A tick that fires while "Ask for an update" runs is not dropped: it runs as soon as that check ends.
    if (this.ticking) { if (this.checkNowRunning) this.tickWaiting = true; return; }
    this.ticking = true;
    const now = this.d.now();
    try {
      if (!this.safe(() => this.d.enabled(), false)) return;
      if (!this.safe(() => this.d.holdsLease(), false)) return;
      const cfg = this.d.config();
      let union: UnionEntry[];
      // An unreadable union still records the lease as expired, as the separate lease read did: status() falls
      // back to health.lease and must not keep showing the last tick's live lease.
      try { union = this.d.journal.loadUnion(); } catch (e) { /* @silent-fallback-ok: recorded in loop health (lastError) and the tick is skipped; nothing is inferred from an unreadable union */ this.health.lease = { live: false, expiresAt: null, renewedAt: null }; this.health.lastError = `union-unreadable: ${(e as Error)?.message}`; return; }
      // The lease is derived from the union just read: a second read here re-parsed the same streams on the main thread.
      const lease = this.lease(now, union);
      this.health.lease = { live: lease.live, expiresAt: lease.expiresAt, renewedAt: lease.renewedAt };
      this.memo = { at: now, union };
      let projects = boundProjects(union);
      this.health.projects = projects.length;
      this.refreshProjectProgress(now);
      // cos-measured-done-items §2.3 check B: a recorded move notice whose receipt now verifies gets its delivered record.
      if (this.checksHere()) {
        let confirmed = false;
        for (const p of projects) { if (await this.confirmNotices(p)) confirmed = true; await this.requestRemeasures(p); }
        // The rest of this tick must see what was just confirmed. An unreadable re-read keeps the older picture, and `dirty` rechecks.
        if (confirmed) try { union = this.d.journal.loadUnion(); projects = boundProjects(union); this.memo = { at: now, union }; } catch (e) { /* @silent-fallback-ok: the older picture keeps the item with the owner; logged, and the next tick reads again */ this.d.log?.(`[chief-of-staff] re-read after a confirmed notice failed: ${(e as Error)?.message}`); }
      }
      // §1.1: the CoS conversation is the root of the tree; write its node once the conversation exists.
      const rootKey = this.safe(() => this.d.rootConversationKey?.() ?? null, null);
      if (rootKey && !foldTreeState(union).has(rootKey)) this.d.journal.emit(rootKey, buildTreePut(rootKey, null, 'chief-of-staff'));
      // §2.1 grace tick, derived from the DURABLE last-tick records (not process memory): when the newest
      // tick was taken by another machine, this is the first tick after a holder change — check, but take no action.
      const graceTick = newestTickMachine(union) !== null && newestTickMachine(union) !== this.d.machineId;
      const states = new Map<string, ProjectCheckState>();
      const shared = projectCheckFolds(union); // once for all projects, as in summarizeProjects
      for (const p of projects) states.set(p.conversationKey, foldProjectCheckState(union, p.conversationKey, { ...this.stateCfg(cfg, p, p.conversationKey), includeInspections: true }, new Date(now), p.binding, shared));
      // Settle open intents first (step 4) — a stuck intent blocks everything for its conversation.
      await this.settleOpen(union);
      // One tick less a minute: a tick that fires a little early still honours a request queued one tick ago.
      // An owner's "Not yet" newer than the last check is honoured at this tick, not at the next cadence.
      for (const p of projects) { const ny = this.notYetAt(p); if (ny !== null && ny > Date.parse(states.get(p.conversationKey)?.lastCheckAt ?? '')) this.dirty.add(p.conversationKey); }
      // The same for a "waiting on us" entry that began or ran out since the last check.
      for (const p of projects) if (agentWaitTurnedSince(p.binding, Date.parse(states.get(p.conversationKey)?.lastCheckAt ?? ''), now)) this.dirty.add(p.conversationKey);
      const due = planDue(projects, states, this.dirty, now, cfg.dirtyGapMinutes, this.requestGapMs() / 60_000, this.unreadTries);
      // One restart budget per tick interval, shared with "Ask for an update" (work-door-project-rows §3.2).
      let restartsThisTick = this.recentRestarts(now);
      // s12 §1: each due project's Momentum wait facet, read once for this tick.
      const facets = new Map(due.map((p) => [p.conversationKey, this.facetFor(p.conversationKey)] as const));
      for (const p of due) {
        this.dirty.delete(p.conversationKey);
        const prev = states.get(p.conversationKey) ?? null;
        const r = await this.checkProject(p, union, prev, lease.live && !graceTick, cfg, restartsThisTick, now, facets.get(p.conversationKey) ?? null);
        if (r.restarted) { restartsThisTick++; this.restartTimes.push(now); }
      }
      // Note on cadence — the Needs-you items are DERIVED from the folds (a restart cannot drop them), the
      // cadence from `note` records; only transient Results / Can't-see lines live in memory until the note.
      // The note reads a FRESH union/fold: this tick's parks, verdicts and unknown checks must be in it.
      this.memo = null;
      const noteUnion = this.unionMemo();
      const noteStates = new Map<string, ProjectCheckState>();
      const noteShared = projectCheckFolds(noteUnion); // from the fresh union, never the folds made before this tick's checks
      for (const p of projects) noteStates.set(p.conversationKey, foldProjectCheckState(noteUnion, p.conversationKey, this.stateCfg(cfg, p, p.conversationKey), new Date(now), p.binding, noteShared));
      if (lease.live && !graceTick && this.d.sendStallToChief) {
        try { await this.notifyParks(projects, noteStates, noteUnion, noteShared.intents, cfg, now); }
        catch (error) { // @silent-fallback-ok: no receipt on failure, so the next tick retries privately
          this.d.log?.('[chief-of-staff] Park notice failed: ' + String(error));
        }
        for (const p of projects) {
          if (!noteStates.get(p.conversationKey)?.stalledRetry?.thirdIntent) continue;
          try { await this.notifyStall(p, cfg, now); }
          catch (error) { // @silent-fallback-ok: never redirect a private alert to the owner on a failed read or handoff
            this.d.log?.('[chief-of-staff] Stall notice failed: ' + String(error));
          }
        }
      }
      // Wait cards (work-board-cards-appear §1): mirror this tick's recorded waits onto the board. Not on the grace
      // tick after a holder change, so the previous holder's card records have a tick to arrive. Never fails the tick.
      if (this.d.waitCards && !graceTick) {
        try { this.d.waitCards.sync({ union: noteUnion, projects: projects.map((p) => ({ conversationKey: p.conversationKey, title: this.label(p), goal: p.goal, doneDefinition: p.doneDefinition, measured: this.waitMeasured(p) })), states: noteStates }); }
        catch (e) { /* @silent-fallback-ok: logged; the cards are re-synced next tick */ this.d.log?.(`[chief-of-staff] wait cards failed: ${(e as Error)?.message}`); }
      }
      // After the cards, because the question in the note is the one that stands on the project's card.
      // Not on the grace tick either: its cards may still be missing, and a note without the question would use up the day.
      if (!(graceTick && this.d.waitCards?.telegramQuestion)) await this.maybeSendNote(now, cfg, lease, noteUnion, projects, noteStates);
      if (this.d.waitCards && !graceTick) {
        // A Yes or Reopen that no arriving tap carried out: one given while paused, before a restart, or refused at an older check.
        await this.settleCardAnswers();
      }
      const lastTick = this.d.journal.emit(`last-tick:${this.d.machineId}`, buildLastTick(this.d.machineId, new Date(now).toISOString()));
      this.health.lastTickAt = new Date(now).toISOString(); this.health.lastTickMachine = this.d.machineId; this.health.ticks++; this.health.lastError = null;
      this.recordGraduation(now);
      // The daily roster run reads the roster after this tick's own writes are durable, so its version check is not
      // defeated by them. Not while paused (operator lease expired). Never fails the tick.
      // Asked first, so a tick with the record off or today already recorded pays no durability wait.
      if (this.d.rosterDaily && lease.live) {
        try {
          if (this.d.rosterDaily.due()) {
            const seq = (lastTick as { seq?: unknown } | undefined)?.seq;
            // Without a sequence to wait on, this tick's writes cannot be proven durable: skip; the next tick tries.
            if (typeof seq === 'number' && this.d.journal.awaitDurable) {
              await this.d.journal.awaitDurable(seq);
              // Re-checked after the wait: a handoff, a disable or an expired operator lease during it means no write.
              if (this.safe(() => this.d.enabled(), false) && this.safe(() => this.d.holdsLease(), false) && this.lease(this.d.now()).live) this.d.rosterDaily.record();
            }
          }
        } catch (e) { /* @silent-fallback-ok: logged; the next tick tries again */ this.d.log?.(`[chief-of-staff] roster daily run failed: ${(e as Error)?.message}`); }
      }
    } catch (e) { /* @silent-fallback-ok: the failure is recorded in loop health + log and the project is re-checked next tick */
      this.health.lastError = (e as Error)?.message ?? String(e);
      this.d.log?.(`[chief-of-staff] tick failed: ${this.health.lastError}`);
    } finally {
      this.ticking = false;
    }
  }

  /** When the owner answered "Not yet" for the CURRENT done list (ms), or null; an unreadable board asks as before. */
  private notYetAt(p: BoundProject): number | null {
    const t = this.safe(() => this.d.waitCards?.notYet?.(p.conversationKey) ?? null, null);
    return t && p.binding.bindingHlc && compareHlc(t.hlc, p.binding.bindingHlc) > 0 ? t.at : null;
  }

  private async checkProject(p: BoundProject, union: UnionEntry[], prev: ProjectCheckState | null, leaseLive: boolean, cfg: ChiefOfStaffLoopConfig, restartsThisTick: number, now: number, facet: MomentumFacetInput | null = null): Promise<{ restarted: boolean }> {
    const enrollment = this.momentumEnrollment(p.conversationKey);
    // Another machine owns the conversation and judges the project there: nothing failed here, so nothing is recorded.
    if (enrollment && enrollment !== 'unknown' && this.d.momentumOwnedLocally?.(p.conversationKey) === false) return { restarted: false };
    const inspect = enrollment === 'inspect-only';
    const inspectionReason = 'I only looked and did nothing else, because another computer may not have reported lately. ';
    if (!inspect && prev?.lastInspection) {
      // An inspection schedules the next check but cannot consume evidence of progress.
      const ordinary = foldProjectCheckState(union, p.conversationKey, this.stateCfg(cfg, p, p.conversationKey, enrollment), new Date(now), p.binding);
      prev = { ...ordinary, lastEvidenceHash: null };
    }
    if (enrollment === 'unknown' || (!inspect && enrollment && !this.linkedProgressAttempt(p.conversationKey))) {
      this.recordUnread(p, prev, enrollment === 'unknown' ? 'Momentum enrollment could not be checked' : 'Momentum evidence is unknown here', now);
      return { restarted: false };
    }
    let bundle: EvidenceBundle;
    try { bundle = await this.d.gather(p, prev); } catch (e) { /* @silent-fallback-ok: a failed gather yields an all-unknown check-event (P20), recorded with the error */
      this.recordUnread(p, prev, 'gather-failed', now);
      this.bumpUnknown(p, cfg, `evidence could not be gathered (${(e as Error)?.message ?? 'error'})`);
      return { restarted: false };
    }
    this.unreadTries.delete(p.conversationKey);
    // cos-agent-item-report §3: the project session's current "not met yet" reports on judged items. Any change in
    // them changes the evidence hash, so a lapse or a `met` is judged afresh instead of carried forward.
    const { progress, highWater } = detectProgress(bundle, prev, cfg.progressLinesThreshold, prev?.lastDoneItems ?? null);
    const deterministic = p.doneDefinition.filter((i) => i.kind === 'deterministic');
    // cos-measured-done-items §2.5: item states from current records. Any measured record folds its fingerprint into the
    // evidence hash, so no verdict is carried forward across an item change; with none, the hash is today's, byte for byte.
    const measured = this.measuredFor(p, deterministic.every((i) => bundle.doneItems[i.id] === 'pass'), now);
    const evidence = (p.binding.measureEvents ?? []).length
      ? crypto.createHash('sha256').update(`${evidenceHash(bundle)}|measured:${measured.fingerprint}`).digest('hex') : evidenceHash(bundle);
    // A later authoritative check must judge the evidence again, even if it has not changed.
    const hash = inspect ? crypto.createHash('sha256').update('inspection:' + evidence).digest('hex') : evidence;
    const allDeterministicPass = deterministic.length > 0 && deterministic.every((i) => bundle.doneItems[i.id] === 'pass');
    const judgmentItems = p.doneDefinition.filter((i) => i.kind === 'judgment');
    // The owner's "Not yet", its end and a changed done list are not in the evidence hash, so no verdict is carried across them.
    const notYetAt = allDeterministicPass && judgmentItems.length > 0 ? this.notYetAt(p) : null;
    const agentWait = allDeterministicPass ? activeAgentWait(p.binding, now) : null;
    // §2.5: skip the judge when nothing changed, or when the checklist is fully passing.
    let floored: FlooredVerdict; let decisionRef: string | undefined;
    let ownerMapped = false;
    // s12 §1: every runnable node is covered by a counting wait. The facet is applied before the judge call: the check
    // records `moving` with the facet, costs no judge call and restarts nothing. A finished checklist still goes first.
    const waitFacet: CosWaitFacet | undefined = facet?.facet && FACETS_BEFORE_JUDGE.has(facet.facet) && !allDeterministicPass ? facet.facet : undefined;
    if (waitFacet) {
      floored = { verdict: 'moving', reason: WAIT_FACET_NOTE[waitFacet], floored: 'momentum-facet' };
    } else if (prev && prev.lastEvidenceHash === hash && prev.lastVerdict && !prev.lastWaitFacet && notYetAt === null && agentWait === null && !(allDeterministicPass && prev.lastVerdict === 'moving')) {
      // A facet's `moving` is never carried forward: once the facet ends the judge looks again, even on the same evidence.
      floored = { verdict: prev.lastVerdict, reason: 'no new evidence', floored: 'carry-forward' };
    } else if (allDeterministicPass) {
      // Every deterministic item passes: no judge needed. With no judgment items this IS done-verified;
      // with judgment items it is a claim the owner (or a delegated judge, PR 3b) must confirm.
      floored = judgmentItems.length === 0 ? { verdict: 'done-verified', reason: 'every deterministic done item passes' } : { verdict: 'claims-done', reason: 'every deterministic done item passes; judgment items pending' };
    } else {
      let out: JudgeOutput | null = null;
      try { out = await this.d.judge({ conversationKey: p.conversationKey, goal: p.goal, doneDefinition: p.doneDefinition, bundle, tailBoundBytes: JUDGE_BUNDLE_BYTES, ...(facet?.ownerWait ? { omitWaitingOnUser: true } : {}) }); } catch { /* @silent-fallback-ok: a failed judge call is `unknown` — the floors forbid acting without a verdict */ out = null; }
      decisionRef = out?.decisionRef;
      floored = applyVerdictFloors(out, bundle, cfg.dirtyGapMinutes * 60_000 * 2);
      if (allDeterministicPass && floored.verdict === 'claims-done') floored = { verdict: 'claims-done', reason: floored.reason };
      // s12 §1: a Momentum owner wait is never the waiting-on-user verdict (and never remapped to stalled): recorded as
      // `moving` with the facet `owner`, so no legacy note or wait card is produced and nothing is restarted for it.
      if (facet?.ownerWait && floored.verdict === 'waiting-on-user') { floored = { verdict: 'moving', reason: WAIT_FACET_NOTE.owner, floored: 'momentum-owner-wait' }; ownerMapped = true; }
    }
    const cited = bundle.items.filter((i) => !i.unknown).map((i) => i.id).slice(0, 64);
    let verdict = floored.verdict;
    let restarted = false;
    // The verdict the check-event records is final BEFORE any action: the done-candidate adjustments are pure.
    // A project with only judgment items that the judge reads as claiming done goes to the owner's Confirm-done too
    // (work-door-project-rows §3.5: the conversational equivalent of the phone's Finish for such projects).
    const judgmentOnlyClaim = verdict === 'claims-done' && deterministic.length === 0 && judgmentItems.length > 0;
    let doneCandidate = verdict === 'done-verified' || (verdict === 'claims-done' && allDeterministicPass) || judgmentOnlyClaim;
    // Every judgment item pends on the owner until a delegated judge exists (spec: declare-done defaults to NOT done);
    // `certify: agent-may-certify` is accepted by the schema but is not yet honoured here. The owner's per-item checks
    // (work-door-project-rows §3.3) never close a project by themselves: only the owner's Finish / Confirm-done does.
    // cos-measured-done-items §2.5, from CURRENT item states (only when an item has actually moved, with a delivered,
    // verified notice; otherwise the existing path, byte for byte). `met` never closes: complete-by-measurement is
    // `moving` with no ask, card, note or closure, and only the owner's Finish closes it.
    let pendingJudgment = doneCandidate ? judgmentItems : [];
    if (measured.active && (doneCandidate || measured.rule === 'complete')) {
      if (measured.rule === 'measuring') { verdict = 'moving'; floored = { verdict: 'moving', reason: 'agents are measuring done items', floored: 'agents-measuring' }; doneCandidate = false; pendingJudgment = []; }
      else if (measured.rule === 'complete') { verdict = 'moving'; floored = { verdict: 'moving', reason: 'complete by measurement', floored: 'complete-by-measurement' }; doneCandidate = false; pendingJudgment = []; }
      else if (measured.rule === 'decision') {
        const own = new Set(measured.items.filter((i) => i.state === 'owner-decision').map((i) => i.itemId));
        pendingJudgment = judgmentItems.filter((i) => own.has(i.id));
      }
    }
    if (notYetAt !== null && now - notYetAt < NOT_YET_DAYS * 86_400_000 && doneCandidate && pendingJudgment.length > 0) {
      verdict = 'moving'; floored = { verdict: 'moving', reason: 'the owner answered: not yet', floored: 'owner-not-yet' }; doneCandidate = false; pendingJudgment = [];
    }
    // The agents must finish something first: nothing to ask the owner until the entry's date.
    if (agentWait && doneCandidate && agentWaitCovers(agentWait, pendingJudgment, p.binding.ownerChecks)) {
      verdict = 'moving'; floored = { verdict: 'moving', reason: 'the agents must finish their part first', floored: 'agent-wait' }; doneCandidate = false; pendingJudgment = [];
    }
    if (doneCandidate) { if (pendingJudgment.length === 0) { if (leaseLive) verdict = 'done-verified'; } else verdict = 'waiting-on-user'; }
    if (inspect) {
      if (this.d.momentumOwnedLocally?.(p.conversationKey) === false) return { restarted: false };
      if (floored.floored !== 'carry-forward') {
        floored = { ...floored, reason: inspectionReason + floored.reason };
      }
    } else if (verdict === 'unknown') this.bumpUnknown(p, cfg, floored.reason);
    else this.unknownStreak.set(p.conversationKey, 0);
    // §2.4 step 2(c): the check that justifies an action is on disk BEFORE the claim, so the owner's
    // action gate (newest check age, next-action-allowed) reads a fresh fold instead of the previous cadence's.
    // s12 §6: the ids this check saw as progress, bounded (over a bound the drift label for the check is couldn't-check).
    // Only for a Momentum-enrolled project while Momentum is on, so the check-event is byte-identical with Momentum off.
    const pids = !inspect && progress && this.momentumOn(p.conversationKey) ? boundProgressEvidenceIds(progressEvidenceIds(bundle, prev, cfg.progressLinesThreshold, prev?.lastDoneItems ?? null)) : null;
    const checkSeq = this.recordCheck(p, verdict, floored.reason, hash, cited, !inspect && progress, highWater, now, bundle.doneItems, {
      ...(waitFacet && verdict === 'moving' ? { waitFacet } : ownerMapped && verdict === 'moving' ? { waitFacet: 'owner' as const } : {}),
      ...(pids && pids.ids.length ? { progressEvidenceIds: pids.ids } : {}),
      ...(pids?.truncated ? { progressEvidenceTruncated: true } : {}),
    }, inspect);
    if (checkSeq === undefined) { this.d.log?.(`[chief-of-staff] check-event for ${p.conversationKey} was not accepted; no action this tick`); return { restarted: false }; }
    if (this.d.journal.awaitDurable) {
      try { await this.d.journal.awaitDurable(checkSeq); } catch (e) { /* @silent-fallback-ok: an un-fsynced check is logged and NO action is taken this tick; the project is retried next cadence */ this.d.log?.(`[chief-of-staff] check-event not durable before action: ${(e as Error)?.message}`); return { restarted: false }; }
    }
    if (inspect) return { restarted: false };
    // §2.6 act.
    if (doneCandidate) {
      if (pendingJudgment.length === 0) {
        if (leaseLive) {
          this.d.journal.emit(`lifecycle:${p.conversationKey}:${now}`, buildLifecycleEvent(p.conversationKey, 'closed', p.binding.bindingHlc!, 'chief-of-staff', new Date(now).toISOString()));
          if (p.initiativeId) this.safe(() => { this.d.mirrorInitiativeStatus(p.initiativeId!, 'completed'); return true; }, false);
          this.pendingNote.push({ kind: 'result', text: `Finished and verified: ${this.label(p)}.` });
        } else {
          this.pendingNote.push({ kind: 'needs-you', text: `${this.label(p)} looks finished (every check passes) but I'm paused; check in here and I'll close it.`, ask: { verdict, project: p.conversationKey, until: 'check-in' } });
        }
      } else if (!measured.active || measured.rule === 'confirm') {
        this.pendingNote.push(this.confirmItem(p, deterministic.length, measured));
      } // §2.5 rule 1: an item is still the owner's to decide, so nothing is offered to confirm; derivedNeeds names it.
    } else if (verdict === 'claims-done') {
      const n = (this.refuted.get(p.conversationKey) ?? 0) + 1; this.refuted.set(p.conversationKey, n);
      const failed = deterministic.filter(i => bundle.doneItems[i.id] !== 'pass');
      const missing = failed.map(i => i.text).join('; ');
      if (n >= 2 && mayRestart(p.binding, cfg.restartProjects)) this.pendingNote.push({ kind: 'needs-you', text: `${this.label(p)} says it is done but these checks still fail: ${missing}.`, ask: { verdict, failed: failed.map(({ id, text }) => ({ id, text })), project: p.conversationKey, until: 'verdict' } });
      else if (leaseLive && restartsThisTick < cfg.restartsPerTick && !prev?.parked && mayRestart(p.binding, cfg.restartProjects)) { const r = await this.d.protocol.claim({ conversationKey: p.conversationKey, action: 'redirect', payload: { text: `Your done claim was checked: still missing — ${missing}. Goal: ${p.goal}` } }); restarted = outcomeStarted(r); }
    } else if (verdict === 'stalled' && enrollment && (enrollment.observation?.state === 'waiting' || facet?.ownerWait || activeAgentWait(p.binding, now))) {
      // A named wait is evidence that the project is blocked, not permission to start it.
      return { restarted: false };
    } else if ((verdict === 'stalled' || verdict === 'drifting') && mayRestart(p.binding, cfg.restartProjects)) { // else: the page says it; nothing is started, nobody is asked
      // The check just recorded can be the first stall after an older verdict. Re-evaluate
      // its eligibility instead of asking the owner about a park that no longer applies.
      if (enrollment && verdict === 'stalled' && prev?.parked) {
        const complete = this.d.journal.loadUnionComplete?.();
        if (!complete) return { restarted: false };
        const current = boundProjects(complete).find(x => x.conversationKey === p.conversationKey);
        if (!current || current.binding.pausedBy || !mayRestart(current.binding, cfg.restartProjects)) return { restarted: false };
        prev = foldProjectCheckState(complete, p.conversationKey, this.stateCfg(cfg, current, p.conversationKey), new Date(now), current.binding);
      }
      if (prev?.stalledRetry && prev.nextActionAllowedAt && now < Date.parse(prev.nextActionAllowedAt)) return { restarted: false };
      if (verdict === 'stalled' && prev?.stalledRetry && (progress || !this.retrySupported(p, prev, union, now))) return { restarted: false };
      if (prev?.parked || prev?.breakerTripped) {
        // The program's own hold: nothing is started and the owner is asked nothing. New work or an agent's reason ends it.
      } else if (!leaseLive) {
        this.pendingNote.push({ kind: 'needs-you', text: `${this.label(p)} is ${verdict} but I'm paused; check in here and I'll restart it.`, ask: { verdict, project: p.conversationKey, until: 'check-in' } });
      } else if (restartsThisTick >= cfg.restartsPerTick) {
        this.dirty.add(p.conversationKey); // try next tick
      } else {
        const text = verdict === 'stalled'
          ? `Goal: ${p.goal}\nRemaining: ${deterministic.filter((i) => bundle.doneItems[i.id] !== 'pass').map((i) => i.text).join('; ') || 'see checklist'}\nContinue toward the goal and report what moved.`
          : `Goal: ${p.goal}\nRemaining: ${deterministic.filter((i) => bundle.doneItems[i.id] !== 'pass').map((i) => i.text).join('; ') || 'see checklist'}\nEvidence cited: ${cited.join(', ') || 'none'}\nThe work appears to be moving away from the goal. Correct course toward it, or explain why the goal should change.`;
        const action = verdict === 'stalled' ? (bundle.liveSession ? 'restart-inject' : 'restart-run') : 'redirect';
        let r: CosProtocolOutcome;
        try { r = await this.d.protocol.claim({ conversationKey: p.conversationKey, action, payload: { text, durationHours: cfg.maxRunHours } }); } catch (e) { /* @silent-fallback-ok: a throwing claim is recorded as a rejected intent with its reason and logged */ r = { outcome: 'rejected', reason: 'executor-failed' }; this.d.log?.(`[chief-of-staff] claim threw: ${(e as Error)?.message}`); }
        restarted = outcomeStarted(r);
        const rejection = rejectionReason(r);
        if (rejection !== 'momentum-outstanding') this.momentumOutstandingNoted.delete(p.conversationKey);
        if (rejection === 'executor-failed') this.pendingNote.push({ kind: 'result', text: `Restart of ${this.label(p)} failed; I'll retry on the next cadence.` });
        // s10 §4.2: a delivery is held for this project. Like next-action-not-allowed: a retry on the next cadence,
        // recorded as can't-see only once while it stays held.
        else if (rejection === 'momentum-outstanding') { if (!this.momentumOutstandingNoted.has(p.conversationKey)) { this.momentumOutstandingNoted.add(p.conversationKey); this.pendingNote.push({ kind: 'cant-see', text: `${this.label(p)}: a nudge is still waiting in its session, so I did not restart it; I'll retry on the next cadence.` }); } }
        else if (rejection) this.pendingNote.push({ kind: 'cant-see', text: `${this.label(p)}: could not act (${rejection}); I'll retry on the next cadence.` });
      }
    } else if (verdict === 'waiting-on-user' && floored.floored !== 'carry-forward') { // carried forward: nothing new to say, the note asks from the records
      this.pendingNote.push({ kind: 'needs-you', text: `${this.label(p)}: ${floored.reason}`, ask: { verdict, evidence: hash, reason: cutAtWord(floored.reason, 500), project: p.conversationKey, until: 'verdict' } });
    }
    if (decisionRef && this.d.gradeDecision && restarted) { /* graded on the next check when progress is observed; see settle */ }
    return { restarted };
  }

  /** The key of the check this machine wrote last: a close tells its own check from any other by it. */
  private lastCheckKey: string | null = null;
  /** A check that could not be made: on record for the page and the counts, never the last check. */
  private recordUnread(p: BoundProject, prev: ProjectCheckState | null, reason: string, now: number): void {
    this.unreadTries.set(p.conversationKey, now);
    if (prev?.lastUnreadAt && (prev.unreadInARow ?? 0) >= UNREAD_RECORDS_IN_A_ROW && now - Date.parse(prev.lastUnreadAt) < UNREAD_RECORD_AGAIN_MS) return;
    this.recordCheck(p, 'unknown', reason, UNREAD_EVIDENCE_HASH, [], false, prev?.netDiffHighWater ?? 0, now);
  }

  private recordCheck(p: BoundProject, verdict: CosVerdict, note: string, hash: string, ids: string[], progress: boolean, highWater: number, now: number, doneItems?: Record<string, 'pass' | 'fail' | 'unknown'>, extra: Pick<CheckEventInput, 'waitFacet' | 'progressEvidenceIds' | 'progressEvidenceTruncated'> = {}, inspectionOnly = false): number | undefined {
    const build = buildCheckEvent({ conversationKey: p.conversationKey, verdict, evidenceHash: hash, evidenceIds: ids, progressSeen: progress, netDiffHighWater: highWater, machine: this.d.machineId, at: new Date(now).toISOString(), note: cutAtWord(note, 500), ...(doneItems ? { doneItems } : {}), ...extra }, inspectionOnly);
    this.lastCheckKey = null;
    return this.d.journal.emit(`${inspectionOnly ? 'project-inspection' : 'check'}:${p.conversationKey}:${now}`, (...a) => { const record = build(...a); this.lastCheckKey = typeof record?.recordKey === 'string' ? record.recordKey : null; return record; }).seq;
  }

  /** Which of these projects linkedProgressAttempt could read just now, on one read of the records for all of them. */
  linkedProgressReadable(conversationKeys: ReadonlyArray<string>): ReadonlySet<string> {
    const own = conversationKeys.filter((k) => this.d.momentumOwnedLocally?.(k));
    if (!own.length) return new Set();
    try {
      const evidence = this.d.journal.loadMomentumEvidence?.() ?? null;
      const complete = this.d.journal.loadUnionComplete?.() ?? null;
      if (!evidence || !complete) return new Set();
      const bindings = foldBindingState(complete);
      return new Set(own.filter((k) => { const b = bindings.get(k)?.bindingHlc; return !!b && !!linkedProgressScope(evidence, k, hlcKey(b)); }));
    } catch { return new Set(); } // @silent-fallback-ok: the caller times exactly this: a project that cannot be read
  }

  linkedProgressAttempt(conversationKey: string, excludeIntentKey?: string): LinkedProgressScope | null {
    if (!this.d.momentumOwnedLocally?.(conversationKey)) return null;
    let union: UnionEntry[] | null, binding: HlcTimestamp | null | undefined;
    try { union = this.d.journal.loadMomentumEvidence?.() ?? null; binding = this.completeBinding(conversationKey)?.bindingHlc; } catch { return null; } // @silent-fallback-ok: the caller receives unknown
    return union && binding ? linkedProgressScope(union, conversationKey, hlcKey(binding), excludeIntentKey) : null;
  }

  /** Record the attempt captured by the observation, without inferring one at write time. */
  recordLinkedProgress(conversationKey: string, change: LinkedProgressRecord, scopeKey?: string): { outcome: string } {
    if (!this.safe(() => this.d.enabled(), false)) return { outcome: 'disabled' };
    let union: UnionEntry[] | null, bs: BindingState | undefined;
    try { union = this.d.journal.loadMomentumEvidence?.() ?? null; bs = this.completeBinding(conversationKey); } catch { union = null; } // @silent-fallback-ok: an unreadable journal gives no evidence credit
    if (!union) return { outcome: 'scope-changed' };
    if (!bs?.bindingHlc || !bs.confirmed || bs.closed) return { outcome: 'no-project' };
    if (scopeKey !== undefined) {
      if (!this.d.momentumOwnedLocally?.(conversationKey)) return { outcome: 'scope-changed' };
      const scope = linkedProgressScope(union, conversationKey, hlcKey(bs.bindingHlc));
      if (scope.key !== scopeKey || scope.attemptKey !== change.attemptKey) return { outcome: 'scope-changed' };
    }
    const key = linkedProgressRecordKey(conversationKey, bs.bindingHlc, change.changeKey, change.firstObservedAt, change.attemptKey);
    if (latestPerKey(union).has(key)) return { outcome: 'emitted' };
    this.memo = null;
    const r = this.d.journal.emit(key, buildLinkedProgressEvent(conversationKey, bs.bindingHlc, change, new Date(this.d.now()).toISOString()));
    return { outcome: r.outcome === 'accepted' ? 'emitted' : r.outcome };
  }

  /**
   * s10 §7.2: Momentum writes a chain link (a consumed Momentum wake whose turn made an ordered linked change) into this
   * journal, under the same writer and binding rules as `linked-progress`. Written before the turn-end trigger runs; the
   * key is marked dirty so the next attempt is re-folded at once.
   */
  recordChainLink(conversationKey: string, link: { attemptKey: string; changeKey: string; turnOpenedAt: string | null; turnEndAt: string }): { outcome: string } {
    if (!this.safe(() => this.d.enabled(), false)) return { outcome: 'disabled' };
    let union: UnionEntry[];
    try { union = this.d.journal.loadUnion(); } catch { return { outcome: 'union-unreadable' }; } // @silent-fallback-ok: the caller retries the turn end; nothing is written blind
    const bs = foldBindingState(union).get(conversationKey);
    if (!bs?.bindingHlc || !bs.confirmed || bs.closed) return { outcome: 'no-project' };
    const attempt = foldIntentState(union).get(link.attemptKey);
    if (!attempt || attempt.conversationKey !== conversationKey || !attempt.bindingHlc ||
        compareHlc(attempt.bindingHlc, bs.bindingHlc) !== 0) return { outcome: 'no-project' };
    if (foldChainLinks(union, conversationKey, bs.bindingHlc).has(link.attemptKey)) return { outcome: 'emitted' };
    this.memo = null;
    const r = this.d.journal.emit(chainLinkRecordKey(conversationKey, link.attemptKey), buildChainLinkEvent(conversationKey, bs.bindingHlc, link, new Date(this.d.now()).toISOString()));
    this.dirty.add(conversationKey);
    return { outcome: r.outcome === 'accepted' ? 'emitted' : r.outcome };
  }

  /** s10 §5: a woken turn ended with a background task live (`background-live`), or that provisional exclusion is voided. */
  recordBackgroundLive(conversationKey: string, attemptKey: string, isVoid: boolean): { outcome: string } {
    if (!this.safe(() => this.d.enabled(), false)) return { outcome: 'disabled' };
    let union: UnionEntry[];
    try { union = this.d.journal.loadUnion(); } catch { return { outcome: 'union-unreadable' }; } // @silent-fallback-ok: the caller retries; nothing is written blind
    const bs = foldBindingState(union).get(conversationKey);
    if (!bs?.bindingHlc || !bs.confirmed || bs.closed) return { outcome: 'no-project' };
    this.memo = null;
    const r = this.d.journal.emit(backgroundLiveRecordKey(conversationKey, attemptKey, isVoid), buildBackgroundLiveEvent(conversationKey, bs.bindingHlc, attemptKey, isVoid, new Date(this.d.now()).toISOString()));
    this.dirty.add(conversationKey);
    return { outcome: r.outcome === 'accepted' ? 'emitted' : r.outcome };
  }

  /**
   * s12 §6: the progress evidence this project's own checks recorded (newest last), for Momentum's drift label. Null
   * when the journal can't be read (the label is then couldn't-check, never "no activity").
   */
  progressActivity(conversationKey: string): Array<{ at: number; ids: string[]; truncated: boolean }> | null {
    let union: UnionEntry[] | null;
    try {
      union = this.d.momentumOwnedLocally?.(conversationKey) ? this.d.journal.loadMomentumEvidence?.() ?? null : null;
    } catch { return null; } // @silent-fallback-ok: failed local evidence is unknown
    if (!union) return null;
    const out: Array<{ at: number; ids: string[]; truncated: boolean }> = [];
    for (const [, w] of latestPerKey(union)) {
      const d = w.data;
      if (d.recordType !== 'check-event' || d.conversationKey !== conversationKey) continue;
      const ids = Array.isArray(d.progressEvidenceIds) ? (d.progressEvidenceIds as unknown[]).filter((x): x is string => typeof x === 'string') : [];
      const truncated = d.progressEvidenceTruncated === true;
      const at = typeof d.at === 'string' ? Date.parse(d.at) : NaN;
      if (!Number.isFinite(at) || (!ids.length && !truncated)) continue;
      out.push({ at, ids, truncated });
    }
    return out.sort((a, b) => a.at - b.at);
  }

  private bumpUnknown(p: BoundProject, cfg: ChiefOfStaffLoopConfig, why: string): void {
    const n = (this.unknownStreak.get(p.conversationKey) ?? 0) + 1; this.unknownStreak.set(p.conversationKey, n);
    void why; // the "can't see" line is DERIVED at note time from the check-events (one line, never a duplicate)
  }

  private async settleOpen(union: UnionEntry[]): Promise<void> {
    const tickMs = this.d.config().tickMinutes * 60_000;
    const now = this.d.now();
    const claims = latestPerKey(union);
    for (const st of foldIntentState(union).values()) {
      if (!st.open) continue;
      const claim = claims.get(st.intentKey);
      const claimedAt = claim && typeof claim.data.claimedAt === 'string' ? Date.parse(claim.data.claimedAt) : NaN;
      if (!Number.isFinite(claimedAt) || now - claimedAt < tickMs) continue;
      let r: 'started' | 'lost' | 'blocked' = 'blocked';
      try { r = await this.d.protocol.settleOpenIntent(st); } catch { /* @silent-fallback-ok: an unsettled intent keeps blocking by design; the note says "can't settle" */ r = 'blocked'; }
      if (r === 'blocked') this.pendingNote.push({ kind: 'cant-see', text: `An action for ${st.conversationKey} can't be settled (its machine is unreachable); nothing new starts there until it is.` });
    }
  }

  /** The Needs-you items the folds imply right now (CMT-1416: derived, never remembered). */
  derivedNeeds(union: UnionEntry[], projects: BoundProject[], states: Map<string, ProjectCheckState>, cfg: ChiefOfStaffLoopConfig, leaseLive: boolean): NoteItem[] {
    const out: NoteItem[] = [];
    for (const p of projects) {
      // The owner paused it: the owner already decided, so it asks nothing of them (spec cos-owner-pause-record §3.3).
      if (p.binding?.pausedBy) continue;
      const st = states.get(p.conversationKey); if (!st) continue;
      // A park asks nothing: it is the program's own hold.
      if (st.lastVerdict === 'waiting-on-user') {
        const det = p.doneDefinition.filter((i) => i.kind === 'deterministic');
        const allPass = det.length === 0 || (st.lastDoneItems !== null && det.every((i) => st.lastDoneItems![i.id] === 'pass'));
        // With a moved item, Confirm-done is offered only once every item is checked or measured as met (§2.5 rule 3).
        const m = this.measuredFor(p, allPass, this.d.now());
        const canConfirm = allPass && p.doneDefinition.some((i) => i.kind === 'judgment') && (!m.active || m.rule === 'confirm');
        if (canConfirm) out.push(this.confirmItem(p, det.length, m));
        else {
          const url = this.projectUrl(p.conversationKey); const decide = this.waitMeasured(p)?.decide ?? [];
          const own = p.doneDefinition.filter((i) => decide.includes(i.id)).map((i) => ({ text: String(i.text ?? '') }));
          out.push({ kind: 'needs-you', text: `${own.length ? `${this.label(p)} needs your decision. ${decideAsk(own)}` : `${this.label(p)} is waiting on you.`}${url ? ` ${url}` : ''}`, ask: { project: p.conversationKey, until: own.length ? 'owner' : 'verdict' } });
        }
      }
      else if (!leaseLive && !st.parked && (st.lastVerdict === 'stalled' || st.lastVerdict === 'drifting')) out.push({ kind: 'needs-you', text: `${this.label(p)} is ${st.lastVerdict} but I'm paused; check in here and I'll restart it.`, ask: { project: p.conversationKey, until: 'check-in' } });
      const unknowns = trailingUnknownChecks(union, p.conversationKey);
      if (unknowns >= cfg.unknownStreakForNote) out.push({ kind: 'cant-see', text: `${this.label(p)}: ${unknowns} checks in a row could not see enough evidence.` });
    }
    if (this.safe(() => this.d.ownerResolvable?.() ?? true, true) === false) out.unshift({ kind: 'needs-you', text: 'No owner id is configured for this agent, so I can never be checked in and will stay paused until one is set.' });
    return out;
  }

  /** Drop only a disproved ask. An immediate without a project or an unreadable check still goes out. */
  private stillNeeded(item: NoteItem, union: UnionEntry[], projects: BoundProject[], states: Map<string, ProjectCheckState>, live: boolean, derived: NoteItem[]): boolean {
    const ask = item.ask;
    if (item.kind !== 'needs-you' || !ask) return true;
    if (ask.until === 'check-in' && live) return false;
    const project = projects.find(p => p.conversationKey === ask.project);
    if (!project) return !foldBindingState(union).get(ask.project)?.closed;
    if (project.binding.pausedBy) return false;
    const st = states.get(ask.project);
    if (st?.lastVerdict && st.lastVerdict !== 'unknown' && ask.verdict && st.lastVerdict !== ask.verdict) return false;
    if (ask.failed?.length && st?.lastDoneItems) {
      // Keep the original checks for the next revalidation if this line is hidden by the cap.
      const remaining = ask.failed.filter(check => st.lastDoneItems?.[check.id] !== 'pass');
      if (!remaining.length) return false;
      item.text = `${this.label(project)} says it is done but these checks still fail: ${remaining.map(check => check.text).join('; ')}.`;
    }
    if (!st?.lastVerdict || st.lastVerdict === 'unknown') return true;
    if (item.confirm) return derived.some(i => i.confirm && i.ask?.project === ask.project);
    if (ask.until === 'check-in' && st.parked && (ask.verdict === 'stalled' || ask.verdict === 'drifting')) return false;
    if (ask.reason && st.lastCheckHlc && st.lastEvidenceHash && st.lastEvidenceHash !== ask.evidence) {
      const check = union.find(({ data }) => data.recordType === 'check-event' && data.conversationKey === ask.project &&
        isHlc(data.hlc) && compareHlc(data.hlc, st.lastCheckHlc!) === 0);
      if (typeof check?.data.note === 'string' && check.data.note !== ask.reason) return false;
    }
    return true;
  }

  private async maybeSendNote(now: number, cfg: ChiefOfStaffLoopConfig, lease: ReturnType<ChiefOfStaffLoop['lease']>, union: UnionEntry[], projects: BoundProject[], states: Map<string, ProjectCheckState>): Promise<void> {
    const [hh, mm] = cfg.noteTime.split(':').map(Number);
    const hour = this.d.localHour(now);
    const noteState = foldNoteState(union, new Date(now));
    const lastNoteAt = noteState.lastNoteAt ? Date.parse(noteState.lastNoteAt) : null;
    this.health.lastNoteAt = noteState.lastNoteAt;
    // Due once the note hour has been reached (not only inside it — a missed tick must not slip a day) and no note went out this cadence (from records, so a restart or holder change cannot double or drop it).
    const dueByClock = hour >= hh && (lastNoteAt === null || now - lastNoteAt >= cfg.noteCadenceHours * 3_600_000 - cfg.tickMinutes * 60_000);
    void mm;
    if (!dueByClock) return;
    if (this.lastNoteFallbackAt !== null && now - this.lastNoteFallbackAt < cfg.noteCadenceHours * 3_600_000 - cfg.tickMinutes * 60_000) return; // a note went out but its record was refused: do not resend every tick
    union = this.creditLateNotes(union);
    projects = boundProjects(union);
    lease = this.lease(now, union);
    const live = lease.live;
    const derived = this.derivedNeeds(union, projects, states, cfg, live);
    const transient = this.pendingNote.splice(0).filter(i => this.safe(() => this.stillNeeded(i, union, projects, states, live, derived), true));
    // Keep the full pause identity out of the displayed line. Two taps on one day can look identical.
    const pausedLines: NoteItem[] = [];
    const told = new Map<string, string>(); // each key a note really told, with the time of the newest such note
    const readNotes = (entries: UnionEntry[]): void => {
      for (const { data } of entries) {
        const at = typeof data.at === 'string' ? data.at : '';
        for (const k of noteLimitKeys(data)) if (!told.has(k) || told.get(k)! < at) told.set(k, at);
      }
    };
    readNotes(union);
    let historyChecked = !this.d.journal.loadUnionComplete;
    for (const p of projects) {
      const pause = p.binding.pausedBy;
      if (!pause) continue;
      const receipt = JSON.stringify(['pause', p.conversationKey, pause.at, pause.messageRef]);
      const text = `Paused by you: ${this.label(p)} since ${pause.at.slice(0, 10)}.`;
      // Older notes kept only the displayed words. They count when the note came after this very pause.
      const isTold = (): boolean => told.has(noteItemKey(receipt)) || (told.get(noteItemKey(text)) ?? '') >= pause.at;
      if (isTold()) continue;
      if (!historyChecked) {
        const history = this.safe(() => this.d.journal.loadUnionComplete?.(), null);
        if (!history) break; // A later note can try again when older receipts are readable.
        readNotes(history);
        historyChecked = true;
      }
      if (!isTold()) pausedLines.push({ kind: 'result', receipt, text });
    }
    // Dedupe by tap id and text, preferring the freshly derived version.
    const seen = new Set<string>(); const items: NoteItem[] = [];
    const late = this.pastExpectedLines(union, projects, now);
    for (const i of [...derived, ...transient, ...late]) {
      const k = i.action?.id.replace(/~[0-9a-f]{6}$/, '') ?? i.text;
      if (seen.has(k) || seen.has(i.text)) continue;
      seen.add(k); seen.add(i.text);
      // Both a queued button and a fresh one can repeat the same confirmation.
      if (i.confirm && i.ask) {
        const p = projects.find((project) => project.conversationKey === i.ask!.project);
        if (p && this.confirmationDone(p, this.safe(() => currentWaitRef(union, p.conversationKey), null))) continue;
      }
      if (!this.askedEnough(union, i)) items.push(i);
    }
    const unseen = items.filter((i) => i.kind === 'cant-see');
    if (unseen.length) this.d.log?.(`[chief-of-staff] not seen: ${unseen.map((i) => i.text).join(' ')}`);
    const rest = items.filter((i) => !i.confirm && i.kind !== 'cant-see');
    if (rest.length) rest.push(...pausedLines);
    // With no project tracked a pause changes nothing for the owner, so its one line before the pause is not sent either.
    const expiresIn = lease.expiresAt && projects.length > 0 ? Date.parse(lease.expiresAt) - now : null;
    const status = this.safe(() => this.d.statusUrl(), null);
    const statusUrl = typeof status === 'string' && /^https:\/\//.test(status) ? status : null;
    const question = this.questionOfTheDay(union, items.filter((i) => i.confirm), now, statusUrl);
    const text = composeNote(rest, cfg.noteSectionCap, statusUrl, question ? null : expiresIn);
    if (!text && !question) { this.recordNote('note', [], now); return; }
    // Written before the send: a send that reports failure may be a message the delivery service holds and delivers later
    // (2026-12-23: one list sent three times). The attempt uses up this cadence, so the same words are never submitted twice.
    const send = async (words: string, lines: string[], actions: Array<{ label: string; id: string }>, nonce = crypto.randomUUID().slice(0, 8)): Promise<boolean> => {
      const textHash = sha256(words);
      this.recordNote('note', lines, now, { nonce, delivered: false, textHash });
      try {
        // The reservation consumes this cadence, even when the line stays in the dashboard.
        if (await this.d.sendNote(words, actions) === 'recorded') {
          this.recordNote('note', lines, now, { nonce, delivered: false, textHash }, true);
          return true;
        }
      } catch (e) { /* @silent-fallback-ok: logged; the derived lines are computed again for the next cadence */ this.d.log?.(`[chief-of-staff] note not confirmed as sent: ${(e as Error)?.message}; next try on the next cadence`); return false; }
      this.recordNote('note', lines, now, { nonce, delivered: true, textHash });
      return true;
    };
    if (question) await send(question.words, [question.item.text, QUESTION_MARK, ...(question.doneAlone ? [DONE_ALONE_MARK] : [])], question.actions, question.doneAlone);
    if (!text) return;
    // Both sections are capped. Hidden results have not been told either.
    const hidden = new Set(rest.filter((i) => i.kind === 'needs-you').slice(cfg.noteSectionCap));
    for (const i of rest.filter(i => i.kind === 'result').slice(cfg.noteSectionCap)) hidden.add(i);
    const sent = await send(text, rest.filter((i) => !hidden.has(i)).map((i) => i.receipt ?? i.text), rest.filter((i) => i.action).map((i) => i.action!).slice(0, 8));
    // Only the selected copy of a queued question can be hidden. Derived duplicates are rebuilt next time.
    this.pendingNote.unshift(...transient.filter(i => !i.confirm && (!sent || (i.kind === 'needs-you' && hidden.has(i)))));
  }

  /**
   * At most one "is it finished?" a day, one project per message. The one asked least often goes first, and among those
   * the one with the most passing checks. A project whose card has no such question for Telegram stays on its card.
   * The buttons name the project by its card id: a button holds 64 bytes, and a conversation's key can be longer.
   * `doneAlone`: without a card, the Done carries the nonce of its message, so that an old one is known (see doneStands).
   */
  private questionOfTheDay(union: UnionEntry[], items: NoteItem[], now: number, pageUrl: string | null): { item: NoteItem; words: string; actions: Array<{ label: string; id: string }>; doneAlone?: string } | null {
    if (noteTriedSince(union, noteItemKey(QUESTION_MARK), new Date(now - 23 * 3_600_000).toISOString())) return null;
    const open = items.flatMap((item) => {
      const c = item.confirm!; const ck = item.ask!.project;
      const q = this.d.waitCards?.telegramQuestion ? this.safe(() => this.d.waitCards!.telegramQuestion!(ck, c.judgment[0] ?? ''), 'off' as const) : 'off' as const;
      return q === null || !item.action ? [] : [{ item, q, asked: noteLimitCount(union, noteItemKey(item.text), this.askedFrom(union, item)) }];
    }).sort((a, b) => a.asked - b.asked || b.item.confirm!.checksPassed - a.item.confirm!.checksPassed);
    const first = open[0]; if (!first) return null;
    const { item, q } = first; const ck = item.ask!.project;
    const words = composeProjectQuestion(item.confirm!, q !== 'off', pageUrl);
    if (q === 'off') {
      const doneAlone = crypto.randomUUID().slice(0, 8), id = `${item.action!.id}~${doneAlone}`;
      return { item, words, doneAlone, actions: [{ label: 'Done', id: Buffer.byteLength(id) <= 64 ? id : id.replace(ck, waitCardId(ck)) }] };
    }
    return { item, words, actions: [{ label: 'Done', id: `cos:done:${waitCardId(ck)}~${q.ref}` }, { label: COS_NOT_YET, id: `cos:not-yet:${waitCardId(ck)}~${q.ref}` }] };
  }

  /** Marks notes that were held and arrived later as delivered, once per Telegram message (see lateDeliveries). */
  private creditLateNotes(union: UnionEntry[]): UnionEntry[] {
    const rows = this.safe(() => this.d.sentHistory?.() ?? [], []).map((r) => ({ messageId: r.messageId, at: r.at, textHash: sha256(r.text) }));
    const found = lateDeliveries(union, this.d.machineId, rows);
    if (!found.length) return union;
    for (const n of found) this.safe(() => this.d.journal.emit(noteRecordKey(n), buildNoteSent(n)).outcome, 'error');
    this.memo = null;
    return this.unionMemo();
  }

  /** True when this ask already stood in enough delivered or quietly recorded notes since it became a question. It stays on the project page. */
  private askedEnough(union: UnionEntry[], i: NoteItem): boolean {
    if (i.kind !== 'needs-you' || !i.ask) return false;
    return noteLimitCount(union, noteItemKey(i.text), this.askedFrom(union, i)) >= ASK_REPORTS_MAX;
  }

  /** The moment from which this ask is a new question: the owner's last act on the project (a "Not yet" is one), or what `until` names. */
  private askedFrom(union: UnionEntry[], i: NoteItem): string {
    const { project, until } = i.ask!;
    const notYet = i.confirm ? this.safe(() => this.d.waitCards?.notYet?.(project) ?? null, null) : null;
    return [lastOwnerActionAt(union, project), notYet ? new Date(notYet.at).toISOString() : '', until === 'verdict' ? verdictSince(union, project) : until === 'check-in' ? this.health.lease.renewedAt ?? '' : ''].sort().pop()!;
  }

  /** §2.4: one line, once, for an item agents are still measuring past its expected date. "Once" is read from the note
   *  records (the hash of a line already sent), so a restart or another machine never repeats it. */
  private pastExpectedLines(union: UnionEntry[], projects: BoundProject[], now: number): NoteItem[] {
    const out: NoteItem[] = [];
    for (const p of projects) {
      if (!(p.binding?.measureEvents ?? []).length || p.binding.pausedBy) continue;
      for (const x of this.measuredFor(p, true, now).pastExpected) out.push({ kind: 'result', text: `Agents are still measuring "${cutAtWord(x.text, 140)}" on ${this.label(p)}, since ${x.since.slice(0, 10)}.` });
    }
    if (!out.length) return out;
    const sent = new Set(union.flatMap((e) => noteLimitKeys(e.data)));
    return out.filter((i) => !sent.has(noteItemKey(i.text)));
  }

  /** Process-local backstop for the one case a sent note's record was refused (rate cap, dark gate): no re-send every tick. */
  private lastNoteFallbackAt: number | null = null;
  private recordNote(kind: 'note' | 'immediate', items: string[], now: number, attempt?: { nonce: string; delivered: boolean; textHash: string }, recorded = false): void {
    this.memo = null;
    // A random nonce in the key: two sends in the same millisecond (or from two loop instances) are two records, never one.
    // itemKeys are HASHES of the lines (metadata only — the store never carries note text or an immediate's free text).
    const itemKeys = items.map(noteItemKey);
    if (recorded && itemKeys.length) itemKeys[0] = RECORDED_PREFIX + itemKeys[0];
    const n = { machine: this.d.machineId, at: new Date(now).toISOString(), kind, nonce: crypto.randomUUID().slice(0, 8), ...attempt };
    let outcome = 'error';
    try { outcome = this.d.journal.emit(noteRecordKey(n), buildNoteSent({ ...n, itemKeys })).outcome; } catch (e) { /* @silent-fallback-ok: a refused note record falls back to the process-local backstop below and is logged */ this.d.log?.(`[chief-of-staff] note record failed: ${(e as Error)?.message}`); }
    if (kind === 'note') { this.health.lastNoteAt = new Date(now).toISOString(); if (outcome !== 'emitted' && outcome !== 'accepted') { this.lastNoteFallbackAt = now; this.d.log?.(`[chief-of-staff] note record not accepted (${outcome}); holding the cadence in memory until the next accepted record`); } }
  }

  /** §3: at most N immediate messages per day (counted from `note` records, so the cap holds across restarts and machines); overflow waits for the note. */
  async immediate(text: string): Promise<boolean> {
    const now = this.d.now();
    let sentToday = 0;
    try { sentToday = foldNoteState(this.unionMemo(), new Date(now)).immediatesLast24h; } catch { /* @silent-fallback-ok: an unreadable union counts as the cap reached (the message waits for the note), the safe side */ sentToday = Number.POSITIVE_INFINITY; }
    this.health.immediateSentToday = Number.isFinite(sentToday) ? sentToday : this.health.immediateSentToday;
    if (sentToday >= this.d.config().immediateMessagesPerDay) { this.pendingNote.push({ kind: 'needs-you', text }); return false; }
    try {
      const quiet = await this.d.sendImmediate(text) === 'recorded';
      this.recordNote('immediate', [text], now, quiet
        ? { nonce: crypto.randomUUID().slice(0, 8), delivered: false, textHash: sha256(text) }
        : undefined);
      this.health.immediateSentToday = sentToday + 1;
      return !quiet;
    } catch { /* @silent-fallback-ok: a failed immediate send falls back to the note, never dropped */ this.pendingNote.push({ kind: 'needs-you', text }); return false; }
  }

  /** Owner taps (verified by the caller): unpark / confirm-done. */
  /**
   * The agent asks the owner to pause or resume a project (spec cos-owner-pause-record §3.2). Only with the owner's
   * own cited message (the source floor), only from the machine that receives the owner's button presses. The ask
   * decides nothing: the owner's tap on this exact message does.
   */
  /** The source floor (cosOwnerPauseSource.checkOwnerPauseSource over the attribution resolver and the verified owner
   *  id), bound once attribution is running; until then asks answer `attribution-unavailable`. */
  private pauseSourceCheck: ((marker: string) => Promise<OwnerPauseSource>) | null = null;
  /** What the owner wrote in a project's own conversation since a moment; null = cannot be said. Unbound = null. */
  private ownerTextsSince: ((conversationKey: string, since: string, except?: string) => Promise<string[] | null>) | null = null;
  bindPauseSourceCheck(fn: ((marker: string) => Promise<OwnerPauseSource>) | null, textsSince: ((conversationKey: string, since: string, except?: string) => Promise<string[] | null>) | null = null): void { this.pauseSourceCheck = fn; this.ownerTextsSince = textsSince; }

  /**
   * Why the owner's written word is NOT enough by itself, or null when it is (spec §3.2a): written in the project's own
   * conversation or on a document line naming it, every word clear, and nothing of his since that may change it.
   */
  private async ownerWordUnclear(conversationKey: string, action: OwnerWordAction, src: OwnerPauseSource & { ok: true }, names: string[]): Promise<string | null> {
    const written = src.ref ? `telegram:${src.ref.conversation}` : conversationKey;
    const order = src.ref && action === 'pause' ? readOwnerOrder(src.ownerText, written, this.conversationNames()) : null;
    const pausesThis = order?.kind === 'pause' && order.key === conversationKey;
    // From another conversation only a pause whose own words name this project, and no other, counts.
    if (written !== conversationKey && !pausesThis) return 'other-conversation';
    // One message pauses one project: words that name another one, or fit several, are for the button here too.
    if ((order?.kind === 'pause' || order?.kind === 'unclear') && !pausesThis) return 'another-project-named';
    const means = (text: string): OwnerWordAction | null => clearOwnerMessage(text, names);
    if (!pausesThis && (src.comment ? clearOwnerComment(src.comment.marked, src.ownerText, names) : means(src.ownerText)) !== action) return 'words-not-clear';
    let since: string[] | null = null;
    let next: string[] = [];
    try {
      since = await this.ownerTextsSince?.(conversationKey, src.at, written === conversationKey ? src.ref?.message : undefined) ?? null;
      // A "no, wait" may stand where the order was written.
      const there = since && written !== conversationKey ? await this.ownerTextsSince?.(written, src.at, src.ref?.message) ?? null : [];
      // A take-back stands right behind the word: the next message in each place, or any later entry on the same line, must agree.
      next = src.comment ? src.comment.later : [...(there ?? []).slice(0, 1), ...(since ?? []).slice(0, 1)];
      since = since && there ? [...there, ...since] : null;
    } catch { /* @silent-fallback-ok: later words that cannot be read mean the button, never "nothing later" */ since = null; }
    if (!since) return 'later-words-unreadable';
    if (next.some((t) => means(t) !== action && !plainlyAgrees(t))) return 'later-words';
    return since.some((t) => speaksOfDecision(t) && means(t) !== action) ? 'later-words' : null;
  }

  private conversationNames(): NamedConversation[] {
    const titles = this.safe(() => boundProjects(this.unionMemo()).map((p) => ({ key: p.conversationKey, name: this.d.projectTitle?.(p) ?? '' })), []);
    return [...this.safe(() => this.d.pauseAsk?.conversations?.() ?? [], []), ...titles];
  }

  /** The line where the owner wrote, and the unquoted one in the project's own conversation. True when the first arrived. */
  private async tellOwner(written: string, line: string, project: string, projectLine?: string): Promise<boolean> {
    const tell = async (key: string, text: string): Promise<boolean> => {
      try { return await this.d.pauseAsk?.tell?.(key, text) ?? false; } catch { /* @silent-fallback-ok: the decision stands; the caller is told that the owner has not read the line yet */ return false; }
    };
    const told = await tell(written, line);
    if (projectLine) await tell(project, projectLine);
    return told;
  }

  /**
   * The owner's own message, before a stop is judged (§3.2b): a plain pause of one project is entered at once, and a
   * project named elsewhere ends its work while the conversation they write in goes on. The caller has proved the owner;
   * the logged row is checked again here, so a forwarded or agent-written sentence enters nothing. For the project of
   * this very conversation (`here`) the caller ends the session on its usual road for a stop.
   */
  async ownerOrder(input: { conversationKey: string; text: string; messageId: string }): Promise<OwnerOrderResult> {
    try {
      return await this.enterOwnerOrder(input);
    } catch { /* @silent-fallback-ok: a stop must never be lost over this; it is judged as before */ return { kind: 'none' }; }
  }

  private async enterOwnerOrder(input: { conversationKey: string; text: string; messageId: string }): Promise<OwnerOrderResult> {
    const pa = this.d.pauseAsk;
    // Switched off, or not the machine that hears the owner: a stop is judged as before.
    if (!pa || !this.pauseSourceCheck || !this.safe(() => pa.asksEnabled() && pa.receivesCallbacks(), false)) return { kind: 'none' };
    const order = readOwnerOrder(input.text, input.conversationKey, this.conversationNames());
    if (order.kind === 'none' || order.kind === 'mention') return { kind: order.kind };
    if (order.kind === 'unclear') return { kind: 'unclear', reason: 'the name fits no single project' };
    const conversation = input.conversationKey.replace(/^telegram:/, '');
    const at = this.safe(() => pa.loggedAt?.(conversation, input.messageId) ?? null, null);
    const marker = `[source: telegram ${conversation}/${input.messageId} ${at?.slice(0, 10)}]`;
    const here = order.key === input.conversationKey;
    let wanted = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const enter = async (): Promise<PauseAskResult | null> => {
      const entered = await this.requestOwnerPause(order.key, 'pause', marker, { quiet: true, atTheDoor: { stillWanted: () => wanted } });
      if (!entered.ok || !entered.decided || entered.decided.already) return entered;
      // Also when the write that had begun ended late: the owner reads what was entered, and the work ends with it.
      const work = here && wanted ? 'none' : this.safe(() => pa.endWork?.(order.key) ?? 'none', 'failed' as const);
      const rest = work === 'elsewhere' ? ' Its session runs on another machine and goes on until it ends.'
        : work === 'failed' ? ' Its session could not be ended and goes on until it ends.' : '';
      void this.tellOwner(input.conversationKey, entered.decided.line + rest, order.key, entered.decided.projectLine);
      return entered;
    };
    const entered = await Promise.race([
      enter().catch(() => null),
      new Promise<null>((resolve) => { timer = setTimeout(() => { wanted = false; resolve(null); }, OWNER_ORDER_LIMIT_MS); }),
    ]);
    clearTimeout(timer);
    if (entered?.ok && entered.decided) return { kind: 'paused', here };
    // Another conversation's project is never this session. An order for this one that could not be entered is judged as before.
    return !here ? { kind: 'unclear', reason: `the pause could not be entered (${entered && !entered.ok ? entered.reason : 'no answer in time'})` } : { kind: 'none' };
  }

  /** What each act needs: an open project to pause or close, a paused one to resume, a closed one to reopen. */
  private ownerActRefusal(bs: BindingState | undefined, action: OwnerWordAction): string | null {
    if (!bs?.bindingHlc || !bs.confirmed || !bs.binding || ((action === 'pause' || action === 'close') && bs.closed)) return 'no-project';
    if (action === 'resume' && !bs.pausedBy) return 'not-paused';
    return action === 'reopen' && !bs.closed ? 'not-closed' : null;
  }

  async requestOwnerPause(conversationKey: string, action: OwnerWordAction, marker: string, opts: { note?: string; quiet?: boolean; atTheDoor?: { stillWanted: () => boolean } } = {}): Promise<PauseAskResult> {
    const pa = this.d.pauseAsk;
    if (!pa || !this.safe(() => pa.receivesCallbacks(), false)) return { ok: false, status: 503, reason: 'not-callback-machine' };
    const check = this.pauseSourceCheck;
    if (!check) return { ok: false, status: 503, reason: 'attribution-unavailable' };
    if ((action === 'pause' || action === 'close') && !this.safe(() => pa.asksEnabled(), true)) return { ok: false, status: 503, reason: 'asks-off' };
    this.memo = null;
    let union: UnionEntry[];
    try { union = this.d.journal.loadUnion(); } catch { /* @silent-fallback-ok: an unreadable union sends no ask; the caller gets a named 503 */ return { ok: false, status: 503, reason: 'union-unreadable' }; }
    // A pause needs an open project; a resume needs a paused one, open or closed (a pause survives close, spec §3.2).
    const bs = foldBindingState(union).get(conversationKey);
    const refusal = this.ownerActRefusal(bs, action);
    const src = refusal === 'no-project' && !bs?.binding ? null : await check(marker);
    const wordId = src?.ok ? ownerWordId(conversationKey, action, src.comment ? src.comment.key : `${src.ref.conversation}/${src.ref.message}`) : null;
    // One message or comment decides once: a repeat, also after the owner has undone it, changes and sends nothing.
    if (wordId && ownerWordRecorded(union, wordId)) return { ok: true, askId: wordId, olderMachines: [], decided: { line: '', told: false, already: true } };
    if (refusal || !bs?.binding) return { ok: false, status: 422, reason: refusal ?? 'no-project' };
    if (!src?.ok) return { ok: false, status: src?.reason === 'unreachable' || src?.reason === 'owner-unknown' ? 503 : 422, reason: src?.reason ?? 'not-found' };
    const project = boundProjects(union).find((x) => x.conversationKey === conversationKey) ?? { conversationKey, binding: bs, goal: String(bs.binding.goal ?? ''), doneDefinition: [], checkCadenceHours: 24, linked: { repos: [], branches: [], domains: [] } };
    const writtenIn = src.ref ? this.safe(() => pa.conversationName(src.ref!.conversation), null) : null;
    const older = this.safe(() => pa.olderMachines(), [] as string[]);
    const own = this.safe(() => pa.conversationName(conversationKey.replace(/^telegram:/, '')), null);
    let button = await this.ownerWordUnclear(conversationKey, action, src, [this.safe(() => this.d.projectTitle?.(project) ?? null, null), own].filter((n): n is string => !!n));
    // Before a stop is judged nobody is asked, and nothing is entered once the time is up.
    if (opts.atTheDoor && (button || !opts.atTheDoor.stillWanted())) return { ok: false, status: 422, reason: button ?? 'too-late' };
    if (!button) {
      this.memo = null;
      let fresh: UnionEntry[];
      try { fresh = this.d.journal.loadUnion(); } catch { /* @silent-fallback-ok: nothing is written without reading the current state; the caller gets a named 503 */ return { ok: false, status: 503, reason: 'union-unreadable' }; }
      // From here to the write there is no await, so two calls for one message cannot both pass.
      if (ownerWordRecorded(fresh, wordId!)) return { ok: true, askId: wordId!, olderMachines: [], decided: { line: '', told: false, already: true } };
      const now = foldBindingState(fresh).get(conversationKey);
      const late = this.ownerActRefusal(now, action);
      if (late) return { ok: false, status: 422, reason: late };
      // A goal they confirmed after the word is the newer decision too; only here, never for a tap (spec §3.2a).
      if (src.at <= lastOwnerDecisionTime(fresh, conversationKey) || src.at <= String(now!.binding!.confirmedAt ?? '')) button = 'older-than-last-decision';
      if (button && opts.atTheDoor) return { ok: false, status: 422, reason: button };
      if (!button) {
        // `at` is when he wrote it, so a decision he made after that always counts as the newer one.
        const rec: OwnerPauseRecord = { who: this.safe(() => pa.ownerName(), null) || 'owner', at: src.at, quote: (src.comment ? `${src.ownerText} (to: ${src.comment.marked})` : src.ownerText).slice(0, OWNER_PAUSE_QUOTE_MAX), messageRef: src.marker };
        const r = this.d.journal.emit(`lifecycle:${conversationKey}:${this.d.now()}`, buildOwnerWordEvent(conversationKey, `owner-word-${action}`, now!.bindingHlc!, src.comment ? 'owner-comment' : 'owner-message', rec, wordId!, opts.note));
        if (!(await this.durable(r))) return { ok: false, status: 503, reason: 'write-failed' };
        this.memo = null;
        this.clearAsksFor(conversationKey);
        const said = { action, title: this.label(project), at: src.at, message: src.comment ? null : src.ownerText, note: opts.note };
        const written = src.ref ? `telegram:${src.ref.conversation}` : conversationKey;
        const away = written !== conversationKey;
        const line = ownerWordLine({ ...said, ...(away ? { place: 'where-written' as const } : {}) });
        const projectLine = away ? ownerWordLine({ ...said, place: 'elsewhere' }) : undefined;
        let told = false;
        if (!opts.quiet) told = await this.tellOwner(written, line, conversationKey, projectLine);
        return { ok: true, askId: wordId!, olderMachines: older, decided: { line, told, already: false, ...(projectLine ? { projectLine } : {}) } };
      }
    }
    const ask = composePauseAsk({ action, title: this.label(project), ownerText: src.ownerText, ...(src.comment ? { marked: src.comment.marked } : {}), marker: src.marker, writtenIn, date: src.at.slice(0, 10), olderMachines: older });
    const askId = crypto.randomBytes(8).toString('hex');
    const label = `${ASK_WORDS[action].button}: ${cutAtWord(this.label(project), 30)}`;
    let sent: { chatId: string; messageId: number } | 'unconfirmed' | null = null;
    try { sent = await pa.send(ask.text, { label, id: `cos:${ASK_WORDS[action].code}:${askId}` }, ask.separateOwnerMessage ? src.ownerText : undefined); } catch { /* @silent-fallback-ok: a failed send writes no ask record; the caller gets a named 503 */ sent = null; }
    if (sent === 'unconfirmed') return { ok: false, status: 503, reason: 'send-unconfirmed' };
    if (!sent) return { ok: false, status: 503, reason: 'send-failed' };
    // One open ask per project, whichever action: the new one replaces any older one, whose button is removed.
    const asks = this.safe(() => pa.store.load(), {} as Record<string, PauseAsk>);
    for (const [id, a] of Object.entries(asks)) if (a.key === conversationKey) { delete asks[id]; void pa.removeButtons?.(a.chatId, a.askMessageId).catch(() => { /* @silent-fallback-ok: a leftover button finds no ask and answers "no longer applies" */ }); }
    asks[askId] = { key: conversationKey, action, marker: src.marker, ownerText: src.ownerText, writtenIn, sentAt: new Date(this.d.now()).toISOString(), chatId: sent.chatId, askMessageId: sent.messageId };
    pa.store.save(asks);
    return { ok: true, askId, olderMachines: older, button };
  }

  /** The owner tapped Pause / Resume on an ask (the adapter has already refused anyone but the owner). */
  private async ownerPauseTap(kind: string, askId: string, tap: { chatId?: string; messageId?: number } | undefined): Promise<OwnerTapResult> {
    const pa = this.d.pauseAsk;
    if (!pa) return 'ignored';
    const asks = this.safe(() => pa.store.load(), {} as Record<string, PauseAsk>);
    const ask = asks[askId];
    // Only the exact message the server sent for this ask: a button on any other message does nothing.
    if (!ask || !tap || String(tap.chatId) !== String(ask.chatId) || tap.messageId !== ask.askMessageId) return 'ignored';
    if (kind !== ASK_WORDS[ask.action].code) return 'ignored';
    // Attributed words are verified when they are enforced, not only when cited.
    let recheck: OwnerPauseSource;
    try { recheck = this.pauseSourceCheck ? await this.pauseSourceCheck(ask.marker) : { ok: false, reason: 'unreachable' }; } catch { /* @silent-fallback-ok: a re-check that cannot run writes nothing; the owner is told and the ask is kept */ recheck = { ok: false, reason: 'unreachable' }; }
    // A CONTRADICTION refuses (edited, removed, no longer the owner's own human message); UNAVAILABILITY does not —
    // the words were verified when the ask was written, and the tap proves who and now (spec §3.2).
    if (recheck.ok ? recheck.ownerText !== ask.ownerText : !RECHECK_UNAVAILABLE.has(recheck.reason)) return 'recheck-failed';
    // The re-check was the only await: this nonce must still be the project's current ask.
    if (!this.safe(() => pa.store.load(), {} as Record<string, PauseAsk>)[askId]) return 'ignored';
    this.memo = null;
    let union: UnionEntry[];
    try { union = this.d.journal.loadUnion(); } catch { /* @silent-fallback-ok: nothing is written without reading the current state; the ask is kept */ return 'write-failed'; }
    const event = ask.action === 'pause' ? 'owner-pause' as const : ask.action === 'resume' ? 'owner-resume' as const : ask.action === 'close' ? 'closed' as const : 'reopened' as const;
    // One ask decides once (a redelivered callback, or a crash between the write and the ask delete). From here to the
    // emit there is no await, so two callbacks cannot both pass this check.
    const already = ownerPauseEventForAsk(union, askId);
    if (already) {
      this.clearAsksFor(ask.key);
      // Answer from the CURRENT state: a replayed old pause after a later resume must not tell the owner "Paused."
      const pausedNow = !!foldBindingState(union).get(ask.key)?.pausedBy;
      if (already === 'owner-pause' && pausedNow) return 'paused';
      if (already === 'owner-resume' && !pausedNow) return 'resumed';
      return 'ignored';
    }
    const bs = foldBindingState(union).get(ask.key);
    if (!bs?.bindingHlc || !bs.confirmed || ((event === 'owner-pause' || event === 'closed') && bs.closed) || (event === 'reopened' && !bs.closed)) return 'ignored';
    // An owner decision newer than this ask (e.g. a Pause or Resume from the owner's phone, work-door-project-rows
    // §3.4) outlives it: the old button no longer applies.
    if (lastOwnerDecisionTime(union, ask.key) > ask.sentAt) { this.clearAsksFor(ask.key); return 'ignored'; }
    const rec: OwnerPauseRecord = { who: this.safe(() => pa.ownerName(), null) || 'owner', at: new Date(this.d.now()).toISOString(), quote: ask.ownerText, messageRef: ask.marker };
    const r = this.d.journal.emit(`lifecycle:${ask.key}:${this.d.now()}`, event === 'closed' || event === 'reopened' ? buildLifecycleEvent(ask.key, event, bs.bindingHlc, 'owner-tap', rec.at) : buildOwnerPauseEvent(ask.key, event, bs.bindingHlc, rec, askId));
    if (r.outcome !== 'emitted' && r.outcome !== 'accepted') return 'write-failed';
    if (r.seq !== undefined && this.d.journal.awaitDurable) { try { await this.d.journal.awaitDurable(r.seq); } catch { /* @silent-fallback-ok: not durable ⇒ the ask is kept and the owner told to tap again; a second tap finds this event by askId and writes nothing new */ return 'write-failed'; } }
    this.memo = null;
    this.clearAsksFor(ask.key);
    return event === 'owner-pause' ? 'paused' : event === 'owner-resume' ? 'resumed' : event;
  }

  /** Card answers are settled one after another: an arriving tap and a tick never close the same project twice. */
  private settling: Promise<void> = Promise.resolve();
  /** The Yes and the check it was last refused at, per project: tried again only once a newer check is recorded (machine-local). */
  private yesTried = new Map<string, string>();

  /** An owner's tap landed on a work card, here or from another machine: a Yes or a Reopen on a project's card is carried out now. */
  async onCardTap(cardId: string): Promise<void> {
    await new Promise<void>((resolve) => { setImmediate(resolve); }); // the tap itself is answered first
    return this.settleCardAnswers(cardId);
  }

  /** The owner's Yes and Reopen on the projects' own cards, carried out only by the machine that holds the lease. */
  settleCardAnswers(onlyCard?: string): Promise<void> {
    this.settling = this.settling.then(() => this.settleCardsNow(onlyCard)).catch((e) => { /* @silent-fallback-ok: logged; the answer stands on the card and the next tick reads it again */ this.d.log?.(`[chief-of-staff] card answers failed: ${(e as Error)?.message}`); });
    return this.settling;
  }

  private async settleCardsNow(onlyCard?: string): Promise<void> {
    const wc = this.d.waitCards;
    if (!wc?.ownerActed || !wc.standingYes || !wc.standingReopen || !wc.say || !this.checksHere()) return;
    this.memo = null;
    const union = this.d.journal.loadUnion();
    // The first tick after a holder change acts on nothing: the previous holder's records may still be on their way.
    const last = newestTickMachine(union);
    if (last !== null && last !== this.d.machineId) return;
    for (const [ck, bs] of foldBindingState(union)) {
      if (!bs.confirmed || !bs.bindingHlc || (onlyCard && waitCardId(ck) !== onlyCard) || !wc.ownerActed(ck)) continue;
      if (bs.closed) await this.reopenFromCard(ck); else await this.closeFromCard(ck);
    }
  }

  private waitProjectOf(p: BoundProject): WaitCardProject {
    return { conversationKey: p.conversationKey, title: this.label(p), goal: p.goal, doneDefinition: p.doneDefinition, measured: this.waitMeasured(p) };
  }

  private async closeFromCard(ck: string): Promise<void> {
    const wc = this.d.waitCards!;
    const union = this.d.journal.loadUnion();
    const bs = foldBindingState(union).get(ck); const p = boundProjects(union).find((x) => x.conversationKey === ck);
    if (!bs || !p) return;
    const yes = wc.standingYes!(union, this.waitProjectOf(p));
    if (!yes) return;
    const name = this.label(p);
    if (yes === 'list-changed') { wc.say!(ck, `${name} is still open: its list changed after I asked.`); return; }
    // Tried once per newest check, by its time and not by a count: an old check leaves the view when a new one arrives.
    let newest: HlcTimestamp | null = null;
    for (const { data: d } of union) if (d.recordType === 'check-event' && !isUnreadCheck(d) && d.conversationKey === ck && (!newest || compareHlc(d.hlc as HlcTimestamp, newest) > 0)) newest = d.hlc as HlcTimestamp;
    const tried = `${yes}|${newest ? hlcKey(newest) : ''}`;
    if (this.yesTried.get(ck) === tried) return;
    const r = await this.confirmDoneCore(ck, union, bs, new Date(this.d.now()).toISOString(), (fresh, ownCheck) => {
      if (!this.checksHere() || !this.lease(this.d.now(), fresh).live) return 'not-live';
      // The close writes its own verified check first; that one record must not read as the end of the wait it answers.
      const now = ownCheck ? fresh.filter((e) => e.data.recordKey !== ownCheck) : fresh; const q = boundProjects(now).find((x) => x.conversationKey === ck);
      return q && wc.standingYes!(now, this.waitProjectOf(q)) === yes ? null : 'project-changed';
    }, yes);
    if (r === 'ok') { this.yesTried.delete(ck); this.syncWaitCards(); wc.say!(ck, `${name} is closed.`, { confirmed: true }); return; }
    if (typeof r === 'object') {
      this.yesTried.set(ck, tried);
      wc.say!(ck, `${name} is still open: “${cutAtWord(r.failing[0], 200)}” does not pass its check right now${r.failing.length > 1 ? `, and ${r.failing.length - 1} more` : ''}.`, { failing: r.failing });
    } else if (r === 'not-live') { if (this.checksHere()) wc.say!(ck, `Your Yes is saved. ${name} closes after your next check-in.`); }
    // Changed while it was being checked: nothing is said, the next round reads what stands now.
    else if (r !== 'project-changed') wc.say!(ck, `Your Yes is saved. ${name} could not be checked just now; I try again by myself.`);
  }

  private async reopenFromCard(ck: string): Promise<void> {
    const wc = this.d.waitCards!;
    const union = this.d.journal.loadUnion(); const bs = foldBindingState(union).get(ck);
    if (!bs?.bindingHlc || !this.checksHere()) return;
    const project = boundProjects(union).find((x) => x.conversationKey === ck); const name = project ? this.label(project) : null;
    const closeHlc = wc.standingReopen!(union, ck);
    // Another close, that arrived after the reopening of the first, is in force: the card says so again.
    if (!closeHlc) { if (name) wc.say!(ck, `${name} is closed.`, null, `${name} is open again.`); return; }
    const r = this.d.journal.emit(`lifecycle:${ck}:${this.d.now()}`, buildLifecycleEvent(ck, 'reopened', bs.bindingHlc, 'owner-tap', new Date(this.d.now()).toISOString(), { closeHlc }));
    if (!(await this.durable(r))) return; // not on record: the Reopen stands on the card and the next round reads it again
    this.memo = null;
    this.dirty.add(ck);
    const now = this.d.journal.loadUnion();
    const p = boundProjects(now).find((x) => x.conversationKey === ck);
    // A close that arrived meanwhile keeps the project closed: then nothing is said, and its initiative stays completed.
    if (!p || foldBindingState(now).get(ck)?.closed) return;
    if (p.initiativeId) this.safe(() => { this.d.mirrorInitiativeStatus(p.initiativeId!, 'active'); return true; }, false);
    wc.say!(ck, `${this.label(p)} is open again.`);
  }

  /** Remove every open ask for a project (its decision is recorded); best-effort button removal. */
  private clearAsksFor(conversationKey: string): void {
    const pa = this.d.pauseAsk; if (!pa) return;
    this.safe(() => {
      const asks = pa.store.load(); let changed = false;
      for (const [id, a] of Object.entries(asks)) if (a.key === conversationKey) { delete asks[id]; changed = true; void pa.removeButtons?.(a.chatId, a.askMessageId).catch(() => { /* @silent-fallback-ok: a leftover button finds no ask and answers "no longer applies" */ }); }
      if (changed) pa.store.save(asks);
      return true;
    }, false);
  }

  /** A tap under a Telegram message. The message then says what was decided, from the records, so a second tap changes nothing. */
  async telegramTap(data: string, tap: { chatId?: string; messageId?: number }): Promise<OwnerTapResult | Exclude<TapAnswer, string>> {
    const named = data.replace(/^(cos:(?:done|not-yet|confirm-done):)(wc_[0-9a-f]{16})(?=~|$)/, (all: string, head: string, id: string) => {
      const key = [...foldBindingState(this.d.journal.loadUnion()).keys()].find((k) => waitCardId(k) === id);
      return key ? head + key : all;
    });
    const m = /^cos:(done|not-yet):(.+)~([0-9a-f]{8})$/.exec(named);
    if (!m) {
      const old = /^cos:confirm-done:(.+?)(?:~[0-9a-f]{6})?(?:~([0-9a-f]{8}))?$/.exec(named);
      const name = old && this.nameOf(old[1]);
      const over = () => {
        const union = this.d.journal.loadUnion(); if (!old || !name || this.doneStands(union, old[1], old[2])) return null;
        const bs = foldBindingState(union).get(old[1]);
        return { text: `This is an old question. ${name} is ${bs?.closed ? 'already closed' : bs?.pausedBy ? 'paused' : 'still open'}.`, closed: 'This question is no longer open.', open: (d: string) => d !== data };
      };
      const before = over(); if (before) return before;
      const r = await this.ownerTap(named, 'owner-tap', tap);
      const meanwhile = r === 'ok' ? null : over(); if (meanwhile) return meanwhile;
      // An older message lists several projects: the buttons of the others stay.
      return r === 'ok' && name ? { text: `${name} is closed.`, line: `You said yes: ${name} is closed.`, open: (d) => d !== data } : r;
    }
    const [, kind, ck, ref] = m; const wc = this.d.waitCards;
    if (!wc?.answerFromTelegram) return 'ignored';
    this.memo = null;
    const name = this.nameOf(ck) ?? 'The project';
    const a = wc.answerFromTelegram(ck, ref, kind === 'done');
    if (a.state === 'failed') return 'write-failed';
    if (a.state === 'gone') return { text: 'This question is no longer open, so nothing changed.', closed: 'This question is no longer open.' };
    const first = a.state === 'recorded';
    if (a.answer === COS_NOT_YET) {
      const again = new Date((a.at ? Date.parse(a.at) : this.d.now()) + NOT_YET_DAYS * 86_400_000).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
      return { text: first ? 'Not yet. It stays open.' : 'You already said not yet. Nothing changed.', line: `You said not yet: ${name} stays open. I ask again after ${again}. If you like, write what is still missing.` };
    }
    if (a.answer !== COS_YES_CLOSE) return { text: 'This question is already answered. Nothing changed.', closed: 'This question is already answered.' };
    if (!first) return { text: 'You already said yes. Nothing changed.', ...(this.closedNow(ck) ? { line: `You said yes: ${name} is closed.` } : { later: Promise.resolve(null) }) };
    // The close checks the project again first, which can take a while: the pop-up does not wait for it.
    return { text: 'Yes, saved.', later: this.settleCardAnswers(waitCardId(ck)).then(() => this.yesLine(ck, name)) };
  }

  /**
   * Whether a Done alone under a Telegram message still counts: it is under the newest such message, and the owner has
   * neither paused, resumed, closed or reopened the project nor said "Not yet" since. One without a nonce is older than that rule.
   */
  private doneStands(union: UnionEntry[], ck: string, nonce: string | undefined): boolean {
    const p = boundProjects(union).find((x) => x.conversationKey === ck); const note = newestNoteWith(union, noteItemKey(DONE_ALONE_MARK));
    if (!p || p.binding.pausedBy || !note || note.nonce !== nonce) return false;
    const at = Date.parse(note.at);
    if ((p.binding.bindingHlc?.physical ?? Infinity) > at) return false; // a list confirmed since was never asked about
    return !ownerDecidedAfter(union, ck, at) && (this.notYetAt(p) ?? 0) <= at;
  }

  private nameOf(ck: string): string | null {
    // Read from the binding, which a closed project keeps.
    const b = this.safe(() => foldBindingState(this.d.journal.loadUnion()).get(ck)?.binding ?? null, null) as { goal?: unknown; initiativeId?: unknown } | null;
    return b ? this.label({ conversationKey: ck, goal: String(b.goal ?? ''), ...(typeof b.initiativeId === 'string' ? { initiativeId: b.initiativeId } : {}) } as BoundProject) : null;
  }
  private closedNow(ck: string): boolean { return this.safe(() => foldBindingState(this.d.journal.loadUnion()).get(ck)?.closed === true, false); }

  /** What became of the owner's Yes, in words that are still true tomorrow. */
  private yesLine(ck: string, name: string): string {
    if (this.closedNow(ck)) return `You said yes: ${name} is closed.`;
    const union = this.d.journal.loadUnion(); const p = boundProjects(union).find((x) => x.conversationKey === ck);
    const stands = p ? this.d.waitCards?.standingYes?.(union, this.waitProjectOf(p)) : null;
    return stands && stands !== 'list-changed' ? `You said yes: ${name} closes as soon as all its checks pass.` : `You said yes, but ${name} changed after I asked, so it stays open.`;
  }

  async ownerTap(actionId: string, by: 'owner-tap', tap?: { chatId?: string; messageId?: number }): Promise<OwnerTapResult> {
    this.memo = null; // the tap's writes must be visible to the next read
    const pm = /^cos:([prco]):([a-f0-9]{16})$/.exec(actionId);
    if (pm && by === 'owner-tap') return this.ownerPauseTap(pm[1], pm[2], tap);
    const m = /^cos:(unpark|confirm-done):(.+?)(?:~([0-9a-f]{6}))?(?:~([0-9a-f]{8}))?$/.exec(actionId);
    if (!m || by !== 'owner-tap') return 'ignored';
    const [, kind, conversationKey, shown, nonce] = m;
    const union = this.d.journal.loadUnion();
    const bs = foldBindingState(union).get(conversationKey);
    if (!bs?.bindingHlc) return 'ignored';
    const at = new Date(this.d.now()).toISOString();
    if (kind === 'unpark') { this.d.journal.emit(`lifecycle:${conversationKey}:${this.d.now()}`, buildLifecycleEvent(conversationKey, 'unpark', bs.bindingHlc, 'owner-tap', at)); return 'ok'; }
    // confirm-done (§1.3/§6): the owner confirms the JUDGMENT items; the deterministic items are re-checked
    // at tap time and must all pass, the lease must be live, and the verified close is recorded as a
    // `done-verified` check-event (owner-confirmed) before the lifecycle close — never a close on a stale checklist.
    // `tap`: a button under a message. The console's own tap names no message and always means now.
    const r = await this.confirmDoneCore(conversationKey, union, bs, at, (fresh) => {
      if (tap && !this.doneStands(fresh, conversationKey, nonce)) return 'project-changed';
      const p = boundProjects(fresh).find((x) => x.conversationKey === conversationKey);
      return p ? this.measuredCloseRefusal(p, shown ?? null) : null;
    });
    if (r === 'item-changed' || r === 'not-all-checked') {
      this.pendingNote.push({ kind: 'result', text: `${this.label(boundProjects(union).find((x) => x.conversationKey === conversationKey)!)}: not closed. ${r === 'item-changed' ? 'What agents measured has changed since that button was sent.' : 'An item still needs your own check.'}` });
      return 'ignored';
    }
    if (typeof r === 'object') { this.pendingNote.push({ kind: 'result', text: `${r.title}: not closed — these checks still fail: ${r.failing.join('; ')}.` }); return 'ignored'; }
    return r === 'ok' ? 'ok' : 'ignored';
  }

  /**
   * The shared Confirm-done steps (the note's button, the console PIN tap, the phone's Finish, and the Yes on the project's card). `recheck` runs on
   * a FRESH union after the gather (the only wait) and before anything is written; a refusal there writes nothing.
   */
  private async confirmDoneCore(conversationKey: string, union: UnionEntry[], bs: BindingState, at: string, recheck: ((fresh: UnionEntry[], ownCheck: string | null) => AppTapRefusal | 'not-live' | null) | null, tapRef?: string): Promise<'ok' | 'not-live' | 'no-project' | 'gather-failed' | 'not-recorded' | AppTapRefusal | { title: string; failing: string[] }> {
    if (!this.lease(this.d.now(), union).live) return 'not-live';
    const project = boundProjects(union).find((x) => x.conversationKey === conversationKey);
    if (!project || !bs.bindingHlc) return 'no-project';
    const cfg = this.d.config();
    const prev = foldProjectCheckState(union, conversationKey, this.stateCfg(cfg, project, conversationKey), new Date(this.d.now()), project.binding);
    let bundle: EvidenceBundle;
    try { bundle = await this.d.gather(project, prev); } catch { /* @silent-fallback-ok: an unreadable checklist cannot certify a close (P20); the tap is ignored and the note keeps the Confirm-done item */ return 'gather-failed'; }
    const deterministic = project.doneDefinition.filter((i) => i.kind === 'deterministic');
    const failing = deterministic.filter((i) => bundle.doneItems[i.id] !== 'pass');
    if (failing.length) return { title: this.label(project), failing: failing.map((i) => i.text) };
    // Refused before anything is written, so a refused tap leaves no owner-confirmed check behind (§2.5).
    if (recheck) {
      this.memo = null;
      let now: UnionEntry[];
      try { now = this.d.journal.loadUnion(); } catch { /* @silent-fallback-ok: nothing is written without re-reading the state; the caller is told */ return 'union-unreadable'; }
      const refusal = recheck(now, null);
      if (refusal) return refusal;
    }
    const verified = this.recordCheck(project, 'done-verified', 'owner-confirmed', evidenceHash(bundle), bundle.items.filter((i) => !i.unknown).map((i) => i.id).slice(0, 64), false, prev.netDiffHighWater, this.d.now(), bundle.doneItems);
    const ownCheck = this.lastCheckKey;
    if (verified === undefined) return 'not-recorded'; // the verified close must be on record BEFORE the project closes
    if (this.d.journal.awaitDurable) { try { await this.d.journal.awaitDurable(verified); } catch { /* @silent-fallback-ok: the verified check is not durable ⇒ nothing closes; the caller is told */ return 'not-recorded'; } }
    // The re-check runs AFTER the last wait and immediately before the close is written (no await between them), so
    // an Uncheck, a Reopen or a binding edit that landed during the gather or the durability wait refuses the close.
    if (recheck) {
      this.memo = null;
      let fresh: UnionEntry[];
      try { fresh = this.d.journal.loadUnion(); } catch { /* @silent-fallback-ok: nothing closes without re-reading the state; the caller is told */ return 'union-unreadable'; }
      const refusal = recheck(fresh, ownCheck);
      if (refusal) return refusal;
    }
    // The close itself is checked and made durable (work-door-project-rows §3.5): a refused close never answers "ok".
    const closed = this.d.journal.emit(`lifecycle:${conversationKey}:${this.d.now()}`, buildLifecycleEvent(conversationKey, 'closed', bs.bindingHlc, 'owner-tap', at, tapRef ? { tapRef } : {}));
    if (!(await this.durable(closed))) return 'not-recorded';
    this.memo = null;
    const initiativeId = bs.binding && typeof bs.binding.initiativeId === 'string' ? bs.binding.initiativeId : null;
    if (initiativeId) this.safe(() => { this.d.mirrorInitiativeStatus(initiativeId, 'completed'); return true; }, false);
    return 'ok';
  }

  /** Whether this machine runs the Chief of Staff's checks right now (holds the serving lease). */
  checksHere(): boolean { return this.safe(() => this.d.enabled(), false) && this.safe(() => this.d.holdsLease(), false); }

  /** The loop's tick interval in ms: the fastest rate it checks any project. */
  tickMs(): number { return Math.max(5, this.d.config().tickMinutes) * 60_000; }
  /** "Ask for an update" eligibility: one tick less a minute after the last check, the SAME rule for the run-now
   *  path and a queued request's tick (a tick that fires a little early still honours a request one tick old). */
  requestGapMs(): number { return this.tickMs() - 60_000; }

  /** The day the owner started a project again, by conversation key, from the restart list. */
  restartedOn(): Record<string, string> { return this.d.config().restartedOn; }

  /** Restarts started in the last tick interval, by ticks and by "Ask for an update" alike (one shared budget). */
  private restartTimes: number[] = [];
  private checkNowRunning = false;
  private tickWaiting = false;
  private recentRestarts(now: number): number {
    this.restartTimes = this.restartTimes.filter((t) => now - t < this.requestGapMs());
    return this.restartTimes.length;
  }

  /**
   * "Ask for an update" (work-door-project-rows §3.2). On the serving-lease holder, idle, with the last check at
   * least one tick old: one check of this project now — settleOpen, then exactly checkProject() under the tick's
   * lease and grace-tick rules. Otherwise a replicated `check-requested` record the holder's next eligible tick
   * honours. Never refused for timing; it approves nothing.
   */
  async checkNow(conversationKey: string, by: 'owner-tap' | 'chief-of-staff', opts: { now?: boolean } = {}): Promise<CheckNowResult> {
    if (!this.safe(() => this.d.enabled(), false)) return { ok: false, reason: 'chief-of-staff-off' };
    this.memo = null;
    let union: UnionEntry[];
    try { union = this.d.journal.loadUnion(); } catch { /* @silent-fallback-ok: nothing is checked without reading the state; the caller gets a named 503 */ return { ok: false, reason: 'union-unreadable' }; }
    // Done is the close record, not a verdict (a done-verified check under a lapsed check-in lease is still open).
    const bs = foldBindingState(union).get(conversationKey);
    if (!bs?.bindingHlc || !bs.confirmed || !bs.binding) return { ok: false, reason: 'no-project' };
    if (bs.closed) return { ok: false, reason: 'done' };
    const p = boundProjects(union).find((x) => x.conversationKey === conversationKey);
    if (!p || !p.binding.bindingHlc) return { ok: false, reason: 'no-project' };
    if (p.binding.pausedBy) return { ok: false, reason: 'paused' };
    const cfg = this.d.config();
    const now = this.d.now();
    const prev = foldProjectCheckState(union, conversationKey, { ...this.stateCfg(cfg, p, conversationKey), includeInspections: true }, new Date(now), p.binding);
    // `now`: an owner's restore is recomputed at once, not at the next eligible tick.
    const eligibleAt = prev.lastCheckAt && !opts.now ? Date.parse(prev.lastCheckAt) + this.requestGapMs() : now;
    const runHere = !this.ticking && this.safe(() => this.d.holdsLease(), false) && now >= eligibleAt;
    if (!runHere) {
      // A request already waiting (newer than the last check) is enough: one check answers every request older than it.
      const waiting = p.binding.lastCheckRequestHlc !== null && (!prev.lastCheckHlc || compareHlc(p.binding.lastCheckRequestHlc, prev.lastCheckHlc) > 0);
      if (!waiting) {
        const r = this.d.journal.emit(`lifecycle:${conversationKey}:${now}`, buildCheckRequestedEvent(conversationKey, p.binding.bindingHlc, by, new Date(now).toISOString()));
        if (!(await this.durable(r))) return { ok: false, reason: 'not-recorded' };
        this.memo = null;
      }
      return { ok: true, queued: true, eligibleAt: new Date(Math.max(now, eligibleAt)).toISOString() };
    }
    this.ticking = true; this.checkNowRunning = true;
    try {
      await this.settleOpen(union);
      const lease = this.lease(now, union);
      const graceTick = newestTickMachine(union) !== null && newestTickMachine(union) !== this.d.machineId;
      this.dirty.delete(conversationKey);
      const r = await this.checkProject(p, union, prev, lease.live && !graceTick, cfg, this.recentRestarts(now), now, this.facetFor(conversationKey));
      if (r.restarted) this.restartTimes.push(now);
      this.memo = null;
      if (this.unreadTries.get(conversationKey) === now) return { ok: false, reason: 'unreadable' };
      let after: UnionEntry[];
      try { after = this.d.journal.loadUnion(); } catch { /* @silent-fallback-ok: an unreadable re-read reports the check as not recorded */ return { ok: false, reason: 'not-recorded' }; }
      const st = foldProjectCheckState(after, conversationKey, { ...this.stateCfg(cfg, p, conversationKey), includeInspections: true }, new Date(now), p.binding);
      if (!st.lastCheckAt || st.lastCheckAt === prev.lastCheckAt) return { ok: false, reason: 'not-recorded' };
      return { ok: true, queued: false, checkedAt: st.lastCheckAt };
    } catch (e) { /* @silent-fallback-ok: a throwing check is logged and reported as not recorded; the next tick retries */
      this.d.log?.(`[chief-of-staff] check-now failed for ${conversationKey}: ${(e as Error)?.message}`);
      return { ok: false, reason: 'not-recorded' };
    } finally {
      this.ticking = false; this.checkNowRunning = false;
      if (this.tickWaiting) { this.tickWaiting = false; void this.tick(); }
    }
  }

  /**
   * The owner's phone pauses or resumes a project (work-door-project-rows §3.4). The CALLER has proven the owner's
   * own presence-signed tap over the exact line; this writes the same owner-pause / owner-resume event a Telegram
   * tap writes. Every proven tap is recorded, even when the local fold already agrees (a decision made before
   * replication arrives is never lost); `tapId` is the tap's own nonce, so one tap decides once.
   */
  async appPause(input: { conversationKey: string; action: 'pause' | 'resume'; who: string; note: string | null; deviceId: string; tapId: string }): Promise<AppTapResult> {
    const v = this.appTapPrecheck({ conversationKey: input.conversationKey, kind: input.action });
    if (!v.ok) return v;
    const bs = v.bs;
    const at = new Date(this.d.now()).toISOString();
    const quote = input.note && input.note.length > 0 ? input.note : (input.action === 'pause' ? APP_PAUSE_QUOTE : APP_RESUME_QUOTE);
    const rec: OwnerPauseRecord = { who: input.who || 'owner', at, quote, messageRef: `${APP_MESSAGE_REF_PREFIX}${input.deviceId}` };
    const r = this.d.journal.emit(`lifecycle:${input.conversationKey}:${this.d.now()}`, buildOwnerPauseEvent(input.conversationKey, input.action === 'pause' ? 'owner-pause' : 'owner-resume', bs.bindingHlc!, rec, input.tapId));
    if (!(await this.durable(r))) return { ok: false, reason: 'write-failed' };
    this.memo = null;
    this.clearAsksFor(input.conversationKey);
    return { ok: true, bs };
  }

  /**
   * The owner's phone checks or unchecks one judged done item (work-door-project-rows §3.3). The CALLER has proven
   * the owner's presence-signed tap over a line naming the project, the item, its checkRef and the value. Recorded
   * every time (never dropped because the local fold agrees). It never closes the project: Finish does.
   */
  async appItemCheck(input: { conversationKey: string; itemId: string; checkRef: string; checked: boolean; who: string; deviceId: string; tapId: string }): Promise<AppTapResult> {
    const v = this.appTapPrecheck({ conversationKey: input.conversationKey, kind: 'item', itemId: input.itemId, checkRef: input.checkRef });
    if (!v.ok) return v;
    const at = new Date(this.d.now()).toISOString();
    const r = this.d.journal.emit(`lifecycle:${input.conversationKey}:${this.d.now()}`, buildOwnerItemCheckEvent(input.conversationKey, v.bs.bindingHlc!, { who: input.who || 'owner', at, messageRef: `${APP_MESSAGE_REF_PREFIX}${input.deviceId}`, itemId: input.itemId, checked: input.checked, checkRef: input.checkRef }, input.tapId));
    if (!(await this.durable(r))) return { ok: false, reason: 'write-failed' };
    this.memo = null;
    return { ok: true, bs: v.bs };
  }

  /**
   * Finish from the owner's phone (work-door-project-rows §3.5): the shared Confirm-done steps, refused unless the
   * binding is the one the owner saw and every owner-judged item carries the owner's check — re-verified on a fresh
   * read after the evidence gather, before anything is written.
   */
  async appFinish(input: { conversationKey: string; bindingRef: string }): Promise<AppTapResult | { ok: false; reason: 'checks-fail'; failing: string[] } | { ok: false; reason: 'chief-of-staff-paused' | 'gather-failed' | 'not-recorded' }> {
    const v = this.appTapPrecheck({ conversationKey: input.conversationKey, kind: 'finish', bindingRef: input.bindingRef });
    if (!v.ok) return v;
    let union: UnionEntry[];
    try { union = this.d.journal.loadUnion(); } catch { /* @silent-fallback-ok: nothing closes without reading the state */ return { ok: false, reason: 'union-unreadable' }; }
    const r = await this.confirmDoneCore(input.conversationKey, union, v.bs, new Date(this.d.now()).toISOString(), (fresh) => {
      const again = this.finishTarget(fresh, input.conversationKey, input.bindingRef);
      return again.ok ? null : again.reason;
    });
    this.memo = null;
    if (r === 'ok') return { ok: true, bs: v.bs };
    if (typeof r === 'object') return { ok: false, reason: 'checks-fail', failing: r.failing };
    if (r === 'not-live') return { ok: false, reason: 'chief-of-staff-paused' };
    if (r === 'no-project') return { ok: false, reason: 'no-project' };
    if (r === 'gather-failed' || r === 'not-recorded') return { ok: false, reason: r };
    return { ok: false, reason: r };
  }

  /**
   * What a phone tap may act on, checked BEFORE the owner's Face ID is spent (the challenge route) and again before
   * writing. Pure reads; writes nothing.
   */
  appTapPrecheck(input: { conversationKey: string; kind: 'pause' | 'resume' | 'item' | 'finish'; itemId?: string; checkRef?: string; bindingRef?: string }): AppTapResult {
    this.memo = null;
    let union: UnionEntry[];
    try { union = this.d.journal.loadUnion(); } catch { /* @silent-fallback-ok: nothing is written without reading the current state; the caller gets a named 503 */ return { ok: false, reason: 'union-unreadable' }; }
    if (input.kind === 'finish') return this.finishTarget(union, input.conversationKey, input.bindingRef ?? '');
    const bs = foldBindingState(union).get(input.conversationKey);
    if (!bs?.bindingHlc || !bs.confirmed || !bs.binding) return { ok: false, reason: 'no-project' };
    if (input.kind === 'pause' && bs.closed) return { ok: false, reason: 'done' };
    if (input.kind === 'resume' && !bs.pausedBy) return { ok: false, reason: 'not-paused' };
    if (input.kind === 'item') {
      if (bs.closed) return { ok: false, reason: 'done' };
      const item = itemOf(bs, input.itemId ?? '');
      if (!item) return { ok: false, reason: 'no-item' };
      if (item.kind !== 'judgment') return { ok: false, reason: 'not-owner-judged' };
      const list = Array.isArray(bs.binding.doneDefinition) ? bs.binding.doneDefinition as Array<Record<string, unknown>> : [];
      if (list.filter((d) => d && d.id === item.id).length > 1) return { ok: false, reason: 'duplicate-item-id' };
      if (doneItemCheckRef(String(bs.binding.goal ?? ''), item.id, item.text) !== input.checkRef) return { ok: false, reason: 'item-changed' };
    }
    return { ok: true, bs };
  }

  /** Finish's target: open, the binding the owner saw, every owner-judged item checked by the owner. */
  private finishTarget(union: UnionEntry[], conversationKey: string, bindingRef: string): AppTapResult {
    const bs = foldBindingState(union).get(conversationKey);
    if (!bs?.bindingHlc || !bs.confirmed || !bs.binding) return { ok: false, reason: 'no-project' };
    if (bs.closed) return { ok: false, reason: 'done' };
    const [binding, shown] = bindingRef.split('--');
    if (hlcKey(bs.bindingHlc) !== binding) return { ok: false, reason: 'project-changed' };
    const p = boundProjects(union).find((x) => x.conversationKey === conversationKey);
    const m = p ? this.measuredFor(p, true, this.d.now()) : null;
    if (p && this.measuredCloseRefusal(p, shown ?? null) === 'item-changed') return { ok: false, reason: 'item-changed' };
    // Items agents measured as met are covered by the tap; every other judged item still needs the owner's own check.
    const met = new Set(m?.active ? m.items.filter((i) => i.state === 'evidence-met').map((i) => i.itemId) : []);
    const list = Array.isArray(bs.binding.doneDefinition) ? bs.binding.doneDefinition as Array<Record<string, unknown>> : [];
    // An item whose id is shared cannot be checked on its own; the binding-scoped Finish confirms it, as Confirm-done does.
    const ids = new Map<string, number>();
    for (const d of list) if (d) ids.set(String(d.id), (ids.get(String(d.id)) ?? 0) + 1);
    const missing = list.filter((d) => d && d.kind === 'judgment' && (d.certify ?? 'owner-confirms') === 'owner-confirms' && ids.get(String(d.id)) === 1 && !bs.ownerChecks[String(d.id)] && !met.has(String(d.id)));
    if (missing.length) return { ok: false, reason: 'not-all-checked' };
    return { ok: true, bs };
  }

  /** Accepted AND durable, or false (the caller tells the owner it did not happen). */
  private async durable(r: { outcome: string; seq?: number }): Promise<boolean> {
    if (r.outcome !== 'emitted' && r.outcome !== 'accepted') return false;
    if (r.seq !== undefined && this.d.journal.awaitDurable) {
      try { await this.d.journal.awaitDurable(r.seq); } catch { /* @silent-fallback-ok: not durable ⇒ the owner is told to tap again; a second tap is a new decision, recorded once */ return false; }
    }
    return true;
  }

  /** The project's short name: its real title when one exists, else the goal's lead cut at a word boundary. */
  private label(p: BoundProject): string {
    const t = this.safe(() => this.d.projectTitle?.(p) ?? null, null);
    return typeof t === 'string' && t.trim() ? cutAtWord(t, 60) : shortProjectTitle(p.goal, 60);
  }

  /** A project link only when it opens on a phone (https); a localhost or missing link is no link. */
  private projectUrl(conversationKey: string): string | null {
    const u = this.safe(() => this.d.projectUrl?.(conversationKey) ?? null, null);
    return typeof u === 'string' && /^https:\/\//.test(u) ? u : null;
  }

  /** One "looks finished, needs your OK" item: the project's name, what passed, the judgment item(s) quoted, its link, and a button that names it. */
  private confirmItem(p: BoundProject, checksPassed: number, m: MeasuredProject): NoteItem {
    const title = this.label(p);
    const checked = p.binding?.ownerChecks ?? {};
    const met = m.active ? m.items.filter((i) => i.state === 'evidence-met') : [];
    const sig = this.closeSig(m);
    const judgment = p.doneDefinition.filter((i) => i.kind === 'judgment' && !checked[i.id] && !met.some((x) => x.itemId === i.id)).map((i) => String(i.text ?? '').trim()).filter(Boolean);
    return {
      kind: 'needs-you', text: checksPassed > 0 ? `${title}: every automatic check passes; needs your OK.` : `${title}: says it is done; it has no automatic checks, so it needs your OK.`,
      action: { label: 'Done', id: `cos:confirm-done:${p.conversationKey}${sig ? `~${sig.slice(0, 6)}` : ''}` },
      ask: { project: p.conversationKey, verdict: 'waiting-on-user', until: 'owner' },
      confirm: { title, checksPassed, judgment, ...(met.length ? { measured: met.map((i) => ({ text: i.text, evidence: i.report?.evidence ?? '' })) } : {}), url: this.projectUrl(p.conversationKey) },
    };
  }

  private safe<T>(fn: () => T, fallback: T): T { try { return fn(); } catch { /* @silent-fallback-ok: loop deps resolve to the safe side (disabled / not holder / no mirror) */ return fallback; } }
}

/** §2.5 bundle bound: cost-driven (see the spec's derivation). */
export const JUDGE_BUNDLE_BYTES = 48 * 1024;


/** Deterministic ±10% jitter seed per conversation (so due times spread without state). */
function jitterFor(conversationKey: string): number {
  const h = crypto.createHash('sha256').update(conversationKey).digest();
  return h[0] / 255;
}
