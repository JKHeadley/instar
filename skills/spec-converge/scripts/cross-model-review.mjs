#!/usr/bin/env node
/**
 * cross-model-review.mjs — the thin script /spec-converge calls to run the
 * external (non-Claude) cross-model reviewer through the agent's own installed
 * codex CLI (Step B of the tiered development process,
 * docs/specs/codex-crossreview-stepB-spec.md).
 *
 * This is the REAL mechanism that replaces the never-built "/crossreview"
 * placeholder the skill prose referred to. It is a thin wrapper: all the
 * detection, prompt-assembly, provider invocation, and result parsing live in
 * the unit-tested `src/core/crossModelReviewer.ts` module (built to
 * `dist/core/crossModelReviewer.js`). This script only does the file I/O —
 * read the spec + referenced context docs from the repo and hand them to the
 * module — because codex runs read-only in an empty scratch dir with no repo
 * access, so context must be inlined before the spawn.
 *
 * Modes:
 *   --detect-only            Print detection JSON and exit (no spawn).
 *                            { available, frameworks: [...all available...],
 *                              framework?, model?, reason? } — the `frameworks`
 *                            array is the Piece-3 family-diverse collection;
 *                            the single-framework fields stay for back-compat.
 *                            With --state-dir <dir>, also records the
 *                            activation observation to the durable
 *                            framework-activation history (the standing-
 *                            framework baseline for the mandatory check).
 *   --hash-only              Print { hash } — sha256 of the spec's reviewable
 *                            body (frontmatter-stripped, CRLF-normalized) for
 *                            the skill's delta-gating. Requires --spec.
 *   (default)                Detect; if available, assemble the prompt + run
 *                            the review; print the ReviewerResult JSON. With
 *                            --family <id>, run through THAT framework
 *                            specifically (must be on the trusted first-party
 *                            allowlist — spec text is never sent to a custom/
 *                            base-URL endpoint; pi-cli is excluded by design).
 *
 * Usage:
 *   node skills/spec-converge/scripts/cross-model-review.mjs \
 *     --spec docs/specs/<slug>.md \
 *     [--context docs/foo.md --context docs/bar.md ...] \
 *     [--detect-only] [--state-dir .instar] \
 *     [--hash-only] \
 *     [--family codex-cli|gemini-cli] \
 *     [--timeout-ms 120000]
 *
 * Output: a single JSON object on stdout (machine-readable for the skill).
 *   On detect-only: the detection JSON above.
 *   On hash-only:   { hash }.
 *   On full run:    the ReviewerResult ({ status, framework?, model?, verdict?,
 *                   findings?, reason?, flag }).
 *
 * Exit codes:
 *   0 — ran successfully (INCLUDING the unavailable/degraded outcomes —
 *       those are valid disclosed states, never a failure of this script).
 *   1 — usage error or the spec/template/context file could not be read.
 *
 * NEVER blocks convergence: an unavailable or degraded result is printed and
 * exit 0. The skill reads `status` + `flag` to decide what to record.
 */

import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const REVIEWER_TEMPLATE_PATH = path.join(
  ROOT,
  'skills',
  'spec-converge',
  'templates',
  'reviewer-cross-model.md',
);

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

function parseArgs() {
  const args = process.argv.slice(2);
  const out = {
    spec: null,
    context: [],
    detectOnly: false,
    hashOnly: false,
    family: null,
    stateDir: null,
    timeoutMs: null,
    config: null,
    round: null,
  };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--spec') out.spec = args[++i];
    else if (a === '--context') out.context.push(args[++i]);
    else if (a === '--detect-only') out.detectOnly = true;
    else if (a === '--hash-only') out.hashOnly = true;
    else if (a === '--all') out.all = true;
    else if (a === '--record') out.record = true;
    else if (a === '--family') out.family = args[++i];
    else if (a === '--state-dir') out.stateDir = args[++i];
    else if (a === '--timeout-ms') out.timeoutMs = parseInt(args[++i], 10);
    else if (a === '--config') out.config = args[++i];
    else if (a === '--round') out.round = parseInt(args[++i], 10);
    else fail(`Unknown arg: ${a}`);
  }
  if (out.record && !out.all) fail('--record is accepted only together with --all');
  if (out.all && (out.detectOnly || out.hashOnly || args.includes('--family'))) fail('--all requires a full review without --family');
  if (!out.detectOnly && !out.spec) {
    fail(
      'Usage: cross-model-review.mjs --spec PATH [--context PATH ...] ' +
        '[--detect-only] [--hash-only] [--family ID | --all [--record]] [--state-dir DIR] ' +
        '[--timeout-ms N] [--config PATH] [--round N]',
    );
  }
  return out;
}

/**
 * MODULE resolution ladder (grok-build spec §8 round-9 — the SIXTH load-path-gap
 * instance, and the first on the MODULE load rather than the config read).
 *
 * The old single ROOT-relative import (`<ROOT>/dist/core/crossModelReviewer.js`)
 * is correct in a checkout/published package, where ROOT is the instar package
 * root. It is UNREACHABLE at the migrator's own delivery target: the installed
 * copy lives at `<agent home>/.claude/skills/spec-converge/scripts/`, so ROOT is
 * `<agent home>/.claude` — and `dist/` is structurally never installed there
 * (`.claude/` carries `skills/`, `scripts/`, `src/` only). Every installed copy
 * therefore exited 1 BEFORE any config resolution ran, which made the §11
 * migration-parity claim false at its delivery point.
 *
 * The fix mirrors §8's config ladder rather than shipping a duplicate build
 * artifact: resolve the module by first-hit-wins across the real execution
 * contexts, and surface the winner (`resolvedModulePath`) so a future dead
 * source is observable instead of silent.
 */
export function moduleCandidates(root = ROOT, scriptUrl = import.meta.url) {
  const ROOT = root; // shadowing on purpose: the tests pass a copied script's own root
  const rel = path.join('dist', 'core', 'crossModelReviewer.js');
  const out = [];
  const push = (p) => {
    if (p && !out.includes(p)) out.push(p);
  };
  // (1) checkout / published package: the skill ships inside the instar package,
  //     so the package's own dist sits beside `skills/` at ROOT.
  push(path.join(ROOT, rel));
  // (1b) a copy run from `<agent home>/skills/...` (SKILL.md's documented
  //      `node skills/spec-converge/...` from the agent home): ROOT IS the agent
  //      home, so its real install sits under ROOT, not one level up. Without
  //      these, an orphan `<agent home>/dist` was the only candidate that existed
  //      (review-helper-stale-module, the Studio gpt-5.5 failure).
  push(path.join(ROOT, '.instar', 'shadow-install', 'node_modules', 'instar', rel));
  push(path.join(ROOT, 'node_modules', 'instar', rel));
  // (2) installed-into-`.claude` copy: ROOT is `<agent home>/.claude`, which has
  //     no dist — resolve the agent's REAL instar install one level up.
  const home = path.resolve(ROOT, '..');
  push(path.join(home, '.instar', 'shadow-install', 'node_modules', 'instar', rel));
  push(path.join(home, 'node_modules', 'instar', rel));
  // (3) ordinary node resolution from this script upward (covers a global or
  //     hoisted install neither of the above named).
  try {
    push(createRequire(scriptUrl).resolve('instar/dist/core/crossModelReviewer.js'));
  } catch {
    /* not resolvable from here — the explicit candidates above still apply */
  }
  return out;
}

/**
 * Is this built reviewer module safe to load? (review-helper-stale-module)
 *
 * The ladder used to take the FIRST candidate that existed. On the Studio that
 * was an untracked `dist/` left in the agent's home folder from an old build:
 * no instar package beside it, a model table that still named gpt-5.5, which
 * the ChatGPT account now refuses. Every review through it degraded.
 *
 * A candidate is passed over (never deleted, never loaded) when:
 *   - `orphan-build`: the folder two levels above `dist/` has no package.json
 *     naming `instar`, so nothing says what version the build is; or
 *   - `stale-build`: the folder is a checkout (it has `src/`) and one of the
 *     reviewer's source files is newer than its built copy, so the build
 *     predates the source (for example a pull without a rebuild).
 * Pure apart from the injected file reads; exported for the unit tests.
 */
const FRESHNESS_PAIRS = [
  ['src/core/crossModelReviewer.ts', 'dist/core/crossModelReviewer.js'],
  ['src/providers/adapters/openai-codex/models.ts', 'dist/providers/adapters/openai-codex/models.js'],
];

export function assessModuleCandidate(modPath, io = fs) {
  if (!io.existsSync(modPath)) return { path: modPath, usable: false, reason: 'missing' };
  const pkgRoot = path.resolve(path.dirname(modPath), '..', '..');
  let name = null;
  try {
    name = JSON.parse(io.readFileSync(path.join(pkgRoot, 'package.json'), 'utf-8')).name ?? null;
  } catch {
    name = null; // unreadable or absent package.json: treated as an orphan build below
  }
  if (name !== 'instar') return { path: modPath, usable: false, reason: 'orphan-build' };
  for (const [src, built] of FRESHNESS_PAIRS) {
    const srcPath = path.join(pkgRoot, src);
    if (!io.existsSync(srcPath)) continue; // a published package ships no src: nothing to compare
    const builtPath = path.join(pkgRoot, built);
    if (!io.existsSync(builtPath)) return { path: modPath, usable: false, reason: 'stale-build', detail: `${built} missing` };
    if (io.statSync(srcPath).mtimeMs > io.statSync(builtPath).mtimeMs) {
      return { path: modPath, usable: false, reason: 'stale-build', detail: `${src} is newer than ${built}` };
    }
  }
  return { path: modPath, usable: true };
}

/**
 * First usable candidate wins. When none is usable but one exists, the first
 * existing one is still loaded (the review never blocks) and `moduleStale`
 * says so. Every candidate passed over is listed with its reason.
 */
export function selectReviewerModule(candidates, io = fs) {
  const assessed = candidates.map((p) => assessModuleCandidate(p, io));
  const skipped = assessed
    .filter((a) => !a.usable && a.reason !== 'missing')
    .map((a) => ({ path: a.path, reason: a.reason, ...(a.detail ? { detail: a.detail } : {}) }));
  const usable = assessed.find((a) => a.usable);
  if (usable) return { hit: usable.path, skipped, moduleStale: false };
  const existing = assessed.find((a) => a.reason !== 'missing');
  return { hit: existing ? existing.path : null, skipped, moduleStale: Boolean(existing) };
}

async function loadModule() {
  const tried = moduleCandidates();
  const { hit, skipped, moduleStale } = selectReviewerModule(tried);
  if (!hit) {
    fail(
      'crossModelReviewer module not found. In an instar checkout run `pnpm build` ' +
        '(or `npm run build`) first; in an installed agent home the module comes from ' +
        'the instar package. Tried:\n  ' +
        tried.join('\n  '),
    );
  }
  const mod = await import(pathToFileURL(hit).href);
  return { mod, resolvedModulePath: hit, moduleSkipped: skipped, moduleStale };
}

/**
 * Resolve a `--spec` / `--context` path — CWD-FIRST, ROOT as fallback
 * (round-10 integration: the SEVENTH load-path-gap instance, and the same
 * class as the module load one layer over).
 *
 * `path.resolve(ROOT, rel)` alone is correct only in a checkout. For the
 * INSTALLED copy, ROOT is `<agent home>/.claude`, a tree that structurally has
 * no `docs/` — so the documented relative invocation
 * (`--spec docs/specs/foo.md`, run from the repo) exited 1 with "File not
 * found" at the migrator's own delivery target, defeating BOTH consumers the
 * wrapper exists for: the `--hash-only` delta-gate and the review run itself.
 * An absolute path masked it, which is why round 9's live check missed this.
 *
 * CWD first is the right precedence: the caller names a path relative to the
 * repo they are reviewing, which is the process's cwd — never relative to
 * wherever the script happens to be installed.
 */
function resolveRepoFile(rel) {
  if (path.isAbsolute(rel)) return fs.existsSync(rel) ? rel : null;
  for (const base of [process.cwd(), ROOT]) {
    const abs = path.resolve(base, rel);
    if (fs.existsSync(abs)) return abs;
  }
  return null;
}

function readRepoFile(rel) {
  const abs = resolveRepoFile(rel);
  if (!abs) {
    fail(
      `File not found: ${rel} (tried cwd ${process.cwd()} then script root ${ROOT})`,
    );
  }
  return fs.readFileSync(abs, 'utf-8');
}

/**
 * Read the minimal reviewer config the module needs (REVIEWER-DOOR-REWIRING
 * §1.5): the developmentAgent gate flag + the `specConverge.reviewers` block, so
 * the Anthropic clean-door family resolves live-on-dev / dark-fleet. Best-effort:
 * a missing/unparseable `.instar/config.json` ⇒ `{}` ⇒ fleet-dark (byte-identical
 * `[codex, gemini]`). `.instar/config.json` is machine-local (no config
 * replication in instar) — enabling the family is a per-machine edit.
 */
/**
 * Resolve the agent's REAL `.instar/config.json` (grok-build spec §8 round-8 —
 * the FIFTH load-path-gap instance: the old ROOT-relative read pointed at a
 * location that exists in NO real execution context — worktrees carry no
 * config.json, the dev checkout carries none, and the installed `.claude`
 * skill copy's ROOT resolves to `<root>/.claude` where `.instar/` structurally
 * never exists; the agent's real config lives at the AGENT HOME, above all of
 * those). Resolution order, first hit wins:
 *   1. explicit `--config <path>` flag
 *   2. `INSTAR_CONFIG_PATH` env
 *   3. cwd walk-up: nearest `<dir>/.instar/config.json` from cwd to fs root
 *      (a worktree/dev checkout under the agent home lands on the agent's
 *      real config; a checkout carrying its own config.json wins closer-first)
 *   4. legacy ROOT-relative (kept last for any caller that relied on it)
 * Returns { path: string|null } — null means none-found (fleet-dark, {}).
 */
/**
 * AUTHORSHIP GUARD (round-9 security): a candidate `.instar/config.json`
 * that is GIT-TRACKED by its surrounding checkout is repo-authored bytes —
 * a branch under review could commit one and open the reviewer door (and
 * the developmentAgent gate) with content, not an operator act. Such a
 * candidate is SKIPPED with one loud line and the walk-up continues. An
 * UNTRACKED/ignored config inside a git repo is operator/agent-authored
 * local state and stays valid (an agent HOME can itself be a git repo —
 * a blanket skip-checkouts rule would over-block it). If the trackedness
 * check itself fails (no git binary, git error), the candidate is skipped
 * — the safe direction is dark, and the explicit `--config` /
 * `INSTAR_CONFIG_PATH` rungs (same-principal) bypass this guard entirely.
 */
function isRepoAuthoredConfig(candidate) {
  const repoDir = path.dirname(path.dirname(candidate)); // <dir>/.instar/config.json → <dir>
  // Cheap pre-check: outside any checkout (`.git` file or dir absent up the
  // tree from the candidate's dir) there is nothing to guard. `git -C`
  // handles worktrees (where .git is a file) natively below.
  let probe = repoDir;
  let inRepo = false;
  for (;;) {
    if (fs.existsSync(path.join(probe, '.git'))) { inRepo = true; break; }
    const parent = path.dirname(probe);
    if (parent === probe) break;
    probe = parent;
  }
  if (!inRepo) return false;
  try {
    const out = execFileSync(
      'git',
      ['-C', repoDir, 'ls-files', '--', '.instar/config.json'],
      { encoding: 'utf-8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] },
    );
    return out.trim().length > 0; // tracked ⇒ repo-authored ⇒ refuse
  } catch {
    return true; // unverifiable authorship ⇒ refuse the candidate (dark-safe)
  }
}

function acceptCandidate(candidate) {
  if (!isRepoAuthoredConfig(candidate)) return true;
  console.error(
    `[cross-model-review] checkout-local config ignored (git-tracked = repo-authored, ` +
      `not an operator act): ${candidate} — operator config must live outside the ` +
      `checkout; use --config/INSTAR_CONFIG_PATH to point into one deliberately`,
  );
  return false;
}

function resolveReviewerConfigPath(explicitPath) {
  if (explicitPath) return { path: explicitPath };
  if (process.env.INSTAR_CONFIG_PATH) return { path: process.env.INSTAR_CONFIG_PATH };
  let dir = process.cwd();
  for (;;) {
    const candidate = path.join(dir, '.instar', 'config.json');
    if (fs.existsSync(candidate) && acceptCandidate(candidate)) return { path: candidate };
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  // The legacy package-root fallback is only coherent for callers operating
  // inside that package tree. Without this boundary, invoking the checkout's
  // script from an unrelated repo can silently inherit the checkout owner's
  // agent config, defeating both isolation and the authorship guard above.
  const cwdRelativeToRoot = path.relative(ROOT, process.cwd());
  const cwdIsInsideRoot =
    cwdRelativeToRoot === '' ||
    (!cwdRelativeToRoot.startsWith(`..${path.sep}`) && cwdRelativeToRoot !== '..' && !path.isAbsolute(cwdRelativeToRoot));
  const legacy = path.join(ROOT, '.instar', 'config.json');
  if (cwdIsInsideRoot && fs.existsSync(legacy) && acceptCandidate(legacy)) return { path: legacy };
  return { path: null };
}

export function loadReviewerConfig(explicitPath) {
  const resolved = resolveReviewerConfigPath(explicitPath);
  try {
    if (!resolved.path || !fs.existsSync(resolved.path)) {
      return { config: {}, resolvedConfigPath: null };
    }
    const cfg = JSON.parse(fs.readFileSync(resolved.path, 'utf-8'));
    const out = {};
    if (cfg.sessions?.frameworkDefaultModels) out.sessions = { frameworkDefaultModels: cfg.sessions.frameworkDefaultModels };
    if (typeof cfg.developmentAgent === 'boolean') out.developmentAgent = cfg.developmentAgent;
    // gemini-payg §2: the local server port, for the loopback gemini-api door probe.
    if (Number.isInteger(cfg.port) && cfg.port > 0) out.port = cfg.port;
    // Routine Sol placement is opt-in; disabled reviews retain their independent path.
    if (cfg.subscriptionPool?.routineCodexPlacement) out.subscriptionPool = { routineCodexPlacement: cfg.subscriptionPool.routineCodexPlacement };
    if (cfg.specConverge && typeof cfg.specConverge === 'object') out.specConverge = cfg.specConverge;
    // The operator's host spawn-cap slot wait: only the server applies it at boot, so a
    // standalone review run must carry it or the review budget would replace it (CMT-5202).
    const acquireMs = cfg.intelligence?.spawnCap?.acquireMs;
    if (typeof acquireMs === 'number' && Number.isFinite(acquireMs) && acquireMs >= 0) {
      out.intelligence = { spawnCap: { acquireMs } };
    }
    // grok-build reviewer dark-ship gate (grok-build spec §8 round-7): the
    // enabledFrameworks opt-in must reach detection through THIS loader —
    // without it the gate is a dead switch that refuses forever.
    if (Array.isArray(cfg.enabledFrameworks)) out.enabledFrameworks = cfg.enabledFrameworks;
    // §2.1 rung 2 must reach the LIVE lane too (round-12): the persisted
    // `sessions.frameworkBinaryPaths['grok-build']` relocates every other lane,
    // and the reviewer used to resolve independently — so a configured install
    // plus a stale conventional one meant the reviewer spawned a different
    // binary than the rest of instar.
    const configuredGrok = cfg?.sessions?.frameworkBinaryPaths?.['grok-build'];
    if (typeof configuredGrok === 'string' && configuredGrok) out.grokConfiguredPath = configuredGrok;
    // antigravity-cli review door (antigravity-ai-pro-lane §4.1): the agent id names the
    // signed-in home; the configured binary path and the model ladder reach detection too.
    if (typeof cfg.projectName === 'string' && cfg.projectName) out.agentId = cfg.projectName;
    const configuredAgy = cfg?.sessions?.frameworkBinaryPaths?.['antigravity-cli'] ?? cfg?.antigravityCliPath;
    if (typeof configuredAgy === 'string' && configuredAgy) out.agyConfiguredPath = configuredAgy;
    if (cfg.antigravity && typeof cfg.antigravity === 'object' && Array.isArray(cfg.antigravity.reviewerModels)) {
      out.antigravity = { reviewerModels: cfg.antigravity.reviewerModels };
    }
    return { config: out, resolvedConfigPath: resolved.path };
  } catch {
    return { config: {}, resolvedConfigPath: resolved.path };
  }
}

/**
 * Ask THIS machine's agent server about the metered gemini-api review door
 * (gemini-payg-metered-lane §2). Best-effort and loopback-only: any failure means
 * "not configured", which keeps today's behaviour. Never prints the token.
 */
async function fetchGeminiApiDoor(reviewerConfig, resolvedConfigPath) {
  // Is the door configured on THIS machine (the holder holds a go-live record)? Read the
  // caps record directly, so a missing token or a slow server can never quietly re-enable
  // the gemini CLI where the API door replaced it (§2 "never a CLI fallback").
  let configuredLocally = false;
  try {
    if (resolvedConfigPath) {
      const caps = JSON.parse(fs.readFileSync(path.join(path.dirname(resolvedConfigPath), 'state', 'routing-spend-caps.json'), 'utf-8'));
      configuredLocally = !!caps?.goLive?.['gemini-api'];
    }
  } catch { configuredLocally = false; }
  // A non-holder (standby) holds no caps record; the designation it heard from the
  // holder's echo marks the door configured here too.
  try {
    if (!configuredLocally && resolvedConfigPath) {
      const seen = JSON.parse(fs.readFileSync(path.join(path.dirname(resolvedConfigPath), 'state', 'gemini-payg-seen-designation.json'), 'utf-8'));
      configuredLocally = typeof seen?.machineId === 'string';
    }
  } catch { /* nothing heard: not configured on this machine */ }
  const closed = { configured: true, ready: false, reason: 'door-probe-failed' };
  const port = Number(reviewerConfig?.port);
  const token = process.env.INSTAR_AUTH_TOKEN;
  if (!Number.isInteger(port) || port <= 0 || !token) return configuredLocally ? closed : undefined;
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    const res = await fetch(`${baseUrl}/intelligence/gemini/status`, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(3000),
    });
    if (res.status === 404) return configuredLocally ? closed : undefined; // a server without the lane
    if (!res.ok) return configuredLocally ? closed : { configured: false, ready: false, reason: `status-${res.status}` };
    const body = await res.json();
    return { configured: body?.configured === true || configuredLocally, ready: body?.ready === true, reason: typeof body?.reason === 'string' ? body.reason : undefined, baseUrl };
  } catch {
    return configuredLocally ? closed : undefined;
  }
}

/** The agent's state dir: --state-dir, else the .instar folder holding the resolved config. */
function resolveStateDir(explicit, resolvedConfigPath) {
  if (explicit) return path.resolve(explicit);
  if (resolvedConfigPath) return path.dirname(path.resolve(resolvedConfigPath));
  return null;
}

/**
 * The token to report with: the session's own INSTAR_AUTH_TOKEN. Only when the
 * variable is not set at all is the agent's token read through secret-get.mjs.
 * A variable that is set but empty marks a session started without authority:
 * the run stops before a reviewer is called.
 */
function resolveReportToken(stateDir) {
  if (Object.prototype.hasOwnProperty.call(process.env, 'INSTAR_AUTH_TOKEN')) {
    const t = process.env.INSTAR_AUTH_TOKEN ?? '';
    if (!t) fail("This session was started without the agent's authority (INSTAR_AUTH_TOKEN is empty), so it cannot record a review. Hand the review to an ordinary session.");
    return t;
  }
  const getter = path.join(stateDir, 'scripts', 'secret-get.mjs');
  let out = '';
  try {
    const read = spawnSync(process.execPath, [getter, 'authToken', '--pipe-fd3'], { encoding: 'utf-8', timeout: 10_000, stdio: ['ignore', 'ignore', 'ignore', 'pipe'], cwd: path.dirname(stateDir) });
    out = read.status === 0 && !read.error ? String(read.output?.[3] ?? '').trim() : '';
  } catch {
    out = '';
  }
  // The agent's documented lookup (CLAUDE.md "API Authentication"): secret-get
  // first, then a plain token in .instar/config.json (a placeholder object once
  // secrets moved to the vault is not a token).
  if (!out) {
    try {
      const v = JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf-8')).authToken;
      if (typeof v === 'string') out = v.trim();
    } catch { /* reported below */ }
  }
  if (!out) fail('Could not read the agent token (secret-get and the agent config gave nothing).');
  return out;
}
function serverUrl(stateDir) {
  if (process.env.INSTAR_SERVER_URL) return process.env.INSTAR_SERVER_URL.replace(/\/$/, '');
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf-8'));
    if (Number.isFinite(cfg.port)) return `http://localhost:${cfg.port}`;
  } catch { /* fall through to the error below */ }
  fail('No server address: INSTAR_SERVER_URL is not set and the agent config has no port.');
}

async function postReport(url, token, report) {
  try {
    const res = await fetch(`${url}/design/review/runs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(report.sessionId ? { 'X-Instar-Session-Id': report.sessionId } : {}),
      },
      body: JSON.stringify(report),
      signal: AbortSignal.timeout(30_000),
    });
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    if (res.status >= 500) return { kind: 'unreachable', status: res.status, body };
    return { kind: 'answered', status: res.status, body };
  } catch {
    return { kind: 'unreachable' };
  }
}

async function runAllMode({ mod, resolvedModulePath, resolvedConfigPath, reviewerConfig, spec, context, timeoutMs, record, stateDir }) {
  const coreDir = path.dirname(resolvedModulePath);
  const runMod = await import(pathToFileURL(path.join(coreDir, 'designReviewRun.js')).href);
  const recMod = await import(pathToFileURL(path.join(coreDir, 'designReviewRecord.js')).href);
  const specAbs = resolveRepoFile(spec);
  if (!specAbs) fail(`File not found: ${spec}`);
  const realSpec = fs.realpathSync(specAbs);
  const specMarkdown = fs.readFileSync(realSpec, 'utf-8');
  const agentStateDir = resolveStateDir(stateDir, resolvedConfigPath);

  // Authority is settled before anything is sent anywhere.
  let token = null;
  let url = null;
  const sessionId = process.env.INSTAR_SESSION_ID;
  const framework = process.env.INSTAR_FRAMEWORK;
  const canRecord = record && sessionId && framework;
  if (canRecord) {
    const dir = agentStateDir ?? path.join(process.env.INSTAR_AGENT_HOME || process.cwd(), '.instar');
    token = resolveReportToken(dir);
    url = serverUrl(dir);
  }
  const reviewerHome = framework === 'codex-cli'
    ? path.resolve(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'))
    : framework === 'claude-code' ? path.resolve(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude')) : undefined;
  const reviewerTemplate = fs.readFileSync(REVIEWER_TEMPLATE_PATH, 'utf-8');
  const contextDocs = context.map((rel) => ({ path: rel, content: readRepoFile(rel) }));
  const assembled = mod.assembleReviewerPrompt({ reviewerTemplate, specMarkdown, specPath: spec, context: contextDocs });
  const outcome = await runMod.runRecordedDesignReview({
    framework, assembled,
    config: { ...reviewerConfig, recordingCodexHome: canRecord && framework === 'codex-cli' ? reviewerHome : undefined },
    detectInputs: { ...reviewerConfig, geminiApiDoor: await fetchGeminiApiDoor(reviewerConfig, resolvedConfigPath) },
    ...(Number.isFinite(timeoutMs) ? { timeoutMs } : {}),
  });
  const { runId, passes, answers } = outcome;
  const fingerprint = recMod.designFingerprint(specMarkdown);
  if (outcome.differentLogin) {
    console.error('Review not recorded because the reviewer would use a different login.');
    process.exitCode = 1;
  }
  const r = canRecord && !outcome.differentLogin ? await postReport(url, token, { runId, path: realSpec, fingerprint, sessionId, framework, reviewerHome, passes }) : null;
  if (record && !canRecord) console.error('Review not recorded because the session ID or framework is missing.');
  if (r?.kind === 'unreachable') console.error('Review not recorded because the server is unavailable.');
  const refused = r?.kind === 'answered' && r.status !== 201 && r.status !== 200;
  if (refused) console.error('Review not recorded because the server refused it (' + (r.body?.error ?? r.status) + ').');
  process.stdout.write(JSON.stringify({ recorded: false, ...r?.body, passes, answers }) + '\n');
  if (refused) process.exitCode = 1;
}

async function main() {
  const { spec, context, detectOnly, hashOnly, family, stateDir, timeoutMs, config, round, all, record } = parseArgs();
  const { mod, resolvedModulePath, moduleSkipped, moduleStale } = await loadModule();
  // Which built module served this run, and which were passed over, on EVERY
  // output (not only --detect-only): a stale copy must be visible in the
  // review result itself, where the Studio failure was first seen.
  const moduleReport = {
    resolvedModulePath,
    ...(moduleSkipped.length ? { moduleSkipped } : {}),
    ...(moduleStale ? { moduleStale: true } : {}),
  };
  // Config-gate the Anthropic clean-door family (§1.5). Absent config ⇒ fleet-dark.
  const { config: reviewerConfig, resolvedConfigPath } = loadReviewerConfig(config);

  if (all) return runAllMode({ mod, resolvedModulePath, resolvedConfigPath, reviewerConfig, spec, context, timeoutMs, record, stateDir });

  // ── --hash-only: the delta-gating hash of the spec's reviewable body ──
  if (hashOnly) {
    if (!spec) fail('--hash-only requires --spec PATH');
    const specMarkdown = readRepoFile(spec);
    process.stdout.write(JSON.stringify({ hash: mod.hashSpecReviewableBody(specMarkdown) }) + '\n');
    process.exit(0);
  }

  // ── --detect-only: report ALL available families (Piece 3) ──
  const geminiApiDoor = await fetchGeminiApiDoor(reviewerConfig, resolvedConfigPath);
  if (detectOnly) {
    const detectInputs = {
      ...(geminiApiDoor ? { geminiApiDoor } : {}),
      ...(Array.isArray(reviewerConfig.enabledFrameworks)
        ? { enabledFrameworks: reviewerConfig.enabledFrameworks }
        : {}),
      ...(reviewerConfig.grokConfiguredPath
        ? { grokConfiguredPath: reviewerConfig.grokConfiguredPath }
        : {}),
      ...(reviewerConfig.agentId ? { agentId: reviewerConfig.agentId } : {}),
      ...(reviewerConfig.agyConfiguredPath ? { agyConfiguredPath: reviewerConfig.agyConfiguredPath } : {}),
    };
    const all = mod.detectAllCrossModelReviewers(detectInputs, reviewerConfig);
    // Back-compat: keep the old single-framework fields (first-match shape).
    const first = mod.detectCrossModelReviewer(detectInputs, reviewerConfig);
    // Per-family REFUSAL reasons (round-8): 'grok-not-enabled' vs
    // 'grok-binary-missing' is the difference between "config never reached
    // detection" (the dead-switch signature) and an honest availability gap.
    const inactive = [];
    for (const entry of mod.resolveActiveReviewerFrameworks(reviewerConfig, geminiApiDoor ? { geminiApiDoor } : undefined)) {
      const d = entry.detect(detectInputs);
      if (!d.available) inactive.push({ framework: entry.id, reason: d.reason ?? 'unknown' });
    }
    const report = {
      available: all.length > 0,
      frameworks: all,
      inactive,
      // Surface WHERE config came from (round-8: a mis-resolution must be
      // visible instead of silently reading {} — the dead-switch signature).
      resolvedConfigPath: resolvedConfigPath ?? 'none-found',
      // Same reason, for the MODULE carrier (round-9): which of the ladder's
      // candidates actually served the built reviewer module.
      ...moduleReport,
      ...(first.framework ? { framework: first.framework } : {}),
      ...(first.model ? { model: first.model } : {}),
      ...(first.reason ? { reason: first.reason } : {}),
    };
    // Record the activation observation into the durable standing-framework
    // baseline when a state dir was provided. A record failure is surfaced in
    // the JSON (fail-loud), never silently swallowed — a missing baseline
    // would quietly weaken the externals-mandatory check. Iterate the ACTIVE
    // set so a config-disabled claude family is not recorded as present.
    if (stateDir) {
      const frameworks = {};
      for (const entry of mod.resolveActiveReviewerFrameworks(reviewerConfig, geminiApiDoor ? { geminiApiDoor } : undefined)) {
        frameworks[entry.id] = all.some((d) => d.framework === entry.id);
      }
      try {
        mod.recordFrameworkActivationObservation(stateDir, { frameworks });
        report.activationRecorded = true;
      } catch (err) {
        report.activationRecorded = false;
        report.activationRecordError =
          err instanceof Error ? err.message.slice(0, 200) : String(err);
      }
    }
    process.stdout.write(JSON.stringify(report) + '\n');
    process.exit(0);
  }

  // ── full run ──
  // --family: run through ONE specific framework. Allowlist-gated — the full
  // spec text is never sent to a custom/base-URL endpoint (pi-cli excluded).
  let familyEntry = null;
  if (family) {
    if (!mod.isTrustedReviewerFramework(family)) {
      process.stdout.write(
        JSON.stringify({
          status: 'unavailable',
          reason: 'untrusted-framework',
          flag: 'cross-model-review: unavailable',
        }) + '\n',
      );
      process.exit(0);
    }
    // Config gate (§1.5): a trusted-but-disabled family (the claude clean-door
    // family on the fleet) is refused here — trusted-egress ≠ enabled.
    const active = mod.resolveActiveReviewerFrameworks(reviewerConfig, geminiApiDoor ? { geminiApiDoor } : undefined);
    familyEntry = active.find((f) => f.id === family) ?? null;
    if (!familyEntry) {
      process.stdout.write(
        JSON.stringify({
          status: 'unavailable',
          reason: 'no-supported-framework',
          flag: 'cross-model-review: unavailable',
        }) + '\n',
      );
      process.exit(0);
    }
  }

  const familyDetectInputs = {
    ...(geminiApiDoor ? { geminiApiDoor } : {}),
    ...(Array.isArray(reviewerConfig.enabledFrameworks)
      ? { enabledFrameworks: reviewerConfig.enabledFrameworks }
      : {}),
    ...(reviewerConfig.grokConfiguredPath
      ? { grokConfiguredPath: reviewerConfig.grokConfiguredPath }
      : {}),
    ...(reviewerConfig.agentId ? { agentId: reviewerConfig.agentId } : {}),
    ...(reviewerConfig.agyConfiguredPath ? { agyConfiguredPath: reviewerConfig.agyConfiguredPath } : {}),
  };
  const detection = familyEntry
    ? familyEntry.detect(familyDetectInputs)
    : mod.detectCrossModelReviewer(familyDetectInputs, reviewerConfig);

  // Unavailable → print the unavailable flag, exit 0. Never block.
  if (!detection.available) {
    const flag = mod.buildCrossModelFlag('unavailable', detection.reason);
    process.stdout.write(
      JSON.stringify({ status: 'unavailable', reason: detection.reason, flag: flag.flag }) + '\n',
    );
    process.exit(0);
  }

  // Available → assemble the prompt from disk + run the review.
  const reviewerTemplate = fs.readFileSync(REVIEWER_TEMPLATE_PATH, 'utf-8');
  const specMarkdown = readRepoFile(spec);
  const contextDocs = context.map((rel) => ({ path: rel, content: readRepoFile(rel) }));

  const assembled = mod.assembleReviewerPrompt({
    reviewerTemplate,
    specMarkdown,
    specPath: spec,
    context: contextDocs,
  });

  // BOTH paths go through `runCrossModelReview` (independent review 2026-08-22,
  // finding C1). This branch used to call `familyEntry.review(...)` DIRECTLY,
  // which skipped the load-bearing context refusal that lives inside
  // `runCrossModelReview` — and since SKILL.md instructs `--family` on every
  // call, the refusal was absent from the only path in use. `ReviewerInvokeArgs`
  // carries just `promptText`, so this path could not have refused even in
  // principle: the omission signal never reached it.
  // gemini-api E1 binding (§2): the local server re-validates the path, the hash and the
  // payload, and books one pass per (spec hash, round). Other families ignore it.
  const specBinding = {
    specPath: path.resolve(spec),
    specSha256: crypto.createHash('sha256').update(fs.readFileSync(path.resolve(spec))).digest('hex'),
    round: Number.isInteger(round) && round > 0 ? round : 1,
    runNonce: crypto.randomBytes(12).toString('hex'),
  };
  const result = familyEntry
    ? await mod.runCrossModelReview({
        assembled,
        specBinding,
        detectInputs: familyDetectInputs,
        family: familyEntry.id,
        detectionOverride: detection,
        config: reviewerConfig,
        // Per-family timeout (REVIEWER-DOOR-REWIRING §3.2 / D6): an explicit
        // `--timeout-ms` wins; otherwise `runCrossModelReview` resolves this
        // family's budget from the `specConverge.reviewers.timeoutMs` knob.
        ...(Number.isFinite(timeoutMs) ? { timeoutMs } : {}),
      })
    : await mod.runCrossModelReview({
        assembled,
        specBinding,
        config: reviewerConfig,
        // Third detect flow (security round-8): the back-compat default path
        // must carry the same inputs as detect-all and per-family.
        ...(Array.isArray(reviewerConfig.enabledFrameworks) || geminiApiDoor
          ? {
              detectInputs: {
                ...(Array.isArray(reviewerConfig.enabledFrameworks) ? { enabledFrameworks: reviewerConfig.enabledFrameworks } : {}),
                ...(geminiApiDoor ? { geminiApiDoor } : {}),
                ...(reviewerConfig.agentId ? { agentId: reviewerConfig.agentId } : {}),
                ...(reviewerConfig.agyConfiguredPath ? { agyConfiguredPath: reviewerConfig.agyConfiguredPath } : {}),
              },
            }
          : {}),
        ...(Number.isFinite(timeoutMs) ? { timeoutMs } : {}),
      });

  // Surface truncation in the emitted result so the skill/report can note it.
  process.stdout.write(JSON.stringify({ ...result, promptTruncated: assembled.truncated, ...moduleReport }) + '\n');
  process.exit(0);
}

// Run only when executed as a script; the unit tests import the selectors above.
const invokedDirectly = (() => {
  try {
    return fs.realpathSync(process.argv[1] ?? '') === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return true; // cannot tell (argv path unreadable): keep the old always-run behaviour
  }
})();

if (invokedDirectly) main().catch((err) => {
  // Even an unexpected crash must not block convergence: emit a degraded
  // result and exit 0 so the skill folds in internal-only + records degraded.
  const reason = err instanceof Error ? err.message.slice(0, 200) : String(err);
  process.stdout.write(
    JSON.stringify({
      status: 'degraded',
      reason: `driver-error: ${reason}`,
      flag: `cross-model-review: codex-cli (degraded: driver-error)`,
    }) + '\n',
  );
  process.exit(0);
});
