/**
 * The short run for changes that touch only tests and documents.
 *
 * A pull-request verify whose changed files are ALL test files or documents runs, in each lane,
 * only: the change's own test files, every test that names a changed file, and every test on the
 * folder-scanner list (tests that walk a whole repository folder, so they can read a changed file
 * without naming it). The full run of main after the landing is unchanged. A short pass is marked
 * on its record (`shortRun`), and `hasCompleteGreenGatingLanes` never counts it as complete, so it
 * cannot stand in for a full run anywhere a full run is credited (equal-tree main credit, the
 * red-hold lift, release-preview credit, stacked merges).
 *
 * Every decision here fails closed: an unreadable change list, any path outside the allowed
 * shapes, a harness-changing change, or a test file that cannot be read means the full run.
 *
 * Switch: `monitoring.localVerify.shortRunTestsDocs`. Absent or `on` ⇒ on; `off`, or any other
 * value ⇒ off. Read on the run machine at each verify start.
 */

import path from 'node:path';
import type { Inventory, LaneName } from './inventory.js';
import type { FileDurations } from './shardPlan.js';

export type ShortRunSetting = 'on' | 'off';

/** Absent (undefined/null) or exactly `on` ⇒ on. Anything else, `off` included, ⇒ off. */
export function parseShortRunSetting(v: unknown): ShortRunSetting {
  return v === undefined || v === null || v === 'on' ? 'on' : 'off';
}

/**
 * The only path shapes a qualifying change may contain. A test FILE only (never a helper,
 * fixture or setup file); a Markdown document under docs/ or upgrades/ or at the repository
 * root; and the change's own decision and trace records.
 */
const ALLOWED: readonly RegExp[] = [
  /^tests\/(?!setup\/)(?:[\w.@-]+\/)*[\w.@-]+\.test\.ts$/,
  /^docs\/(?:[\w.@-]+\/)*[\w.@-]+\.md$/,
  /^upgrades\/(?:[\w.@-]+\/)*[\w.@-]+\.md$/,
  /^[\w.@-]+\.md$/,
  /^\.instar\/instar-dev-(?:traces|decisions)\/[\w.@-]+\.json$/,
];
const HELPER_SEGMENT = /\/(?:fixtures|helpers|helper|__fixtures__|__mocks__)\//;

export type ShortRunRefusal = 'changed-files-unreadable' | 'no-changed-files' | 'harness-changing' | 'path-not-allowed';

/** Whether a change qualifies. `changed` null ⇒ unreadable. */
export function qualifiesForShortRun(changed: ReadonlySet<string> | null, harnessChanging: boolean):
  { ok: true } | { ok: false; reason: ShortRunRefusal; path?: string } {
  if (changed === null) return { ok: false, reason: 'changed-files-unreadable' };
  if (changed.size === 0) return { ok: false, reason: 'no-changed-files' };
  if (harnessChanging) return { ok: false, reason: 'harness-changing' };
  for (const p of [...changed].sort()) {
    if (p.includes('..') || HELPER_SEGMENT.test(`/${p}`) || !ALLOWED.some((re) => re.test(p))) return { ok: false, reason: 'path-not-allowed', path: p };
  }
  return { ok: true };
}

/**
 * Tests that walk a whole repository folder a qualifying change can touch (tests/, docs/,
 * upgrades/, site/, the instar-dev record folders). They always run in a short run. The unit test
 * tests/unit/localVerify/shortRun-scanners-complete.test.ts finds every such test by the same rule
 * and fails when one is on neither this list nor NOT_FOLDER_SCANNERS, so a new scanner cannot be
 * missed. Over-listing only costs time.
 */
export const FOLDER_SCANNERS: readonly string[] = Object.freeze([
  'tests/e2e/feedback-execute-lifecycle.test.ts',
  'tests/e2e/pool-readiness-lifecycle.test.ts',
  'tests/e2e/upgrade-guide-lifecycle.test.ts',
  'tests/integration/agent-worktree-reaper-generated-files.test.ts',
  'tests/integration/duplicate-build-guard-gates.test.ts',
  'tests/integration/ecosystem-idea-service.test.ts',
  'tests/integration/migration-guarantee.test.ts',
  'tests/integration/test-runner-bound-meta.test.ts',
  'tests/integration/upgrade-guide-pipeline.test.ts',
  'tests/unit/ProjectAppCustomSource.test.ts',
  'tests/unit/agent-worktree-reaper-generated-files.test.ts',
  'tests/unit/agent-worktree-reaper-untracked-state.test.ts',
  'tests/unit/agent-worktree-reaper.test.ts',
  'tests/unit/browser-lane.test.ts',
  'tests/unit/design-screen-registry.test.ts',
  'tests/unit/feature-delivery-completeness.test.ts',
  'tests/unit/feature-ladders-coverage.test.ts',
  'tests/unit/file-routes-never-served-key-material.test.ts',
  'tests/unit/host-test-runner-semaphore.test.ts',
  'tests/unit/instar-dev-precommit-audit-staging.test.ts',
  'tests/unit/instar-dev-precommit-deferrals.test.ts',
  'tests/unit/localVerify/LocalVerifyService.test.ts',
  'tests/unit/localVerify/landingApart.test.ts',
  'tests/unit/localVerify/releaseLocalProof.test.ts',
  'tests/unit/localVerify/shortRun-scanners-complete.test.ts',
  'tests/unit/machine-local-policy-fences.test.ts',
  'tests/unit/no-raw-nul-bytes-in-source.test.ts',
  'tests/unit/package-completeness.test.ts',
  'tests/unit/registry-asset-freshness.test.ts',
  'tests/unit/release-local-steps.test.ts',
  'tests/unit/standards-enforcement-auditor.test.ts',
  'tests/unit/standards-registry-asset.test.ts',
  'tests/unit/studio-serving-trace.test.ts',
  'tests/unit/test-fixed-wait-ratchet.test.ts',
  'tests/unit/test-runner-config-guard.test.ts',
  'tests/unit/test-setup-hermetic-codex-home.test.ts',
  'tests/unit/test-socket-path-ratchet.test.ts',
  'tests/unit/topic-profile-temp-teardown-ratchet.test.ts',
  'tests/unit/upgrade-guide-check.test.ts',
  'tests/unit/vitest-lane-callers.test.ts',
  'tests/unit/whole-src-scan-tests-ratchet.test.ts',
  'tests/unit/write-trace-gate-selfcheck.test.ts',
]);

/** Tests the scanner rule matches that were read and found not to walk a repository folder. */
export const NOT_FOLDER_SCANNERS: readonly string[] = Object.freeze([
  // walkToEnabled is a feature-switch walk; its 'docs' folder is made inside a temporary folder.
  'tests/e2e/console-home-lifecycle.test.ts',
  // The short run's own tests: the folder walks in them are sample text, never run.
  'tests/unit/localVerify/firstPartFlow.test.ts',
  'tests/unit/localVerify/shortRun.test.ts',
  // walkReleaseChain walks git commits; its upgrades/ paths are written inside a temporary repository.
  'tests/unit/localVerify/releaseChainProof.test.ts',
]);

/** The scanner rule, shared with the completeness test: a folder walk plus a repository folder named. */
const WALK = /\breaddirSync\s*\(|\breaddir\s*\(|\bglobSync\s*\(|\bfg\.sync\s*\(|\bwalk\w*\s*\(/;
const FOLDER = '(?:tests|docs|upgrades|site|\\.instar/instar-dev-traces|\\.instar/instar-dev-decisions)';
const QUOTED_FOLDER = new RegExp(`['"\`]${FOLDER}(?:/[\\w.-]+)*/?['"\`]`, 'g');
const JOINED_FOLDER = /(?:process\.cwd\(\)|REPO\w*|repo\w*|ROOT\w*|root\w*|projectRoot|__dirname[^,)]*)\s*,\s*'(tests|docs|upgrades|site|\.instar)'(?:\s*,\s*'([\w.-]+)')?/g;
const FILE_EXT = /\.(?:ts|js|json|md|mjs|sh|txt|css|astro)['"`]$/;

/** Whether a test's text looks like it walks a repository folder a qualifying change can touch. */
export function looksLikeFolderScanner(text: string): boolean {
  if (!WALK.test(text)) return false;
  for (const m of text.matchAll(QUOTED_FOLDER)) if (!FILE_EXT.test(m[0])) return true;
  for (const m of text.matchAll(JOINED_FOLDER)) if (m[1] !== '.instar' || (m[2] ?? '').startsWith('instar-dev-')) return true;
  return false;
}

/** Whether a test names a changed path: the whole path, or its file name and folder as separate quoted words. */
export function namesChangedPath(text: string, changedPath: string): boolean {
  if (text.includes(changedPath)) return true;
  const base = path.posix.basename(changedPath);
  const folder = path.posix.basename(path.posix.dirname(changedPath));
  const quoted = (w: string) => text.includes(`'${w}'`) || text.includes(`"${w}"`) || text.includes(`\`${w}\``);
  return folder !== '.' && quoted(base) && quoted(folder);
}

const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Whether a source file's text reads a changed document (Small Failures 8ce7c4e0): the full path,
 * the document's own folder quoted (`'docs/frameworks'`, a trailing slash allowed), or that folder
 * as joined quoted parts (`'docs', 'frameworks'`). A root document matches on its quoted name.
 * A test that reaches such a source file can read the document without naming it, so the
 * change takes the full run.
 */
export function sourceReadsDocument(text: string, doc: string): boolean {
  if (text.includes(doc)) return true;
  const dir = path.posix.dirname(doc);
  const q = '[\'"`]';
  if (dir === '.') return new RegExp(`${q}${esc(doc)}${q}`).test(text);
  if (new RegExp(`${q}${esc(dir)}/?${q}`).test(text)) return true;
  const parts = dir.split('/').map((d) => `${q}${esc(d)}${q}`);
  return parts.length > 1 && new RegExp(parts.join('\\s*,\\s*')).test(text);
}

/** The source files whose text is checked for document reads: TypeScript and JavaScript under src/. */
const SOURCE_FILE = /^src\/.+\.(?:ts|tsx|js|mjs|cjs)$/;

/**
 * The second qualification step, after qualifiesForShortRun: no changed document may be read by
 * source code. An unreadable source file refuses (fail closed). Only run when the change has a document.
 */
export function documentsReadBySource(changed: ReadonlySet<string>, treePaths: readonly string[], readText: (p: string) => string | null):
  { ok: true } | { ok: false; reason: 'doc-read-by-source' | 'source-unreadable'; path: string } {
  const docs = [...changed].filter((p) => p.endsWith('.md')).sort();
  if (docs.length === 0) return { ok: true };
  for (const f of treePaths) {
    if (!SOURCE_FILE.test(f)) continue;
    const text = readText(f);
    if (text === null) return { ok: false, reason: 'source-unreadable', path: f };
    const hit = docs.find((d) => sourceReadsDocument(text, d));
    if (hit) return { ok: false, reason: 'doc-read-by-source', path: hit };
  }
  return { ok: true };
}

/**
 * Whether a test imports a changed test file by its module specifier (`'../integration/x.test.js'`),
 * which names neither the .ts path nor the quoted file name (Small Failures 8ce7c4e0, HARM 2).
 */
export function importsChangedTest(text: string, changedPath: string): boolean {
  if (!changedPath.endsWith('.test.ts')) return false;
  const stem = esc(path.posix.basename(changedPath).slice(0, -'.ts'.length));
  return new RegExp(`['"\`](?:[^'"\`\\n]*/)?${stem}(?:\\.[cm]?[jt]s)?['"\`]`).test(text);
}

export interface ShortRunSelection {
  byLane: Record<LaneName, string[]>;
  /** Per lane: own test files, readers by name, scanners, and the lane-presence file (0 or 1). */
  why: Record<LaneName, { own: number; readers: number; scanners: number; presence: number }>;
}

/**
 * The short run's files. `readText` reads a test file from the merged tree (null ⇒ unreadable,
 * which refuses the short run: the caller runs in full). A lane left with no file gets ONE
 * presence file (its fastest recorded file, else its first by path) so the record keeps a run,
 * passing gating lane; the record's `shortRun` field says how many files each lane ran.
 */
export function selectShortRun(input: {
  inventory: Inventory; changed: ReadonlySet<string>; readText: (p: string) => string | null;
  durations: FileDurations; scanners?: readonly string[];
}): ShortRunSelection | null {
  const scanners = new Set(input.scanners ?? FOLDER_SCANNERS);
  const byLane = {} as Record<LaneName, string[]>;
  const why = {} as ShortRunSelection['why'];
  for (const [lane, files] of Object.entries(input.inventory.byLane) as [LaneName, string[]][]) {
    const chosen = new Set<string>();
    const w = { own: 0, readers: 0, scanners: 0, presence: 0 };
    for (const f of files) {
      if (input.changed.has(f)) { chosen.add(f); w.own++; continue; }
      if (scanners.has(f)) { chosen.add(f); w.scanners++; continue; }
      const text = input.readText(f);
      if (text === null) return null;
      if ([...input.changed].some((c) => namesChangedPath(text, c) || importsChangedTest(text, c))) { chosen.add(f); w.readers++; }
    }
    if (chosen.size === 0 && files.length > 0) {
      const timed = files.filter((f) => Number.isFinite(input.durations[f])).sort((a, b) => input.durations[a]! - input.durations[b]! || (a < b ? -1 : 1));
      chosen.add(timed[0] ?? [...files].sort()[0]!);
      w.presence = 1;
    }
    byLane[lane] = files.filter((f) => chosen.has(f));
    why[lane] = w;
  }
  return { byLane, why };
}
