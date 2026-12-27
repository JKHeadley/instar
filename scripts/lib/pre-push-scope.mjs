// safe-git-allow: pre-push bootstrap helpers — read-only git only.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_SMOKE_LIMITS = Object.freeze({
  maxChangedFiles: 200,
  maxTestFiles: 80,
  maxTestCases: 1000,
});

function git(args, opts = {}) {
  return execFileSync('git', args, {
    cwd: opts.cwd,
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: opts.env ?? process.env,
  }).trim();
}

function tryGit(args, opts = {}) {
  try {
    const out = (opts.git ?? git)(args, opts);
    return out ? String(out).trim() : '';
  } catch {
    return '';
  }
}

function remoteRef(remote, branch = 'main') {
  if (!remote) return '';
  return `refs/remotes/${remote}/${branch}`;
}

function refExists(ref, opts = {}) {
  if (!ref) return false;
  return Boolean(tryGit(['rev-parse', '--verify', ref], opts));
}

function addCandidate(candidates, seen, ref, reason, opts) {
  if (!ref || seen.has(ref)) return;
  seen.add(ref);
  if (refExists(ref, opts)) candidates.push({ ref, reason });
}

function shortRemoteRef(ref) {
  return ref.startsWith('refs/remotes/') ? ref.slice('refs/remotes/'.length) : ref;
}

export function resolvePrePushBase(opts = {}) {
  const candidates = [];
  const seen = new Set();
  const branch = tryGit(['branch', '--show-current'], opts);
  const upstream = tryGit(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], opts);

  if (upstream) {
    const parts = upstream.split('/');
    const upstreamRemote = parts[0];
    const upstreamBranch = parts.slice(1).join('/');
    if (upstreamBranch === 'main') {
      addCandidate(candidates, seen, `refs/remotes/${upstream}`, 'branch upstream', opts);
    } else {
      addCandidate(candidates, seen, remoteRef(upstreamRemote), 'branch upstream remote main', opts);
    }
  }

  const pushRemote =
    (branch && tryGit(['config', `branch.${branch}.pushRemote`], opts)) ||
    tryGit(['config', 'remote.pushDefault'], opts);
  addCandidate(candidates, seen, remoteRef(pushRemote), 'push remote main', opts);

  const branchRemote = branch ? tryGit(['config', `branch.${branch}.remote`], opts) : '';
  addCandidate(candidates, seen, remoteRef(branchRemote), 'branch remote main', opts);

  addCandidate(candidates, seen, 'refs/remotes/JKHeadley/main', 'fallback JKHeadley/main', opts);
  addCandidate(candidates, seen, 'refs/remotes/upstream/main', 'fallback upstream/main', opts);
  addCandidate(candidates, seen, 'refs/remotes/origin/main', 'fallback origin/main', opts);

  if (candidates.length > 0) {
    return { ref: shortRemoteRef(candidates[0].ref), reason: candidates[0].reason };
  }

  const previousCommit = tryGit(['rev-parse', 'HEAD~1'], opts);
  if (previousCommit) return { ref: previousCommit, reason: 'fallback HEAD~1' };

  return { ref: 'HEAD', reason: 'fallback HEAD' };
}

// `vitest --changed <ref>` diffs <ref> against the working tree (two-dot), so a
// branch cut from an older main would list every file main changed since then
// as "changed". A branch from f56a2687 pushed against main 1680e43f listed 197
// files instead of its own 3, and the listing timed out (5 Dec 2026). Give
// vitest the merge-base, the same point changedFilesSince measures from with
// `...HEAD`. If the merge-base cannot be read, keep the ref so discovery still runs.
export function smokeListBase(baseRef, opts = {}) {
  const mergeBase = tryGit(['merge-base', baseRef, 'HEAD'], opts);
  return /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/.test(mergeBase) ? mergeBase : baseRef;
}

// A cheap static estimate of how many test files a change reaches, made BEFORE
// `vitest list --changed`. That listing transforms the whole suite's import graph:
// on 5 Dec 2026 it took ~10 min and 4.3 GB on a loaded Laptop for a 3-file change,
// only to report 1082 affected test files and skip as too broad. A plain-text scan
// of relative imports over src/, tests/ and scripts/ reached 1167 in ~3 s.
//
// The scan reads `import`/`export ... from` and `import('...')` with relative
// specifiers, skips `import type` / `export type`, and walks importers back from
// the changed files. It can overcount a little (an import whose bindings are only
// used as types is erased at transform time), so it is used only to SKIP, and only
// when it is far above the cap (STATIC_BREADTH_MARGIN x maxTestFiles). Anything
// nearer the cap still gets the exact vitest listing.
export const STATIC_BREADTH_MARGIN = 3;
// dashboard/ holds browser modules that tests import directly. Without it a changed console script
// listed the whole suite: 169 s in one push for 28 test files (25 Dec 2026).
const STATIC_SCAN_DIRS = ['src', 'tests', 'scripts', 'dashboard'];
const STATIC_SOURCE = /\.(?:ts|tsx|mts|cts|js|mjs|cjs)$/;
const STATIC_IMPORT = /(?:^|[;\n}])\s*(?:import|export)\s+(?!type[\s{])(?:[^'";]*?\sfrom\s*)?['"]((?:\.{1,2}|\/dashboard)\/[^'"\n]+)['"]|\bimport\(\s*['"]((?:\.{1,2}|\/dashboard)\/[^'"\n]+)['"]\s*\)/g;

// vi.mock / vi.doMock / vi.importActual / vi.importMock with a relative path: Vitest's module graph
// records these as dependencies of the test, so the candidate collection below follows them too.
const STATIC_MOCK_IMPORT = /\bvi\.(?:mock|doMock|importActual|importMock)\(\s*['"](\.{1,2}\/[^'"\n]+)['"]/g;

// Comments hold example imports (and commented-out code); drop them before matching.
// `://` is kept so URLs inside strings are not cut. A glob string such as 'src/*.ts'
// or a '//' inside a string can make this drop real code too; that only REMOVES
// edges (lower count, less skipping), never adds one, so it cannot cause a wrong skip.
function stripComments(text) {
  return String(text).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
}

// `import { type A, type B } from` is erased at transform time just like `import type`.
const TYPE_ONLY_BRACES = /(?:import|export)\s+\{\s*type\s+[\w$]+(?:\s+as\s+[\w$]+)?(?:\s*,\s*type\s+[\w$]+(?:\s+as\s+[\w$]+)?)*\s*,?\s*\}\s*from/;

// A module with no runtime export can only be imported for its types, and esbuild
// drops imports used only as types. The static scan cannot see that, so for such
// a change it would overcount: the static gate stands aside and the exact listing decides.
const RUNTIME_EXPORT = /\bexport\s+(?:async\s+)?(?:const|let|var|function|class|enum|abstract\s+class)\b|\bexport\s+default\b(?!\s+(?:interface|type)\b)|\bexport\s+\*\s+(?:as\s+[\w$]+\s+)?from\b|\bexport\s*\{(?!\s*type\s)\s*[\w$][^}]*\}|\bmodule\.exports\b/;

export function hasRuntimeExport(text) {
  return RUNTIME_EXPORT.test(stripComments(text));
}

function listStaticSources(root) {
  const out = [];
  const walk = (rel) => {
    let entries;
    try { entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
      const child = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(child);
      else if (STATIC_SOURCE.test(e.name) && !e.name.endsWith('.d.ts')) out.push(child);
    }
  };
  for (const d of STATIC_SCAN_DIRS) walk(d);
  return out;
}

function resolveStaticImport(from, spec, known) {
  // A page may load a module by its served path (/dashboard/...); Vite resolves that from the repository root.
  const base = spec.startsWith('/') ? path.posix.normalize(spec.slice(1)) : path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
  const candidates = [base, base.replace(/\.([mc]?)js$/, '.$1ts'), base.replace(/\.js$/, '.tsx'), `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.js`];
  for (const c of candidates) if (known.has(c)) return c;
  return null;
}

export function estimateRelatedTestFiles(changedFiles, opts = {}) {
  const root = opts.cwd ?? process.cwd();
  const stopAbove = opts.stopAbove ?? Infinity;
  const read = opts.readFile ?? ((rel) => fs.readFileSync(path.join(root, rel), 'utf-8'));
  const files = opts.files ?? listStaticSources(root);
  // Collect mode (candidate listing) also resolves imports of the changed files themselves,
  // so a changed JSON or other non-source file still reaches its importers.
  const known = new Set(opts.collect ? [...files, ...changedFiles] : files);
  const importers = new Map();
  for (const file of files) {
    let text;
    try { text = read(file); } catch { continue; }
    text = stripComments(text);
    STATIC_IMPORT.lastIndex = 0;
    let m;
    while ((m = STATIC_IMPORT.exec(text))) {
      if (TYPE_ONLY_BRACES.test(m[0])) continue;
      const target = resolveStaticImport(file, m[1] ?? m[2], known);
      if (!target || target === file) continue;
      if (!importers.has(target)) importers.set(target, new Set());
      importers.get(target).add(file);
    }
    if (opts.collect) {
      STATIC_MOCK_IMPORT.lastIndex = 0;
      while ((m = STATIC_MOCK_IMPORT.exec(text))) {
        const target = resolveStaticImport(file, m[1], known);
        if (!target || target === file) continue;
        if (!importers.has(target)) importers.set(target, new Set());
        importers.get(target).add(file);
      }
    }
  }
  const seen = new Set(changedFiles);
  const queue = [...changedFiles];
  let testFiles = 0;
  const reached = [];
  while (queue.length > 0) {
    const next = queue.shift();
    if (SMOKE_TEST.test(next)) {
      testFiles += 1;
      if (opts.collect) reached.push(next);
      if (testFiles > stopAbove) return { testFiles, stoppedEarly: true };
    }
    for (const importer of importers.get(next) ?? []) {
      if (!seen.has(importer)) { seen.add(importer); queue.push(importer); }
    }
  }
  return opts.collect ? { testFiles, stoppedEarly: false, files: reached, ...(opts.reachedAll ? { reachedAll: [...seen] } : {}) } : { testFiles, stoppedEarly: false };
}

/**
 * Candidate test files for the related listing: every smoke-pattern test the static scan reaches
 * from ANY changed file (no types-only pruning, plus vi.mock edges and changed non-source files).
 * The hook hands these to `vitest list --changed` as file filters, so Vitest walks the import
 * graphs of these candidates instead of the whole suite; the selection is still Vitest's own
 * answer within the candidate set. An empty array means the scan found nothing or cannot vouch
 * for its candidates (a source outside STATIC_SCAN_DIRS, or a setup file reached), and the caller
 * falls back to the whole-suite listing.
 */
export function relatedCandidateTests(changedFiles, opts = {}) {
  // A changed source outside the scanned dirs (packages/ reached through a resolve alias, site/, ...)
  // has edges this scan cannot see: list the whole suite.
  if (changedFiles.some(f => STATIC_SOURCE.test(f) && !STATIC_SCAN_DIRS.some(d => f.startsWith(`${d}/`)))) return [];
  const walked = estimateRelatedTestFiles(changedFiles, { ...opts, collect: true, stopAbove: Infinity, reachedAll: true });
  // A setup file is a dependency of every test: reaching one means the whole suite is related.
  if ((walked.reachedAll ?? []).some(f => SETUP_INPUT.test(f))) return [];
  return walked.files ?? [];
}
const SETUP_INPUT = /^tests\/(?:setup\/|vitest-setup\.ts$)/;

export function evaluateStaticBreadth(estimatedTestFiles, limits = DEFAULT_SMOKE_LIMITS, margin = STATIC_BREADTH_MARGIN) {
  const threshold = limits.maxTestFiles * margin;
  if (Number.isFinite(estimatedTestFiles) && estimatedTestFiles > threshold) {
    return {
      skip: true,
      reason: `static import scan reaches more than ${threshold} test files (${margin}x the local smoke cap ${limits.maxTestFiles}); exact listing not needed`,
    };
  }
  return { skip: false, reason: 'static estimate near or under the cap; exact listing decides' };
}

// The whole pre-listing decision, with its inputs injectable for tests. It never
// throws: any scan error returns { skip: false } so the exact listing still runs.
export function decideStaticSkip(changedFiles, limits = DEFAULT_SMOKE_LIMITS, opts = {}) {
  try {
    const root = opts.cwd ?? process.cwd();
    const read = opts.readFile ?? ((rel) => fs.readFileSync(path.join(root, rel), 'utf-8'));
    // Seed the walk only from changes that can carry runtime edges: tests, non-source
    // files, and sources with a runtime export (or that cannot be read). A types-only
    // file's importers are mostly erased at transform time, so walking them overcounts.
    const isSource = (f) => STATIC_SOURCE.test(f) && !SMOKE_TEST.test(f);
    const seeds = changedFiles.filter((f) => {
      if (!isSource(f)) return true;
      try { return hasRuntimeExport(read(f)); } catch { return true; }
    });
    if (seeds.length === 0) {
      return { skip: false, reason: 'changed sources export types only; exact listing decides' };
    }
    const estimate = (opts.estimate ?? estimateRelatedTestFiles)(seeds, {
      ...opts,
      stopAbove: limits.maxTestFiles * STATIC_BREADTH_MARGIN,
    });
    return evaluateStaticBreadth(estimate.testFiles, limits);
  } catch (err) {
    return { skip: false, reason: 'static scan failed; exact listing decides', error: err instanceof Error ? err.message : String(err) };
  }
}

export function changedFilesSince(baseRef, opts = {}) {
  // Include both sides of moves, even when only the destination is in scope.
  const out = (opts.git ?? git)(['diff', '--no-renames', '--name-only', '-z', `${baseRef}...HEAD`], opts);
  return String(out).split('\0').filter(Boolean);
}

// These paths either affect discovery itself or fan out through shared server wiring.
// The local smoke tier cannot cheaply derive a narrow related set for them.
const SHARED_SMOKE_INPUT = /^(?:src\/(?:commands\/server\.ts$|server\/routes(?:\.ts$|\/)|localVerify\/)|tests\/(?:setup\/|vitest-setup\.ts$)|vitest[^/]*\.config\.[cm]?[jt]s$|(?:package(?:-lock)?\.json|pnpm-lock\.yaml)$|packages\/[^/]+\/package\.json$)/;
const SMOKE_TEST = /^tests\/(unit|integration|e2e)\/[a-zA-Z0-9_./-]+\.test\.ts$/;
const DOC = /\.(?:md|mdx)$/;
// Nothing imports these, so a search for related tests cannot find any. Programs there (.mjs, .js) do have importers.
const HOST_DATA = /^\.github\/.*\.(?:ya?ml|json|sh)$/;

export function classifySmokeInputs(changedFiles) {
  const directTests = [];
  const deferredE2e = [];
  for (const file of changedFiles) {
    const lane = SMOKE_TEST.exec(file)?.[1];
    if (lane === 'e2e') deferredE2e.push(file);
    else if (lane) directTests.push(file);
  }
  return {
    directTests,
    deferredE2e,
    sharedInput: changedFiles.find(file => SHARED_SMOKE_INPUT.test(file)) ?? null,
    hasSourceChange: changedFiles.some(file => !SMOKE_TEST.test(file) && !DOC.test(file) && !HOST_DATA.test(file)),
  };
}

/**
 * The environment Vitest starts with: every GIT_* variable removed.
 * Git runs the pre-push hook with GIT_DIR, GIT_INDEX_FILE, GIT_WORK_TREE and
 * friends set; a test that runs git in its own temp repo would inherit them and
 * act on the repo being pushed instead (PRs #130, #277; a car refused at
 * publish on 2026-12-08). Vitest's own `--changed` discovery finds the repo
 * from cwd, which the hook sets to the worktree root.
 */
export function withoutGitEnv(env = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([name]) => !name.startsWith('GIT_')));
}

export const LOCAL_VERIFY_SMOKE_SOURCE = 'src/localVerify/';
export const LOCAL_VERIFY_SMOKE_TEST = /^tests\/(unit|integration|e2e)\/(?:localVerify\/|local-verify-)/;
export const LOCAL_VERIFY_SMOKE_LADDER = 'src/data/feature-ladders.json';

export function supportsDirectSmoke(changed) {
  const source = LOCAL_VERIFY_SMOKE_SOURCE;
  const notes = /^(?:docs\/specs\/|upgrades\/(?:next|side-effects)\/|\.instar\/instar-dev-(?:traces|decisions)\/|src\/data\/awareness\/local-verify-)/;
  return changed.some(file => file.startsWith(source)) && changed.every(file =>
    file.startsWith(source) || file === LOCAL_VERIFY_SMOKE_LADDER || LOCAL_VERIFY_SMOKE_TEST.test(file) || notes.test(file));
}

export function directSmokeCheckoutClean(opts = {}) {
  try {
    return (opts.git ?? git)(['status', '--porcelain', '--untracked-files=all'], opts) === '';
  } catch {
    return false;
  }
}

export function trackedDirectSmokeTests(opts = {}) {
  try {
    const result = (opts.git ?? git)(['ls-files', '-z', '--', 'tests'], opts);
    return new Set(result.split('\0').filter(Boolean));
  } catch {
    return null;
  }
}

export function directSmokeReportMatches(jsonText, expectedCounts) {
  try {
    const results = JSON.parse(jsonText).testResults;
    if (!Array.isArray(results) || results.length !== expectedCounts.size) return false;
    const seen = new Set();
    for (const result of results) {
      const file = result.name;
      const expected = expectedCounts.get(file);
      if (!expected || seen.has(file) || !Array.isArray(result.assertionResults)
        || result.assertionResults.length !== expected.cases
        || result.assertionResults.some(test => !['passed', 'failed', 'pending', 'skipped', 'todo'].includes(test?.status))
        || (expected.mustExecute && !result.assertionResults.some(test => test.status === 'passed' || test.status === 'failed'))) return false;
      seen.add(file);
    }
    return true;
  } catch {
    return false;
  }
}

export function readSmokeLimits(env = process.env) {
  return {
    maxChangedFiles: Number.parseInt(env.INSTAR_PRE_PUSH_SMOKE_MAX_CHANGED_FILES ?? '', 10) || DEFAULT_SMOKE_LIMITS.maxChangedFiles,
    maxTestFiles: Number.parseInt(env.INSTAR_PRE_PUSH_SMOKE_MAX_TEST_FILES ?? '', 10) || DEFAULT_SMOKE_LIMITS.maxTestFiles,
    maxTestCases: Number.parseInt(env.INSTAR_PRE_PUSH_SMOKE_MAX_TEST_CASES ?? '', 10) || DEFAULT_SMOKE_LIMITS.maxTestCases,
  };
}

export function evaluateSmokeBreadth({ changedFileCount, testFileCount, testCaseCount }, limits = DEFAULT_SMOKE_LIMITS) {
  if (changedFileCount > limits.maxChangedFiles) {
    return {
      skip: true,
      reason: `changed file count ${changedFileCount} exceeds local smoke cap ${limits.maxChangedFiles}`,
    };
  }
  if (testFileCount > limits.maxTestFiles) {
    return {
      skip: true,
      reason: `affected test file count ${testFileCount} exceeds local smoke cap ${limits.maxTestFiles}`,
    };
  }
  if (testCaseCount > limits.maxTestCases) {
    return {
      skip: true,
      reason: `affected test case count ${testCaseCount} exceeds local smoke cap ${limits.maxTestCases}`,
    };
  }
  return { skip: false, reason: 'within local smoke caps' };
}

export function summarizeVitestListJson(jsonText, { includeCounts = false } = {}) {
  const text = String(jsonText);
  if (text.trim().length === 0) {
    throw new Error('Vitest list JSON is empty');
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new Error(`Vitest list JSON is malformed: ${err instanceof Error ? err.message : err}`);
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Vitest list JSON must be an array');
  }

  const files = new Map();
  for (const [index, entry] of parsed.entries()) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`Vitest list entry ${index} must be an object`);
    }

    const keys = Object.keys(entry).sort();
    if (keys.length !== 2 || keys[0] !== 'file' || keys[1] !== 'name') {
      throw new Error(`Vitest list entry ${index} must contain exactly "file" and "name"`);
    }
    if (typeof entry.name !== 'string' || entry.name.trim().length === 0) {
      throw new Error(`Vitest list entry ${index} has an invalid name`);
    }
    if (typeof entry.file !== 'string' || entry.file.trim().length === 0 || !path.isAbsolute(entry.file)) {
      throw new Error(`Vitest list entry ${index} has an invalid absolute file path`);
    }

    const file = path.normalize(entry.file);
    files.set(file, (files.get(file) ?? 0) + 1);
  }

  return { testCaseCount: parsed.length, testFileCount: files.size, ...(includeCounts ? { casesByFile: Object.fromEntries(files) } : {}) };
}

/**
 * Parse `vitest list --filesOnly --json` output: an array of `{ file }` entries.
 * Files-only mode skips test-case collection. A related selection can still
 * transform the import graph before it returns this file list.
 */
export function summarizeVitestFilesOnlyJson(jsonText, { includeFiles = false } = {}) {
  const text = String(jsonText);
  if (text.trim().length === 0) throw new Error('Vitest files-only list JSON is empty');
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new Error(`Vitest files-only list JSON is malformed: ${err instanceof Error ? err.message : err}`);
  }
  if (!Array.isArray(parsed)) throw new Error('Vitest files-only list JSON must be an array');
  const files = new Set();
  for (const [index, entry] of parsed.entries()) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`Vitest files-only list entry ${index} must be an object`);
    }
    if (typeof entry.file !== 'string' || entry.file.trim().length === 0 || !path.isAbsolute(entry.file)) {
      throw new Error(`Vitest files-only list entry ${index} has an invalid absolute file path`);
    }
    files.add(path.normalize(entry.file));
  }
  return { testFileCount: files.size, ...(includeFiles ? { files: [...files] } : {}) };
}

export function evaluateAffectedSmokeSelection(
  { changedFileCount, testFileCount, testCaseCount },
  limits = DEFAULT_SMOKE_LIMITS,
) {
  const breadth = evaluateSmokeBreadth({ changedFileCount, testFileCount, testCaseCount }, limits);
  if (breadth.skip) return { action: 'skip', reason: breadth.reason };
  if (testCaseCount === 0) return { action: 'no-tests', reason: 'structured affected set is empty' };
  return { action: 'run', reason: 'structured affected set is within local smoke caps' };
}

export function classifyVitestListRun({ status, signal }) {
  if (status === 0) return { action: 'parse' };
  if (signal === 'SIGTERM') {
    return {
      action: 'verify-indeterminate',
      reason: 'affected-test listing timed out',
      testsRun: 0,
    };
  }
  return { action: 'fail', exitCode: status ?? 1 };
}

function normalizeTestFileName(name, cwd) {
  if (typeof name !== 'string' || name.length === 0) return '';
  if (!cwd || !name.startsWith(`${cwd}/`)) return name;
  return name.slice(cwd.length + 1);
}

function resultHasFailure(result) {
  if (!result || typeof result !== 'object') return false;
  if (result.status === 'failed') return true;
  if (Array.isArray(result.assertionResults)) {
    return result.assertionResults.some(assertion => assertion?.status === 'failed');
  }
  return false;
}

export function failedTestFilesFromVitestJson(jsonText, opts = {}) {
  const cwd = opts.cwd ?? process.cwd();
  const parsed = JSON.parse(String(jsonText));
  const files = new Set();

  for (const result of parsed?.testResults ?? []) {
    if (!resultHasFailure(result)) continue;
    const file = normalizeTestFileName(result.name, cwd);
    if (file) files.add(file);
  }

  return [...files].sort();
}

/**
 * One diagnostic line for test discovery: mode, outcome, elapsed milliseconds
 * (monotonic clock) and counts. Reports at most once; later calls are ignored.
 * Counts that are not known print as "unavailable", never as zero. The line
 * carries no file names, raw errors, environment values or command text, and
 * nothing is persisted. It is read by people only; no decision consumes it.
 */
export const DISCOVERY_OUTCOMES = Object.freeze(['no-changes', 'broad-skip', 'zero-tests', 'discovery-failed', 'selected']);
const DISCOVERY_MODES = new Set(['undetermined', 'direct', 'related']);

function discoveryCount(value) {
  return Number.isInteger(value) && value >= 0 ? String(value) : 'unavailable';
}

export function createDiscoveryReporter({ now = () => performance.now(), log = line => console.log(line) } = {}) {
  const started = now();
  let mode = 'undetermined';
  let reported = false;
  return {
    setMode(next) {
      if (DISCOVERY_MODES.has(next)) mode = next;
    },
    get reported() {
      return reported;
    },
    report(outcome, { changed, files, cases } = {}) {
      if (reported) return false;
      reported = true;
      const elapsedMs = Math.max(0, Math.round(now() - started));
      const safeOutcome = DISCOVERY_OUTCOMES.includes(outcome) ? outcome : 'discovery-failed';
      log(`PRE_PUSH_SMOKE_DISCOVERY mode=${mode} outcome=${safeOutcome} elapsed_ms=${elapsedMs} changed=${discoveryCount(changed)} files=${discoveryCount(files)} cases=${discoveryCount(cases)}`);
      return true;
    },
  };
}
