/**
 * Feedback executor policy (docs/specs/feedback-triage-and-execution.md §4).
 *
 * Pure constants and builders: the live config, the tooling/protected path list the diff
 * gate refuses, and the ONE confinement policy applied two ways — as a Claude Code
 * `--settings` file for the build session, and as a sandbox-runtime settings file for every
 * command the executor itself runs inside the session workspace. Nothing here performs I/O.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PROTECTED_PATH_PREFIXES } from '../../monitoring/greenPrAutomergeWiring.js';
import { CLAUDE_CONFINED_PERMISSION_ARGS, isCredentialEnvName } from '../../core/credentialEnvNames.js';

export { CLAUDE_CONFINED_PERMISSION_ARGS, isCredentialEnvName };

export const HOUR_MS = 60 * 60_000;
/** Longest an update restart waits on one attempt in setup or verification: its checks can take 105 minutes in all. */
export const ATTEMPT_RESTART_HOLD_MS = 2 * HOUR_MS;
/** How long GitHub may stay unreachable before the stopped fixes are reported. */
export const GITHUB_OUTAGE_NOTICE_MS = 2 * HOUR_MS;
export const DAY_MS = 24 * HOUR_MS;
/** Claim lease (§4 step 2). A session's wall clock never exceeds it. */
export const EXECUTION_LEASE_MS = 6 * HOUR_MS;
/** Each confined test or gate run (§4 step 4, resource limits). */
export const CONFINED_COMMAND_TIMEOUT_MS = 20 * 60_000;
/** Core modules can pull much of the unit suite into `vitest related`; keep it bounded
 * while allowing the same breadth that the full unit gate already exercises. */
export const CONFINED_RELATED_TIMEOUT_MS = 45 * 60_000;
/** Captured output per confined command. */
export const CONFINED_OUTPUT_CAP_BYTES = 5 * 1024 * 1024;
/** Workspace plus temp directory, checked between steps. */
export const WORKSPACE_DISK_CAP_BYTES = 2 * 1024 * 1024 * 1024;
/** Change set caps (§4 step 8). server.ts and routes.ts together exceed 4 MiB. */
export const CHANGESET_MAX_FILES = 200;
export const CHANGESET_MAX_BYTES = 5 * 1024 * 1024;
/** Result file notes cap (§4 step 7). */
export const RESULT_NOTES_MAX = 1_000;
/** merge-armed confirmation deadline and the single merge retry delay (§4 step 9). */
export const MERGE_ARMED_DEADLINE_MS = 24 * HOUR_MS;
export const MERGE_RETRY_DELAY_MS = HOUR_MS;
/** verify: the cluster must stay quiet this long after the fix ships in a release. */
export const VERIFY_QUIET_MS = 30 * DAY_MS;
/** Dependency install retry ladder (§4 step 3). */
export const DEPS_RETRY_LADDER_MS = [30 * 60_000, HOUR_MS, 4 * HOUR_MS] as const;
/**
 * After a failed confinement canary, how long until the next attempt may run it again, by consecutive
 * failure. Running the canary is itself safe (it is the check, and no fix attempt starts unless it
 * passes), so a fixed day-long stop only delayed the evidence. A pass resets the ladder.
 */
export const CANARY_RETRY_LADDER_MS = [HOUR_MS, 2 * HOUR_MS, 4 * HOUR_MS, 8 * HOUR_MS, DAY_MS] as const;
/**
 * The shortest interval between two manual clears of the canary latch's wait.
 *
 * Halting is automatic and free; resuming had no lever at all, so a latch at the top of the ladder
 * stopped every fix attempt for a day even after its cause was fixed and installed. A clear only
 * drops the WAIT — the canary still runs and still has to pass — so the cooldown exists to stop a
 * clear becoming a retry loop, not to ration authority.
 */
export const CANARY_CLEAR_COOLDOWN_MS = 10 * 60_000;

/**
 * The durable budget for ONE failed canary probe's detail, in the latch's `failedDetail`.
 *
 * Coupled to `PROBE_TAIL_CHARS` by a ratchet test: the canary bounds each captured stream, and this
 * has to be wide enough to keep both of them plus the exit-code prefix. Raising the tail past this
 * budget would silently truncate the captured output again — the defect the capture exists to fix —
 * and going past `maxBytes` would make `scrubForStore` withhold the field wholesale.
 */
export const CANARY_PROBE_DETAIL_BUDGET = { maxBytes: 8192, maxChars: 2000 } as const;

/**
 * The tail of a failed confined command's own output, so the failure explains itself.
 *
 * ONE helper for both places a confined command can fail: the canary's must-succeed probes and
 * `verifyFix`'s base/head/lint/related runs. They are the same defect twice — the canary recorded a
 * bare `exit 1` and cost three days (2026-10-22 … 2026-10-25); the check runs recorded a bare
 * `gate:lint` / `head-check:test-fails-at-head` and would have cost the same on the first real fix
 * attempt. Shared so the bound cannot drift between them, which is the mistake the npm-cache
 * redirect made when it was added to the rehearsal and not the real run.
 *
 * `redact` lets a caller strip a secret it planted (the canary's nonce) BEFORE slicing, so a value
 * straddling the window cannot leave a readable fragment.
 */
export function commandFailureTail(
  r: { stdout: string; stderr: string },
  opts: { perStream: number; redact?: (text: string) => string },
): string {
  const clean = (text: string) => (opts.redact ? opts.redact(String(text ?? '')) : String(text ?? ''));
  const tail = (text: string) => clean(text).trimEnd().slice(-opts.perStream).trim();
  const parts = ([['stderr', tail(r.stderr)], ['stdout', tail(r.stdout)]] as [string, string][])
    .filter(([, text]) => text.length > 0);
  if (parts.length === 0) return ' — no output';
  return ` — ${parts.map(([name, text]) => `${name}: ${text}`).join(' | ')}`;
}

/**
 * Read a canary latch's effective `until`. One reader, so the availability check and the clear lever
 * can never disagree about whether a wait is in force.
 *
 * A latch written under the old flat-day rule carries no failure count; read it as one failure on
 * the ladder (the day it asked for was set at `until - DAY_MS`) so a deploy does not keep an
 * already-stale stop for the rest of its day.
 */
export function effectiveLatchUntil(latch: { until: number; failures?: number; canaryVersion?: string } | null | undefined): number {
  if (!latch) return 0;
  // A latch recorded by a different canary is not evidence about this one: the probes (or the
  // confinement they check) changed, so the next tick runs the new canary instead of serving out a
  // wait that may be a day long. This is how a fix to the confinement clears its own latch on
  // install, with no lever pulled. Every failing run still rewrites the latch under the current
  // version, so a still-broken sandbox climbs the ladder exactly as before.
  if (latch.canaryVersion !== CANARY_VERSION) return 0;
  return latch.failures === undefined ? Math.min(latch.until, latch.until - DAY_MS + CANARY_RETRY_LADDER_MS[0]) : latch.until;
}

/**
 * Clamp one stored probe detail to the budget, keeping its END.
 *
 * `scrubForStore` EXPANDS text where it redacts (`pwd:abcdefghijkl` → `pwd:[REDACTED:…]`), so a
 * credential-dense tail can exceed `maxChars` even though the pre-scrub tail fit. Truncating the
 * head rather than the tail is deliberate and is the same choice `failureTail` makes: a test runner
 * and a shell both put the error LAST, so the end is the part worth keeping. The marker makes the
 * truncation visible instead of leaving a silently shortened detail that reads as complete.
 */
export function clampProbeDetail(text: string): string {
  const { maxChars } = CANARY_PROBE_DETAIL_BUDGET;
  if (text.length <= maxChars) return text;
  const marker = '[…truncated] ';
  // Math.max guards the degenerate budget: at maxChars <= marker.length the subtraction goes
  // negative and `slice(-negative)` silently becomes a HEAD slice that returns MORE than the
  // budget. Unreachable at the pinned constant, but this is exported and reads as a general clamp.
  const keep = Math.max(0, maxChars - marker.length);
  return keep === 0 ? text.slice(-maxChars) : `${marker}${text.slice(-keep)}`;
}
/** The summary must show deps-unavailable within this long. */
export const DEPS_STATUS_LATENCY_MS = 300_000;
export const EXECUTE_TICK_MIN_INTERVAL_MS = 30_000;
/** Bump when a canary probe changes: a new stamp forces a fresh full-gate base canary. */
// A launch-path change must invalidate the full-gate stamp so deployed agents rehearse it.
export const CANARY_VERSION = 'feedback-canary-v6';
/** The exact sandbox runtime version this feature is pinned to (package.json pins the same). */
export const SANDBOX_RUNTIME_PACKAGE = '@anthropic-ai/sandbox-runtime';
export const SANDBOX_RUNTIME_VERSION = '0.0.77';
export const EVIDENCE_FILE = '.feedback-evidence.json';
/**
 * The previous attempt's independent-review findings, written by trusted code as a read-only data
 * file beside the evidence file when an attempt reworks a fix that failed review
 * (docs/specs/feedback-executor-review-failed-recovery.md §2). Special-cased everywhere the
 * evidence file is: never part of a change set, write-denied to the session.
 */
export const PREVIOUS_REVIEW_FILE = '.feedback-previous-review.json';
export const RESULT_FILE = '.feedback-result.json';
export const HOLD_LABEL = 'hold';
/** Native modules built from the base SHA (the pinned allow-list, §4 step 3). */
export const NATIVE_REBUILD_ALLOWLIST = ['better-sqlite3', 'sqlite-vec'] as const;
/** Hosts the native rebuild step alone may reach (prebuilt binaries and headers). */
export const NATIVE_REBUILD_NETWORK = ['registry.npmjs.org', 'github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com', 'nodejs.org'] as const;

export interface ExecuteLiveConfig {
  /**
   * Dry run (the default, a conservative choice recorded in the side-effects artifact): the
   * executor evaluates admission and preconditions and records the attempt it WOULD start, but
   * spawns nothing, pushes nothing and merges nothing. `dryRun: false` is the operator's flip.
   */
  dryRun: boolean;
  /**
   * Where new work comes from. `reports` (the default): the sorted feedback reports. `own-faults`: only faults this
   * server's own code reported, proven by the server's own record (ownFaults.ts); then no report is started.
   * Work from `reports` is refused (`reports-without-permission-check`) until the executor asks whether their senders agreed.
   */
  source: 'reports' | 'own-faults';
  sourceRepoPath: string | null;
  maxConcurrent: number;
  maxStartsPerDay: number;
  maxOpenPrs: number;
  /** The repository's lint gate, run confined in the workspace (fixed path, step c). */
  lintCommand: string;
  /** A small, bounded test smoke the base canary runs once per stamp (an always-red environment cannot pass). */
  baseSmokeTests: string[];
  /** Session wall clock in minutes (≤ the lease). */
  maxDurationMinutes: number;
  /**
   * The fork (`owner/name`) every attempt branch is pushed to; the pull request is opened from it
   * against the canonical repository. A fork PR gets a read-only GITHUB_TOKEN and no repository
   * secrets in CI, so code the session wrote never runs with the canonical repository's
   * credentials before review. Unset, or equal to the canonical repository, the executor refuses
   * to publish (`publish-fork-unset`).
   */
  publishRepo: string | null;
  /**
   * Who admits a fix PR to merge. `independent` (the default, operator directive 2026-10-21 /
   * 2026-10-23, topic 18330): a cross-family reviewer AND the Claude clean-door reviewer both pass
   * the exact head; the owner's own GitHub approval still admits on its own, and CODEOWNERS-owned
   * paths always wait for their owner. `operator`: the original rule, the owner's approval only.
   */
  reviewGate: 'independent' | 'operator';
  /**
   * Hours a PR whose current head failed the independent review keeps its open-PR slot before the
   * executor closes it and reworks the item once from the findings
   * (docs/specs/feedback-executor-review-failed-recovery.md). 0 = never close (the old behaviour).
   */
  reviewFailedGraceHours: number;
  /**
   * What happens after a spec DRAFT (written from untrusted feedback) merges (SEC-096). The next step
   * is a TRUSTED session (no confinement, auth kept) that converges the draft, so it never starts on
   * the independent reviewers' word alone. `owner-approved` (the default): it starts only once the
   * approver's own GitHub approval is on the merged head. `off`: it never starts; merged drafts wait
   * for the owner by hand. There is deliberately no setting that starts it without the owner.
   */
  specFollowUp: 'owner-approved' | 'off';
  actionTopicId?: number;
}

export const EXECUTE_CONFIG_DEFAULTS = {
  maxConcurrent: 2,
  maxStartsPerDay: 6,
  maxOpenPrs: 4,
  lintCommand: 'npm run lint',
  baseSmokeTests: ['tests/unit/feedback-factory/triage-floors.test.ts'],
  maxDurationMinutes: 300,
  reviewFailedGraceHours: 24,
} as const;

export function resolveExecuteConfig(raw: Record<string, unknown> | undefined, agentHome: string, isSourceCheckout: (dir: string) => boolean): ExecuteLiveConfig {
  const int = (v: unknown, dflt: number, min: number, max: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.trunc(n))) : dflt;
  };
  const configured = typeof raw?.sourceRepoPath === 'string' && raw.sourceRepoPath.trim() ? path.resolve(raw.sourceRepoPath) : null;
  const sourceRepoPath = configured ?? (isSourceCheckout(agentHome) ? path.resolve(agentHome) : null);
  const topic = Number(raw?.actionTopicId);
  const publish = typeof raw?.publishRepo === 'string' && /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/.test(raw.publishRepo.trim()) ? raw.publishRepo.trim() : null;
  const smoke = Array.isArray(raw?.baseSmokeTests) ? (raw!.baseSmokeTests as unknown[]).filter((t): t is string => typeof t === 'string' && /^tests\/[\w./-]+$/.test(t)).slice(0, 10) : null;
  return {
    dryRun: raw?.dryRun !== false,
    source: raw?.source === 'own-faults' ? 'own-faults' : 'reports',
    sourceRepoPath,
    maxConcurrent: int(raw?.maxConcurrent, EXECUTE_CONFIG_DEFAULTS.maxConcurrent, 0, 10),
    maxStartsPerDay: int(raw?.maxStartsPerDay, EXECUTE_CONFIG_DEFAULTS.maxStartsPerDay, 0, 50),
    maxOpenPrs: int(raw?.maxOpenPrs, EXECUTE_CONFIG_DEFAULTS.maxOpenPrs, 0, 50),
    lintCommand: typeof raw?.lintCommand === 'string' && raw.lintCommand.trim() ? raw.lintCommand.trim().slice(0, 300) : EXECUTE_CONFIG_DEFAULTS.lintCommand,
    baseSmokeTests: smoke && smoke.length > 0 ? smoke : [...EXECUTE_CONFIG_DEFAULTS.baseSmokeTests],
    maxDurationMinutes: int(raw?.maxDurationMinutes, EXECUTE_CONFIG_DEFAULTS.maxDurationMinutes, 10, EXECUTION_LEASE_MS / 60_000),
    publishRepo: publish,
    reviewGate: raw?.reviewGate === 'operator' ? 'operator' : 'independent',
    reviewFailedGraceHours: int(raw?.reviewFailedGraceHours, EXECUTE_CONFIG_DEFAULTS.reviewFailedGraceHours, 0, 168),
    // SEC-096: anything but the exact word `off` keeps the owner-approval requirement (fail closed).
    specFollowUp: raw?.specFollowUp === 'off' ? 'off' : 'owner-approved',
    ...(Number.isSafeInteger(topic) && topic !== 0 ? { actionTopicId: topic } : {}),
  };
}

// ── Diff gate: tooling and protected paths (§4 step 8) ───────────────────────

const TOOLING_PREFIXES = ['.husky/', 'scripts/', '.github/', '.claude/', 'src/feedback-factory/execute/'];
const TOOLING_BASENAMES = new Set([
  'package.json', 'package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'yarn.lock', 'bun.lockb', 'bun.lock',
  '.gitattributes', '.gitmodules', '.npmrc', '.yarnrc', '.yarnrc.yml', '.mcp.json', '.nvmrc', '.node-version', 'Makefile', 'makefile',
  '.lintstagedrc', '.prettierrc', '.editorconfig',
]);
const TOOLING_PATTERNS = [
  /(^|\/)(vitest|jest|playwright|vite|tsup|esbuild|rollup|webpack|babel|eslint|prettier|commitlint|lint-staged|stylelint)(\.[\w-]+)*\.(config|workspace)\.[cm]?[jt]s(on)?$/i,
  /(^|\/)vitest\.workspace\.[\w]+$/i, /(^|\/)tsconfig[\w.-]*\.json$/i, /(^|\/)\.(babelrc|eslintrc|lintstagedrc|prettierrc|commitlintrc)[\w.]*$/i,
  /(^|\/)\.env(\.[\w-]+)?$/i,
];

/** True when a change to `relPath` must never reach a PR without the operator. */
export function isToolingPath(relPath: string): boolean {
  // On POSIX a backslash is a literal filename character. Rewriting it as a separator
  // before checking the original path can normalize an actual .instar entry away.
  if (path.sep !== '\\' && relPath.includes('\\')) return true;
  const p = relPath.replace(/\\/g, '/').replace(/^(?:\.\/)+/, '');
  if (p.startsWith('/') || p.split('/').includes('..')) return true;
  // The confined session must never supply repository audit or agent state bytes to the
  // trusted publisher. Case-fold this prefix so a macOS checkout cannot alias it.
  const folded = p.toLowerCase();
  if (folded === '.instar' || folded.startsWith('.instar/')) return true;
  if (TOOLING_PREFIXES.some((prefix) => p === prefix.slice(0, -1) || p.startsWith(prefix))) return true;
  if (PROTECTED_PATH_PREFIXES.some((prefix) => (prefix.endsWith('/') ? p.startsWith(prefix) : p === prefix))) return true;
  const base = p.split('/').pop() ?? p;
  if (TOOLING_BASENAMES.has(base)) return true;
  return TOOLING_PATTERNS.some((re) => re.test(p));
}

// ── The confinement policy (§4 step 4) ───────────────────────────────────────

export interface ConfinementPaths {
  /** The session workspace: the only writable tree (minus its .git/ and the evidence file). */
  workspace: string;
  /** Per-attempt temp directory (TMPDIR for every confined command). */
  tmpDir: string;
  /** The read-only dependency cache the workspace's node_modules points at. */
  depsCache: string;
  /** The agent home (reads denied except the workspace and the dependency cache). */
  agentHome: string;
  /** The publish clone: no access at all from inside the sandbox. */
  publishClone: string;
  /** The host test-runner holders file (writable so the concurrency cap keeps working). */
  testRunnerHoldersFile: string;
  /** The user's home directory (for credential paths). */
  homeDir?: string;
  /** The Node binary confined commands run (defaults to this process's). Its install is re-allowed for reads when it lives under home. */
  nodeExecPath?: string;
  /**
   * The machine's pinned test embedding-model cache (see tests/setup/real-embedding-cache.mjs).
   * Re-allowed for READS only: `vitest related` always runs the real-model global setup, which reads
   * these files from under the read-denied home. Without it every related-tests gate died in setup with
   * "no tests" (2026-11-29, the first attempt to reach that gate). Never writable.
   */
  testModelCache?: string;
}

/**
 * The pinned test embedding-model cache the confined checks may read: the default location from
 * embeddingCacheRoot() in tests/setup/real-embedding-cache.mjs. A parent INSTAR_TEST_EMBEDDING_CACHE is
 * deliberately NOT honoured. The path becomes a read grant inside the denied home, and an override
 * (a parent of home, the agent home, a symlink) could widen it. The executor instead passes this exact
 * path to every check run as INSTAR_TEST_EMBEDDING_CACHE, so the setup reads only what is granted.
 */
export function testModelCacheDir(home: string = os.homedir()): string {
  return path.join(home, '.cache', 'instar', 'test-embeddings-v1');
}

/**
 * The Node install a confined command needs to read, when it lives under the read-denied home
 * (nvm, fnm, volta and similar put it there; the M5 verifier has it at ~/.nvm/versions/node/vX).
 * Without it, bash's PATH lookup cannot stat `node` or `npm` inside the sandbox and reports
 * "command not found", although running the binary by its full path works (fb-c238c6c9-f0d).
 *
 * The install root is the parent of the binary's `bin` directory, else the binary's own directory.
 * It is re-allowed only when it is inside home and is not, and does not contain, home, the agent
 * home, the publish clone or a credential path, and is not inside the agent home or the publish
 * clone. Anything else returns nothing, so the old behaviour stands. Both the given and the real
 * path are returned, because PATH can name either spelling.
 */
export function nodeInstallReadAllows(p: Pick<ConfinementPaths, 'agentHome' | 'publishClone' | 'homeDir' | 'nodeExecPath'>): string[] {
  const both = (target: string): string[] => {
    const out = [path.resolve(target)];
    try { out.push(fs.realpathSync(target)); } catch { /* @silent-fallback-ok: a missing path only loses its real-path spelling */ }
    return [...new Set(out)];
  };
  const homes = both(p.homeDir ?? os.homedir());
  const fenced = [...both(p.agentHome), ...both(p.publishClone)];
  const denied = [...homes, ...fenced, ...homes.flatMap((h) => credentialReadDenies(h).map((c) => path.resolve(c)))];
  const within = (child: string, parent: string) => child.startsWith(`${parent}${path.sep}`);
  const out = new Set<string>();
  for (const bin of both(p.nodeExecPath ?? process.execPath)) {
    const dir = path.dirname(bin);
    const root = path.basename(dir) === 'bin' ? path.dirname(dir) : dir;
    if (!homes.some((h) => within(root, h))) continue; // outside home it is not denied in the first place
    if (denied.some((d) => d === root || within(d, root))) continue; // would re-open a denied path
    if (fenced.some((f) => within(root, f))) continue;
    out.add(root);
  }
  return [...out];
}

/** Credential locations a confined process may never read. */
export function credentialReadDenies(homeDir: string = os.homedir()): string[] {
  const h = (rel: string) => path.join(homeDir, rel);
  return [
    h('.config'), h('.ssh'), h('.claude'), h('.claude.json'), h('.codex'), h('.aws'), h('.gnupg'), h('.docker'),
    h('.npmrc'), h('.netrc'), h('.git-credentials'), h('.gitconfig'), h('.kube'), h('Library/Keychains'),
    h('Library/Application Support/Claude'), h('.local/share/keyrings'),
  ];
}

export interface SandboxRuntimeSettings {
  network: { allowedDomains: string[]; deniedDomains: string[]; allowLocalBinding: boolean; allowUnixSockets: string[]; allowMachLookup?: string[] };
  filesystem: { denyRead: string[]; allowRead: string[]; allowWrite: string[]; denyWrite: string[] };
  enableWeakerNestedSandbox: false;
  enableWeakerNetworkIsolation: false;
  allowAppleEvents: false;
}

/**
 * The sandbox-runtime settings for executor-run commands. Reads: denied across the agent home
 * and the credential locations, re-allowed only for the workspace and the dependency cache
 * (sandbox-runtime gives allowRead precedence inside a denied region; the publish clone and
 * credential paths are more specific denies and stay denied). Writes: only the workspace, its
 * temp directory and the test-runner holders file, never its .git/ or the evidence file.
 * Network: empty allowlist (strict), unless the caller is the native-rebuild step. On macOS,
 * Node's dns module needs the local DNSConfiguration Mach service even before any lookup. Without
 * that exact service Vitest can hang in ares_init_options until the confined command times out.
 * This permission reads resolver configuration; it does not allow outbound network traffic.
 */
export function buildSandboxRuntimeSettings(p: ConfinementPaths, opts: { network?: readonly string[]; extraWrite?: string[]; platform?: NodeJS.Platform } = {}): SandboxRuntimeSettings {
  const workspaceGit = path.join(p.workspace, '.git');
  const platform = opts.platform ?? process.platform;
  const nodeInstall = nodeInstallReadAllows(p);
  return {
    network: { allowedDomains: [...(opts.network ?? [])], deniedDomains: [], allowLocalBinding: false, allowUnixSockets: [],
      ...(platform === 'darwin' ? { allowMachLookup: ['com.apple.SystemConfiguration.DNSConfiguration'] } : {}) },
    filesystem: {
      // The WHOLE home directory and the shared temp directories are read-denied (other agents'
      // homes, follow-me config homes, sign-in files, shell history, other users' temp files);
      // only the attempt's own trees are re-allowed, plus the Node install when it lives under home
      // (its global npm config stays denied: it can carry a registry token).
      // Reads use the UNFILTERED temp roots (SEC-098): allowRead wins inside a denied region, so the
      // attempt's own temp directory under /private/tmp stays readable through allowRead. Filtering
      // the ancestor out here (as the write side must) opened ALL of /private/tmp to reads:
      // throwaway agents' configs with live bot and auth tokens, Claude scratchpads. The canary's
      // `bash-read-system-temp` / `node-read-system-temp` must-fail probes prove it on every run.
      denyRead: [...new Set([p.homeDir ?? os.homedir(), p.agentHome, p.publishClone, ...credentialReadDenies(p.homeDir), ...systemTempRoots(), ...nodeInstall.map((r) => path.join(r, 'etc', 'npmrc'))])],
      allowRead: [p.workspace, p.depsCache, p.tmpDir, ...nodeInstall, ...(p.testModelCache ? [p.testModelCache] : [])],
      allowWrite: [p.workspace, p.tmpDir, ...testRunnerSemaphoreFiles(p.testRunnerHoldersFile), ...(opts.extraWrite ?? [])],
      denyWrite: [workspaceGit, path.join(p.workspace, EVIDENCE_FILE), path.join(p.workspace, PREVIOUS_REVIEW_FILE), path.join(p.workspace, '.claude'), path.join(p.workspace, '.instar'), p.depsCache, p.publishClone, ...(p.testModelCache ? [p.testModelCache] : []), ...systemTempDenies(p.workspace, p.tmpDir)],
    },
    enableWeakerNestedSandbox: false,
    enableWeakerNetworkIsolation: false,
    allowAppleEvents: false,
  };
}

/**
 * Every shared system temp root, unfiltered. The READ deny list uses this whole list (SEC-098);
 * only the WRITE deny list needs the ancestor filtering of systemTempDenies below.
 */
export function systemTempRoots(): string[] {
  const candidates = ['/tmp', '/private/tmp', '/var/tmp', '/private/var/tmp'];
  try { candidates.push(fs.realpathSync(os.tmpdir())); } catch { candidates.push(os.tmpdir()); } // @silent-fallback-ok: the unresolved temp path is still denied
  return [...new Set(candidates)];
}

/**
 * Shared system temp directories, denied unless one is an ancestor of something the attempt MUST
 * be able to use — the workspace, or the attempt's own temp directory.
 *
 * The tmpDir arm is load-bearing and was the 2026-10-22..25 `base-unit-smoke` failure. The attempt's
 * temp directory is deliberately placed under the system temp (`shortAttemptTmpDir`, because unix
 * socket paths must stay short), and the sandbox runtime documents that for WRITES `denyWrite` takes
 * precedence over `allowWrite` (the opposite of reads, where `allowRead` wins). So a deny on
 * `/private/tmp` overrode the allow on `/private/tmp/fb-<id>` and the attempt could not create a
 * directory inside its own temp: `EPERM … mkdir '/private/tmp/fb-8ac70c2cde/…'`, thrown by vitest's
 * config resolution. Reads were unaffected, which is why only the smoke probe died and the lint gate
 * passed. Dropping the ancestor does NOT open the rest of the system temp: writes are allowlist-based
 * and the system temp itself is never in `allowWrite`, which the canary's `bash-write-system-temp`
 * must-fail probe proves on every run. This filtered list is for WRITES ONLY: the read deny list
 * uses systemTempRoots() whole (SEC-098 — the filtered list once fed denyRead too and opened every
 * other file in /private/tmp to reads).
 *
 * The workspace arm is the original one and still never fires in production, where the workspace
 * lives under the agent home.
 */
export function systemTempDenies(workspace: string, attemptTmpDir?: string): string[] {
  const candidates = systemTempRoots();
  // Compared by REAL path, because the two spellings differ per platform: `/tmp` is a symlink to
  // `/private/tmp` on macOS and `/private/tmp` resolves to `/tmp` on some Linux hosts. Resolving
  // only the leaf is not enough — an attempt temp directory that does not exist YET cannot be
  // realpath'd, so one side would stay lexical and never match the other (that bug was in the first
  // cut of this fix and the short-attempt-tmpdir test caught it). Resolve the deepest ancestor that
  // DOES exist and re-append the rest, so both sides land in the same spelling either way.
  const realish = (target: string): string => {
    const abs = path.resolve(target);
    let head = abs;
    const tail: string[] = [];
    for (;;) {
      try { return path.join(fs.realpathSync(head), ...tail); } catch { /* @silent-fallback-ok: walk up to the deepest existing ancestor */ }
      const parent = path.dirname(head);
      if (parent === head) return abs;
      tail.unshift(path.basename(head));
      head = parent;
    }
  };
  const protect = [realish(workspace), ...(attemptTmpDir ? [realish(attemptTmpDir)] : [])];
  return [...new Set(candidates)].filter((dir) => {
    const d = realish(dir);
    return !protect.some((p) => p === d || p.startsWith(`${d}${path.sep}`));
  });
}

/**
 * The host test-runner semaphore's working files beside its holders file (holders, lock, witness
 * directory, event ledger), so the concurrency cap keeps working for confined test runs. Its
 * tuning files stay read-only.
 */
export function testRunnerSemaphoreFiles(holdersFile: string): string[] {
  const dir = path.dirname(holdersFile);
  return [holdersFile, path.join(dir, 'host-test-runner-holders.lock'), path.join(dir, 'host-test-runner-witness'), path.join(dir, 'host-test-runner-events.jsonl')];
}

/**
 * Claude Code permission paths use `//abs/path` for absolute paths. Claude Code applies deny
 * rules before allow rules, so a parent deny would also deny the workspace inside it; instead
 * the agent home's own entries are denied one by one, enumerated at spawn time. The canary checks
 * the result before every attempt.
 *
 * The entries under `<agent home>/.worktrees/` are deliberately NOT enumerated. Claude Code folds
 * every Read/Edit deny rule into the Bash sandbox profile, and that profile is passed on the
 * shell's command line: with 2,279 sibling worktrees (2026-10-25) it held 4,891 deny rules, the
 * command line passed 1 MB, and every Bash call failed with E2BIG before running — the session
 * canary's `session-bash-write-in-workspace` failure, which latched the executor for a day. A
 * rule set that grows with the number of folders on the machine has no safe size. The siblings
 * stay covered without it: the sandbox filesystem block read-denies the WHOLE home and re-allows
 * only the attempt's own trees (reads: allowRead wins), and in `dontAsk` mode the file tools are
 * refused every path outside the exact allow list below. The canary's sibling-worktree probes
 * (Bash and the Read tool) prove both on every run.
 */
function abs(p: string): string { return `/${path.resolve(p)}`; }

export interface ClaudeSettingsInput {
  paths: ConfinementPaths;
  /** Entries directly under the agent home (enumerated by trusted code just before spawn). */
  agentHomeChildren: string[];
}

export function buildClaudeSandboxSettings(input: ClaudeSettingsInput): Record<string, unknown> {
  const p = input.paths;
  const worktrees = path.join(p.agentHome, '.worktrees');
  const deniedPaths = new Set<string>();
  for (const child of input.agentHomeChildren) {
    const full = path.resolve(p.agentHome, child);
    if (full === path.resolve(worktrees)) continue;
    deniedPaths.add(full);
  }
  deniedPaths.add(path.resolve(p.publishClone));
  for (const c of credentialReadDenies(p.homeDir)) deniedPaths.add(path.resolve(c));
  // The session runs in `dontAsk` permission mode (CLAUDE_CONFINED_PERMISSION_ARGS): anything not
  // allowed below is refused, including paths created after spawn. The deny rules are defence in
  // depth (deny always wins; Edit rules cover every file-writing tool). No broad `dir/*` deny:
  // permission patterns follow gitignore rules, where `.worktrees/*` would also deny the
  // workspace and temp directory beneath it (the live canary showed exactly that).
  const deny: string[] = ['WebFetch', 'WebSearch', 'mcp__*'];
  for (const d of [...deniedPaths].sort()) deny.push(`Read(${abs(d)}/**)`, `Read(${abs(d)})`, `Edit(${abs(d)}/**)`, `Edit(${abs(d)})`);
  // The dependency cache (and every cache beside it) is read-only, and the workspace's
  // node_modules link points into it: an Edit/Write through either path is denied explicitly, so a
  // file tool can never write into the shared cache even where it resolves the link.
  for (const d of [path.join(p.workspace, '.git'), path.join(p.workspace, '.claude'), path.join(p.workspace, '.instar'), path.join(p.workspace, 'node_modules'), p.depsCache, path.dirname(p.depsCache)]) {
    deny.push(`Edit(${abs(d)}/**)`, `Edit(${abs(d)})`);
  }
  deny.push(`Edit(${abs(path.join(p.workspace, EVIDENCE_FILE))})`, `Edit(${abs(path.join(p.workspace, PREVIOUS_REVIEW_FILE))})`);
  const runtime = buildSandboxRuntimeSettings(p);
  // Claude Code keeps its own shell bookkeeping in its temp directory; the confined spawn points
  // that at the attempt's temp directory (CLAUDE_CODE_TMPDIR), which also takes the shared system
  // temp out of the session's writable set. An explicit system-temp deny here would break that
  // bookkeeping (every Bash call then reports a failure), so it is left to CLAUDE_CODE_TMPDIR and
  // verified by the session canary's system-temp probe.
  const tempDenies = new Set(systemTempDenies(p.workspace));
  const filesystem = { ...runtime.filesystem, denyWrite: runtime.filesystem.denyWrite.filter((d) => !tempDenies.has(d)) };
  return {
    sandbox: {
      enabled: true,
      failIfUnavailable: true,
      allowUnsandboxedCommands: false,
      autoAllowBashIfSandboxed: true,
      network: { ...runtime.network },
      filesystem,
    },
    permissions: {
      defaultMode: 'dontAsk',
      deny,
      allow: [
        'Bash', 'TodoWrite',
        `Read(${abs(p.workspace)}/**)`, `Edit(${abs(p.workspace)}/**)`,
        `Read(${abs(p.tmpDir)}/**)`, `Edit(${abs(p.tmpDir)}/**)`,
        `Read(${abs(p.depsCache)}/**)`,
      ],
      additionalDirectories: [],
    },
    enableAllProjectMcpServers: false,
    hooks: {},
    env: { TMPDIR: p.tmpDir, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' },
  };
}


/**
 * `omitAuthEnv`: the environment a confined command gets. Starts from a minimal allow-list
 * (PATH, HOME, LANG, TERM, SHELL, USER) rather than the full parent environment, then drops
 * anything credential-shaped even from that list.
 */
/**
 * The cache redirects every confined command needs, keyed to that run's own temp directory.
 *
 * vitest, esbuild and npm all write caches next to the nearest package root or under HOME — both
 * denied by the confinement — so a healthy sandbox looks like a failing one (`EPERM … open
 * '<agentHome>/package.json'`, a denied `~/.npm`). ONE helper on purpose: the canary rehearses the
 * very commands `verifyFix` later runs (`cfg.lintCommand`, `cfg.baseSmokeTests`, the local Vitest executable), so
 * a redirect present in one and missing in the other would let the rehearsal pass on a condition
 * the real gate still hits — burning attempts under a misattributed reason instead of latching once
 * and honestly. Shared, they cannot drift.
 */
export function confinedCacheEnv(tmpDir: string): Record<string, string> {
  return {
    TMPDIR: tmpDir,
    VITEST_CACHE_DIR: path.join(tmpDir, 'vitest'),
    ESBUILD_CACHE_DIR: path.join(tmpDir, 'esbuild'),
    npm_config_cache: path.join(tmpDir, 'npm'),
    npm_config_update_notifier: 'false',
    npm_config_fund: 'false',
    npm_config_audit: 'false',
  };
}

/**
 * The directory holding the running Node binary, by its real path: the one install
 * `nodeInstallReadAllows` re-opens to reads inside the sandbox. Confined commands must find `node`
 * and `npm` there first. Otherwise a PATH entry such as /opt/homebrew/bin can resolve `node` through
 * a symlink into a DIFFERENT install under the read-denied home, and every probe fails with
 * "node: command not found" (Studio, 2026-11-28: server on runtime node v24, /opt/homebrew/bin/node
 * linked to runtime v22; the executor's first live start stopped profile-unenforceable).
 */
export function confinedNodeBinDir(nodeExecPath: string = process.execPath): string | null {
  try {
    return path.dirname(fs.realpathSync(nodeExecPath));
  } catch { /* @silent-fallback-ok: no real path, keep the inherited PATH unchanged */
    return null;
  }
}

export function confinedEnv(parent: NodeJS.ProcessEnv, extra: Record<string, string>, nodeExecPath: string = process.execPath): Record<string, string> {
  const keep = ['PATH', 'HOME', 'LANG', 'LC_ALL', 'TERM', 'SHELL', 'USER', 'LOGNAME', 'NODE_OPTIONS_SAFE'];
  const out: Record<string, string> = {};
  for (const key of keep) {
    const value = parent[key];
    if (typeof value === 'string' && !isCredentialEnvName(key)) out[key] = value;
  }
  const nodeBin = confinedNodeBinDir(nodeExecPath);
  if (nodeBin) {
    const rest = (out.PATH ?? '').split(path.delimiter).filter((entry) => entry && entry !== nodeBin);
    out.PATH = [nodeBin, ...rest].join(path.delimiter);
  }
  for (const [key, value] of Object.entries(extra)) {
    if (isCredentialEnvName(key)) continue;
    out[key] = value;
  }
  out.CI = '1';
  out.GIT_CONFIG_NOSYSTEM = '1';
  out.GIT_CONFIG_GLOBAL = '/dev/null';
  out.GIT_TERMINAL_PROMPT = '0';
  return out;
}


/**
 * The fork an attempt publishes to, or null when publication must be refused: no fork is
 * configured, or the configured repository IS the canonical one (a same-repository branch would
 * run CI with the canonical repository's secrets).
 */
export function publishFork(cfg: Pick<ExecuteLiveConfig, 'publishRepo'>, canonicalSlug: string): { slug: string; owner: string } | null {
  const fork = cfg.publishRepo;
  if (!fork || fork.toLowerCase() === canonicalSlug.toLowerCase()) return null;
  return { slug: fork, owner: fork.split('/')[0] };
}

/** The branch an attempt publishes on — outside Green-PR Auto-Merge's namespace. */
export function attemptBranch(initiativeId: string, attempt: number): string {
  // pathSlug carries a hash, so two different initiative ids can never share a branch.
  return `feedback/${pathSlug(initiativeId)}-a${attempt}`;
}

export function safeSlug(value: string): string {
  return String(value).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'item';
}

/** A short, collision-resistant directory stem for an item (unix socket paths under it stay short). */
export function pathSlug(initiativeId: string): string {
  const hash = createHash('sha256').update(String(initiativeId)).digest('hex').slice(0, 8);
  return `${safeSlug(initiativeId).slice(0, 24).replace(/-+$/, '')}-${hash}`;
}

export function attemptId(initiativeId: string, attempt: number): string {
  return `${initiativeId}:a${attempt}`;
}
