/**
 * A peer's preflight evidence is imported for diagnosis, never as standalone green authority.
 * Peer verifiers (spec docs/specs/local-verify-capacity.md Part D): a second machine runs
 * single PR verifies the serving-lease holder (the coordinator) hands it, and the
 * coordinator imports the records. This module holds the pure decisions and the
 * coordinator's HTTP client seam; the service owns the state.
 *
 * The decisions are deliberately narrow: a peer record can only ever be imported for the
 * exact attempt the coordinator dispatched, with exactly the inputs it dispatched, by the
 * same verifier code and policy, while the coordinator still holds the lease at the epoch it
 * dispatched under. Everything else is refused and the entry stays in the coordinator's queue.
 */

import { parseRentalBooking, type RentalBooking } from './rentalBooking.js';
import { parseSmallPeerTrialPolicy, type SmallPeerTrialPolicy } from './smallPeerMemory.js';
import type { MachineSignature } from '../core/AppRecordSignatures.js';
import { ATTEMPT_ID_RE, MAIN_VERIFY_PR, isValidPr, isValidSha, validateRecord, type LocalVerifyRecord } from './record.js';
import type { FailureDetail, IsolationInput } from './orchestrator.js';
import { IMPORT_RELATED_RERUN } from './policy.js';
import { isValidDeadlineScale } from './peerDeadlineScale.js';
import { parseFileCounts, type FileCountsRow } from './mainFileCounts.js';
import type { HelperEvent } from './borrowedNotices.js';
import { parseLikelyFailingWire, type FirstPartGroup, type LikelyFailingWire } from './firstPart.js';

/** The coordinator's durable reservation of one queue entry for one peer attempt. */
export interface RemoteMarker {
  /** Durable intent only. A fresh check is required before any cancel. */
  staleRetiring?: string;
  endpointDigest?: string;
  staleReleaseProven?: { attempt: string; base: string; head: string; tree: string; digest: string };
  slotId?: 0 | 1;
  /** Capacity and completed receipts both bind this trial dispatch. */
  trialReceiptExpected?: true;
  machineId: string;
  attemptId: string;
  leaseEpoch: number | null;
  sentAt: number;
  state: 'sending' | 'accepted';
  /** Immutable snapshot of what was dispatched: every later check compares against this. */
  dispatched: DispatchedInputs;
  /** SEC-113 D1: digest of the exact peer-run body sent; the peer's signed answer must carry it. */
  requestDigest?: string;
  /**
   * docs/specs/local-verify-peer-works-through-restart.md B: the coordinator's restart-episode id when
   * this attempt was sent during a restart pause (it does not hold that episode's restart).
   */
  sentDuringPause?: string;
  /**
   * Same spec, C: the later lease epoch of this machine's unbroken holding the attempt was adopted
   * under. Only `markerCurrent` / `markerEpochDecision` read it; the record check in `importRefusal`
   * still compares the peer's signed `attempt.leaseEpoch` with `leaseEpoch`.
   */
  adoptedEpoch?: number;
  /**
   * The main-flaky list this attempt was offered: file paths and test names only (no failure
   * lines). Beside `dispatched`, never inside it (that is spread into the request body). A
   * missing or malformed list reads as empty (`offeredFlakyOnMain()`), so a restored marker
   * without one accepts no import-related clear (spec local-verify-import-related-rerun.md).
   */
  offeredFlakyOnMain?: Array<{ file: string; tests: string[] }>;
  /**
   * docs/specs/local-verify-per-peer-lane-limit.md D1: the deadline scale this attempt was sent
   * with, in [1, 2]; absent = 1. Fixed at dispatch and never re-read from live config.
   */
  deadlineScale?: number;
  /** Same spec, receipt grace: when a signed `done` result was first observed. Persisted. */
  doneObservedAt?: number;
}

/** The offered list of a marker as file → names; anything missing or malformed is an EMPTY list. Pure. */
export function offeredFlakyOnMain(marker: { offeredFlakyOnMain?: unknown }): Map<string, Set<string>> {
  const v = marker.offeredFlakyOnMain;
  const out = new Map<string, Set<string>>();
  if (!Array.isArray(v)) return out;
  for (const e of v) {
    const x = e as { file?: unknown; tests?: unknown } | null;
    if (!x || typeof x !== 'object' || typeof x.file !== 'string' || !Array.isArray(x.tests) || !x.tests.every((t) => typeof t === 'string')) return new Map();
    out.set(x.file, new Set(x.tests as string[]));
  }
  return out;
}

import { validOrdered } from './trainDispatch.js';
import type { TrainPlan } from './trainPrefix.js';

export interface StackPin {
  train?: TrainPlan;
  basePr: number;
  baseHeadSha: string;
  headSha: string;
  observedMainSha: string;
}

export interface DispatchedInputs {
  rentalBooking?: RentalBooking;
  /** A single ordinary PR offered during local confirmation. Bound by requestDigest. */
  confirmationFull?: true;
  stackPin?: StackPin;
  /** Only with `stackPin`: the peer has the tests run outside, or gives the change back. Without it no answer from outside is taken. */
  outside?: true;
  pr: number;
  headSha: string;
  baseSha: string;
  baseRefName: string;
  verifierVersion: string;
  policyHash: string;
  /** Present when the dispatched entry is a `main` verify (pr 0, head == base, base ref `main`). */
  /** `main-arbitration` (SEC-113 D2.4): run exactly like `main`, but the coordinator only uses the answer to settle a disagreement. */
  kind?: 'main' | 'main-arbitration';
}

/** The body of `POST /local-verify/peer-run`. */
export interface PeerRunRequest extends DispatchedInputs {
  slotId?: 0 | 1;
  smallPeerTrial?: SmallPeerTrialPolicy;
  attemptId: string;
  coordinatorMachineId: string;
  leaseEpoch: number | null;
  /**
   * The coordinator's isolation input (its last green `main`), so a peer run re-runs flakes exactly
   * as a local run would; with `importRelatedRerun` and `flakyOnMain` it also carries the
   * coordinator's switch and its list of main-flaky tests (the peer never computes a list).
   */
  isolation?: IsolationInput;
  /** Coordinator attests that its watcher can rediscover this candidate after lease movement. */
  preflightRediscoverable?: boolean;
  /**
   * A `main` verify only: the coordinator wants each file's counts and names-and-outcomes digest
   * back with a green record (the baseline results of borrowed helpers, spec
   * local-verify-borrowed-slices-count.md "Build decisions"). Absent: none are computed or sent.
   */
  fileCounts?: true;
  /**
   * PR verifies (spec local-verify-likely-failing-first.md B): the coordinator's likely-failing
   * list in use and the change's previous failures, at most 100 paths of at most 300 characters.
   * Sent only when not empty; a peer never builds its own list.
   */
  likelyFailing?: LikelyFailingWire;
  /** PR verifies: the coordinator's assignment of this pull request for the first-part trial. */
  firstPartGroup?: FirstPartGroup;
  /**
   * Per-peer hang-limit scale (spec local-verify-per-peer-lane-limit.md D1): a finite number in
   * [1, 2], fixed at dispatch. Absent means 1. Never sent (and refused) for `main` or
   * `main-arbitration`: those always run at today's constants. Covered by the result signature
   * through `requestDigest` over the body as parsed.
   */
  deadlineScale?: number;
}

export type PeerRefusal =
  | 'is-lease-holder' | 'peer-disabled' | 'peer-busy' | 'verifier-mismatch' | 'not-coordinator'
  | 'head-moved' | 'untrusted-head' | 'pr-unreadable' | 'attempt-cancelled' | 'invalid-request' | 'state-unwritable';

export type PeerRunAnswer = { ok: true; slotId?: 0 | 1; attemptId: string } | { ok: false; reason: PeerRefusal };

/** The peer's answer to `GET /local-verify/peer-result`. */
export type PeerResult =
  | { state: 'unknown' }
  | { state: 'running'; slotId?: 0 | 1; progress?: PeerProgress | null }
  | { state: 'done'; slotId?: 0 | 1; record: LocalVerifyRecord; run?: PeerMainRun; requestDigest?: string; sig?: MachineSignature; raw?: { slotId?: 0 | 1; record: unknown; run?: unknown; requestDigest?: unknown; sig?: unknown } };

/**
 * Why a peer-run `main` verify went red. A main record carries no failed files, and the
 * coordinator's main-red hold needs them to tell a repair from a doomed run.
 */
export interface PeerMainRun {
  reasons: string[];
  failures: FailureDetail[];
  /**
   * A green `main` verify the coordinator asked per-file counts of: file → [passed, failed,
   * skipped, to-do, digest]. Part of the signed answer (`run` is under the peer's signature).
   */
  fileCounts?: Record<string, FileCountsRow>;
}

const PEER_MAIN_RUN_LIMITS = Object.freeze({ reasons: 50, reasonChars: 500, failures: 30, fileChars: 300, messageChars: 2000 });

/** Bound and shape-check a peer's `run` detail; anything malformed is dropped, never trusted. Pure. */
export function parsePeerMainRun(v: unknown): PeerMainRun | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const x = v as { reasons?: unknown; failures?: unknown };
  const L = PEER_MAIN_RUN_LIMITS;
  const reasons = (Array.isArray(x.reasons) ? x.reasons : [])
    .filter((r): r is string => typeof r === 'string' && r.length > 0).slice(0, L.reasons).map((r) => r.slice(0, L.reasonChars));
  const failures: FailureDetail[] = [];
  for (const f of Array.isArray(x.failures) ? x.failures : []) {
    if (failures.length >= L.failures) break;
    const r = f as Partial<FailureDetail> | null;
    if (!r || typeof r.file !== 'string' || r.file.length === 0 || r.file.length > L.fileChars) continue;
    failures.push({
      file: r.file, lane: typeof r.lane === 'string' ? r.lane.slice(0, 100) : '',
      failed: typeof r.failed === 'number' && Number.isSafeInteger(r.failed) && r.failed >= 0 ? r.failed : 0,
      message: typeof r.message === 'string' ? r.message.slice(0, L.messageChars) : '',
      ...(typeof r.rerunMessage === 'string' ? { rerunMessage: r.rerunMessage.slice(0, L.messageChars) } : {}),
    });
  }
  // Strict: a malformed map is dropped whole (the coordinator then keeps no baseline from this verify).
  const fileCounts = (x as { fileCounts?: unknown }).fileCounts === undefined ? null : parseFileCounts((x as { fileCounts?: unknown }).fileCounts);
  if (fileCounts) return { reasons, failures, fileCounts };
  return reasons.length === 0 && failures.length === 0 ? undefined : { reasons, failures };
}

/**
 * docs/specs/local-verify-peer-works-through-restart.md E: what a running peer attempt has done so far,
 * read from the run's per-lane `*.progress.json` files. Metadata only: it decides when an attempt is
 * ended, never a verdict. `recordedMs` is the file's recorded duration on the machine running it (null =
 * no history; the lane's hang deadline is used); `slowdown` is this run's measured slowdown (>= 1).
 */
export interface PeerProgress {
  finishedFiles: number;
  lastFinishedAt: number | null;
  running: Array<{ file: string; seconds: number; lane: string; recordedMs: number | null }>;
  slowdown: number;
}

const PROGRESS_LIMITS = Object.freeze({ running: 40, fileChars: 300, laneChars: 40, maxSlowdown: 100 });

/** Bound and shape-check a peer's reported progress; anything malformed reads as null (unmeasurable). Pure. */
export function parsePeerProgress(v: unknown): PeerProgress | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const x = v as Record<string, unknown>;
  if (!Number.isSafeInteger(x.finishedFiles) || (x.finishedFiles as number) < 0) return null;
  if (!(x.lastFinishedAt === null || (typeof x.lastFinishedAt === 'number' && Number.isFinite(x.lastFinishedAt)))) return null;
  if (typeof x.slowdown !== 'number' || !Number.isFinite(x.slowdown) || x.slowdown < 1) return null;
  if (!Array.isArray(x.running) || x.running.length > PROGRESS_LIMITS.running) return null;
  const running: PeerProgress['running'] = [];
  for (const r of x.running) {
    const f = r as Record<string, unknown> | null;
    if (!f || typeof f.file !== 'string' || !f.file || f.file.length > PROGRESS_LIMITS.fileChars) return null;
    if (typeof f.lane !== 'string' || f.lane.length > PROGRESS_LIMITS.laneChars) return null;
    if (typeof f.seconds !== 'number' || !Number.isFinite(f.seconds) || f.seconds < 0) return null;
    if (!(f.recordedMs === null || (typeof f.recordedMs === 'number' && Number.isFinite(f.recordedMs) && f.recordedMs >= 0))) return null;
    running.push({ file: f.file, seconds: f.seconds, lane: f.lane, recordedMs: f.recordedMs as number | null });
  }
  return { finishedFiles: x.finishedFiles as number, lastFinishedAt: x.lastFinishedAt as number | null, running, slowdown: Math.min(PROGRESS_LIMITS.maxSlowdown, x.slowdown) };
}

export type PeerAttemptVerdict = 'progressing' | 'stalled' | 'unknown' | 'backstop';

/**
 * A lane key (`unit`, `integration-2`, `e2e-1`, and a lane's first part `e2e-first`,
 * docs/specs/local-verify-likely-failing-first.md) → its lane name. A first part must read as its
 * lane: a running file with no recorded duration takes its lane's hang deadline as its stall window,
 * and an unknown lane name would make a healthy first part unmeasurable at the review point.
 */
export function laneOfKey(key: string): string { return key.replace(/-(?:\d+|first)$/, ''); }

/**
 * Same spec, E: the stall window for a running attempt. Twice the longest recorded duration among the
 * files still running (a file with no history uses its lane's hang deadline), times this run's own
 * measured slowdown. null = nothing is running that could be measured (unmeasurable). Pure.
 */
export function stallWindowMs(p: PeerProgress, laneDeadlines: Readonly<Record<string, number>>): number | null {
  let longest = -1;
  for (const r of p.running) {
    // The lane is read through laneOfKey here too: a peer may report a raw key (`e2e-first`, `integration-2`).
    const d = r.recordedMs ?? laneDeadlines[r.lane] ?? laneDeadlines[laneOfKey(r.lane)] ?? null;
    if (d !== null && Number.isFinite(d) && d > longest) longest = d;
  }
  if (longest < 0) return null;
  return 2 * longest * Math.max(1, p.slowdown);
}

/**
 * Same spec, E: an attempt at or past the review point (`maxRunMs`) is judged, not killed. It ends
 * (`stalled`, `unknown`, `backstop`) unless a file finished within the stall window (`progressing`).
 * `childGone`: the run child is no longer alive (peer side only). Pure.
 */
export function judgePeerAttempt(input: {
  ageMs: number; progress: PeerProgress | null; startedAt: number; now: number; childGone?: boolean;
  laneDeadlines: Readonly<Record<string, number>>;
}): { verdict: PeerAttemptVerdict; finishedFiles: number | null; lastFinishedAgoMs: number | null; stallMs: number | null } {
  const p = input.progress;
  const lastFinishedAgoMs = p ? Math.max(0, input.now - (p.lastFinishedAt ?? input.startedAt)) : null;
  const stallMs = p ? stallWindowMs(p, input.laneDeadlines) : null;
  const base = { finishedFiles: p ? p.finishedFiles : null, lastFinishedAgoMs, stallMs };
  if (input.ageMs >= PEER_LIMITS.backstopMs) return { verdict: 'backstop', ...base };
  if (input.childGone || !p || stallMs === null || lastFinishedAgoMs === null) return { verdict: 'unknown', ...base };
  return { verdict: lastFinishedAgoMs > stallMs ? 'stalled' : 'progressing', ...base };
}

export interface PeerSlotStatus {
  /** No live flight, pending intent or unsettled recovery at this slot. */
  vacant?: true;
  slotId: 0 | 1;
  busy: boolean;
  inFlight: { attemptId: string; pr: number } | null;
  draining?: true;
}

/** Require a complete, unambiguous snapshot. Missing evidence cannot grant a second slot. */
export function parsePeerSlots(value: unknown): PeerSlotStatus[] | undefined {
  if (!Array.isArray(value) || value.length !== 2) return undefined;
  const slots: PeerSlotStatus[] = [];
  for (const row of value) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return undefined;
    const { slotId, busy, inFlight, draining, vacant } = row;
    if (vacant !== undefined && (vacant !== true || inFlight !== null)) return undefined;
    if ((slotId !== 0 && slotId !== 1) || typeof busy !== 'boolean' || slots.some(s => s.slotId === slotId)
      || (draining !== undefined && (draining !== true || !busy))) return undefined;
    if (inFlight !== null && (!busy || !inFlight || typeof inFlight.attemptId !== 'string'
      || !ATTEMPT_ID_RE.test(inFlight.attemptId) || !Number.isSafeInteger(inFlight.pr) || inFlight.pr < 0
      || slots.some(s => s.inFlight?.attemptId === inFlight.attemptId))) return undefined;
    slots.push({ slotId, busy, ...(vacant ? { vacant: true as const } : {}), inFlight: inFlight && { attemptId: inFlight.attemptId, pr: inFlight.pr },
      ...(draining ? { draining: true as const } : {}) });
  }
  return slots.sort((a, b) => a.slotId - b.slotId);
}

/** What the coordinator knows about one peer from `GET /local-verify/peer-status`. */
export interface PeerStatus {
  rentalBooking?: RentalBooking;
  /** Positive host semaphore observation for an unnumbered full worker. */
  suiteVacant?: true;
  slots?: PeerSlotStatus[];
  /**
   * test-machine-version-self-heal "Peer-status while disabled": false when the peer's verifier role is
   * fenced off (or its service was not built). A disabled peer is reachable: it is skipped for work and
   * never counts toward the breaker. Absent ⇒ enabled (older peers).
   */
  enabled?: boolean;
  smallPeerTrial?: SmallPeerTrialPolicy;
  inFlight: { attemptId: string; pr: number } | null;
  verifierVersion: string;
  policyHash: string;
  slotBusy: boolean;
  /** SEC-113 D1: the hash of the key this peer signs with now (a hint the coordinator checks against its own pins). */
  signerKeyHash?: string;
  /**
   * Borrowed helpers (spec local-verify-borrowed-slices-count.md, F "Who is told" and "The
   * record"), all optional and absent on a peer with no helper: this peer's helper events with
   * ids (the coordinator sends each notice once), whether it wants the coordinator's baseline
   * results, and the machine ids of its configured helpers (a returned record's `borrowed.helper`
   * must be one of them).
   */
  helperEvents?: HelperEvent[];
  wantsBaseline?: true;
  helpers?: string[];
  /**
   * docs/specs/local-verify-peer-drain.md: present while the machine owner has drained this peer
   * (it then also reports `slotBusy: true` and refuses new work). Coordinators that do not know the
   * field ignore it; `slotBusy` alone keeps them from offering work.
   */
  draining?: { until: string | null; reason: string; setAt: string | null; setBy: string; untilUnreadable?: true; stale?: true };
}

const PEER_HELPER_ID = /^[A-Za-z0-9_.:-]{1,64}$/;

/**
 * The borrowed-helper extras of a peer status answer, strictly: `wantsBaseline` only as `true`,
 * `helpers` only as at most two distinct machine ids, `helperEvents` only as an array (its
 * entries are parsed strictly where they are used). Anything malformed is left out. Pure.
 */
export function parsePeerBorrowedExtras(b: Record<string, unknown>): Pick<PeerStatus, 'helperEvents' | 'wantsBaseline' | 'helpers'> {
  const out: Pick<PeerStatus, 'helperEvents' | 'wantsBaseline' | 'helpers'> = {};
  if (b.wantsBaseline === true) out.wantsBaseline = true;
  if (Array.isArray(b.helpers) && b.helpers.length <= 2 && b.helpers.every((h) => typeof h === 'string' && PEER_HELPER_ID.test(h)) && new Set(b.helpers).size === b.helpers.length) out.helpers = [...(b.helpers as string[])];
  if (Array.isArray(b.helperEvents) && b.helperEvents.length <= 50) out.helperEvents = b.helperEvents as HelperEvent[];
  return out;
}

/** One configured peer. */
export interface PeerTarget {
  slots?: 2;
  machineId: string;
  /** Base URL of the peer's agent server, e.g. `http://192.168.87.30:4042`. */
  url: string;
  /**
   * Operator opt-in for ONE peer: it is still offered a verify when the resource check reads
   * `machine-busy`, `machine-busy-cpu` or `load-unknown` (a machine that is shared with other work and
   * whose owner has said verification comes first). Present only when the setting is exactly `true`.
   * Never overrides `machine-saturated`, `machine-offline`, memory pressure, size or pool membership (CMT-2085 D2b) on a FRESH
   * reading. A stale report's own verdict is not trusted: it reads `load-unknown`, or the heartbeat's raw
   * load average when that is recent. On `load-unknown` or busy the opt-in admits it for pull requests: build amendment 1, accepted by the verifier owner.
   */
  takesWorkWhenBusy?: true;
  /** docs/specs/local-verify-per-peer-lane-limit.md D1: this peer's deadline scale in (1, 2]; absent = 1. */
  deadlineScale?: number;
  /** Same spec, D2: the per-core load this peer counts as busy when it reports no processor-idle window, in [1, 8]. */
  busyLoadPerCore?: number;
  /** Fields of this entry that were present but out of range and so ignored (for the configuration audit). */
  ignoredFields?: Array<'deadlineScale' | 'busyLoadPerCore'>;
  /**
   * Optional strict offer ceiling on this peer's fresh per-core load, in (0, 1]: a new verify is offered
   * only when the reading is below it. `null` means the setting is present but invalid, which holds new
   * offers to this peer (never silently ignored, unlike the fields above). Absent = no ceiling.
   */
  maxLoadPerCore?: number | null;
}

/** The coordinator's narrow HTTP seam to its peers (Bearer auth lives in the implementation). */
export interface PeerClient {
  trialReceipts?(peer: PeerTarget, coordinator: string, attemptIds: string[]): Promise<import('./smallPeerReceipts.js').TrialPacket[]>;
  acknowledgeTrial?(peer: PeerTarget, ack: import('./smallPeerReceipts.js').TrialAck): Promise<boolean>;
  status(peer: PeerTarget): Promise<PeerStatus | null>;
  run(peer: PeerTarget, req: PeerRunRequest): Promise<PeerRunAnswer | null>;
  result(peer: PeerTarget, attemptId: string, slotId?: 0 | 1): Promise<PeerResult | null>;
  /** True when the peer answered the request itself, also when that place held another run. It never proves alone that the run is gone. */
  cancel(peer: PeerTarget, attemptId: string, slotId?: 0 | 1): Promise<boolean>;
  trialLease?(peer: PeerTarget, request: { attemptId: string; coordinatorMachineId: string; leaseEpoch: number; nonce?: string }): Promise<string | null>;
}

export const PEER_LIMITS = Object.freeze({
  /** At most this many peers. */
  maxPeers: 3,
  /** Remote attempts per queue entry before it is only ever run locally. */
  maxAttemptsPerEntry: 2,
  /** A remote attempt not done within this is abandoned on both sides; this, not a lane deadline, is what ends a stuck peer run. */
  maxRunMs: 60 * 60_000,
  /**
   * docs/specs/local-verify-peer-works-through-restart.md E: with `peerWorksThroughRestart` on, `maxRunMs`
   * is a review point and a progressing attempt keeps running, up to this absolute backstop: the longest
   * a run child can live under its own deadlines (fetch 5 + npm ci 10 + build/lint 15 + totalActiveMs 120).
   */
  backstopMs: 150 * 60_000,
  /**
   * A `main` verify on a peer that has not answered a poll for this long is taken back (and
   * cancelled there): while it is reserved no other `main` verify may start, and a suspect or
   * red main cannot wait out the run bound for a peer that went away.
   */
  mainSilentMs: 5 * 60_000,
  /**
   * An accepted ordinary PR, in confirmed travel fallback, whose peer has failed every result poll
   * for this long without a break is taken back: retired, cancelled there and run here, instead of
   * waiting out maxRunMs for a peer that went away (an M5 outage otherwise held one change up to an hour).
   */
  ordinarySilentMs: 10 * 60_000,
  /** Consecutive `main` requests a peer could not confirm before it is offered none, and for how long. */
  mainUnconfirmedLimit: 3,
  mainUnconfirmedPauseMs: 30 * 60_000,
  /** `unknown` for an attempt older than this means the peer has no such attempt. */
  unknownGraceMs: 2 * 60_000,
  /** Result polls at most this often per attempt. */
  pollMs: 60_000,
  /**
   * The same poll while the peer keeps answering `running`: the coordinator asks again every 5 s
   * (`fetchRunningResults`), so a finished result is not left on the peer. Just under those 5 s, so a
   * timer that fires a little early is not skipped. A missing or wrong-slot reply gets one uncounted retry after `running`.
   */
  runningPollMs: 4_000,
  /** "Is this change still open?" for a finished result: as long as that read itself may take (serviceSeams.ts, 45 s). */
  completionOpenMs: 45_000,
  /** Status reads at most this often per peer. */
  statusMs: 30_000,
  /** Consecutive transport/execution failures that open a peer's breaker, and how long it stays open. */
  breakerFailures: 3,
  breakerOpenMs: 30 * 60_000,
  /** Tombstones (cancelled/abandoned attempt ids) are kept this long on the peer. */
  tombstoneMs: 7 * 24 * 60 * 60_000,
});

const SHA_LIKE = (v: unknown): v is string => typeof v === 'string' && isValidSha(v);

const onlyKeys = (o: Record<string, unknown>, keys: readonly string[]) => Object.keys(o).every((k) => keys.includes(k));
const isIsoTime = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v));

/**
 * The import-related part of an isolation block (spec local-verify-import-related-rerun.md):
 * `importRelatedRerun` a boolean, `flakyOnMain` at most 200 files of at most 40 tests, every
 * string bounded. Exactly these keys, at every level. Pure.
 */
function importRelatedIsolationOk(iso: Record<string, unknown>): boolean {
  const L = IMPORT_RELATED_RERUN;
  if (!onlyKeys(iso, ['allowed', 'notCleanOnGreenMain', 'importRelatedRerun', 'flakyOnMain'])) return false;
  if (typeof iso.importRelatedRerun !== 'boolean' || !Array.isArray(iso.flakyOnMain) || iso.flakyOnMain.length > L.wireFiles) return false;
  return iso.flakyOnMain.every((e) => {
    const f = e as Record<string, unknown> | null;
    if (!f || typeof f !== 'object' || Array.isArray(f) || !onlyKeys(f, ['file', 'tests', 'namesCut'])) return false;
    if (typeof f.file !== 'string' || f.file.length < 1 || f.file.length > 300) return false;
    if (f.namesCut !== undefined && f.namesCut !== true) return false;
    return Array.isArray(f.tests) && f.tests.length <= L.namesPerFile && f.tests.every((x) => {
      const t = x as Record<string, unknown> | null;
      return !!t && typeof t === 'object' && !Array.isArray(t) && onlyKeys(t, ['test', 'at', 'line', 'lineCut', 'setHash', 'runLog'])
        && typeof t.test === 'string' && t.test.length >= 1 && t.test.length <= L.nameChars
        && isIsoTime(t.at) && typeof t.line === 'string' && t.line.length <= L.lineChars
        && (t.lineCut === undefined || t.lineCut === true)
        && typeof t.setHash === 'string' && /^[0-9a-f]{64}$/.test(t.setHash)
        && typeof t.runLog === 'string' && /^[0-9a-f]{0,64}(\.log)?$/.test(t.runLog);
    });
  });
}

function validStackPin(value: unknown, inputs: {
  pr?: unknown; headSha?: unknown; baseSha?: unknown; baseRefName?: unknown; kind?: unknown;
}): value is StackPin {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const pin = value as Record<string, unknown>;
  return inputs.kind === undefined && inputs.baseRefName === 'main'
    && onlyKeys(pin, ['basePr', 'baseHeadSha', 'headSha', 'observedMainSha', 'train'])
    && typeof pin.basePr === 'number' && Number.isSafeInteger(pin.basePr) && pin.basePr > 0 && pin.basePr !== inputs.pr
    && SHA_LIKE(pin.headSha) && pin.headSha === inputs.headSha
    && SHA_LIKE(pin.baseHeadSha) && pin.baseHeadSha === inputs.baseSha && SHA_LIKE(pin.observedMainSha)
    && (pin.train === undefined || (isValidPr(inputs.pr)
      && validOrdered(pin.train, pin.basePr, pin.baseHeadSha, inputs.pr, pin.headSha, pin.observedMainSha)));
}

/** Parse and validate a peer-run body. Exactly the fields of PeerRunRequest; nothing else. */
export function parsePeerRunRequest(body: unknown): PeerRunRequest | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  const keys = ['attemptId', 'pr', 'headSha', 'baseSha', 'baseRefName', 'verifierVersion', 'policyHash', 'coordinatorMachineId', 'leaseEpoch'];
  const extra = Object.keys(b).filter((k) => !keys.includes(k));
  if (!keys.every((k) => k in b) || extra.some((k) => k !== 'rentalBooking' && k !== 'confirmationFull' && k !== 'isolation' && k !== 'preflightRediscoverable' && k !== 'kind' && k !== 'fileCounts' && k !== 'likelyFailing' && k !== 'firstPartGroup' && k !== 'smallPeerTrial' && k !== 'deadlineScale' && k !== 'stackPin' && k !== 'outside' && k !== 'slotId')) return null;
  if ('slotId' in b && ((b.slotId !== 0 && b.slotId !== 1) || b.smallPeerTrial !== undefined)) return null;
  if (b.stackPin !== undefined && !validStackPin(b.stackPin, b)) return null;
  if ('outside' in b && (b.outside !== true || b.stackPin === undefined || (b.stackPin as StackPin).train !== undefined
    || b.smallPeerTrial !== undefined || b.slotId !== undefined)) return null;
  if ('rentalBooking' in b) {
    const train = (b.stackPin as StackPin | undefined)?.train;
    if (!parseRentalBooking(b.rentalBooking) || !train || b.smallPeerTrial !== undefined
      || train.leaseHolder !== b.coordinatorMachineId || train.leaseEpoch !== b.leaseEpoch
      || train.policyHash !== b.policyHash || train.verifierVersion !== b.verifierVersion) return null;
  }
  if (b.smallPeerTrial !== undefined && (b.kind !== undefined || !parseSmallPeerTrialPolicy(b.smallPeerTrial))) return null;
  // The likely-failing field is bounded and strict: a malformed one refuses the whole request.
  if (b.likelyFailing !== undefined && parseLikelyFailingWire(b.likelyFailing) === null) return null;
  if (b.firstPartGroup !== undefined && b.firstPartGroup !== 'with' && b.firstPartGroup !== 'without') return null;
  if (b.kind !== undefined && b.kind !== 'main' && b.kind !== 'main-arbitration') return null;
  // The peer enforces the scale bound itself; main and arbitration always run unscaled.
  if (b.deadlineScale !== undefined && (!isValidDeadlineScale(b.deadlineScale) || (b.kind !== undefined && b.deadlineScale !== 1))) return null;
  // Per-file counts are asked of a `main` verify only, and only as `true`.
  if (b.fileCounts !== undefined && (b.fileCounts !== true || b.kind !== 'main')) return null;
  if (b.confirmationFull !== undefined && (b.confirmationFull !== true || b.kind !== undefined
    || b.baseRefName !== 'main' || b.stackPin !== undefined || b.smallPeerTrial !== undefined
    || b.slotId !== undefined || b.deadlineScale !== undefined)) return null;
  if (b.preflightRediscoverable !== undefined && typeof b.preflightRediscoverable !== 'boolean') return null;
  if (b.isolation !== undefined) {
    const iso = b.isolation as { allowed?: unknown; notCleanOnGreenMain?: unknown } | null;
    if (!iso || typeof iso !== 'object' || typeof iso.allowed !== 'boolean' || !Array.isArray(iso.notCleanOnGreenMain)
      || iso.notCleanOnGreenMain.length > 200 || !iso.notCleanOnGreenMain.every((f) => typeof f === 'string' && f.length > 0 && f.length <= 300)) return null;
    // Strict keys and the new fields' shape apply only when the switch field is present: a block
    // without it parses as before, so a staggered install needs no flag day.
    if ('importRelatedRerun' in (iso as object) && !importRelatedIsolationOk(iso as Record<string, unknown>)) return null;
  }
  if (typeof b.attemptId !== 'string' || !ATTEMPT_ID_RE.test(b.attemptId)) return null;
  if (b.kind === 'main' || b.kind === 'main-arbitration') {
    // A `main` verify (or a SEC-113 arbitration of one): no PR, the head is its own base, and nothing PR-shaped rides along.
    if (b.pr !== MAIN_VERIFY_PR || b.headSha !== b.baseSha || b.baseRefName !== 'main' || b.preflightRediscoverable !== undefined || b.isolation !== undefined
      || b.likelyFailing !== undefined || b.firstPartGroup !== undefined) return null;
  } else if (typeof b.pr !== 'number' || !Number.isSafeInteger(b.pr) || b.pr <= 0) return null;
  if (!SHA_LIKE(b.headSha) || !SHA_LIKE(b.baseSha)) return null;
  if (typeof b.baseRefName !== 'string' || !/^[A-Za-z0-9._/-]{1,200}$/.test(b.baseRefName)) return null;
  if (typeof b.verifierVersion !== 'string' || !b.verifierVersion || b.verifierVersion.length > 200) return null;
  if (typeof b.policyHash !== 'string' || !/^[0-9a-f]{64}$/.test(b.policyHash)) return null;
  if (typeof b.coordinatorMachineId !== 'string' || !b.coordinatorMachineId || b.coordinatorMachineId.length > 200) return null;
  if (!(b.leaseEpoch === null || (typeof b.leaseEpoch === 'number' && Number.isSafeInteger(b.leaseEpoch) && b.leaseEpoch >= 0))) return null;
  return b as unknown as PeerRunRequest;
}

/**
 * docs/specs/local-verify-peer-works-through-restart.md C.2: the ONE test of whether a reservation is
 * current under the live lease. With the setting off (`adoptionOn` false) `adoptedEpoch` is ignored, so
 * every epoch change abandons exactly as before. Pure.
 */
export function markerCurrent(m: RemoteMarker, lease: { epoch: number | null }, adoptionOn: boolean): boolean {
  return (adoptionOn && m.adoptedEpoch !== undefined ? m.adoptedEpoch : m.leaseEpoch) === lease.epoch;
}

/** Identity of the original request only. Adoption cannot rewrite signed
 * evidence. Callers must check live ownership separately before credit. */
export function dispatchedAtEpoch(marker: RemoteMarker, epoch: number | null): boolean {
  return markerCurrent(marker, { epoch }, false);
}

export type LeaseChangedReason = 'lease-changed:holding-broken' | 'lease-changed:entry-moved' | 'lease-changed:verifier' | 'lease-changed:disabled';

export type MarkerEpochDecision =
  | { action: 'current' }
  | { action: 'wait'; why: 'unreadable' | 'not-held' | 'not-caught-up' }
  | { action: 'adopt'; fromEpoch: number | null; toEpoch: number }
  | { action: 'abandon'; reason: LeaseChangedReason };

/**
 * Same spec, C.3: what the coordinator does with a reservation on this tick's lease read. `holding` is
 * PR 3451's persisted holding record as `checkTrustHolding` left it this tick (it runs before the poll).
 * Every branch that cannot prove one unbroken holding of this machine since the dispatch epoch waits or
 * abandons; it never adopts. Pure.
 */
export function markerEpochDecision(m: RemoteMarker, i: {
  enabled: boolean;
  lease: { holds: boolean; epoch: number | null; holder: string | null; unreadable?: boolean };
  self: string;
  holding: { holder: string | null; epoch: number | null; since?: number | null } | null;
  entry: { kind?: 'main'; pr: number; headSha: string; baseSha: string; baseRefName: string } | null;
  verifierVersion: string;
  policyHash: string;
}): MarkerEpochDecision {
  const { lease } = i;
  if (!i.enabled) return markerCurrent(m, lease, false) && lease.holds && !lease.unreadable ? { action: 'current' } : { action: 'abandon', reason: 'lease-changed:disabled' };
  if (lease.unreadable) return { action: 'wait', why: 'unreadable' };
  if (lease.holder !== null && lease.holder !== i.self) return { action: 'abandon', reason: 'lease-changed:holding-broken' };
  if (!lease.holds) return { action: 'wait', why: 'not-held' };
  if (markerCurrent(m, lease, true)) return { action: 'current' };
  const h = i.holding;
  if (!h || h.holder !== i.self || h.epoch !== lease.epoch) return { action: 'wait', why: 'not-caught-up' };
  const since = h.since;
  const from = m.leaseEpoch;
  if (typeof since !== 'number' || !Number.isSafeInteger(since) || typeof from !== 'number' || !Number.isSafeInteger(from)
    || typeof lease.epoch !== 'number' || since > from || from >= lease.epoch) return { action: 'abandon', reason: 'lease-changed:holding-broken' };
  const d = m.dispatched;
  const e = i.entry;
  // A `main` verify is kept by the same checks: its commit is fixed, and the import judges it against main as it stands then.
  if (!e || e.kind !== d.kind || e.pr !== d.pr || e.headSha !== d.headSha || e.baseSha !== d.baseSha || e.baseRefName !== d.baseRefName) return { action: 'abandon', reason: 'lease-changed:entry-moved' };
  if (d.verifierVersion !== i.verifierVersion || d.policyHash !== i.policyHash) return { action: 'abandon', reason: 'lease-changed:verifier' };
  return { action: 'adopt', fromEpoch: m.adoptedEpoch ?? from, toEpoch: lease.epoch };
}

/** The optional marker fields, validated on read: a malformed one is dropped alone, never the marker. Pure. */
export function cleanMarkerExtras(m: RemoteMarker): RemoteMarker {
  const out: RemoteMarker = { ...m };
  if (out.staleRetiring !== undefined && out.staleRetiring !== "closed" && !isValidSha(out.staleRetiring)) delete out.staleRetiring;
  if (out.sentDuringPause !== undefined && !(typeof out.sentDuringPause === 'string' && /^[0-9a-f]{32}$/.test(out.sentDuringPause))) delete out.sentDuringPause;
  if (out.adoptedEpoch !== undefined && !(typeof out.adoptedEpoch === 'number' && Number.isSafeInteger(out.adoptedEpoch) && out.adoptedEpoch >= 0)) delete out.adoptedEpoch;
  // CMT-2085 D1: without its scale the attempt is judged unscaled, and a record run under a scale is then refused on import (peer-record-scale-mismatch), never counted.
  // Until then it has the unscaled run bound and hold, so it may be ended at 60 minutes (counted once against the peer).
  if (out.deadlineScale !== undefined && !isValidDeadlineScale(out.deadlineScale)) delete out.deadlineScale;
  if (out.doneObservedAt !== undefined && !(typeof out.doneObservedAt === 'number' && Number.isFinite(out.doneObservedAt))) delete out.doneObservedAt;
  return out;
}

/** Why a returned peer record must NOT be imported, or null when it may be. Pure. */
export function importRefusal(
  record: unknown,
  marker: RemoteMarker,
  ctx: {
    repo: string; verifierVersion: string; policyHash: string; holdsLease: boolean; leaseEpoch: number | null; coordinatorMachineId: string; adoptionOn?: boolean;
    /** The helpers the peer last reported as its own; a record's `borrowed.helper` must be one. Absent or empty: no borrowed field is accepted. */
    knownHelpers?: readonly string[];
  },
): string | null {
  const v = validateRecord(record);
  if (!v.ok) return `invalid-record:${v.errors.slice(0, 5).join(',')}`;
  const r = v.record;
  const d = marker.dispatched;
  if (!r.attempt) return 'no-attempt';
  if ((r.kind === 'main') !== (d.kind === 'main')) return 'wrong-kind';
  if (r.attempt.id !== marker.attemptId) return 'wrong-attempt';
  if (r.attempt.coordinatorMachineId !== ctx.coordinatorMachineId) return 'wrong-coordinator';
  if (r.machineId !== marker.machineId) return 'wrong-peer';
  if (r.repo !== ctx.repo) return 'wrong-repo';
  if (r.pr !== d.pr) return 'wrong-pr';
  if (r.headSha !== d.headSha) return 'wrong-head';
  if (r.outside && d.outside !== true) return 'outside-not-asked';
  if (r.baseSha !== d.baseSha) return 'wrong-base';
  if (r.baseRefName !== d.baseRefName) return 'wrong-base-ref';
  if (r.verifierVersion !== d.verifierVersion || r.verifierVersion !== ctx.verifierVersion) return 'verifier-mismatch';
  if (r.policyHash !== d.policyHash || r.policyHash !== ctx.policyHash) return 'policy-mismatch';
  if (!ctx.holdsLease) return 'not-lease-holder';
  // The reservation must be current under the live lease (an adopted one, at its adopted epoch), while
  // the peer's signed record still names the epoch the attempt was dispatched under.
  if (!markerCurrent(marker, { epoch: ctx.leaseEpoch }, ctx.adoptionOn === true) || r.attempt.leaseEpoch !== marker.leaseEpoch) return 'lease-epoch-changed';
  if (Date.parse(r.startedAt) < marker.sentAt - 5 * 60_000) return 'started-before-dispatch';
  // The record check validates the helper's id by format; whether it is a known machine is checked here.
  if (r.borrowed && !(ctx.knownHelpers ?? []).includes(r.borrowed.helper)) return 'borrowed-helper-unknown';
  // A clear on main evidence must be one this coordinator offered for this attempt: the file and
  // every cleared test name. A consistency check between two machines on one build.
  const cleared = (r.flakyRetried ?? []).filter((f) => f.importRelated === true);
  if (cleared.length > 0) {
    const offered = offeredFlakyOnMain(marker);
    for (const f of cleared) {
      const names = offered.get(f.file);
      if (!names || !(f.failedTests ?? []).every((t) => names.has(t))) return 'import-related-not-offered';
    }
  }
  return null;
}

/** Per-peer health for dispatch: a breaker over transport/execution failures only. */
export interface PeerHealth {
  consecutiveFailures: number;
  /** Last peer/coordinator version pair recorded as mismatched; audit dedupe only. */
  skewKey?: string | null;
  openUntil: number | null;
  /** The breaker opened because the peer did not answer: its first status answer closes it. */
  openUnreachable?: boolean;
  status: PeerStatus | null;
  statusAt: number;
  /** `status` was read for the lead view while this lead's attempt ran on the peer; dispatch re-reads before offering work. */
  statusReadWhileBusy?: boolean;
}

export function peerHealthy(h: PeerHealth | undefined, now: number): boolean {
  return !h || h.openUntil === null || now >= h.openUntil;
}

/** Record one failure; returns true when the breaker just opened. Busy is never passed here. */
export function noteFailure(h: PeerHealth, now: number): boolean {
  h.consecutiveFailures++;
  if (h.consecutiveFailures >= PEER_LIMITS.breakerFailures && (h.openUntil === null || now >= h.openUntil)) {
    h.openUntil = now + PEER_LIMITS.breakerOpenMs;
    h.consecutiveFailures = 0;
    return true;
  }
  return false;
}

/**
 * What the breaker signal tells the agent. Only new assignments stop: an attempt already sent stays
 * assigned until it is settled, and changes reserved for this peer wait instead of running here.
 */
export function peerBreakerNote(machineId: string, why: string, o: { outstanding: boolean; reserved: boolean }): string {
  return `The peer verifier ${machineId} failed ${PEER_LIMITS.breakerFailures} times in a row (last: ${why}). `
    + `It is offered no new verify for up to ${Math.round(PEER_LIMITS.breakerOpenMs / 60_000)} minutes.`
    + (o.outstanding ? ' An outstanding attempt is still assigned to this peer.' : '')
    + (o.reserved ? ' Changes reserved for this peer wait while that reservation applies.'
      : ' New work follows normal placement rules.');
}

export function noteSuccess(h: PeerHealth): void {
  h.consecutiveFailures = 0;
  h.openUntil = null;
}

/** A peer's `maxLoadPerCore`: a finite number in (0, 1], else null (present but invalid: holds offers). */
function validMaxLoadPerCore(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 1 ? v : null;
}

/** Validate a configured peer list (at most PEER_LIMITS.maxPeers; http(s) URLs; distinct ids). */
export function parsePeers(v: unknown, selfMachineId: string): PeerTarget[] {
  if (!Array.isArray(v)) return [];
  const out: PeerTarget[] = [];
  for (const p of v) {
    if (!p || typeof p !== 'object') continue;
    const { machineId, url, deadlineScale, busyLoadPerCore } = p as { machineId?: unknown; url?: unknown; deadlineScale?: unknown; busyLoadPerCore?: unknown };
    if (typeof machineId !== 'string' || !machineId || machineId === selfMachineId) continue;
    if (typeof url !== 'string' || !/^https?:\/\/[^\s/]+(:\d+)?\/?$/.test(url)) continue;
    if (out.some((o) => o.machineId === machineId)) continue;
    const ignored: Array<'deadlineScale' | 'busyLoadPerCore'> = [];
    const scaleOk = deadlineScale === undefined || isValidDeadlineScale(deadlineScale);
    if (!scaleOk) ignored.push('deadlineScale');
    const busyOk = busyLoadPerCore === undefined || (typeof busyLoadPerCore === 'number' && Number.isFinite(busyLoadPerCore) && busyLoadPerCore >= 1 && busyLoadPerCore <= 8);
    if (!busyOk) ignored.push('busyLoadPerCore');
    out.push({
      ...((p as { slots?: unknown }).slots === 2 ? { slots: 2 as const } : {}),
      machineId, url: url.replace(/\/$/, ''),
      // A scale of exactly 1 is the default and is not carried, so an unscaled entry stays byte-identical.
      ...(scaleOk && typeof deadlineScale === 'number' && deadlineScale > 1 ? { deadlineScale } : {}),
      ...(busyOk && typeof busyLoadPerCore === 'number' ? { busyLoadPerCore } : {}),
      ...(ignored.length > 0 ? { ignoredFields: ignored } : {}),
      // Exactly `true` only: a string, a number or a typo never opts a machine in.
      ...((p as { takesWorkWhenBusy?: unknown }).takesWorkWhenBusy === true ? { takesWorkWhenBusy: true as const } : {}),
      ...('maxLoadPerCore' in p ? { maxLoadPerCore: validMaxLoadPerCore((p as { maxLoadPerCore?: unknown }).maxLoadPerCore) } : {}),
    });
    if (out.length >= PEER_LIMITS.maxPeers) break;
  }
  return out;
}
