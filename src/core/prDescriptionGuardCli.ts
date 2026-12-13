/**
 * Governed by: Signal vs. Authority; Verify the State, Not Its Symbol.
 *
 * Pull request description guard: the command-line entry the installed
 * dangerous-command-guard.sh shim runs (docs/specs/pr-description-route.md sections 5
 * and 6).
 *
 *   printf '%s' "$INPUT" | node <instar dist>/core/prDescriptionGuardCli.js --instar-dir <dir> [--cwd-remote owner/name]
 *
 * It gathers the live facts and hands them to the pure decision, decidePrDescriptionEdit
 * (src/core/prDescriptionGuard.ts). Exit codes: 2 refuses (the reason on stderr); 0 allows,
 * including allow-recorded after a best-effort POST of the raw-edit record.
 *
 * - Off unless github.prDescriptionGuard.enabled is exactly true (exit 0 at once).
 * - The checkout's repository comes from --cwd-remote when given, else from GH_REPO, else from
 *   the remotes in the checkout's git config (read as a file, no git process).
 * - issues/<n> and GraphQL node-id lookups run gh api with a 3 second limit each. Any failure is
 *   'unknown', which the decision allows and records rather than refusing.
 * - Readiness comes only from the server (GET /github/pr-description/guard-readiness), never from
 *   a file a session can write. An unreachable server, a refused token or an unreadable answer
 *   means not ready: a visible description edit stays refused and names the lapse, and a local log
 *   line is written (the spec's ruled decision: the guard exists to close the raw-edit hole, so a
 *   lapse does not reopen it; the governed route is still the connector). Only the server's own
 *   observe mode (no full-diff surface) turns a refusal into allow-recorded.
 * - The bearer token is read from INSTAR_AUTH_TOKEN, else the plain authToken in config.json (the
 *   same sources the installed hooks use). It never appears on a command line or in a log; the
 *   log names a sha256 of the command, never the command text.
 *
 * This process is a short-lived hook helper, never part of the server's event loop.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { configObserveReason } from './trustJourney/prDescriptionGuardMode.js';
import {
  applyPrDescriptionReadiness,
  classifyPrDescriptionEdit,
  commandTextFromHookInput,
  configuredPrDescriptionRepos,
  githubRemotesFromGitConfig,
  pickCheckoutRemote,
  prDescriptionGuardEnabled,
  prDescriptionRefusalMessage,
  repoOfSpec,
  type PrDescriptionReadiness,
  type PrDescriptionRecordKind,
  type PrLookup,
} from './prDescriptionGuard.js';

export const PR_DESCRIPTION_GUARD_LOG = path.join('logs', 'pr-description-guard.jsonl');
/** Round 7: raw-edit records the server did not take, re-posted at the next contact. */
export const PR_DESCRIPTION_GUARD_OUTBOX = path.join('state', 'pr-description-guard-outbox.jsonl');
const HTTP_TIMEOUT_MS = 2_500;
/**
 * The helper's own hard ceiling, under the shim's 12 s limit: a hung helper allows rather than stalling the tool call.
 * The live lookups (issues/<n> and GraphQL node id) share it as one derived budget (decision 2): each lookup gets the
 * time left before the ceiling, minus a reserve for the one server call that follows a lookup (the readiness ask on a
 * refusal, or the record post on an allowed edit) and an exit margin. No fixed lookup cutoff rejects a lookup while
 * that time remains; a lookup with no time left is not started and counts as 'unknown' (allowed and recorded).
 */
export const GUARD_HELPER_CEILING_MS = 10_000;
export const GUARD_EXIT_MARGIN_MS = 500;
export const GUARD_LOOKUP_RESERVE_MS = HTTP_TIMEOUT_MS + GUARD_EXIT_MARGIN_MS;

/** A lookup's budget: the ceiling minus the time spent minus the reserve. Zero or less means no lookup. Pure. */
export function guardLookupBudgetMs(elapsedMs: number, ceilingMs: number = GUARD_HELPER_CEILING_MS, reserveMs: number = GUARD_LOOKUP_RESERVE_MS): number {
  if (!Number.isFinite(elapsedMs) || !Number.isFinite(ceilingMs) || !Number.isFinite(reserveMs)) return 0;
  return Math.floor(ceilingMs - Math.max(0, elapsedMs) - reserveMs);
}

export interface RawEditRecordBody {
  kind: PrDescriptionRecordKind;
  repo: string;
  prNumber?: number;
  commandSha256: string;
}

export interface PrDescriptionGuardLogEntry {
  event: string;
  repo?: string;
  prNumber?: number;
  record?: PrDescriptionRecordKind;
  commandSha256?: string;
  detail?: string;
}

/** Everything the CLI touches outside itself, so the flow can be tested without a process. */
export interface PrDescriptionGuardIo {
  readStdin(): Promise<string>;
  /** Parsed config.json; throws when it cannot be read. */
  readConfig(): unknown;
  cwd: string;
  /** --cwd-remote when given; undefined means resolve it. */
  cwdRemoteArg?: string;
  ghRepoEnv?: string;
  /** owner/repo remotes of the git checkout holding dir. */
  remotesForDir(dir: string): string[];
  homeDir?: string;
  lookupIsPullRequest(owner: string, repo: string, n: number): PrLookup;
  resolveNodeRepo(nodeId: string): string | null | 'unknown';
  /** null when the server could not be reached or its answer could not be read. */
  getReadiness(repo: string): Promise<PrDescriptionReadiness | null>;
  postRecord(body: RawEditRecordBody): Promise<boolean>;
  /** Round 7: records the server did not take wait here and are re-posted at the next successful contact. */
  outboxAdd?(body: RawEditRecordBody): void;
  outboxDrain?(post: (body: RawEditRecordBody) => Promise<boolean>, max: number): Promise<number>;
  log(entry: PrDescriptionGuardLogEntry): void;
  stderr(text: string): void;
}

/** Round 7: how many kept records one guard run re-posts (the hook's own time budget is small). */
export const GUARD_OUTBOX_DRAIN_PER_RUN = 20;

export { noFullDiffSurfaceInConfig, configObserveReason } from './trustJourney/prDescriptionGuardMode.js';

/** The whole CLI flow. Returns the exit code. Never throws. */
export async function runPrDescriptionGuard(io: PrDescriptionGuardIo): Promise<number> {
  let config: unknown;
  try {
    config = io.readConfig();
  } catch { // @silent-fallback-ok: unreadable config = switch off (spec §5: off unless enabled is exactly true)
    return 0; // An unreadable config means the switch is off.
  }
  if (!prDescriptionGuardEnabled(config)) return 0;

  let sha = '';
  try {
    const command = commandTextFromHookInput(await io.readStdin());
    sha = createHash('sha256').update(command).digest('hex');
    const configuredRepos = configuredPrDescriptionRepos(config);
    const remoteFor = (dir: string): string | null => {
      if (io.ghRepoEnv) return repoOfSpec(io.ghRepoEnv) || null;
      try {
        return pickCheckoutRemote(io.remotesForDir(dir), configuredRepos);
      } catch { // @silent-fallback-ok: unreadable remotes = repository unknown; the decision records it, never silent
        return null;
      }
    };
    const cwdRemote = io.cwdRemoteArg !== undefined ? (repoOfSpec(io.cwdRemoteArg) || null) : remoteFor(io.cwd);

    const raw = classifyPrDescriptionEdit(command, {
      cwdRemote,
      configuredRepos,
      cwd: io.cwd,
      remoteForDir: remoteFor,
      ...(io.homeDir ? { homeDir: io.homeDir } : {}),
      lookupIsPullRequest: (owner, repo, n) => {
        try {
          return io.lookupIsPullRequest(owner, repo, n);
        } catch { // @silent-fallback-ok: lookup failure is the explicit unknown verdict, allowed and recorded
          return 'unknown';
        }
      },
      resolveNodeRepo: (nodeId) => {
        try {
          return io.resolveNodeRepo(nodeId);
        } catch { // @silent-fallback-ok: lookup failure is the explicit unknown verdict, allowed and recorded
          return 'unknown';
        }
      },
    });
    if (raw.verdict === 'allow') return 0;

    let decision = raw;
    if (raw.verdict === 'refuse') {
      const repo = raw.repo as string;
      let readiness: PrDescriptionReadiness | null = null;
      try {
        readiness = await io.getReadiness(repo);
      } catch { // @silent-fallback-ok: unreadable readiness = not ready, which keeps a visible edit refused (fail closed)
        readiness = null;
      }
      if (!readiness) {
        io.log({ event: 'readiness-unreachable', repo, ...(raw.prNumber !== undefined ? { prNumber: raw.prNumber } : {}), commandSha256: sha });
        // Round 8, Cross-Store Coherence: an outage keeps observe only where the agent-wide config itself states it (no
        // full-diff surface, or an upgraded installation whose readiness was never provisioned), so every machine with the
        // same config gives the same answer. Observe that only the live server can know (a failed credential or
        // connector) is not derivable here: the guard falls to the ruled refusal and says why.
        // Round 10: an observe reason the server persisted for this repository (no governed route can complete) holds too.
        const derived = configObserveReason(config, repo);
        readiness = derived
          ? { ready: false, observe: true, reason: `observe mode from this agent's config (${derived === 'no-full-diff-surface' ? 'no full-diff surface' : derived === 'readiness-not-provisioned' ? 'readiness not provisioned yet' : 'the server last found that no governed route can complete here'}); the agent server could not be asked now` }
          : { ready: false, reason: 'the agent server could not be asked whether the route is ready, and this agent\'s config does not itself put the guard in observe mode, so the ruled refusal applies' };
      }
      decision = applyPrDescriptionReadiness(raw, readiness);
    }

    if (decision.verdict === 'refuse') {
      io.stderr(prDescriptionRefusalMessage(decision.reason));
      return 2;
    }

    // allow-recorded
    const body: RawEditRecordBody = {
      kind: decision.record ?? 'unverified-raw-edit',
      repo: decision.repo ?? 'unknown',
      ...(decision.prNumber !== undefined ? { prNumber: decision.prNumber } : {}),
      commandSha256: sha,
    };
    let recorded = false;
    try {
      recorded = await io.postRecord(body);
    } catch { // @silent-fallback-ok: unsent record is kept in the outbox and re-posted at the next contact
      recorded = false;
    }
    if (!recorded) {
      io.log({ event: 'record-not-delivered', repo: body.repo, ...(body.prNumber !== undefined ? { prNumber: body.prNumber } : {}), record: body.kind, commandSha256: sha });
      // Round 7: kept, and re-posted at the next contact, so the server's suspicion readback still reads this edit.
      try { io.outboxAdd?.(body); } catch { /* @silent-fallback-ok: best effort; the log line above remains */ }
    } else {
      try { await io.outboxDrain?.((b) => io.postRecord(b), GUARD_OUTBOX_DRAIN_PER_RUN); } catch { /* @silent-fallback-ok: the next run drains again */ }
    }
    return 0;
  } catch (err) { // @silent-fallback-ok: a helper fault must not block the shell; it allows and logs helper-error for the health check
    // A fault in the helper itself allows, and leaves a line for the health check.
    try {
      io.log({ event: 'helper-error', commandSha256: sha, detail: err instanceof Error ? err.name : 'error' });
    } catch { // @silent-fallback-ok: the log is best effort inside the fault path
      /* the log is best effort */
    }
    return 0;
  }
}

// ── The live implementation ──────────────────────────────────────────────────────────────────

function argValue(argv: readonly string[], name: string): string | undefined {
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i] as string;
    if (a === name) return argv[i + 1];
    if (a.startsWith(name + '=')) return a.slice(name.length + 1);
  }
  return undefined;
}

function readJson(file: string): unknown {
  return JSON.parse(fs.readFileSync(file, 'utf-8'));
}

/** The git config file for the checkout holding dir (a worktree's .git file points at the shared one). */
function gitConfigFor(dir: string): string | null {
  let current = path.resolve(dir);
  for (;;) {
    const dotGit = path.join(current, '.git');
    try {
      const stat = fs.statSync(dotGit);
      if (stat.isDirectory()) return path.join(dotGit, 'config');
      if (stat.isFile()) {
        const pointer = /^gitdir:\s*(.+?)\s*$/m.exec(fs.readFileSync(dotGit, 'utf-8'));
        if (!pointer) return null;
        const gitDir = path.resolve(current, pointer[1] as string);
        let common = gitDir;
        try {
          common = path.resolve(gitDir, fs.readFileSync(path.join(gitDir, 'commondir'), 'utf-8').trim());
        } catch { // @silent-fallback-ok: no commondir file means not a linked worktree
          /* not a linked worktree */
        }
        return path.join(common, 'config');
      }
    } catch { // @silent-fallback-ok: no .git here; keep walking up
      /* no .git here; keep walking up */
    }
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

function remotesForDirLive(dir: string): string[] {
  const config = gitConfigFor(dir);
  if (!config) return [];
  try {
    return githubRemotesFromGitConfig(fs.readFileSync(config, 'utf-8'));
  } catch { // @silent-fallback-ok: unreadable git config = no remotes; repository stays unknown and is recorded
    return [];
  }
}

/** When this helper process started; the lookups' derived budget counts from here. */
const HELPER_STARTED_AT = Date.now();

function ghApi(args: string[], cwd: string): { status: number | null; stdout: string; stderr: string } {
  const budget = guardLookupBudgetMs(Date.now() - HELPER_STARTED_AT);
  if (budget <= 0) return { status: null, stdout: '', stderr: '' }; // no time left: 'unknown', allowed and recorded
  // lint-allow-sync-spawn: short-lived hook helper process, never the server's event loop; bounded by the derived lookup budget.
  const done = spawnSync('gh', args, { cwd, encoding: 'utf-8', timeout: budget, stdio: ['ignore', 'pipe', 'pipe'] });
  return { status: done.error ? null : done.status, stdout: done.stdout ?? '', stderr: done.stderr ?? '' };
}

/** The same check the shell reader ran: gh api repos/o/r/pulls/n, within the derived lookup budget. */
export function lookupIsPullRequestLive(owner: string, repo: string, n: number, cwd: string): PrLookup {
  const number = String(n);
  const done = ghApi(['api', `repos/${owner}/${repo}/pulls/${number}`, '--jq', '.number'], cwd);
  const out = done.stdout + done.stderr;
  if (done.status === 0 && done.stdout.trim() === number) return 'pr';
  if (done.status !== null && done.status !== 0 && (out.includes('HTTP 404') || out.includes('Not Found'))) return 'issue';
  return 'unknown';
}

/** Which repository holds a pull request node id: owner/name, null when GitHub says it is not a pull request, 'unknown' otherwise. */
export function resolveNodeRepoLive(nodeId: string, cwd: string): string | null | 'unknown' {
  if (!/^[A-Za-z0-9_=-]{1,200}$/.test(nodeId)) return 'unknown';
  const query = 'query($id: ID!) { node(id: $id) { __typename ... on PullRequest { repository { nameWithOwner } } } }';
  const jq = 'if .data.node == null then "none" elif .data.node.__typename == "PullRequest" then .data.node.repository.nameWithOwner else "not-pr" end';
  const done = ghApi(['api', 'graphql', '-f', `query=${query}`, '-f', `id=${nodeId}`, '--jq', jq], cwd);
  if (done.status !== 0) return 'unknown';
  const answer = done.stdout.trim();
  if (answer === 'not-pr') return null;
  if (/^[^/\s]+\/[^/\s]+$/.test(answer)) return answer.toLowerCase();
  return 'unknown'; // "none" (not found, or not visible to this credential) proves nothing either way.
}

function serverBase(config: unknown, env: NodeJS.ProcessEnv): string | null {
  const port = typeof config === 'object' && config !== null ? (config as { port?: unknown }).port : undefined;
  if (typeof port === 'number' && Number.isInteger(port) && port > 0 && port < 65536) return `http://127.0.0.1:${port}`;
  const fromEnv = /^https?:\/\/(?:localhost|127\.0\.0\.1):([0-9]{1,5})\/?$/.exec(env.INSTAR_SERVER_URL ?? '');
  return fromEnv ? `http://127.0.0.1:${fromEnv[1]}` : null;
}

function bearer(config: unknown, env: NodeJS.ProcessEnv): string | null {
  if (env.INSTAR_AUTH_TOKEN) return env.INSTAR_AUTH_TOKEN;
  const token = typeof config === 'object' && config !== null ? (config as { authToken?: unknown }).authToken : undefined;
  return typeof token === 'string' && token ? token : null;
}

export function liveIo(argv: readonly string[], env: NodeJS.ProcessEnv): PrDescriptionGuardIo {
  const instarDir = argValue(argv, '--instar-dir') ?? path.join(env.CLAUDE_PROJECT_DIR || '.', '.instar');
  const cwd = process.cwd();
  let cachedConfig: unknown;
  let configRead = false;
  const readConfig = (): unknown => {
    if (!configRead) {
      cachedConfig = readJson(path.join(instarDir, 'config.json'));
      configRead = true;
    }
    return cachedConfig;
  };
  const headers = (): Record<string, string> => {
    const token = bearer(readConfig(), env);
    return token ? { Authorization: `Bearer ${token}` } : {};
  };
  const cwdRemoteArg = argValue(argv, '--cwd-remote');
  return {
    readStdin: async () => {
      const chunks: Buffer[] = [];
      for await (const chunk of process.stdin) chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer));
      return Buffer.concat(chunks).toString('utf-8');
    },
    readConfig,
    cwd,
    ...(cwdRemoteArg !== undefined ? { cwdRemoteArg } : {}),
    ...(env.GH_REPO ? { ghRepoEnv: env.GH_REPO } : {}),
    remotesForDir: remotesForDirLive,
    ...(env.HOME ? { homeDir: env.HOME } : {}),
    lookupIsPullRequest: (owner, repo, n) => lookupIsPullRequestLive(owner, repo, n, cwd),
    resolveNodeRepo: (nodeId) => resolveNodeRepoLive(nodeId, cwd),
    getReadiness: async (repo) => {
      const base = serverBase(readConfig(), env);
      if (!base) return null;
      try {
        const res = await fetch(`${base}/github/pr-description/guard-readiness?repo=${encodeURIComponent(repo)}`, {
          headers: headers(),
          signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
        });
        if (res.status !== 200) return null;
        const body = (await res.json()) as { ready?: unknown; reason?: unknown; observe?: unknown };
        if (typeof body !== 'object' || body === null || typeof body.ready !== 'boolean') return null;
        return { ready: body.ready === true, reason: typeof body.reason === 'string' ? body.reason : '', ...(body.observe === true ? { observe: true } : {}) };
      } catch { // @silent-fallback-ok: unreadable server answer = not ready (fail closed for a visible edit)
        return null;
      }
    },
    postRecord: async (record) => {
      const base = serverBase(readConfig(), env);
      if (!base) return false;
      try {
        const res = await fetch(`${base}/github/pr-description/raw-edit-record`, {
          method: 'POST',
          headers: { ...headers(), 'Content-Type': 'application/json' },
          body: JSON.stringify(record),
          signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
        });
        if (res.status !== 200) return false;
        const body = (await res.json()) as { recorded?: unknown };
        return typeof body === 'object' && body !== null && body.recorded === true;
      } catch { // @silent-fallback-ok: a failed post returns false, so the record goes to the outbox
        return false;
      }
    },
    outboxAdd: (body) => {
      const file = path.join(instarDir, PR_DESCRIPTION_GUARD_OUTBOX);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.appendFileSync(file, JSON.stringify(body) + '\n');
    },
    outboxDrain: async (post, max) => {
      const file = path.join(instarDir, PR_DESCRIPTION_GUARD_OUTBOX);
      let lines: string[];
      try { lines = fs.readFileSync(file, 'utf-8').split('\n').filter(Boolean); } catch { return 0; /* @silent-fallback-ok: no outbox file means nothing to drain */ }
      let sent = 0;
      const rest: string[] = [];
      for (const line of lines) {
        if (sent >= max) { rest.push(line); continue; }
        let body: RawEditRecordBody | null = null;
        try { body = JSON.parse(line) as RawEditRecordBody; } catch { continue; } // an unreadable line is dropped
        if (await post(body)) sent++; else { rest.push(line); }
      }
      fs.writeFileSync(file, rest.length ? rest.join('\n') + '\n' : '');
      return sent;
    },
    log: (entry) => {
      try {
        const file = path.join(instarDir, PR_DESCRIPTION_GUARD_LOG);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.appendFileSync(file, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n');
      } catch { // @silent-fallback-ok: the log is best effort
        /* the log is best effort */
      }
    },
    stderr: (text) => {
      process.stderr.write(text);
    },
  };
}

function isMain(): boolean {
  try {
    const entry = process.argv[1];
    return !!entry && fs.realpathSync(entry) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMain()) {
  // A hard ceiling under the shim's own 12 s limit: a hung helper allows rather than stalling the tool call.
  setTimeout(() => process.exit(0), GUARD_HELPER_CEILING_MS).unref();
  runPrDescriptionGuard(liveIo(process.argv.slice(2), process.env)).then(
    (code) => process.exit(code),
    () => process.exit(0),
  );
}
