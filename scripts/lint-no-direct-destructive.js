#!/usr/bin/env node
/**
 * lint-no-direct-destructive.js — refuses direct destructive git/fs callsites.
 *
 * Implements AC-3 / AC-5 / AC-6 / AC-7 from
 * docs/specs/COMPREHENSIVE-DESTRUCTIVE-TOOL-CONTAINMENT-SPEC.md.
 *
 * The funnels (`src/core/SafeGitExecutor.ts`, `src/core/SafeFsExecutor.ts`)
 * are the only modules in the codebase allowed to call:
 *   - `child_process.execFileSync('git', ...)` / `execSync('git ...')` /
 *     `spawn('git', ...)` / `spawnSync('git', ...)` / `exec('git ...')`
 *   - `fs.rm` / `fs.rmSync` / `fs.unlink` / `fs.unlinkSync` / `fs.rmdir` /
 *     `fs.rmdirSync` (and their `fs/promises` counterparts)
 *   - `simpleGit(...)` from the `simple-git` package
 *
 * This script AST-walks every `.ts`/`.tsx`/`.js`/`.mjs`/`.cjs` file in
 * `src/`, `tests/`, `scripts/` (configurable via CLI args) and flags
 * violations.
 *
 * It also greps `.sh` files and the `scripts` section of `package.json`
 * for direct destructive `git <verb>` invocations (closed verb list).
 *
 * Exit codes:
 *   0 — every enumerated target file was inspected and none has a violation.
 *   1 — at least one violation.
 *   2 — could not inspect: NONE of the scanned files parsed (an environment
 *       problem, e.g. a missing `typescript`), or SOME target file could not be
 *       read or parsed (or a directory could not be listed) and no violation was
 *       found elsewhere. Each uninspected path is printed with its reason.
 *       Distinct from 1 on purpose — "I could not look" is not "I looked and
 *       found nothing".
 *
 * Usage:
 *   node scripts/lint-no-direct-destructive.js                # full repo
 *   node scripts/lint-no-direct-destructive.js --staged       # staged files only
 *   node scripts/lint-no-direct-destructive.js path1 path2    # specific files
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Avoid importing typescript at module top — it's a heavy dep. We require it
// only when a TS file actually needs parsing.
let _ts = null;
function ts() {
  // Test hook for the parsed-nothing refusal below. It can ONLY force the
  // fail-closed path (every file fails to parse → the run refuses to report
  // clean); there is no flag here that can make this lint pass something it
  // would otherwise flag. Without it the refusal would be untested, which is
  // the failure mode this whole guard exists to prevent.
  if (process.env.INSTAR_LINT_FORCE_PARSE_FAILURE === '1') {
    throw new Error('forced parse failure (INSTAR_LINT_FORCE_PARSE_FAILURE=1)');
  }
  if (_ts) return _ts;
  _ts = require('typescript');
  return _ts;
}
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

// ── Allowlist (closed) ─────────────────────────────────────────────

/**
 * Files that may legitimately call destructive git/fs primitives directly.
 * Adding entries requires a spec change.
 */
const ALLOWLIST = new Set([
  'src/core/SafeGitExecutor.ts',
  'src/core/SafeFsExecutor.ts',
  'tests/unit/SafeGitExecutor.test.ts',
  'tests/unit/SafeFsExecutor.test.ts',
  // Shared vitest setup: removes ITS OWN mkdtemp CODEX_HOME dir (under
  // os.tmpdir()) at process exit. It cannot import SafeFsExecutor: setupFiles
  // run before every test module, so the import would cache src/core + the
  // real node:child_process ahead of any test's vi.mock and silently un-mock
  // child_process suite-wide (observed 2026-10-20: GitSync, ProfileCompiler,
  // server-supervisor-preflight all went red). Same tmpdir-only class as the
  // tmux-resilience entries below.
  'tests/vitest-setup.ts',
  // The shadow-restore helper runs when the shadow install (and so SafeFsExecutor) is
  // gone, so it is standard-library only. It removes only its OWN mkdtemp staging
  // folder from the same run and a stale lock file it owns; install copies are copied
  // or set aside, never removed. (Spec: docs/specs/watchdog-heal-keeps-version.md.)
  'src/templates/scripts/instar-shadow-restore.mjs',
  // tmux-event-loop-resilience Increment 1 tests: per-test cleanup of
  // mkdtempSync dirs under os.tmpdir() (the cross-process marker round-trip
  // needs a real on-disk mirror dir; the e2e needs a throwaway stateDir). The
  // targets are os.tmpdir paths, never the source tree. Routing through
  // SafeFsExecutor.safeRmSync would write an audit entry per teardown call —
  // worse noise than a scoped allowlist entry for a test's own tmpdir cleanup.
  // (Spec: docs/specs/tmux-event-loop-resilience.md, Step 8.)
  'tests/unit/InFlightSyncOpMarker.test.ts',
  'tests/e2e/tmux-resilience-lifecycle.test.ts',
  // The lint rule itself runs before SafeGitExecutor.ts is compiled, so it
  // needs direct execSync as a bootstrap escape. The single git call here is
  // a read-only `git diff --cached --name-only` for staged-file detection.
  'scripts/lint-no-direct-destructive.js',
  // Same bootstrap-escape pattern as lint-no-direct-destructive.js — a
  // read-only `git diff --cached --name-only` for staged-file detection.
  // Cannot depend on the TS funnel because TS is not compiled when the
  // lint runs in pre-push.
  'scripts/lint-no-direct-llm-http.js',
  // Same bootstrap-escape pattern — a read-only `git diff --cached
  // --name-only` for staged-file detection. Cannot depend on the TS funnel
  // because TS is not compiled when the lint runs in pre-push.
  'scripts/lint-no-unfunneled-topic-creation.js',
  // Same bootstrap-escape pattern (june15-headless-spawn-reroute funnel
  // lint) — read-only `git diff --cached --name-only` only.
  'scripts/lint-no-unfunneled-headless-launch.js',
  // Same bootstrap-escape pattern (fork-bomb spawn-cap funnel lint) —
  // read-only `git diff --cached --name-only` for --staged. Cannot depend on
  // the TS funnel because TS is not compiled when the lint runs in pre-push.
  'scripts/lint-no-unbounded-llm-spawn.js',
  // Same bootstrap-escape pattern (Step 4b credential-write funnel lint) —
  // read-only `git diff --cached --name-only` for --staged. Cannot depend on
  // the TS funnel because TS is not compiled when the lint runs in pre-push.
  'scripts/lint-no-unfunneled-credential-write.js',
  // Same bootstrap-escape pattern (blocking-process-scan lint, topic 21816
  // post-mortem #3) — read-only `git diff --cached --name-only` only.
  'scripts/lint-no-blocking-process-scans.js',
  // Same bootstrap-escape pattern (dev-agent dark-gate conformance lint) —
  // read-only `git diff --cached --name-only` for --staged. Cannot depend on
  // the TS funnel because TS is not compiled when the lint runs in pre-push.
  'scripts/lint-dev-agent-dark-gate.js',
  // Same bootstrap-escape pattern (LLM-attribution lint, token-audit-
  // completeness) — read-only `git diff --cached --name-only` for --staged.
  // Cannot depend on the TS funnel because TS is not compiled at pre-push.
  'scripts/lint-llm-attribution.js',
  // Same bootstrap-escape pattern (cartographer main-thread-walk lint, fix
  // instar#1069) — read-only `git diff --cached --name-only` for --staged.
  // Cannot depend on the TS funnel because TS is not compiled at pre-push.
  'scripts/lint-no-mainthread-cartographer-walk.js',
  // Same bootstrap-escape pattern (tmux sync-subprocess chokepoint lint,
  // docs/specs/tmux-event-loop-resilience.md) — a read-only `git ls-files` /
  // `git diff --cached --name-only` for staged-file detection. Cannot depend on
  // the TS funnel because TS is not compiled when the lint runs in pre-push.
  'scripts/lint-sync-subprocess-chokepoint.js',
  // Postinstall bootstrap script — runs before TypeScript is compiled and
  // before SafeFsExecutor is available. CommonJS, can't use ESM imports.
  'scripts/fix-better-sqlite3.cjs',
  // Pre-commit hook gate — runs before TS is compiled. Read-only `git diff
  // --cached` only; cannot depend on the TS funnel.
  'scripts/instar-dev-precommit.js',
  // Seamless Migration Guarantee fixture-protection gate — runs before
  // TS is compiled. Read-only `git diff --cached --name-status` only.
  'scripts/protect-migration-guarantee.js',
  // Worktree-related git hooks — run before TS is compiled.
  'scripts/worktree-precommit-gate.js',
  'scripts/worktree-commit-msg-hook.js',
  // audit-convergence-enforcement: the audit-report validator runs pre-compile
  // (imported by the precommit hook), so it can't depend on the TS SafeGitExecutor
  // funnel. All its git calls are READ-ONLY: `git rev-parse --show-toplevel` (repo
  // root), `git ls-files --error-unmatch` (standing-guard tracked check), `git
  // diff --cached --name-only` (staged set). Never a destructive git op.
  'scripts/write-audit-convergence.mjs',
  // audit-convergence tests: read-only `git rev-parse --show-toplevel` / `git
  // ls-files` to resolve the repo root for reading committed files. No mutation.
  'tests/unit/write-audit-convergence.test.ts',
  'tests/unit/audit-convergence-reports.test.ts',
  'tests/unit/audit-convergence-standard-conformance.test.ts',
  'tests/unit/iterative-converging-audit-skill-single-source.test.ts',
  // Pre-command shim that wraps git invocations from outside the safe
  // executor — bootstraps the safety check, can't be inside the funnel.
  'scripts/destructive-command-shim.js',
  // Phase 2 release-time drift classifier — runs `git show` and
  // `git describe` (read-only) to diff current templates against the
  // previous release. Build-time only; never executes on an agent's
  // machine. Per INSTAR-JOBS-AS-AGENTMD spec §Drift Classifier.
  'scripts/classify-default-drift.mjs',
  // release-fragment-gate Layer 2 publish-side annotator — runs READ-ONLY git
  // (`describe --tags`, `diff --name-only -z`, `log`, `ls-files`) inside the
  // publish GitHub Action to detect unreleased release-relevant work on a skip.
  // CI-only; never executes on an agent's machine, and TS isn't compiled there
  // so it cannot import the SafeGitExecutor funnel. Per RELEASE-FRAGMENT-GATE-SPEC.
  'scripts/release-skip-annotate.mjs',
  // Release-cut recogniser for the pre-push gate (§3b). READ-ONLY git
  // (`merge-base`, `diff --name-status --no-renames`, `show <rev>:<path>`). Runs
  // pre-compile from scripts/pre-push-gate.js, so it cannot import the TS
  // SafeGitExecutor funnel.
  'scripts/release-cut-diff.mjs',
  // Operator-run local release (the publish.yml publish job, run on a
  // workstation when CI is starved). Runs before dist/ exists (preflight), so it
  // cannot import the SafeGitExecutor funnel. Its only mutating git ops are the
  // ones publish.yml's commit step runs: `add`/`commit` (WITH hooks), an atomic
  // push of main + tag with a fetch + `rebase` retry (only over release cuts;
  // ABORTS on conflict, never a force push), and `tag`; its fs.unlinkSync
  // removes the consumed upgrades/next/*.md exactly as publish.yml's `rm -f`
  // does, and a pre-publish failure restores only its own edits (`checkout HEAD
  // -- package.json package-lock.json upgrades`, `clean -- upgrades`) after a
  // clean-tree preflight. Never executes on an agent's machine.
  'scripts/release-local.mjs',
  // Tier-3 CI ratchet for the cartographer doc-tree (cartographer-doc-freshness
  // spec #2). A standalone .mjs (parity with docs-coverage.mjs) that runs in CI
  // with NO build step, so it cannot import the TS SafeGitExecutor funnel. All
  // git invocations are READ-ONLY (`rev-parse HEAD^{tree}`, `ls-tree`, `show
  // HEAD:<path>`) to re-derive staleness — never a destructive op.
  'scripts/cartographer-freshness.mjs',
  // Bootstrap script for the builtin-manifest — runs as part of `npm run
  // build` before tsc emits dist/.
  'scripts/generate-builtin-manifest.cjs',
  // Phase 1c-build signer — runs as part of `npm run build`, after tsc but
  // before publish. Uses fs.unlinkSync to remove a stale dist/jobs/instar.lock.json
  // when no signing key is available (prevents shipping a malformed empty-signature
  // lock-file). Build-time only, never runs in production on an agent's machine.
  'scripts/sign-instar-lockfile.mjs',
  // Phase 2 generator — converts getDefaultJobs() to markdown templates.
  // Build-time only; prunes stale templates with fs.rmSync. Never runs on
  // an agent's machine.
  'scripts/regen-default-job-templates.mjs',
  // Transitional: paired with the messaging adapter contract gate — these
  // two files trigger the pre-push contract test requirement when modified.
  // Their fs.unlinkSync calls are local hardlink-recreation cleanup (not
  // adapter API changes), but the gate can't tell the difference. They will
  // be migrated in a follow-up PR alongside contract test evidence.
  'src/messaging/imessage/IMessageAdapter.ts',
  'src/messaging/imessage/NativeBackend.ts',
  // The shim runs `git <verb> --dry-run` first to count files, then re-invokes
  // for real. Both invocations route through SafeGitExecutor, but the shim's
  // own implementation file must be allowed to import the executor.
  // The shim itself uses SafeGitExecutor — no direct execFileSync needed. If
  // the shim ever needs direct access it gets added here.
]);

/**
 * Allow `// safe-git-allow: <reason>` as a per-file escape on the FIRST
 * non-empty line of the file. Used by SafeGitExecutor.ts itself and the
 * test files. Other callers must be on the closed allowlist.
 */
function hasAllowComment(text) {
  const lines = text.split('\n').slice(0, 5);
  for (const line of lines) {
    if (/^\s*\/\/\s*safe-git-allow:/.test(line)) return true;
    if (/^\s*\/\*[\s\S]*?safe-git-allow:/m.test(line)) return true;
  }
  return false;
}

// ── Violation reporting ────────────────────────────────────────────

const violations = [];

/**
 * Files (or directories) this run was meant to inspect but could not: unreadable,
 * unparseable, or an unlistable directory. Each one is a hole in the scan, and a
 * hole must not look like a clean file (#2190 / #2189) — any entry here refuses
 * the run with the path and the reason.
 */
const uninspected = [];

function recordUninspected(file, reason) {
  uninspected.push({ file, reason });
}

/** Errors worth one more attempt: the file may be mid-write or the fd table momentarily full. */
const TRANSIENT_READ_CODES = new Set(['EAGAIN', 'EBUSY', 'EINTR', 'EMFILE', 'ENFILE']);
const READ_RETRY_DELAYS_MS = [50, 200];

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** Read a file, briefly retrying transient errors. Throws the last error if every attempt fails. */
function readFileWithRetry(file) {
  for (let attempt = 0; ; attempt++) {
    try {
      // Test hook, fail-closed only (same contract as INSTAR_LINT_FORCE_PARSE_FAILURE):
      // it can only make a read fail, never make a file pass. `<basename>` fails
      // every attempt; `<basename>:<n>` fails only the first n (exercises the retry).
      const forced = process.env.INSTAR_LINT_FORCE_READ_FAILURE;
      const [forcedName, forcedTimes] = (forced || '').split(':');
      if (forcedName && path.basename(file) === forcedName
        && (forcedTimes === undefined || attempt < Number(forcedTimes))) {
        const err = new Error(`forced read failure (INSTAR_LINT_FORCE_READ_FAILURE=${forced})`);
        err.code = 'EBUSY';
        throw err;
      }
      return fs.readFileSync(file, 'utf8');
    } catch (err) {
      if (attempt >= READ_RETRY_DELAYS_MS.length || !TRANSIENT_READ_CODES.has(err.code)) throw err;
      sleepSync(READ_RETRY_DELAYS_MS[attempt]);
    }
  }
}

function describeError(err) {
  const message = String(err && err.message ? err.message : err);
  return err && err.code && !message.startsWith(err.code) ? `${err.code}: ${message}` : message;
}

/**
 * Per-callsite marker: `// safe-git-allow: incremental-migration` placed on
 * the line immediately above (or at end of) a flagged callsite suppresses
 * that single violation. Used during the transitional period before
 * commitment://incremental-migration lands (PR #2). Expires 2026-05-03.
 *
 * NEW callsites cannot use this marker — only pre-existing callsites that
 * were stamped in PR #1 by scripts/add-migration-marker.js. After PR #2,
 * zero markers should remain.
 */
const MIGRATION_MARKER_EXPIRY = new Date('2026-05-03T00:00:00Z');
const MIGRATION_MARKER_RE = /\/\/\s*safe-git-allow:\s*incremental-migration\b/;

function hasLineMarker(text, line) {
  // line is 1-based. Check the line itself (trailing comment) and the
  // line immediately above it.
  const lines = text.split('\n');
  const idx = line - 1;
  if (idx < 0 || idx >= lines.length) return false;
  if (MIGRATION_MARKER_RE.test(lines[idx])) return true;
  if (idx - 1 >= 0 && MIGRATION_MARKER_RE.test(lines[idx - 1])) return true;
  // Also allow the marker two lines above to tolerate blank-line spacing.
  if (idx - 2 >= 0 && /^\s*$/.test(lines[idx - 1]) && MIGRATION_MARKER_RE.test(lines[idx - 2])) return true;
  return false;
}

function migrationMarkerExpired() {
  return new Date() >= MIGRATION_MARKER_EXPIRY;
}

function migrationMarkerDisabled() {
  // Internal flag used by scripts/add-migration-marker.js to collect ALL
  // pre-existing violations (including ones that already carry the marker)
  // so it can re-stamp idempotently.
  return process.env.INSTAR_DISABLE_MIGRATION_MARKER === '1';
}

function report(file, line, col, msg, ctx) {
  // Honor per-callsite incremental-migration marker (transitional period).
  if (
    ctx &&
    ctx.text &&
    !migrationMarkerDisabled() &&
    !migrationMarkerExpired() &&
    hasLineMarker(ctx.text, line)
  ) {
    return;
  }
  violations.push({ file, line, col, msg });
}

// ── AST scan: TS / JS files ────────────────────────────────────────

const DESTRUCTIVE_FS_NAMES = new Set([
  'rm',
  'rmSync',
  'unlink',
  'unlinkSync',
  'rmdir',
  'rmdirSync',
]);

const CHILD_PROCESS_FNS = new Set([
  'execFileSync',
  'execSync',
  'spawn',
  'spawnSync',
  'exec',
  'execFile',
]);

const CHILD_PROCESS_MODULE_NAMES = new Set([
  'child_process',
  'node:child_process',
]);

const FS_MODULE_NAMES = new Set([
  'fs',
  'node:fs',
  'fs/promises',
  'node:fs/promises',
]);

/**
 * Walk a TypeScript SourceFile AST, collecting violations.
 *
 * Rules:
 *   1. Direct call to one of CHILD_PROCESS_FNS where the first arg is the
 *      string literal 'git' OR a string literal starting with 'git ' — flag.
 *   2. Member access on an identifier known to alias the child_process or
 *      fs module — same rule applies.
 *   3. Named import of `simpleGit` from `simple-git` — flag.
 *   4. Named import of one of DESTRUCTIVE_FS_NAMES from fs / fs/promises — flag.
 *   5. Namespace import of fs / fs/promises followed by member-access
 *      to a destructive name — flag.
 *   6. require('child_process').execFileSync('git', ...) and equivalents — flag.
 *   7. Dynamic property access used to evade the rule (`fs['rm' + 'Sync']`) — flag.
 */
function lintTsFile(file, text) {
  // Per-file variant of the INSTAR_LINT_FORCE_PARSE_FAILURE hook (a basename
  // instead of '1'), for the partial-failure refusal. Fail-closed only.
  const forcedParse = process.env.INSTAR_LINT_FORCE_PARSE_FAILURE;
  if (forcedParse && forcedParse !== '1' && path.basename(file) === forcedParse) {
    throw new Error(`forced parse failure (INSTAR_LINT_FORCE_PARSE_FAILURE=${forcedParse})`);
  }
  const T = ts();
  const sf = T.createSourceFile(file, text, T.ScriptTarget.Latest, true);
  const ctx = { text };
  // Declaration collection runs BEFORE reporting (see the collect/report loop at
  // the foot of this function), so a binding declared after the function that
  // uses it is still resolved. While collecting, findings are suppressed —
  // otherwise every violation would be reported once per collection pass.
  let collecting = true;
  const r = (f, l, c, m) => {
    if (collecting) return;
    report(f, l, c, m, ctx);
  };

  /** module name → local identifier (default + namespace + named) */
  const childProcessIdentifiers = new Set();
  const childProcessNamedImports = new Map(); // localName -> originalName
  const fsNamespaceIdentifiers = new Set();
  const fsNamedDestructiveImports = new Map(); // localName -> originalName
  const simpleGitImports = []; // {localName}
  const requireBindings = new Map(); // localName -> moduleName (if literal)

  function lineCol(node) {
    const lc = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    return { line: lc.line + 1, col: lc.character + 1 };
  }

  /**
   * Strip syntax that changes nothing at runtime but hides an identifier from a
   * structural check — parentheses, `as` assertions, `<T>` assertions and `!`.
   * `(fs as any)['rmSync'](p)` performs exactly the same delete as `fs.rmSync(p)`;
   * without this it reached the computed-access branch as a ParenthesizedExpression
   * and the `isIdentifier` test failed, so the call was invisible.
   */
  /**
   * Idempotent: collection now runs more than once (see the collect/report loop
   * below), and an array push is the one collector here that is not naturally
   * idempotent — repeated passes would duplicate entries and keep the binding
   * count growing, so the fixpoint would never be reached.
   */
  function addSimpleGitImport(localName) {
    if (!simpleGitImports.some((s2) => s2.localName === localName)) {
      simpleGitImports.push({ localName });
    }
  }

  function unwrap(node) {
    let n = node;
    while (n && (T.isParenthesizedExpression(n) || T.isAsExpression(n)
                 || T.isTypeAssertionExpression?.(n) || T.isNonNullExpression(n))) {
      n = n.expression;
    }
    return n;
  }

  function visit(node) {
    // ── Imports ────────────────────────────────────────────────
    if (T.isImportDeclaration(node) && node.moduleSpecifier && T.isStringLiteral(node.moduleSpecifier)) {
      const mod = node.moduleSpecifier.text;
      const ic = node.importClause;
      if (!ic) return;
      if (ic.namedBindings) {
        if (T.isNamespaceImport(ic.namedBindings)) {
          const localName = ic.namedBindings.name.text;
          if (CHILD_PROCESS_MODULE_NAMES.has(mod)) {
            childProcessIdentifiers.add(localName);
          } else if (FS_MODULE_NAMES.has(mod)) {
            fsNamespaceIdentifiers.add(localName);
          }
        } else if (T.isNamedImports(ic.namedBindings)) {
          for (const el of ic.namedBindings.elements) {
            const importedName = el.propertyName ? el.propertyName.text : el.name.text;
            const localName = el.name.text;
            if (CHILD_PROCESS_MODULE_NAMES.has(mod) && CHILD_PROCESS_FNS.has(importedName)) {
              childProcessNamedImports.set(localName, importedName);
            } else if (FS_MODULE_NAMES.has(mod) && DESTRUCTIVE_FS_NAMES.has(importedName)) {
              fsNamedDestructiveImports.set(localName, importedName);
            } else if (mod === 'simple-git' && importedName === 'simpleGit') {
              addSimpleGitImport(localName);
            }
          }
        }
      }
      // Default import — `import fs from 'node:fs'` style.
      if (ic.name) {
        const localName = ic.name.text;
        if (CHILD_PROCESS_MODULE_NAMES.has(mod)) {
          childProcessIdentifiers.add(localName);
        } else if (FS_MODULE_NAMES.has(mod)) {
          fsNamespaceIdentifiers.add(localName);
        } else if (mod === 'simple-git') {
          addSimpleGitImport(localName);
        }
      }
    }

    // ── require('child_process') / require('fs') ───────────────
    if (T.isVariableDeclaration(node) && node.initializer && T.isCallExpression(node.initializer)) {
      const callee = node.initializer.expression;
      if (T.isIdentifier(callee) && callee.text === 'require' && node.initializer.arguments.length === 1) {
        const arg = node.initializer.arguments[0];
        if (T.isStringLiteral(arg)) {
          const mod = arg.text;
          if (T.isIdentifier(node.name)) {
            const localName = node.name.text;
            if (CHILD_PROCESS_MODULE_NAMES.has(mod)) {
              childProcessIdentifiers.add(localName);
              requireBindings.set(localName, mod);
            } else if (FS_MODULE_NAMES.has(mod)) {
              fsNamespaceIdentifiers.add(localName);
              requireBindings.set(localName, mod);
            } else if (mod === 'simple-git') {
              addSimpleGitImport(localName);
            }
          }
          // Destructured: const { execFileSync } = require('child_process')
          if (T.isObjectBindingPattern(node.name)) {
            for (const el of node.name.elements) {
              const importedName = el.propertyName && T.isIdentifier(el.propertyName)
                ? el.propertyName.text
                : (T.isIdentifier(el.name) ? el.name.text : null);
              const localName = T.isIdentifier(el.name) ? el.name.text : null;
              if (!importedName || !localName) continue;
              if (CHILD_PROCESS_MODULE_NAMES.has(mod) && CHILD_PROCESS_FNS.has(importedName)) {
                childProcessNamedImports.set(localName, importedName);
              } else if (FS_MODULE_NAMES.has(mod) && DESTRUCTIVE_FS_NAMES.has(importedName)) {
                fsNamedDestructiveImports.set(localName, importedName);
              } else if (mod === 'simple-git' && importedName === 'simpleGit') {
                addSimpleGitImport(localName);
              }
            }
          }
        }
      }
    }

    // ── Inline require('child_process').execFileSync(...) ──────
    if (T.isCallExpression(node) && T.isPropertyAccessExpression(node.expression)) {
      const obj = node.expression.expression;
      const name = node.expression.name.text;
      if (T.isCallExpression(obj) && T.isIdentifier(obj.expression) && obj.expression.text === 'require'
          && obj.arguments.length === 1 && T.isStringLiteral(obj.arguments[0])) {
        const mod = obj.arguments[0].text;
        if (CHILD_PROCESS_MODULE_NAMES.has(mod) && CHILD_PROCESS_FNS.has(name)) {
          if (firstArgIsGit(node)) {
            const lc = lineCol(node);
            r(file, lc.line, lc.col, `Direct require('${mod}').${name}('git', ...) — use SafeGitExecutor.`);
          }
        } else if (FS_MODULE_NAMES.has(mod) && DESTRUCTIVE_FS_NAMES.has(name)) {
          const lc = lineCol(node);
          r(file, lc.line, lc.col, `Direct require('${mod}').${name}(...) — use SafeFsExecutor.`);
        }
      }
    }

    // ── Plain CallExpression of an identifier ──────────────────
    if (T.isCallExpression(node) && T.isIdentifier(node.expression)) {
      const fnName = node.expression.text;
      // Named import alias for execFileSync/etc.
      if (childProcessNamedImports.has(fnName)) {
        if (firstArgIsGit(node)) {
          const lc = lineCol(node);
          r(file, lc.line, lc.col, `Direct ${childProcessNamedImports.get(fnName)}('git', ...) — use SafeGitExecutor.`);
        }
      }
      // Named import alias for rm/etc.
      if (fsNamedDestructiveImports.has(fnName)) {
        const lc = lineCol(node);
        r(file, lc.line, lc.col, `Direct ${fsNamedDestructiveImports.get(fnName)}(...) — use SafeFsExecutor.`);
      }
      // simpleGit() call.
      if (simpleGitImports.some((s) => s.localName === fnName)) {
        const lc = lineCol(node);
        r(file, lc.line, lc.col, `Direct simpleGit(...) — use SafeGitExecutor.`);
      }
    }

    // ── Local re-bindings of a banned namespace or function ────
    // The sets above were populated ONLY from imports/requires, so one line of
    // ordinary tidying disabled the funnel for a whole file:
    //
    //   const fsp = fs.promises;   await fsp.rm(p, { recursive: true });
    //
    // Aliasing `fs.promises` to a short name is idiomatic JavaScript, not an
    // evasion — and `fs.promises.rm` written out IS caught, so the difference
    // between flagged and invisible was a variable. Resolving the binding feeds
    // the EXISTING checks below rather than adding a parallel rule.
    if (T.isVariableDeclaration(node) && node.initializer) {
      const init = unwrap(node.initializer);

      // `const X = <expr>` where X is a plain identifier.
      if (T.isIdentifier(node.name)) {
        const local = node.name.text;

        // Whole-namespace alias: `const f = fs` / `const fsp = fs.promises`.
        if (T.isIdentifier(init) && fsNamespaceIdentifiers.has(init.text)) {
          fsNamespaceIdentifiers.add(local);
        } else if (T.isIdentifier(init) && childProcessIdentifiers.has(init.text)) {
          childProcessIdentifiers.add(local);
        } else if (T.isPropertyAccessExpression(init)) {
          const base = unwrap(init.expression);
          const member = init.name.text;

          // `const fsp = fs.promises` — still the fs namespace, so the member
          // checks below apply to it unchanged.
          if (T.isIdentifier(base) && fsNamespaceIdentifiers.has(base.text) && member === 'promises') {
            fsNamespaceIdentifiers.add(local);
          } else if (T.isIdentifier(base) && fsNamespaceIdentifiers.has(base.text)
                     && DESTRUCTIVE_FS_NAMES.has(member)) {
            // `const del = fs.rmSync`
            fsNamedDestructiveImports.set(local, member);
          } else if (T.isIdentifier(base) && childProcessIdentifiers.has(base.text)
                     && CHILD_PROCESS_FNS.has(member)) {
            // `const ex = cp.execFileSync`
            childProcessNamedImports.set(local, member);
          } else if (T.isPropertyAccessExpression(base) && T.isIdentifier(unwrap(base.expression))
                     && fsNamespaceIdentifiers.has(unwrap(base.expression).text)
                     && base.name.text === 'promises'
                     && DESTRUCTIVE_FS_NAMES.has(member)) {
            // `const del = fs.promises.rm`
            fsNamedDestructiveImports.set(local, member);
          }
        }
      }

      // `const { rmSync, unlink: del } = fs` / `... = fs.promises`
      if (T.isObjectBindingPattern(node.name)) {
        const init2 = unwrap(node.initializer);
        let isFsSource = false;
        let isCpSource = false;
        if (T.isIdentifier(init2)) {
          isFsSource = fsNamespaceIdentifiers.has(init2.text);
          isCpSource = childProcessIdentifiers.has(init2.text);
        } else if (T.isPropertyAccessExpression(init2) && init2.name.text === 'promises') {
          const base = unwrap(init2.expression);
          isFsSource = T.isIdentifier(base) && fsNamespaceIdentifiers.has(base.text);
        }
        if (isFsSource || isCpSource) {
          for (const el of node.name.elements) {
            if (!T.isBindingElement(el) || !T.isIdentifier(el.name)) continue;
            const original = el.propertyName && T.isIdentifier(el.propertyName)
              ? el.propertyName.text
              : el.name.text;
            const local = el.name.text;
            if (isFsSource && DESTRUCTIVE_FS_NAMES.has(original)) {
              fsNamedDestructiveImports.set(local, original);
            } else if (isCpSource && CHILD_PROCESS_FNS.has(original)) {
              childProcessNamedImports.set(local, original);
            }
          }
        }
      }
    }

    // ── Member call on namespace identifier ────────────────────
    if (T.isCallExpression(node) && T.isPropertyAccessExpression(node.expression)) {
      const obj = node.expression.expression;
      const name = node.expression.name.text;
      if (T.isIdentifier(obj)) {
        const objName = obj.text;
        if (childProcessIdentifiers.has(objName) && CHILD_PROCESS_FNS.has(name)) {
          if (firstArgIsGit(node)) {
            const lc = lineCol(node);
            r(file, lc.line, lc.col, `Direct ${objName}.${name}('git', ...) — use SafeGitExecutor.`);
          }
        }
        if (fsNamespaceIdentifiers.has(objName) && DESTRUCTIVE_FS_NAMES.has(name)) {
          const lc = lineCol(node);
          r(file, lc.line, lc.col, `Direct ${objName}.${name}(...) — use SafeFsExecutor.`);
        }
        // Defense-in-depth: catch fs.promises.rm via fs identifier.
        if (fsNamespaceIdentifiers.has(objName) && name === 'promises') {
          // The next member access in a chained call.
          // Detected via the parent CallExpression where expression is
          // `fs.promises.rm(...)` — the whole chain is this PropertyAccessExpression.
          // We already capture this via the ElementAccessExpression branch below
          // and via deep walking, but most simply: a CallExpression whose
          // callee is `<fs>.promises.<destructive>` deserves a flag.
        }
      }
      // fs.promises.rm(...) — the callee is PropertyAccess(PropertyAccess(fs, promises), rm)
      if (T.isPropertyAccessExpression(obj) && T.isIdentifier(obj.expression)
          && fsNamespaceIdentifiers.has(obj.expression.text)
          && obj.name.text === 'promises'
          && DESTRUCTIVE_FS_NAMES.has(name)) {
        const lc = lineCol(node);
        r(file, lc.line, lc.col, `Direct ${obj.expression.text}.promises.${name}(...) — use SafeFsExecutor.`);
      }
    }

    // ── Dynamic / computed access: fs['rm' + 'Sync'](...) ──────
    if (T.isCallExpression(node) && T.isElementAccessExpression(node.expression)) {
      const obj = unwrap(node.expression.expression);
      const arg = node.expression.argumentExpression;
      if (T.isIdentifier(obj) && fsNamespaceIdentifiers.has(obj.text)) {
        // Any computed member access on the fs namespace is suspicious;
        // refuse with a clear message.
        const lc = lineCol(node);
        r(file, lc.line, lc.col, `Computed member access on fs (${obj.text}[...]) — refuse, use SafeFsExecutor.`);
      }
      if (T.isIdentifier(obj) && childProcessIdentifiers.has(obj.text)) {
        const lc = lineCol(node);
        r(file, lc.line, lc.col, `Computed member access on child_process (${obj.text}[...]) — refuse, use SafeGitExecutor.`);
      }
    }

    T.forEachChild(node, visit);
  }

  function firstArgIsGit(call) {
    const args = call.arguments;
    if (args.length === 0) return false;
    const first = args[0];
    const T = ts();
    if (T.isStringLiteral(first)) {
      if (first.text === 'git') return true;
      if (first.text.startsWith('git ')) return true;
    }
    if (T.isTemplateExpression(first) || T.isNoSubstitutionTemplateLiteral(first)) {
      // Best-effort: check the head.
      const text = first.getText(sf);
      if (/^[`'"]git[\s'"]/.test(text)) return true;
    }
    return false;
  }

  // Collect, then report. Collection repeats until the binding sets stop
  // growing, so a chain (`const a = fs; const b = a.promises`) resolves however
  // it is ordered in the file, and a binding declared BELOW the function that
  // uses it is still known. Bounded so a pathological file cannot spin.
  const bindingCount = () =>
    fsNamespaceIdentifiers.size + fsNamedDestructiveImports.size
    + childProcessIdentifiers.size + childProcessNamedImports.size + simpleGitImports.length;
  for (let pass = 0; pass < 5; pass += 1) {
    const before = bindingCount();
    visit(sf);
    if (bindingCount() === before) break;
  }
  collecting = false;
  visit(sf);
}

// ── Shell + package.json grep ──────────────────────────────────────

const DESTRUCTIVE_GIT_VERBS = [
  'add', 'am', 'apply', 'branch', 'checkout', 'cherry-pick',
  'clean', 'clone', 'commit', 'fetch', 'gc', 'init', 'merge',
  'mv', 'pull', 'push', 'rebase', 'reset', 'restore', 'revert',
  'rm', 'stash', 'submodule', 'switch', 'tag', 'update-ref',
  'worktree', 'prune', 'notes', 'replace', 'filter-branch', 'bundle',
  // Object-database writers (EVO-029): classified write in SafeGitExecutor.
  'merge-tree', 'commit-tree', 'write-tree',
];
const SHELL_GIT_PREFIX = String.raw`(?:^|[\s;&|()])git\s+(?:-C\s+\S+\s+|-c\s+\S+\s+)*`;
const SHELL_GIT_REGEX = new RegExp(
  String.raw`${SHELL_GIT_PREFIX}(${DESTRUCTIVE_GIT_VERBS.join('|')})(?![\w-])`,
  'g',
);

// Verbs SafeGitExecutor classifies `shape` that shell scripts commonly use in a
// read form (`git config --get`, `git remote -v`, `git symbolic-ref HEAD`). A
// regex is not the classifier, so only their write forms are flagged (EVO-029).
const SHELL_SHAPE_WRITE_PATTERNS = [
  { verb: 'remote', re: new RegExp(String.raw`${SHELL_GIT_PREFIX}remote\s+(?:-v\s+|--verbose\s+)*(?:add|remove|rm|rename|set-url|set-head|set-branches|prune|update)(?![\w-])`) },
  { verb: 'reflog', re: new RegExp(String.raw`${SHELL_GIT_PREFIX}reflog\s+(?:expire|delete)(?![\w-])`) },
  { verb: 'symbolic-ref', re: new RegExp(String.raw`${SHELL_GIT_PREFIX}symbolic-ref\s+(?:(?:-q|--quiet|--short)\s+)*(?:-d(?![\w-])|--delete(?![\w-])|-m(?![\w-])|\S+\s+refs/)`) },
  {
    verb: 'config',
    re: new RegExp(
      String.raw`${SHELL_GIT_PREFIX}config\s+(?:(?:--global|--local|--system|--worktree|-f\s+\S+|--file[= ]\S+)\s+)*` +
        String.raw`(?:--(?:add|unset|unset-all|replace-all|rename-section|remove-section|edit)(?![\w-])|-e(?![\w-])|(?:set|unset|rename-section|remove-section|edit)\s|[A-Za-z0-9_-]+\.[A-Za-z0-9_.-]+\s+(?!\d*>)[^\s|;&<>])`,
    ),
  },
];

/** The first destructive git command in a shell string, or null. */
function matchDestructiveShellGit(text) {
  SHELL_GIT_REGEX.lastIndex = 0;
  const m = SHELL_GIT_REGEX.exec(text);
  if (m) return { index: m.index || 0, verb: m[1] };
  for (const { verb, re } of SHELL_SHAPE_WRITE_PATTERNS) {
    const sm = re.exec(text);
    if (sm) return { index: sm.index || 0, verb };
  }
  return null;
}

const SHELL_ALLOWLIST = new Set([
  'scripts/setup-imessage-hardlink.sh',
  // Transitional: pre-existing template script with destructive git verbs.
  // Tracked under commitment://incremental-migration (due 2026-05-03). PR #2
  // ports this to a Node script that uses SafeGitExecutor and removes this
  // entry.
  'src/templates/scripts/git-sync-gate.sh',
  // Wrapper installed into every agent's `.bin/`. Primary path delegates
  // to `instar worktree create` (which uses SafeGitExecutor). The inline
  // fallback at the bottom of the file runs only when neither `instar`
  // nor `npx` is on PATH — a documented last-resort path. The direct
  // `git worktree add` there is intentional and bounded to that case.
  // Spec: docs/specs/AGENT-WORKTREE-CONVENTION-SPEC.md §Sequencing.
  'src/templates/scripts/instar-worktree-create.sh',
]);

function lintShellFile(file, text) {
  const rel = path.relative(ROOT, path.resolve(file));
  if (SHELL_ALLOWLIST.has(rel)) return;
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Skip comments
    const stripped = line.replace(/^\s*#.*$/, '');
    if (!stripped) continue;
    const m = matchDestructiveShellGit(stripped);
    if (m) {
      report(file, i + 1, m.index + 1, `Shell script invokes destructive 'git ${m.verb}' — port to a Node script using SafeGitExecutor.`);
    }
  }
}

function lintPackageJsonScripts(file, text) {
  let pkg;
  try {
    pkg = JSON.parse(text);
  } catch (err) {
    // An unparseable package.json hides every npm script from the git-verb check.
    recordUninspected(file, `could not parse as JSON: ${describeError(err)}`);
    return;
  }
  const scripts = pkg.scripts || {};
  for (const [name, cmd] of Object.entries(scripts)) {
    if (typeof cmd !== 'string') continue;
    const m = matchDestructiveShellGit(cmd);
    if (m) {
      report(file, 1, 1, `npm script "${name}" runs destructive 'git ${m.verb}' — refuse.`);
    }
  }
}

// ── File enumeration ───────────────────────────────────────────────

const TARGET_DIRS = ['src', 'tests', 'scripts'];
const TARGET_EXTS = ['.ts', '.tsx', '.js', '.mjs', '.cjs'];

function walkDir(dir, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    // A target dir that does not exist has nothing to inspect; one that exists
    // but cannot be listed hides every file beneath it.
    if (err.code !== 'ENOENT') recordUninspected(dir, `could not list directory: ${describeError(err)}`);
    return;
  }
  for (const e of entries) {
    if (e.name === 'node_modules' || e.name === '.git' || e.name === 'dist') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      walkDir(full, out);
    } else if (e.isFile()) {
      const ext = path.extname(e.name);
      if (TARGET_EXTS.includes(ext)) out.push(full);
      else if (e.name.endsWith('.sh')) out.push(full);
      else if (e.name === 'package.json') out.push(full);
    }
  }
}

function gatherFilesFromArgs(args) {
  const out = [];
  for (const a of args) {
    const full = path.resolve(a);
    if (!fs.existsSync(full)) continue;
    const st = fs.statSync(full);
    if (st.isDirectory()) walkDir(full, out);
    else out.push(full);
  }
  return out;
}

function gatherStagedFiles() {
  const stdout = execSync('git diff --cached --name-only --diff-filter=ACMR', {
    cwd: ROOT,
    encoding: 'utf8',
  });
  return stdout
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((rel) => path.resolve(ROOT, rel))
    .filter((full) => {
      try {
        return fs.statSync(full).isFile();
      } catch {
        return false;
      }
    });
}

function gatherAll() {
  const out = [];
  for (const d of TARGET_DIRS) {
    walkDir(path.join(ROOT, d), out);
  }
  // Also include package.json at root.
  out.push(path.join(ROOT, 'package.json'));
  return out;
}

function writeUninspected() {
  if (uninspected.length === 0) return;
  process.stderr.write('\n');
  process.stderr.write(
    `[lint-no-direct-destructive] COULD NOT INSPECT ${uninspected.length} path(s) — `
    + 'these were NOT checked, so this run cannot report them clean:\n'
  );
  for (const u of uninspected) {
    process.stderr.write(`  ${path.relative(ROOT, u.file) || u.file}\n    ${u.reason}\n`);
  }
}

// ── Main ───────────────────────────────────────────────────────────

function main() {
  const argv = process.argv.slice(2);
  let files;
  if (argv.includes('--staged')) {
    files = gatherStagedFiles();
  } else if (argv.length > 0) {
    files = gatherFilesFromArgs(argv);
  } else {
    files = gatherAll();
  }

  // Scan-coverage counters: a run that parsed nothing inspected nothing.
  let astAttempted = 0;
  let astParsed = 0;
  for (const file of files) {
    let text;
    try {
      text = readFileWithRetry(file);
    } catch (err) {
      recordUninspected(file, `could not read: ${describeError(err)}`);
      continue;
    }

    const rel = path.relative(ROOT, file);
    // package.json scripts grep
    if (path.basename(file) === 'package.json' && rel === 'package.json') {
      lintPackageJsonScripts(file, text);
      continue;
    }
    // Shell grep
    if (file.endsWith('.sh')) {
      lintShellFile(file, text);
      continue;
    }
    // Allowlist check (closed)
    if (ALLOWLIST.has(rel)) continue;
    if (hasAllowComment(text)) continue;

    // AST lint for ts/js/mjs/cjs
    astAttempted += 1;
    try {
      lintTsFile(file, text);
      astParsed += 1;
    } catch (err) {
      // A thrown parse is a file this run did not inspect (#2190). It used to be a
      // stderr warning with exit 0, so an unchecked file looked exactly like a
      // clean one. Syntax the parser dislikes does NOT land here —
      // createSourceFile recovers and returns a tree — so this cannot fail a
      // build over one odd-but-valid file; it fires when inspection itself broke.
      recordUninspected(file, `failed to parse: ${describeError(err)}`);
    }
  }

  // A run in which NOTHING parsed did not inspect anything, and "no violations
  // found" would be a statement about a scan that never happened. Measured live
  // on 2026-08-15: in a checkout without node_modules the `typescript` require
  // fails for every file, so this guard against unaudited deletes reported
  // clean and exited 0, with only stderr lines a CI log buries.
  //
  // This is deliberately the TOTAL-failure case only, so it cannot fail a build
  // over one file the parser dislikes: in any working checkout, files parse.
  if (astAttempted > 0 && astParsed === 0) {
    writeUninspected();
    process.stderr.write('\n');
    process.stderr.write(
      `[lint-no-direct-destructive] COULD NOT INSPECT — ${astAttempted} file(s) were scanned `
      + 'and NONE could be parsed, so nothing was actually inspected. This is an environment '
      + "problem (most often a missing `typescript` dependency — run `npm install`), not a clean "
      + 'tree. Reporting success here would silently disable the destructive-operation funnel.\n'
    );
    // Exit 2, NOT 1. "I could not inspect" and "I found violations" are
    // different facts and callers act on them differently: pre-push-gate.js
    // already treats a lint that FAILED TO RUN as a warning and a lint that
    // found VIOLATIONS as a push-blocking error. Returning 1 here reported an
    // uninstalled scratch tree as violations — which is how this was caught,
    // by three pre-push-gate tests going red in CI.
    return 2;
  }

  // Partial holes (#2190): some files could not be inspected. Name each one and
  // its reason. Exit 2 ("could not inspect") unless violations were also found,
  // which stay exit 1 — a definite finding outranks an incomplete scan.
  if (uninspected.length > 0) {
    writeUninspected();
    if (violations.length === 0) {
      process.stderr.write('Fix the cause (permissions, encoding, a broken install) and re-run.\n');
      return 2;
    }
  }

  if (violations.length === 0) {
    return 0;
  }
  process.stderr.write('\n');
  process.stderr.write('╔════════════════════════════════════════════════════════════════════╗\n');
  process.stderr.write('║  lint-no-direct-destructive — VIOLATIONS                           ║\n');
  process.stderr.write('╚════════════════════════════════════════════════════════════════════╝\n');
  process.stderr.write('\n');
  for (const v of violations) {
    const rel = path.relative(ROOT, v.file);
    process.stderr.write(`  ${rel}:${v.line}:${v.col}\n    ${v.msg}\n\n`);
  }
  process.stderr.write(`Total: ${violations.length} violation(s).\n`);
  process.stderr.write('See docs/specs/COMPREHENSIVE-DESTRUCTIVE-TOOL-CONTAINMENT-SPEC.md for guidance.\n');
  return 1;
}

const code = main();
process.exit(code);
