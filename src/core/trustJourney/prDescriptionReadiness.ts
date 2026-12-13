/**
 * Readiness of the pull request description route for the shell guard (
 * docs/specs/pr-description-route.md section 6).
 *
 * Every 15 minutes the lease holder checks, per protected repository (one repository's result never stands in for
 * another's):
 *  1. the card switch (`trustJourney.prDescriptionCard`) is on (agent-wide);
 *  2. an approval path is available (a paired device with a current acceptance, or an adapter acceptance; agent-wide);
 *  3. a baseline read of that repository works with the server's credential (it only ever reads: the baseline, the
 *     readback);
 *  4. the server credential's push permission is not checked (round 6): the write is made by the connector under its own
 *     account, so that permission says nothing about it. Where an installation can ask the connector itself, that check
 *     is used (the optional `connectorWriteAccess` dependency). Round 7, Verify the State: readiness claims only "the route
 *     is reachable and the approved bytes landed". A canary `match` proves an approved dispatch was made and GitHub then
 *     held exactly the approved bytes; it does NOT prove the connector wrote them (another writer can publish identical
 *     bytes), and readiness never says it does;
 *  5. the full route was proven end to end for that repository: its latest `pr-description-canary` record, within the
 *     cadence (a day plus CANARY_GRACE_MS), shows `match` (prDescriptionCanary.ts `canaryReadiness`). A historical
 *     readback no longer stands in for the write path working now. The canary proves the end-to-end path on the
 *     canary's own fixture repository and connector (decision 9); it does NOT prove that the serving agent's connector
 *     account can write a protected repository. Readiness is ROUTE HEALTH only. Each real dispatch's own readback
 *     (section 4) proves that the approved bytes are present on the pull request; it does not establish who wrote them.
 *     On the serving agent the records come from the test agent through a pull (`canaryPull`, prDescriptionCanaryPull.ts), made on
 *     the fixture's own machine and replicated; a missing, refused, unreachable or malformed source is not ready. Each
 *     repository needs its own canary match (one canary target per repository).
 *
 * Bounded checks (decision 15): a repository whose own checks fail is re-checked only after a backoff that doubles
 * from 15 minutes to 24 hours; after 5 consecutive failed checks its breaker opens and it is checked once per 24 hours
 * until a check passes. Between checks it keeps its last result (not ready, with its reasons). At most
 * READINESS_MAX_REPOS_PER_PASS repositories are checked per pass, oldest check first. The backoff state is kept in its
 * own small state file (READINESS_BACKOFF_STATE_FILE), so a restart does not reset it.
 * It writes a `pr-description-readiness` record naming itself as holder, with a result per repository, only when a
 * result or the holder changes, plus one heartbeat every 6 hours.
 *
 * The shell guard asks the server (GET /github/pr-description/guard-readiness, answered by `forGuard` and the
 * pure `guardReadiness` below) and never reads a file (F6): a session can write a file under `.instar/`, but
 * it cannot write the trust journal's readiness record. The guard refuses only while its own switch is on and
 * the latest record says `ready`, is under 7 hours old, and was written by the machine this server sees as the
 * current lease holder. The old copy file (`.instar/state/pr-description-guard-readiness.json`) is no longer
 * written or read; an old one left on disk is inert.
 * When not ready, a degradation names which condition failed, in plain words; it rides the existing
 * self-heal-before-notify path, with no separate operator notice. During a lapse the guard keeps refusing and names
 * the lapse (this spec's own decision, section 6); readiness only shapes the refusal's words and raises the alert.
 * Every interval, window and count here is a tunable default (prDescriptionTuning.ts).
 *
 * With the guard's switch (`github.prDescriptionGuard.enabled`) off, which is the shipped default, nothing
 * is checked: no GitHub read, no record, no degradation, and the guard-readiness answer is not ready.
 *
 * Self-action brakes (Capacity Safety; registered as `pr-description-readiness` and
 * `pr-description-readiness-heartbeat` in src/testing/selfActionRegistry.ts, which drive the pure functions
 * below): a record only on a change, else one heartbeat per 6 hours (keyed to the last record's durable
 * time); a degradation report only on a new message, else one repeat per 25 minutes (its time is kept in a
 * small state file of its own, DEGRADE_STATE_FILE, so a restart does not repeat it early). Both end when the
 * guard switch is off.
 *
 * @self-action-controller: pr-description-readiness
 */
import fs from 'node:fs';
import path from 'node:path';
import { PR_DESCRIPTION_RAW_EDIT_KINDS, type PrDescriptionCanaryRecord, type PrDescriptionRawEditKind, type PrDescriptionReadinessRecord, type PrDescriptionRepositoryReadiness, type TrustJourneyStore } from './TrustJourneyStore.js';
import { canaryReadiness, canaryWriteBreaker } from './prDescriptionCanary.js';
import { tuned, PR_DESCRIPTION_TUNING_DEFAULTS } from './prDescriptionTuning.js';
import { prDescriptionCanarySourceConfigured } from './prDescriptionGuardMode.js';

export const READINESS_CHECK_MS = PR_DESCRIPTION_TUNING_DEFAULTS.readinessCheckMs;
export const READINESS_HEARTBEAT_MS = PR_DESCRIPTION_TUNING_DEFAULTS.readinessHeartbeatMs;
export const READINESS_FRESH_MS = PR_DESCRIPTION_TUNING_DEFAULTS.readinessFreshMs;
/** How long a degradation stays visible after its last report (DegradationReporter.HEALTH_WINDOW_MS is 30 minutes). */
export const DEGRADE_REPEAT_MS = PR_DESCRIPTION_TUNING_DEFAULTS.readinessDegradeRepeatMs;
/** The degradation brake's last report, kept across a restart. Read only by this class; no guard input. */
export const DEGRADE_STATE_FILE = path.join('state', 'pr-description-readiness-degraded.json');
/** A record dated this far ahead of this machine's clock is treated as not fresh (cross-machine clock skew). */
export const READINESS_FUTURE_SKEW_MS = PR_DESCRIPTION_TUNING_DEFAULTS.readinessFutureSkewMs;
/** Decision 15: per-repository backoff after a failed check, doubling from one check interval to 24 hours. */
export const READINESS_BACKOFF_CAP_MS = PR_DESCRIPTION_TUNING_DEFAULTS.readinessBackoffCapMs;
/** Decision 15: after this many consecutive failed checks a repository's breaker opens (one check per 24 hours). */
export const READINESS_BREAKER_FAILURES = PR_DESCRIPTION_TUNING_DEFAULTS.readinessBreakerFailures;
/** Decision 15: at most this many repositories are checked against GitHub in one pass. Chosen; revisit at 10 protected repositories. */
export const READINESS_MAX_REPOS_PER_PASS = PR_DESCRIPTION_TUNING_DEFAULTS.readinessMaxReposPerPass;
/** The per-repository backoff state, kept across a restart. Read only by this class; no guard input. */
export const READINESS_BACKOFF_STATE_FILE = path.join('state', 'pr-description-readiness-backoff.json');

/** One repository's check history (decision 15). */
export interface ReadinessRepoState {
  /** Consecutive failed checks (0 after a passing one). */
  failures: number;
  /** When it was last checked against GitHub. */
  lastCheckedMs: number;
  /** Its last result, reused between checks. */
  last: PrDescriptionRepositoryReadiness | null;
}

/**
 * When a repository may next be checked against GitHub (decision 15). A passing repository is checked every pass;
 * after n consecutive failures it waits READINESS_CHECK_MS * 2^(n-1), capped at 24 hours, and from 5 failures on
 * (breaker open) exactly 24 hours. Pure.
 */
export function readinessRepoNextCheckMs(s: Pick<ReadinessRepoState, 'failures' | 'lastCheckedMs'> | null): { atMs: number; breakerOpen: boolean } {
  if (!s || s.failures <= 0 || !Number.isFinite(s.lastCheckedMs)) return { atMs: Number.NEGATIVE_INFINITY, breakerOpen: false };
  const breakerOpen = s.failures >= tuned('readinessBreakerFailures');
  const cap = tuned('readinessBackoffCapMs');
  const wait = breakerOpen ? cap : Math.min(cap, tuned('readinessCheckMs') * 2 ** (s.failures - 1));
  return { atMs: s.lastCheckedMs + wait, breakerOpen };
}

/**
 * Which repositories this pass checks against GitHub (decision 15): those whose backoff has passed, oldest check
 * first, at most READINESS_MAX_REPOS_PER_PASS. Pure.
 */
export function readinessReposToCheck(repositories: readonly string[], state: ReadonlyMap<string, ReadinessRepoState>, nowMs: number, cap = tuned('readinessMaxReposPerPass')): string[] {
  return repositories
    .filter((r) => nowMs >= readinessRepoNextCheckMs(state.get(r) ?? null).atMs)
    .sort((a, b) => (state.get(a)?.lastCheckedMs ?? Number.NEGATIVE_INFINITY) - (state.get(b)?.lastCheckedMs ?? Number.NEGATIVE_INFINITY))
    .slice(0, Math.max(1, cap));
}

/** The guard-readiness answer (F6). `reason` is a short code, or `route-not-ready: <the record's reasons>`. */
export interface GuardReadiness { ready: boolean; reason: string; observe?: boolean }

export { prDescriptionCanarySourceConfigured } from './prDescriptionGuardMode.js';

/**
 * Round 8, Migration Parity: the config patch an UPGRADED installation gets. When no canary source is provisioned and
 * `github.prDescriptionGuard.enforcement` is unset, it is set to `after-readiness`: the guard (whenever it is switched
 * on, by the operator or a later fleet release) observes on each protected repository until that repository's readiness
 * is proven by a canary match, and enforces only after. Never rewrites an operator's value; idempotent. Returns whether
 * it changed the config (mutated in place).
 */
export function migratePrDescriptionGuardEnforcement(config: Record<string, unknown>): boolean {
  if (prDescriptionCanarySourceConfigured(config)) return false;
  const github = (config.github && typeof config.github === 'object') ? config.github as Record<string, unknown> : {};
  const guard = (github.prDescriptionGuard && typeof github.prDescriptionGuard === 'object') ? github.prDescriptionGuard as Record<string, unknown> : {};
  if (guard.enforcement !== undefined) return false;
  guard.enforcement = 'after-readiness';
  github.prDescriptionGuard = guard;
  config.github = github;
  return true;
}

/**
 * May the shell guard refuse a raw description edit on `repo` right now? Pure (F6).
 * Ready only when the guard's switch is on, `repo` is a protected repository, and the latest readiness record
 * is fresh (under READINESS_FRESH_MS, not dated in the future past the skew), was written by the machine this
 * server sees as the current lease holder, and its entry for `repo` says ready.
 *
 * Per repository (F4): the answer comes from the record's entry for `repo` only. Another repository's success never
 * makes `repo` ready, and a record with no entry for `repo` is not ready.
 */
export function guardReadiness(i: {
  guardOn: boolean; protectedRepositories: readonly string[]; latest: PrDescriptionReadinessRecord | null;
  currentHolder: string | null; nowMs: number; repo: string;
}): GuardReadiness {
  if (!i.guardOn) return { ready: false, reason: 'guard-switched-off' };
  const repo = i.repo.trim().toLowerCase();
  if (!i.protectedRepositories.some((r) => r.toLowerCase() === repo)) return { ready: false, reason: 'not-a-protected-repository' };
  const r = i.latest;
  if (!r) return { ready: false, reason: 'no-readiness-record' };
  const at = Date.parse(r.at);
  if (!Number.isFinite(at) || i.nowMs - at >= tuned('readinessFreshMs') || at - i.nowMs > tuned('readinessFutureSkewMs')) return { ready: false, reason: 'stale-readiness-record' };
  if (!i.currentHolder) return { ready: false, reason: 'lease-holder-unknown' };
  if (r.holder !== i.currentHolder) return { ready: false, reason: 'not-written-by-current-holder' };
  const entry = (r.repositories ?? []).find((e) => e.repository.toLowerCase() === repo);
  if (!entry) return { ready: false, reason: 'repository-not-in-readiness-record' };
  // Round 8: no governed route can complete here, so refusing would leave the edit with no route at all: observe.
  if (!entry.ready && entry.observe) return { ready: false, observe: true, reason: `observe mode: no governed route can complete: ${entry.reasons.join('; ') || 'no reason recorded'}` };
  if (!entry.ready) return { ready: false, reason: `route-not-ready: ${entry.reasons.join('; ') || 'no reason recorded'}` };
  return { ready: true, reason: 'ready' };
}

/** Is a readiness record due: the first, any change in result, holder or reasons, or the 6-hour heartbeat? Pure. */
export function readinessRecordDue(latest: { ready: boolean; holder: string; reasons: readonly string[]; at: string } | null,
  next: { ready: boolean; holder: string; reasons: readonly string[] }, nowMs: number): boolean {
  if (!latest) return true;
  if (latest.ready !== next.ready || latest.holder !== next.holder || latest.reasons.join('\n') !== next.reasons.join('\n')) return true;
  const at = Date.parse(latest.at);
  return !Number.isFinite(at) || nowMs - at >= tuned('readinessHeartbeatMs');
}

/** Is a degradation report due: a new message, or the same one 25 minutes after its last report? Pure. */
export function degradeReportDue(last: { message: string; atMs: number } | null, message: string, nowMs: number): boolean {
  if (!last || last.message !== message) return true;
  return nowMs - last.atMs >= tuned('readinessDegradeRepeatMs');
}

/** A raw-edit report as the shell guard sends it (prDescriptionGuardCli RawEditRecordBody). */
export interface RawEditReport { kind: PrDescriptionRawEditKind; repo: string; prNumber?: number; commandSha256: string }
const RAW_EDIT_FIELDS = ['kind', 'repo', 'prNumber', 'commandSha256'] as const;
/** The guard sends 'unknown' when it could not tell which repository a command touched. */
const RAW_EDIT_REPO = /^(?:unknown|[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100})$/;

/**
 * Strict check of a raw-edit report body (F6). Unknown fields are refused by name. A forwarded report (from
 * another machine of this agent) may also carry `machine`, the machine the edit was reported on. Pure.
 */
export function parseRawEditReport(body: unknown, opts: { forwarded: boolean }):
  { ok: true; report: RawEditReport; machine?: string } | { ok: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'body must be a JSON object' };
  const b = body as Record<string, unknown>;
  const allowed: readonly string[] = opts.forwarded ? [...RAW_EDIT_FIELDS, 'machine'] : RAW_EDIT_FIELDS;
  const unknown = Object.keys(b).filter((k) => !allowed.includes(k));
  if (unknown.length) return { ok: false, error: `unknown field(s): ${unknown.slice(0, 5).map((k) => k.slice(0, 40)).join(', ')}` };
  if (!(PR_DESCRIPTION_RAW_EDIT_KINDS as readonly unknown[]).includes(b.kind)) return { ok: false, error: `kind must be one of ${PR_DESCRIPTION_RAW_EDIT_KINDS.join(', ')}` };
  if (typeof b.repo !== 'string' || !RAW_EDIT_REPO.test(b.repo)) return { ok: false, error: 'repo must be owner/name or unknown' };
  if (b.prNumber !== undefined && !(typeof b.prNumber === 'number' && Number.isSafeInteger(b.prNumber) && b.prNumber > 0)) return { ok: false, error: 'prNumber must be a positive integer when given' };
  if (typeof b.commandSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(b.commandSha256)) return { ok: false, error: 'commandSha256 must be 64 lowercase hex characters' };
  if (b.machine !== undefined && !(typeof b.machine === 'string' && b.machine.length > 0 && b.machine.length <= 200)) return { ok: false, error: 'machine must be a short string' };
  return {
    ok: true,
    report: { kind: b.kind as PrDescriptionRawEditKind, repo: b.repo, ...(b.prNumber !== undefined ? { prNumber: b.prNumber as number } : {}), commandSha256: b.commandSha256 },
    ...(typeof b.machine === 'string' ? { machine: b.machine } : {}),
  };
}

export interface PrDescriptionReadinessDeps {
  store: TrustJourneyStore;
  holdsLease: () => boolean;
  /** This machine's id (the holder named in the record). */
  machineId: string;
  /** Which machine this machine sees as the current lease holder, or null when unknown. */
  currentHolder: () => string | null;
  cardOn: () => boolean;
  /** The shell guard's own switch (`github.prDescriptionGuard.enabled` exactly true). Off means no checks at all. */
  guardOn: () => boolean;
  approvalPathAvailable: () => Promise<boolean>;
  /** The repositories the guard protects (config joined with the fallback). */
  protectedRepositories: () => string[];
  /** A baseline read of one repository with the server's credential. */
  readRepository: (repository: string) => Promise<{ ok: true } | { ok: false; why: 'no-credential' | 'no-access' | 'failed' }>;
  /**
   * One repository's end-to-end canary records (F4/F5). Defaults to this agent's own trust journal. On the serving agent the canary
   * runs on the test agent, so these records must reach the serving agent's journal (section 6); until they do, the serving agent is not ready.
   */
  canaryRecords?: (repository: string) => PrDescriptionCanaryRecord[];
  /**
   * On the serving agent: pulls the test agent's latest canary result for one repository and records it before the canary records are
   * read. A failed pull makes that repository not ready with the pull's own sentence. Absent on the test agent itself.
   */
  canaryPull?: (repository: string) => Promise<{ ok: true } | { ok: false; sentence: string }>;
  /**
   * The connector's own write ability on one repository, where the installation has a way to ask the connector (round 6).
   * Never the server credential's push permission: the server credential only reads. Absent means the canary's dispatch
   * and readback show only that the route is reachable and the bytes landed (round 8), not who wrote them.
   * Round 9, readiness is per agent: when given, this serving agent is ready only once its OWN connector account passed
   * it. When absent, a fixture canary `match` proves the fixture route only (its code path, approval path and a landed
   * write with the fixture's account), never this agent's connector account; that account's failures surface in this
   * agent's own dispatch readbacks.
   */
  connectorWriteAccess?: (repository: string) => Promise<{ ok: true } | { ok: false; why: string }>;
  /** Round 10: persists the observe reasons (repository to reason) in the agent config, or clears them with null. */
  persistObserveReasons?: (reasons: Record<string, string> | null) => void;
  /**
   * Whether the installation can show a full-diff card: a private viewer link or the documents surface (round 6). False
   * keeps the guard in observe mode (`forGuard` answers `observe: true`). Absent means available.
   */
  fullDiffSurface?: () => boolean;
  /**
   * Round 8, Migration Parity: whether a canary target and source are configured for a repository. False means readiness
   * can never be proven there (an upgraded installation that was not provisioned), so the guard observes instead of
   * enforcing until it is. Absent means configured.
   */
  canaryConfigured?: (repository: string) => boolean;
  /** Round 8: `github.prDescriptionGuard.enforcement === 'after-readiness'` (set by the upgrade migration). */
  enforcementAfterReadiness?: () => boolean;
  /** The agent's state directory (`.instar`), where the degradation brake's small state file is kept. */
  stateDir: string;
  /** Opens (message) or clears (null) the degradation naming why the route is not ready. */
  degrade: (message: string | null) => void;
  now?: () => number;
  log?: (event: string, detail: Record<string, unknown>) => void;
}

export class PrDescriptionReadiness {
  private readonly now: () => number;
  /** The open degradation's message and last report time, kept in DEGRADE_STATE_FILE across a restart. */
  private degraded: { message: string; atMs: number } | null = null;
  /** Per-repository check backoff (decision 15), kept in READINESS_BACKOFF_STATE_FILE across a restart. */
  private repoState = new Map<string, ReadinessRepoState>();

  constructor(private readonly d: PrDescriptionReadinessDeps) {
    this.now = d.now ?? (() => Date.now());
    try {
      const prior = JSON.parse(fs.readFileSync(path.join(d.stateDir, DEGRADE_STATE_FILE), 'utf8')) as { degraded?: { message?: unknown; atMs?: unknown } };
      if (typeof prior.degraded?.message === 'string' && typeof prior.degraded.atMs === 'number') this.degraded = { message: prior.degraded.message, atMs: prior.degraded.atMs };
    } catch { /* @silent-fallback-ok: no brake state yet; the first not-ready check reports at once */ }
    try {
      const prior = JSON.parse(fs.readFileSync(path.join(d.stateDir, READINESS_BACKOFF_STATE_FILE), 'utf8')) as { repositories?: Record<string, { failures?: unknown; lastCheckedMs?: unknown; last?: unknown }> };
      for (const [repo, v] of Object.entries(prior.repositories ?? {})) {
        if (typeof v?.failures !== 'number' || typeof v.lastCheckedMs !== 'number') continue;
        const last = v.last && typeof v.last === 'object' && typeof (v.last as PrDescriptionRepositoryReadiness).repository === 'string' && Array.isArray((v.last as PrDescriptionRepositoryReadiness).reasons)
          ? v.last as PrDescriptionRepositoryReadiness : null;
        this.repoState.set(repo, { failures: v.failures, lastCheckedMs: v.lastCheckedMs, last });
      }
    } catch { /* @silent-fallback-ok: no backoff state yet; every repository is checked on the first pass */ }
  }

  /** One repository's check backoff (decision 15), for the health report and tests. */
  repositoryCheckState(repo: string): ReadinessRepoState | null { return this.repoState.get(repo.toLowerCase()) ?? null; }

  /** This machine's id (the holder named in its records). */
  get machineId(): string { return this.d.machineId; }

  /**
   * Records a raw description edit the guard allowed (F6): a `pr-description-raw-edit` record, written on the
   * lease holder only (the route forwards from other machines). Only records; it never blocks anything.
   */
  async recordRawEdit(report: RawEditReport, machine: string): Promise<{ ok: true } | { ok: false; error: 'not-holder' | 'not-recorded' }> {
    if (!this.d.holdsLease()) return { ok: false, error: 'not-holder' };
    const w = await this.d.store.write('pr-description-raw-edit', {
      kind: report.kind, repository: report.repo, ...(report.prNumber !== undefined ? { prNumber: report.prNumber } : {}),
      commandSha256: report.commandSha256, machine: machine.slice(0, 200), at: new Date(this.now()).toISOString(),
    });
    if (!w.ok) { this.d.log?.('pr-description-raw-edit-not-recorded', { kind: report.kind }); return { ok: false, error: 'not-recorded' }; }
    return { ok: true };
  }

  /** The guard-readiness answer for one repository, from the latest record in this machine's store (F6). */
  forGuard(repo: string): GuardReadiness {
    // Round 8, Migration Parity: on an upgraded installation (`enforcement: 'after-readiness'`), a protected repository whose
    // readiness has never been proven by a canary match is observed, not enforced; enforcement starts at the first match.
    if (this.d.guardOn() && this.d.enforcementAfterReadiness?.() === true
      && this.d.protectedRepositories().some((r) => r.toLowerCase() === repo.trim().toLowerCase())) {
      const recs = (this.d.canaryRecords ?? ((x: string) => this.d.store.canaryRecords(x)))(repo.trim().toLowerCase());
      if (!recs.some((r) => r.result === 'match')) {
        return { ready: false, observe: true, reason: `observe mode: readiness for ${repo} has not been proven yet (no canary match), so this upgraded installation observes until it is` };
      }
    }
    // Round 6, A Safeguard Must Leave a Benefit: with no full-diff surface (no private viewer and no documents surface) an
    // indivisible oversized edit would have no governed route, so the installation keeps the guard in observe mode.
    if (this.d.guardOn() && this.d.fullDiffSurface && !this.d.fullDiffSurface()
      && this.d.protectedRepositories().some((r) => r.toLowerCase() === repo.trim().toLowerCase())) {
      return { ready: false, observe: true, reason: 'observe mode: this installation has no private viewer and no documents surface for the full-diff card, so an oversized edit would have no governed route' };
    }
    return guardReadiness({
      guardOn: this.d.guardOn(), protectedRepositories: this.d.protectedRepositories(), latest: this.d.store.descriptionReadiness(),
      currentHolder: this.d.currentHolder(), nowMs: this.now(), repo,
    });
  }

  /**
   * The checks, on the holder, per protected repository. Reasons are plain sentences for the health report; each
   * repository's entry carries the agent-wide reasons too. `reasons` is the union, in order, without repeats.
   */
  async evaluate(): Promise<{ ready: boolean; reasons: string[]; repositories: PrDescriptionRepositoryReadiness[] }> {
    const shared: string[] = [];
    // Round 8: reasons that mean no governed route can complete (observe, not refuse) are marked as they are found.
    let sharedImpossible = false;
    if (!this.d.cardOn()) { shared.push('the description card is switched off'); sharedImpossible = true; }
    if (!(await this.d.approvalPathAvailable().catch(() => false))) { shared.push('no approval path is available (no paired device with a current acceptance and no chat acceptance)'); sharedImpossible = true; }
    const canaries = this.d.canaryRecords ?? ((repo: string) => this.d.store.canaryRecords(repo));
    const repositories: PrDescriptionRepositoryReadiness[] = [];
    const all = this.d.protectedRepositories();
    const now = this.now();
    const due = new Set(readinessReposToCheck(all.map((r) => r.toLowerCase()), this.repoState, now));
    let stateChanged = false;
    for (const repo of all) {
      const key = repo.toLowerCase();
      const prior = this.repoState.get(key) ?? null;
      if (!due.has(key)) {
        // In backoff, or over the per-pass cap: keep its last result (decision 15). A repository never checked yet is
        // not ready until its first check.
        const next = readinessRepoNextCheckMs(prior);
        const ownLast = prior?.last ? prior.last.reasons.filter((x) => !shared.includes(x)) : [];
        const waitNote = prior && prior.failures > 0
          ? `${repo} is re-checked after a backoff (${prior.failures} failed check${prior.failures === 1 ? '' : 's'} in a row${next.breakerOpen ? ', breaker open' : ''}; next check at ${new Date(next.atMs).toISOString()})`
          : `${repo} has not been checked yet (at most ${tuned('readinessMaxReposPerPass')} repositories are checked per pass)`;
        const reasons = [...shared, ...(ownLast.length ? ownLast : []), waitNote];
        repositories.push({ repository: repo, ready: false, reasons, ...(prior?.last?.observe ? { observe: true } : {}) });
        continue;
      }
      const own: string[] = [];
      let impossible = sharedImpossible;
      const r = await this.d.readRepository(repo).catch(() => ({ ok: false as const, why: 'failed' as const }));
      if (!r.ok) {
        own.push(r.why === 'no-credential' ? `no GitHub read credential on this machine for ${repo}` : r.why === 'no-access' ? `no GitHub read access to ${repo} on this machine` : `GitHub could not be read for ${repo} just now`);
        if (r.why === 'no-credential' || r.why === 'no-access') impossible = true; // a failed read credential: no route can complete
      }
      if (r.ok && this.d.connectorWriteAccess) {
        const w = await this.d.connectorWriteAccess(repo).catch(() => ({ ok: false as const, why: 'failed' }));
        if (!w.ok) {
          own.push(w.why === 'no-write-access' || w.why === 'no-access' ? `the GitHub connector cannot write ${repo}` : `the GitHub connector's write ability for ${repo} could not be checked just now`);
          if (w.why === 'no-write-access' || w.why === 'no-access') impossible = true; // a failed connector: no route can complete
        }
      }
      if (this.d.canaryConfigured && !this.d.canaryConfigured(repo)) {
        own.push(`readiness for ${repo} has not been proven: no canary target or source is configured, so the guard observes until it is`);
        impossible = true;
      } else {
        const pulled = this.d.canaryPull ? await this.d.canaryPull(repo).catch(() => ({ ok: false as const, sentence: `the test agent canary for ${repo} could not be read` })) : { ok: true as const };
        if (!pulled.ok) own.push(pulled.sentence);
        else {
          const recs = canaries(repo);
          const c = canaryReadiness(repo, recs, this.now());
          if (!c.ok) own.push(c.sentence);
          // The connector's writes keep failing (the canary write breaker is open): no governed route can complete.
          if (canaryWriteBreaker(recs).open) { own.push(`the GitHub connector's writes on ${repo} keep failing (the canary write breaker is open)`); impossible = true; }
        }
      }
      const reasons = [...shared, ...own];
      const entry: PrDescriptionRepositoryReadiness = { repository: repo, ready: reasons.length === 0, reasons, ...(reasons.length && impossible ? { observe: true } : {}) };
      repositories.push(entry);
      this.repoState.set(key, { failures: own.length ? (prior?.failures ?? 0) + 1 : 0, lastCheckedMs: now, last: entry });
      stateChanged = true;
    }
    if (stateChanged) this.saveRepoState();
    const reasons = [...new Set([...shared, ...repositories.flatMap((e) => e.reasons)])];
    const ready = repositories.length > 0 && repositories.every((e) => e.ready) && shared.length === 0;
    return { ready, reasons, repositories };
  }

  /** One check: on the holder, evaluate and publish on change or heartbeat. Other machines do nothing here. */
  async tick(): Promise<void> {
    if (!this.d.guardOn()) {
      // Nothing to be ready for: the guard refuses nothing, so no read, no record, and no degradation.
      if (this.degraded !== null) { this.d.degrade(null); this.degraded = null; this.saveDegraded(); }
      return;
    }
    if (this.d.holdsLease()) {
      const { ready, reasons, repositories } = await this.evaluate();
      const latest = this.d.store.descriptionReadiness();
      if (readinessRecordDue(latest, { ready, holder: this.d.machineId, reasons }, this.now())) {
        const w = await this.d.store.write('pr-description-readiness', { ready, holder: this.d.machineId, reasons, repositories, at: new Date(this.now()).toISOString() }, `tj:pr-description-readiness:${this.d.machineId}:${this.now()}`);
        if (!w.ok) this.d.log?.('pr-description-readiness-not-recorded', { ready });
      }
      this.health(ready, reasons);
      this.persistObserve(repositories);
    }
  }

  /**
   * Round 10, A Safeguard Must Leave a Benefit: observe for a reason only the live server knows (a failed credential or
   * connector, no approval path) is persisted in the agent config (`trustJourney.prDescription.observeReasons`, repository
   * to reason), so the shell guard keeps observing through a later outage. Written only when the set changes; cleared
   * when no repository observes. The config is the agent-wide one, so every machine gives the same outage answer.
   */
  private lastPersistedObserve: string | null = null;
  private persistObserve(repositories: PrDescriptionRepositoryReadiness[]): void {
    if (!this.d.persistObserveReasons) return;
    const map: Record<string, string> = {};
    for (const e of repositories) if (!e.ready && e.observe) map[e.repository.toLowerCase()] = e.reasons.join('; ').slice(0, 300) || 'no governed route can complete';
    const key = JSON.stringify(map);
    if (key === this.lastPersistedObserve) return;
    try { this.d.persistObserveReasons(Object.keys(map).length ? map : null); this.lastPersistedObserve = key; }
    catch (err) { this.d.log?.('pr-description-observe-not-persisted', { error: err instanceof Error ? err.message : String(err) }); } // @silent-fallback-ok: retried on the next check
  }

  private health(ready: boolean, reasons: string[]): void {
    if (ready) {
      if (this.degraded !== null) { this.d.degrade(null); this.degraded = null; this.saveDegraded(); }
      return;
    }
    const observing = (this.d.store.descriptionReadiness()?.repositories ?? []).some((e) => e.observe);
    const message = observing
      ? `Description card not ready: ${reasons.join('; ')}. Where no governed route can complete, the shell guard observes (allows, records and reads back raw description edits) instead of refusing, until the route is back.`
      : `Description card not ready: ${reasons.join('; ')}. The shell guard keeps refusing raw description edits and names this lapse; they wait until the route is back.`;
    if (degradeReportDue(this.degraded, message, this.now())) {
      this.d.degrade(message);
      this.degraded = { message, atMs: this.now() };
      this.saveDegraded();
    }
  }

  /** Keeps the per-repository check backoff across a restart (decision 15). */
  private saveRepoState(): void {
    const file = path.join(this.d.stateDir, READINESS_BACKOFF_STATE_FILE);
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(`${file}.tmp`, JSON.stringify({ repositories: Object.fromEntries(this.repoState) }));
      fs.renameSync(`${file}.tmp`, file);
    } catch (err) { this.d.log?.('pr-description-readiness-backoff-write-failed', { error: err instanceof Error ? err.message : String(err) }); } // @silent-fallback-ok: an unwritten backoff costs at most one early re-check after a restart
  }

  /** Keeps the degradation brake's state across a restart: written only when it changes. */
  private saveDegraded(): void {
    const file = path.join(this.d.stateDir, DEGRADE_STATE_FILE);
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(`${file}.tmp`, JSON.stringify({ degraded: this.degraded }));
      fs.renameSync(`${file}.tmp`, file);
    } catch (err) { this.d.log?.('pr-description-readiness-brake-write-failed', { error: err instanceof Error ? err.message : String(err) }); } // @silent-fallback-ok: an unwritten brake repeats at most one degradation report after a restart
  }
}
