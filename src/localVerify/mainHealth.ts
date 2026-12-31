/**
 * Health of `main` for local-verify (spec docs/specs/local-verify-merge-authority.md
 * §2 "Post-merge verify of main", §3 main-red admission, Self-heal (c)).
 *
 * States:
 *   healthy       — the last `main` verify that counted was green.
 *   main-suspect  — a `main` verify failed once (re-run pending), or the state is
 *                   unknown (missing/unreadable watermark, a lease taken over from a
 *                   different machine, or `main` unverified for too long). Merges
 *                   are repair-only; no notice yet.
 *   main-red      — the re-run failed too. ONE deduped signal `local-verify:main-red`.
 *
 * Cleared only by a green verify of a head equal to or descending from the head
 * that went red (`git merge-base --is-ancestor`, through the verifier's git funnel).
 * An unknown-state suspect (no red head) is cleared by any green `main` verify.
 *
 * The watermark `state/local-verify/main-health.json` is a restriction: it can only
 * make admission stricter. Boot / same-machine re-acquisition with a readable
 * healthy file keeps `healthy`; a missing or unreadable file, or a different
 * machine, enters `main-suspect`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';

export type MainHealthState = 'healthy' | 'main-suspect' | 'main-red';

export interface MainHealthSnapshot {
  state: MainHealthState;
  /** The newest `main` head whose verify failed (null for an unknown-state suspect or healthy). */
  redHead: string | null;
  /** Why the state is what it is (boot-unknown, lease-foreign, first-failure, rerun-failed, unverified-too-long, green). */
  reason: string;
  lastGreenHead: string | null;
  since: number;
}

/** `mainSha`: the landing's own commit on main; null until GitHub names it. `at`: when it was handed over; null = not known. */
export interface UntestedLanding { pr: number; mainSha: string | null; at: string | null }

interface Watermark {
  v: 1;
  machineId: string;
  state: MainHealthState;
  redHead: string | null;
  lastGreenHead: string | null;
  reason: string;
  updatedAt: string;
  /** The serving-lease epoch this machine held when it last wrote (null = unknown / single machine). */
  leaseEpoch?: number | null;
  /** Landings on main that no complete run has tested together with it yet. Empty = none; null = the list could not be read. */
  untestedLandings?: UntestedLanding[] | null;
  /** The machine that held the lease at that epoch (this machine — the watermark is machine-local). */
  holderMachineId?: string;
  /**
   * When the oldest `main` merge with no green verify after it was first seen (ms). Absent = none
   * known. Kept across restarts so the 90-minute and 3-hour clocks do not start again at each boot
   * (spec docs/specs/local-verify-main-age-survives-restart.md).
   */
  oldestUnverifiedAt?: number;
  /**
   * Present = that age is UNKNOWN (the one encoding of unknown, in memory and here): the time
   * unknown was first seen, a lower bound for the 3-hour signal. Never beside `oldestUnverifiedAt`.
   */
  unknownSince?: number;
  /** Present = main is suspect for one reason only: another machine led meanwhile. This machine's own last word on main was green. */
  newLeaderOnly?: true;
}

/** Why the age of the oldest unverified merge is unknown (the `main-age-unknown` audit line). */
export type MainAgeUnknownReason = 'field-absent' | 'file-unreadable' | 'future' | 'non-finite' | 'other-machine' | 'carried';

/** The age of the oldest unverified `main` merge. `unknownSince !== null` means unknown (then `oldestUnverifiedAt` is null). */
export interface MainUnverifiedAge {
  oldestUnverifiedAt: number | null;
  unknownSince: number | null;
}

/**
 * A stored time, judged: usable (a finite number not in the future), absent, or why not.
 * Pure. A time in the future is what a backward wall-clock jump leaves behind.
 */
export function judgeStoredTime(v: unknown, now: number): { ok: true; at: number } | { ok: false; reason: 'absent' | 'future' | 'non-finite' } {
  if (v === undefined || v === null) return { ok: false, reason: 'absent' };
  if (typeof v !== 'number' || !Number.isFinite(v)) return { ok: false, reason: 'non-finite' };
  if (v > now) return { ok: false, reason: 'future' };
  return { ok: true, at: v };
}

export interface MainHealthSeams {
  now(): number;
  /** `git merge-base --is-ancestor <ancestor> <descendant>`; null when it cannot be decided. */
  isAncestor(ancestor: string, descendant: string): Promise<boolean | null>;
  /** Deduped attention signal (`local-verify:main-red`, `local-verify:main-unverified`). */
  signal?(key: string, detail: Record<string, unknown>): void;
  /** Called synchronously after every state change (the event-driven withdrawal hooks in here). */
  onChange?(snap: MainHealthSnapshot, prev: MainHealthSnapshot): void;
  /** Read at every write of the watermark, for readers outside this process. */
  untestedLandings?(): UntestedLanding[] | null;
  audit(event: Record<string, unknown>): void;
}

export const MAIN_HEALTH_LIMITS = Object.freeze({
  /** A merge with no green `main` verify after it for this long enters main-suspect. */
  unverifiedSuspectMs: 6 * 60 * 60 * 1000,
  /** The same limit where main is checked once a day (`mainCheckByClock`): a day, the check, one repeat and room. */
  unverifiedSuspectDailyMs: 30 * 60 * 60 * 1000,
  /** The local hour from which that daily check is due. */
  dailyCheckHour: 2,
});

const MIN = 60_000;
export const MAIN_VERIFY_LIMITS = Object.freeze({
  priority: 100,
  /** Starts once `main`'s head has been unchanged this long… */
  debounceMs: 2 * MIN,
  /** …but no later than this after the first unverified head. */
  debounceCapMs: 30 * MIN,
  maxEqualTreeCredits: 5,
  independentBaselineMs: 24 * 60 * MIN,
  /**
   * While `main` is suspect or red the wait is short: merging is closed until a green
   * `main` verify, so waiting only keeps it closed. Two minutes = the head read the same
   * on its first sight and two further reconcile passes (reads spanning 2 minutes), which absorbs one stale read of the previous
   * (failed) head. So while unhealthy the floor between head-changed verifies is 2 minutes
   * (a head that settles, then moves), and a head that changes on every
   * read is paced by the 10-minute cap. Each verify still needs the one slot, one entry is
   * pending at most, and merging is closed for the whole time.
   */
  unhealthyDebounceMs: 2 * MIN,
  unhealthyDebounceCapMs: 10 * MIN,
  /** An `error` (not a failure) re-queues with backoff at most this many times per head. */
  errorRetries: 3,
  errorBackoffMs: 5 * MIN,
});

// ---- the `main` verify scheduling decisions (pure; LocalVerifyService calls these,
//      and the self-action registry drives the SAME functions under sustained
//      pressure — tests/unit/self-action-convergence.test.ts) ----

/** The debounce state LocalVerifyService keeps for the observed remote `main` head. */
export interface MainHeadObservation {
  head: string | null;
  since: number;
  firstUnverifiedAt: number | null;
  handled: string | null;
  immediate: boolean;
}

/**
 * The "oldest merge with no green `main` verify after it" clock, after a GREEN `main`
 * verify. A verify of the current head (or of the head a release commit collapses into)
 * covers everything: the clock clears. A verify of an OLDER head that was main's head
 * when its run started still covers every merge made before that start, so the clock
 * moves forward to the run's start and never backwards. The caller passes
 * `runStartedAtMs` only for such a run; for a run that started on a head main had
 * already moved past (it waited in the queue, an error retry, the re-run after a first
 * failure) it passes null and the clock stays where it is. Leaving the clock untouched
 * in every older-head case (the behaviour until 2026-11-14) meant that once merges
 * landed more often than a verify takes, no verify was ever of the current head, the
 * clock never cleared, and main went `unverified-too-long` three hours after the last
 * restart however many green verifies had run.
 */
export function oldestUnverifiedAfterGreen(
  prev: number | null,
  verifiedHeadIsCurrent: boolean,
  runStartedAtMs: number | null,
  /**
   * When a head newer than the verified one was first observed (null = not known). A green
   * verify of head A covers every merge up to A, so the oldest merge it does not cover is the
   * one that replaced A, and that was observed at this time. This holds wherever the run
   * started and whatever `main` did meanwhile. Without it (2026-11-15) a merge or release
   * commit every 20 to 30 minutes meant no verified head was ever still current when its
   * run finished, the clock stayed at the first merge after boot, and `main` went
   * `unverified-too-long` three hours later with three green verifies on record.
   */
  supersededAtMs: number | null = null,
): number | null {
  if (verifiedHeadIsCurrent || prev === null) return null;
  let next = prev;
  if (runStartedAtMs !== null && Number.isFinite(runStartedAtMs)) next = Math.max(next, runStartedAtMs);
  if (supersededAtMs !== null && Number.isFinite(supersededAtMs)) next = Math.max(next, supersededAtMs);
  return next;
}

/** How many replaced heads the service remembers a replacement time for (bounded; oldest dropped). */
export const SUPERSEDED_HEADS_KEPT = 50;

/**
 * Record that `prevHead` stopped being `main`'s head at `now` (a different head was observed).
 * The FIRST such time is kept: a stale read that shows an old head again and then moves on
 * must not move its replacement time later (later would be the lenient direction), and the
 * head such a read leaves is not recorded at all. Pure apart from the map it is given.
 */
export function noteHeadSuperseded(map: Map<string, number>, prevHead: string | null, newHead: string, now: number): void {
  if (prevHead === null || prevHead === newHead || map.has(prevHead)) return;
  // A flip back to a head already known to have been replaced is a stale read (or a reset to old
  // history): the head being left was not replaced by something newer, so nothing is recorded.
  if (map.has(newHead)) return;
  map.set(prevHead, now);
  while (map.size > SUPERSEDED_HEADS_KEPT) map.delete(map.keys().next().value as string);
}

/**
 * The replacement time that a green verify of `head` covers up to: `head`'s own, or, when a
 * release commit of `head` took its place (a release commit changes no code, `releaseAlias`
 * maps it to its parent), the time that release commit was replaced in turn. The latest of
 * them, since each is covered. Null when `head` was never seen replaced. Pure.
 */
export function supersededAtFor(head: string, map: ReadonlyMap<string, number>, releaseAlias: ReadonlyMap<string, string>): number | null {
  let best: number | null = map.get(head) ?? null;
  for (const [release, parent] of releaseAlias) {
    if (parent !== head) continue;
    const t = map.get(release);
    // The release commit is still the head (never replaced): the caller's `verifiedHeadIsCurrent` covers that case.
    if (t !== undefined && (best === null || t > best)) best = t;
  }
  return best;
}

/**
 * A valid `main` head was observed at `now`: the next debounce state, and whether a
 * `main` verify is enqueued for it now. Enqueued once per head (`handled`), after 2
 * minutes of an unchanged head, or 30 minutes after the first unverified head, or at
 * once after boot / lease acquisition (`immediate`).
 *
 * `opts.healthy === false` (main is suspect or red) shortens the wait to
 * `unhealthyDebounceMs` unchanged, capped at `unhealthyDebounceCapMs` (never longer than
 * the limits passed in): merging is closed until a green `main` verify, so the long wait
 * only keeps it closed. On 2026-11-15 a repair merged at 01:13Z and `main` was not
 * re-verified until a restart at 02:24Z; two green PRs sat at `main-red · repair-only`
 * meanwhile. Not zero: the head is read from GitHub once a minute and one stale read of
 * the previous (failed) head must not start a verify of it. Still once per head (`handled`).
 */
export function decideMainHeadEnqueue(
  prev: MainHeadObservation,
  sha: string,
  now: number,
  limits: { debounceMs: number; debounceCapMs: number } = MAIN_VERIFY_LIMITS,
  opts: { healthy?: boolean } = {},
): { next: MainHeadObservation; enqueue: boolean } {
  const next: MainHeadObservation = { ...prev };
  if (sha !== next.head) { next.head = sha; next.since = now; }
  if (sha === next.handled) return { next, enqueue: false };
  if (next.firstUnverifiedAt === null) next.firstUnverifiedAt = now;
  const debounceMs = opts.healthy === false ? Math.min(limits.debounceMs, MAIN_VERIFY_LIMITS.unhealthyDebounceMs) : limits.debounceMs;
  const debounceCapMs = opts.healthy === false ? Math.min(limits.debounceCapMs, MAIN_VERIFY_LIMITS.unhealthyDebounceCapMs) : limits.debounceCapMs;
  const ready = next.immediate
    || now - next.since >= debounceMs
    || now - next.firstUnverifiedAt >= debounceCapMs;
  if (!ready) return { next, enqueue: false };
  next.immediate = false;
  next.handled = sha;
  next.firstUnverifiedAt = null;
  return { next, enqueue: true };
}

/** A `main` commit as GitHub describes it (subject, parents, files changed against its parent). */
export interface CommitInfo {
  /** Digest of the complete workflow bot release delta, never inferred from a capped list. */
  releaseDelta?: string | null;
  subject: string;
  tree?: string;
  parents: readonly string[];
  /**
   * Files the commit changes against its (only) parent, with GitHub's per-file `patch`
   * (omitted by GitHub for large diffs); null/absent = unknown ⇒ verify.
   */
  files?: ReadonlyArray<{ filename: string; patch?: string | null }> | null;
}

const RELEASE_SUBJECT = /^chore: release v\S+ \[skip ci\]$/;
/** The subject alone: it says a commit CLAIMS to be a release, and proves nothing (releaseCollapsesInto does). */
export function hasReleaseSubject(subject: string): boolean { return RELEASE_SUBJECT.test(subject.trim()); }
/** What a release commit may touch to be collapsed into its parent's verify. */
const RELEASE_FILES = [/^package-lock\.json$/, /^pnpm-lock\.yaml$/, /^CHANGELOG[^/]*$/, /^upgrades\/.+/];
/** A package.json (root or workspace) counts as release-only only when its diff changes just the "version" line. */
const PACKAGE_JSON = /^(?:packages\/[^/]+\/)?package\.json$/;
const VERSION_LINE = /^[+-]\s*"version"\s*:\s*"[^"]*",?\s*$/;

/** True when a unified-diff patch changes nothing but `"version"` lines (a missing patch is false). */
export function patchChangesOnlyVersion(patch: string | null | undefined): boolean {
  if (typeof patch !== 'string' || patch.length === 0) return false;
  const changed = patch.split('\n').filter((l) => (l.startsWith('+') || l.startsWith('-')) && !l.startsWith('+++') && !l.startsWith('---'));
  return changed.length > 0 && changed.every((l) => VERSION_LINE.test(l));
}

function isReleaseOnlyFile(f: { filename: string; patch?: string | null }): boolean {
  if (PACKAGE_JSON.test(f.filename)) return patchChangesOnlyVersion(f.patch);
  return RELEASE_FILES.some((re) => re.test(f.filename));
}

/**
 * A release commit (`chore: release v… [skip ci]`) whose ONLY parent this machine already
 * holds a `main` record for (or has queued/running), and whose diff against that parent
 * touches only release files (package-lock.json, pnpm-lock.yaml, CHANGELOG*, upgrades/**, and a
 * root or workspace package.json whose patch changes only its "version" line — a missing
 * patch is not release-only), changes nothing a verify checks beyond the parent's verify, so it never
 * triggers a `main` verify on its own. Anything else — another file, an unknown or
 * missing bot or tree proof, a parent with no record here (a force-pushed main) — is
 * verified as usual. Returns the covered parent, or null. Pure.
 */
export function releaseCollapsesInto(info: CommitInfo | null, covered: ReadonlySet<string>): string | null {
  if (!info || info.parents.length !== 1) return null;
  if (!RELEASE_SUBJECT.test(info.subject.trim())) return null;
  if (!covered.has(info.parents[0])) return null;
  const files = info.files;
  if (!files?.length || !/^[a-f0-9]{64}$/.test(info.releaseDelta ?? '')) return null;
  if (!files.every(isReleaseOnlyFile)) return null;
  return info.parents[0];
}

export type MainEnqueueDecision = { action: 'skip' } | { action: 'push' } | { action: 'replace' };

/**
 * Queue admission of a `main` verify for `sha`: at most one pending `main` entry; a
 * newer head replaces a pending one; a running one is never cancelled; a re-run never
 * displaces a newer pending head.
 */
export function decideMainEnqueue(i: {
  sha: string;
  why: 'head-changed' | 'rerun';
  /** The in-flight `main` verify, if the in-flight run is one. */
  inFlightMain: { headSha: string; cancelled: boolean } | null;
  /** The pending `main` entry's head, if one is queued. */
  pendingMainHead: string | null;
}): MainEnqueueDecision {
  if (i.why !== 'rerun' && i.inFlightMain && i.inFlightMain.headSha === i.sha && !i.inFlightMain.cancelled) return { action: 'skip' };
  if (i.pendingMainHead !== null) {
    if (i.pendingMainHead === i.sha) return { action: 'skip' };
    if (i.why === 'rerun') return { action: 'skip' }; // a newer pending head already covers it
    return { action: 'replace' };
  }
  return { action: 'push' };
}

/** A `main` verify ended in `error`: re-queue with backoff, at most `errorRetries` times per head, unless another check already covers that obligation. */
export function decideMainErrorRetry(
  i: { priorRetries: number; mainPending: boolean; now: number },
  limits: { errorRetries: number; errorBackoffMs: number } = MAIN_VERIFY_LIMITS,
): { retries: number; requeue: boolean; notBefore: number } {
  const retries = i.priorRetries + 1;
  return { retries, requeue: retries <= limits.errorRetries && !i.mainPending, notBefore: i.now + limits.errorBackoffMs * retries };
}

/**
 * A green PR verify on this machine after `main`'s own error retries ran out: re-arm one
 * `main` verify (throughput brainstorm 2026-11-12; the waiting-line wedge). Without this,
 * four deadline errors on one `main` head left `main` unverified with nothing queued, so
 * main health stayed suspect and the merge watcher offered no PR at all (2026-11-12
 * 12:34Z onward). "Something changed" is this machine just completing a full green run.
 * Bounded by green PR runs (each re-arms at most once), never by the clock, so the
 * always-erroring worst case of the main-schedule model is unchanged.
 */
export function decideMainRearmAfterGreen(i: {
  priorRetries: number;
  mainPending: boolean;
  mainInFlight: boolean;
  healthState: MainHealthSnapshot['state'];
}, limits: { errorRetries: number } = MAIN_VERIFY_LIMITS): boolean {
  if (i.healthState === 'healthy' || i.healthState === 'main-red') return false;
  if (i.mainPending || i.mainInFlight) return false;
  return i.priorRetries > limits.errorRetries;
}

export class MainHealth {
  private snap: MainHealthSnapshot;
  private readonly file: string;
  private readonly machineId: string;
  private readonly seams: MainHealthSeams;
  /** The red head whose single flake re-run has already been spent. */
  private rerunSpentFor: string | null = null;
  private readonly raised = new Set<string>();
  /** The lease epoch recorded in the watermark (kept across boots until an acquisition supplies a new one). */
  private leaseEpoch: number | null = null;
  /** The oldest unverified merge's first-seen time (null = none known, or unknown). Written with every watermark. */
  private oldestUnverifiedAt: number | null = null;
  /** Non-null = the age is unknown, since this time. */
  private unknownSince: number | null = null;
  /** The stored age is read once per process start, at the first load(). */
  private ageRestored = false;
  /**
   * Boot found no usable stored age: the first head observed that is not the last green one
   * makes the age unknown (never `now`), for this reason.
   */
  private bootUnknownReason: MainAgeUnknownReason | null = null;
  /** `main-age-unknown` is audited once per process start. */
  private unknownAudited = false;
  /** See Watermark.newLeaderOnly. Every other change of the state ends it (set). */
  private newLeaderOnly = false;

  constructor(stateDir: string, machineId: string, seams: MainHealthSeams) {
    this.file = path.join(stateDir, 'state', 'local-verify', 'main-health.json');
    this.machineId = machineId;
    this.seams = seams;
    this.snap = { state: 'main-suspect', redHead: null, reason: 'not-loaded', lastGreenHead: null, since: seams.now() };
  }

  get watermarkPath(): string { return this.file; }

  snapshot(): MainHealthSnapshot { return { ...this.snap }; }

  isHealthy(): boolean { return this.snap.state === 'healthy'; }

  /** Main is suspect, and only because another machine led meanwhile: that says nothing about main itself. */
  suspectOnlyByNewLeader(): boolean { return this.newLeaderOnly; }

  /**
   * Boot, or lease (re-)acquisition. `foreignHolder` is true when a different
   * machine held the lease since this machine last did (unknown ⇒ false: the
   * watermark decides).
   */
  load(opts: { foreignHolder?: boolean; epoch?: number | null } = {}): MainHealthSnapshot {
    const w = this.readWatermark();
    if (!this.ageRestored) { this.ageRestored = true; this.restoreAge(w); }
    // A gap from the stored epoch means another holder came in between (a
    // same-machine re-acquisition is the next epoch): treated as a different machine.
    const stored = typeof w?.leaseEpoch === 'number' ? w.leaseEpoch : null;
    const epochGap = typeof opts.epoch === 'number' && stored !== null && opts.epoch !== stored && opts.epoch !== stored + 1;
    this.leaseEpoch = opts.epoch !== undefined ? opts.epoch : stored;
    if (opts.foreignHolder || epochGap) {
      if (epochGap) this.seams.audit({ event: 'main-health-epoch-gap', storedEpoch: stored, epoch: opts.epoch });
      // Another machine held the lease in between: what merged meanwhile is not known here, so the
      // age is unknown. The bound is this machine's own earlier age when it has one (never later than
      // now), and an unknown already running keeps its start: a lease flap cannot push the signal back.
      const now = this.seams.now();
      if (this.unknownSince === null) this.unknownSince = this.oldestUnverifiedAt !== null ? Math.min(this.oldestUnverifiedAt, now) : now;
      this.oldestUnverifiedAt = null;
      this.bootUnknownReason = null;
      this.auditUnknown('other-machine');
      this.set({ state: 'main-suspect', redHead: w?.redHead ?? null, reason: epochGap ? 'lease-epoch-gap' : 'lease-foreign', lastGreenHead: w?.lastGreenHead ?? null },
        w?.machineId === this.machineId && !w.redHead && !!w.lastGreenHead && (w.state === 'healthy' || w.newLeaderOnly === true));
    } else if (!w || w.machineId !== this.machineId) {
      this.set({ state: 'main-suspect', redHead: w?.redHead ?? null, reason: w ? 'watermark-other-machine' : 'boot-unknown', lastGreenHead: w?.lastGreenHead ?? null });
    } else {
      // A readable watermark of this machine: kept as-is (healthy stays healthy, a freeze survives).
      this.set({ state: w.state, redHead: w.redHead, reason: w.state === 'healthy' ? 'watermark-healthy' : w.reason, lastGreenHead: w.lastGreenHead },
        w.state === 'main-suspect' && !w.redHead && w.newLeaderOnly === true);
    }
    return this.snapshot();
  }

  /**
   * Result of a `main` verify. Returns what the caller must do next:
   *   'rerun'          — re-run this head once (first failure → main-suspect)
   *   'cleared'        — unhealthy → healthy (re-run failed PR verifies)
   *   'none'
   */
  /** `detail` (bounded run-detail: reasons, failures, flaky re-runs) travels with the main-red signal. */
  /**
   * `age` (a green verify only): the age after this verify, as the service computed it. It is
   * written in the same watermark write as `lastGreenHead`, and it ends an unknown age.
   */
  async onVerify(head: string, outcome: 'success' | 'failure' | 'error', detail?: Record<string, unknown>, age?: { oldestUnverifiedAt: number | null }, beforeCommit?: () => boolean): Promise<'rerun' | 'cleared' | 'none' | 'stale'> {
    if (outcome === 'error') return 'none'; // only `failure` counts as red
    if (outcome === 'success') {
      const priorAge = { oldestUnverifiedAt: this.oldestUnverifiedAt, unknownSince: this.unknownSince, bootUnknownReason: this.bootUnknownReason };
      const stale = (): 'stale' => {
        this.oldestUnverifiedAt = priorAge.oldestUnverifiedAt;
        this.unknownSince = priorAge.unknownSince;
        this.bootUnknownReason = priorAge.bootUnknownReason;
        return 'stale';
      };
      let ageChanged = false;
      if (age) {
        const at = age.oldestUnverifiedAt !== null && Number.isFinite(age.oldestUnverifiedAt) ? age.oldestUnverifiedAt : null;
        ageChanged = at !== this.oldestUnverifiedAt || this.unknownSince !== null;
        this.oldestUnverifiedAt = at;
        this.unknownSince = null;
        this.bootUnknownReason = null;
      }
      if (this.snap.state === 'healthy') {
        if (beforeCommit && !beforeCommit()) return stale();
        this.set({ ...this.snap, lastGreenHead: head, reason: 'green' });
        return 'none';
      }
      const red = this.snap.redHead;
      let clears = red === null || red === head;
      if (!clears && red) {
        const anc = await this.seams.isAncestor(red, head).catch(() => null);
        clears = anc === true;
        if (anc === null) this.seams.audit({ event: 'main-health-ancestry-unknown', redHead: red, head });
      }
      if (!clears) {
        this.seams.audit({ event: 'main-health-green-not-descendant', redHead: red, head });
        if (ageChanged) {
          if (beforeCommit && !beforeCommit()) return stale();
          this.writeWatermark(); // the state is unchanged; the age still has to be recorded
        }
        return 'none';
      }
      const wasRed = this.snap.state === 'main-red';
      if (beforeCommit && !beforeCommit()) return stale();
      if (this.snap.state === 'main-suspect' && red) this.seams.audit({ event: 'main-flake', head: red });
      this.rerunSpentFor = null;
      this.raised.delete('local-verify:main-red');
      this.raised.delete('local-verify:main-unverified');
      this.set({ state: 'healthy', redHead: null, reason: 'green', lastGreenHead: head });
      return wasRed || red !== null ? 'cleared' : 'none';
    }
    // failure
    if (this.snap.state === 'healthy' || (this.snap.state === 'main-suspect' && this.rerunSpentFor !== head && this.snap.redHead !== head)) {
      this.rerunSpentFor = head;
      this.set({ ...this.snap, state: 'main-suspect', redHead: head, reason: 'first-failure' });
      return 'rerun';
    }
    // The re-run failed too (or a further head failed while already red).
    this.set({ ...this.snap, state: 'main-red', redHead: head, reason: 'rerun-failed' });
    this.raise('local-verify:main-red', { redHead: head, lastGreenHead: this.snap.lastGreenHead ?? 'unknown', rollback: "monitoring.greenPrAutoMerge.floor: 'actions' if the red is environmental", ...(detail ? { runDetail: detail } : {}) });
    return 'none';
  }

  /**
   * The files that failed once on `head` are green on a newer main: that first failure is no longer in doubt.
   * No head is called green by it, and the unverified age goes on. False: the state is about something else by now.
   */
  doubtEnded(head: string): boolean {
    if (this.snap.state !== 'main-suspect' || this.snap.reason !== 'first-failure' || this.snap.redHead !== head) return false;
    this.seams.audit({ event: 'main-flake', head });
    this.rerunSpentFor = null;
    this.set({ ...this.snap, state: 'healthy', redHead: null, reason: 'failed-files-green-on-newer-main' });
    return true;
  }

  /**
   * `main` has gone unverified (no green verify after a merge) for too long. `atLeast`: the time
   * given is a lower bound (the age is unknown), so `ageMs` reads "at least", never an exact age.
   */
  noteUnverifiedAge(oldestUnverifiedAt: number | null, opts: { atLeast?: boolean; limitMs?: number } = {}): void {
    if (oldestUnverifiedAt === null) return;
    const age = this.seams.now() - oldestUnverifiedAt;
    if (age <= (opts.limitMs ?? MAIN_HEALTH_LIMITS.unverifiedSuspectMs)) return;
    if (this.snap.state === 'healthy') this.set({ ...this.snap, state: 'main-suspect', reason: 'unverified-too-long' });
    else if (this.newLeaderOnly) { this.newLeaderOnly = false; this.writeWatermark(); } // a second reason has come
    this.raise('local-verify:main-unverified', { ageMs: age, ...(opts.atLeast ? { atLeast: true } : {}) });
  }

  /** The age of the oldest unverified merge as this machine holds it. */
  unverifiedAge(): MainUnverifiedAge {
    return { oldestUnverifiedAt: this.oldestUnverifiedAt, unknownSince: this.unknownSince };
  }

  /**
   * A valid `main` head was observed. A head that is not the last green one starts the age
   * when there is none: at `now` when this process saw the head leave green, and as UNKNOWN
   * when it is the first such head after a boot that found no usable stored age.
   */
  noteHeadObserved(sha: string): void {
    if (sha === this.snap.lastGreenHead) { this.bootUnknownReason = null; return; } // nothing unverified was found at boot
    if (this.unknownSince !== null || this.oldestUnverifiedAt !== null) return;
    const now = this.seams.now();
    if (this.bootUnknownReason !== null) {
      const reason = this.bootUnknownReason;
      this.bootUnknownReason = null;
      this.unknownSince = now;
      this.auditUnknown(reason);
    } else {
      this.oldestUnverifiedAt = now;
    }
    this.writeWatermark();
  }

  /** The current head is a release commit of the last green head: nothing is unverified. Clears the age and an unknown one. */
  clearUnverifiedAge(): void {
    this.bootUnknownReason = null;
    if (this.oldestUnverifiedAt === null && this.unknownSince === null) return;
    this.oldestUnverifiedAt = null;
    this.unknownSince = null;
    this.writeWatermark();
  }

  /** Once per process start: read the stored age from this machine's own watermark. */
  private restoreAge(w: Watermark | null): void {
    const now = this.seams.now();
    if (!w) { this.bootUnknownReason = fs.existsSync(this.file) ? 'file-unreadable' : 'field-absent'; return; }
    if (w.machineId !== this.machineId) { this.bootUnknownReason = 'other-machine'; return; }
    const since = judgeStoredTime(w.unknownSince, now);
    if (since.ok) { this.unknownSince = since.at; this.auditUnknown('carried'); return; }
    if (since.reason !== 'absent') { this.unknownSince = now; this.auditUnknown(since.reason); return; } // still unknown; a fresh bound
    const at = judgeStoredTime(w.oldestUnverifiedAt, now);
    if (at.ok) this.oldestUnverifiedAt = at.at;
    else this.bootUnknownReason = at.reason === 'absent' ? 'field-absent' : at.reason;
  }

  private auditUnknown(reason: MainAgeUnknownReason): void {
    if (this.unknownAudited) return;
    this.unknownAudited = true;
    this.seams.audit({ event: 'main-age-unknown', reason, unknownSince: this.unknownSince });
  }

  private raise(key: string, detail: Record<string, unknown>): void {
    if (this.raised.has(key)) return;
    this.raised.add(key);
    this.seams.audit({ event: 'signal', key, ...detail });
    try { this.seams.signal?.(key, detail); } catch { /* @silent-fallback-ok: a signal sink failure never changes the state */ }
  }

  private set(next: Omit<MainHealthSnapshot, 'since'>, newLeaderOnly = false): void {
    const prev = this.snap;
    this.newLeaderOnly = newLeaderOnly;
    const changed = prev.state !== next.state || prev.redHead !== next.redHead;
    this.snap = { ...next, since: changed ? this.seams.now() : prev.since };
    // Watermark first, then the synchronous withdrawal hook.
    this.writeWatermark();
    if (changed && prev.reason !== 'not-loaded') {
      this.seams.audit({ event: 'main-health', from: prev.state, to: next.state, redHead: next.redHead, reason: next.reason });
      try { this.seams.onChange?.(this.snapshot(), prev); } catch { /* @silent-fallback-ok: the next reconcile pass withdraws */ }
    }
  }

  private readWatermark(): Watermark | null {
    try {
      const o = JSON.parse(fs.readFileSync(this.file, 'utf-8')) as Watermark;
      if (o && o.v === 1 && typeof o.machineId === 'string'
        && (o.state === 'healthy' || o.state === 'main-suspect' || o.state === 'main-red')) return o;
    } catch { /* @silent-fallback-ok: missing/unreadable ⇒ main-suspect (the restrictive direction) */ }
    return null;
  }

  /** Writes the watermark again with the untested landings of now. False: it could not be written. */
  noteUntestedLandings(): boolean { return this.writeWatermark(); }

  private writeWatermark(): boolean {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const w: Watermark = {
        v: 1, machineId: this.machineId, state: this.snap.state, redHead: this.snap.redHead,
        lastGreenHead: this.snap.lastGreenHead, reason: this.snap.reason, updatedAt: new Date(this.seams.now()).toISOString(),
        leaseEpoch: this.leaseEpoch, holderMachineId: this.machineId,
        ...(this.newLeaderOnly ? { newLeaderOnly: true as const } : {}),
        ...(this.seams.untestedLandings ? { untestedLandings: this.seams.untestedLandings() } : {}),
        ...(this.unknownSince !== null ? { unknownSince: this.unknownSince } : this.oldestUnverifiedAt !== null ? { oldestUnverifiedAt: this.oldestUnverifiedAt } : {}),
      };
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(w)); /* state-registry: local-verify-main-health */
      fs.renameSync(tmp, this.file);
      return true;
    } catch (e) { // @silent-fallback-ok: audited; false tells the caller that nothing was written
      const detail = e instanceof Error ? e.message : String(e);
      this.seams.audit({ event: 'main-health-write-failed', state: this.snap.state, detail });
      // A stricter state that cannot be recorded must not leave an older, looser
      // watermark behind: remove it, so the next boot enters main-suspect.
      if (this.snap.state !== 'healthy') {
        try {
          SafeFsExecutor.safeRmSync(this.file, { force: true, operation: 'local-verify:main-health-unwritable' });
          this.seams.audit({ event: 'main-health-watermark-removed', state: this.snap.state });
        } catch (e2) { // @silent-fallback-ok: audited; false tells the caller that the old file may still stand
          this.seams.audit({ event: 'main-health-watermark-remove-failed', detail: e2 instanceof Error ? e2.message : String(e2) });
        }
      }
      return false;
    }
  }
}
