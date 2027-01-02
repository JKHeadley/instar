// safe-git-allow: this file is the single funnel point for destructive git invocations.
/**
 * SafeGitExecutor — the single funnel for destructive git invocations.
 *
 * Background: PR #96 (DESTRUCTIVE-TOOL-TARGET-GUARDS-SPEC) added
 * `assertNotInstarSourceTree` to the constructors of `GitSyncManager`,
 * `BranchManager`, and `HandoffManager`. Five days later, Incident B recurred
 * because test fixtures invoked `execFileSync('git', ['add', '-A'], { cwd })`
 * directly — bypassing the manager constructors entirely.
 *
 * This module is the funnel layer described in
 * `docs/specs/COMPREHENSIVE-DESTRUCTIVE-TOOL-CONTAINMENT-SPEC.md`. Every
 * destructive git invocation in the codebase routes through one of three
 * methods on this class, each of which calls `assertNotInstarSourceTree`
 * BEFORE spawning git. Read-only verbs may go through `readSync`, which
 * also runs the assertion (defense-in-depth against repo-local aliases).
 *
 * Constraints enforced:
 *   - Every directory the subprocess could mutate is canonicalized via
 *     `realpathSync` and passed through `assertNotInstarSourceTree`. This
 *     covers `opts.cwd`, the `-C <dir>` target, and the path values in
 *     `--git-dir=<path>`, `--work-tree=<path>`. Any one being the instar
 *     source causes the call to throw before subprocess spawn.
 *   - Caller-supplied env has the git-redirection denylist stripped:
 *     GIT_DIR, GIT_WORK_TREE, GIT_INDEX_FILE, GIT_OBJECT_DIRECTORY,
 *     GIT_COMMON_DIR, GIT_NAMESPACE, GIT_CONFIG*, GIT_CEILING_DIRECTORIES,
 *     GIT_DISCOVERY_ACROSS_FILESYSTEM.
 *   - GIT_CONFIG_GLOBAL=/dev/null + GIT_CONFIG_SYSTEM=/dev/null +
 *     GIT_CONFIG_NOSYSTEM=1 are injected unconditionally. This disables
 *     user-level and system-level git config (including aliases that could
 *     rebind a "read-only" verb to a destructive command).
 *   - A JSON line is appended to .instar/audit/destructive-ops.jsonl per
 *     call (fail-soft on log write failure).
 */

import { blockingStart, blockingEnd, gitKind } from './BlockingIntervalLog.js';
import {
  execFileSync,
  spawn as nodeSpawn,
  type ChildProcess,
  type SpawnOptions,
} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withSyncOp } from './InFlightSyncOpMarker.js';
import {
  assertNotInstarSourceTree,
  SourceTreeGuardError,
} from './SourceTreeGuard.js';

// ── Verb classification ─────────────────────────────────────────────

/**
 * How the funnel classes a verb.
 *   read  — every form is treated as a read.
 *   write — every form is treated as a write.
 *   shape — the verb has both forms; isReadOnlyShape decides per call.
 */
export type GitVerbClass = 'read' | 'write' | 'shape';

/**
 * The one verb classification every surface reads. Closed enumeration; an
 * addition is a spec change. A verb that is not listed is unclassified, and no
 * surface will run it. Kept as raw entries so a test can see a duplicate, which
 * the Map built from them would hide.
 */
const GIT_VERB_CLASS_ENTRIES: ReadonlyArray<readonly [string, GitVerbClass]> = [
  // Writes.
  ['add', 'write'],
  ['am', 'write'],
  ['apply', 'write'],
  ['checkout', 'write'],
  ['cherry-pick', 'write'],
  ['clean', 'write'],
  ['clone', 'write'],
  ['commit', 'write'],
  ['fetch', 'write'],
  ['gc', 'write'],
  ['init', 'write'],
  ['merge', 'write'],
  ['mv', 'write'],
  ['pull', 'write'],
  ['push', 'write'],
  ['rebase', 'write'],
  ['reset', 'write'],
  ['restore', 'write'],
  ['revert', 'write'],
  ['rm', 'write'],
  ['submodule', 'write'],
  ['switch', 'write'],
  ['tag', 'write'],
  ['update-ref', 'write'],
  // Object-database writers (no ref or working-tree change); destructive-classified so
  // they route through execSync. local-verify's merge-tree/commit-tree path (§2 step 1).
  ['merge-tree', 'write'],
  ['commit-tree', 'write'],
  ['prune', 'write'],
  ['notes', 'write'],
  ['replace', 'write'],
  ['filter-branch', 'write'],
  ['bundle', 'write'], // create writes an archive. Keep the entire verb off read surfaces.
  ['write-tree', 'write'], // always writes a tree object (EVO-029)
  // Reads.
  ['status', 'read'],
  ['log', 'read'],
  ['diff', 'read'],
  ['show', 'read'],
  ['rev-parse', 'read'],
  ['rev-list', 'read'],
  ['ls-files', 'read'],
  ['ls-tree', 'read'],
  ['ls-remote', 'shape'], // --upload-pack / --exec run a program: refused (EVO-029)
  ['describe', 'read'],
  ['name-rev', 'read'],
  ['blame', 'read'],
  ['cat-file', 'read'],
  ['cherry', 'read'], // lists +/- patch-equivalence vs an upstream; no mutation
  ['grep', 'shape'], // -O runs a pager program: refused (EVO-029)
  ['shortlog', 'read'],
  ['count-objects', 'read'],
  ['fsck', 'shape'], // --lost-found writes (EVO-029)
  ['var', 'read'],
  ['version', 'read'],
  ['--version', 'read'],
  ['help', 'shape'], // a topic runs man, info or a browser: refused (EVO-029)
  ['interpret-trailers', 'shape'], // --in-place rewrites files (EVO-029)
  ['check-ref-format', 'read'],
  ['check-ignore', 'read'], // exit code is the answer: 0 matched, 1 no match, 128 git failed
  ['symbolic-ref', 'shape'], // two operands, -d, -m write (EVO-029)
  ['show-ref', 'read'],
  ['for-each-ref', 'read'],
  ['merge-base', 'read'],
  ['hash-object', 'shape'], // -w writes a blob (EVO-029)
  // Both forms; isReadOnlyShape decides.
  ['branch', 'shape'], // bare `branch <name>` writes; --list / -l / --show-current / -v read
  ['stash', 'shape'], // `stash list` / `stash show` read
  ['worktree', 'shape'], // `worktree list` reads
  ['remote', 'shape'], // `remote get-url` / `remote show` read
  ['config', 'shape'], // `config --get` reads
  ['format-patch', 'shape'], // --inline writes
  ['reflog', 'shape'], // bare / show / exists read; everything else goes through execSync
];

export const GIT_VERB_CLASSES: ReadonlyMap<string, GitVerbClass> = new Map(GIT_VERB_CLASS_ENTRIES);

/** Verbs a write surface can run: `write` and `shape`. Derived from the table. */
export const DESTRUCTIVE_GIT_VERBS: ReadonlySet<string> = new Set(
  GIT_VERB_CLASS_ENTRIES.filter(([, cls]) => cls !== 'read').map(([verb]) => verb),
);

/**
 * Verbs a read surface can run: `read` and `shape`. Derived from the table.
 *
 * What a read surface guarantees (EVO-029, docs/specs/safe-git-read-surface-hardening.md):
 * nothing the caller passes, in arguments, `-c` values or `opts.env`, names a
 * program for git to run, except the fixed harmless binaries in the `-c` admit
 * list (`false`, `cat`) and a transport helper that a URL scheme selects from
 * PATH; and nothing the caller passes makes git write an object, ref, config
 * value or file. git's own refresh of the index stat cache (under `status` and
 * similar) is not counted as a write. Not covered: repository-local config
 * (a repository whose `.git/config` instar does not trust must not be read
 * through the funnel) and the inherited process environment.
 */
export const READONLY_GIT_VERBS: ReadonlySet<string> = new Set(
  GIT_VERB_CLASS_ENTRIES.filter(([, cls]) => cls !== 'write').map(([verb]) => verb),
);

/**
 * Verbs that are "data-pull": they touch the object database and FETCH_HEAD
 * but DO NOT modify the working tree, committed refs (heads/tags/remotes),
 * or any source file. From SourceTreeGuard's "protect the instar source"
 * standpoint they are read-tier. Permitted on the instar source tree ONLY
 * when the caller opts in via `SafeGitOptions.sourceTreeReadOk: true`.
 *
 * `ls-remote` is pure-read but still passes through readSync's defense-in-depth
 * source-tree check, so it is named here as an explicit opt-in read-tier verb.
 */
export const SOURCE_TREE_READ_TIER_VERBS: ReadonlySet<string> = new Set([
  // data-pull verbs (execSync path)
  'fetch',
  // read-tier verbs the watchdog + reconciler need against the source tree
  // (readSync path — defense-in-depth source-tree check also gates these,
  // so the bypass must work for both methods)
  'rev-parse',
  'for-each-ref', // enumerate frozen local tips for the nightly backup
  'rev-list', // walk local ancestry and object ids without contacting a remote
  'ls-tree',
  'show',
  'log',
  'diff',
  'cat-file',
  'merge-base',
  'ls-remote',
  'remote', // shape-checked to list/get-url only; needed by resolveCanonicalRemote
  // read-tier verbs the AgentWorktreeReaper needs against the source tree to
  // decide whether a worktree is reclaimable. Both are pure reads (no mutation
  // possible): `status --porcelain` for cleanliness, `cherry` for merged-detection.
  'status',
  'cherry',
  'ls-files', // reaper checks ignored files before allowing worktree removal
  'check-ignore', // reads ignore rules; a caller may need the answer on the source tree itself
]);

// ── Env denylist ────────────────────────────────────────────────────

const GIT_ENV_DENYLIST: ReadonlySet<string> = new Set([
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_OBJECT_DIRECTORY',
  'GIT_COMMON_DIR',
  'GIT_NAMESPACE',
  'GIT_CONFIG',
  'GIT_CONFIG_GLOBAL',
  'GIT_CONFIG_SYSTEM',
  'GIT_CONFIG_NOSYSTEM',
  'GIT_CONFIG_PARAMETERS',
  'GIT_CONFIG_COUNT',
  'GIT_CEILING_DIRECTORIES',
  'GIT_DISCOVERY_ACROSS_FILESYSTEM',
]);

// Cache of host's git identity, read once from gitconfig (only if env vars
// don't supply it). Identity is not an alias-attack vector — it's just
// who-am-I. Neutralizing gitconfig kills it, so we re-inject as env vars
// in sanitizeEnv. We always check env vars first on every call, so tests
// that set GIT_AUTHOR_*/GIT_COMMITTER_* can short-circuit the gitconfig read.
let _cachedConfigIdentity: { name?: string; email?: string } | null = null;
function getHostGitIdentity(): { name?: string; email?: string } {
  // Env vars always win — checked on every call so tests setting them can
  // bypass the gitconfig read entirely.
  const fromEnv: { name?: string; email?: string } = {};
  if (process.env.GIT_AUTHOR_NAME || process.env.GIT_COMMITTER_NAME) {
    fromEnv.name = process.env.GIT_AUTHOR_NAME || process.env.GIT_COMMITTER_NAME;
  }
  if (process.env.GIT_AUTHOR_EMAIL || process.env.GIT_COMMITTER_EMAIL) {
    fromEnv.email = process.env.GIT_AUTHOR_EMAIL || process.env.GIT_COMMITTER_EMAIL;
  }
  if (fromEnv.name && fromEnv.email) return fromEnv;
  // Fall back to host gitconfig — read once and cache.
  if (!_cachedConfigIdentity) {
    _cachedConfigIdentity = {};
    try {
      _cachedConfigIdentity.name = execFileSync('git', ['config', '--global', 'user.name'], { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'ignore'] }).toString().trim() || undefined;
    } catch { /* not configured */ }
    try {
      _cachedConfigIdentity.email = execFileSync('git', ['config', '--global', 'user.email'], { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'ignore'] }).toString().trim() || undefined;
    } catch { /* not configured */ }
  }
  return {
    name: fromEnv.name ?? _cachedConfigIdentity.name,
    email: fromEnv.email ?? _cachedConfigIdentity.email,
  };
}

// ── Per-agent identity isolation (Caroline-class gap 1, Phase-3 Inc-P3a) ──
//
// Git's native precedence puts GIT_AUTHOR_*/GIT_COMMITTER_* env vars ABOVE
// repo-local config. On a shared machine that precedence is exactly the
// credential/identity-bleed exposure: an agent spawned from a shell that
// exports another person's GIT_AUTHOR_NAME silently commits as that person,
// even though the agent's worktree has its own local user.name/user.email
// (set by `instar worktree create` / init). The fix: when the target repo
// HAS a local identity configured, the funnel strips inherited identity env
// vars so the repo-local identity — the per-agent identity — always wins.
// Repos WITHOUT a local identity keep the long-standing host-identity
// behavior (injected only-if-empty) so non-agent installs don't break
// with "Author identity unknown".
const IDENTITY_ENV_VARS = [
  'GIT_AUTHOR_NAME',
  'GIT_AUTHOR_EMAIL',
  'GIT_COMMITTER_NAME',
  'GIT_COMMITTER_EMAIL',
] as const;

// Cache of "does this repo have a local user.name AND user.email" keyed on
// the directory we run git in. Local config is stable for the life of a
// process; tests reset via _resetLocalIdentityCacheForTest.
//
// IMPORTANT: this probe reads .git/config via fs, NOT via a git subprocess.
// Spawning `git config --local` here would route through child_process — and
// unit tests that mock node:child_process with scripted mockReturnValueOnce
// sequences (e.g. GitSync.test.ts) would have those sequences consumed and
// misaligned by the probe. The fs read is also faster and side-effect-free.
const _localIdentityCache = new Map<string, boolean>();

/** Candidate config files that hold "repo-local" identity for `dir`. */
function localConfigCandidates(dir: string): string[] {
  const dotGit = path.join(dir, '.git');
  let st: fs.Stats;
  try {
    st = fs.statSync(dotGit);
  } catch {
    return []; /* @silent-fallback-ok — not a git repo: legacy host-identity behavior applies */
  }
  if (st.isDirectory()) return [path.join(dotGit, 'config')];
  // Linked worktree: .git is a file containing "gitdir: <path>". Its local
  // config is the COMMON repo config (and config.worktree when the
  // extensions.worktreeConfig overlay is enabled) — check both.
  try {
    const m = /^gitdir:\s*(.+?)\s*$/m.exec(fs.readFileSync(dotGit, 'utf-8'));
    if (!m) return [];
    const gitdir = path.resolve(dir, m[1]);
    const candidates: string[] = [path.join(gitdir, 'config.worktree')];
    const commondirFile = path.join(gitdir, 'commondir');
    if (fs.existsSync(commondirFile)) {
      const common = path.resolve(gitdir, fs.readFileSync(commondirFile, 'utf-8').trim());
      candidates.push(path.join(common, 'config'));
    } else {
      candidates.push(path.join(gitdir, 'config'));
    }
    return candidates;
  } catch {
    return []; /* @silent-fallback-ok — unreadable worktree pointer: legacy host-identity behavior applies */
  }
}

/** Minimal git-config parse: does the [user] section define `key`? */
function configDefines(file: string, key: 'name' | 'email'): boolean {
  let content: string;
  try {
    content = fs.readFileSync(file, 'utf-8');
  } catch {
    return false; /* @silent-fallback-ok — absent candidate file is simply not a source */
  }
  let inUser = false;
  for (const raw of content.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('[')) {
      inUser = /^\[user\]/i.test(line);
      continue;
    }
    if (inUser && new RegExp(`^${key}\\s*=\\s*\\S`).test(line)) return true;
  }
  return false;
}

function repoHasLocalIdentity(cwd: string): boolean {
  let key: string;
  try {
    key = path.resolve(cwd);
  } catch {
    return false; /* @silent-fallback-ok — unresolvable cwd: legacy host-identity behavior applies */
  }
  const cached = _localIdentityCache.get(key);
  if (cached !== undefined) return cached;
  const candidates = localConfigCandidates(key);
  const has =
    candidates.some((f) => configDefines(f, 'name')) &&
    candidates.some((f) => configDefines(f, 'email'));
  _localIdentityCache.set(key, has);
  return has;
}
function _resetLocalIdentityCacheForTest(): void {
  _localIdentityCache.clear();
}

function sanitizeEnv(callerEnv?: NodeJS.ProcessEnv, cwd?: string): NodeJS.ProcessEnv {
  // Start from a copy of process.env, then strip the denylist, then strip
  // anything the caller supplied that's on the denylist or that matches
  // GIT_CONFIG_KEY_* / GIT_CONFIG_VALUE_*.
  const merged: NodeJS.ProcessEnv = { ...process.env, ...(callerEnv || {}) };
  for (const k of Object.keys(merged)) {
    if (GIT_ENV_DENYLIST.has(k)) {
      delete merged[k];
      continue;
    }
    if (/^GIT_CONFIG_(KEY|VALUE)_\d+$/.test(k)) {
      delete merged[k];
    }
  }
  // Per-agent identity isolation: a repo with its OWN local identity is
  // authoritative — strip inherited identity env vars so git falls through
  // to the repo-local config (the agent's identity), never a name that
  // leaked in from the spawning shell or another principal on the machine.
  if (repoHasLocalIdentity(cwd ?? process.cwd())) {
    const stripped = IDENTITY_ENV_VARS.filter((k) => merged[k] !== undefined);
    for (const k of IDENTITY_ENV_VARS) delete merged[k];
    if (stripped.length > 0) {
      // Inc-P3d observability: this is the Caroline-class moment — an inherited
      // identity tried to ride into a repo that has its own. Record it.
      appendCredentialResolutionEntry({
        timestamp: new Date().toISOString(),
        kind: 'resolution',
        decision: 'repo-local-strip',
        strippedKeys: stripped,
        cwd: cwd ?? process.cwd(),
      });
    }
  } else {
    // Preserve host git identity before we neutralize global config — without
    // this, every commit through SafeGitExecutor would fail with "Author
    // identity unknown" because the global config is at /dev/null. Identity is
    // not an alias-attack vector; alias rebinding is.
    const id = getHostGitIdentity();
    const injected: string[] = [];
    if (id.name && !merged.GIT_AUTHOR_NAME) {
      merged.GIT_AUTHOR_NAME = id.name;
      injected.push('GIT_AUTHOR_NAME');
    }
    if (id.email && !merged.GIT_AUTHOR_EMAIL) {
      merged.GIT_AUTHOR_EMAIL = id.email;
      injected.push('GIT_AUTHOR_EMAIL');
    }
    if (id.name && !merged.GIT_COMMITTER_NAME) {
      merged.GIT_COMMITTER_NAME = id.name;
      injected.push('GIT_COMMITTER_NAME');
    }
    if (id.email && !merged.GIT_COMMITTER_EMAIL) {
      merged.GIT_COMMITTER_EMAIL = id.email;
      injected.push('GIT_COMMITTER_EMAIL');
    }
    if (injected.length > 0) {
      appendCredentialResolutionEntry({
        timestamp: new Date().toISOString(),
        kind: 'resolution',
        decision: 'host-identity-inject',
        injectedKeys: injected,
        cwd: cwd ?? process.cwd(),
      });
    }
  }
  // Inject unconditional config disables.
  merged.GIT_CONFIG_GLOBAL = '/dev/null';
  merged.GIT_CONFIG_SYSTEM = '/dev/null';
  merged.GIT_CONFIG_NOSYSTEM = '1';
  return merged;
}

// ── Pre-verb global flags (a closed set) ────────────────────────────

const PRE_VERB_FLAGS_TAKING_VALUE: ReadonlySet<string> = new Set([
  '-C',
  '-c',
  '--git-dir',
  '--work-tree',
  '--namespace',
]);

const PRE_VERB_FLAGS_NO_VALUE: ReadonlySet<string> = new Set([
  '--bare',
  '--no-pager',
  '-P',
  '--no-replace-objects',
  '--no-lazy-fetch', // turns off promisor remote-helper execution on local object reads
  '--literal-pathspecs',
  '--glob-pathspecs',
  '--noglob-pathspecs',
  '--icase-pathspecs',
  '--exec-path', // when used without `=` it's actually informational; allow
  '-p',
  '--paginate',
  '--no-optional-locks',
]);

interface ExtractedTargets {
  verb: string;
  /** Position of the verb in args; everything after it is the verb's arguments. */
  verbIndex: number;
  /** All directories the subprocess could mutate (canonical). Includes:
   * - opts.cwd
   * - the `-C <dir>` target
   * - the path values in `--git-dir=<path>` and `--work-tree=<path>`
   *   (and the equivalent `-C <dir>` form)
   */
  targets: string[];
}

interface ParsedVerb {
  verb: string;
  verbIndex: number;
  /** `-c` values in order, as given. */
  configOverrides: string[];
  /** Raw path values of `-C`, `--git-dir` and `--work-tree`, in order. */
  pathFlags: string[];
}

/**
 * Walk the leading pre-verb global flags and find the verb. Pure: no path
 * resolution, so `run` can route on it cheaply. Throws on a missing flag value,
 * an unrecognized leading flag, or no verb.
 */
function parseVerb(args: readonly string[]): ParsedVerb {
  const configOverrides: string[] = [];
  const pathFlags: string[] = [];
  let i = 0;
  const valueAt = (flag: string): string => {
    const next = args[i + 1];
    if (next === undefined) {
      throw new Error(`SafeGitExecutor: \`${flag}\` flag missing value: ${args.join(' ')}`);
    }
    return next;
  };
  while (i < args.length) {
    const a = args[i];
    if (a === undefined) break;
    if (a === '-C' || a === '--git-dir' || a === '--work-tree') {
      pathFlags.push(valueAt(a));
      i += 2;
      continue;
    }
    if (a === '-c') {
      configOverrides.push(valueAt(a));
      i += 2;
      continue;
    }
    if (a.startsWith('--git-dir=')) {
      pathFlags.push(a.slice('--git-dir='.length));
      i += 1;
      continue;
    }
    if (a.startsWith('--work-tree=')) {
      pathFlags.push(a.slice('--work-tree='.length));
      i += 1;
      continue;
    }
    if (a.startsWith('--namespace=')) {
      i += 1;
      continue;
    }
    if (a === '--namespace') {
      valueAt(a);
      i += 2;
      continue;
    }
    if (PRE_VERB_FLAGS_NO_VALUE.has(a)) {
      i += 1;
      continue;
    }
    // Not a recognized pre-verb flag — must be the verb.
    if (a.startsWith('-')) {
      // Unrecognized leading flag — fail loud (mirrors git's own conservative behavior).
      throw new Error(
        `SafeGitExecutor: unrecognized pre-verb flag '${a}' in args ${JSON.stringify(args)}; ` +
          `add it to PRE_VERB_FLAGS_NO_VALUE or PRE_VERB_FLAGS_TAKING_VALUE if it is a legitimate git global option.`,
      );
    }
    return { verb: a, verbIndex: i, configOverrides, pathFlags };
  }
  throw new Error(`SafeGitExecutor: no verb found in args ${JSON.stringify(args)}`);
}

/**
 * Find the verb (via parseVerb) and every target directory:
 *   { verb, verbIndex, targets: [opts.cwd, -C target, --git-dir target, --work-tree target] }
 *
 * Targets are canonicalized via `realpathSync`. If realpath fails on an
 * existing path the raw value is passed through; the assertion handles
 * uncanonicalizable inputs in fail-closed fashion.
 */
function extractVerbAndTargets(
  args: readonly string[],
  cwd: string | undefined,
): ExtractedTargets {
  const parsed = parseVerb(args);
  // If cwd is not given but the args contain a `-C <dir>` redirect, default
  // to that directory rather than process.cwd(). This preserves the
  // semantics of `execFileSync('git', ['-C', dir, ...])` calls that pre-date
  // the migration to SafeGitExecutor and didn't pass an explicit cwd.
  let effectiveCwd = cwd;
  if (effectiveCwd === undefined) {
    for (let i = 0; i < parsed.verbIndex - 1; i++) {
      if (args[i] === '-C') {
        effectiveCwd = args[i + 1];
        break;
      }
    }
    effectiveCwd = effectiveCwd ?? process.cwd();
  }
  const targets: string[] = [canonicalize(effectiveCwd)];
  // Resolve the way git does (measured on 2.50.1): `-C <dir>` is relative to
  // the directory git starts in (opts.cwd), and each later `-C` is relative to
  // the one before (`-C a -C b` means a/b). git applies EVERY pre-verb `-C`
  // before it resolves a relative `--git-dir` / `--work-tree`, wherever they
  // sit, so those resolve against the final `-C` directory. (Before EVO-029 a
  // relative value was resolved against this process's cwd instead.)
  let base = path.resolve(cwd ?? process.cwd());
  for (let i = 0; i < parsed.verbIndex; i++) {
    const a = args[i];
    if (a === '-C') {
      base = path.resolve(base, args[i + 1]);
      targets.push(canonicalize(base));
      i++;
    } else if (a === '-c' || a === '--namespace' || a === '--git-dir' || a === '--work-tree') {
      i++;
    }
  }
  for (let i = 0; i < parsed.verbIndex; i++) {
    const a = args[i];
    if (a === '--git-dir' || a === '--work-tree') {
      targets.push(canonicalize(path.resolve(base, args[i + 1])));
      i++;
    } else if (a.startsWith('--git-dir=') || a.startsWith('--work-tree=')) {
      targets.push(canonicalize(path.resolve(base, a.slice(a.indexOf('=') + 1))));
    } else if (a === '-c' || a === '--namespace' || a === '-C') {
      i++;
    }
  }
  return { verb: parsed.verb, verbIndex: parsed.verbIndex, targets: dedupeTargets(targets) };
}

function canonicalize(p: string): string {
  try {
    return fs.realpathSync(path.resolve(p));
  } catch {
    // realpath failed (path doesn't exist, EACCES, etc.) — return resolved
    // absolute. The assertion handles non-existent inputs via its
    // nearest-existing-ancestor walk.
    try {
      return path.resolve(p);
    } catch {
      return p;
    }
  }
}

function dedupeTargets(targets: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of targets) {
    if (!seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  }
  return out;
}

// ── Shape checks for ambiguous verbs ────────────────────────────────
//
// EVO-029: a verb with a measured write or program-running form gets an
// ADMIT-LIST grammar, not a deny-list. A deny-list was bypassed three ways in
// review (an undocumented alias, `--` consumed as an option's value, and
// abbreviated long options). An admit-list fails closed against all three and
// against options a future git adds. See docs/specs/safe-git-read-surface-hardening.md.

/** What a per-verb check answers. `refused`: no surface may run it. */
type ShapeAnswer = 'read' | 'write' | 'refused';

interface ReadGrammar {
  /** Options that take no value, matched exactly. */
  flags: ReadonlySet<string>;
  /** Options that take a value: `--opt v`, `--opt=v`, or (short) `-ov`. */
  valued: ReadonlySet<string>;
  /** Most positionals the read form takes. Unset means any number. */
  maxPositionals?: number;
  /** Admit `-<n>` (a commit count, as in `format-patch -3`). */
  numericFlags?: boolean;
  /** The answer for anything outside the grammar. */
  outside: 'write' | 'refused';
}

/**
 * Scan `verbArgs` the way git's option parser does. An admitted option that
 * takes a separate value consumes the next argument whatever it looks like
 * (including `--`); an unconsumed `--` ends the options; every other argument
 * starting with `-` must be admitted exactly. Abbreviations and short-option
 * clusters are not admitted unless listed.
 */
function scanReadGrammar(verbArgs: readonly string[], g: ReadGrammar): ShapeAnswer {
  return scanReadGrammarDetail(verbArgs, g).answer;
}

interface GrammarScan {
  answer: ShapeAnswer;
  /** Admitted no-value options that appeared AS OPTIONS (not as a value, not after `--`). */
  seenFlags: ReadonlySet<string>;
  positionals: number;
}

/**
 * The scan behind scanReadGrammar. It also reports which admitted flags really
 * appeared as options, so a per-verb rule that depends on a marker (`--list`,
 * `--stdout`) never reads the raw argument list, where a marker can be the
 * value of another option (`branch --format --list x`).
 */
function scanReadGrammarDetail(verbArgs: readonly string[], g: ReadGrammar): GrammarScan {
  const seenFlags = new Set<string>();
  let positionals = 0;
  let optionsEnded = false;
  const outside = (): GrammarScan => ({ answer: g.outside, seenFlags, positionals });
  for (let i = 0; i < verbArgs.length; i++) {
    const a = verbArgs[i];
    if (optionsEnded || a === '-' || !a.startsWith('-')) {
      positionals++;
      continue;
    }
    if (a === '--') {
      optionsEnded = true;
      continue;
    }
    if (g.flags.has(a)) {
      seenFlags.add(a);
      continue;
    }
    if (g.numericFlags && /^-\d+$/.test(a)) continue;
    if (g.valued.has(a)) {
      if (i + 1 >= verbArgs.length) return outside();
      i++; // the value, whatever it is
      continue;
    }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 2 && g.valued.has(a.slice(0, eq))) continue;
      return outside();
    }
    // Short option with an attached value, e.g. `-e<pattern>`, `-m5`, `-tblob`.
    if (a.length > 2 && g.valued.has(a.slice(0, 2))) continue;
    return outside();
  }
  if (g.maxPositionals !== undefined && positionals > g.maxPositionals) return outside();
  return { answer: 'read', seenFlags, positionals };
}

/** True when `arg` is `--<name>`, `--<name>=…`, or any abbreviation git would accept for it. */
function matchesLongOption(arg: string, name: string): boolean {
  if (!arg.startsWith('--')) return false;
  const eq = arg.indexOf('=');
  const given = eq >= 0 ? arg.slice(2, eq) : arg.slice(2);
  return given.length > 0 && name.startsWith(given);
}

/**
 * Universal rule: `--output=<file>` (and its abbreviations) writes a file for
 * every verb that takes diff options. Scans every argument, past `--` too.
 */
function hasOutputFileOption(verbArgs: readonly string[]): boolean {
  return verbArgs.some((a) => matchesLongOption(a, 'output'));
}

const SYMBOLIC_REF_GRAMMAR: ReadGrammar = {
  flags: new Set(['-q', '--quiet', '--short', '--recurse', '--no-recurse']),
  valued: new Set(),
  maxPositionals: 1,
  outside: 'write',
};

const HASH_OBJECT_GRAMMAR: ReadGrammar = {
  flags: new Set(['--stdin', '--stdin-paths', '--no-filters', '--literally']),
  valued: new Set(['-t', '--path']),
  outside: 'write',
};

const INTERPRET_TRAILERS_GRAMMAR: ReadGrammar = {
  flags: new Set([
    '--trim-empty', '--no-trim-empty', '--only-trailers', '--only-input', '--unfold', '--parse',
    '--no-divider', '--no-in-place',
  ]),
  valued: new Set(['--where', '--if-exists', '--if-missing', '--trailer']),
  outside: 'write',
};

const FSCK_GRAMMAR: ReadGrammar = {
  flags: new Set([
    '--unreachable', '--dangling', '--no-dangling', '--root', '--tags', '--cache', '--no-reflogs',
    '--full', '--no-full', '--connectivity-only', '--strict', '--verbose', '-v', '--name-objects',
    '--progress', '--no-progress', '--references', '--no-references',
  ]),
  valued: new Set(),
  outside: 'write',
};

const GREP_GRAMMAR: ReadGrammar = {
  flags: new Set([
    '-i', '--ignore-case', '-I', '-w', '--word-regexp', '-v', '--invert-match', '-n', '--line-number',
    '-l', '--files-with-matches', '-L', '--files-without-match', '-c', '--count', '-q', '--quiet',
    '-h', '-H', '-F', '--fixed-strings', '-E', '--extended-regexp', '-G', '--basic-regexp', '-P',
    '--perl-regexp', '-z', '--null', '--cached', '--untracked', '--no-index', '--name-only',
    '--full-name', '-o', '--only-matching', '--column', '--and', '--or', '--not', '--all-match',
    '--break', '--heading',
  ]),
  valued: new Set(['-e', '-f', '-m', '--max-count', '-A', '-B', '-C', '--max-depth', '--threads']),
  outside: 'refused',
};

const LS_REMOTE_GRAMMAR: ReadGrammar = {
  flags: new Set([
    '--exit-code', '--tags', '-t', '--heads', '--branches', '-b', '--refs', '-q', '--quiet',
    '--symref', '--get-url',
  ]),
  valued: new Set(['--sort']),
  outside: 'refused',
};

const HELP_GRAMMAR: ReadGrammar = {
  flags: new Set([
    '-a', '--all', '-g', '--guides', '-c', '--config', '--user-interfaces', '--developer-interfaces',
    '--no-external-commands', '--no-aliases', '--verbose',
  ]),
  valued: new Set(),
  maxPositionals: 0,
  outside: 'refused',
};

const BRANCH_READ_FLAGS: ReadonlySet<string> = new Set([
  '--list', '--show-current', '-v', '-vv', '--verbose', '-a', '--all', '-r', '--remotes',
  '--color', '--no-color', '--column', '--no-column', '--abbrev', '--no-abbrev', '-i', '--ignore-case',
  '--omit-empty',
]);
const BRANCH_READ_VALUED: ReadonlySet<string> = new Set([
  '--sort', '--format', '--contains', '--no-contains', '--merged', '--no-merged', '--points-at',
]);

/**
 * `branch` reads as a list: bare, or only list options (`--list`,
 * `--show-current`, `-v`, `-a`, `-r`, `--sort`, `--format`, `--contains`, ...),
 * with name patterns only when `--list` appears as an option. Anything else (a branch name,
 * `-d`, `-m`, `-u<upstream>`, abbreviations, clusters) is a write.
 * `--edit-description` or an abbreviation of it runs an editor: refused.
 */
function isReadOnlyBranchInvocation(verbArgs: readonly string[]): ShapeAnswer {
  if (verbArgs.some((a) => matchesLongOption(a, 'edit-description'))) return 'refused';
  const scan = scanReadGrammarDetail(verbArgs, {
    flags: BRANCH_READ_FLAGS,
    valued: BRANCH_READ_VALUED,
    outside: 'write',
  });
  if (scan.answer !== 'read') return scan.answer;
  // A positional is a name pattern only in list mode; otherwise it creates a branch.
  // `-l` is not admitted at all: before git 2.19 it meant `--create-reflog`.
  const listMode = scan.seenFlags.has('--list');
  return scan.positionals > 0 && !listMode ? 'write' : 'read';
}

/**
 * `remote` reads when, after any leading `-v`/`--verbose`, there is nothing,
 * or the subcommand is `show` or `get-url` with their read options.
 */
function isReadOnlyRemoteInvocation(verbArgs: readonly string[]): ShapeAnswer {
  let i = 0;
  while (i < verbArgs.length && (verbArgs[i] === '-v' || verbArgs[i] === '--verbose')) i++;
  if (i === verbArgs.length) return 'read';
  const sub = verbArgs[i];
  const rest = verbArgs.slice(i + 1);
  if (sub === 'show') return scanReadGrammar(rest, { flags: new Set(['-n']), valued: new Set(), outside: 'write' });
  if (sub === 'get-url') {
    return scanReadGrammar(rest, { flags: new Set(['--push', '--all']), valued: new Set(), outside: 'write' });
  }
  return 'write';
}

function isReadOnlyWorktreeInvocation(verbArgs: readonly string[]): ShapeAnswer {
  if (verbArgs.length === 0) return 'write';
  return verbArgs[0] === 'list' ? 'read' : 'write';
}

const CONFIG_READ_ACTIONS: ReadonlySet<string> = new Set([
  '--get', '--get-all', '--get-regexp', '--get-urlmatch', '--get-color', '--get-colorbool', '--list', '-l',
]);
const CONFIG_READ_FLAGS: ReadonlySet<string> = new Set([
  '--local', '--global', '--system', '--worktree', '-z', '--null', '--name-only', '--show-origin',
  '--show-scope', '--includes', '--no-includes', '--bool', '--int', '--bool-or-int', '--path',
  '--expiry-date', '--fixed-value', '--all', '--regexp',
]);
const CONFIG_READ_VALUED: ReadonlySet<string> = new Set([
  '-f', '--file', '--blob', '--type', '--default', '--url', '--value',
]);

/**
 * `config` reads when every option is a known read option (exact, so an
 * abbreviated `--fil` cannot swallow `--get` as its value) and there is
 * positive evidence of a read: a `get`/`list` subcommand, or a read action
 * before the first positional. git's own parser stops at the first positional,
 * so `config k --list` sets `k` to `--list`. Editor forms (`-e`, `--edit`, an
 * abbreviation, the `edit` subcommand) run an editor: refused.
 */
function isReadOnlyConfigInvocation(verbArgs: readonly string[]): ShapeAnswer {
  // `-e` also runs the editor inside a short cluster (`config -ze`, measured).
  const editorShort = (a: string) => /^-[A-Za-z]+$/.test(a) && a.slice(1).includes('e');
  if (verbArgs.some((a) => editorShort(a) || matchesLongOption(a, 'edit'))) return 'refused';
  let evidence = false;
  let sawPositional = false;
  for (let i = 0; i < verbArgs.length; i++) {
    const a = verbArgs[i];
    if (!a.startsWith('-') || a === '-') {
      if (!sawPositional) {
        if (a === 'edit') return 'refused';
        if (a === 'get' || a === 'list') evidence = true;
        sawPositional = true;
      }
      continue;
    }
    if (a === '--') return 'write';
    if (CONFIG_READ_ACTIONS.has(a)) {
      if (!sawPositional) evidence = true;
      continue;
    }
    if (CONFIG_READ_FLAGS.has(a)) continue;
    if (CONFIG_READ_VALUED.has(a)) {
      i++; // its value
      continue;
    }
    const eq = a.indexOf('=');
    if (a.startsWith('--') && eq > 2 && CONFIG_READ_VALUED.has(a.slice(0, eq))) continue;
    return 'write';
  }
  return evidence ? 'read' : 'write';
}

const FORMAT_PATCH_READ_GRAMMAR: ReadGrammar = {
  flags: new Set([
    '--stdout', '-p', '--no-stat', '--stat', '--numstat', '--shortstat', '--summary', '-k', '--keep-subject',
    '-n', '--numbered', '-N', '--no-numbered', '--no-signature', '--signoff', '-s', '--thread',
    '--no-thread', '--cover-letter', '--no-cover-letter', '--binary', '--no-binary', '--full-index',
    '--zero-commit', '--minimal', '--patience', '--histogram', '--no-renames', '-M', '-C', '--root',
    '--progress', '--quiet', '--ignore-if-in-upstream', '--no-notes', '--notes',
  ]),
  valued: new Set([
    '--subject-prefix', '--signature', '--start-number', '-v', '--reroll-count', '--base',
    '--in-reply-to', '--to', '--cc', '--add-header', '--filename-max-length',
  ]),
  numericFlags: true,
  outside: 'write',
};

/**
 * `format-patch` writes patch files unless `--stdout` really appears as an
 * option (not as another option's value, not after `--`). Admit grammar:
 * anything else (`-o`, `--output-directory`, unknown options) is a write.
 */
function isReadOnlyFormatPatchInvocation(verbArgs: readonly string[]): ShapeAnswer {
  const scan = scanReadGrammarDetail(verbArgs, FORMAT_PATCH_READ_GRAMMAR);
  if (scan.answer !== 'read') return scan.answer;
  return scan.seenFlags.has('--stdout') ? 'read' : 'write';
}

function isReadOnlyStashInvocation(verbArgs: readonly string[]): ShapeAnswer {
  if (verbArgs.length === 0) return 'write';
  const sub = verbArgs[0];
  return sub === 'list' || sub === 'show' ? 'read' : 'write';
}

function isReadOnlyReflogInvocation(verbArgs: readonly string[]): ShapeAnswer {
  if (verbArgs.length === 0) return 'read';
  const sub = verbArgs[0];
  // Default subcommand is `show` (read-only). `expire`, `delete` mutate refs.
  return sub === 'show' || sub === 'exists' ? 'read' : 'write';
}

/**
 * Per-verb shape check. Answers for the verbs the table marks `shape`, and
 * `null` for every other verb (the caller uses the table class).
 */
function isReadOnlyShape(verb: string, verbArgs: readonly string[]): ShapeAnswer | null {
  switch (verb) {
    case 'branch':
      return isReadOnlyBranchInvocation(verbArgs);
    case 'remote':
      return isReadOnlyRemoteInvocation(verbArgs);
    case 'worktree':
      return isReadOnlyWorktreeInvocation(verbArgs);
    case 'config':
      return isReadOnlyConfigInvocation(verbArgs);
    case 'format-patch':
      return isReadOnlyFormatPatchInvocation(verbArgs);
    case 'stash':
      return isReadOnlyStashInvocation(verbArgs);
    case 'reflog':
      return isReadOnlyReflogInvocation(verbArgs);
    case 'symbolic-ref':
      return scanReadGrammar(verbArgs, SYMBOLIC_REF_GRAMMAR);
    case 'hash-object':
      return scanReadGrammar(verbArgs, HASH_OBJECT_GRAMMAR);
    case 'interpret-trailers':
      return scanReadGrammar(verbArgs, INTERPRET_TRAILERS_GRAMMAR);
    case 'fsck':
      return scanReadGrammar(verbArgs, FSCK_GRAMMAR);
    case 'grep':
      return scanReadGrammar(verbArgs, GREP_GRAMMAR);
    case 'ls-remote':
      return scanReadGrammar(verbArgs, LS_REMOTE_GRAMMAR);
    case 'help':
      return scanReadGrammar(verbArgs, HELP_GRAMMAR);
    default:
      return null;
  }
}

/**
 * `read`: the funnel classifies this as a read (see the guarantee on
 * READONLY_GIT_VERBS). `write`: a write surface may run it. `refused`: no
 * surface runs it. `unclassified`: the verb is not in GIT_VERB_CLASSES.
 */
export type GitInvocationClass = 'read' | 'write' | 'refused' | 'unclassified';

/**
 * The one answer to "what does the funnel class this invocation as". A verb
 * outside GIT_VERB_CLASSES is `unclassified`, never read or write. Any answer
 * that would be `read` becomes `write` when an `--output` option is present.
 */
export function classifyGitInvocation(verb: string, verbArgs: readonly string[]): GitInvocationClass {
  const cls = GIT_VERB_CLASSES.get(verb);
  if (cls === undefined) return 'unclassified';
  const answer: ShapeAnswer = cls === 'shape' ? (isReadOnlyShape(verb, verbArgs) ?? 'write') : cls;
  if (answer === 'read' && hasOutputFileOption(verbArgs)) return 'write';
  return answer;
}

// ── Audit log ───────────────────────────────────────────────────────

interface AuditEntry {
  timestamp: string;
  executor: 'git' | 'fs';
  operation: string;
  verb?: string;
  target: string;
  outcome: 'allowed' | 'denied';
  reason?: string;
  caller?: string;
}

/**
 * Where to write audit lines. Override via env for tests.
 *   INSTAR_AUDIT_LOG_DIR — directory for the JSONL file.
 *   INSTAR_AUDIT_LOG_DISABLED=1 — skip audit logging entirely.
 */
function auditLogPath(): string | null {
  if (process.env.INSTAR_AUDIT_LOG_DISABLED === '1') return null;
  // An empty INSTAR_AUDIT_LOG_DIR counts as unset (both writers).
  const overrideDir = process.env.INSTAR_AUDIT_LOG_DIR;
  return path.join(overrideDir ? overrideDir : defaultAuditDir(), 'destructive-ops.jsonl');
}

/**
 * True when `dir` is inside an installed instar package (a path segment
 * `node_modules` directly followed by `instar`).
 */
export function isInsideInstalledInstarPackage(dir: string): boolean {
  const parts = path.resolve(dir).split(path.sep);
  for (let i = 0; i + 1 < parts.length; i++) {
    if (parts[i] === 'node_modules' && parts[i + 1] === 'instar') return true;
  }
  return false;
}

let auditPackageFallbackNoted = false;
function _resetAuditPackageFallbackNoteForTest(): void {
  auditPackageFallbackNoted = false;
}

/**
 * Default audit directory: <cwd>/.instar/audit. When the working directory is
 * inside an installed instar package, writing there adds a file the next
 * install's incumbent check refuses (19 Dec 2026: 172 rows written into the
 * Studio's shadow-install blocked the 2261 stage). Then the lines go, never
 * dropped, to the agent state directory's audit folder (INSTAR_STATE_DIR,
 * when absolute and itself outside any installed package), otherwise to
 * ~/.instar/audit. The redirect is noted once per process on stderr.
 */
function defaultAuditDir(): string {
  const cwd = process.cwd();
  if (!isInsideInstalledInstarPackage(cwd)) return path.join(cwd, '.instar', 'audit');
  const stateDir = process.env.INSTAR_STATE_DIR;
  const useState = !!stateDir && path.isAbsolute(stateDir) && !isInsideInstalledInstarPackage(stateDir);
  const dir = useState ? path.join(stateDir, 'audit') : path.join(os.homedir(), '.instar', 'audit');
  if (!auditPackageFallbackNoted) {
    auditPackageFallbackNoted = true;
    try {
      process.stderr.write(
        `[SafeGitExecutor] working directory is inside an installed instar package; audit lines go to the ${useState ? 'agent state' : 'per-user'} audit folder instead\n`,
      );
    } catch {
      // ignore
    }
  }
  return dir;
}

/**
 * Size cap at which destructive-ops.jsonl rotates (token-audit-completeness
 * spec). Per-call SafeFs deletions (codex out-dirs) make this a hot-path log
 * (~1,550 appends/day on a codex-routed agent); without rotation it grows
 * without bound AND drowns the rare wipe-class entries the audit exists to
 * surface. Rotation keeps ONE predecessor segment (`.1`).
 */
const AUDIT_LOG_ROTATE_BYTES = 16 * 1024 * 1024;

/**
 * Rotate `file` → `file.1` when it has reached the size cap.
 *
 * Rename-based atomic rotation with a RE-STAT IMMEDIATELY BEFORE THE RENAME,
 * skipping if below cap: two writer processes racing the threshold could
 * otherwise double-rotate, and the second rename would clobber the FRESHEST
 * just-rotated segment — the loss would land on the newest audit history,
 * the worst direction for an audit log. The re-stat shrinks that window to
 * effectively zero; the live log is never at risk either way.
 *
 * Returns the rotation-marker payload to write as the FIRST line of the fresh
 * segment, or null when no rotation happened. Legitimate rotation must never
 * be camouflage for audit-log loss (Observation Needs Structure): the marker
 * records when the segment aged out, how many entries it held, and where the
 * predecessor went, so "the audit log shrank" stays auditable.
 */
function maybeRotateAuditLog(
  file: string,
): { agedOutEntries: number; predecessor: string } | null {
  let size: number;
  try {
    size = fs.statSync(file).size;
  } catch {
    // @silent-fallback-ok: no file yet — nothing to rotate; the append below creates it
    return null;
  }
  if (size < AUDIT_LOG_ROTATE_BYTES) return null;

  // Count the entries about to age out (informational; rotation is rare so a
  // one-time full read is acceptable). Counted BEFORE the re-stat+rename so
  // the rename stays immediately adjacent to its stat.
  let agedOutEntries = 0;
  try {
    const content = fs.readFileSync(file, 'utf-8');
    for (let i = 0; i < content.length; i++) {
      if (content.charCodeAt(i) === 10) agedOutEntries++;
    }
  } catch {
    // ignore — count stays 0, rotation still proceeds
  }

  const predecessor = `${file}.1`;
  try {
    // Re-stat immediately before the rename; skip if another writer already
    // rotated (the file is now the fresh, below-cap segment).
    const reStat = fs.statSync(file);
    if (reStat.size < AUDIT_LOG_ROTATE_BYTES) return null;
    fs.renameSync(file, predecessor);
  } catch {
    // @silent-fallback-ok: racing writer won, or rename failed — the audit
    // APPEND must never be blocked by rotation housekeeping; an unrotated
    // log just rotates on the next append
    return null;
  }
  return { agedOutEntries, predecessor: path.basename(predecessor) };
}

/** Text without what may sign in inside an address: the user name and password, and everything after ? or #. */
export function withoutSignIn(text: string): string {
  return text.replace(/(\w+:\/\/)[^/\s"']*@/g, '$1').replace(/((?:\w+:\/\/|git@)[^\s"'\\?#]*)[?#][^\s"'\\]*/g, '$1');
}

export function appendAuditEntry(entry: AuditEntry): void {
  const file = auditLogPath();
  if (!file) return;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const rotation = maybeRotateAuditLog(file);
    let payload = withoutSignIn(JSON.stringify(entry)) + '\n'; // a failed command names its whole address
    if (rotation) {
      // First entry of each fresh segment is the rotation marker.
      payload =
        JSON.stringify({
          timestamp: new Date().toISOString(),
          kind: 'rotation-marker',
          agedOutEntries: rotation.agedOutEntries,
          predecessor: rotation.predecessor,
        }) + '\n' + payload;
    }
    fs.appendFileSync(file, payload);
  } catch (err) {
    // Fail-soft: writing audit must never block the operation.
    try {
      process.stderr.write(
        `[SafeGitExecutor] audit log write failed: ${(err as Error).message}\n`,
      );
    } catch {
      // ignore
    }
  }
}

function captureCallerFrame(): string {
  const e = new Error();
  const stack = (e.stack || '').split('\n');
  // Skip 0 (Error), 1 (this fn), 2 (caller in this file), pick 3.
  const frame = stack[3] || stack[2] || '';
  return frame.trim();
}

// ── Credential-resolution audit (Caroline-class observability, Inc-P3d) ──
//
// Observe-only record of the identity-resolution decisions the funnel makes
// (which identity surface won and why), plus a boot-time coherence sample of
// the machine's credential surfaces. Signal-only by construction: a write
// problem never affects the git operation or server boot. Same dir + env
// overrides as the destructive-ops audit (INSTAR_AUDIT_LOG_DIR /
// INSTAR_AUDIT_LOG_DISABLED).

export interface CredentialResolutionEntry {
  timestamp: string;
  kind: 'resolution' | 'boot-coherence';
  /** For kind 'resolution': which way sanitizeEnv resolved identity. */
  decision?: 'repo-local-strip' | 'host-identity-inject';
  /** Identity env vars deleted because the repo-local identity is authoritative. */
  strippedKeys?: string[];
  /** Identity env vars injected from the host identity (repo had none). */
  injectedKeys?: string[];
  cwd?: string;
  /** For kind 'boot-coherence': the agent's expected identity and its source. */
  expected?: { name?: string; email?: string; source: string };
  /** Surfaces whose identity disagrees with (or shadows) the expected one. */
  divergences?: Array<{ surface: string; detail: string }>;
  /** Whether a machine-global gh CLI auth state file exists (presence only). */
  ghHostsPresent?: boolean;
}

function credentialAuditPath(): string | null {
  if (process.env.INSTAR_AUDIT_LOG_DISABLED === '1') return null;
  // An empty INSTAR_AUDIT_LOG_DIR counts as unset (both writers); before
  // 19 Dec 2026 this writer wrote a relative file for an empty value.
  const overrideDir = process.env.INSTAR_AUDIT_LOG_DIR;
  return path.join(overrideDir ? overrideDir : defaultAuditDir(), 'credential-resolution.jsonl');
}

// Per-process dedupe so a recurring resolution (e.g. a sync loop hitting the
// same repo every few minutes) is recorded once, not flooded. Boot-coherence
// entries are always written (one per boot by construction).
const _credentialAuditSeen = new Set<string>();
function _resetCredentialAuditDedupeForTest(): void {
  _credentialAuditSeen.clear();
}

export function appendCredentialResolutionEntry(entry: CredentialResolutionEntry): void {
  const file = credentialAuditPath();
  if (!file) return;
  if (entry.kind === 'resolution') {
    const dedupeKey = `${entry.decision}|${entry.cwd}|${(entry.strippedKeys || entry.injectedKeys || []).join(',')}`;
    if (_credentialAuditSeen.has(dedupeKey)) return;
    _credentialAuditSeen.add(dedupeKey);
  }
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify(entry) + '\n');
  } catch {
    /* @silent-fallback-ok — observe-only record; a write problem must never affect the git operation */
  }
}

/** Minimal git-config parse: the VALUE of `key` in the [user] section, if any. */
function configGet(file: string, key: 'name' | 'email'): string | undefined {
  let content: string;
  try {
    content = fs.readFileSync(file, 'utf-8');
  } catch {
    return undefined; /* @silent-fallback-ok — absent candidate file is simply not a source */
  }
  let inUser = false;
  for (const raw of content.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('[')) {
      inUser = /^\[user\]/i.test(line);
      continue;
    }
    if (!inUser) continue;
    const m = new RegExp(`^${key}\\s*=\\s*(.+)$`).exec(line);
    if (m) return m[1].trim();
  }
  return undefined;
}

export interface BootCredentialCoherenceReport {
  expected: { name?: string; email?: string; source: string };
  divergences: Array<{ surface: string; detail: string }>;
  ghHostsPresent: boolean;
  sampledAt: string;
}

/**
 * Boot-time credential coherence sample (Inc-P3d). Reads the agent's
 * EXPECTED identity from the repo-local git config of `agentDir`, compares
 * the machine's other identity surfaces against it (inherited identity env
 * vars, the machine-global ~/.gitconfig), and notes whether a machine-global
 * gh CLI auth state exists. Pure fs reads — no subprocess (the P3a lesson:
 * funnel-adjacent probes must not consume mocked child_process sequences).
 * Records one 'boot-coherence' line in credential-resolution.jsonl and
 * returns the report. Never throws; returns null if sampling itself broke.
 */
export function auditBootCredentialCoherence(
  agentDir?: string,
  homeDirOverride?: string,
): BootCredentialCoherenceReport | null {
  try {
    const dir = path.resolve(agentDir ?? process.cwd());
    const candidates = localConfigCandidates(dir);
    const name = candidates.map((f) => configGet(f, 'name')).find((v) => v !== undefined);
    const email = candidates.map((f) => configGet(f, 'email')).find((v) => v !== undefined);
    const expected = { name, email, source: 'repo-local-config' };
    const divergences: Array<{ surface: string; detail: string }> = [];
    for (const k of IDENTITY_ENV_VARS) {
      const v = process.env[k];
      if (!v) continue;
      const expectedVal = k.endsWith('EMAIL') ? email : name;
      if (expectedVal === undefined) {
        divergences.push({
          surface: `env:${k}`,
          detail: 'identity env var inherited but the agent dir has no repo-local identity to anchor against',
        });
      } else if (v !== expectedVal) {
        divergences.push({
          surface: `env:${k}`,
          detail: 'inherited identity env var differs from the repo-local agent identity',
        });
      }
    }
    const home = homeDirOverride ?? os.homedir();
    const gName = configGet(path.join(home, '.gitconfig'), 'name');
    const gEmail = configGet(path.join(home, '.gitconfig'), 'email');
    if (gName !== undefined && name !== undefined && gName !== name) {
      divergences.push({
        surface: 'global-gitconfig:user.name',
        detail: 'machine-global git identity differs from the repo-local agent identity',
      });
    }
    if (gEmail !== undefined && email !== undefined && gEmail !== email) {
      divergences.push({
        surface: 'global-gitconfig:user.email',
        detail: 'machine-global git identity differs from the repo-local agent identity',
      });
    }
    const ghHostsPresent = fs.existsSync(path.join(home, '.config', 'gh', 'hosts.yml'));
    const report: BootCredentialCoherenceReport = {
      expected,
      divergences,
      ghHostsPresent,
      sampledAt: new Date().toISOString(),
    };
    appendCredentialResolutionEntry({
      timestamp: report.sampledAt,
      kind: 'boot-coherence',
      cwd: dir,
      expected,
      divergences,
      ghHostsPresent,
    });
    return report;
  } catch {
    return null; /* @silent-fallback-ok — a broken sample must never affect server boot */
  }
}

// ── Public types ────────────────────────────────────────────────────

export interface SafeGitOptions {
  /** The directory the git command will mutate. Defaults to process.cwd(). */
  cwd?: string;
  /** Caller label for error messages and audit log. */
  operation: string;
  /** stdio passthrough, default 'pipe'. Accepts the same shapes execFileSync does. */
  stdio?: 'pipe' | 'inherit' | 'ignore' | Array<'pipe' | 'inherit' | 'ignore' | number | null | undefined>;
  /** Encoding for return value, default 'utf-8'. */
  encoding?: BufferEncoding;
  /** Timeout in ms, default 30000. */
  timeout?: number;
  /**
   * `spawn` only: start git as the leader of its own process group, so a caller that gives up on
   * it can stop git's helper processes too (`git worktree add` checks out in a child).
   */
  detached?: boolean;
  /** Env passthrough — denylist for git-redirection variables applied. */
  env?: NodeJS.ProcessEnv;
  /** Optional: input string for the subprocess stdin. */
  input?: string | Buffer;
  /** Maximum buffer for stdout/stderr (execFileSync). */
  maxBuffer?: number;
  /**
   * Opt-in: allow execSync/spawn against the instar source tree for a small
   * allowlist of data-pull verbs that do not mutate committed refs or the
   * working tree (currently `fetch` and `ls-remote`). Defaults false.
   *
   * Why this exists: SourceTreeGuard refuses non-readonly git ops on the
   * instar source tree (the 2026-04-22 incident-class). But the release-
   * readiness watchdog (LAYER B of RELEASE-READINESS-VISIBILITY-SPEC) and
   * its sibling FeatureRolloutReconciler canonical scan (LAYER C) NEED to
   * pull the canonical `main` ref into the agent's own instar checkout —
   * by-definition a source tree — to do their job. `git fetch <remote>
   * <branch> --no-tags --no-recurse-submodules` writes only to FETCH_HEAD
   * (transient) and the object database; it does not modify the working
   * tree or any committed refs, so from the source-protection standpoint
   * it is read-tier. `ls-remote` is pure read. This flag is the narrow,
   * audited escape hatch the spec referenced.
   */
  sourceTreeReadOk?: boolean;
  /**
   * Opt-in: allow the InstarWorktreeManager's narrow source-tree operations.
   *
   * `instar worktree create` must run against a validated instar source
   * checkout to create a sibling worktree. That requires a tiny set of git
   * reads, `git worktree add/prune`, and per-worktree `user.name` /
   * `user.email` config writes. This flag does not allow general source-tree
   * mutation; every permitted shape is enumerated by
   * `isSourceTreeWorktreeManagerInvocation`.
   */
  sourceTreeWorktreeManagerOk?: boolean;
  /**
   * Opt-in: allow the feedback executor's trusted git operations inside its OWN throwaway
   * attempt clones (docs/specs/feedback-triage-and-execution.md §4). Those clones are copies
   * of the instar source, so SourceTreeGuard would refuse every write; this narrow carve-out
   * admits only an enumerated verb set, and only when EVERY target is inside a directory named
   * `feedback-<slug>-a<n>[-publish|-base]` directly under a `.worktrees` directory. It never
   * applies to the agent's own checkout or any other tree.
   */
  feedbackAttemptCloneOk?: boolean;
  /**
   * Opt-in: allow local-verify's trusted git operations inside THIS agent's private bare clone
   * and run worktrees (docs/specs/local-verify-merge-authority.md §2 step 1). The run worktrees
   * are copies of the instar source, so SourceTreeGuard would refuse every write; this carve-out
   * admits only an enumerated verb set and only when ALL of these hold:
   *  - every target (cwd, -C, the explicit git dir and work tree, worktree path args resolved
   *    against cwd) has a realpath at or below `verifyRoot` (itself realpath'd);
   *  - repository discovery is closed: the executor sets `GIT_DIR=gitDir` (and `GIT_WORK_TREE`
   *    when given) plus `GIT_CEILING_DIRECTORIES=<parent of verifyRoot>` on the child, overriding
   *    the env denylist for these three keys only;
   *  - `git rev-parse --absolute-git-dir`, run with the same cwd and env, resolves inside
   *    `verifyRoot` (a damaged clone fails here instead of git searching upward to the agent's
   *    own checkout).
   * Otherwise it falls through to the normal guard, which refuses. The shared read tier
   * (`sourceTreeReadOk`) is not widened.
   */
  localVerifyCloneOk?: LocalVerifyCloneScope;
}

export interface LocalVerifyCloneScope {
  /** `<agentHome>/.worktrees/.verify` of the agent doing the verify. */
  verifyRoot: string;
  /** The repository: the bare clone, or `<bare>/worktrees/<name>` for a run worktree. */
  gitDir: string;
  /** The run worktree, for steps that read or write its working tree. */
  workTree?: string;
}

// ── Repository births (docs/specs/no-data-loss-on-machine-death.md §1.3, path 1) ──
//
// After a successful `init` or `clone` through this funnel, the owned-repository
// registry is told where the new repository is, so it is registered at birth rather
// than waiting for a scan. A signal only: the observer never affects the git command
// (it runs after success, and a throwing observer is swallowed). Skipped: the bare
// local-verify clones and the feedback-attempt clones (both are throwaway copies of a
// repository already on this disk) and any clone of a local path.

export type RepoBirthObserver = (repoPath: string, via: string) => void;
let repoBirthObserver: RepoBirthObserver | null = null;

/** Install (or clear, with null) the one repository-birth observer. */
export function setRepoBirthObserver(fn: RepoBirthObserver | null): void {
  repoBirthObserver = fn;
}

const CLONE_INIT_VALUE_FLAGS = new Set(['-b', '--branch', '-o', '--origin', '-c', '--config', '--depth', '--reference', '--reference-if-able', '--separate-git-dir', '--template', '--filter', '-u', '--upload-pack', '--jobs', '-j', '--shallow-since', '--shallow-exclude', '--bundle-uri', '--object-format', '--ref-format', '--initial-branch', '--shared']);

/** Where `git init` / `git clone` put the new repository, or null when it cannot be told. Pure. */
export function repoBirthPath(verb: string, verbArgs: readonly string[], cwd: string | undefined): string | null {
  if (verb !== 'init' && verb !== 'clone') return null;
  if (verbArgs.includes('--bare') || verbArgs.includes('--mirror')) return null;
  const positional: string[] = [];
  for (let i = 0; i < verbArgs.length; i++) {
    const a = verbArgs[i];
    if (a === '--') { positional.push(...verbArgs.slice(i + 1)); break; }
    if (a.startsWith('-')) { if (CLONE_INIT_VALUE_FLAGS.has(a)) i++; continue; }
    positional.push(a);
  }
  const base = cwd ?? process.cwd();
  if (verb === 'init') return path.resolve(base, positional[0] ?? '.');
  const source = positional[0];
  if (!source) return null;
  if (source.startsWith('/') || source.startsWith('.') || source.startsWith('file://')) return null; // a copy of something on this disk
  const dir = positional[1] ?? path.basename(source.replace(/\/+$/, '')).replace(/\.git$/, '');
  return dir ? path.resolve(base, dir) : null;
}

function noteRepoBirth(verb: string, verbArgs: readonly string[], opts: SafeGitOptions): void {
  if (!repoBirthObserver || opts.localVerifyCloneOk) return;
  try {
    const p = repoBirthPath(verb, verbArgs, opts.cwd);
    if (p && !isFeedbackAttemptClonePath(p)) repoBirthObserver(p, `${verb}:${opts.operation}`.slice(0, 80));
  } catch { /* @silent-fallback-ok — the observer is a signal; the git command already succeeded */ }
}

// ── Errors ─────────────────────────────────────────────────────────

export class SafeGitExecutorError extends Error {
  readonly code = 'INSTAR_SAFE_GIT_EXECUTOR';
  constructor(message: string) {
    super(message);
    this.name = 'SafeGitExecutorError';
  }
}

// ── The funnel ──────────────────────────────────────────────────────

export class SafeGitExecutor {
  /**
   * Synchronous destructive git execution.
   *
   * 1. Extract the verb and ALL target directories from args + opts.cwd.
   * 2. Refuse an unclassified verb or a refused form, before anything else, on every surface.
   * 3. Canonicalize each target and call assertNotInstarSourceTree on each.
   * 4. Verify the invocation classifies as a write. Reads throw — callers must
   *    use readSync.
   * 5. Strip env denylist; inject GIT_CONFIG_GLOBAL/SYSTEM=/dev/null.
   * 6. Spawn git via execFileSync; return stdout.
   *
   * Throws SourceTreeGuardError if any target is the instar source tree and the
   * verb is classified.
   * Throws SafeGitExecutorError on classification mismatch or arg errors.
   */
  static execSync(args: readonly string[], opts: SafeGitOptions): string {
    const { verb, verbIndex, targets: rawTargets } = extractVerbAndTargets(args, opts.cwd);
    const targets = withLocalVerifyTargets(rawTargets, opts);
    const verbArgs = args.slice(verbIndex + 1);
    const invocation = classifyGitInvocation(verb, verbArgs);
    refuseUnrunnable(invocation, verb, opts, targets);

    // Run source-tree assertion against every target — unless the caller
    // explicitly opted into the narrow data-pull allowlist (fetch / etc.)
    // for the documented LAYER B + LAYER C canonical-ref read path. See
    // SafeGitOptions.sourceTreeReadOk for the rationale.
    if (!isSourceTreeCheckBypassed(verb, verbArgs, invocation, opts, targets)) {
      runSourceTreeChecks(targets, opts.operation, 'git', verb);
    } else {
      audit('git', opts.operation, verb, targets[0], 'allowed', 'sourceTree-bypass');
    }

    // Verb classification.
    const shapeChecked = GIT_VERB_CLASSES.get(verb) === 'shape';
    if (invocation === 'read' && shapeChecked) {
      // The verb is ambiguous and the shape is read-only — caller used the
      // wrong method. Fail loud rather than silently allow.
      audit('git', opts.operation, verb, targets[0], 'denied', 'read-only-shape-via-execSync');
      throw new SafeGitExecutorError(
        `SafeGitExecutor.execSync called with read-only shape '${verb} ${verbArgs.join(' ')}' — use SafeGitExecutor.readSync instead.`,
      );
    }
    if (invocation === 'read') {
      // Pure read-only verb routed through execSync.
      audit('git', opts.operation, verb, targets[0], 'denied', 'readonly-verb-via-execSync');
      throw new SafeGitExecutorError(
        `SafeGitExecutor.execSync called with read-only verb '${verb}' — use SafeGitExecutor.readSync instead.`,
      );
    }

    const env = gitChildEnv(opts);

    let stdout: string;
    const blockingToken = blockingStart(gitKind(verb), `${verb} ${opts.operation}`);
    try {
      stdout = execFileSync('git', args as string[], {
        cwd: opts.cwd,
        stdio: opts.stdio ?? 'pipe',
        encoding: opts.encoding ?? 'utf-8',
        timeout: opts.timeout ?? 30000,
        env,
        input: opts.input,
        maxBuffer: opts.maxBuffer ?? 10 * 1024 * 1024,
      }) as string;
      blockingEnd(blockingToken, 'ok');
    } catch (err) {
      blockingEnd(blockingToken, 'error');
      audit('git', opts.operation, verb, targets[0], 'denied', `subprocess-error: ${(err as Error).message}`);
      throw err;
    }
    audit('git', opts.operation, verb, targets[0], 'allowed');
    noteRepoBirth(verb, verbArgs, opts);
    return stdout || '';
  }

  /**
   * Async/streaming variant. Same guard semantics as execSync.
   */
  static spawn(args: readonly string[], opts: SafeGitOptions): ChildProcess {
    const { verb, verbIndex, targets: rawTargets } = extractVerbAndTargets(args, opts.cwd);
    const targets = withLocalVerifyTargets(rawTargets, opts);
    const verbArgs = args.slice(verbIndex + 1);
    const invocation = classifyGitInvocation(verb, verbArgs);
    refuseUnrunnable(invocation, verb, opts, targets);
    if (!isSourceTreeCheckBypassed(verb, verbArgs, invocation, opts, targets)) {
      runSourceTreeChecks(targets, opts.operation, 'git', verb);
    } else {
      audit('git', opts.operation, verb, targets[0], 'allowed', 'sourceTree-bypass');
    }

    const shapeChecked = GIT_VERB_CLASSES.get(verb) === 'shape';
    if (invocation === 'read' && shapeChecked) {
      audit('git', opts.operation, verb, targets[0], 'denied', 'read-only-shape-via-spawn');
      throw new SafeGitExecutorError(
        `SafeGitExecutor.spawn called with read-only shape '${verb}' — use SafeGitExecutor.readSync instead.`,
      );
    }
    if (invocation === 'read') {
      audit('git', opts.operation, verb, targets[0], 'denied', 'readonly-verb-via-spawn');
      throw new SafeGitExecutorError(
        `SafeGitExecutor.spawn called with read-only verb '${verb}' — use SafeGitExecutor.readSync instead.`,
      );
    }

    const env = gitChildEnv(opts);
    const spawnOpts: SpawnOptions = {
      cwd: opts.cwd,
      stdio: opts.stdio ?? 'pipe',
      env,
      ...(opts.detached === true ? { detached: true } : {}),
    };
    audit('git', opts.operation, verb, targets[0], 'allowed');
    const child = nodeSpawn('git', args as string[], spawnOpts);
    if (verb === 'init' || verb === 'clone') child.once('close', (code) => { if (code === 0) noteRepoBirth(verb, verbArgs, opts); });
    return child;
  }

  /**
   * Streaming read-only variant. It preserves the same classification, source-
   * tree guard, environment scrubbing, and audit funnel as `readSync`, while
   * leaving stdout consumption and process completion checks to the caller.
   */
  static readStream(args: readonly string[], opts: SafeGitOptions): ChildProcess {
    const parsed = parseVerb(args);
    const { verb, verbIndex, targets: rawTargets } = extractVerbAndTargets(args, opts.cwd);
    const targets = withLocalVerifyTargets(rawTargets, opts);
    const verbArgs = args.slice(verbIndex + 1);
    const invocation = classifyGitInvocation(verb, verbArgs);
    refuseUnrunnable(invocation, verb, opts, targets);
    const shapeChecked = GIT_VERB_CLASSES.get(verb) === 'shape';
    if (invocation === 'write' && shapeChecked) {
      audit('git', opts.operation, verb, targets[0], 'denied', 'destructive-shape-via-readStream');
      throw new SafeGitExecutorError(
        `SafeGitExecutor.readStream called with destructive shape '${verb} ${verbArgs.join(' ')}' — use SafeGitExecutor.spawn instead.`,
      );
    }
    if (invocation === 'write') {
      audit('git', opts.operation, verb, targets[0], 'denied', 'destructive-verb-via-readStream');
      throw new SafeGitExecutorError(
        `SafeGitExecutor.readStream called with destructive verb '${verb}' — use SafeGitExecutor.spawn instead.`,
      );
    }
    refuseReadSurfaceOverrides(parsed.configOverrides, opts, verb, targets);
    if (!isSourceTreeCheckBypassed(verb, verbArgs, invocation, opts, targets)) {
      runSourceTreeChecks(targets, opts.operation, 'git', verb);
    } else {
      audit('git', opts.operation, verb, targets[0], 'allowed', 'sourceTree-bypass');
    }

    const env = gitChildEnv(opts);
    audit('git', opts.operation, verb, targets[0], 'allowed');
    return nodeSpawn('git', args as string[], {
      cwd: opts.cwd,
      stdio: opts.stdio ?? 'pipe',
      env,
      timeout: opts.timeout ?? 30000,
      killSignal: 'SIGKILL',
    });
  }

  /**
   * Awaited read for server request paths, where `readSync` would hold the
   * main thread for the whole git run. It goes through `readStream`, so the
   * checks, the audit and the timeout kill are that method's, not copies. A
   * refusal rejects with the error `readStream` throws. `opts.input`,
   * `opts.stdio` and `opts.encoding` are not supported (utf-8 text only).
   */
  static read(args: readonly string[], opts: SafeGitOptions): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const child = SafeGitExecutor.readStream(args, { ...opts, stdio: 'pipe' });
      const maxBuffer = opts.maxBuffer ?? 10 * 1024 * 1024;
      let stdout = '';
      // Decode as a stream: a multi-byte character split across two chunks
      // would otherwise come out as two broken characters in a path.
      child.stdout?.setEncoding('utf8');
      child.stdout?.on('data', (chunk: string) => {
        stdout += chunk;
        if (stdout.length > maxBuffer) {
          // Same bound readSync has: an unbounded listing must not grow in memory.
          child.kill('SIGKILL');
          reject(new Error(`SafeGitExecutor.read: output over ${maxBuffer} characters (${opts.operation})`));
        }
      });
      // An unread stderr pipe fills up and stalls git until the timeout.
      child.stderr?.resume();
      child.once('error', reject);
      // Failure settles on 'exit', not 'close': a killed git must reject even
      // if a process it started still holds the output pipe open.
      let grace: NodeJS.Timeout | undefined;
      child.once('exit', (code, signal) => {
        if (code !== 0) {
          child.stdout?.destroy();
          child.stderr?.destroy();
          reject(new Error(`SafeGitExecutor.read: git exited ${code ?? signal} (${opts.operation})`));
          return;
        }
        // git exited 0. 'close' normally follows at once. It never comes when a
        // process git started (fsmonitor daemon, a hook, an ssh master) still
        // holds the pipe, and the timeout cannot help because git is gone. So
        // after a short grace, plus one more pass of pending pipe reads (the
        // setImmediate: a stalled event loop must not cut the output short),
        // settle with what git wrote. Without this one stuck call holds the
        // caller and every sweep queued behind it until restart.
        grace = setTimeout(() => setImmediate(() => {
          child.stdout?.destroy();
          child.stderr?.destroy();
          resolve(stdout);
        }), 500);
      });
      child.once('close', (code) => {
        clearTimeout(grace);
        if (code === 0) resolve(stdout);
      });
    });
  }

  /**
   * Read-only escape valve. Runs `git <args>` after verifying:
   *   - The invocation classifies `read` (see the guarantee on READONLY_GIT_VERBS).
   *   - Every pre-verb `-c` and every key of `opts.env` is on the read-surface admit lists.
   *   - assertNotInstarSourceTree passes against every target (defense-in-depth
   *     against repo-local aliases that could rebind a "read-only" verb).
   */
  static readSync(args: readonly string[], opts: SafeGitOptions): string {
    const parsed = parseVerb(args);
    const { verb, verbIndex, targets: rawTargets } = extractVerbAndTargets(args, opts.cwd);
    const targets = withLocalVerifyTargets(rawTargets, opts);

    // Verb classification first, BEFORE source-tree check, so callers
    // misusing this method get a clear "use execSync" error rather than
    // a guard error first.
    const verbArgs = args.slice(verbIndex + 1);
    const invocation = classifyGitInvocation(verb, verbArgs);
    refuseUnrunnable(invocation, verb, opts, targets);
    const shapeChecked = GIT_VERB_CLASSES.get(verb) === 'shape';
    if (invocation === 'write' && shapeChecked) {
      audit('git', opts.operation, verb, targets[0], 'denied', 'destructive-shape-via-readSync');
      throw new SafeGitExecutorError(
        `SafeGitExecutor.readSync called with destructive shape '${verb} ${verbArgs.join(' ')}' — use SafeGitExecutor.execSync instead.`,
      );
    }
    if (invocation === 'write') {
      audit('git', opts.operation, verb, targets[0], 'denied', 'destructive-verb-via-readSync');
      throw new SafeGitExecutorError(
        `SafeGitExecutor.readSync called with destructive verb '${verb}' — use SafeGitExecutor.execSync instead.`,
      );
    }
    refuseReadSurfaceOverrides(parsed.configOverrides, opts, verb, targets);

    // Defense-in-depth: source-tree check on the read path too — UNLESS the
    // caller opted into the narrow read-tier allowlist (the LAYER B/C
    // canonical-ref read path that legitimately operates against the agent's
    // own instar checkout). See SafeGitOptions.sourceTreeReadOk.
    if (!isSourceTreeCheckBypassed(verb, verbArgs, invocation, opts, targets)) {
      runSourceTreeChecks(targets, opts.operation, 'git', verb);
    } else {
      audit('git', opts.operation, verb, targets[0], 'allowed', 'sourceTree-bypass');
    }

    const env = gitChildEnv(opts);
    let stdout: string;
    const blockingToken = blockingStart(gitKind(verb), `${verb} ${opts.operation}`);
    try {
      stdout = execFileSync('git', args as string[], {
        cwd: opts.cwd,
        stdio: opts.stdio ?? 'pipe',
        encoding: opts.encoding ?? 'utf-8',
        timeout: opts.timeout ?? 30000,
        env,
        input: opts.input,
        maxBuffer: opts.maxBuffer ?? 10 * 1024 * 1024,
      }) as string;
      blockingEnd(blockingToken, 'ok');
    } catch (err) {
      blockingEnd(blockingToken, 'error');
      audit('git', opts.operation, verb, targets[0], 'denied', `subprocess-error: ${(err as Error).message}`);
      throw err;
    }
    audit('git', opts.operation, verb, targets[0], 'allowed');
    return stdout || '';
  }

  /**
   * Verb-aware dispatcher. A write goes to execSync and everything else to
   * readSync, which makes the real decision. Use this from generic git()
   * helpers that take dynamic args and don't know at the call site whether
   * the verb is destructive. It finds the verb past any pre-verb flags
   * (`-C`, `-c`, `--git-dir`, ...), without resolving paths.
   */
  static run(args: readonly string[], opts: SafeGitOptions): string {
    const { verb, verbIndex } = parseVerb(args);
    if (classifyGitInvocation(verb, args.slice(verbIndex + 1)) === 'write') {
      return SafeGitExecutor.execSync(args, opts);
    }
    return SafeGitExecutor.readSync(args, opts);
  }
}

/**
 * The one refusal for an invocation no surface will run: a verb outside
 * GIT_VERB_CLASSES, or a `refused` form. Every surface calls it first.
 */
function refuseUnrunnable(
  invocation: GitInvocationClass,
  verb: string,
  opts: SafeGitOptions,
  targets: readonly string[],
): void {
  if (invocation === 'unclassified') {
    audit('git', opts.operation, verb, targets[0], 'denied', 'unclassified-verb');
    throw new SafeGitExecutorError(
      `SafeGitExecutor: git verb '${verb}' is not classified. It is not in GIT_VERB_CLASSES, so no surface will run it. Adding a verb is a reviewed change to that table.`,
    );
  }
  if (invocation === 'refused') {
    audit('git', opts.operation, verb, targets[0], 'denied', 'program-running-form');
    throw new SafeGitExecutorError(
      `SafeGitExecutor: 'git ${verb}' in this form is refused on every surface: it runs a program or is outside the verb's known read form. Changing that is a reviewed change to its read grammar.`,
    );
  }
}

/**
 * Pre-verb `-c` values a read surface admits, as exact strings. Each switches
 * something off or pins a safe default; none supplies a command line (`false` and `cat` are fixed harmless binaries).
 * Exactly the pairs in HARDENED_GIT_CONFIG (executorPorts.ts), so that list can
 * always be used on a read surface.
 */
export const READ_SURFACE_CONFIG_ADMITTED: ReadonlySet<string> = new Set([
  // HARDENED_GIT_CONFIG
  'core.hooksPath=/dev/null',
  'core.fsmonitor=false',
  'diff.external=',
  'core.pager=cat',
  'commit.gpgsign=false',
  'tag.gpgsign=false',
  'core.attributesFile=/dev/null',
  'protocol.file.allow=never',
  'submodule.recurse=false',
  'core.sshCommand=false',
  'core.protectHFS=true',
  'core.protectNTFS=true',
]);

/**
 * `opts.env` keys a caller may add or change on a read surface. Admit-list, not
 * deny-list: a caller-set HOME or XDG_CONFIG_HOME would choose a config file,
 * GIT_TRACE* write files, and GIT_EXTERNAL_DIFF / GIT_PAGER / GIT_SSH_COMMAND
 * name programs. A key whose value equals the inherited process environment is
 * the host's, not the caller's, and is not judged here.
 */
export const READ_SURFACE_ENV_ADMITTED: ReadonlySet<string> = new Set([
  'LANG',
  'LANGUAGE',
  'LC_ALL',
  'LC_MESSAGES',
  'GIT_TERMINAL_PROMPT',
  'GIT_OPTIONAL_LOCKS',
  'GIT_CONFIG_NOSYSTEM',
]);

/**
 * Read surfaces only: refuse a pre-verb `-c` outside READ_SURFACE_CONFIG_ADMITTED
 * and a caller-added or caller-changed `opts.env` key outside READ_SURFACE_ENV_ADMITTED. The message
 * names the key, never the value. The inherited process environment is the
 * host's and is not checked here.
 */
function refuseReadSurfaceOverrides(
  configOverrides: readonly string[],
  opts: SafeGitOptions,
  verb: string,
  targets: readonly string[],
): void {
  for (const pair of configOverrides) {
    if (READ_SURFACE_CONFIG_ADMITTED.has(pair)) continue;
    const eq = pair.indexOf('=');
    const key = eq >= 0 ? pair.slice(0, eq) : pair;
    audit('git', opts.operation, verb, targets[0], 'denied', 'read-surface-config-not-admitted');
    throw new SafeGitExecutorError(
      `SafeGitExecutor: '-c ${key}=…' is not admitted on a read surface. A read may only pass the switch-off values in READ_SURFACE_CONFIG_ADMITTED.`,
    );
  }
  for (const [key, value] of Object.entries(opts.env ?? {})) {
    if (value === process.env[key]) continue; // inherited, not the caller's
    if (READ_SURFACE_ENV_ADMITTED.has(key)) continue;
    // An empty allowlist disables every transport, including implicit partial-clone fetches.
    if (key === 'GIT_ALLOW_PROTOCOL' && value === '') continue;
    audit('git', opts.operation, verb, targets[0], 'denied', 'read-surface-env-not-admitted');
    throw new SafeGitExecutorError(
      `SafeGitExecutor: env ${key} is not admitted on a read surface. A read may only add or change the variables in READ_SURFACE_ENV_ADMITTED.`,
    );
  }
}

/**
 * The source-tree opt-outs. `sourceTreeReadOk` applies only to a read-tier verb
 * whose invocation classifies `read`, or to `fetch` (the one data-pull verb it
 * was written for). A write form of a read-tier verb gets the guard (EVO-029).
 */
function isSourceTreeCheckBypassed(
  verb: string,
  verbArgs: readonly string[],
  invocation: GitInvocationClass,
  opts: SafeGitOptions,
  targets: readonly string[] = [],
): boolean {
  if (
    opts.sourceTreeReadOk &&
    SOURCE_TREE_READ_TIER_VERBS.has(verb) &&
    (invocation === 'read' || verb === 'fetch')
  ) {
    return true;
  }
  if (opts.feedbackAttemptCloneOk && isFeedbackAttemptCloneInvocation(verb, verbArgs, targets)) return true;
  if (opts.localVerifyCloneOk && isLocalVerifyCloneInvocation(verb, verbArgs, targets, opts)) return true;
  if (opts.sourceTreeWorktreeManagerOk && isSourceTreeWorktreeManagerInvocation(verb, verbArgs)) {
    return true;
  }
  return false;
}

// Every clone the executor makes with createClone: the workspace, the publish clone, and the base,
// head, gate and reference check clones (attemptPaths in FeedbackExecutorService). Missing -head, the
// head check's base-ref pin was refused as the source tree and every verified attempt stalled in
// `verifying` (2026-11-29, attempt feedback-66f8c06c:a6, tick result `degraded`).
const FEEDBACK_ATTEMPT_CLONE_DIR = /^feedback-[a-z0-9-]+-a\d+(-publish|-base|-head|-gate|-reference)?$/;
const FEEDBACK_ATTEMPT_CLONE_VERBS: ReadonlySet<string> = new Set([
  'checkout', 'add', 'commit', 'push', 'status', 'diff', 'rev-parse', 'ls-files', 'log', 'show', 'cat-file',
]);

/**
 * `update-ref <ref> <sha>` in an attempt clone, only to pin `main` (local or origin's) at the attempt's
 * full 40-hex base SHA. An attempt clone is cloned from the agent home, so its `origin/main` is the
 * home's LOCAL `main`, which can be months behind (2026-11-28: 2,755 commits); every lint that diffs
 * against `origin/main` then saw that whole span as new and the base lint gate failed. No flags, no
 * old-value, no delete, no other ref.
 */
export function isAttemptBaseRefPin(verbArgs: readonly string[]): boolean {
  return verbArgs.length === 2
    && (verbArgs[0] === 'refs/remotes/origin/main' || verbArgs[0] === 'refs/heads/main')
    && /^[0-9a-f]{40}$/.test(verbArgs[1]);
}

/** True when `target` is an executor attempt clone (or inside one): `<…>/.worktrees/feedback-<slug>-a<n>[-publish|-base|-head|-gate|-reference]/…`. */
export function isFeedbackAttemptClonePath(target: string): boolean {
  const parts = path.resolve(target).split(path.sep);
  for (let i = parts.length - 1; i > 0; i--) {
    if (FEEDBACK_ATTEMPT_CLONE_DIR.test(parts[i]) && parts[i - 1] === '.worktrees') return true;
  }
  return false;
}

function isFeedbackAttemptCloneInvocation(verb: string, verbArgs: readonly string[], targets: readonly string[]): boolean {
  if (targets.length === 0 || !targets.every((t) => isFeedbackAttemptClonePath(t))) return false;
  if (verb === 'config') return isWorktreeIdentityConfigWrite(verbArgs);
  if (verb === 'checkout') return verbArgs.includes('--detach') && !verbArgs.some((a) => a === '--' || a.startsWith('-b') || a === '-B' || a === '--orphan');
  if (verb === 'update-ref') return isAttemptBaseRefPin(verbArgs);
  return FEEDBACK_ATTEMPT_CLONE_VERBS.has(verb);
}

const LOCAL_VERIFY_CLONE_VERBS: ReadonlySet<string> = new Set([
  'fetch', 'merge-tree', 'commit-tree', 'update-ref', 'checkout', 'diff', 'merge-base', 'status',
  // Reads the orchestrator needs over the merge tree (file text, object checks).
  'show', 'rev-parse', 'cat-file', 'ls-tree',
  // The independent-review head binding (spec §2, amended 2026-10-22) reads
  // `git log <base>..<head> -- <paths>` in the bare clone. Missing here, every
  // flagged PR was refused `trace-commit-unreadable` (found 2026-10-23, PR #2326).
  'log',
]);

/** Realpath of `p`, or of its nearest existing ancestor joined with the rest (for paths not yet created). */
function realpathOrAncestor(p: string): string {
  let cur = path.resolve(p);
  const rest: string[] = [];
  for (;;) {
    try {
      return path.join(fs.realpathSync(cur), ...rest);
    } catch {
      const parent = path.dirname(cur);
      if (parent === cur) return path.resolve(p);
      rest.unshift(path.basename(cur));
      cur = parent;
    }
  }
}

/** True when `target`'s realpath is `verifyRoot`'s realpath or below it. */
/**
 * A verify root is admitted only in its expected shape: an absolute path ending in
 * `.worktrees/.verify` whose `.verify` entry is a real directory, not a symlink. A root
 * that is (or resolves to) anything else — the agent home itself, a symlink into the
 * source tree — would exempt that whole tree from SourceTreeGuard. Missing is fine
 * (the orchestrator creates it).
 */
export function isWellFormedLocalVerifyRoot(verifyRoot: string): boolean {
  if (!verifyRoot || !path.isAbsolute(verifyRoot)) return false;
  const norm = path.resolve(verifyRoot);
  if (path.basename(norm) !== '.verify' || path.basename(path.dirname(norm)) !== '.worktrees') return false;
  try {
    if (fs.lstatSync(norm).isSymbolicLink()) return false;
  } catch {
    return true; // @silent-fallback-ok — absent root: nothing to escape through; the orchestrator creates it as a real directory
  }
  const real = realpathOrAncestor(norm);
  return path.basename(real) === '.verify' && path.basename(path.dirname(real)) === '.worktrees';
}

export function isLocalVerifyClonePath(target: string, verifyRoot: string): boolean {
  if (!isWellFormedLocalVerifyRoot(verifyRoot)) return false;
  const root = realpathOrAncestor(verifyRoot);
  const t = realpathOrAncestor(target);
  return t === root || t.startsWith(root + path.sep);
}

/** The three env keys the carve-out sets itself (overriding the denylist for them only). */
function localVerifyEnv(scope: LocalVerifyCloneScope): Record<string, string> {
  const env: Record<string, string> = {
    GIT_DIR: path.resolve(scope.gitDir),
    GIT_CEILING_DIRECTORIES: path.dirname(realpathOrAncestor(scope.verifyRoot)),
  };
  if (scope.workTree) env.GIT_WORK_TREE = path.resolve(scope.workTree);
  return env;
}

/** The env a git child runs with: sanitized, plus the carve-out's discovery pins when opted in. */
function gitChildEnv(opts: SafeGitOptions): NodeJS.ProcessEnv {
  const env = sanitizeEnv(opts.env, opts.cwd);
  if (opts.localVerifyCloneOk) Object.assign(env, localVerifyEnv(opts.localVerifyCloneOk));
  return env;
}

/** The explicit git dir and work tree are targets too (checked by the guard when not bypassed). */
function withLocalVerifyTargets(targets: string[], opts: SafeGitOptions): string[] {
  const scope = opts.localVerifyCloneOk;
  if (!scope) return targets;
  const extra = [scope.gitDir, ...(scope.workTree ? [scope.workTree] : [])].map((t) => canonicalize(t));
  return dedupeTargets([...targets, ...extra]);
}

function isLocalVerifyCloneInvocation(
  verb: string, verbArgs: readonly string[], targets: readonly string[], opts: SafeGitOptions,
): boolean {
  const scope = opts.localVerifyCloneOk;
  if (!scope) return false;
  const root = scope.verifyRoot;
  const inRoot = (t: string) => isLocalVerifyClonePath(t, root);
  if (targets.length === 0 || !targets.every(inRoot)) return false;
  if (!inRoot(scope.gitDir) || (scope.workTree !== undefined && !inRoot(scope.workTree))) return false;
  const cwd = opts.cwd ?? process.cwd();
  const positional = (from: number) => verbArgs.slice(from).filter((a) => !a.startsWith('-'));

  let allowed: boolean;
  if (verb === 'worktree') {
    const sub = verbArgs.find((a) => !a.startsWith('-'));
    // `list` is a pure read: the orphan sweep needs it to see which run checkouts its own
    // clone registered. Missing here, every sweep on an agent home that is itself a checkout
    // was refused and run checkouts cut short were never removed (Studio, 2026-12-10).
    if (sub !== 'add' && sub !== 'remove' && sub !== 'prune' && sub !== 'list') return false;
    // `remove --force` is denied: the verifier falls back to a scoped directory delete +
    // `worktree prune` instead, so there is no case that needs git to discard a dirty tree.
    if (sub === 'remove' && verbArgs.some((a) => /^--force(=|$)/.test(a) || /^-f/.test(a))) return false;
    const rest = positional(verbArgs.indexOf(sub) + 1);
    // Path args resolve against the invocation cwd, then realpath, before the scope check.
    if ((sub === 'add' || sub === 'remove') && (rest.length === 0 || !inRoot(path.resolve(cwd, rest[0])))) return false;
    allowed = true;
  } else if (verb === 'init') {
    // Init creates the repo, so there is nothing to probe yet; the dir must be the pinned GIT_DIR.
    const dirs = positional(0);
    return verbArgs.includes('--bare') && dirs.every((a) => path.resolve(cwd, a) === path.resolve(scope.gitDir));
  } else if (verb === 'config') {
    allowed = isReadOnlyConfigInvocation(verbArgs) === 'read' || isWorktreeIdentityConfigWrite(verbArgs);
  } else {
    allowed = LOCAL_VERIFY_CLONE_VERBS.has(verb);
  }
  if (!allowed) return false;
  return localVerifyGitDirResolvesInside(opts, scope);
}

/** Probe: with the same cwd and env, does git resolve its repository inside verifyRoot? */
function localVerifyGitDirResolvesInside(opts: SafeGitOptions, scope: LocalVerifyCloneScope): boolean {
  try {
    const out = withSyncOp(() => execFileSync('git', ['rev-parse', '--absolute-git-dir'], {
      cwd: opts.cwd, env: gitChildEnv(opts), encoding: 'utf-8', timeout: 10_000, stdio: ['ignore', 'pipe', 'ignore'],
    }) as string);
    const resolved = out.trim();
    return resolved !== '' && isLocalVerifyClonePath(resolved, scope.verifyRoot);
  } catch {
    // @silent-fallback-ok: an unresolvable repository is refused by the normal guard.
    return false;
  }
}

function isSourceTreeWorktreeManagerInvocation(verb: string, verbArgs: readonly string[]): boolean {
  switch (verb) {
    case 'rev-parse':
    case 'check-ref-format':
    case 'show-ref':
      return true;
    case 'symbolic-ref':
      // Read forms only: a write form of symbolic-ref gets the source-tree guard (EVO-029).
      return classifyGitInvocation(verb, verbArgs) === 'read';
    case 'config':
      return isReadOnlyConfigInvocation(verbArgs) === 'read'
        || isWorktreeIdentityConfigWrite(verbArgs)
        || isHuskyHooksPathRepair(verbArgs);
    case 'worktree':
      return isAllowedWorktreeManagerSubcommand(verbArgs);
    default:
      return false;
  }
}

/**
 * The two writes `ensureHuskyHooksActive` needs so a checkout's hooks run:
 * point core.hooksPath at exactly `.husky/_` (husky's own value), or drop a
 * per-worktree core.hooksPath override. Nothing else: no other value, key,
 * scope or flag. Without these, a checkout with copied shims and an empty or
 * foreign hooksPath commits with no checks (27 Nov, commit 981c5835).
 */
function isHuskyHooksPathRepair(verbArgs: readonly string[]): boolean {
  if (verbArgs.length === 2) return verbArgs[0] === 'core.hooksPath' && verbArgs[1] === '.husky/_';
  if (verbArgs.length === 3) {
    return verbArgs[0] === '--worktree' && verbArgs[1] === '--unset' && verbArgs[2] === 'core.hooksPath';
  }
  return false;
}

function isWorktreeIdentityConfigWrite(verbArgs: readonly string[]): boolean {
  if (verbArgs.length !== 2) return false;
  return verbArgs[0] === 'user.name' || verbArgs[0] === 'user.email';
}

/**
 * Worktree subcommands the worktree-manager / AgentWorktreeReaper may run against
 * the instar source tree:
 *  - `add` / `prune` — the `instar worktree create` lifecycle (unchanged).
 *  - `list`           — pure read; the reaper enumerates worktrees to evaluate.
 *  - `remove`         — the reaper reclaims a merged+clean+idle worktree, but ONLY
 *                       in its SAFE form. `git worktree remove` without `--force`
 *                       refuses to delete a worktree with uncommitted changes or a
 *                       lock, so it can never destroy in-flight work. `--force`/`-f`
 *                       is explicitly denied here — that is the one form that could.
 */
function isAllowedWorktreeManagerSubcommand(verbArgs: readonly string[]): boolean {
  const subcommand = verbArgs.find((arg) => !arg.startsWith('-'));
  if (subcommand === 'add' || subcommand === 'prune' || subcommand === 'list') return true;
  if (subcommand === 'remove') {
    // Only the non-forced form. --force can delete a dirty worktree (data loss),
    // so it must still trip the source-tree guard. Deny ANY force-ish token shape
    // (`--force`, `--force=1`, `-f`, `-fxyz`) rather than relying on git's own
    // parser to reject lookalikes — the guard stays self-sufficient even if git's
    // argument parsing changes. `worktree remove` has no other `-f`-prefixed flag.
    return !verbArgs.some((arg) => /^--force(=|$)/.test(arg) || /^-f/.test(arg));
  }
  return false;
}

function runSourceTreeChecks(
  targets: readonly string[],
  operation: string,
  executor: 'git' | 'fs',
  verb: string | undefined,
): void {
  for (const t of targets) {
    try {
      assertNotInstarSourceTree(t, operation);
    } catch (err) {
      if (err instanceof SourceTreeGuardError) {
        audit(executor, operation, verb, t, 'denied', err.message);
      }
      throw err;
    }
  }
}

function audit(
  executor: 'git' | 'fs',
  operation: string,
  verb: string | undefined,
  target: string,
  outcome: 'allowed' | 'denied',
  reason?: string,
): void {
  const entry: AuditEntry = {
    timestamp: new Date().toISOString(),
    executor,
    operation,
    target,
    outcome,
    caller: captureCallerFrame(),
  };
  if (verb !== undefined) entry.verb = verb;
  if (reason !== undefined) entry.reason = reason;
  appendAuditEntry(entry);
}

// ── Internal helpers exported for tests only ────────────────────────

/** @internal — exposed for SafeGitExecutor.test.ts */
export const _internal = {
  extractVerbAndTargets,
  parseVerb,
  isReadOnlyShape,
  scanReadGrammar,
  GIT_VERB_CLASS_ENTRIES,
  sanitizeEnv,
  GIT_ENV_DENYLIST,
  repoHasLocalIdentity,
  _resetLocalIdentityCacheForTest,
  _resetCredentialAuditDedupeForTest,
  _resetAuditPackageFallbackNoteForTest,
  configGet,
};

// Suppress unused-export warnings for the convenience re-exports. The
// test suite imports these symbols.
export { SourceTreeGuardError };
// fileURLToPath import kept available for future use; no current consumers.
void fileURLToPath;
