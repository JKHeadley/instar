/**
 * Server wiring for the trust journey's account path (stage 0 part B): builds the store on the
 * right sink, the direct-chat ports, the per-change appliers (each re-checks the proof for its exact
 * change), the change-log writer and the load-time proof check. Routes reach it as
 * `ctx.trustAccountPath`.
 */
import { createTaskSteps, TASK_STEP_KIND, TASK_STEP_TOOL, taskStepSentence, type TaskStepAnswer, type TaskStepRequest, type TaskStepWorker } from './taskStep.js';
import fs from 'node:fs';
import { SafeFsExecutor } from '../SafeFsExecutor.js';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { waitingResumeAtMs, retiredWaitingIds, tuned } from './prDescriptionTuning.js';
import { REPLICATED_RECORD_MAX_ENTRY_BYTES } from '../CoherenceJournal.js';
import type { AdaptiveTrust } from '../AdaptiveTrust.js';
import type { AutonomyProfileManager } from '../AutonomyProfileManager.js';
import type { TrustRecovery } from '../TrustRecovery.js';
import type { OperationMutability, TrustLevel } from '../ExternalOperationGate.js';
import type { AutonomyProfileLevel } from '../types.js';
import {
  APPROVABLE_CONFIG_PATCH_KEYS, boardPolicyRaises, configPatchRaises, isKnownTrustLevel, isTrustLevelRaise, mergedConfigValue, profileRaises,
  proofCovers, proposalHashOf, slackRoleRaises, type OperatorProof,
} from '../TrustRaiseGuard.js';
import { AccountPathService, proofSubject, type DeviceDirectory, type DirectChatPort, type ProposeResult, type ReceiptOutcome } from './AccountPathService.js';
import { baselineClaimKey, LocalFileTrustSink, TrustJourneyStore, TRUST_JOURNEY_STORE_KEY, TRUST_GRANT_RECORD_KIND, recordConversation, type TrustChange, type TrustRecord, type TrustRecordSink } from './TrustJourneyStore.js';
import { checkTrustProfileAgainstLog, TrustChangeLogWriter, type Narrowed } from './proofCheck.js';
import { decideAdmission, type AdmissionDecision } from './admission.js';
import { isReminderCreate, reminderToPause } from './ownReminders.js';
import { TrustOutcomeLog } from './TrustOutcomeLog.js';
import { planLegacyImport, writeLegacyKindsFile } from './legacyImport.js';
import { actionIdentityOf, deriveEffect, pairedThreadlineApprovalScope, POOLED_THREADLINE_SEND_SERVICE, requiresOwnerProofForSameLevelGrant, standingGrantRepositories, trustGrantProofSubject, type DerivedEffect } from '../../data/effect-kinds.js';
import { TELEGRAM_APPROVE_TAP_DEFAULT, type AdapterKind, type Receipt } from './accountPath.js';
import type { PrDescriptionApprovalRecord, PrDescriptionReadbackRecord } from './TrustJourneyStore.js';
import {
  bodyOnlyUpdate, bodySha, descriptionTarget, diffCardHeader, escapedTitle, fitDiffCard, headerForEscapedTitle, readLivePullRequest,
  tooLargeChangeMessage, fullDiffMarkdown, fullDiffCardEntries, diffEntries, BASELINE_CHANGED, BASELINE_TAKEN_WAITING, OWNER_QUEUE_WAITING, BASELINE_UNREADABLE_KEPT, HANDOVER_PENDING_KEPT, NOT_KEPT_MESSAGES, BASELINE_TAKEN_REPLACEMENT_CARD, BASELINE_REPLACES_NOTICE, NO_CHANGE, BASELINE_UNREADABLE_NO_ACCESS, reinvokeText,
  DIFF_CARD_FOOTER, PR_ADMISSION_DEADLINE_LOCAL_MS, DELIVERY_RESERVE_SAMPLES, deliveryReserve, descriptionReadBudgetMs,
  type DescriptionTarget, type LivePullRequest, type LiveRead,
} from './prDescriptionDiff.js';

/** With no lease epoch source the agent runs on one machine with no serving lease: every fenced write carries this epoch. */
export const SINGLE_MACHINE_LEASE_EPOCH = 0;

/** bound-board-policy-approval row 2: the card text's hash, bound into the change. */
const sha256Hex = (s: string): string => createHash('sha256').update(s).digest('hex');

/** The journal-backed sink: every record goes through the replicated emitter and is awaited durable. */
export function journalSink(deps: {
  emit: (recordKey: string, build: (hlc: unknown, origin: string) => Record<string, unknown> | null) => { outcome: string; seq?: number };
  awaitDurable: (seq: number) => Promise<unknown>;
  loadUnion: () => Array<{ recordKey: string; data: Record<string, unknown> }>;
}): TrustRecordSink {
  return {
    description: `replicated store ${TRUST_JOURNEY_STORE_KEY} (${TRUST_GRANT_RECORD_KIND})`,
    async append(recordKey, rec) {
      const r = deps.emit(recordKey, (hlc, origin) => ({ ...rec, recordKey, hlc, op: 'put', origin }));
      if (r.outcome !== 'emitted' || r.seq === undefined) return false; // a no-op is a failed write
      try { await deps.awaitDurable(r.seq); return true; } catch { return false; } // @silent-fallback-ok: false refuses the action
    },
    loadAll() {
      return deps.loadUnion().map(({ recordKey, data }) => ({ ...data, recordKey }) as unknown as TrustRecord);
    },
  };
}

export interface TrustJourneyRuntimeDeps {
  stateDir: string;
  configPath: string;
  runtimeConfig: Record<string, unknown>;
  installationId: string;
  sink?: TrustRecordSink;
  /** Where outcome rows go (the `trustJourneyOutcomes` store); absent uses a local file. */
  outcomeSink?: TrustRecordSink;
  adaptiveTrust: AdaptiveTrust | null;
  autonomyManager: AutonomyProfileManager | null;
  trustRecovery: TrustRecovery | null;
  telegram: {
    sendOwnerDirect(text: string, replyTo?: number): Promise<{ messageId: number } | null>; getOwnerUserId(): number | undefined;
    /** Posts into one topic of the agent's own group (no topic: the general one); absent, cards stay typed. */
    sendTopicCard?(topicId: number | null, text: string, opts: { button?: { text: string; data: string }; replyTo?: number }): Promise<{ chatId: string; messageId: number; topicId: number } | null>;
    /** The topic of the session bound as `raisedBy` (`sid:<id>`), or null. */
    topicForCaller?(raisedBy: string): number | null;
  } | null;
  slack: { openDm(userId: string): Promise<string | null>; post(channel: string, text: string, threadTs?: string): Promise<string | null> } | null;
  slackOwnerUserId: () => string | null;
  slackRole?: (mode: 'register' | 'approve', slackUserId: string, displayName: string, role: string) => Promise<void>;
  boardPolicy?: { current(): string; set(policy: string, proof: OperatorProof): Promise<boolean> };
  /**
   * docs/specs/bound-board-policy-approval.md: the Work Board side of the bound approval. `check` is the exact-cohort
   * and base check (rows 1, 3); `apply` writes the bound record durably and reports whether it is in force (row 4);
   * `voidConsumption` writes the void record (row 9); `rebuild` builds a fresh change from the live board (row 3 refresh).
   */
  boardPolicyBound?: import('./boundBoardPolicyPort.js').BoundPolicyPort;
  /** Is this machine the serving-lease holder (single machine: always true). */
  holdsLease: () => boolean;
  /**
   * The current serving-lease epoch (LeaseCoordinator.currentEpoch), read with the lease re-check before a description
   * dispatch and again by the store when the dispatch is written (section 3, F1). Absent: a single machine with no lease
   * (SINGLE_MACHINE_LEASE_EPOCH). Returning null (unknown) refuses the dispatch.
   */
  leaseEpoch?: () => number | null;
  /**
   * Round 10: when this machine began holding `epoch`, if the lease layer knows it. Absent: the time this process first saw
   * itself holding that epoch (conservative: a restart waits the handover again, which also covers its own pre-restart writes).
   */
  leaseHeldSinceMs?: (epoch: number) => number | null;
  /**
   * Round 11: true once the previous lease holder's last trust-journal entry is applied here, judged from a journal
   * exchange completed after `sinceMs` (PrDescriptionHandover.caughtUp). Round 14: null, or absent, means only that no
   * evidence source exists (trust records do not replicate, the default): the `baselineHandoverMs` timer from
   * `leaseHeldSinceMs` is then the fallback, an unproven gap whose backstop is the readback's conflict report (spec §3 J
   * and Residuals). Where a source exists, no exchange yet is false (pending), never null.
   */
  handoverCaughtUp?: (sinceMs: number) => boolean | null;
  /**
   * Round 14: when the machines the handover waits on were last heard (PrDescriptionHandover.lastHeardMs), or null when
   * none has exchanged since boot. A request kept as handover-pending is raised to the Chief of Staff once nothing has
   * been heard for `handoverUnreachableSyncIntervals` × `handoverSyncIntervalMs`; it is never dispatched on that account.
   */
  handoverLastHeardMs?: () => number | null;
  /** This machine's id (legacy grants apply on the machine whose gate config they reproduce). */
  machineId?: string;
  /** Inputs to the one-time legacy import (decision 9); absent skips the import. */
  legacyImport?: { gateEnabled: boolean; gateServices: string[]; readOnlyServices: string[]; logServices: () => string[]; mcpServers: () => string[]; alreadyImported: () => boolean; markImported: () => boolean };
  notifyOwner?: (text: string) => Promise<void>;
  /** Decision 5 amendment, Change A: the Threadline trust profile's display name and fingerprint, for the plain card sentence. */
  peerProfile?: SummaryLookups['peerProfile'];
  /** Read-only paired acknowledgment resolver. It derives the peer from server-owned ack references. */
  ackPeerProfile?: SummaryLookups['ackPeerProfile'];
  log?: (event: string, detail: Record<string, unknown>) => void;
  /**
   * Rounds 9 and 10: delivers one re-invocation message to the asking session (by its session name, a delivery hint only;
   * the message carries the approved body and no capability). True only when delivered to a session this machine owns at
   * delivery time (round 10, ownership-gated); false otherwise. Absent: an approved kept edit goes straight to the Chief.
   */
  reinvoke?: (session: string, text: string) => Promise<boolean>;
  /** Description route: the server's GitHub read credential (githubRuntime.ts). Absent: no description diff card. */
  githubToken?: () => string | null;
  /** The `githubReader`: reads a live pull request within a deadline. Defaults to the GitHub REST read with `githubToken`. */
  githubReader?: (repository: string, prNumber: number, deadlineMs: number) => Promise<LiveRead>;
  /** Called after a description edit is recorded as dispatched, so the readback schedules it. */
  onDescriptionDispatch?: () => void;
  /** Called with each readback this runtime records itself (a dispatch-time read settling an earlier edit). */
  onDescriptionReadback?: (record: PrDescriptionReadbackRecord) => void;
  /**
   * Section 3, full-diff card: publishes the complete diff and returns its id and link: a private view, or, where no private
   * viewer is available, an attached document on the existing documents surface (round 6). Null when neither is available
   * (then an indivisible oversized edit answers `too-large-change`, and readiness keeps the guard in observe mode).
   */
  publishFullDiff?: (title: string, markdown: string) => Promise<{ viewId: string; url: string } | null> | { viewId: string; url: string } | null;
}

/** A server-carried split's answer (section 3). */
export type SplitResult = { ok: true; splitId: string; first: ProposeResult }
  /** Round 7: the description could not be read just now; the server kept the split and starts it itself (its own bounded drain). */
  | { ok: true; kept: true; waitId: string; detail: string }
  | { ok: false; status: number; error: string; detail: string };

/** One admission's options (the description route spec). */
export interface AdmitOptions {
  /**
   * The caller's deadline in milliseconds from `startedAt` (section 3, Budget): the hook's 8 s abort, or 6 s on a forwarded
   * call. Absent uses the local deadline. The live read gets this minus the time spent minus the delivery reserve.
   */
  deadlineMs?: number;
  /** The calling session: stored on a description dispatch as a delivery hint for the readback, with no authority. */
  caller?: string;
  /** When the call arrived, before any wait for the per-pull-request lock; the read budget counts from here. */
  startedAt?: number;
  /** Who raised the request, as the calling session named itself: recorded on the card's request as a label only (main's admission origin). */
  raisedBy?: string;
  /** Durable conversation key that owns the request, when the server verified one. */
  originConversation?: string;
  /** The machine the session runs on found its own note: this conversation made the reminder it now pauses. */
  ownReminderPause?: boolean;
  /** Resolve the conversation only when this admission needs to store a request or deferred record. */
  resolveConversation?: () => Promise<string | undefined>;
}

export interface TrustAccountPathRuntime {
  readonly store: TrustJourneyStore;
  readonly service: AccountPathService;
  /** Is this machine the serving-lease holder (only the holder decides approvals). */
  holdsLease(): boolean;
  /** The server binds its paired-device registry here once it exists (app-trust-approval). */
  bindDevices(devices: DeviceDirectory | null): void;
  propose(change: TrustChange, opts?: { originConversation?: string }): Promise<ProposeResult>;
  /** One approved task step (taskStep.ts): decided here on the lease holder, otherwise sent to it once. */
  taskStep(r: TaskStepRequest, conversation: string): Promise<TaskStepAnswer>;
  /** The same from another machine of this agent; `machine` is the proven sender. Never sent on. */
  taskStepFor(r: TaskStepRequest, worker: TaskStepWorker): Promise<TaskStepAnswer>;
  bindTaskStepForward(fn: (r: TaskStepRequest, conversation: string) => Promise<TaskStepAnswer>): void;
  /** A receipt from an adapter's own inbound path on this machine. */
  ingest(r: Receipt): Promise<ReceiptOutcome>;
  /** An Approve tap from Telegram; answers the words to show the person who tapped. */
  tap(t: Receipt, verified: boolean): Promise<string>;
  /** Peer-committed records (the holder consumes receipts written elsewhere). */
  onPeerRecords(records: Array<{ recordKey: string; data: Record<string, unknown> }>): Promise<void>;
  checkAtLoad(): Promise<Narrowed[]>;
  /** Admission for one MCP tool call (decision 13): runs the ask when one is needed. */
  admit(toolName: string, toolInput: unknown, opts?: AdmitOptions): Promise<{ decision: AdmissionDecision; effect: DerivedEffect | null; ask?: ProposeResult }>;
  /**
   * Section 3, server-carried split parts: stores the remaining parts and proposes part 0's card. Each later part is proposed
   * automatically once the previous part reads back as `match` (onDescriptionMatch), and each still needs the owner's approval.
   */
  proposeSplit(toolName: string, repository: string, prNumber: number, parts: string[], raisedBy?: string, originConversation?: string): Promise<SplitResult>;
  /** Called with every `match` readback: proposes the next part of a server-carried split, if this approval was a part. */
  onDescriptionMatch(approvalId: string): Promise<ProposeResult | null>;
  /**
   * Called with every terminal readback, match or not (round 6, No Manual Work): each request that was refused because this
   * approval held its baseline, and was kept as `pr-description-waiting`, is proposed by the server itself once no
   * unsettled dispatch holds that baseline. Returns the asks proposed.
   */
  onDescriptionSettled(approvalId: string): Promise<ProposeResult[]>;
  /**
   * Round 7, Accepted Intake Must Drain: one pass over every kept request (waiting on a held baseline, on the person's
   * full queue, or on a description that could not be read). Each has its own bounded retry with exponential backoff
   * (waitingRetryStartMs doubling to waitingRetryCapMs, at most waitingMaxAttempts failed reads), independent of any
   * settlement, and ends in a recorded terminal state (`proposed` or `gave-up`). Run on the lead machine by the readback's
   * 30-second pass. Returns the asks proposed and the requests given up, for the Chief's item.
   */
  /**
   * Round 8, Verify the State (claim release): proof that a baseline claim's claimant can no longer dispatch, or null when
   * there is none. `epoch-moved`: the lease epoch it claimed under has ended (the store refuses its dispatch). `process-
   * restarted`: the claim names another server process (its boot nonce), so its caller is gone. `admission-ended`: this
   * process made it and the claiming call has returned without a resolution. A claim whose call is still running in this
   * process is never released, however old.
   */
  claimantGone(claim: { approvalId: string; leaseEpoch: number; claimant?: string }): 'epoch-moved' | 'process-restarted' | 'admission-ended' | null;
  drainWaiting(nowMs?: number): Promise<{ asks: ProposeResult[]; gaveUp: Array<{ waitId: string; repository: string; prNumber: number; outcome: string }> }>;
  /**
   * Round 9, Accepted Intake Must Drain (through dispatch): re-invokes the asking session for every approved, unused kept
   * or split edit, bounded (reinvokeAfterMs, reinvokeBackoffMs, reinvokeMaxAttempts); `unreached` ones go to the Chief.
   */
  reinvokeApproved(nowMs?: number): Promise<{ reinvoked: string[]; unreached: Array<{ approvalId: string; repository: string; prNumber: number; text: string }> }>;
  /** Description route: reads a live pull request with the server's credential (the readback and readiness use it too). */
  readPullRequest(repository: string, prNumber: number, deadlineMs: number): Promise<LiveRead>;
  /** Description route: the readback and readiness the server runs beside this runtime (bound at startup; absent in tests that do not need them). */
  prDescription: { readback?: import('./prDescriptionReadback.js').PrDescriptionReadback; readiness?: import('./prDescriptionReadiness.js').PrDescriptionReadiness; canary?: import('./prDescriptionCanary.js').PrDescriptionCanary };
  /** The one-time legacy import plus the hook's fallback file. */
  importLegacyAndWriteFallback(): Promise<{ imported: number; fileWritten: boolean; skipped?: string }>;
  /** bound-board-policy-approval: builds the exact-cohort change from the live board (absent where the board is not wired). */
  boundPolicy?: import('./boundBoardPolicyPort.js').BoundPolicyPort;
  /** A one-line notice to the owner's direct chat (bound-board-policy-approval row 11). */
  notifyOwner?(text: string): Promise<void>;
  /** Identity is checked separately at dispatch; this is the current operation policy revision. */
  threadlineStandingPolicyRevision?(pooled?: boolean): string | null;
}

/** An agent-supplied name, shown quoted so it can never read as the card's own words. */
/** bound-board-policy-approval row 9: the request window ceiling (a code constant; Identity may only shorten it). */
export const BOUND_TTL_CEILING_MS = 12 * 3_600_000;
/** Row 3: refreshes inside one window before a stale tap stops producing new cards. */
export const BOUND_REFRESH_MAX = 3;
/** Row 9: how often recovery looks at this machine's unfinished bound consumptions. */
export const BOUND_RECOVERY_TICK_MS = 60_000;

const q = (v: string) => `"${v.replace(/[\u0000-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ').slice(0, 120)}"`;

/** What the summary may look up to name a target in plain words. A label only: it never changes what is approved. */
export interface SummaryLookups {
  /**
   * Decision 5 amendment, Change A: a Threadline peer's display name and fingerprint from the trust profile, looked up by
   * the name or fingerprint the tool call names. Null when no profile exists.
   */
  peerProfile?: (agentNameOrFingerprint: string) => { displayName?: string | null; fingerprint?: string | null } | null;
  /** Resolves threadline_ack ackRefs through the server-owned paired-ack ledger. */
  ackPeerProfile?: (input: Record<string, unknown>) => { displayName?: string | null; fingerprint?: string | null } | null;
}

/** A peer- or tool-supplied word shown on a card: no control or reordering characters, bounded. */
const plainWord = (v: string, max = 80) => v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const looksLikeFingerprint = (v: string) => /^[0-9a-f]{16,}$/i.test(v);
const shortFingerprint = (fp: string) => `the agent with fingerprint ${fp.slice(0, 8).toLowerCase()}`;
/** The same repository shape the effect table accepts for a GitHub entry (effect-kinds.ts). */
const repositoryOf = (v: unknown): string | null => (typeof v === 'string' && v === v.trim() && /^[a-z0-9-]+\/[a-z0-9_.-]+$/i.test(v) && !v.endsWith('/.') && !v.endsWith('/..') ? v : null);

/**
 * Decision 5 amendment, Change A (plain wording): one plain sentence naming the action's effect and its target. The raw
 * input is never shown here; it stays on the request record (`change.input`), and the proposal hash covers it, so an
 * approval still binds the exact action. Similar actions to different targets read differently because the target is named.
 */
export function oneActionSentence(change: { toolName: string; effectKind: string; input: string }, lookups: SummaryLookups = {}): string {
  let input: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(change.input);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) input = parsed as Record<string, unknown>;
  } catch { /* @silent-fallback-ok: an unreadable input gets the fallback sentence; the record keeps the exact input */ }
  if (change.toolName === TASK_STEP_TOOL) return taskStepSentence(input, plainWord);
  const parts = change.toolName.split('__');
  const service = parts.length >= 3 && parts[0] === 'mcp' ? parts[1] : '';
  const action = parts.length >= 3 && parts[0] === 'mcp' ? parts.slice(2).join('_') : change.toolName;
  // For a fingerprint only the profile that carries this fingerprint counts, never an entry that merely has it as its name.
  const profileOf = (ref: string): ReturnType<NonNullable<SummaryLookups['peerProfile']>> => {
    try {
      const p = lookups.peerProfile?.(ref) ?? null;
      return p && looksLikeFingerprint(ref) && p.fingerprint !== ref ? null : p;
    } catch { return null; } // @silent-fallback-ok: a failed lookup names the peer by what the call gave
  };
  // threadline.modify: threadline_send names its peer by name or fingerprint.
  if (service === 'threadline' && action === 'threadline_send' && typeof input.agentId === 'string' && plainWord(input.agentId)) {
    const ref = input.agentId.trim();
    const profile = profileOf(ref);
    const name = profile?.displayName ? plainWord(profile.displayName) : '';
    const fp = profile?.fingerprint ? plainWord(profile.fingerprint, 128) : looksLikeFingerprint(ref) ? ref : '';
    if (name && !looksLikeFingerprint(name)) return `Send a message to ${name}.`;
    if (fp) return `Send a message to ${shortFingerprint(fp)}.`;
    return `Send a message to an agent named ${q(plainWord(ref))}.`;
  }
  // The card names the agent the tool acts on: a fingerprint counts before a name, and an odd one names nobody.
  const target = (): { short: string; full: string } | null => {
    const fp = input.fingerprint;
    if (typeof fp !== 'string' || !/^[0-9a-f]{32}$/.test(fp)) return null;
    const profile = profileOf(fp);
    const name = profile?.displayName ? plainWord(profile.displayName) : '';
    const sixteen = fp.slice(0, 16);
    return name && !looksLikeFingerprint(name) ? { short: name, full: `${name} (fingerprint ${sixteen})` } : { short: shortFingerprint(fp), full: `the agent with fingerprint ${sixteen}` };
  };
  if (service === 'threadline' && action === 'threadline_ack') {
    let peer: { displayName?: string | null; fingerprint?: string | null } | null = null;
    try { peer = lookups.ackPeerProfile?.(input) ?? null; } catch { peer = null; } // @silent-fallback-ok: a failed lookup leaves the sentence without a name
    const name = peer?.displayName ? plainWord(peer.displayName) : '';
    const fp = peer?.fingerprint ? plainWord(peer.fingerprint, 128) : '';
    return `Tell ${name && !looksLikeFingerprint(name) ? name : fp ? shortFingerprint(fp) : 'another agent'} that its message has arrived.`;
  }
  if (service === 'threadline' && action === 'threadline_delete') return 'Delete a conversation with another agent for good.';
  if (service === 'threadline' && action === 'threadline_trust') {
    // A name alone acts on the entry with exactly that key, whoever else shows the same name: no lookup, no fingerprint.
    const named = input.fingerprint === undefined && typeof input.agent === 'string' && plainWord(input.agent) ? `the agent entry named ${q(plainWord(input.agent, 120))}` : null;
    const t = target();
    const level = typeof input.level === 'string' ? plainWord(input.level) : '';
    if (input.action === 'grant' && level && (t || named)) return `Set the trust level of ${t?.full ?? named} to ${q(level)}.`;
    if (input.action === 'revoke' && (t || named)) return `Take back the trust given to ${t?.short ?? named}.`;
  }
  if (service === 'threadline' && action === 'threadline_pair') {
    const t = target();
    if (input.action === 'invite' && (t || input.fingerprint === undefined)) return `Make a pairing invite for ${t?.full ?? 'another agent'}.`;
    if (input.action === 'start' && t) return `Start pairing with ${t.full}.`;
    if (input.action === 'deny' && t) return `Show how to refuse the pairing with ${t.short}.`; // the tool only answers with the way; a person refuses
  }
  if (service === 'threadline' && action === 'threadline_request_secret' && typeof input.label === 'string' && plainWord(input.label)) return `Make a one-time link for receiving a secret, titled ${q(plainWord(input.label))}.`;
  // GitHub pull-request effects (codex_apps.write / codex_apps.modify): the verb and the repository.
  const pr = /(?:^|_)(create|open|update|edit|merge|close)_(?:pull_request|pr)$/.exec(action);
  const repo = repositoryOf(input.repository_full_name);
  if (pr && /github/.test(action) && repo) {
    const verb = ({ create: 'Open', open: 'Open', update: 'Update', edit: 'Update', merge: 'Merge', close: 'Close' } as const)[pr[1] as 'create'];
    const n = [input.pr_number, input.pull_number, input.number].find((x) => typeof x === 'number' && Number.isSafeInteger(x) && x > 0) as number | undefined;
    return n !== undefined && verb !== 'Open' ? `${verb} pull request #${n} on ${repo}.` : `${verb} a pull request on ${repo}.`;
  }
  const svc = plainWord(service || change.effectKind.split('.')[0] || change.toolName, 60);
  let does = service && action.startsWith(`${service}_`) ? action.slice(service.length + 1) : action;
  if (service === 'threadline' && (does === 'trust' || does === 'pair') && typeof input.action === 'string') does += ` ${input.action}`;
  return `Use ${svc} to do ${q(plainWord(does.replace(/_/g, ' ')))} (details in the record).`;
}

/**
 * The card's lines, written by the server: every widening the change causes (computed from the real
 * settings, not from the request), then the exact change. Nothing is truncated: a change too large to
 * show whole is refused before a card is sent.
 */
export function summarizeChange(change: TrustChange, raises: string[] = [], chat?: SummaryLookups): string[] {
  const widen = raises.map((r) => `This would widen: ${r}`);
  switch (change.kind) {
    case 'trust-grant': {
      const words: Record<string, string> = { blocked: 'never do it', 'approve-always': 'ask you first every time', 'approve-first': 'ask you first', log: 'do it and keep it in your record', autonomous: 'just do it' };
      const repositories = standingGrantRepositories(change.service, change.operation);
      const pairedThreadline = pairedThreadlineApprovalScope(change.service, change.operation, change.level);
      const pooledThreadline = pairedThreadline && change.service === POOLED_THREADLINE_SEND_SERVICE;
      return [
        ...widen,
        `Change: ${change.operation} actions on ${q(change.service)}: ${words[change.level] ?? change.level}`,
        ...(pooledThreadline ? [
          'This permits ordinary sends on a machine pool when the separate Threadline send policy also allows them. During failover or a sync delay, a machine may still send using old permission even after you revoke the pairing or narrow the send policy. It can keep doing so until it sees the change or stops serving.',
        ] : []),
        ...(pairedThreadline && !pooledThreadline ? [
          "This lets this agent send ordinary messages without asking each time in existing threads with verified peers, including peers you pair later.",
        ] : []),
        ...(repositories.length ? [`Standing GitHub pull request permission is limited to ${repositories.join(', ')}.`] : []),
      ];
    }
    case 'autonomy-profile': return [...widen, `Change: switch the autonomy profile from ${change.from} to ${change.to}`];
    case 'trust-recovery': return [...widen, `Change: restore the trust level that incident ${q(change.incidentId)} lowered`];
    case 'slack-role': return [...widen, `Change: make Slack account ${q(change.displayName)} (${q(change.slackUserId)}) ${change.role}`];
    case 'board-policy': return [...widen, `Change: work board policy ${q(change.policy)}`];
    // The card's own words (row 2): the server wrote them, and their hash is in the change.
    case 'board-policy-bound': return change.cardText.split('\n').filter((l) => l.trim().length > 0);
    case 'config-patch': return [...widen, `Change: replace these settings exactly (whole sections are replaced): ${JSON.stringify(change.patch)}`];
    // Decision 5 amendment, Change A: one plain sentence; the exact input stays on the request record and in its hash.
    case 'one-action': return chat ? [oneActionSentence(change, chat)] : [...(change.toolName === TASK_STEP_TOOL ? [oneActionSentence(change)] : []), `Do this once: ${q(change.toolName)} (${change.effectKind}) with exactly: ${change.input}`, 'It approves this one action only; the next one asks again.'];
    // Description route: rebuilt from the stored entries and escaped title, exactly as first shown. A replacement card carries the fixed notice.
    case 'pr-description-diff': return [headerForEscapedTitle(change.prNumber, change.title, change.repository),
      // Section 3: a split part names its place and the approval of the part before it.
      ...(change.split ? [`Part ${change.split.part + 1} of ${change.split.of} of one split change${change.split.predecessor ? `, following the approved part ${q(change.split.predecessor)}, which has read back as landed` : ''}.`] : []),
      ...change.entries,
      ...(change.replaces?.length ? [BASELINE_REPLACES_NOTICE] : []), DIFF_CARD_FOOTER];
  }
}

/**
 * The journal's real replicated entry limit is a storage floor (CoherenceJournal REPLICATED_RECORD_MAX_ENTRY_BYTES), not a
 * choice. Round 7: a record is measured as the exact journal line it becomes, not with a fixed allowance. The trust sink
 * emits `{...record, recordKey, hlc, op: 'put', origin}` as the line's `data`, and the journal wraps it as
 * `{seq, ts, machine, kind, data}` and checks `Buffer.byteLength(JSON.stringify(line))`. Here every number in that line is
 * at its widest (Number.MAX_SAFE_INTEGER for seq and the clock), the timestamps are full ISO strings, and the machine is
 * this machine's own id (or a 64-character stand-in when none is known), so the measured size is never below the real one.
 */
const WIDEST_INT = Number.MAX_SAFE_INTEGER;
const WIDE_MACHINE = 'm'.repeat(64);
export function encodedRecordBytes(recordType: string, fields: Record<string, unknown>, recordKey: string, machineId?: string): number {
  const machine = machineId && machineId.length >= 1 ? machineId : WIDE_MACHINE;
  const ts = new Date(0).toISOString();
  const data = { minReader: 1, ...fields, recordType, at: ts, recordKey, hlc: { physical: WIDEST_INT, logical: WIDEST_INT, node: machine }, op: 'put', origin: machine };
  return Buffer.byteLength(JSON.stringify({ seq: WIDEST_INT, ts, machine, kind: TRUST_GRANT_RECORD_KIND, data }), 'utf8');
}
export function splitRecordEncodedBytes(fields: Record<string, unknown>, recordKey: string, machineId?: string): number {
  return encodedRecordBytes('pr-description-split', fields, recordKey, machineId);
}
export function splitRecordFits(fields: Record<string, unknown>, recordKey: string, machineId?: string): boolean {
  return splitRecordEncodedBytes(fields, recordKey, machineId) <= REPLICATED_RECORD_MAX_ENTRY_BYTES;
}

/** Largest one-action input shown on a card (the card must fit whole in one message). */
export const MAX_ONE_ACTION_INPUT_CHARS = 2500;

/**
 * Card text for a tool input: JSON already escapes control characters; this also escapes the
 * characters that can reorder or hide text on screen (direction overrides, zero-width marks, line and
 * paragraph separators), so the card shows the call exactly as sent.
 */
export function escapeForCard(json: string): string {
  return json.replace(/[\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

/** Telegram allows 4096 characters; the card must fit whole. */
export const MAX_CARD_SUMMARY_CHARS = 3000;

/**
 * The revision a config-patch card is bound to: the patched sections of the settings file AND the
 * machine (SEC-162). A card applied on another machine, after the lease moved, never matches.
 */
export function configRevisionFor(machineId: string | null, file: Record<string, unknown>, patch: Record<string, unknown>): string {
  return proposalHashOf({ machine: machineId, sections: Object.fromEntries(Object.keys(patch).sort().map((k) => [k, file[k] ?? null])) });
}

export function createTrustJourneyRuntime(d: TrustJourneyRuntimeDeps): TrustAccountPathRuntime {
  const sink = d.sink ?? new LocalFileTrustSink(path.join(d.stateDir, 'state', 'trust-journey.jsonl'));
  // Section 3, F1: the store accepts a description dispatch only under the current lease epoch.
  // Round 8: this server process's boot nonce, stamped on every baseline claim, and the claims whose calls are running now.
  const bootNonce = randomBytes(12).toString('hex');
  const claimsInFlight = new Set<string>();
  const leaseEpochNow = (): number | null => {
    if (!d.leaseEpoch) return SINGLE_MACHINE_LEASE_EPOCH;
    try { const e = d.leaseEpoch(); return typeof e === 'number' && Number.isSafeInteger(e) ? e : null; } catch { return null; } // @silent-fallback-ok: an unknown epoch refuses the dispatch
  };
  const store = new TrustJourneyStore(sink, undefined, undefined, leaseEpochNow);
  const outcomes = new TrustOutcomeLog(d.outcomeSink ?? TrustOutcomeLog.localSink(d.stateDir));
  const writer = new TrustChangeLogWriter(store, (key) => d.log?.('trust-change-log-write-failed', { key }));
  // Every change goes to the durable log, and the hook's fallback file is rebuilt from the records
  // (spec 6a: "rebuilt from the grant records at boot and on every grant change").
  let refreshFallback: () => void = () => {};
  d.adaptiveTrust?.setChangeObserver((event, proof) => { writer.observe(event, proof); void writer.drain().then(() => refreshFallback()); });
  // The autonomy profile's switches join the same durable log (narrowings in the background; a
  // raise's record is written by its applier and awaited).
  d.autonomyManager?.setChangeObserver((from, to, proof) => {
    if (proof || from === to) return;
    void store.write('change', { changeId: `profile:${Date.now()}`, key: 'autonomy.profile', from, to, direction: profileRaises(from, to).length ? 'raise' : 'lower', source: 'route' });
  });

  const readFileConfig = (): Record<string, unknown> => {
    try { return JSON.parse(fs.readFileSync(d.configPath, 'utf8')); } catch { return {}; } // @silent-fallback-ok: an unreadable file compares as empty, so any widening still reads as a raise
  };
  const currentProfile = (): AutonomyProfileLevel | undefined => d.autonomyManager?.getProfile();
  /** The expected revision of a config change: a hash of exactly the sections it replaces, as they are now. */
  // SEC-162: the revision names this machine too. Settings are per machine, and a card is applied by
  // whichever machine holds the lease when the owner answers; if the lease moved, the new holder's
  // revision differs and nothing is written, even when its sections happen to match.
  const configRevision = (patch: Record<string, unknown>): string => configRevisionFor(d.machineId ?? null, readFileConfig(), patch);

  const raisesOf = (c: TrustChange): string[] => {
    switch (c.kind) {
      case 'trust-grant': {
        if (!d.adaptiveTrust || !isKnownTrustLevel(c.level)) return [];
        const cur = d.adaptiveTrust.getTrustLevel(c.service, c.operation).level;
        return (isTrustLevelRaise(cur, c.level as TrustLevel)
          || (cur === c.level && requiresOwnerProofForSameLevelGrant(c.service, c.operation, c.level))) ? [`${c.service} ${c.operation}: ${cur} → ${c.level}`] : [];
      }
      case 'autonomy-profile': {
        const cur = currentProfile();
        return cur && cur === c.from ? profileRaises(cur, c.to as AutonomyProfileLevel) : [];
      }
      case 'config-patch': return configPatchRaises(readFileConfig(), c.patch, currentProfile());
      case 'slack-role': return slackRoleRaises(c.role);
      case 'board-policy': return d.boardPolicy && c.policy === d.boardPolicy.current() ? [] : boardPolicyRaises(c.policy);
      case 'board-policy-bound': {
        // Row 1: a raise only while the board is running and the base is plain strict. An empty cohort covers new cards only.
        if (!d.boardPolicyBound || c.count !== c.cohort.length) return [];
        if (sha256Hex(c.cardText) !== c.cardTextSha) return [];
        const k = d.boardPolicyBound.check(c);
        return k.ok ? [c.count ? `starting ${c.count} waiting agent-only cards without asking each one` : 'starting new agent-only cards without asking each one'] : [];
      }
      case 'trust-recovery': return [`recovering trust after incident ${c.incidentId}`];
      case 'one-action': return [`doing ${c.toolName} once`];
      case 'pr-description-diff': return [`changing the description of pull request #${c.prNumber} once`];
    }
  };

  const ports: Partial<Record<AdapterKind, DirectChatPort>> = {};
  if (d.telegram) {
    const tg = d.telegram;
    ports.telegram = {
      async sendDirect(userId, text) {
        if (String(tg.getOwnerUserId() ?? '') !== userId) return null; // the only direct chat the bot sends to is the owner's
        const r = await tg.sendOwnerDirect(text);
        return r ? { chatId: userId, messageId: String(r.messageId) } : null;
      },
      ...(tg.sendTopicCard ? { async sendWithApproveButton(userId: string, text: string, data: string, raisedBy?: string) {
        if (String(tg.getOwnerUserId() ?? '') !== userId) return null;
        const r = await tg.sendTopicCard!(raisedBy ? tg.topicForCaller?.(raisedBy) ?? null : null, text, { button: { text: 'Approve', data } });
        return r ? { chatId: r.chatId, messageId: String(r.messageId), topicId: String(r.topicId) } : null;
      } } : {}),
      async replyTo(_chatId, messageId, text, topicId) {
        const n = Number(messageId);
        if (!Number.isSafeInteger(n)) return false;
        if (topicId) return !!(await tg.sendTopicCard?.(Number(topicId), text, { replyTo: n }));
        return !!(await tg.sendOwnerDirect(text, n));
      },
    };
  }
  if (d.slack) {
    const sl = d.slack;
    ports.slack = {
      async sendDirect(userId, text) {
        const channel = await sl.openDm(userId);
        if (!channel) return null;
        // Slack would turn `<url|label>` into a hidden link: escape the card so it reads literally.
        const ts = await sl.post(channel, text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
        return ts ? { chatId: channel, messageId: ts } : null;
      },
      async replyTo(chatId, messageId, text) { return !!(await sl.post(chatId, text, messageId)); },
    };
  }

  const approvedHow = (proof: OperatorProof) => (proof.kind === 'accepted-device' ? 'approved by the person on a paired device' : 'approved by the person in their direct chat');
  const requireProof = (c: TrustChange, proof: OperatorProof) => {
    if (!proofCovers(proof, proposalHashOf(proofSubject(c)))) throw new Error('the proof does not cover this exact change');
  };

  const apply = async (c: TrustChange, proof: OperatorProof): Promise<{ ok: boolean; detail?: string }> => {
    requireProof(c, proof);
    switch (c.kind) {
      case 'trust-grant': {
        if (!d.adaptiveTrust) return { ok: false, detail: 'trust settings are not available on this machine' };
        const prev = d.adaptiveTrust.getTrustLevel(c.service, c.operation as OperationMutability).level;
        d.adaptiveTrust.grantTrust(c.service, c.operation as OperationMutability, c.level as TrustLevel, approvedHow(proof), proof);
        if (await writer.drain()) return { ok: true };
        // Not durable: undo it, so what the person is told is true.
        d.adaptiveTrust.restoreFromCommittedLog(c.service, c.operation as OperationMutability, prev, 'the approved change could not be recorded');
        return { ok: false, detail: 'the change could not be recorded durably, so it was undone' };
      }
      case 'autonomy-profile': {
        if (!d.autonomyManager) return { ok: false, detail: 'autonomy settings are not available on this machine' };
        if (d.autonomyManager.getProfile() !== c.from) return { ok: false, detail: `the profile is now ${d.autonomyManager.getProfile()}, not ${c.from}` };
        d.autonomyManager.setProfile(c.to as AutonomyProfileLevel, approvedHow(proof), proof);
        const ok = (await store.write('change', { changeId: `profile:${Date.now()}`, key: 'autonomy.profile', from: c.from, to: c.to, direction: 'raise', consumptionId: proof.receiptRef, source: 'person' })).ok;
        if (ok) return { ok: true };
        d.autonomyManager.setProfile(c.from as AutonomyProfileLevel, 'the approved change could not be recorded'); // a narrowing back
        return { ok: false, detail: 'the change could not be recorded durably, so it was undone' };
      }
      case 'trust-recovery': {
        if (!d.trustRecovery) return { ok: false, detail: 'trust recovery is not available on this machine' };
        const r = d.trustRecovery.acceptRecovery(c.incidentId, proof);
        return r ? { ok: true } : { ok: false, detail: 'no open incident with that id' };
      }
      case 'config-patch': {
        // Recheck the expected revision (spec section 5, One transaction): a card approved after the
        // settings changed would otherwise apply over a later narrowing.
        if (c.basedOn !== configRevision(c.patch)) return { ok: false, detail: 'the settings changed after this request was sent, so it was not applied; the agent can send a fresh one' };
        const original = fs.existsSync(d.configPath) ? fs.readFileSync(d.configPath, 'utf8') : null;
        // Never rewrite a config file this build cannot read: that would replace every other setting.
        if (original !== null) { try { JSON.parse(original); } catch { return { ok: false, detail: 'the settings file could not be read, so nothing was changed' }; } }
        const runtimeBefore: Record<string, unknown> = {};
        const file = readFileConfig();
        for (const [k, v] of Object.entries(c.patch)) {
          if (!APPROVABLE_CONFIG_PATCH_KEYS.has(k)) return { ok: false, detail: `${k} is not an approvable setting` };
          runtimeBefore[k] = d.runtimeConfig[k];
          file[k] = mergedConfigValue(file[k], v);
          d.runtimeConfig[k] = mergedConfigValue(d.runtimeConfig[k], v);
        }
        fs.writeFileSync(d.configPath, JSON.stringify(file, null, 2) + '\n');
        const ok = (await store.write('change', { changeId: `config:${Date.now()}`, key: `config.${Object.keys(c.patch).join('+')}`, from: null, to: JSON.stringify(c.patch).slice(0, 2000), direction: 'raise', consumptionId: proof.receiptRef, source: 'person' })).ok;
        if (ok) return { ok: true, detail: 'some settings take effect at the next restart' };
        if (original !== null) fs.writeFileSync(d.configPath, original);
        else SafeFsExecutor.safeRmSync(d.configPath, { force: true, operation: 'trustJourney:undo-unrecorded-config-change' }); // there was no file before
        for (const [k, v] of Object.entries(runtimeBefore)) d.runtimeConfig[k] = v;
        return { ok: false, detail: 'the change could not be recorded durably, so it was undone' };
      }
      case 'slack-role': {
        if (!d.slackRole) return { ok: false, detail: 'Slack roles are not available on this machine' };
        await d.slackRole(c.mode, c.slackUserId, c.displayName, c.role);
        return { ok: true };
      }
      case 'board-policy': {
        if (!d.boardPolicy) return { ok: false, detail: 'the work board is not running' };
        // bound-board-policy-approval row 3: the plain kind can only narrow. Widening goes through the bound kind.
        if (c.policy !== 'every-agent-card') return { ok: false, detail: 'this kind of request can no longer widen the policy; a fresh card naming the exact cards is needed' };
        return (await d.boardPolicy.set(c.policy, proof)) ? { ok: true } : { ok: false, detail: 'the policy could not be saved' };
      }
      case 'board-policy-bound': {
        if (!d.boardPolicyBound) return { ok: false, detail: 'the work board is not running' };
        // Row 3: the same exact check again, immediately before release. A failure here writes nothing.
        const k = d.boardPolicyBound.check(c);
        if (!k.ok) return { ok: false, detail: 'cards changed before apply' };
        const consumption = store.consumption(proof.receiptRef);
        if (!consumption) return { ok: false, detail: 'the approval record could not be read back' };
        return d.boardPolicyBound.apply(c, { requestId: consumption.requestId, consumptionId: consumption.consumptionId });
      }
      case 'one-action': {
        // Recorded, not executed: the agent's retry of the identical call is admitted once (spec section 2, One use).
        // Expires like the card it answered (spec section 2, Expiry and resume): an unused approval does not live forever.
        const ttl = (() => { const v = (d.runtimeConfig.trustJourney as { cardTtlDays?: unknown } | undefined)?.cardTtlDays; return typeof v === 'number' && v > 0 && v <= 90 ? v : 7; })();
        const w = await store.write('action-approval', { approvalId: proof.receiptRef, actionIdentity: c.actionIdentity, consumptionId: proof.receiptRef, expiresAt: new Date(Date.now() + ttl * 86_400_000).toISOString() }, `tj:action-approval:${proof.receiptRef}`);
        return w.ok ? { ok: true, detail: 'the agent can now run that exact call once' } : { ok: false, detail: 'the approval could not be recorded durably' };
      }
      case 'pr-description-diff': {
        // Section 3, split parts: a part cannot be approved until the part before it has read back as `match`.
        if (c.split?.predecessor && store.readback(c.split.predecessor)?.result !== 'match') {
          return { ok: false, detail: 'this part cannot be approved yet: the part before it has not read back as landed' };
        }
        // Recorded, not executed (the description route spec): its own record type, bound to the description it was shown against.
        const ttl = (() => { const v = (d.runtimeConfig.trustJourney as { cardTtlDays?: unknown } | undefined)?.cardTtlDays; return typeof v === 'number' && v > 0 && v <= 90 ? v : 7; })();
        const w = await store.write('pr-description-approval', { approvalId: proof.receiptRef, actionIdentity: c.actionIdentity, consumptionId: proof.receiptRef, expiresAt: new Date(Date.now() + ttl * 86_400_000).toISOString(), oldBodySha: c.oldBodySha, newBodySha: c.newBodySha }, `tj:pr-description-approval:${proof.receiptRef}`);
        if (!w.ok) return { ok: false, detail: 'the approval could not be recorded durably' };
        // Section 3, baseline release: the owner approved a card that said it replaces the earlier edit(s) not seen to land.
        // Only a dispatch from this same baseline with a terminal non-match readback is released; anything else is left held.
        for (const earlier of c.replaces ?? []) {
          const res = store.resolution(earlier);
          const rb = store.readback(earlier);
          if (!res || res.outcome !== 'dispatch' || res.oldBodySha !== c.oldBodySha || res.prNumber !== c.prNumber
            || res.repository.toLowerCase() !== c.repository.toLowerCase() || !rb || rb.result === 'match') continue;
          const r = await store.write('pr-description-baseline-release', { approvalId: earlier, repository: c.repository, prNumber: c.prNumber, oldBodySha: c.oldBodySha,
            reason: 'owner-replacement', releasedBy: proof.receiptRef }, `tj:pr-description-baseline-release:${earlier}:${proof.receiptRef}`);
          if (!r.ok) return { ok: false, detail: 'the approval was recorded, but releasing the earlier edit it replaces could not be recorded, so the next call asks again' };
        }
        return { ok: true, detail: 'the agent can now make that exact description change once, while the description still reads as shown' };
      }
    }
  };

  // Read once, at start: a change to the switch takes effect at the next restart.
  const tapSetting = (d.runtimeConfig.trustJourney as { telegramApproveTap?: unknown } | undefined)?.telegramApproveTap;
  const approveTap = typeof tapSetting === 'boolean' ? tapSetting : TELEGRAM_APPROVE_TAP_DEFAULT;

  const service = new AccountPathService({
    store,
    adapters: ports,
    ownerPlatformId: (a) => (a === 'telegram' ? (d.telegram?.getOwnerUserId() !== undefined ? String(d.telegram.getOwnerUserId()) : null) : d.slackOwnerUserId()),
    installationId: d.installationId,
    raisesOf,
    summarize: (c, surface) => summarizeChange(c, raisesOf(c), surface === 'chat' ? { peerProfile: d.peerProfile, ackPeerProfile: d.ackPeerProfile } : undefined),
    apply,
    cardTtlDays: () => {
      const v = (d.runtimeConfig.trustJourney as { cardTtlDays?: unknown } | undefined)?.cardTtlDays;
      return typeof v === 'number' && v > 0 && v <= 90 ? v : 7;
    },
    approveTap: () => approveTap,
    holdsLease: d.holdsLease,
    log: d.log,
    ...(d.boardPolicyBound ? { boundPolicy: {
      preflight: (c: TrustChange) => (c.kind === 'board-policy-bound' ? d.boardPolicyBound!.check(c) : { ok: true as const }),
      requestTtlMs: () => Math.min(Math.max(d.boardPolicyBound!.ttlMs(), 60_000), BOUND_TTL_CEILING_MS),
      machineId: d.machineId ?? 'self',
      onStale: (req) => refreshBound(req.requestId, req.expiresAt),
    } } : {}),
  });

  /**
   * Row 3: a stale tap is not consumed; the request is superseded and a fresh card is built from the live board.
   * After three refreshes inside one window the next stale tap is answered without a new card.
   */
  const refreshBound = async (requestId: string, expiresAt: string): Promise<string> => {
    const now = Date.now();
    const recent = store.allRequests().filter((r) => (r.change as { kind?: string } | undefined)?.kind === 'board-policy-bound'
      && r.status === 'superseded' && new Date(r.expiresAt).getTime() > now - BOUND_TTL_CEILING_MS);
    await store.write('request-status', { requestId, status: 'superseded', detail: 'cards changed before the tap; refreshed' });
    if (recent.length >= BOUND_REFRESH_MAX) return 'The waiting cards keep changing, so nothing was approved and no new card is sent for now. Agent cards keep asking one by one.';
    const fresh = d.boardPolicyBound?.rebuild() ?? null;
    if (!fresh) return 'The cards changed since this was shown, so nothing was approved. There are no waiting cards to start now.';
    const r = await service.propose(fresh);
    void expiresAt;
    return r.status === 'sent'
      ? 'The cards changed since this was shown, so nothing was approved. Here is the current list.'
      : 'The cards changed since this was shown, so nothing was approved. A fresh card could not be sent yet.';
  };

  const readPr = (repository: string, prNumber: number, deadlineMs: number): Promise<LiveRead> => (d.githubReader
    ? d.githubReader(repository, prNumber, deadlineMs)
    : readLivePullRequest(repository, prNumber, d.githubToken?.() ?? null, deadlineMs));

  /** Which description path a call is on (the description route spec): a diff card (`edit`), or a small one-action edit's readback (`smallEdit`). */
  const descriptionEligibility = (toolName: string, toolInput: unknown) => {
    const effect = deriveEffect(toolName, toolInput);
    const rawInput = JSON.stringify(toolInput ?? {});
    const sentinel = !!toolInput && typeof toolInput === 'object' && ('_truncated' in (toolInput as object) || '_unserializable' in (toolInput as object));
    const uncardable = sentinel || !toolInput || typeof toolInput !== 'object' || Array.isArray(toolInput)
      || rawInput.length > MAX_ONE_ACTION_INPUT_CHARS || toolName.length > 120;
    const cardOn = (d.runtimeConfig.trustJourney as { prDescriptionCard?: unknown } | undefined)?.prDescriptionCard === true;
    // A small edit that has an unused diff approval for its exact identity (a split part, section 3) takes the diff path:
    // a diff approval is only ever proposed for a diff card, so its presence names the path the owner approved.
    const diffApproved = cardOn && !uncardable && !!effect && !!store.unusedDescriptionApproval(effect.actionIdentity);
    const diffPath = cardOn && (uncardable || diffApproved);
    return { rawInput, uncardable, edit: diffPath ? bodyOnlyUpdate(effect, toolInput) : null, smallEdit: cardOn && !diffPath ? descriptionTarget(effect, toolInput) : null };
  };

  /** The in-process per-pull-request lock on the holder: admissions on one pull request run one at a time. */
  const prLocks = new Map<string, Promise<unknown>>();
  const withPullRequestLock = <T>(key: string, fn: () => Promise<T>): Promise<T> => {
    const prev = prLocks.get(key) ?? Promise.resolve();
    const run = prev.then(fn, fn);
    const tail = run.then(() => undefined, () => undefined);
    prLocks.set(key, tail);
    void tail.then(() => { if (prLocks.get(key) === tail) prLocks.delete(key); });
    return run;
  };

  /** The approval's single resolution, under one immutable key: a dispatch and a void can never both win. */
  const resolveDescription = async (approval: PrDescriptionApprovalRecord, effect: DerivedEffect, edit: DescriptionTarget,
    outcome: 'dispatch' | 'void', caller: string | undefined, reason?: 'baseline-changed' | 'baseline-taken', leaseEpoch?: number): Promise<boolean> => {
    const w = await store.write('pr-description-resolution', {
      approvalId: approval.approvalId, outcome, ...(reason ? { reason } : {}), actionIdentity: effect.actionIdentity, repository: edit.repository,
      prNumber: edit.prNumber, oldBodySha: approval.oldBodySha, newBodySha: approval.newBodySha, ...(caller ? { caller } : {}),
      ...(leaseEpoch !== undefined ? { leaseEpoch } : {}),
    }, `tj:pr-description-resolution:${approval.approvalId}`);
    if (!w.ok) d.log?.('pr-description-resolution-not-recorded', { approvalId: approval.approvalId, outcome });
    return w.ok;
  };

  /**
   * Section 3, Budget (decision 2): the runtime (not `proposeForAdmission`) times each admission ask's propose-and-deliver
   * call and keeps the last 50 in memory, per server process. The reserve is 3 s with no samples, the largest observed
   * time plus 20% with 1 to 49, and their p95 from 50 on, with no floor. A restart starts again at no samples. The first
   * 50 measurements are logged. An operator setting is authoritative, with no floor, and is logged with its value
   * whenever it changes.
   */
  const deliverySamples: number[] = [];
  let deliverySamplesLogged = 0;
  /**
   * Section 4, closure capabilities (E): a description card's caller capability is minted here, at proposal time. Only its
   * sha256 is stored (a `pr-description-caller-capability` record keyed by the request); the value is returned once, in the
   * answer to the calling session's own HTTP request, and is never sent by session name. A deduped proposal gets none (the
   * first answer carried it).
   */
  const mintCallerCapability = async (ask: ProposeResult): Promise<ProposeResult> => {
    if ((ask.status !== 'sent' && ask.status !== 'awaiting-acceptance') || ask.deduped || store.callerCapabilityFor(ask.requestId)) return ask;
    const capability = randomBytes(16).toString('hex');
    const w = await store.write('pr-description-caller-capability', { requestId: ask.requestId, callerCapabilitySha: createHash('sha256').update(capability).digest('hex') },
      `tj:pr-description-caller-capability:${ask.requestId}`);
    return w.ok ? { ...ask, callerCapability: capability } : ask;
  };
  const timedProposeForAdmission = async (change: TrustChange, raisedBy: string | undefined, describes = false, originConversation?: string): Promise<ProposeResult> => {
    const t0 = Date.now();
    let ask: ProposeResult;
    try { ask = await service.proposeForAdmission(change, 'owner', { raisedBy, originConversation }); } finally {
      const ms = Date.now() - t0;
      const keep = tuned('deliveryReserveSamples');
      deliverySamples.push(ms);
      if (deliverySamples.length > keep) deliverySamples.splice(0, deliverySamples.length - keep);
      if (deliverySamplesLogged < keep) { deliverySamplesLogged++; d.log?.('pr-description-delivery-sample', { ms, n: deliverySamplesLogged }); }
    }
    return describes ? mintCallerCapability(ask) : ask;
  };
  let loggedOperatorReserve: number | null = null;
  const currentDeliveryReserveMs = (deadlineMs?: number): number => {
    const r = deliveryReserve(deliverySamples,
      (d.runtimeConfig.trustJourney as { prDescriptionDeliveryReserveMs?: unknown } | undefined)?.prDescriptionDeliveryReserveMs, deadlineMs);
    if (r.source === 'operator' && loggedOperatorReserve !== r.ms) {
      loggedOperatorReserve = r.ms;
      d.log?.('pr-description-delivery-reserve-operator', { ms: r.ms });
    }
    return r.ms;
  };

  /** Description route: the description diff card, with the most context that fits, or `too-large-change` saying how much fit. */
  const proposeDescriptionDiff = async (toolName: string, effect: DerivedEffect, edit: DescriptionTarget, pr: LivePullRequest, why?: string, raisedBy?: string, replaces?: string[],
    split?: { splitId: string; part: number; of: number; predecessor?: string }, mint = true, queueOnFull = true, originConversation?: string): Promise<ProposeResult> => {
    const header = diffCardHeader(edit.prNumber, pr.title, edit.repository);
    const fit = fitDiffCard(pr.body, edit.body, header, MAX_CARD_SUMMARY_CHARS, replaces?.length ? BASELINE_REPLACES_NOTICE : undefined);
    let entries: string[];
    let fullDiff: { viewId: string; viewSha: string; totalEntries: number } | undefined;
    if (fit.ok) entries = fit.entries;
    else {
      // Section 3, full-diff card: an indivisible edit too large for a card is shown as a summary plus a link to a private
      // view of the complete diff. The approval binds the whole new body's sha256 (newBodySha) and the view's diff sha.
      const markdown = fullDiffMarkdown(pr.body, edit.body, header);
      let view: { viewId: string; url: string } | null = null;
      try { view = (await d.publishFullDiff?.(header, markdown)) ?? null; } catch { view = null; } // @silent-fallback-ok: no view or document means the too-large answer below
      if (!view) return { status: 'too-large-change', message: tooLargeChangeMessage(fit) };
      const newSha = bodySha(edit.body);
      entries = fullDiffCardEntries(fit.totalEntries, newSha, view.url);
      fullDiff = { viewId: view.viewId, viewSha: createHash('sha256').update(markdown).digest('hex'), totalEntries: diffEntries(pr.body, edit.body, 3).length };
    }
    // The operations gate's ask: the same delivery recheck and origin record as every other admission ask.
    const ask = await timedProposeForAdmission({
      kind: 'pr-description-diff', actionIdentity: effect.actionIdentity, toolName, effectKind: effect.kind, repository: edit.repository,
      prNumber: edit.prNumber, title: escapedTitle(pr.title), oldBodySha: bodySha(pr.body), newBodySha: bodySha(edit.body), entries,
      ...(replaces?.length ? { replaces: [...replaces].sort() } : {}),
      ...(split ? { split } : {}), ...(fullDiff ? { fullDiff } : {}),
    }, raisedBy, mint, originConversation);
    if (ask.status === 'too-large') return { status: 'too-large-change', message: ask.message };
    // Round 7: the open-request cap is a display budget for this route, not a rejection. A description request over it is
    // kept and sent by the server when the person's queue has room (drainWaiting).
    if (ask.status === 'too-many-open' && queueOnFull) return keepWaiting(toolName, edit, bodySha(pr.body), raisedBy, 'queue-full', split, undefined, originConversation);
    return why ? { ...ask, message: [why, 'message' in ask ? ask.message : undefined].filter(Boolean).join(' ') } as ProposeResult : ask;
  };

  /**
   * Split edits (section 3): a dispatch-time read that already shows an earlier unsettled edit's new text on
   * this pull request settles it as `match`. Seeing its old text is not final (the write may still land), so
   * polling continues.
   */
  const settleEarlierDescriptionEdits = async (edit: DescriptionTarget, liveSha: string, currentApprovalId: string): Promise<void> => {
    for (const x of store.pendingDescriptionReadbacks()) {
      if (x.approvalId === currentApprovalId || x.prNumber !== edit.prNumber || x.repository.toLowerCase() !== edit.repository.toLowerCase() || x.newBodySha !== liveSha) continue;
      const rec = { approvalId: x.approvalId, prNumber: x.prNumber, repository: x.repository, result: 'match' as const, observedSha: liveSha };
      const w = await store.write('pr-description-readback', rec, `tj:pr-description-readback:${x.approvalId}`);
      if (w.ok) d.onDescriptionReadback?.({ ...rec, at: new Date().toISOString() });
    }
  };

  /**
   * Another dispatch holds this baseline (section 3): while it is unsettled the call is refused with no card (a fresh card
   * against the same held baseline would be voided again at dispatch). Once every holder's readback is terminal but not
   * `match`, a replacement card that says so is proposed; the owner's approval of it releases the baseline.
   */
  /**
   * Rounds 6 to 8, No Manual Work and Accepted Intake Must Drain: a request the route cannot carry right now is kept by the
   * server, never handed back with "try again". Three reasons: an unsettled dispatch holds its baseline (`baseline-held`),
   * the person already has as many open requests as are shown at once (`queue-full`), or the description could not be read
   * just now (`baseline-unreadable`). Round 8: "kept" is answered ONLY after the complete request (body or parts) is a
   * durable `pr-description-waiting` journal record, so any lead machine, after a restart or a lease move, drains it from
   * the journal. A request that cannot be made durable is refused with its reason (`not-kept`), never held in memory:
   *   - `too-large-to-keep`: its journal line would not fit the journal's entry limit (it could never be written);
   *   - `waiting-full`: the open kept requests are at `waitingMaxCount` or their bodies at `waitingMaxBytes`;
   *   - `not-recorded`: the journal write failed.
   */
  type WaitReason = 'baseline-held' | 'queue-full' | 'baseline-unreadable' | 'handover-pending';
  type SplitBinding = { splitId: string; part: number; of: number; predecessor?: string };
  const waitBackoff = (attempt: number): number => Math.min(tuned('waitingRetryCapMs'), tuned('waitingRetryStartMs') * 2 ** Math.max(0, attempt - 1));
  const waitAnswer = (reason: WaitReason): ProposeResult => reason === 'queue-full'
    ? { status: 'too-many-open', message: OWNER_QUEUE_WAITING }
    : reason === 'baseline-unreadable' ? { status: 'baseline-unreadable', message: BASELINE_UNREADABLE_KEPT }
    : reason === 'handover-pending' ? { status: 'handover-pending', message: HANDOVER_PENDING_KEPT } : { status: 'baseline-taken', message: BASELINE_TAKEN_WAITING };
  const notKept = (why: 'too-large-to-keep' | 'waiting-full' | 'not-recorded', detail: string): ProposeResult => ({ status: 'not-kept', reason: why, message: NOT_KEPT_MESSAGES[why](detail) });
  const keepWaiting = async (toolName: string, edit: DescriptionTarget, heldSha: string, raisedBy?: string, reason: WaitReason = 'baseline-held', split?: SplitBinding, parts?: string[], originConversation?: string): Promise<ProposeResult> => {
    const identity = parts
      ? `split:${edit.repository.toLowerCase()}#${edit.prNumber}:${createHash('sha256').update(JSON.stringify(parts)).digest('hex')}`
      : deriveEffect(toolName, { repository_full_name: edit.repository, pr_number: edit.prNumber, body: edit.body })?.actionIdentity ?? `${edit.repository}#${edit.prNumber}`;
    const waitId = `wait-${createHash('sha256').update(JSON.stringify({ identity, heldSha, reason, split: split ?? null })).digest('hex').slice(0, 24)}`;
    if (store.waitingRequests().some((w) => w.waitId === waitId) && !store.waitingClosure(waitId)) return waitAnswer(reason);
    const base: Record<string, unknown> = {
      waitId, state: 'waiting', toolName, repository: edit.repository, prNumber: edit.prNumber, oldBodySha: heldSha, bodySha: bodySha(parts ? JSON.stringify(parts) : edit.body), reason,
      ...(raisedBy ? { raisedBy } : {}), ...(split ? { split } : {}),
      // A request kept because the read just failed is not read again at once: its first attempt waits the first backoff.
      ...(reason === 'baseline-unreadable' ? { nextAt: new Date(Date.now() + waitBackoff(1)).toISOString() } : {}),
    };
    const key = `tj:pr-description-waiting:${waitId}`;
    const full = parts ? { ...base, parts } : { ...base, body: edit.body };
    // No Unbounded Loops: a line that can never fit is refused here, so nothing retries an impossible write.
    const lineBytes = encodedRecordBytes('pr-description-waiting', full, key, d.machineId);
    if (lineBytes > REPLICATED_RECORD_MAX_ENTRY_BYTES) return notKept('too-large-to-keep', `${lineBytes} bytes, over the ${REPLICATED_RECORD_MAX_ENTRY_BYTES}-byte journal limit`);
    // Bounded Blast Radius: the aggregate of open kept requests, in count and in body bytes.
    const totals = store.waitingOpenTotals();
    const bytes = Buffer.byteLength(parts ? JSON.stringify(parts) : edit.body);
    if (totals.count + 1 > tuned('waitingMaxCount') || totals.bytes + bytes > tuned('waitingMaxBytes')) {
      d.log?.('pr-description-waiting-full', { count: totals.count, bytes: totals.bytes, adding: bytes });
      return notKept('waiting-full', `${totals.count} requests and ${totals.bytes} bytes are already kept`);
    }
    await recordConversation(store, waitId, originConversation, d.log);
    const w = await store.write('pr-description-waiting', full, key);
    if (!w.ok) { d.log?.('pr-description-waiting-not-recorded', { waitId }); return notKept('not-recorded', 'the journal write failed'); }
    return waitAnswer(reason);
  };

  /** The rest of a split once its baseline is read: the record (one replicated entry) and part 1's card. */
  const startSplit = async (toolName: string, repository: string, prNumber: number, parts: string[], livePr: LivePullRequest, raisedBy?: string, mint = true, originConversation?: string): Promise<SplitResult> => {
    const bad = (status: number, error: string, detail: string): SplitResult => ({ ok: false, status, error, detail });
    const live = { pr: livePr };
    const effects = parts.map((body) => deriveEffect(toolName, { repository_full_name: repository, pr_number: prNumber, body }));
    const oldBodySha = bodySha(live.pr.body);
    const splitId = `split-${createHash('sha256').update(JSON.stringify({ repository: repository.toLowerCase(), prNumber, oldBodySha, parts })).digest('hex').slice(0, 24)}`;
    if (!store.split(splitId)) {
      await recordConversation(store, splitId, originConversation, d.log);
      const w = await store.write('pr-description-split', { splitId, toolName, repository, prNumber, oldBodySha, parts, ...(raisedBy ? { raisedBy } : {}) }, `tj:pr-description-split:${splitId}`);
      if (!w.ok) return bad(500, 'not-recorded', 'The split could not be saved, so no card was sent.');
    }
    // Only the saved record names the owner: a failed write or a concurrent creator never makes this caller the owner of one part.
    const savedConversation = store.requestConversation(splitId)?.originConversation;
    const first = await proposeDescriptionDiff(toolName, effects[0]!, { repository, prNumber, body: parts[0]! }, live.pr, undefined, raisedBy, undefined, { splitId, part: 0, of: parts.length }, mint, true, savedConversation);
    return { ok: true, splitId, first };
  };

  /**
   * Rounds 7 and 8, Accepted Intake Must Drain (see the interface): one pass over every kept request on the lead machine,
   * every one of them a durable journal record. A request whose reads keep failing, whose read access is missing, or whose
   * queue stays full PAUSES: it keeps retrying at `waitingRetryCapMs` and the Chief is told once (`needsDecision`). It is
   * retired only by a decision (`retireWaiting` in config). Only a request that can never be dispatched closes by itself:
   * a legacy memory marker with no body (`too-large`, after one look) or one that no longer names a description edit.
   * Journal writes that keep failing open the drain's own breaker (`waitingWriteBreakerFailures`), which pauses the drain.
   */
  let drainWriteFailures = 0;
  let credentialFpAt: { fp: string; changedAt: number } | null = null;
  let drainPausedUntil = 0;
  const drainWaiting = async (nowMs: number = Date.now()): Promise<{ asks: ProposeResult[]; gaveUp: Array<{ waitId: string; repository: string; prNumber: number; outcome: string }> }> => {
    const asks: ProposeResult[] = [];
    const gaveUp: Array<{ waitId: string; repository: string; prNumber: number; outcome: string }> = [];
    if (!d.holdsLease() || nowMs < drainPausedUntil) return { asks, gaveUp };
    const wrote = (ok: boolean): boolean => {
      if (ok) { drainWriteFailures = 0; return true; }
      drainWriteFailures += 1;
      if (drainWriteFailures >= tuned('waitingWriteBreakerFailures')) {
        drainPausedUntil = nowMs + tuned('waitingRetryCapMs');
        d.log?.('pr-description-waiting-drain-breaker-open', { failures: drainWriteFailures, until: new Date(drainPausedUntil).toISOString() });
      }
      return false;
    };
    const retired = retiredWaitingIds();
    const resumeAt = waitingResumeAtMs();
    // Round 10, Capacity: a credential change is a resume event. Fingerprinted in memory only (never written); after a
    // restart the first pass takes the current value as the baseline, so only a later change resumes.
    const token = (() => { try { return d.githubToken?.() ?? ''; } catch { return ''; } })(); // @silent-fallback-ok: an unreadable credential is no change
    const tokenFp = createHash('sha256').update(token).digest('hex').slice(0, 16);
    if (credentialFpAt === null || credentialFpAt.fp !== tokenFp) credentialFpAt = { fp: tokenFp, changedAt: credentialFpAt === null ? 0 : nowMs };
    for (const w of store.waitingRequests()) {
      if (!d.holdsLease() || nowMs < drainPausedUntil) break;
      if (store.waitingClosure(w.waitId)) continue;
      const retry = store.waitingRetry(w.waitId);
      const parts = Array.isArray(w.parts) ? w.parts : undefined;
      const body = typeof w.body === 'string' ? w.body : undefined;
      const reason = ((w as { reason?: unknown }).reason as WaitReason | undefined) ?? 'baseline-held';
      const split = (w as { split?: SplitBinding }).split;
      const close = async (state: 'proposed' | 'gave-up', outcome: string): Promise<void> => {
        const r = await store.write('pr-description-waiting', { waitId: w.waitId, state, toolName: w.toolName, repository: w.repository, prNumber: w.prNumber, oldBodySha: w.oldBodySha, outcome },
          `tj:pr-description-waiting:${w.waitId}:closed`);
        if (!wrote(r.ok)) { d.log?.('pr-description-waiting-close-not-recorded', { waitId: w.waitId, state, outcome }); return; }
        if (state === 'gave-up') gaveUp.push({ waitId: w.waitId, repository: w.repository, prNumber: w.prNumber, outcome });
      };
      const schedule = async (attempt: number, nextAt: number, outcome: string, tag: string): Promise<void> => {
        const r = await store.write('pr-description-waiting', { waitId: w.waitId, state: 'retry', toolName: w.toolName, repository: w.repository, prNumber: w.prNumber, oldBodySha: w.oldBodySha,
          attempt, nextAt: new Date(nextAt).toISOString(), outcome }, `tj:pr-description-waiting:${w.waitId}:${tag}`);
        if (!wrote(r.ok)) d.log?.('pr-description-waiting-retry-not-recorded', { waitId: w.waitId, attempt });
      };
      // A decision retires it (the owner's, or the Chief's): recorded and listed, never a clock.
      if (retired.has(w.waitId)) { await close('gave-up', 'retired-by-decision'); continue; }
      // Round 10, Capacity: a paused request makes no autonomous reads. It resumes only on a reset (resumeWaitingAt after the
      // pause), a credential change after the pause, a new approved edit on the same pull request read back after the pause,
      // or, for a full queue, room in the owner's queue (no read is needed to see that).
      if (retry?.outcome?.startsWith('paused-')) {
        const pausedAt = Number.isFinite(retry.at) ? retry.at : 0;
        const room = retry.outcome === 'paused-queue-full' && store.openRequests().length < tuned('openRequestCap');
        const newEdit = store.allReadbacks().some((r) => r.repository.toLowerCase() === w.repository.toLowerCase() && r.prNumber === w.prNumber && Date.parse(r.at) > pausedAt);
        if (!(resumeAt > pausedAt || credentialFpAt!.changedAt > pausedAt || newEdit || room)) continue;
      }
      const dueAt = retry ? retry.nextAt : (typeof w.nextAt === 'string' ? Date.parse(w.nextAt) : 0);
      if (dueAt > nowMs) continue;
      // Pause, not retire: past the attempt budget the request keeps its place, retries at the cap, and is raised once.
      const failed = async (why: string): Promise<void> => {
        const attempt = (retry?.attempt ?? 0) + 1;
        const paused = attempt >= tuned('waitingMaxAttempts');
        // Raised once when it first pauses (a resumed request that fails again pauses again without a second notice).
        if (attempt === tuned('waitingMaxAttempts')) gaveUp.push({ waitId: w.waitId, repository: w.repository, prNumber: w.prNumber, outcome: `paused-${why}` });
        await schedule(attempt, nowMs + (paused ? tuned('waitingRetryCapMs') : waitBackoff(attempt)), paused ? `paused-${why}` : why, `retry:${attempt}`);
      };
      // A legacy round 7 marker has no body anywhere durable: closed after this one look, never retried.
      if (body === undefined && !parts) { await close('gave-up', 'too-large'); continue; }
      // Waiting on a held baseline: that dispatch's readback is bounded, and its settlement nudges this pass.
      if (reason === 'baseline-held') { const still = store.baselineHold(w.repository, w.prNumber, w.oldBodySha, null); if (still.held && !still.settled) continue; }
      // Round 11: kept during a lease handover. Its approval is still unused, so there is no card to propose: the
      // re-invocation (reinvokeApproved) makes it. Once the approval is used or has expired it is read and handled like
      // any kept request (already landed: no-change, closed; expired: a fresh card).
      if (reason === 'handover-pending' && body !== undefined) {
        const eff = deriveEffect(w.toolName, { repository_full_name: w.repository, pr_number: w.prNumber, body });
        if (eff && store.unusedDescriptionApproval(eff.actionIdentity, new Date(nowMs))) {
          // Round 14, independent review: a predecessor that never exchanges again would hold this request with no bound
          // and no word. Past handoverUnreachableSyncIntervals it is raised to the Chief of Staff once (recorded, so a
          // later pass or a restart does not raise it again); it is never dispatched on that account and stays kept.
          const epoch = leaseEpochNow();
          if (epoch !== null && handoverPending(epoch, nowMs) && handoverStalled(epoch, nowMs) && retry?.outcome !== 'handover-unreachable') {
            gaveUp.push({ waitId: w.waitId, repository: w.repository, prNumber: w.prNumber, outcome: 'handover-unreachable' });
            await schedule(retry?.attempt ?? 0, nowMs + tuned('waitingRetryCapMs'), 'handover-unreachable', `handover:${nowMs}`);
          }
          continue;
        }
      }
      await withPullRequestLock(`${w.repository.toLowerCase()}#${w.prNumber}`, async () => {
        const live = await readPr(w.repository, w.prNumber, PR_ADMISSION_DEADLINE_LOCAL_MS);
        if (!live.ok) { await failed(live.why === 'failed' ? 'baseline-unreadable' : 'no-read-access'); return; }
        if (parts) {
          const r = await startSplit(w.toolName, w.repository, w.prNumber, parts, live.pr, w.raisedBy, false, store.requestConversation(w.waitId)?.originConversation);
          if (r.ok && 'first' in r) asks.push(r.first);
          if (r.ok) await close('proposed', 'first' in r ? r.first.status : 'kept'); else await failed(r.error);
          return;
        }
        const input = { repository_full_name: w.repository, pr_number: w.prNumber, body: body! };
        const effect = deriveEffect(w.toolName, input);
        const edit = effect ? descriptionTarget(effect, input) : null;
        if (!effect || !edit) { await close('gave-up', 'not-a-description-edit'); return; }
        if (store.unusedDescriptionApproval(effect.actionIdentity)) { await close('proposed', 'already-proposed'); return; }
        const liveSha = bodySha(live.pr.body);
        if (liveSha === bodySha(body!)) { await close('proposed', 'no-change'); return; }
        const hold = store.baselineHold(w.repository, w.prNumber, liveSha, null);
        if (hold.held && !hold.settled) return; // the live text is itself held: that settlement nudges the next pass
        // The original caller's request has ended, so no caller capability is minted: a non-match result reaches the Chief
        // at once, and after a restart the Chief's capability is re-issued (section 4).
        const ask = hold.held
          ? await proposeDescriptionDiff(w.toolName, effect, edit, live.pr, BASELINE_TAKEN_REPLACEMENT_CARD, w.raisedBy, hold.holders, split, false, false, store.requestConversation(w.waitId)?.originConversation)
          : await proposeDescriptionDiff(w.toolName, effect, edit, live.pr, undefined, w.raisedBy, undefined, split, false, false, store.requestConversation(w.waitId)?.originConversation);
        // Still no room in the person's queue: no attempt is counted; checked again at the cap. Past waitingQueueMaxMs it
        // pauses the same way (the Chief told once), and stays kept until room frees or a decision retires it.
        if (ask.status === 'too-many-open') {
          const long = nowMs - Date.parse(w.at) > tuned('waitingQueueMaxMs');
          if (long && retry?.outcome !== 'paused-queue-full') gaveUp.push({ waitId: w.waitId, repository: w.repository, prNumber: w.prNumber, outcome: 'paused-queue-full' });
          await schedule(retry?.attempt ?? 0, nowMs + tuned('waitingRetryCapMs'), long ? 'paused-queue-full' : 'queue-full', `queue:${nowMs}`);
          return;
        }
        asks.push(ask);
        const sentOk = ask.status === 'sent' || ask.status === 'awaiting-acceptance' || ask.status === 'no-change';
        if (sentOk) await close('proposed', ask.status); else await failed(ask.status);
      });
    }
    return { asks, gaveUp };
  };

  /**
   * Round 9, Accepted Intake Must Drain (through dispatch). The description write is the GitHub connector's, run by the
   * asking session, so the server cannot make it from its stored body itself. For every kept request and split part whose
   * card the owner approved and whose approval is still unused, the server re-invokes the asking session (`raisedBy`):
   * one message carrying the approved body itself (round 10: no endpoint serves it), never a capability.
   * The first goes once the approval is `reinvokeAfterMs` old (a live caller makes the call first), then doubling from
   * `reinvokeBackoffMs`, at most `reinvokeMaxAttempts` times; then, or when no session is known, it is `unreached` and
   * returned once for the Chief. Each attempt is a durable record, with an in-memory backstop so a failed record write
   * cannot turn the 30-second pass into a resend loop. Lead machine only.
   */
  const keptTargets = (): Array<{ toolName: string; repository: string; prNumber: number; body: string; raisedBy?: string }> => {
    const out: Array<{ toolName: string; repository: string; prNumber: number; body: string; raisedBy?: string }> = [];
    // Round 13: closed records included (keptRequestRecords): a `proposed` closure is exactly the one to re-invoke.
    for (const w of store.keptRequestRecords()) {
      const closure = store.waitingClosure(w.waitId);
      // Round 14, independent review: a closed request nothing can use again leaves the scan: given up, or proposed and
      // its approval (one written after the closure) used, with none left unused.
      if (closure?.state === 'gave-up') { store.pruneKeptRequest(w.waitId); continue; }
      if (closure?.state === 'proposed' && typeof w.body === 'string') {
        const eff = deriveEffect(w.toolName, { repository_full_name: w.repository, pr_number: w.prNumber, body: w.body });
        if (eff && !store.unusedDescriptionApproval(eff.actionIdentity) && store.descriptionApprovalUsedSince(eff.actionIdentity, closure.at)) {
          store.pruneKeptRequest(w.waitId); continue;
        }
      }
      // Round 11: a request kept during a lease handover already holds an unused approval, so it is re-invoked too.
      const handoverKept = !closure && (w as { reason?: string }).reason === 'handover-pending';
      if (closure?.state !== 'proposed' && !handoverKept) continue;
      if (typeof w.body === 'string') out.push({ toolName: w.toolName, repository: w.repository, prNumber: w.prNumber, body: w.body, raisedBy: w.raisedBy });
    }
    for (const sp of store.splitRecords()) for (const body of sp.parts) out.push({ toolName: sp.toolName, repository: sp.repository, prNumber: sp.prNumber, body, raisedBy: sp.raisedBy });
    return out;
  };
  const reinvokeSentAt = new Map<string, number>();
  /** Round 10: when this process first held each lease epoch (the handover wait before a description dispatch). */
  const epochFirstHeldAt = new Map<number, number>();
  /**
   * Round 11: true while a description dispatch under `epoch` must wait for the handover (see admitInner). Evidence
   * first (`handoverCaughtUp`); null or absent falls back to the bounded `baselineHandoverMs` wait from when this
   * machine began holding the epoch. Single-machine installations never wait.
   */
  const handoverPending = (epoch: number, nowMs: number = Date.now()): boolean => {
    if (!d.leaseEpoch || epoch === SINGLE_MACHINE_LEASE_EPOCH) return false;
    const given = d.leaseHeldSinceMs?.(epoch);
    const first = typeof given === 'number' && Number.isFinite(given) ? given : (epochFirstHeldAt.get(epoch) ?? nowMs);
    if (!epochFirstHeldAt.has(epoch)) epochFirstHeldAt.set(epoch, first);
    const evidence = d.handoverCaughtUp ? d.handoverCaughtUp(first) : null;
    return evidence === null ? nowMs - first < tuned('baselineHandoverMs') : !evidence;
  };
  /**
   * Round 14, independent review (dead predecessor): true while the handover is pending on evidence (a source exists and
   * says not yet) and nothing has been heard from the machines it waits on for `handoverUnreachableSyncIntervals` sync
   * intervals, counted from the later of the takeover and their last exchange. Call after handoverPending(epoch).
   */
  const handoverStalled = (epoch: number, nowMs: number): boolean => {
    if (!d.leaseEpoch || epoch === SINGLE_MACHINE_LEASE_EPOCH || !d.handoverCaughtUp) return false;
    const first = epochFirstHeldAt.get(epoch);
    if (first === undefined || d.handoverCaughtUp(first) !== false) return false;
    const heard = d.handoverLastHeardMs?.() ?? null;
    const since = Math.max(first, typeof heard === 'number' && Number.isFinite(heard) ? heard : first);
    return nowMs - since >= tuned('handoverUnreachableSyncIntervals') * tuned('handoverSyncIntervalMs');
  };
  const reinvokeApproved = async (nowMs: number = Date.now()): Promise<{ reinvoked: string[]; unreached: Array<{ approvalId: string; repository: string; prNumber: number; text: string }> }> => {
    const reinvoked: string[] = [];
    const unreached: Array<{ approvalId: string; repository: string; prNumber: number; text: string }> = [];
    if (!d.holdsLease()) return { reinvoked, unreached };
    // Round 11: no re-invocation while the handover is pending: the call would only be kept again.
    const epochNow = leaseEpochNow();
    if (epochNow === null || handoverPending(epochNow, nowMs)) return { reinvoked, unreached };
    const seen = new Set<string>();
    for (const t of keptTargets()) {
      const effect = deriveEffect(t.toolName, { repository_full_name: t.repository, pr_number: t.prNumber, body: t.body });
      const a = effect ? store.unusedDescriptionApproval(effect.actionIdentity, new Date(nowMs)) : null;
      if (!a || seen.has(a.approvalId)) continue;
      seen.add(a.approvalId);
      if (nowMs - Date.parse(a.at) < tuned('reinvokeAfterMs')) continue;
      const prev = store.reinvokes(a.approvalId);
      const last = prev[prev.length - 1];
      if (last?.outcome === 'unreached') continue;
      if (last && Date.parse(last.nextAt) > nowMs) continue;
      const sentAt = reinvokeSentAt.get(a.approvalId);
      if (sentAt !== undefined && nowMs - sentAt < tuned('reinvokeBackoffMs')) continue;
      const attempt = (last?.attempt ?? 0) + 1;
      const base = { approvalId: a.approvalId, repository: t.repository, prNumber: t.prNumber, ...(t.raisedBy ? { raisedBy: t.raisedBy } : {}) };
      if (attempt > tuned('reinvokeMaxAttempts') || !t.raisedBy || !d.reinvoke) {
        reinvokeSentAt.set(a.approvalId, nowMs);
        await store.write('pr-description-reinvoke', { ...base, attempt, nextAt: new Date(nowMs).toISOString(), outcome: 'unreached' }, `tj:pr-description-reinvoke:${a.approvalId}:${attempt}`);
        unreached.push({ approvalId: a.approvalId, repository: t.repository, prNumber: t.prNumber, text: reinvokeText(t.toolName, t.repository, t.prNumber, a.approvalId, t.body) });
        continue;
      }
      let ok = false;
      // Round 10, ownership-gated side effect: the lease is checked again at delivery time, and the delivery itself sends
      // only to a session this machine owns at that moment (d.reinvoke answers false otherwise, recorded not-delivered).
      if (!d.holdsLease()) break;
      try { ok = await d.reinvoke(t.raisedBy, reinvokeText(t.toolName, t.repository, t.prNumber, a.approvalId, t.body)); }
      catch { ok = false; } // @silent-fallback-ok: recorded as not-delivered below and retried with backoff, then raised to the Chief
      reinvokeSentAt.set(a.approvalId, nowMs);
      const w = await store.write('pr-description-reinvoke', { ...base, attempt, nextAt: new Date(nowMs + tuned('reinvokeBackoffMs') * 2 ** (attempt - 1)).toISOString(), outcome: ok ? 'sent' : 'not-delivered' },
        `tj:pr-description-reinvoke:${a.approvalId}:${attempt}`);
      if (!w.ok) d.log?.('pr-description-reinvoke-not-recorded', { approvalId: a.approvalId, attempt });
      if (ok) reinvoked.push(a.approvalId);
    }
    return { reinvoked, unreached };
  };

  const baselineTakenAnswer = async (toolName: string, effect: DerivedEffect, edit: DescriptionTarget, pr: LivePullRequest, holders: string[], settled: boolean, raisedBy?: string, originConversation?: string): Promise<ProposeResult> => {
    if (!settled) return keepWaiting(toolName, edit, bodySha(pr.body), raisedBy, 'baseline-held', undefined, undefined, originConversation);
    return proposeDescriptionDiff(toolName, effect, edit, pr, BASELINE_TAKEN_REPLACEMENT_CARD, raisedBy, holders, undefined, true, true, originConversation);
  };

  const admitInner = async (toolName: string, toolInput: unknown, opts: AdmitOptions): Promise<{ decision: AdmissionDecision; effect: DerivedEffect | null; ask?: ProposeResult }> => {
    let resolvedConversation = opts.originConversation;
    let conversationResolved = opts.originConversation !== undefined;
    const resolveOrigin = async (): Promise<string | undefined> => {
      if (!conversationResolved) { conversationResolved = true; resolvedConversation = await opts.resolveConversation?.(); }
      return resolvedConversation;
    };
      const started = opts.startedAt ?? Date.now();
      const effect = deriveEffect(toolName, toolInput);
      const { rawInput, uncardable, edit, smallEdit } = descriptionEligibility(toolName, toolInput);
      const self = d.machineId ?? 'self';
      // Description route: only the lease holder reads the live description, once; that read serves the card, the
      // baseline check and the readback. A non-holder reads nothing and forwards as today.
      let live: LiveRead | null = null;
      let pending: PrDescriptionApprovalRecord | null = null;
      let baselineMatches = false;
      // Section 3, Budget: the read gets the time left before the caller's deadline (time spent waiting for the
      // per-pull-request lock included) minus the delivery reserve. A call with no time left reads nothing and voids
      // nothing, so the card it might have proposed could not outlive the caller's deadline.
      let budgetSpent = false;
      // A blocked kind answers first, as today: no read, no void, no card.
      const blockedNow = !!effect && ['write', 'modify', 'delete'].includes(effect.operation)
        && d.adaptiveTrust?.getTrustLevel(effect.service, effect.operation as OperationMutability).level === 'blocked';
      if (edit && effect && !blockedNow && d.holdsLease()) {
        const deadline = opts.deadlineMs ?? PR_ADMISSION_DEADLINE_LOCAL_MS;
        const remaining = descriptionReadBudgetMs(deadline, Date.now() - started, currentDeliveryReserveMs(deadline));
        if (remaining <= 0) budgetSpent = true;
        else {
          live = await readPr(edit.repository, edit.prNumber, remaining);
          pending = store.unusedDescriptionApproval(effect.actionIdentity);
          baselineMatches = !!pending && live.ok && bodySha(live.pr.body) === pending.oldBodySha;
        }
      }
      const decision = decideAdmission({
        effect,
        unchangedLegacy: (kind) => {
          if (effect?.floor.length) return false;
          // The PR create action used the legacy modify policy before its operation was corrected.
          // An explicit write decision takes over, while a prior block still takes precedence.
          if (effect?.matched && effect.action === 'github_create_pull_request') {
            const priorKind = `${effect.service}.modify`;
            return !store.lastChange(kind) && !store.hasUnreadableHistory(kind) && !store.hasUnreadableHistory(priorKind)
              && d.adaptiveTrust?.getTrustLevel(effect.service, 'write').level !== 'blocked'
              && d.adaptiveTrust?.getTrustLevel(effect.service, 'modify').level !== 'blocked'
              && store.legacyUnchanged(priorKind, self);
          }
          return store.legacyUnchanged(kind, self);
        },
        provenLevel: (kind) => {
          const [service, op] = [kind.slice(0, kind.lastIndexOf('.')), kind.slice(kind.lastIndexOf('.') + 1)];
          if (!d.adaptiveTrust || !['write', 'modify', 'delete'].includes(op)) return null;
          const last = store.lastChange(kind);
          if (!last) return null; // decision 10: no recorded grant means "Ask me first"
          const level = d.adaptiveTrust.getTrustLevel(service, op as OperationMutability).level;
          if (effect?.matched && requiresOwnerProofForSameLevelGrant(service, op, level)) {
            if (isTrustLevelRaise(last.to as TrustLevel, level)) return null;
            const receipt = last.consumptionId ? store.consumption(last.consumptionId) : null;
            const expected = proposalHashOf(trustGrantProofSubject(service, op, last.to));
            if (receipt?.principal !== 'owner' || receipt.proposalHash !== expected) return null;
          }
          return level;
        },
        unreadableHistory: (kind) => store.hasUnreadableHistory(kind),
        // An input the card cannot show exactly (too large, not an object, or a stand-in the hook sent)
        // can never be approved once: every such call would share one identity.
        // A description approval counts only on a baseline match, and is consulted before the uncardable
        // rule (the description route spec), so every check above it in decideAdmission keeps its order and answers first.
        unusedApproval: (id) => (edit ? (baselineMatches && pending && id === pending.actionIdentity ? { approvalId: pending.approvalId } : null)
          : uncardable ? null : store.unusedActionApproval(id)),
        currentLevel: (kind) => {
          const i = kind.lastIndexOf('.');
          const op = kind.slice(i + 1);
          if (!d.adaptiveTrust || !['read', 'write', 'modify', 'delete'].includes(op)) return null;
          const service = kind.slice(0, i);
          if (effect?.matched && effect.action === 'github_create_pull_request'
            && d.adaptiveTrust.getTrustLevel(service, 'modify').level === 'blocked') return 'blocked';
          return d.adaptiveTrust.getTrustLevel(service, op as OperationMutability).level;
        },
      });
      // Decision 13: only the serving-lease holder admits a governed effect; elsewhere it waits.
      // Taking access away needs no approval, but it is judged and recorded by the holder like every other effect.
      const takesAway = decision.verdict === 'not-gated' && decision.why === 'only-takes-access-away';
      if ((decision.verdict !== 'not-gated' || takesAway) && (decision.verdict !== 'legacy' || effect?.standingRepository) && !d.holdsLease()) {
        return { decision: { verdict: 'ask', why: 'holder-unreachable' }, effect };
      }
      // Create has no existing target. The connector cannot prove who owns a task ID, so of the calls on an existing
      // one only the plain pause of a reminder this very conversation made is let through.
      if (decision.verdict === 'ask' && (decision.why === 'no-grant' || decision.why === 'unknown-scope')) {
        if (isReminderCreate(toolName)) return { decision: { verdict: 'not-gated', why: 'session-schedule' }, effect };
        if (opts.ownReminderPause === true && reminderToPause(toolName, toolInput)) return { decision: { verdict: 'not-gated', why: 'own-schedule-pause' }, effect };
      }
      if (decision.verdict === 'proceed-once' && effect && edit && pending && live?.ok) {
        // The read was asynchronous: a lease lost meanwhile writes nothing. The re-check reads the holder and its
        // epoch; the dispatch carries that epoch, and the store refuses it if the epoch has moved (F1).
        const epoch = leaseEpochNow();
        if (!d.holdsLease() || epoch === null) return { decision: { verdict: 'ask', why: 'holder-unreachable' }, effect };
        // Rounds 10 and 11, Cross-Machine Coherence: the baseline claim is unique agent-wide only once the predecessor
        // holder's records have reached this machine. Round 11: that is shown by evidence, not a clock: a journal exchange
        // with the previous holder, completed after this machine began holding the lease, shows its last trust-journal
        // entry applied here (`handoverCaughtUp`, PrDescriptionHandover). Only where no evidence source is wired (journal
        // replication off) does the timer remain: `baselineHandoverMs` from when this machine began holding this epoch (the
        // lease coordinator's acquisition time, `leaseHeldSinceMs`), an unproven gap whose backstop is the readback's
        // conflict report (round 14; spec residuals). Until then the request is KEPT
        // (`handover-pending`) and the approval stays unused; the server re-invokes the caller once it can be made.
        // Single-machine installations (no lease epoch, or epoch 0 with no lease coordinator) are not affected.
        if (handoverPending(epoch)) {
          return { decision: { verdict: 'ask', why: 'handover-pending' }, effect, ask: await keepWaiting(toolName, edit, bodySha(live.pr.body), opts.raisedBy, 'handover-pending', undefined, undefined, await resolveOrigin()) };
        }
        const liveSha = bodySha(live.pr.body);
        // One dispatch per baseline: another dispatch holds this baseline until the evidence releases it.
        const hold = store.baselineHold(edit.repository, edit.prNumber, pending.oldBodySha, pending.approvalId);
        if (hold.held) {
          await resolveDescription(pending, effect, edit, 'void', opts.caller, 'baseline-taken');
          return { decision: { verdict: 'ask', why: 'no-grant' }, effect, ask: await baselineTakenAnswer(toolName, effect, edit, live.pr, hold.holders, hold.settled, opts.raisedBy, await resolveOrigin()) };
        }
        // The single-winner baseline key, under the same epoch: two machines can never both dispatch against one baseline.
        claimsInFlight.add(pending.approvalId);
        try {
          const claim = await store.write('pr-description-baseline', { approvalId: pending.approvalId, repository: edit.repository, prNumber: edit.prNumber,
            oldBodySha: pending.oldBodySha, leaseEpoch: epoch, claimant: bootNonce }, baselineClaimKey(edit.repository, edit.prNumber, pending.oldBodySha, store.baselineClaimCount(edit.repository, edit.prNumber, pending.oldBodySha)));
          if (!claim.ok) { d.log?.('pr-description-baseline-not-claimed', { approvalId: pending.approvalId }); return { decision: { verdict: 'ask', why: 'no-grant' }, effect }; }
          if (!(await resolveDescription(pending, effect, edit, 'dispatch', opts.caller, undefined, epoch))) return { decision: { verdict: 'ask', why: 'no-grant' }, effect };
        } finally { claimsInFlight.delete(pending.approvalId); }
        await settleEarlierDescriptionEdits(edit, liveSha, pending.approvalId);
        d.onDescriptionDispatch?.();
      } else if (decision.verdict === 'proceed-once' && effect) {
        // A small description edit's readback target is written first; it is read only once the dispatch is durable.
        if (smallEdit) {
          const t = await store.write('pr-description-target', { approvalId: decision.approvalId, actionIdentity: effect.actionIdentity, repository: smallEdit.repository,
            prNumber: smallEdit.prNumber, newBodySha: bodySha(smallEdit.body), ...(opts.caller ? { caller: opts.caller } : {}) }, `tj:pr-description-target:${decision.approvalId}`);
          // Already present (a crash between the two writes earlier) is harmless: the same target is dispatched now.
          if (!t.ok) d.log?.('pr-description-target-not-written', { approvalId: decision.approvalId });
        }
        // One use: the dispatch is recorded before the call is admitted; a second identical call asks again.
        const w = await store.write('dispatch', { approvalId: decision.approvalId, actionIdentity: effect.actionIdentity }, `tj:dispatch:${decision.approvalId}`);
        if (!w.ok) return { decision: { verdict: 'ask', why: 'no-grant' }, effect, ask: { status: 'not-recorded', message: 'The one-time dispatch could not be saved. The action remains refused; no new approval request was opened.' } };
        if (smallEdit) d.onDescriptionDispatch?.();
      }
      if ((decision.verdict === 'proceed' || decision.verdict === 'proceed-once' || takesAway) && effect) {
        // Section 4: every governed effect the holder admits gets an outcome row, "not yet checked".
        const ok = await outcomes.admitted({ kind: effect.kind, actionIdentity: effect.actionIdentity, person: 'owner', machine: d.machineId ?? 'self', via: takesAway ? 'only-takes-access-away' : decision.verdict === 'proceed' ? 'grant' : 'approved-once' });
        if (!ok) d.log?.('trust-outcome-write-failed', { kind: effect.kind });
      }
      if (decision.verdict === 'ask' && effect) {
        // Round 7, No Manual Work: a transient read failure keeps the request (drainWaiting reads again with backoff); only a
        // missing access, which no retry fixes, is answered as such.
        if (edit && budgetSpent) return { decision, effect, ask: await keepWaiting(toolName, edit, 'unread', opts.raisedBy, 'baseline-unreadable', undefined, undefined, await resolveOrigin()) };
        if (edit && live) {
          if (!live.ok) return { decision, effect, ask: live.why === 'failed' ? await keepWaiting(toolName, edit, 'unread', opts.raisedBy, 'baseline-unreadable', undefined, undefined, await resolveOrigin()) : { status: 'baseline-unreadable', message: BASELINE_UNREADABLE_NO_ACCESS } };
          const liveSha = bodySha(live.pr.body);
          if (liveSha === bodySha(edit.body)) return { decision, effect, ask: { status: 'no-change', message: NO_CHANGE } };
          // A card against a description another approved edit holds would be voided at dispatch: refuse while that edit is
          // unsettled, or offer the replacement card once it was not seen to land.
          const hold = store.baselineHold(edit.repository, edit.prNumber, liveSha, pending?.approvalId ?? null);
          if (hold.held && !hold.settled) return { decision, effect, ask: await keepWaiting(toolName, edit, liveSha, opts.raisedBy, 'baseline-held', undefined, undefined, await resolveOrigin()) };
          // An unused approval made against an earlier description is voided before a fresh card.
          let why: string | undefined;
          if (pending && pending.oldBodySha !== bodySha(live.pr.body)) {
            if (!d.holdsLease()) return { decision: { verdict: 'ask', why: 'holder-unreachable' }, effect };
            await resolveDescription(pending, effect, edit, 'void', opts.caller, 'baseline-changed');
            why = BASELINE_CHANGED;
          }
          if (hold.held) return { decision, effect, ask: await proposeDescriptionDiff(toolName, effect, edit, live.pr, [why, BASELINE_TAKEN_REPLACEMENT_CARD].filter(Boolean).join(' '), opts.raisedBy, hold.holders, undefined, true, true, await resolveOrigin()) };
          return { decision, effect, ask: await proposeDescriptionDiff(toolName, effect, edit, live.pr, why, opts.raisedBy, undefined, undefined, true, true, await resolveOrigin()) };
        }
        if (uncardable) return { decision, effect, ask: { status: 'too-large', message: 'This call cannot be shown exactly on a card (too large, or not a plain set of fields), so it cannot be approved once; the person can set the kind instead.' } as ProposeResult };
        // A small description edit is read back too, so its card's caller gets a closure capability (section 4).
        const ask = await timedProposeForAdmission({ kind: 'one-action', actionIdentity: effect.actionIdentity, toolName, effectKind: effect.kind, input: escapeForCard(rawInput) }, opts.raisedBy, !!smallEdit, await resolveOrigin());
        return { decision, effect, ask };
      }
      return { decision, effect };
    };


  let forwardTaskStep: ((r: TaskStepRequest, conversation: string) => Promise<TaskStepAnswer>) | null = null;
  const taskStepFor = createTaskSteps({
    store, holdsLease: () => d.holdsLease(), now: () => new Date(), encode: escapeForCard,
    lease: () => { const epoch = leaseEpochNow(); const behind = epoch !== null && handoverPending(epoch); return epoch === null ? null : { epoch, behind, stalled: behind && handoverStalled(epoch, Date.now()) }; },
    blocked: () => { const i = TASK_STEP_KIND.lastIndexOf('.'); return store.hasUnreadableHistory(TASK_STEP_KIND) || d.adaptiveTrust?.getTrustLevel(TASK_STEP_KIND.slice(0, i), TASK_STEP_KIND.slice(i + 1) as OperationMutability).level === 'blocked'; },
    propose: (change, originConversation) => service.proposeForAdmission(change, 'owner', { originConversation }),
  });
  const runtime: TrustAccountPathRuntime = {
    taskStepFor,
    taskStep: (r, conversation) => (d.holdsLease() || !forwardTaskStep ? taskStepFor(r, { machine: d.machineId ?? 'self', conversation }) : forwardTaskStep(r, conversation)),
    bindTaskStepForward: (fn) => { forwardTaskStep = fn; },
    store,
    service,
    ...(d.boardPolicyBound ? { boundPolicy: d.boardPolicyBound } : {}),
    ...(d.notifyOwner ? { notifyOwner: d.notifyOwner } : {}),
    holdsLease: () => d.holdsLease(),
    bindDevices: (devices) => service.bindDevices(devices),
    propose: async (c, opts = {}) => {
      // SEC-162: settings are per machine, and an approval is applied on the lease holder (the only
      // machine that consumes receipts). A settings card asked elsewhere would change the wrong machine.
      if (c.kind === 'config-patch' && !d.holdsLease()) {
        return { status: 'other-machine', message: 'This machine does not take approvals, and an approved change would be made on the lead machine instead of this one. Ask for this change on the lead machine.' };
      }
      return service.propose(c.kind === 'config-patch' ? { ...c, basedOn: configRevision(c.patch) } : c, 'owner', opts);
    },
    async ingest(r) {
      if (!service.claims(r)) return 'not-for-us';
      if (d.holdsLease()) return service.onReceipt(r);
      // SEC-088: not the holder. A receipt this machine wrote would reach the holder as a record whose
      // every field is this machine's word, and a compromised paired machine could write the owner's
      // "approve" that way. So nothing is handed over: the owner is told to send the reply again,
      // and the holder (which polls the chat itself) sees it first-hand.
      return service.onReceiptAwayFromHolder(r);
    },
    tap: (t, verified) => service.onTap(t, verified),
    async onPeerRecords(records) {
      store.applyCommitted(records);
      if (!d.holdsLease()) return;
      for (const { data } of records) {
        if (data.recordType !== 'receipt') continue;
        const r = data as unknown as Receipt;
        if (store.receiptConsumed(r.uniqueKey)) continue;
        // SEC-088: a receipt replicated from a peer is that peer's claim, never the owner's reply.
        // It approves nothing and accepts nothing; only a receipt this machine's own adapter
        // received (ingest above, as the holder) does.
        d.log?.('trust-peer-receipt-ignored', { uniqueKey: r.uniqueKey, adapter: r.adapter, receivedBy: (data as { receivedBy?: unknown }).receivedBy ?? null });
      }
    },
    readPullRequest: (repository, prNumber, deadlineMs) => readPr(repository, prNumber, deadlineMs),
    async proposeSplit(toolName, repository, prNumber, parts, raisedBy, originConversation) {
      const bad = (status: number, error: string, detail: string): SplitResult => ({ ok: false, status, error, detail });
      if (!d.holdsLease()) return bad(409, 'not-holder', 'Only the lead machine carries a split; try again there.');
      // Round 7: no part count ceiling. The parts are approved one card at a time, and the only limit is the journal floor
      // below (the whole split record must fit one replicated journal line).
      if (!Array.isArray(parts) || parts.length < 2 || !parts.every((b) => typeof b === 'string')) return bad(400, 'invalid-parts', 'parts must be at least 2 complete descriptions, in order.');
      const inputs = parts.map((body) => ({ repository_full_name: repository, pr_number: prNumber, body }));
      const effects = inputs.map((i) => deriveEffect(toolName, i));
      if (effects.some((e, i) => !e || !descriptionTarget(e, inputs[i]))) return bad(400, 'not-a-description-edit', 'The tool and repository do not name a pull request description edit.');
      // A part of any size is allowed, a short truthful final part included: every part is shown on a diff card, and at
      // admission an edit with an unused diff approval for its exact identity takes the diff path whatever its size
      // (descriptionEligibility), so a small part is approved and dispatched in order like the rest.
      // The split record carries every part and replicates as one journal entry, so it must fit the journal's real
      // replicated entry limit, measured on the record as it will be encoded (splitRecordFits); a larger change is split
      // into fewer, smaller descriptions or goes on a full-diff card.
      const probeKey = 'tj:pr-description-split:split-000000000000000000000000';
      const probe = { splitId: 'split-000000000000000000000000', toolName, repository, prNumber, oldBodySha: '0'.repeat(64), parts };
      if (!splitRecordFits(probe, probeKey, d.machineId)) return bad(413, 'split-too-large', `The split record would be ${splitRecordEncodedBytes(probe, probeKey, d.machineId)} bytes as a journal line, over the journal's ${REPLICATED_RECORD_MAX_ENTRY_BYTES}-byte limit for one replicated record.`);
      const live = await readPr(repository, prNumber, PR_ADMISSION_DEADLINE_LOCAL_MS);
      if (!live.ok) {
        if (live.why !== 'failed') return bad(503, 'baseline-unreadable', BASELINE_UNREADABLE_NO_ACCESS);
        // Round 7: a transient read failure keeps the split; drainWaiting starts it with its own bounded retry.
        const kept = await keepWaiting(toolName, { repository, prNumber, body: '' }, 'unread', raisedBy, 'baseline-unreadable', undefined, parts, originConversation);
        // Round 8: "kept" only when the split is a durable record; otherwise the refusal and its reason.
        if (kept.status === 'not-kept') return bad(kept.reason === 'waiting-full' ? 429 : kept.reason === 'too-large-to-keep' ? 413 : 503, kept.reason, kept.message);
        const waitId = store.waitingRequests().find((w) => w.repository === repository && w.prNumber === prNumber && Array.isArray(w.parts))?.waitId ?? '';
        return { ok: true, kept: true, waitId, detail: ('message' in kept && kept.message) ? kept.message : BASELINE_UNREADABLE_KEPT };
      }
      return startSplit(toolName, repository, prNumber, parts, live.pr, raisedBy, true, originConversation);
    },
    async onDescriptionMatch(approvalId) {
      const consumption = store.consumption(approvalId);
      const req = consumption ? store.request(consumption.requestId) : null;
      const change = req?.change as TrustChange | undefined;
      if (!change || change.kind !== 'pr-description-diff' || !change.split || !d.holdsLease()) return null;
      const sp = store.split(change.split.splitId);
      const next = change.split.part + 1;
      if (!sp || next >= sp.parts.length) return null;
      const body = sp.parts[next]!;
      const input = { repository_full_name: sp.repository, pr_number: sp.prNumber, body };
      const effect = deriveEffect(sp.toolName, input);
      if (!effect) return null;
      // Proposed once per part: an open or answered card for this exact edit is not proposed again.
      if (store.unusedDescriptionApproval(actionIdentityOf(sp.toolName, input))) return null;
      const live = await readPr(sp.repository, sp.prNumber, PR_ADMISSION_DEADLINE_LOCAL_MS);
      // Round 7: an unreadable description keeps the next part (drainWaiting reads again with its own backoff), never drops it.
      if (!live.ok) { d.log?.('pr-description-split-next-unreadable', { splitId: sp.splitId, part: next }); return keepWaiting(sp.toolName, { repository: sp.repository, prNumber: sp.prNumber, body }, 'unread', undefined, 'baseline-unreadable', { splitId: sp.splitId, part: next, of: sp.parts.length, predecessor: approvalId }, undefined, store.requestConversation(sp.splitId)?.originConversation); }
      return proposeDescriptionDiff(sp.toolName, effect, { repository: sp.repository, prNumber: sp.prNumber, body }, live.pr, undefined, undefined, undefined,
        // No caller request answers here, so no caller capability is minted: its result reaches the Chief at once.
        { splitId: sp.splitId, part: next, of: sp.parts.length, predecessor: approvalId }, false, true, store.requestConversation(sp.splitId)?.originConversation);
    },
    async onDescriptionSettled() {
      // Round 7: a settlement is only a nudge. Every kept request has its own bounded drain, so a settlement drains the
      // requests that are due now, and the readback's 30-second pass drains the rest, settlement or not.
      return (await drainWaiting()).asks;
    },
    drainWaiting: (nowMs?: number) => drainWaiting(nowMs),
    reinvokeApproved: (nowMs?: number) => reinvokeApproved(nowMs),
    claimantGone(claim) {
      const epoch = leaseEpochNow();
      if (epoch === null) return null; // no proof either way: keep the claim
      if (claim.leaseEpoch !== epoch) return 'epoch-moved';
      if (claim.claimant !== bootNonce) return 'process-restarted';
      return claimsInFlight.has(claim.approvalId) ? null : 'admission-ended';
    },
    prDescription: {},
    async admit(toolName, toolInput, opts = {}) {
      // Description route: description admissions on the holder are serialized per pull request, from the
      // dispatch-time read to the resolution write.
      const pre = descriptionEligibility(toolName, toolInput);
      if (pre.edit && d.holdsLease()) {
        const queued = { ...opts, startedAt: opts.startedAt ?? Date.now() };
        return withPullRequestLock(`${pre.edit.repository.toLowerCase()}#${pre.edit.prNumber}`, () => admitInner(toolName, toolInput, queued));
      }
      return admitInner(toolName, toolInput, opts);
    },
    async importLegacyAndWriteFallback() {
      const li = d.legacyImport;
      let imported = 0;
      if (li && !li.alreadyImported()) {
        const plan = planLegacyImport({
          gateEnabled: li.gateEnabled, gateServices: li.gateServices, readOnlyServices: li.readOnlyServices,
          // A joining machine imports only kinds still unchanged-legacy somewhere (decision 9).
          logServices: li.logServices(), mcpServers: li.mcpServers(), existingKeys: store.unchangedLegacyKeys(),
          // A record from another machine means this is not the first import, even if none is unchanged now.
          othersImported: store.legacyKeys().some((k) => store.legacyGrants(k).some((g) => g.machine !== (d.machineId ?? 'self'))),
        });
        const self0 = d.machineId ?? 'self';
        for (const g of plan.grants) {
          // A record this machine already wrote (an import that stopped part-way) counts as done.
          if (store.legacyGrants(g.key).some((x) => x.machine === self0)) continue;
          const w = await store.write('legacy-grant', { key: g.key, machine: self0, behaviour: g.behaviour, afterChange: store.lastChange(g.key)?.changeId ?? null }, `tj:legacy:${self0}:${g.key}`);
          if (!w.ok) return { imported, fileWritten: false, skipped: 'a legacy grant could not be recorded; the import will run again at the next start' };
          imported++;
        }
        if (!li.markImported()) return { imported, fileWritten: false, skipped: 'the import marker could not be saved' };
      }
      const self = d.machineId ?? 'self';
      const legacyKinds = store.legacyKeys().filter((k) => store.legacyUnchanged(k, self));
      const fileWritten = writeLegacyKindsFile(d.stateDir, {
        generatedAt: new Date().toISOString(),
        legacyKinds: legacyKinds.sort(),
        readToolNames: [],
      });
      return { imported, fileWritten };
    },
    threadlineStandingPolicyRevision(pooled = false) {
      if (!d.holdsLease() || !d.adaptiveTrust) return null;
      const services = pooled ? ['threadline', POOLED_THREADLINE_SEND_SERVICE] : ['threadline'];
      const revisions: string[] = [];
      for (const service of services) {
        const kind = `${service}.modify`;
        if (store.hasUnreadableHistory(kind)) return null;
        const entry = d.adaptiveTrust.getTrustLevel(service, 'modify');
        if (!pairedThreadlineApprovalScope(service, 'modify', entry.level)) return null;
        const last = store.lastChange(kind);
        if (!last || last.to !== entry.level || !last.consumptionId) return null;
        const proof = store.consumption(last.consumptionId);
        const expected = proposalHashOf(trustGrantProofSubject(service, 'modify', last.to));
        if (proof?.principal !== 'owner' || proof.proposalHash !== expected) return null;
        revisions.push(JSON.stringify([entry.level, entry.changedAt, last.changeId]));
      }
      return JSON.stringify(revisions);
    },
    async checkAtLoad() {
      if (!d.adaptiveTrust && !d.autonomyManager) return [];
      // Corrupt state (spec 6a): the stored profile could not be read, so every setting and
      // restriction is rebuilt from the committed change log before anything is admitted. A raise
      // with no recorded approval falls back to where it came from; a key whose history this build
      // cannot read is unavailable (blocked), never merely "Ask me first".
      const rebuilt: Narrowed[] = [];
      if (d.adaptiveTrust?.corruptAtLoad) {
        const keys = new Set(store.changeLog().map((c) => c.key));
        for (const key of keys) {
          const i = key.lastIndexOf('.');
          const service = key.slice(0, i), op = key.slice(i + 1);
          if (!['read', 'write', 'modify', 'delete'].includes(op)) continue;
          const last = store.lastChange(key)!;
          const unproven = last.direction === 'raise' && !(last.consumptionId && store.consumption(last.consumptionId));
          const level = (store.hasUnreadableHistory(key) ? 'blocked' : unproven ? (last.from ?? 'approve-always') : last.to) as TrustLevel;
          d.adaptiveTrust.applyCommittedLevel(service, op as OperationMutability, level, 'rebuilt from the committed change log after the stored settings could not be read');
          rebuilt.push({ key, from: 'unreadable', to: level, why: 'the stored settings could not be read' });
        }
        d.log?.('trust-profile-rebuilt', { keys: rebuilt.length });
      }
      const narrowed = d.adaptiveTrust ? [...rebuilt, ...checkTrustProfileAgainstLog(d.adaptiveTrust, store)] : [];
      // The autonomy profile: wider than its last committed switch, or a raise with no recorded approval.
      const lp = store.lastChange('autonomy.profile');
      const cur = d.autonomyManager?.getProfile();
      if (d.autonomyManager && lp && cur) {
        const unproven = lp.direction === 'raise' && !(lp.consumptionId && store.consumption(lp.consumptionId));
        const target = (unproven ? lp.from : lp.to) as AutonomyProfileLevel | null;
        if (target && profileRaises(target, cur).length > 0) {
          d.autonomyManager.setProfile(target, 'proof check at load: restored to the last approved profile');
          narrowed.push({ key: 'autonomy.profile', from: cur, to: target, why: unproven ? 'the last raise has no recorded approval' : 'the stored profile is wider than the last committed switch' });
        }
      }
      if (narrowed.length && d.notifyOwner) {
        await d.notifyOwner(`I restored ${narrowed.length === 1 ? 'one trust setting' : `${narrowed.length} trust settings`} to the last level you approved, because the stored value did not match the record: ${narrowed.map((n) => `${n.key} (${n.from} → ${n.to})`).join(', ')}. Nothing was widened.`).catch(() => {});
      }
      return narrowed;
    },
  };
  refreshFallback = () => { void runtime.importLegacyAndWriteFallback().catch(() => {}); };
  // ── bound board-policy approval: upgrade closure and recovery (rows 3 and 9) ──
  if (d.boardPolicyBound && d.holdsLease()) {
    // Row 3: the plain kind can only narrow now; an open plain request that would widen is closed at upgrade.
    for (const r of store.openRequests()) {
      const ch = r.change as { kind?: string; policy?: string } | undefined;
      if (ch?.kind === 'board-policy' && ch.policy !== 'every-agent-card') {
        void store.write('request-status', { requestId: r.requestId, status: 'superseded', detail: 'replaced by a bound request' });
      }
    }
  }
  let recovering = false;
  const recoverBound = async (): Promise<void> => {
    if (!d.boardPolicyBound || recovering) return;
    recovering = true;
    try { await recoverBoundOnce(); } finally { recovering = false; }
  };
  const recoverBoundOnce = async (): Promise<void> => {
    if (!d.boardPolicyBound) return;
    const self = d.machineId ?? 'self';
    for (const c of store.consumptionsWithoutOutcome()) {
      if (c.machine !== self || !c.recoverBy) continue;
      const req = store.request(c.requestId);
      const ch = req?.change as TrustChange | undefined;
      if (!req || ch?.kind !== 'board-policy-bound') continue;
      if (service.isInFlight(c.requestId)) continue;
      let outcome: { ok: boolean; detail?: string };
      let cancelled = false;
      if (d.boardPolicyBound.hasBound(c.consumptionId)) {
        outcome = d.boardPolicyBound.inForce(c.consumptionId)
          ? { ok: true, detail: 'recovered: the approval record was already saved' }
          : { ok: false, detail: 'saved, but superseded by a newer board setting' };
      }
      else if (Date.now() < new Date(c.recoverBy).getTime()) {
        const k = d.boardPolicyBound.check(ch);
        if (!k.ok) continue; // retried on the next tick until the deadline
        outcome = await d.boardPolicyBound.apply(ch, { requestId: c.requestId, consumptionId: c.consumptionId });
        if (!outcome.ok) continue;
      } else {
        if (!(await d.boardPolicyBound.voidConsumption(c.consumptionId))) continue;
        outcome = { ok: false, detail: 'not applied in time; cancelled' };
        cancelled = true;
      }
      const w = await store.write('apply-outcome', { requestId: c.requestId, consumptionId: c.consumptionId, outcome: outcome.ok ? 'applied' : 'not-applied', detail: (outcome.detail ?? '').slice(0, 500) || undefined, minReader: 2 }, `tj:outcome:${c.requestId}`);
      // Only the cancel branch tells the owner: a saved-but-superseded record may have started cards before the owner's
      // own strict save took it back, and that save already told him in one line (second-pass review, 2026-12-03).
      if (w.ok && cancelled) {
        // Row 9: confirmed counts only; local absence of starts is never reported as fleet-wide.
        void d.notifyOwner?.('Your approval was not applied in time, so it is cancelled. On this machine, no card started from it. Agent cards ask again; I can send you a fresh card.');
      }
    }
  };
  if (d.boardPolicyBound) {
    void recoverBound();
    const t = setInterval(() => { void recoverBound(); }, BOUND_RECOVERY_TICK_MS);
    t.unref?.();
  }

  return runtime;
}

/** Shared production initialization: no lifecycle test may substitute an unwired runtime. */
export async function initializeTrustJourneyRuntime(deps: TrustJourneyRuntimeDeps, bindIngress: (runtime: TrustAccountPathRuntime) => void) {
  const runtime = createTrustJourneyRuntime(deps);
  bindIngress(runtime);
  const narrowed = await runtime.checkAtLoad();
  const legacy = await runtime.importLegacyAndWriteFallback();
  return { runtime, narrowed, legacy };
}
