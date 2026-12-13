/**
 * CiFailurePoller — Ingestion-sources spec §3.1.
 *
 * Periodically lists recent CI runs via `gh` and files the failed ones into the
 * FailureLedger. Read-only against GitHub; never mutates a repo. Fail-open: any
 * error (gh missing/unauthed/rate-limited/non-JSON) logs and skips the tick.
 *
 * Safety (spec §3.1/§4.1):
 *  - `gh` is invoked arg-array only (never a shell string); `repo` parsed from
 *    the git remote is validated against a strict owner/name regex before use.
 *  - Attribution is exact-OID (headSha → InitiativeTracker.findByMergeCommit),
 *    never a branch-name substring match. Unmapped → inferred / noFeatureLink.
 *  - Loop self-exclusion (§4.3): a run mapped to a `failure-learning-loop`-origin
 *    initiative is skipped (don't ingest the loop's own fix-PR failures).
 *  - Flaky guard (§3.1): per head SHA, only the LATEST run is considered; if a
 *    later run for that SHA succeeded, the failure is treated as recovered and
 *    skipped (not filed as a process failure).
 *  - Per-tick write cap (§5) bounds the ledger writes per poll.
 *  - Self-closing refusals: an open `ci` record whose check was a pull-request
 *    run is moved to `resolved` when a LATER run of the same check on the same
 *    pull request concludes success (a check correctly refusing a PR that a
 *    later push fixed is not a standing failure). The pull request is the one
 *    GitHub reports for the commit, read through the same `gh` path. A commit
 *    that is on main (some PR's merge commit), a record on main/master and a
 *    record filed from a push run are never closed this way: a red main is a
 *    real failure. Close goes through update()'s mandatory ifMatch with a
 *    bounded CAS retry, as RevertDetector's does. Bounded gh calls per tick.
 *  - Lease-gated (§5): runs only on the fenced-lease holder so a fleet polls
 *    GitHub once, not once per machine.
 *
 * filedBy is the constant `source:ci` (§5) so CI failures share one analyzer
 * "session" identity → they can never alone satisfy the diversity gate.
 */
import { execFile } from 'node:child_process';
import {
  createAuthenticatedGhExec,
  GitHubAuthUnavailableError,
  type AuthenticatedGitHubCliRuntime,
} from '../core/githubRuntime.js';
import type { FailureLedger, FailureCategory, FailureRecord } from './FailureLedger.js';
// scrubSecrets moved to a shared module (spec §3.3 — the Correction & Preference
// Learning Sentinel applies the SAME pass on both sides of its LLM hop). Still
// re-exported here so the poller's existing importers are unchanged.
import { scrubSecrets } from './scrubSecrets.js';
export { scrubSecrets } from './scrubSecrets.js';

/** What the poller needs to know about a mapped initiative (a subset of Initiative). */
export interface CiInitiativeRef {
  id: string;
  projectId?: string;
  specPath?: string;
  origin?: string;
}

export interface CiFailurePollerOptions {
  ledger: FailureLedger;
  /** Exact-OID reverse lookup (InitiativeTracker.findByMergeCommit). */
  resolveByMergeCommit: (oid: string) => CiInitiativeRef | undefined;
  /** Resolve the `owner/name` repo (validated by the poller). Return null if none. */
  resolveRepo: () => string | null;
  /** Per-agent state root containing the encrypted GitHub token vault. */
  stateDir?: string;
  /** Injectable gh runner (args array). Default: shared explicit-auth helper. */
  runGh?: (args: string[]) => string | Promise<string>;
  /** Test seam: shared explicit GitHub runtime resolver (synchronous token read). */
  githubRuntime?: () => AuthenticatedGitHubCliRuntime;
  /**
   * Resolve the GitHub token without blocking the main thread. Default:
   * `GITHUB_TOKEN`, else a short child process reads the agent vault. Wins
   * over `githubRuntime` when both are given. Test seam.
   */
  resolveTokenAsync?: () => Promise<string | null>;
  /** Test seam: gh executable lookup on the async-token path. */
  resolveGhExecutable?: () => string | null;
  /** Test seam: execFile used to run gh on the async-token path. */
  execFileImpl?: typeof execFile;
  /** Only poll when this returns true (fenced-lease holder). Default: always. */
  isLeaseHolder?: () => boolean;
  /** Poll interval (ms). Default 6h. */
  intervalMs?: number;
  /** Max failed runs filed per tick (spec §5). Default 50. */
  maxRunsPerTick?: number;
  /** gh run list --limit value (the query window). Default 50. */
  ghLimit?: number;
  /** Max extra gh calls per tick spent on closing passed refusals. Default 60. */
  maxCloseLookupsPerTick?: number;
  onError?: (err: unknown) => void;
}

const REPO_RE = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;

/** How long a resolved token (or its absence) is reused, as the shared runtime did. */
const TOKEN_CACHE_TTL_MS = 5 * 60_000;

/**
 * Child-process body: import the compiled ghToken module and write ONLY the
 * token to stdout. The state dir and module URL arrive by env, never argv.
 */
const TOKEN_CHILD_SCRIPT = [
  'const m = await import(process.env.INSTAR_CI_POLLER_GH_TOKEN_MODULE);',
  'const t = m.resolveGhTokenFromVault(process.env.INSTAR_CI_POLLER_STATE_DIR);',
  "if (typeof t === 'string' && t) process.stdout.write(t);",
].join('\n');

/**
 * Resolve the agent's GitHub token off the main thread, in the same order as
 * resolveGitHubToken: `GITHUB_TOKEN` first, then the agent vault. The vault's
 * master-key read runs `security` synchronously on macOS, which blocked the
 * server for 1.1-1.6 s per tick, so it runs in a bounded child process here.
 * The token travels back only over the stdout pipe and is never logged.
 */
export function resolveGitHubTokenOffThread(
  stateDir: string | undefined,
  run: typeof execFile = execFile,
): Promise<string | null> {
  const fromEnv = process.env.GITHUB_TOKEN;
  if (typeof fromEnv === 'string' && fromEnv.trim()) return Promise.resolve(fromEnv.trim());
  if (!stateDir) return Promise.resolve(null);
  const moduleUrl = new URL('../core/ghToken.js', import.meta.url).href;
  return new Promise((resolve) => {
    run(
      process.execPath,
      ['--input-type=module', '-e', TOKEN_CHILD_SCRIPT],
      {
        env: {
          ...process.env,
          INSTAR_CI_POLLER_STATE_DIR: stateDir,
          INSTAR_CI_POLLER_GH_TOKEN_MODULE: moduleUrl,
        },
        timeout: 20_000,
        maxBuffer: 64 * 1024,
        encoding: 'utf8',
      },
      (err, stdout) => {
        // @silent-fallback-ok — a failed vault read resolves null; the tick then
        // fails open with github-auth-unavailable through onError.
        if (err) return resolve(null);
        const token = String(stdout ?? '').trim();
        resolve(token || null);
      },
    );
  });
}

interface GhRun {
  databaseId?: number;
  conclusion?: string;
  status?: string;
  headBranch?: string;
  headSha?: string;
  name?: string;
  createdAt?: string;
  /** The trigger: `pull_request`, `push`, … Absent on old gh output. */
  event?: string;
}

/** The slice of GitHub's "pull requests for a commit" answer the poller reads. */
interface GhPullRef {
  number?: number;
  merge_commit_sha?: string | null;
}

const RUN_FIELDS = 'databaseId,conclusion,status,headBranch,headSha,name,createdAt,event';
const SHA_RE = /^[0-9a-f]{7,64}$/i;
/** A branch name safe to hand to gh as an argument value (never option-shaped). */
const BRANCH_RE = /^[A-Za-z0-9_][A-Za-z0-9._/-]{0,199}$/;
/** Records on these branches are main-line failures and never self-close. */
const BASE_BRANCHES = new Set(['main', 'master']);
/** `run <id> on <branch> (<sha>) — <conclusion>[ [<event>]]`, as tick() writes it. */
const RECORD_FULL_RE = /^run (\d+|\?) on (\S+) \(([0-9a-f]{7,64})\) — \S+(?: \[([a-z_]+)\])?/i;
const CLOSE_CAS_ATTEMPTS = 3;

function isPullRequestEvent(event: string | undefined | null): boolean {
  return typeof event === 'string' && event.startsWith('pull_request');
}

/** What a `ci` record says about the run that opened it. Null = not readable, never closed. */
export interface CiRecordRun {
  check: string;
  runId: number | null;
  branch: string;
  sha: string;
  /** Null on records written before the event was kept. */
  event: string | null;
}

/** Read the check name, run id, branch, commit and event back out of a `ci` record. */
export function parseCiRecord(rec: Pick<FailureRecord, 'detail' | 'causeCommitOid'>): CiRecordRun | null {
  const m = RECORD_FULL_RE.exec(rec.detail?.full ?? '');
  if (!m) return null;
  const redacted = rec.detail?.redacted ?? '';
  const cut = redacted.indexOf(': failure');
  const check = cut > 0 ? redacted.slice(0, cut) : '';
  const sha = rec.causeCommitOid && SHA_RE.test(rec.causeCommitOid) ? rec.causeCommitOid : m[3];
  if (!check || !BRANCH_RE.test(m[2])) return null;
  return { check, runId: m[1] === '?' ? null : Number(m[1]), branch: m[2], sha, event: m[4] ?? null };
}

/** Deterministic CI job-name → FailureCategory (fixed allow-list, never raw name). */
export function ciCategoryFromName(name: string | undefined): FailureCategory {
  const n = (name || '').toLowerCase();
  if (/\b(test|spec|vitest|jest|e2e|unit|integration)\b/.test(n)) return 'test-failure';
  if (/\b(build|compile|tsc|lint|type.?check|bundle)\b/.test(n)) return 'build-failure';
  return 'unknown';
}

/**
 * Keep only genuine current failures: group runs by head SHA, take the LATEST
 * by createdAt per SHA, and return those whose latest conclusion is 'failure'.
 * A SHA whose latest run succeeded (a re-run recovery) is dropped (flaky guard).
 */
export function currentFailures(runs: GhRun[]): GhRun[] {
  const latestBySha = new Map<string, GhRun>();
  for (const r of runs) {
    const sha = r.headSha;
    if (!sha) continue;
    const prev = latestBySha.get(sha);
    if (!prev || String(r.createdAt || '') > String(prev.createdAt || '')) latestBySha.set(sha, r);
  }
  return [...latestBySha.values()].filter((r) => r.conclusion === 'failure');
}

export class CiFailurePoller {
  private readonly ledger: FailureLedger;
  private readonly resolveByMergeCommit: (oid: string) => CiInitiativeRef | undefined;
  private readonly resolveRepo: () => string | null;
  private readonly runGh: (args: string[]) => string | Promise<string>;
  /** First valid repo, kept so the synchronous git read in resolveRepo runs once per process, not once per tick. */
  private repo: string | null = null;
  private readonly isLeaseHolder: () => boolean;
  private readonly intervalMs: number;
  private readonly maxRunsPerTick: number;
  private readonly ghLimit: number;
  private readonly maxCloseLookupsPerTick: number;
  /** Where the next tick's close pass starts, so a spent budget still reaches every record. */
  private closeCursor = 0;
  /** Records the last tick closed as passed-on-a-later-run. For tests and status. */
  lastClosed = 0;
  private readonly onError: (err: unknown) => void;
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  /** Last token read (or its absence), reused for TOKEN_CACHE_TTL_MS. Never logged. */
  private tokenCache: { expiresAt: number; token: string | null } | null = null;

  constructor(opts: CiFailurePollerOptions) {
    this.ledger = opts.ledger;
    this.resolveByMergeCommit = opts.resolveByMergeCommit;
    this.resolveRepo = opts.resolveRepo;
    // Async runner: the synchronous one blocked the server's main thread for
    // the whole gh call (up to its 15 s timeout when GitHub hangs). The token is
    // read off the main thread too: the shared runtime reads it synchronously,
    // and its vault master-key read runs macOS `security` via execFileSync,
    // which blocked the server for 1.1-1.6 s on each 6 h tick (its 5 min cache
    // always misses). The executable lookup stays synchronous (microseconds).
    const syncRuntimeOnly = opts.githubRuntime !== undefined && opts.resolveTokenAsync === undefined;
    const resolveTokenAsync =
      opts.resolveTokenAsync ?? (() => resolveGitHubTokenOffThread(opts.stateDir));
    const gh = syncRuntimeOnly
      ? createAuthenticatedGhExec({
        stateDir: opts.stateDir,
        resolveRuntime: opts.githubRuntime,
      })
      : createAuthenticatedGhExec({
        resolveToken: () => this.tokenCache?.token ?? null,
        resolveExecutable: opts.resolveGhExecutable,
        execFileImpl: opts.execFileImpl,
        // The poller owns the token cache; rebuild the runtime from it each call.
        cacheTtlMs: 0,
      });
    this.runGh =
      opts.runGh ??
      (async (args) => {
        if (!syncRuntimeOnly) {
          const token = await this.githubToken(resolveTokenAsync);
          // No token: skip the tick with no gh call, as github-auth-unavailable did.
          if (!token) throw new GitHubAuthUnavailableError();
        }
        const res = await gh(args);
        // A failed gh must skip the tick (as the sync runner's throw did), not parse empty output.
        if (res.code !== 0) throw new Error(`gh exited ${res.code}: ${res.stderr.slice(0, 200)}`);
        return res.stdout;
      });
    this.isLeaseHolder = opts.isLeaseHolder ?? (() => true);
    this.intervalMs = opts.intervalMs && opts.intervalMs > 0 ? opts.intervalMs : 6 * 60 * 60 * 1000;
    this.maxRunsPerTick = opts.maxRunsPerTick && opts.maxRunsPerTick > 0 ? opts.maxRunsPerTick : 50;
    this.ghLimit = opts.ghLimit && opts.ghLimit > 0 ? opts.ghLimit : 50;
    this.maxCloseLookupsPerTick =
      opts.maxCloseLookupsPerTick && opts.maxCloseLookupsPerTick > 0 ? opts.maxCloseLookupsPerTick : 60;
    this.onError = opts.onError ?? ((err) => console.warn('[ci-failure-poller]', err));
  }

  /** Cached async token read; a throw or empty read counts as no token. */
  private async githubToken(resolve: () => Promise<string | null>): Promise<string | null> {
    const now = Date.now();
    if (this.tokenCache && now < this.tokenCache.expiresAt) return this.tokenCache.token;
    let token: string | null = null;
    try {
      const value = await resolve();
      token = typeof value === 'string' && value.trim() ? value.trim() : null;
    } catch {
      // @silent-fallback-ok — a failed token read fails the tick open (onError
      // gets github-auth-unavailable from the caller); no gh call is made.
      token = null;
    }
    this.tokenCache = { expiresAt: now + TOKEN_CACHE_TTL_MS, token };
    return token;
  }

  start(): void {
    if (this.timer) return;
    queueMicrotask(() => void this.tick());
    this.timer = setInterval(() => void this.tick(), this.intervalMs);
    if (typeof this.timer.unref === 'function') this.timer.unref();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** One poll. Public for tests. Fail-open throughout. Returns # records filed. */
  async tick(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    let filed = 0;
    try {
      if (!this.isLeaseHolder()) return 0;
      const repo = this.repo ?? this.resolveRepo();
      if (!repo || !REPO_RE.test(repo)) return 0; // no repo / untrusted remote → skip
      this.repo = repo;
      const raw = await this.runGh([
        'run', 'list', '--repo', repo, '--limit', String(this.ghLimit),
        '--json', RUN_FIELDS,
      ]);
      const runs = JSON.parse(raw) as GhRun[];
      if (!Array.isArray(runs)) return 0;
      // Close refusals a later run passed BEFORE filing, so a record opened in
      // this tick is never judged against the same window that opened it.
      this.lastClosed = 0;
      try {
        this.lastClosed = await this.closePassedRefusals(repo, runs);
      } catch (err) {
        this.onError(err); // @silent-fallback-ok — reported through onError; a failed close pass leaves records open and filing still runs
      }
      const failures = currentFailures(runs).slice(0, this.maxRunsPerTick);
      for (const run of failures) {
        try {
          const headSha = run.headSha as string;
          const mapped = this.resolveByMergeCommit(headSha);
          if (mapped && mapped.origin === 'failure-learning-loop') continue; // loop self-exclusion (§4.3)
          const category = ciCategoryFromName(run.name);
          const conclusion = String(run.conclusion);
          const jobName = String(run.name || 'CI');
          const rec = this.ledger.open({
            source: 'ci',
            severity: 'medium',
            category,
            summary: `CI ${jobName} ${conclusion}`,
            detail: {
              redacted: `${jobName}: ${conclusion}`,
              // The trailing [event] is what lets a later tick tell a pull-request
              // refusal (may self-close) from a push run (never does).
              full: scrubSecrets(
                `run ${run.databaseId ?? '?'} on ${run.headBranch ?? '?'} (${headSha}) — ${conclusion}` +
                (run.event && /^[a-z_]+$/.test(run.event) ? ` [${run.event}]` : ''),
              ),
            },
            causeCommitOid: headSha,
            initiativeId: mapped?.id,
            projectId: mapped?.projectId,
            specPath: mapped?.specPath,
            filedBy: 'source:ci',
            attribution: mapped ? 'automatic' : 'inferred',
            attributionConfidence: mapped ? 0.9 : 0.2,
          });
          if (rec) filed += 1;
        } catch (err) {
          this.onError(err); // per-run fail-open; keep going
        }
      }
    } catch (err) {
      this.onError(err); // @silent-fallback-ok — whole-tick fail-open, reported through onError
    } finally {
      this.running = false;
    }
    return filed;
  }

  /**
   * Move open `ci` records to `resolved` when a later run of the same check on
   * the same pull request passed. Returns how many it closed. `windowRuns` is
   * the tick's own run list (free); a record with no pass there costs one
   * branch-scoped run list, and every close costs one or two "pull requests
   * for this commit" reads. All gh calls share one per-tick budget.
   */
  private async closePassedRefusals(repo: string, windowRuns: GhRun[]): Promise<number> {
    const open = this.ledger.list({ source: 'ci', status: 'open', limit: 1000 });
    if (open.length === 0) return 0;
    const budget = { left: this.maxCloseLookupsPerTick };
    const branchRuns = new Map<string, GhRun[]>();
    const pulls = new Map<string, GhPullRef[] | null>();
    const start = this.closeCursor % open.length;
    let closed = 0;
    let visited = 0;
    for (; visited < open.length; visited++) {
      const rec = open[(start + visited) % open.length];
      try {
        const run = parseCiRecord(rec);
        if (!run) continue; // branch or check not readable → left open
        if (BASE_BRANCHES.has(run.branch)) continue; // a red main is a real failure
        if (run.event !== null && !isPullRequestEvent(run.event)) continue; // filed from a push run
        const laterPass = (r: GhRun): boolean => {
          if (r.conclusion !== 'success' || r.name !== run.check || r.headBranch !== run.branch) return false;
          if (!isPullRequestEvent(r.event) || !r.headSha || !SHA_RE.test(r.headSha)) return false;
          if (run.runId !== null && typeof r.databaseId === 'number') return r.databaseId >= run.runId;
          return Date.parse(String(r.createdAt)) > Date.parse(rec.detectedAt);
        };
        let pass = windowRuns.find(laterPass);
        if (!pass) {
          let runs = branchRuns.get(run.branch);
          if (!runs) {
            if (budget.left <= 0) break; // out of calls: the cursor resumes here next tick
            budget.left -= 1;
            const raw = await this.runGh([
              'run', 'list', '--repo', repo, '--branch', run.branch, '--limit', '50', '--json', RUN_FIELDS,
            ]);
            const parsed = JSON.parse(raw) as unknown;
            runs = Array.isArray(parsed) ? (parsed as GhRun[]) : [];
            branchRuns.set(run.branch, runs);
          }
          pass = runs.find(laterPass);
        }
        if (!pass) continue; // still refused (or no later run yet) → stays open

        // Same branch name is not the same pull request (two forks can share
        // one). Confirm with the pull requests GitHub reports for each commit.
        const recPulls = await this.pullsForCommit(repo, run.sha, pulls, budget);
        if (!recPulls) { if (budget.left <= 0) break; continue; }
        const shaLower = run.sha.toLowerCase();
        if (recPulls.some((p) => String(p.merge_commit_sha ?? '').toLowerCase() === shaLower)) continue; // commit is on main
        const passSha = pass.headSha as string;
        const passPulls = passSha.toLowerCase() === shaLower
          ? recPulls
          : await this.pullsForCommit(repo, passSha, pulls, budget);
        if (!passPulls) { if (budget.left <= 0) break; continue; }
        const recNumbers = new Set(recPulls.map((p) => p.number).filter((n): n is number => typeof n === 'number'));
        if (!passPulls.some((p) => typeof p.number === 'number' && recNumbers.has(p.number))) continue; // a different PR
        if (this.closeAsPassed(rec.id, passSha.slice(0, 7))) closed += 1;
      } catch (err) {
        this.onError(err); // @silent-fallback-ok — reported through onError; this record stays open, the others are still checked
      }
    }
    this.closeCursor = visited < open.length ? start + visited : 0;
    return closed;
  }

  /** Pull requests GitHub reports for a commit; null when unreadable or out of budget. */
  private async pullsForCommit(
    repo: string,
    sha: string,
    cache: Map<string, GhPullRef[] | null>,
    budget: { left: number },
  ): Promise<GhPullRef[] | null> {
    const key = sha.toLowerCase();
    if (cache.has(key)) return cache.get(key) ?? null;
    if (!SHA_RE.test(sha) || budget.left <= 0) return null;
    budget.left -= 1;
    let out: GhPullRef[] | null = null;
    try {
      const parsed = JSON.parse(await this.runGh(['api', `repos/${repo}/commits/${sha}/pulls`])) as unknown;
      out = Array.isArray(parsed) ? (parsed as GhPullRef[]) : null;
    } catch (err) {
      this.onError(err); // @silent-fallback-ok — reported through onError; an unreadable PR list means no close, so the record stays open
    }
    cache.set(key, out);
    return out;
  }

  /**
   * Resolve one open `ci` record with the close note, through update()'s
   * mandatory ifMatch and a bounded CAS retry. A record that is no longer an
   * open `ci` record (someone else moved it) is left alone.
   */
  private closeAsPassed(id: string, shortSha: string): boolean {
    const note = `passed on a later run ${shortSha}`;
    for (let attempt = 0; attempt < CLOSE_CAS_ATTEMPTS; attempt++) {
      const cur = this.ledger.get(id);
      if (!cur || cur.source !== 'ci' || cur.status !== 'open') return false;
      const res = this.ledger.update(
        id,
        {
          status: 'resolved',
          detail: { redacted: `${cur.detail.redacted}; ${note}`, full: `${cur.detail.full}; ${note}` },
        },
        cur.version,
      );
      if (res.ok) return true;
      if (!res.conflict) return false; // not-found / storage error
      // conflict → re-read and retry
    }
    return false;
  }
}
