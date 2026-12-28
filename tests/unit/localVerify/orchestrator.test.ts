import { CAUSES_FILE_MAX_BYTES, FailureEvidence, FALLBACK_CAUSE_WITHHELD } from '../../../src/localVerify/failureEvidence.js';
// safe-git-allow: test fixture setup — builds a throwaway repo for the directory-rename regression.
// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
/**
 * Tier-1 tests for the local-verify run orchestrator (spec
 * local-verify-merge-authority.md §2 Run steps 1–5 and 8) with fake seams:
 * the git / process / fs / clock / holders seams are in-memory, so every
 * branch (happy path, conflict, each deadline, dirty tree, harness read
 * failure, single flight) is exercised without spawning anything.
 */

import path from 'node:path';
import crypto from 'node:crypto';
import { describe, it, expect, vi } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import {
  runVerify, INSTALL_INPUTS, verifyPaths, splitScript, parseNameStatus, bareConfigTemplate,
  type OrchestratorSeams, type VerifyRunInput, type VerifyRunResult, type GitResult, type ExecResult,
} from '../../../src/localVerify/orchestrator.js';
import { parseVitestJson } from '../../../src/localVerify/laneReport.js';
import { realExec, realGit } from '../../../src/localVerify/orchestratorSeams.js';
import { BORROWED_CANARY, BORROWED_CANARY_FILES } from '../../../src/localVerify/borrowedCanary.js';
import { LOCAL_VERIFY_DEADLINES, LOCAL_VERIFY_LIMITS } from '../../../src/localVerify/policy.js';
import { oneRetryOn } from '../../../src/localVerify/oneRetry.js';

/** Lane processes in one verify: unit + the integration shards + the e2e shards. */
const LANE_PROCS = 1 + LOCAL_VERIFY_LIMITS.integrationShards + LOCAL_VERIFY_LIMITS.e2eShards;
const E2E_N = LOCAL_VERIFY_LIMITS.e2eShards;
/** An e2e lane process (its config), whatever the shard. */
const isE2e = (args: string[]) => args.includes('vitest.e2e.config.ts');
import { artifactSha256 } from '../../../scripts/lib/instar-dev-trace.mjs';

const HOME = '/agents/echo';
const HEAD = 'a'.repeat(40);
const BASE = 'b'.repeat(40);
const MB = 'c'.repeat(40);
const TREE = 'd'.repeat(40);
const COMMIT = 'e'.repeat(40);
const MIN = 60_000;
const P = verifyPaths(HOME, HEAD);

const TEST_FILES = ['tests/unit/a.test.ts', 'tests/integration/b.test.ts', 'tests/e2e/c.test.ts'];
const PKG = JSON.stringify({
  name: 'instar',
  scripts: { build: 'tsc && node scripts/gen.mjs', lint: 'tsc --noEmit && node scripts/lint-a.js' },
  devDependencies: { vitest: '^2.1.9' },
});
const UNIT_SRC = `import { it } from 'vitest'; it('a', () => {});`;

function vitestReport(rel: string, statuses: readonly string[], msg = 'boom'): string {
  return vitestReportMany({ [rel]: statuses }, msg);
}
function vitestReportMany(byFile: Record<string, readonly string[]>, msg = 'boom'): string {
  return JSON.stringify({
    testResults: Object.entries(byFile).map(([rel, statuses]) => ({
      name: path.join(P.runDir, rel), status: statuses.includes('failed') ? 'failed' : 'passed', message: '',
      startTime: 0, endTime: 1,
      assertionResults: statuses.map((s, i) => ({ status: s, title: `t${i}`, fullName: `t${i}`, ancestorTitles: [], failureMessages: s === 'failed' ? [msg] : [], meta: {} })),
    })),
  });
}

/** A named test in a fake report (spec local-verify-import-related-rerun.md). */
interface NamedTest { name: string; status: string; msg?: string }
function namedReport(byFile: Record<string, NamedTest[] | { tests: NamedTest[]; message?: string; status?: 'passed' | 'failed' }>): string {
  return JSON.stringify({
    testResults: Object.entries(byFile).map(([rel, v]) => {
      const tests = Array.isArray(v) ? v : v.tests;
      const message = Array.isArray(v) ? '' : v.message ?? '';
      const status = (!Array.isArray(v) && v.status) || (tests.some((t) => t.status === 'failed') || message ? 'failed' : 'passed');
      return {
        name: path.join(P.runDir, rel), status, message, startTime: 0, endTime: 1,
        assertionResults: tests.map((t) => ({ status: t.status, title: t.name, fullName: t.name, ancestorTitles: [], failureMessages: t.status === 'failed' ? [t.msg ?? 'boom'] : [], meta: {} })),
      };
    }),
  });
}

interface FakeOpts {
  /** A lane whose files report NAMED tests (replaces the lane's single file, like `laneFiles`). */
  laneNamed?: Partial<Record<'unit' | 'integration' | 'e2e', Record<string, NamedTest[] | { tests: NamedTest[]; message?: string; status?: 'passed' | 'failed' }>>>;
  /** Named solo-run reports per file: one list per run, the last one repeated. */
  rerunNamed?: Record<string, NamedTest[][]>;
  /** Extra test files in the merge tree (reported by a test's own exec override). */
  extraTree?: string[];
  /** Per-step durations (ms) for exec steps, by step key: npm-ci, build, lint, unit, integration, e2e. */
  durations?: Partial<Record<string, number>>;
  gitTimeout?: string; // a git verb that times out
  gitDurations?: Partial<Record<string, number>>;
  mergeTreeStatus?: number;
  npmCiStatus?: number;
  /** fix-classification §4: answer the switched-off evaluation (head = run worktree, main = main's tree); 'throw' evaluates with a failing exit. */
  universe?: { head: string[] | 'fail'; main: string[] | 'fail' };
  lintStatus?: number;
  laneStatuses?: Partial<Record<'unit' | 'integration' | 'e2e', readonly string[]>>;
  porcelain?: string;
  diff?: string;
  /** rev:path → text; a missing key makes `show` fail. */
  shows?: Record<string, string>;
  /** Holders seen before each lane, consumed in order of calls. */
  holders?: Array<number[]>;
  /** A lane with several files: file → statuses of its first run (replaces the lane's single file). */
  laneFiles?: Partial<Record<'unit' | 'integration' | 'e2e', Record<string, string[]>>>;
  /** Isolation re-run outcome per file (default passes); 'deadline' = the re-run hits its deadline. */
  rerun?: Record<string, string[] | 'deadline'>;
  /** Duration of each isolation re-run (default 1000 ms). */
  rerunMs?: number;
  /** Unhandled errors the trusted reporter records per lane run (default 0). */
  unhandled?: Partial<Record<'unit' | 'integration' | 'e2e', number>>;
  /** Unhandled errors in an isolation re-run (default 0). */
  rerunUnhandled?: number;
  /** No trusted reporter available (unknown unhandled count). */
  noReporter?: boolean;
  /** Relative import graph per test file (default: the file alone). */
  imports?: Record<string, string[]>;
  /** Test-side files (repo-relative) that reach changed code at runtime without an import edge. */
  runtimeReach?: Record<string, import('../../../src/localVerify/runtimeImportGraph.js').OpaqueReach>;
  /** Make the import graph seam throw for these failed files (repo-relative). */
  importGraphThrows?: string[];
  /** `git log` responder (default: empty output). */
  log?: (args: string[]) => GitResult;
  /** Lanes whose run only ends when the run's fail-fast signal aborts it (when a signal is passed). */
  hang?: Array<'unit' | 'integration' | 'e2e'>;
  /** Override a lane's exit code (e.g. null = killed by a signal after writing its report). */
  laneExit?: Partial<Record<'unit' | 'integration' | 'e2e', number | null>>;
  /** Isolation re-runs that only end when the run's fail-fast signal aborts them. */
  rerunHang?: string[];
  /** Results of the focused first run and optional retry. */
  preflightStatuses?: Array<'passed' | 'failed'>;
  preflightQuiescent?: boolean;
  preflightRunDurationMs?: number;
  /** Answer some git calls differently (null: the default answer). */
  gitOverride?: (args: string[]) => GitResult | null;
  /** Extra files present in the run worktree (relative path → text), e.g. tests/rule-tests.json. */
  runFiles?: Record<string, string>;
}

function fake(o: FakeOpts = {}) {
  let t = 1_700_000_000_000;
  const files = new Map<string, string>();
  const dirs = new Set<string>();
  const removed: string[] = [];
  const gitCalls: Array<{ args: string[]; cwd: string; gitDir: string; workTree?: string; timeoutMs: number }> = [];
  const execCalls: Array<{ command: string; args: string[]; env: NodeJS.ProcessEnv; deadlineMs: number }> = [];
  const logs: Array<Record<string, unknown>> = [];
  let holderCall = 0;
  let pid = 1000;
  let preflightRun = 0;
  let changeInRunDir = false; // what the run's folder holds: main first, then the change
  const soloRuns = new Map<string, number>();
  const shardLists: Array<{ lane: string; files: string[] }> = [];

  files.set(path.join(P.runDir, 'package.json'), PKG);
  for (const [rel, text] of Object.entries(o.runFiles ?? {})) files.set(path.join(P.runDir, rel), text);
  const shows: Record<string, string> = o.shows ?? {
    [`${HEAD}:package.json`]: PKG,
    [`${HEAD}:tests/unit/a.test.ts`]: UNIT_SRC,
    [`${MB}:tests/unit/a.test.ts`]: UNIT_SRC,
  };

  const gitImpl = (args: string[]): GitResult => {
    const ok = (stdout = ''): GitResult => ({ status: 0, stdout, stderr: '', timedOut: false });
    const verb = args[0];
    const over = o.gitOverride?.(args);
    if (over) return over;
    if (o.gitTimeout === verb) return { status: null, stdout: '', stderr: 'timeout', timedOut: true };
    switch (verb) {
      case 'init': dirs.add(P.bare); dirs.add(path.join(P.bare, 'objects')); dirs.add(path.join(P.bare, 'refs')); files.set(path.join(P.bare, 'HEAD'), 'ref: refs/heads/main'); return ok();
      case 'merge-tree': return o.mergeTreeStatus ? { status: o.mergeTreeStatus, stdout: `${TREE}\nCONFLICT`, stderr: '', timedOut: false } : ok(`${TREE}\n`);
      case 'commit-tree': return ok(`${COMMIT}\n`);
      case 'worktree': {
        if (args[1] === 'add') { if (args[3] === P.runDir) changeInRunDir = args[4] !== BASE; dirs.add(args[3]); files.set(path.join(args[3], '.git'), `gitdir: ${P.bare}/worktrees/${path.basename(args[3])}\n`); }
        if (args[1] === 'remove') dirs.delete(args[2]);
        return ok();
      }
      case 'status': return ok(o.porcelain ?? '');
      case 'ls-tree': {
        const extra = [...Object.values(o.laneFiles ?? {}), ...Object.values(o.laneNamed ?? {})].flatMap((m) => Object.keys(m ?? {}));
        return ok(['package.json', 'src/index.ts', ...TEST_FILES, ...extra, ...(o.extraTree ?? []), 'tests/fixtures/x.test.ts'].join('\n') + '\n');
      }
      case 'checkout': changeInRunDir = true; return ok();
      case 'merge-base': return ok(`${MB}\n`);
      case 'diff': return ok(o.diff ?? 'M\ttests/unit/a.test.ts\nM\tsrc/index.ts\n');
      case 'log': return o.log ? o.log(args) : ok('');
      case 'show': {
        const k = args[1];
        return k in shows ? ok(shows[k]) : { status: 128, stdout: '', stderr: 'fatal: bad object', timedOut: false };
      }
      default: return ok();
    }
  };

  const stepKey = (command: string, args: string[]): string => {
    if (command === 'npm') return 'npm-ci';
    if (command === 'sh') return args[1].startsWith('tsc --noEmit') || args[1].includes('lint') ? 'lint' : 'build';
    const cfg = args[args.indexOf('--config') + 1];
    return cfg === 'vitest.config.ts' ? 'unit' : cfg.includes('integration') ? 'integration' : 'e2e';
  };

  const seams: OrchestratorSeams = {
    async git(args, opts) {
      gitCalls.push({ args, cwd: opts.cwd, gitDir: opts.gitDir, workTree: opts.workTree, timeoutMs: opts.timeoutMs });
      const duration = o.gitDurations?.[args[0]] ?? 0;
      t += Math.min(duration, opts.timeoutMs);
      if (duration > opts.timeoutMs) return { status: null, stdout: '', stderr: 'timeout', timedOut: true };
      return gitImpl(args);
    },
    async exec(command, args, opts) {
      if (command === 'npm' && opts.cwd !== P.runDir && !o.universe) {
        return { status: 1, signal: null, stdout: '', stderr: 'no fixture base install', deadlineKilled: false, pid: null };
      }
      execCalls.push({ command, args, env: opts.env, deadlineMs: opts.deadlineMs });
      opts.onPid?.(++pid);
      if (o.universe && command === process.execPath && String(args[0]).endsWith('vite-node.mjs')) {
        const side = opts.cwd === P.runDir && changeInRunDir ? o.universe.head : o.universe.main;
        return side === 'fail'
          ? { status: 1, signal: null, stdout: '', stderr: 'loader failed', deadlineKilled: false, pid }
          : { status: 0, signal: null, stdout: `noise\n${JSON.stringify(side)}\n`, stderr: '', deadlineKilled: false, pid };
      }
      if (args.includes('vitest.push.config.ts')) {
        const out = args.find((a) => a.startsWith('--json=') || a.startsWith('--outputFile.json='))!.split('=')[1];
        const selected = 'tests/unit/a.test.ts';
        if (args[0] === 'list') {
          files.set(out, JSON.stringify(args.includes('--filesOnly')
            ? [{ file: path.join(P.runDir, selected) }]
            : [{ file: path.join(P.runDir, selected), name: 'a' }]));
          t += 1000;
          return { status: 0, signal: null, stdout: '', stderr: '', deadlineKilled: false, pid, quiescent: o.preflightQuiescent ?? true };
        }
        const status = o.preflightStatuses?.[preflightRun++] ?? 'passed';
        const duration = o.preflightRunDurationMs ?? 1000;
        if (duration > opts.deadlineMs) {
          t += opts.deadlineMs;
          return { status: null, signal: 'SIGTERM', stdout: '', stderr: '', deadlineKilled: true, pid,
            quiescent: o.preflightQuiescent ?? true };
        }
        files.set(out, vitestReport(selected, [status]));
        if (opts.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE) files.set(opts.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE, JSON.stringify({ v: 1, unhandledErrors: 0, messages: [] }));
        t += duration;
        return { status: status === 'failed' ? 1 : 0, signal: null, stdout: '', stderr: '', deadlineKilled: false, pid, quiescent: o.preflightQuiescent ?? true };
      }
      const key = stepKey(command, args);
      const dur = o.durations?.[key] ?? 1000;
      const r = (status: number | null): ExecResult => ({ status, signal: null, stdout: '', stderr: '', deadlineKilled: false, pid });
      let spent = 0;
      for (let more = opts.deadlineMs; dur - spent > more;) {
        t += more; spent += more;
        more = opts.moreTimeMs?.() ?? 0;
        if (more <= 0) return { ...r(null), signal: 'SIGTERM', deadlineKilled: true };
      }
      t += dur - spent;
      if (key === 'npm-ci') return r(o.npmCiStatus ?? 0);
      if (key === 'lint') return r(o.lintStatus ?? 0);
      if (key === 'build') return r(0);
      const out = args.find((a) => a.startsWith('--outputFile='))!.slice('--outputFile='.length);
      const cfg = args[args.indexOf('--config') + 1];
      const lane = cfg === 'vitest.config.ts' ? 'unit' : cfg.includes('integration') ? 'integration' : 'e2e';
      if (o.hang?.includes(lane) && opts.signal) {
        const sig = opts.signal;
        await new Promise<void>((res) => { if (sig.aborted) res(); else sig.addEventListener('abort', () => res(), { once: true }); });
        return { ...r(null), signal: 'SIGTERM', aborted: true };
      }
      const errFile = opts.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE;
      const isRerun = out.includes('-rerun-');
      if (errFile && args.includes('--reporter=/opt/instar/dist/localVerify/unhandledErrorsReporter.js')) {
        files.set(errFile, JSON.stringify({ v: 1, unhandledErrors: isRerun ? (o.rerunUnhandled ?? 0) : (o.unhandled?.[lane] ?? 0), messages: [] }));
      }
      const positional = args.slice(1).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--config');
      if (positional.length > 0 && !isRerun) {
        // A balanced shard: an explicit file list. It reports exactly the lane's files it names.
        shardLists.push({ lane, files: positional });
        // vitest's real rule: a file runs when any filter is a case-insensitive substring of its path.
        const mine = (o.laneFiles?.[lane] ? Object.keys(o.laneFiles[lane]!) : [TEST_FILES.find((f) => f.includes(`/${lane}/`))!]).filter((f) => positional.some((q) => f.toLowerCase().includes(q.toLowerCase())));
        files.set(out, mine.length ? vitestReportMany(Object.fromEntries(mine.map((f) => [f, o.laneFiles?.[lane]?.[f] ?? o.laneStatuses?.[lane] ?? ['passed']]))) : JSON.stringify({ testResults: [] }));
        if (out.endsWith('-focus.json')) {
          const doc = JSON.parse(files.get(out)!);
          const statuses = mine.flatMap(file => o.laneFiles?.[lane]?.[file] ?? o.laneStatuses?.[lane] ?? ['passed']);
          files.set(out, JSON.stringify({ ...doc, success: statuses.every(x => x === 'passed'),
            numFailedTestSuites: statuses.includes('failed') ? 1 : 0, numPendingTestSuites: 0, numFailedTests: statuses.filter(x => x === 'failed').length,
            numPassedTests: statuses.filter(x => x === 'passed').length, numPendingTests: 0, numTodoTests: 0, numTotalTests: statuses.length }));
        }
        return r(mine.some((f) => (o.laneFiles?.[lane]?.[f] ?? o.laneStatuses?.[lane] ?? []).includes('failed')) ? 1 : 0);
      }
      if (positional.length > 0) {
        // An isolation re-run of one file.
        const file = positional[0];
        if (o.rerunHang?.includes(file) && opts.signal) {
          const sig = opts.signal;
          await new Promise<void>((res) => { if (sig.aborted) res(); else sig.addEventListener('abort', () => res(), { once: true }); });
          return { ...r(null), signal: 'SIGTERM', aborted: true };
        }
        const outcome = o.rerun?.[file] ?? ['passed'];
        const rd = o.rerunMs ?? 1000;
        if (outcome === 'deadline' || rd > opts.deadlineMs) { t += opts.deadlineMs; return { ...r(null), signal: 'SIGTERM', deadlineKilled: true }; }
        t += rd - dur; // (dur was already added)
        const namedRuns = o.rerunNamed?.[file];
        if (namedRuns) {
          const n = soloRuns.get(file) ?? 0;
          soloRuns.set(file, n + 1);
          const tests = namedRuns[Math.min(n, namedRuns.length - 1)];
          files.set(out, namedReport({ [file]: tests }));
          return r(tests.some((x) => x.status === 'failed') ? 1 : 0);
        }
        files.set(out, vitestReport(file, outcome, 'boom again'));
        return r(outcome.includes('failed') ? 1 : 0);
      }
      const shard = args.find((a) => a.startsWith('--shard='));
      if (shard && !shard.startsWith('--shard=1/')) {
        files.set(out, JSON.stringify({ testResults: [] }));
        return r(0);
      }
      const namedLane = o.laneNamed?.[lane];
      if (namedLane) {
        files.set(out, namedReport(namedLane));
        return r(Object.values(namedLane).some((v) => (Array.isArray(v) ? v : v.tests).some((x) => x.status === 'failed') || (!Array.isArray(v) && !!v.message)) ? 1 : 0);
      }
      // `--exclude=<path>` removes exactly that path from what the process runs (a lane's rest after its first part).
      const excluded = new Set(args.filter((a) => a.startsWith('--exclude=')).map((a) => a.slice('--exclude='.length)));
      const all = o.laneFiles?.[lane];
      const many = all && excluded.size > 0 ? Object.fromEntries(Object.entries(all).filter(([f]) => !excluded.has(f))) : all;
      if (many) {
        files.set(out, vitestReportMany(many));
        return r(Object.values(many).some((x) => x.includes('failed')) ? 1 : 0);
      }
      const file = TEST_FILES.find((f) => f.includes(`/${lane}/`))!;
      const statuses = o.laneStatuses?.[lane] ?? ['passed'];
      files.set(out, vitestReport(file, statuses));
      if (o.laneExit && lane in o.laneExit) return r(o.laneExit[lane] as number | null);
      return r(statuses.includes('failed') ? 1 : 0);
    },
    fs: {
      exists: (p) => files.has(p) || dirs.has(p) || (!!o.universe && p.endsWith('/node_modules/vite-node/vite-node.mjs')),
      mkdirp: (p) => { dirs.add(p); },
      writeFile: (p, d) => { files.set(p, typeof d === 'string' ? d : Buffer.from(d).toString('utf-8')); },
      readFile: (p) => files.get(p) ?? (p.includes('/runs/') && p.endsWith('/package.json') ? PKG : null),
      size: (p) => (files.has(p) ? Buffer.byteLength(files.get(p)!) : null),
      readRegularBounded: (p, max) => { const t = files.get(p); if (t === undefined) return { skipped: 'unreadable' }; const data = Buffer.from(t); return data.byteLength > max ? { skipped: 'over' } : { data, bytes: data.byteLength }; },
      mkdtemp: (prefix) => { const d = `/tmp/${prefix}${dirs.size}`; dirs.add(d); return d; },
      removeTree: async (p) => { removed.push(p); dirs.delete(p); for (const k of [...files.keys()]) if (k.startsWith(p + '/')) files.delete(k); },
    },
    now: () => t,
    sleep: async (ms) => { t += ms; },
    foreignSuiteHolders: () => (o.holders?.[holderCall++] ?? []).map((pid) => ({ pid })),
    log: (e) => { logs.push(e); },
    unhandledErrorsReporter: () => (o.noReporter ? null : '/opt/instar/dist/localVerify/unhandledErrorsReporter.js'),
    importGraph: (fs2) => fs2.flatMap((abs) => {
      const rel = path.relative(P.runDir, abs);
      if (o.importGraphThrows?.includes(rel)) throw new Error(`import-scan-failed: computed import() target in ${rel}`);
      return [abs, ...(o.imports?.[rel] ?? []).map((x) => path.join(P.runDir, x))];
    }),
    runtimeReach: (_runDir, rel) => {
      const hit = rel.find((r) => o.runtimeReach?.[r]);
      return hit ? { file: hit, reason: o.runtimeReach![hit] } : null;
    },
  };
  return { seams, files, dirs, removed, gitCalls, execCalls, logs, shardLists, now: () => t };
}

function input(over: Partial<VerifyRunInput> = {}): VerifyRunInput {
  return {
    repo: 'JKHeadley/instar', pr: 42, headSha: HEAD, baseSha: BASE, baseRefName: 'main', agentHome: HOME,
    remoteUrl: 'https://github.com/JKHeadley/instar.git', nodeVersion: 'v24.1.0', machineId: 'm_studio',
    verifierVersion: '1.3.1204', policyHash: 'f'.repeat(64), protectedList: ['.github/', 'scripts/safe-merge.mjs'],
    baseEnv: { PATH: '/usr/bin:/bin', HOME: '/Users/x', CI: 'true' },
    isolation: { allowed: true, notCleanOnGreenMain: [] }, ...over,
  };
}

describe('helpers', () => {
  it('splitScript splits on && and trims', () => {
    expect(splitScript('tsc --noEmit && node a.js &&  node b.js --x ')).toEqual(['tsc --noEmit', 'node a.js', 'node b.js --x']);
    expect(splitScript(undefined)).toEqual([]);
  });
  it('parseNameStatus reads A/M/D rows', () => {
    expect(parseNameStatus('A\ta.ts\nD\tb.ts\nM\tc d.ts\n')).toEqual([
      { status: 'A', path: 'a.ts' }, { status: 'D', path: 'b.ts' }, { status: 'M', path: 'c d.ts' },
    ]);
  });
  it('the bare config pins the identity and an empty hooks dir', () => {
    const c = bareConfigTemplate('https://example/x.git');
    expect(c).toContain('email = noreply@local');
    expect(c).toContain('name = local-verify');
    expect(c).toContain('hooksPath = hooks');
    expect(c).toContain('url = https://example/x.git');
    expect(c).toMatch(/\[merge\]\s*\n\s*directoryRenames = false/);
  });

  // Found on the first real run (PR 2247, 2026-10-21): every release moves
  // upgrades/next/*.md out, so git's directory-rename guess "moved" a PR's new
  // fragment and reported a conflict that GitHub (MERGEABLE) does not.
  it('a release that empties a directory does not make a PR adding to it conflict', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-dirrename-'));
    const g = (...a: string[]) => execFileSync('git', a, { cwd: dir, encoding: 'utf-8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } }).trim();
    try {
      g('init', '-q', '-b', 'main');
      g('config', 'user.email', 't@t'); g('config', 'user.name', 't');
      fs.mkdirSync(path.join(dir, 'upgrades/next'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'upgrades/next/a.md'), 'a\n');
      fs.writeFileSync(path.join(dir, 'upgrades/next/b.md'), 'b\n');
      g('add', '.'); g('commit', '-qm', 'base');
      g('checkout', '-qb', 'pr');
      fs.writeFileSync(path.join(dir, 'upgrades/next/c.md'), 'c\n');
      g('add', '.'); g('commit', '-qm', 'pr adds a fragment');
      g('checkout', '-q', 'main');
      g('mv', 'upgrades/next/a.md', 'upgrades/a.md'); g('mv', 'upgrades/next/b.md', 'upgrades/b.md');
      g('commit', '-qm', 'release moves fragments');
      // Without the setting git guesses a directory rename and conflicts.
      expect(() => g('merge-tree', '--write-tree', 'main', 'pr')).toThrow();
      // With the template's setting, as the bare clone runs it, the merge is clean.
      fs.appendFileSync(path.join(dir, '.git/config'), bareConfigTemplate('x').split('[merge]')[1] ? `[merge]${bareConfigTemplate('x').split('[merge]')[1]}` : '');
      expect(g('merge-tree', '--write-tree', 'main', 'pr')).toMatch(/^[0-9a-f]{40}$/);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'orchestrator.test.ts' });
    }
  });
});

describe('runVerify — happy path', () => {
  it('logs one timed step event per process step (the Acceptance measurement reads them)', async () => {
    const f = fake();
    await runVerify(input(), f.seams);
    const steps = f.logs.filter((l) => l.event === 'step');
    expect(steps.length).toBe(f.execCalls.length);
    for (const s of steps) {
      expect(typeof s.step).toBe('string');
      expect(typeof s.ms).toBe('number');
      expect(s.deadlineKilled).toBe(false);
    }
    expect(steps.map((s) => s.step)).toEqual(expect.arrayContaining(['npm-ci', 'build-lint', 'unit', ...Array.from({ length: LOCAL_VERIFY_LIMITS.integrationShards }, (_, k) => `integration-${k + 1}`), ...Array.from({ length: E2E_N }, (_, k) => `e2e-${k + 1}`)]));
  });

  it('logs host load at each lane part start and end only, never for npm-ci or build-lint, without changing the steps', async () => {
    const plain = fake();
    await runVerify(input(), plain.seams);
    expect(plain.logs.some((l) => l.event === 'step-load')).toBe(false);

    const f = fake();
    const homes: string[] = [];
    f.seams.sampleHost = async (home) => { homes.push(home); return { hostMemoryAvailableBytes: 1, hostSwapUsedBytes: 2, serverRssBytes: 3, cpuLoad1: 0.5 }; };
    await runVerify(input(), f.seams);
    await new Promise((r) => setImmediate(r));
    const steps = f.logs.filter((l) => l.event === 'step').map((l) => l.step as string);
    expect(steps).toEqual(plain.logs.filter((l) => l.event === 'step').map((l) => l.step));
    expect(f.execCalls.map((c) => c.command)).toEqual(plain.execCalls.map((c) => c.command));
    const loads = f.logs.filter((l) => l.event === 'step-load');
    expect(loads.some((l) => l.step === 'npm-ci' || l.step === 'build-lint')).toBe(false);
    const laneParts = ['unit', ...Array.from({ length: LOCAL_VERIFY_LIMITS.integrationShards }, (_, k) => `integration-${k + 1}`), ...Array.from({ length: E2E_N }, (_, k) => `e2e-${k + 1}`)];
    expect(steps).toEqual(expect.arrayContaining(laneParts));
    for (const step of laneParts) {
      for (const phase of ['start', 'end']) {
        const hits = loads.filter((l) => l.step === step && l.phase === phase);
        expect(hits).toHaveLength(1);
        expect(hits[0]).toMatchObject({ hostMemoryAvailableBytes: 1, hostSwapUsedBytes: 2, serverRssBytes: 3, cpuLoad1: 0.5 });
        expect(new Date(hits[0].sampledAt as string).toISOString()).toBe(hits[0].sampledAt);
      }
    }
    expect(new Set(homes)).toEqual(new Set([HOME]));
  });

  it('a failing host reader logs null step-load fields and the run verdict is unchanged', async () => {
    const plain = fake();
    const expected = await runVerify(input(), plain.seams);
    const f = fake();
    f.seams.sampleHost = async () => { throw new Error('reader down'); };
    const r = await runVerify(input(), f.seams);
    await new Promise((res) => setImmediate(res));
    expect(r.kind).toBe(expected.kind);
    expect(r.kind === 'record' && r.record.outcome).toBe(expected.kind === 'record' && expected.record.outcome);
    const loads = f.logs.filter((l) => l.event === 'step-load');
    expect(loads.length).toBeGreaterThan(0);
    for (const l of loads) {
      expect(l).toMatchObject({ hostMemoryAvailableBytes: null, hostSwapUsedBytes: null, serverRssBytes: null, cpuLoad1: null });
    }
  });

  it('gives every step a UTF-8 locale when the base environment has none (CI parity)', async () => {
    const f = fake();
    await runVerify(input(), f.seams);
    expect(f.execCalls.length).toBeGreaterThan(0);
    for (const c of f.execCalls) expect(c.env.LANG).toBe('C.UTF-8');
  });

  it('sets HUSKY=0 for npm ci only, never for the lanes (it breaks npm pack --json output)', async () => {
    const f = fake();
    await runVerify(input(), f.seams);
    const ci = f.execCalls.find((c) => c.args[0] === 'ci');
    expect(ci?.env.HUSKY).toBe('0');
    const lanes = f.execCalls.filter((c) => c.args.includes('--config'));
    expect(lanes.length).toBe(LANE_PROCS); // unit, the integration shards, the e2e shards
    for (const l of lanes) expect(l.env.HUSKY).toBeUndefined();
  });

  it("keeps the operator's own locale when one is set", async () => {
    const f = fake();
    await runVerify({ ...input(), baseEnv: { ...input().baseEnv, LC_ALL: 'en_US.UTF-8' } }, f.seams);
    for (const c of f.execCalls) {
      expect(c.env.LC_ALL).toBe('en_US.UTF-8');
      expect(c.env.LANG).toBeUndefined();
    }
  });

  it('produces a validated success record and runs each step as specified', async () => {
    const f = fake();
    const r = await runVerify(input(), f.seams);
    expect(r.kind).toBe('record');
    if (r.kind !== 'record') return;
    expect(r.record.outcome).toBe('success');
    expect(r.reasons).toEqual([]);
    expect(r.record.mergeTree).toBe(TREE);
    expect(r.record.lanes.map((l) => l.name)).toEqual(['unit', 'integration', 'e2e']);
    expect(r.record).toMatchObject({ harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false });
    expect(r.keptWorktree).toBeNull();

    const verbs = f.gitCalls.map((c) => c.args.join(' '));
    expect(verbs).toContain(`fetch --no-tags --no-recurse-submodules origin ${HEAD} ${BASE}`);
    expect(verbs).toContain(`update-ref refs/heads/main ${BASE}`);
    expect(verbs).toContain(`update-ref refs/remotes/origin/main ${BASE}`);
    expect(verbs).toContain(`merge-tree --write-tree ${BASE} ${HEAD}`);
    expect(verbs).toContain(`commit-tree ${TREE} -p ${BASE} -p ${HEAD} -m local-verify merge`);
    expect(verbs).toContain(`worktree add --detach ${P.runDir} ${BASE}`);
    expect(verbs).toContain(`checkout --quiet --detach ${COMMIT}`);
    expect(verbs).toContain(`worktree remove ${P.runDir}`);
    // Bare clone config and hooks reset every run.
    expect(f.files.get(path.join(P.bare, 'config'))).toContain('noreply@local');
    expect(f.removed).toContain(path.join(P.bare, 'hooks'));

    const [ci, ...rest] = f.execCalls;
    expect(ci.command).toBe('npm');
    expect(ci.args[0]).toBe('ci');
    const sh = rest.filter((c) => c.command === 'sh').map((c) => c.args[1]);
    expect(sh).toEqual(['tsc', 'node scripts/gen.mjs', 'tsc --noEmit', 'node scripts/lint-a.js']);
    const lanes = rest.filter((c) => c.command.endsWith('vitest'));
    expect(lanes).toHaveLength(LANE_PROCS);
    // With no duration history the slow lanes use vitest's own --shard; every lane process has its own TMPDIR and tmux server.
    const shardArgs = (n: number) => Array.from({ length: n }, (_, k) => `--shard=${k + 1}/${n}`);
    expect(lanes.filter((l) => l.args.some((a) => a.startsWith('--shard='))).map((l) => l.args.find((a) => a.startsWith('--shard=')))).toEqual([...shardArgs(LOCAL_VERIFY_LIMITS.integrationShards), ...shardArgs(E2E_N)]);
    expect(new Set(lanes.map((l) => l.env.TMPDIR)).size).toBe(LANE_PROCS);
    expect(new Set(lanes.map((l) => l.env.TMUX_TMPDIR)).size).toBe(LANE_PROCS);
    for (const l of lanes) {
      expect(l.command).toBe(path.join(P.runDir, 'node_modules', '.bin', 'vitest'));
      expect(l.args).toContain('--allowOnly=false');
      expect(l.args).toContain('--reporter=json');
      expect(l.env.CI).toBeUndefined();
      expect(l.env.TMPDIR).toMatch(/lv-tmp-/);
      expect(l.env.TMUX_TMPDIR).toMatch(/lv-tmux-/);
      expect(l.env.PATH!.startsWith(path.join(P.runDir, 'node_modules', '.bin'))).toBe(true);
      // Reports go outside the worktree so they never dirty the tree.
      expect(l.args.find((a) => a.startsWith('--outputFile='))!.startsWith(`--outputFile=${P.reportsDir}`)).toBe(true);
    }
    expect(lanes[0].env).toMatchObject({ AUDIT_CHANGE_KIND: 'pull_request', AUDIT_CHANGE_BASE_SHA: BASE, AUDIT_CHANGE_HEAD_SHA: HEAD });
    expect(lanes[1].env.AUDIT_CHANGE_KIND).toBeUndefined();
    // Temp dirs removed: the run's pair plus one pair per lane process.
    expect(f.removed.filter((p) => p.startsWith('/tmp/lv-'))).toHaveLength(2 + 2 * LANE_PROCS);
  });
});

describe('runVerify — focused PR preflight', () => {
  const focused = (mode: 'observe' | 'enforce') => input({ preflightMode: mode, preflightRediscoverable: true });
  it('keeps an observed stable red diagnostic while the complete lanes determine green', async () => {
    const f = fake({ preflightStatuses: ['failed', 'failed'] });
    const r = await runVerify(focused('observe'), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'success', preflight: { mode: 'observe', outcome: 'red', reason: 'observed-stable-red' } });
    expect(f.execCalls.filter((c) => c.args.includes('vitest.push.config.ts'))).toHaveLength(4);
    expect(f.execCalls.filter((c) => c.args.includes('vitest.config.ts'))).toHaveLength(1);
  });
  it('stops only an eligible stable assertion red before the full-suite slot', async () => {
    const f = fake({ preflightStatuses: ['failed', 'failed'] });
    const r = await runVerify(focused('enforce'), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'failure', lanes: [], preflight: { mode: 'enforce', outcome: 'red', reason: 'preflight-red' } });
    expect(f.execCalls.filter((c) => c.args.includes('vitest.config.ts'))).toHaveLength(0);
  });
  it('continues all full lanes after a failed first attempt passes its retry', async () => {
    const f = fake({ preflightStatuses: ['failed', 'passed'] });
    const r = await runVerify(focused('enforce'), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'success', preflight: { mode: 'enforce', outcome: 'pass', reason: 'retry-green' } });
    expect(f.execCalls.filter((c) => c.args.includes('vitest.config.ts'))).toHaveLength(1);
  });
  it('turns an unconfirmed process-group cleanup into an infrastructure error before lanes', async () => {
    const f = fake({ preflightQuiescent: false });
    const r = await runVerify(focused('enforce'), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'error', errorStep: 'preflight-cleanup', lanes: [] });
    expect(f.execCalls.filter((c) => c.args.includes('vitest.config.ts'))).toHaveLength(0);
  });
  it('charges a slow post-preflight cleanliness check to the 90-second cap', async () => {
    const f = fake({ gitDurations: { status: 100_000 } });
    const r = await runVerify(focused('enforce'), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'error', errorStep: 'deadline:preflight-porcelain', lanes: [] });
    expect(r.kind === 'record' && r.record?.preflight?.elapsedMs).toBeLessThanOrEqual(90_000);
    expect(f.gitCalls.find((c) => c.args[0] === 'status')?.timeoutMs).toBeLessThanOrEqual(90_000);
    expect(f.execCalls.filter((c) => c.args.includes('vitest.config.ts'))).toHaveLength(0);
  });
  it('continues full verification after a contained preflight deadline and a clean final status check', async () => {
    const f = fake({ preflightRunDurationMs: 100_000 });
    const r = await runVerify(focused('enforce'), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'success', preflight: { outcome: 'timeout', reason: 'first-run-timeout' } });
    expect(r.kind === 'record' && r.record?.preflight?.elapsedMs).toBeLessThanOrEqual(90_000);
    expect(f.gitCalls.find((c) => c.args[0] === 'status')?.timeoutMs).toBeGreaterThan(0);
    expect(f.execCalls.filter((c) => c.args.includes('vitest.config.ts'))).toHaveLength(1);
  });
  it('freezes preflight elapsed time before the full suite runs', async () => {
    const f = fake({ durations: { unit: 60_000, integration: 60_000, e2e: 60_000 } });
    const r = await runVerify(focused('observe'), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'success', preflight: { outcome: 'pass' } });
    expect(r.kind === 'record' && r.record?.preflight?.elapsedMs).toBeLessThan(10_000);
  });
  it('skips focused work for a changed harness file while the full lanes still decide green', async () => {
    const f = fake({ diff: 'M\ttests/vitest-setup.ts\n' });
    const r = await runVerify(focused('enforce'), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'success', preflight: { outcome: 'skip', reason: 'harness-changing' } });
    expect(f.execCalls.filter((c) => c.args.includes('vitest.push.config.ts'))).toHaveLength(0);
    expect(f.execCalls.filter((c) => c.args.includes('vitest.config.ts'))).toHaveLength(1);
    expect(f.gitCalls.find((c) => c.args[0] === 'merge-base')?.timeoutMs).toBeLessThanOrEqual(80_000);
  });
});

describe('runVerify — rule tests first (slice 1: observe only)', () => {
  const RULE_LIST = JSON.stringify({ version: 1, tests: [{ file: 'tests/unit/a.test.ts', why: 'a repository rule' }] });
  const withList = { 'tests/rule-tests.json': RULE_LIST, 'tests/unit/a.test.ts': UNIT_SRC };
  const pushRuns = (f: ReturnType<typeof fake>) => f.execCalls.filter((c) => c.args.includes('vitest.push.config.ts'));
  const unitLaneRuns = (f: ReturnType<typeof fake>) => f.execCalls.filter((c) => c.args.includes('vitest.config.ts'));

  it('off (the default) changes nothing: no step, no field, no event', async () => {
    for (const over of [{}, { ruleTestsFirst: 'off' as const }, { ruleTestsFirst: 'bogus' as never }]) {
      const f = fake({ runFiles: withList });
      const r = await runVerify(input(over), f.seams);
      expect(r.kind === 'record' && r.record.outcome).toBe('success');
      expect(r.kind === 'record' && 'ruleTests' in r.record).toBe(false);
      expect(f.logs.some((l) => l.event === 'rule-tests-first')).toBe(false);
      expect(pushRuns(f)).toHaveLength(0);
    }
  });
  it('observe records a stable red and still runs every full lane, which decide the outcome', async () => {
    const f = fake({ runFiles: withList, preflightStatuses: ['failed', 'failed'] });
    const r = await runVerify(input({ ruleTestsFirst: 'observe' }), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({
      outcome: 'success',
      ruleTests: { mode: 'observe', enforced: false, outcome: 'red', repeatedFailedFile: 'tests/unit/a.test.ts',
        filesRun: ['tests/unit/a.test.ts'], listLength: 1, truncated: false, listChanged: false, headSha: HEAD, baseSha: BASE },
    });
    expect(r.kind === 'record' && r.record.lanes.length).toBeGreaterThan(0);
    expect(pushRuns(f)).toHaveLength(2);
    expect(unitLaneRuns(f)).toHaveLength(1);
    const ev = f.logs.find((l) => l.event === 'rule-tests-first');
    expect(ev).toMatchObject({ mode: 'observe', outcome: 'red', files: ['tests/unit/a.test.ts'], headSha: HEAD, baseSha: BASE });
    expect(typeof ev?.elapsedMs).toBe('number');
  });
  it('slice 1: enforce records its mode but never ends the run early', async () => {
    const f = fake({ runFiles: withList, preflightStatuses: ['failed', 'failed'] });
    const r = await runVerify(input({ ruleTestsFirst: 'enforce' }), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'success', ruleTests: { mode: 'enforce', enforced: false, outcome: 'red' } });
    expect(unitLaneRuns(f)).toHaveLength(1);
  });
  it('records a pass, and a missing list as a skip, with the lanes still running', async () => {
    const pass = fake({ runFiles: withList });
    const r1 = await runVerify(input({ ruleTestsFirst: 'observe' }), pass.seams);
    expect(r1.kind === 'record' && r1.record).toMatchObject({ outcome: 'success', ruleTests: { outcome: 'pass', reason: 'first-run-green' } });
    const missing = fake();
    const r2 = await runVerify(input({ ruleTestsFirst: 'observe' }), missing.seams);
    expect(r2.kind === 'record' && r2.record).toMatchObject({ outcome: 'success', ruleTests: { outcome: 'skip', reason: 'list-missing', filesRun: [] } });
    expect(pushRuns(missing)).toHaveLength(0);
    expect(unitLaneRuns(missing)).toHaveLength(1);
  });
  it('marks a change that edits the list', async () => {
    const f = fake({ runFiles: withList, diff: 'M\ttests/rule-tests.json\nM\tsrc/index.ts\n' });
    const r = await runVerify(input({ ruleTestsFirst: 'observe' }), f.seams);
    expect(r.kind === 'record' && r.record.ruleTests).toMatchObject({ listChanged: true });
  });
  it('a worktree left dirty after the step is an infrastructure error before the lanes', async () => {
    const f = fake({ runFiles: withList, porcelain: '?? tests/unit/leftover.txt\n' });
    const r = await runVerify(input({ ruleTestsFirst: 'observe' }), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'error', errorStep: 'rule-tests-dirty-tree', lanes: [] });
    expect(r.kind === 'record' && 'ruleTests' in r.record).toBe(false);
    expect(unitLaneRuns(f)).toHaveLength(0);
  });
  it('unconfirmed process cleanup is an infrastructure error before the lanes', async () => {
    const f = fake({ runFiles: withList, preflightQuiescent: false });
    const r = await runVerify(input({ ruleTestsFirst: 'observe' }), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'error', errorStep: 'rule-tests-cleanup', lanes: [] });
  });
  it('a main verify never runs it, even when the setting is on', async () => {
    const f = fake({ runFiles: withList });
    const r = await runVerify(input({ kind: 'main', pr: 0, baseSha: HEAD, isolation: undefined, ruleTestsFirst: 'observe' }), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    expect(r.kind === 'record' && 'ruleTests' in r.record).toBe(false);
    expect(pushRuns(f)).toHaveLength(0);
    expect(f.logs.some((l) => l.event === 'rule-tests-first')).toBe(false);
  });
});

describe('runVerify — errors', () => {
  it('a merge conflict is error:conflict with no merge tree', async () => {
    const r = await runVerify(input(), fake({ mergeTreeStatus: 1 }).seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'error', errorStep: 'conflict', mergeTree: '' });
  });
  it('an npm ci failure is an infrastructure error', async () => {
    const r = await runVerify(input(), fake({ npmCiStatus: 1 }).seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'error', errorStep: 'npm-ci' });
  });
  it.each([
    ['fetch', { gitTimeout: 'fetch' }, 'deadline:fetch'],
    ['npm ci', { durations: { 'npm-ci': LOCAL_VERIFY_DEADLINES.npmCiMs + 1 } }, 'deadline:npm-ci'],
    ['build+lint', { durations: { build: 8 * MIN, lint: 8 * MIN } }, 'deadline:build-lint'],
    ['unit lane', { durations: { unit: LOCAL_VERIFY_DEADLINES.lanes.unit + 1 } }, 'deadline:unit'],
    ['integration lane', { durations: { integration: LOCAL_VERIFY_DEADLINES.lanes.integration + 1 } }, 'deadline:integration-1'],
    ['e2e lane', { durations: { e2e: LOCAL_VERIFY_DEADLINES.lanes.e2e + 1 } }, 'deadline:e2e-1'],
  ] as const)('%s past its deadline → error naming the step', async (_n, o, step) => {
    const f = fake(o as FakeOpts);
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'error', errorStep: step });
    // An error keeps the worktree for inspection when it existed.
    if (step !== 'deadline:fetch' && r.kind === 'record') expect(r.keptWorktree).toBe(P.runDir);
  });
  it('the overall active-work deadline caps a step → deadline:total', async () => {
    const f = fake({ durations: { 'npm-ci': 9 * MIN, e2e: 40 * MIN, integration: 29 * MIN, unit: 9 * MIN, build: MIN, lint: MIN } });
    const r = await runVerify(input({ deadlines: { ...LOCAL_VERIFY_DEADLINES, totalActiveMs: 90 * MIN } }), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'error', errorStep: 'deadline:total' });
  });
});

describe('runVerify — failures', () => {
  it.each(['same inventory', 'failed again', 'different inventory'])('requires same-file recovery after a named retry: %s', async (confirmation) => {
    const wholeFilePassed = confirmation === 'same inventory';
    const file = 'tests/unit/a.test.ts';
    const predecessor = { name: 'suite predecessor', status: 'passed' };
    const affected = { name: 'suite failed [literal]', status: 'failed' };
    const recovered = { ...affected, status: 'passed' };
    const f = fake({ diff: 'M\tsrc/index.ts\n', laneNamed: { unit: { [file]: [predecessor, affected] } }, rerunNamed: {
      [file]: [[{ ...predecessor, status: 'skipped' }, recovered], [
        confirmation === 'different inventory' ? { ...predecessor, name: 'replacement' } : predecessor,
        confirmation === 'failed again' ? affected : recovered,
      ]],
    } });
    const result = await runVerify(input({ namedFlakeRetry: { quarantined: [] } }), f.seams);
    expect(result).toMatchObject({ kind: 'record', record: { outcome: wholeFilePassed ? 'success' : 'failure' } });
    const reruns = f.execCalls.filter((call) => call.args.some((arg) => arg.includes('/unit-rerun-')));
    expect(reruns).toHaveLength(2);
    expect(reruns[0].args).toContain('--testNamePattern=^(?:suite failed \\[literal\\])$');
    expect(reruns[1].args.some((arg) => arg.startsWith('--testNamePattern'))).toBe(false);
    if (wholeFilePassed) expect(result).toMatchObject({ record: { flakyRetried: [{ namedRetry: true, failedTests: [affected.name] }] } });
    else expect(result).not.toHaveProperty('flakyRetried');
  });

  it('rejects a whole-file proof that swaps which tests passed and skipped', async () => {
    const file = 'tests/unit/a.test.ts';
    const first = { name: 'first', status: 'passed' };
    const second = { name: 'second', status: 'skipped' };
    const failed = { name: 'target', status: 'failed' };
    const recovered = { ...failed, status: 'passed' };
    const f = fake({ diff: 'M\tsrc/index.ts\n', laneNamed: { unit: { [file]: [first, second, failed] } }, rerunNamed: {
      [file]: [[recovered], [{ ...first, status: 'skipped' }, { ...second, status: 'passed' }, recovered]],
    } });
    const result = await runVerify(input({ namedFlakeRetry: { quarantined: [] } }), f.seams);
    expect(result).toMatchObject({ kind: 'record', record: { outcome: 'failure' } });
    expect(result).not.toHaveProperty('flakyRetried');
  });

  // A file's named retry costs one FILE of the budget however many tests failed in it (Chief
  // 53556791, main adc2966c 2026-12-10). Under the old one-per-test cost, 4 named failures in one
  // file were refused (4 > 3). A record entry names at most 3 tests, so 4 now take the whole-file
  // re-run (no name filter) and still recover.
  it.each([1, 4])('re-runs a named failure set of any size in one file, quarantined or not, failures=%s', async (count) => {
    const file = 'tests/unit/a.test.ts';
    const failures = Array.from({ length: count }, (_, i) => ({ name: `suite case ${i}`, status: 'failed' }));
    const f = fake({ diff: 'M\tsrc/index.ts\n', laneNamed: { unit: { [file]: failures } }, rerunNamed: {
      [file]: [failures.map((test) => ({ ...test, status: 'passed' }))],
    } });
    const result = await runVerify(input({ namedFlakeRetry: { quarantined: [] } }), f.seams);
    expect(result).toMatchObject({ kind: 'record', record: { outcome: 'success' } });
    expect(f.execCalls.filter((call) => call.args.some((arg) => arg.startsWith('--testNamePattern')))).toHaveLength(count <= 3 ? 1 : 0);
    // A quarantined test that passes alone no longer fails the run (main adc2966c, 2026-12-10:
    // a refused retry turned main red although the test passed alone each time).
    const quarantined = fake({ diff: 'M\tsrc/index.ts\n', laneNamed: { unit: { [file]: [failures[0]] } }, rerunNamed: {
      [file]: [[{ ...failures[0], status: 'passed' }]],
    } });
    expect(await runVerify(input({ namedFlakeRetry: { quarantined: [{ file, test: failures[0].name }] } }), quarantined.seams))
      .toMatchObject({ kind: 'record', record: { outcome: 'success' } });
    expect(quarantined.execCalls.filter((call) => call.args.some((arg) => arg.startsWith('--testNamePattern')))).toHaveLength(1);
    // One that fails alone again stays red.
    const stillRed = fake({ diff: 'M\tsrc/index.ts\n', laneNamed: { unit: { [file]: [failures[0]] } }, rerunNamed: {
      [file]: [[failures[0]]],
    } });
    expect(await runVerify(input({ namedFlakeRetry: { quarantined: [{ file, test: failures[0].name }] } }), stillRed.seams))
      .toMatchObject({ kind: 'record', record: { outcome: 'failure' } });
  });

  it('one file with 3 failed named tests spends 1 of the budget: another lane\'s failed file still gets its alone re-run', async () => {
    // Main adc2966c (2026-12-10): codexCapabilities.test.ts had 3 failed tests, its named retry
    // cost 3 (the whole budget), and the integration files that failed on timing were refused.
    const unitFile = 'tests/unit/a.test.ts';
    const intFile = 'tests/integration/b.test.ts';
    const three = [1, 2, 3].map((k) => ({ name: `suite case ${k}`, status: 'failed' }));
    const one = [{ name: 'suite timing', status: 'failed' }];
    const f = fake({ diff: 'M\tsrc/index.ts\n', laneNamed: { unit: { [unitFile]: three }, integration: { [intFile]: one } }, rerunNamed: {
      [unitFile]: [three.map((test) => ({ ...test, status: 'passed' }))],
      [intFile]: [one.map((test) => ({ ...test, status: 'passed' }))],
    } });
    const result = await runVerify(input({ namedFlakeRetry: { quarantined: [] } }), f.seams);
    expect(result).toMatchObject({ kind: 'record', record: { outcome: 'success' } });
    // Unit: the name-filtered run plus the whole-file proof every file with 2 or more tests gets.
    expect(f.execCalls.filter((call) => call.args.some((arg) => arg.includes('/unit-rerun-')))).toHaveLength(2);
    expect(f.execCalls.filter((call) => call.args.some((arg) => arg.includes('/integration-rerun-')))).toHaveLength(1);
    expect(f.logs.some((l) => l.event === 'named-flake-retry-refused' || l.reason === 'rerun-budget-spent')).toBe(false);
    // Named failures keep their text in failure-full lines; the first-message line is only for unnamed ones.
    expect(f.logs.some((l) => l.event === 'failure-first-message')).toBe(false);
  });

  it('a failure the named retry cannot select falls back to the whole-file re-run, quarantined or not', async () => {
    // Studio main 8ef27fa1 (2026-12-06): one e2e file failed with no single named assertion, the
    // named retry refused, and with no fallback the run was red although the file passed alone.
    const file = 'tests/integration/b.test.ts';
    // A failed beforeAll/afterAll hook: every test passed or was skipped, the file itself is red.
    const hookFailed = { tests: [{ name: 'suite case', status: 'passed' }], message: 'Hook timed out in 30000ms.' };
    const opts = (): FakeOpts => ({ diff: 'M\tsrc/index.ts\n', laneNamed: { integration: { [file]: hookFailed } }, rerun: { [file]: ['passed'] } });
    const f = fake(opts());
    const result = await runVerify(input({ namedFlakeRetry: { quarantined: [] } }), f.seams);
    expect(result).toMatchObject({ kind: 'record', record: { outcome: 'success' } });
    expect(f.execCalls.some((call) => call.args.some((arg) => arg.startsWith('--testNamePattern')))).toBe(false);
    expect(f.execCalls.filter((call) => call.args.some((arg) => arg.includes('/integration-rerun-')))).toHaveLength(1);
    // No named test failed, so no failure-full line: the first message is kept in the run log instead
    // (quiet anchor 6c03b98f, 2026-12-12: two whole-file e2e retries left no failure text on a green run).
    expect(f.logs.filter((l) => l.event === 'failure-first-message')).toEqual([{ event: 'failure-first-message', lane: 'integration', file, message: expect.stringContaining('Hook timed out in 30000ms.') }]);
    expect(f.logs.some((l) => l.event === 'failure-full' && l.file === file)).toBe(false);
    // A quarantined file that passes alone is no longer a red run (main adc2966c, 2026-12-10).
    const q = fake(opts());
    expect(await runVerify(input({ namedFlakeRetry: { quarantined: [{ file, test: 'suite case' }] } }), q.seams))
      .toMatchObject({ kind: 'record', record: { outcome: 'success' } });
    expect(q.execCalls.filter((call) => call.args.some((arg) => arg.includes('/integration-rerun-')))).toHaveLength(1);
  });

  it('a failed test that fails again on its isolation re-run is a failure and the worktree is kept', async () => {
    const r = await runVerify(input(), fake({ laneStatuses: { integration: ['passed', 'failed'] }, rerun: { 'tests/integration/b.test.ts': ['passed', 'failed'] } }).seams);
    expect(r.kind).toBe('record');
    if (r.kind !== 'record') return;
    expect(r.record.outcome).toBe('failure');
    expect(r.record.failedFiles).toEqual(['tests/integration/b.test.ts']);
    expect(r.reasons).toContain('file-failed:tests/integration/b.test.ts:1');
    expect(r.keptWorktree).toBe(P.runDir);
  });
  it('does not diagnose a failed assertion when another lane also has an infrastructure exit', async () => {
    const f = fake({ laneStatuses: { integration: ['passed', 'failed'] },
      rerun: { 'tests/integration/b.test.ts': ['passed', 'failed'] } });
    const exec = f.seams.exec;
    f.seams.exec = async (command, args, opts) => {
      const result = await exec(command, args, opts);
      return isE2e(args) ? { ...result, status: 1 } : result;
    };
    const r = await runVerify(input(), f.seams);
    expect(r.kind).toBe('record');
    if (r.kind !== 'record') return;
    expect(r.reasons).toContain('file-failed:tests/integration/b.test.ts:1');
    expect(r.reasons.some((reason) => reason.startsWith('lane-exit-nonzero:e2e:'))).toBe(true);
    expect(r.record.failedFiles).toBeUndefined();
  });
  it('a dirty tree after the lanes fails the run', async () => {
    const r = await runVerify(input(), fake({ porcelain: '?? tests/unit/leftover.txt\n' }).seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(r.kind === 'record' && r.reasons).toContain('dirty-tree');
    if (r.kind === 'record') expect(r.record.failedFiles).toBeUndefined();
  });
  // Freeze the measured list so later package edits exercise serial fallback without changing this fixture.
  const commands: string[] = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../fixtures/local-verify-lint.json'), 'utf8'));
  const lint = commands.join(' && ');

  it.each([false, true])('refills four slots only for the reviewed lint list (changed=%s)', async (changed) => {
    const script = changed ? lint + ' && node extra.js' : lint;
    const pkg = JSON.stringify({ scripts: { build: 'build-one && build-two', lint: script } });
    const f = fake({ runFiles: { 'package.json': pkg } });
    const exec = f.seams.exec;
    const started: string[] = [];
    const active = new Set<string>();
    const overlaps: string[] = [];
    let peak = 0;
    let refill = false;
    f.seams.exec = async (command, args, opts) => {
      if (command !== 'sh') return exec(command, args, opts);
      const cmd = args[1];
      started.push(cmd);
      active.add(cmd);
      peak = Math.max(peak, active.size);
      if (active.size > 1 && [...active].some((c) => c.startsWith('build-') || c === commands[48])) overlaps.push(cmd);
      if (cmd === commands[4]) refill = active.has(commands[0]);
      // The first reader finishes after the next slot can be refilled.
      if (cmd === commands[0]) await new Promise<void>((resolve) => setImmediate(resolve));
      const r = await exec(command, args, opts);
      active.delete(cmd);
      return r;
    };
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    expect(started).toEqual(['build-one', 'build-two', ...splitScript(script)]);
    expect(peak).toBe(changed ? 1 : 4);
    expect(refill).toBe(!changed);
    expect(overlaps).toEqual([]);
  });

  it.each([0, 1, 48, 49])('stops after lint failure at index %i and drains started checks before returning', async (index) => {
    const f = fake({ runFiles: { 'package.json': JSON.stringify({ scripts: { lint } }) } });
    const exec = f.seams.exec;
    const started: string[] = [];
    let active = 0;
    f.seams.exec = async (command, args, opts) => {
      if (command !== 'sh') return exec(command, args, opts);
      started.push(args[1]);
      active++;
      const r = await exec(command, args, opts);
      const failed = args[1] === commands[index];
      if (!failed) await new Promise<void>((resolve) => setImmediate(resolve));
      active--;
      // A slower earlier slot timing out during drain must not replace the first failure.
      if (index === 1 && args[1] === commands[0]) return { ...r, status: null, deadlineKilled: true };
      return { ...r, status: failed ? 1 : 0 };
    };
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(r.kind === 'record' && r.reasons[0]).toMatch(/^lint-failed:/);
    expect(active).toBe(0);
    expect(started).toEqual(commands.slice(0, index < 4 ? 4 : index === 48 ? 49 : 53));
    expect(f.execCalls.some((c) => c.command.endsWith('vitest'))).toBe(false);
  });

  it('a lint step failure is a failure that stops before the lanes', async () => {
    const f = fake({ lintStatus: 1 });
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(r.kind === 'record' && r.reasons[0]).toMatch(/^lint-failed:tsc --noEmit/);
    expect(f.execCalls.some((c) => c.command.endsWith('vitest'))).toBe(false);
  });
});

describe('runVerify — classification', () => {
  it('a harness read failure classifies the PR harness-changing, outcome unchanged', async () => {
    const f = fake({ shows: {} });
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'success', harnessChanging: true });
    expect(f.logs.some((l) => l.event === 'classify-read-failure')).toBe(true);
  });
  it('a harness path, a protected path, an added skip and a deleted test file are all flagged', async () => {
    const f = fake({
      diff: 'M\tvitest.config.ts\nM\t.github/workflows/ci.yml\nM\ttests/unit/a.test.ts\nD\ttests/unit/gone.test.ts\n',
      shows: {
        [`${HEAD}:package.json`]: PKG,
        [`${MB}:tests/unit/a.test.ts`]: UNIT_SRC,
        [`${HEAD}:tests/unit/a.test.ts`]: `import { it } from 'vitest'; it.skip('a', () => {});`,
        [`${MB}:tests/unit/gone.test.ts`]: UNIT_SRC,
      },
    });
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ harnessChanging: true, protectedPath: true, skipsAdded: true, testsRemoved: true });
  });
  // 2026-10-23: the verify child runs from the installed copy, which has no typescript;
  // every PR touching a .test.ts was recorded harness-changing (classify-read-failure).
  const noParser = () => { throw new Error('typescript not found (tried: verifier install)'); };
  it('a missing parser flags the ratchet (skips-added, tests-removed), never harness-changing', async () => {
    const f = fake({
      diff: 'M\tsrc/foo.ts\nM\ttests/unit/a.test.ts\n',
      shows: { [`${HEAD}:package.json`]: PKG, [`${MB}:tests/unit/a.test.ts`]: UNIT_SRC, [`${HEAD}:tests/unit/a.test.ts`]: UNIT_SRC },
    });
    const r = await runVerify(input(), { ...f.seams, typescript: noParser });
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'success', harnessChanging: false, protectedPath: false, skipsAdded: true, testsRemoved: true });
    expect(f.logs.some((l) => l.event === 'skip-ratchet-failure')).toBe(true);
    expect(f.logs.some((l) => l.event === 'classify-read-failure')).toBe(false);
  });
  it('a missing parser flags nothing when no inventoried test file changed', async () => {
    const f = fake({ diff: 'M\tsrc/foo.ts\nM\ttests/fixtures/x.test.ts\n', shows: { [`${HEAD}:package.json`]: PKG, [`${MB}:tests/fixtures/x.test.ts`]: UNIT_SRC, [`${HEAD}:tests/fixtures/x.test.ts`]: UNIT_SRC } });
    const r = await runVerify(input(), { ...f.seams, typescript: noParser });
    expect(r.kind === 'record' && r.record).toMatchObject({ harnessChanging: false, skipsAdded: false, testsRemoved: false });
    expect(f.logs.find((l) => l.event === 'skip-ratchet-failure')).toMatchObject({ inventoriedChanged: 0 });
  });
  it('an injected parser is the one the ratchet uses', async () => {
    const real = await import('typescript');
    let calls = 0;
    const f = fake({
      diff: 'M\ttests/unit/a.test.ts\n',
      shows: { [`${HEAD}:package.json`]: PKG, [`${MB}:tests/unit/a.test.ts`]: UNIT_SRC, [`${HEAD}:tests/unit/a.test.ts`]: UNIT_SRC },
    });
    const r = await runVerify(input(), { ...f.seams, typescript: () => { calls++; return (real.default ?? real) as never; } });
    expect(calls).toBe(1);
    expect(r.kind === 'record' && r.record).toMatchObject({ harnessChanging: false, skipsAdded: false, testsRemoved: false });
  });
});

describe('runVerify — independent review of a flagged record (directive 2026-10-22)', () => {
  const TRACE = '.instar/instar-dev-traces/2026-10-22-fix-abc.json';
  const ART = 'upgrades/side-effects/fix.md';
  const ARTIFACT = '# Side-effects review\n\n' + 'A real review of what this change touches and why it is safe. '.repeat(6)
    + '\n\n## Second-pass review (if required)\n\n**Reviewer:** codey\n**Independent read of the artifact: concur**\n';
  const TRACE_COMMIT = '7'.repeat(40);
  const trace = (over: Record<string, unknown> = {}) => JSON.stringify({
    phase: 'complete', artifactPath: ART, coveredFiles: ['scripts/safe-merge.mjs', 'src/index.ts'],
    secondPass: 'true', reviewerConcurred: true, artifactSha256: artifactSha256(ARTIFACT), ...over,
  });
  /** git log: the trace's last commit in mb..head, and the flagged-path commits after it (`later`). */
  const logFor = (later = '') => (args: string[]): GitResult => {
    const ok = (stdout: string): GitResult => ({ status: 0, stdout, stderr: '', timedOut: false });
    if (args.includes('-1') && args.at(-1) === TRACE && args.includes(`${MB}..${HEAD}`)) return ok(`${TRACE_COMMIT}\n`);
    if (args.includes(`${TRACE_COMMIT}..${HEAD}`)) return ok(later);
    return ok('');
  };
  /** A protected-path PR (scripts/safe-merge.mjs is on the protected list AND a harness glob). */
  const run = async (o: { diff?: string; shows?: Record<string, string>; later?: string } = {}) => {
    const f = fake({
      diff: o.diff ?? `M\tscripts/safe-merge.mjs\nM\tsrc/index.ts\nA\t${TRACE}\nA\t${ART}\n`,
      shows: { [`${HEAD}:package.json`]: PKG, [`${HEAD}:${TRACE}`]: trace(), [`${HEAD}:${ART}`]: ARTIFACT, ...o.shows },
      log: logFor(o.later),
    });
    const r = await runVerify(input(), f.seams);
    if (r.kind !== 'record') throw new Error(r.kind);
    return { record: r.record, logs: f.logs };
  };

  it('records the PR\'s concurring trace that covers every flagged path, read from the head tree', async () => {
    const { record } = await run();
    expect(record).toMatchObject({ harnessChanging: true, protectedPath: true, independentReview: { trace: TRACE, concurred: true } });
  });

  it('bound to the head: a flagged file edited after the trace\'s last commit needs a new review', async () => {
    const { record, logs } = await run({ later: `${'8'.repeat(40)}\n` });
    expect(record.protectedPath).toBe(true);
    expect(record.independentReview).toBeUndefined();
    expect(JSON.stringify(logs.find((l) => l.event === 'independent-review-absent'))).toMatch(/flagged-changed-after-trace:888888888888/);
    // The binding query runs over exactly the flagged paths after the trace commit.
    const f = fake({
      diff: `M\tscripts/safe-merge.mjs\nM\tsrc/index.ts\nA\t${TRACE}\nA\t${ART}\n`,
      shows: { [`${HEAD}:package.json`]: PKG, [`${HEAD}:${TRACE}`]: trace(), [`${HEAD}:${ART}`]: ARTIFACT },
      log: logFor(''),
    });
    await runVerify(input(), f.seams);
    expect(f.gitCalls.some((c) => c.args.join(' ') === `log --format=%H ${TRACE_COMMIT}..${HEAD} -- scripts/safe-merge.mjs`)).toBe(true);
  });

  it('an unreadable trace commit is not a review', async () => {
    const f = fake({
      diff: `M\tscripts/safe-merge.mjs\nA\t${TRACE}\nA\t${ART}\n`,
      shows: { [`${HEAD}:package.json`]: PKG, [`${HEAD}:${TRACE}`]: trace(), [`${HEAD}:${ART}`]: ARTIFACT },
    }); // default git log answers nothing
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.independentReview).toBeUndefined();
  });

  it('no independent review when the trace does not cover a flagged path', async () => {
    const { record, logs } = await run({ shows: { [`${HEAD}:${TRACE}`]: trace({ coveredFiles: ['src/index.ts'] }) } });
    expect(record.protectedPath).toBe(true);
    expect(record.independentReview).toBeUndefined();
    expect(JSON.stringify(logs.find((l) => l.event === 'independent-review-absent'))).toMatch(/not-covered:scripts\/safe-merge\.mjs/);
  });

  it('no independent review without a concurring second pass', async () => {
    for (const over of [{ reviewerConcurred: false }, { secondPass: 'not-required' }, { secondPass: 'true', reviewerConcurred: null }]) {
      const { record } = await run({ shows: { [`${HEAD}:${TRACE}`]: trace(over) } });
      expect(record.independentReview).toBeUndefined();
    }
    // The skill's documented boolean form counts too.
    expect((await run({ shows: { [`${HEAD}:${TRACE}`]: trace({ secondPass: true }) } })).record.independentReview).toBeDefined();
  });

  it('a trace committed after the verified head does not count (it is not in the head tree)', async () => {
    // The diff names the trace, but the head commit does not contain it: show at HEAD fails.
    const f = fake({
      diff: `M\tscripts/safe-merge.mjs\nM\tsrc/index.ts\nA\t${TRACE}\n`,
      shows: { [`${HEAD}:package.json`]: PKG, [`${HEAD}:${ART}`]: ARTIFACT, [`${'9'.repeat(40)}:${TRACE}`]: trace() },
      log: logFor(),
    });
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.independentReview).toBeUndefined();
  });

  it('a trace the PR did not change (already on main) does not count', async () => {
    const { record } = await run({ diff: 'M\tscripts/safe-merge.mjs\nM\tsrc/index.ts\n' });
    expect(record.independentReview).toBeUndefined();
  });

  it('an artifact missing from the head tree, or one whose sha the trace pins differently, does not count', async () => {
    const f = fake({
      diff: `M\tscripts/safe-merge.mjs\nA\t${TRACE}\n`,
      shows: { [`${HEAD}:package.json`]: PKG, [`${HEAD}:${TRACE}`]: trace({ coveredFiles: ['scripts/safe-merge.mjs'] }) },
      log: logFor(),
    });
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.independentReview).toBeUndefined();
    const { record } = await run({ shows: { [`${HEAD}:${TRACE}`]: trace({ artifactSha256: 'f'.repeat(64) }) } });
    expect(record.independentReview).toBeUndefined();
  });

  it('an unflagged record never carries one', async () => {
    const { record } = await run({ diff: `M\tsrc/index.ts\nA\t${TRACE}\n` });
    expect(record).toMatchObject({ harnessChanging: false, protectedPath: false });
    expect(record.independentReview).toBeUndefined();
  });
});

describe('runVerify — the end of a run', () => {
  it('hands a green result out after leftover programs are ended and before anything is deleted; a failed deletion changes nothing', async () => {
    const f = fake({});
    const order: string[] = [];
    const removeTree = f.seams.fs.removeTree;
    let ended = false;
    f.seams.reapLeftovers = async () => { order.push('leftovers'); ended = true; return { matched: 0, killed: 0, sample: [] }; };
    f.seams.fs.removeTree = async (dir) => {
      if (ended) order.push(dir === P.runDir ? 'checkout' : 'folder');
      await removeTree(dir);
      if (ended && dir === P.runDir) throw new Error('EBUSY');
    };
    const out: unknown[] = [];
    const r = await runVerify(input(), f.seams, (x) => { order.push('result'); out.push(structuredClone(x)); });
    expect(order.slice(0, 2)).toEqual(['leftovers', 'result']);
    expect(order.slice(2)).toContain('checkout');
    expect(out).toEqual([r]);
    expect(r).toMatchObject({ kind: 'record', record: { outcome: 'success' }, keptWorktree: null });
    expect(f.logs.some((e) => e.event === 'cleanup-failed' && e.detail === 'EBUSY')).toBe(true);
    expect(f.dirs.has(P.runDir)).toBe(false); // the promise ends only after the deletion
  });

  it('removes the checkout and the temp folders at the same time, and git drops its entry last', async () => {
    const f = fake({});
    const removeTree = f.seams.fs.removeTree;
    let going = 0; let most = 0; let checkoutGone = false; let goneAtGit: boolean | undefined;
    f.seams.fs.removeTree = async (dir) => {
      going += 1; most = Math.max(most, going);
      await new Promise((r) => { setImmediate(r); });
      await removeTree(dir);
      if (dir === P.runDir) checkoutGone = true;
      going -= 1;
    };
    const git = f.seams.git;
    f.seams.git = (args, opts) => {
      if (args.join(' ') === `worktree remove ${P.runDir}`) goneAtGit = checkoutGone;
      return git(args, opts);
    };
    const r = await runVerify(input(), f.seams);
    expect(r).toMatchObject({ kind: 'record', record: { outcome: 'success' } });
    expect(most).toBeGreaterThanOrEqual(3); // checkout, temp folders, reports
    expect(going).toBe(0); // nothing is still being removed when the run returns
    expect(goneAtGit).toBe(true);
    expect(f.dirs.has(P.runDir)).toBe(false);
  });

  it('falls back to `git worktree remove` when the direct removal fails, and logs why', async () => {
    const f = fake({});
    const removeTree = f.seams.fs.removeTree;
    let refused = false;
    f.seams.fs.removeTree = async (dir) => {
      if (dir === P.runDir && f.dirs.has(dir) && !refused) { refused = true; throw new Error('EBUSY'); }
      await removeTree(dir);
    };
    const r = await runVerify(input(), f.seams);
    expect(r).toMatchObject({ kind: 'record', record: { outcome: 'success' } });
    expect(refused).toBe(true);
    expect(f.logs.filter((e) => e.event === 'cleanup-failed')).toEqual([{ event: 'cleanup-failed', detail: 'EBUSY' }]);
    expect(f.gitCalls.filter((c) => c.args.join(' ') === `worktree remove ${P.runDir}`)).toHaveLength(1);
    expect(f.dirs.has(P.runDir)).toBe(false);
  });
});

describe('runVerify — single flight', () => {
  it('a foreign full suite before lane 1 re-queues without running a lane', async () => {
    const f = fake({ holders: [[777]] });
    const r = await runVerify(input(), f.seams);
    expect(r).toMatchObject({ kind: 'requeue', reason: 'foreign-suite-at-start' });
    expect(f.execCalls.some((c) => c.command.endsWith('vitest'))).toBe(false);
    // The worktree is removed (a re-queue starts fresh).
    expect(f.gitCalls.some((c) => c.args.join(' ') === `worktree remove ${P.runDir}`)).toBe(true);
  });
  it('the lanes run inside one held suite slot, released after the lanes', async () => {
    const f = fake();
    const order: string[] = [];
    f.seams.holdSuiteSlot = async () => { order.push('hold'); return () => { order.push('release'); }; };
    const exec = f.seams.exec;
    f.seams.exec = async (c, a, o) => { if (c.endsWith('vitest')) order.push('lane'); return exec(c, a, o); };
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    expect(order).toEqual(['hold', ...Array(LANE_PROCS).fill('lane'), 'release']);
  });
  it('a busy suite slot re-queues without running a lane', async () => {
    const f = fake();
    f.seams.holdSuiteSlot = async () => 'busy';
    const r = await runVerify(input(), f.seams);
    expect(r).toMatchObject({ kind: 'requeue', reason: 'foreign-suite-at-start' });
    expect(f.execCalls.some((c) => c.command.endsWith('vitest'))).toBe(false);
  });
  it('the slot is released when a lane errors', async () => {
    const f = fake({ durations: { integration: LOCAL_VERIFY_DEADLINES.lanes.integration + 1 } });
    let released = 0;
    f.seams.holdSuiteSlot = async () => () => { released++; };
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'error', errorStep: 'deadline:integration-1' });
    expect(released).toBe(1);
  });
  it('a fail-open bound (no slot) still runs the lanes', async () => {
    const f = fake();
    f.seams.holdSuiteSlot = async () => null;
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
  });
  // Changed on purpose (lanes-killed-by-signal, decision D-1): this used to assert `failure`.
  // A shard the machine killed (a stop signal, no exit code, no report) beside shards that
  // finished clean says nothing about the tests, so the run is an error to re-run, not a red.
  // A crash signal in the same place keeps the failure (second case).
  it('a shard killed by a stop signal (no report) beside shards that passed is an error to re-run, never a pass', async () => {
    const f = fake();
    const exec = f.seams.exec;
    f.seams.exec = async (c, a, o) => {
      const res = await exec(c, a, o);
      if (!(isE2e(a) && a.includes(`--shard=1/${E2E_N}`))) return res;
      f.files.delete(a.find((x) => x.startsWith('--outputFile='))!.slice('--outputFile='.length));
      return { ...res, status: null, signal: 'SIGKILL' };
    };
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'error', errorStep: 'lanes-killed-by-signal' });
  });
  it('a shard that crashed (SIGSEGV, no report) fails the run even though the other shard passed', async () => {
    const f = fake();
    const exec = f.seams.exec;
    f.seams.exec = async (c, a, o) => {
      const res = await exec(c, a, o);
      if (!(isE2e(a) && a.includes(`--shard=1/${E2E_N}`))) return res;
      f.files.delete(a.find((x) => x.startsWith('--outputFile='))!.slice('--outputFile='.length));
      return { ...res, status: null, signal: 'SIGSEGV' };
    };
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(r.kind === 'record' && r.reasons).toContain('lane-report-missing:e2e');
  });
  it('a shard that ends with 0 and leaves no report fails the run and keeps its last lines', async () => {
    const kept = vi.spyOn(FailureEvidence.prototype, 'captureProcessExit');
    try {
      const f = fake();
      const exec = f.seams.exec;
      f.seams.exec = async (c, a, o) => {
        const res = await exec(c, a, o);
        if (!(isE2e(a) && a.includes(`--shard=1/${E2E_N}`))) return res;
        f.files.delete(a.find((x) => x.startsWith('--outputFile='))!.slice('--outputFile='.length));
        return { ...res, status: 0, stdout: 'the last line before it ended' };
      };
      const r = await runVerify(input(), f.seams);
      expect(r.kind === 'record' && r.reasons).toContain('lane-report-missing:e2e');
      expect(kept.mock.calls.map(([exit]) => exit)).toEqual([expect.objectContaining({ step: expect.stringContaining('e2e'), status: 0, stdout: 'the last line before it ended' })]);
    } finally { kept.mockRestore(); }
  });
});

describe('runVerify — e2e shards', () => {
  const outFile = (a: string[]) => a.find((x) => x.startsWith('--outputFile='))!.slice('--outputFile='.length);
  const E2E = 'tests/e2e/c.test.ts';
  it('a failing test in shard 2 fails the run', async () => {
    const f = fake({ extraTree: ['tests/e2e/d.test.ts'], rerun: { 'tests/e2e/d.test.ts': ['failed'] } });
    const exec = f.seams.exec;
    f.seams.exec = async (c, a, o) => {
      const res = await exec(c, a, o);
      if (!(isE2e(a) && a.includes(`--shard=${E2E_N}/${E2E_N}`))) return res;
      f.files.set(outFile(a), vitestReport('tests/e2e/d.test.ts', ['failed']));
      return { ...res, status: 1 };
    };
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    // Shard 2's own file failed (and failed again alone); not a duplicate or missing report.
    expect(r.kind === 'record' && r.reasons).toContain('file-failed:tests/e2e/d.test.ts:1');
    expect(f.logs.some((l) => l.event === 'file-in-multiple-shards')).toBe(false);
  });
  it('shard 1 killed after its report + shard 2 exiting 1 with passing tests: the non-zero exit is not hidden', async () => {
    const f = fake();
    const exec = f.seams.exec;
    f.seams.exec = async (c, a, o) => {
      const res = await exec(c, a, o);
      if ((isE2e(a) && a.includes(`--shard=1/${E2E_N}`))) return { ...res, status: null, signal: 'SIGKILL' };
      if ((isE2e(a) && a.includes(`--shard=${E2E_N}/${E2E_N}`))) return { ...res, status: 1 };
      return res;
    };
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(r.kind === 'record' && r.reasons.some((x) => x.startsWith('lane-exit-nonzero:e2e:1'))).toBe(true);
  });
  it('a file reported by both shards makes the lane report missing (failure), never a silent overwrite', async () => {
    const f = fake();
    const exec = f.seams.exec;
    f.seams.exec = async (c, a, o) => {
      const res = await exec(c, a, o);
      if ((isE2e(a) && a.includes(`--shard=${E2E_N}/${E2E_N}`))) f.files.set(outFile(a), vitestReport(E2E, ['passed']));
      return res;
    };
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(f.logs.some((l) => l.event === 'file-in-multiple-shards' && l.file === E2E)).toBe(true);
  });
  it('a shard deadline waits for its sibling shard to exit before the slot is released', async () => {
    // Only shard 1 hits its deadline; the last shard is still running when it does. (The fake
    // clock is shared, so giving every shard the over-deadline duration would spend the overall
    // budget before the last shard starts.)
    const f = fake();
    const order: string[] = [];
    f.seams.holdSuiteSlot = async () => () => { order.push('release'); };
    const exec = f.seams.exec;
    f.seams.exec = async (c, a, o) => {
      if (isE2e(a) && a.includes(`--shard=1/${E2E_N}`)) {
        return { status: null, signal: 'SIGTERM', stdout: '', stderr: '', deadlineKilled: true, pid: 999 };
      }
      if (isE2e(a) && a.includes(`--shard=${E2E_N}/${E2E_N}`)) {
        await new Promise((r) => setTimeout(r, 20)); // still running when shard 1 has already failed
        const res = await exec(c, a, o);
        order.push('shard2-exited');
        return res;
      }
      return exec(c, a, o);
    };
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'error' });
    expect(order).toEqual(['shard2-exited', 'release']);
  });

  it('the unit lane is pinned to the parallel worker count; other lanes are not', async () => {
    const f = fake();
    await runVerify(input(), f.seams);
    const lanes = f.execCalls.filter((c) => c.command.endsWith('vitest'));
    expect(lanes[0].env.INSTAR_TEST_WORKERS).toBe(String(LOCAL_VERIFY_LIMITS.unitWorkersParallel));
    for (const l of lanes.slice(1)) expect(l.env.INSTAR_TEST_WORKERS).toBeUndefined();
  });
  it('a per-machine unitWorkers setting sets the unit lane worker count; out of range keeps the default', async () => {
    const f = fake();
    await runVerify(input({ laneShards: { unitWorkers: 8 } }), f.seams);
    expect(f.execCalls.filter((c) => c.command.endsWith('vitest'))[0].env.INSTAR_TEST_WORKERS).toBe('8');
    // The run holds the suite slot; its own unit lane is exempt from the nested clamp, other lanes are not touched.
    const calls = f.execCalls.filter((c) => c.command.endsWith('vitest'));
    expect(calls[0].env.INSTAR_HOST_TEST_OWN_SUITE_HOLDER).toBe(String(process.pid));
    expect(calls[0].env.INSTAR_HOST_TEST_SEMAPHORE).toBeUndefined();
    for (const l of calls.slice(1)) expect(l.env.INSTAR_HOST_TEST_OWN_SUITE_HOLDER).toBeUndefined();
    const g = fake();
    await runVerify(input({ laneShards: { unitWorkers: 99 } }), g.seams);
    expect(g.execCalls.filter((c) => c.command.endsWith('vitest'))[0].env.INSTAR_TEST_WORKERS).toBe(String(LOCAL_VERIFY_LIMITS.unitWorkersParallel));
  });
  it('a busy slot leaves an overlap entry (the evidence a re-queue happened)', async () => {
    const f = fake();
    f.seams.holdSuiteSlot = async () => 'busy';
    const r = await runVerify(input(), f.seams);
    expect(r).toMatchObject({ kind: 'requeue', reason: 'foreign-suite-at-start' });
    if (r.kind !== 'requeue') throw new Error(`expected a requeue, got ${r.kind}`);
    expect(r.overlaps).toHaveLength(1);
  });
});

describe('runVerify — retention of failed worktrees', () => {
  it('preserves the failed verdict if evidence capture throws', async () => {
    const spy = vi.spyOn(FailureEvidence.prototype, 'capture').mockImplementation(() => { throw new Error('capture failed'); });
    try {
      const f = fake({ laneStatuses: { unit: ['failed'] } });
      const r = await runVerify(input(), f.seams);
      expect(r.kind === 'record' && r.record.outcome).toBe('failure');
      expect(f.logs).toContainEqual({ event: 'failure-evidence-capture-failed' });
    } finally { spy.mockRestore(); }
  });

  // #3739 inventory item 9: the capture fault log itself may throw. Both diagnostic paths must keep the
  // run's own failed outcome and reason; a working logger still records the event once per fault.
  const CAPTURE_FAULT = 'synthetic capture fault';
  const LOG_FAULT = 'synthetic logger fault';
  const captureFaultCases: Array<{ path: 'capture' | 'captureProcessExit'; opts: FakeOpts }> = [
    { path: 'capture', opts: { laneStatuses: { unit: ['failed'] } } },
    { path: 'captureProcessExit', opts: { npmCiStatus: 1 } },
  ];
  for (const c of captureFaultCases) {
    it(`keeps the failed outcome and reason when ${c.path} throws, with the logger working or throwing`, async () => {
      const baselineRun = fake(c.opts);
      const baseline = await runVerify(input(), baselineRun.seams);
      expect(baseline.kind).toBe('record');
      if (baseline.kind !== 'record') return;
      expect(['failure', 'error']).toContain(baseline.record.outcome);
      for (const loggerThrows of [false, true]) {
        const faulty = vi.spyOn(FailureEvidence.prototype, c.path).mockImplementation(() => { throw new Error(CAPTURE_FAULT); });
        const other = vi.spyOn(FailureEvidence.prototype, c.path === 'capture' ? 'captureProcessExit' : 'capture');
        try {
          const f = fake(c.opts);
          let logThrows = 0;
          if (loggerThrows) {
            const log = f.seams.log;
            f.seams.log = (e) => {
              if (e.event === 'failure-evidence-capture-failed') { logThrows++; throw new Error(LOG_FAULT); }
              log(e);
            };
          }
          const r = await runVerify(input(), f.seams);
          expect(faulty).toHaveBeenCalled();
          if (c.path === 'captureProcessExit') {
            expect(faulty.mock.calls[0][0]).toMatchObject({ step: 'npm-ci', status: 1 });
            expect(other).not.toHaveBeenCalled();
          }
          expect(r.kind).toBe('record');
          if (r.kind !== 'record') return;
          expect(r.record.outcome).toBe(baseline.record.outcome);
          expect(r.record.errorStep).toBe(baseline.record.errorStep);
          expect(r.reasons).toEqual(baseline.reasons);
          const events = f.logs.filter((l) => l.event === 'failure-evidence-capture-failed');
          if (loggerThrows) {
            expect(logThrows).toBe(faulty.mock.calls.length);
            expect(events).toEqual([]);
          } else {
            expect(events).toHaveLength(faulty.mock.calls.length);
            for (const e of events) expect(e).toEqual({ event: 'failure-evidence-capture-failed' });
          }
          const logText = JSON.stringify(f.logs);
          expect(logText).not.toContain(CAPTURE_FAULT);
          expect(logText).not.toContain(LOG_FAULT);
        } finally { faulty.mockRestore(); other.mockRestore(); }
      }
    });
  }

  it('keeps assertion details after temporary lane reports are removed', async () => {
    const f = fake({ laneStatuses: { integration: ['failed'] }, rerun: { 'tests/integration/b.test.ts': ['failed'] } });
    const write = f.seams.fs.writeFile;
    const modes: unknown[] = [];
    f.seams.fs.writeFile = (p, data, mode) => { if (p.endsWith('.local-verify-failures.json')) modes.push(mode); write(p, data); };
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    const artifact = f.files.get(path.join(P.runDir, '.local-verify-failures.json'));
    expect(JSON.parse(artifact!).failures).toContainEqual(expect.objectContaining({ file: 'tests/integration/b.test.ts', message: 'boom' }));
    expect(modes).toEqual([{ mode: 0o600, flag: 'wx' }]);
    expect(f.removed).toContain(P.reportsDir);
    // The raw lane reports survive beside the record, outside the deleted reports folder (Studio main 1680e43f).
    const rawDir = path.join(P.runDir, '.local-verify-reports');
    const kept = [...f.files.keys()].filter((k) => k.startsWith(rawDir + path.sep));
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.some((k) => k.endsWith('.json') && f.files.get(k)!.includes('tests/integration/b.test.ts'))).toBe(true);
    expect(f.logs).toContainEqual(expect.objectContaining({ event: 'raw-reports-kept', path: rawDir, files: kept.length }));
  });
  describe('lane reporter causes files on a red run (CMT-5043)', () => {
    const B = 'tests/integration/b.test.ts';
    // B fails in its lane and in its solo re-run; withCauses turns the lane report into a message-less file failure.
    const scenario = () => fake({ laneStatuses: { integration: ['failed'] }, rerun: { [B]: ['failed'] } });
    /**
     * For the lane shard that reports B: rewrites its report to a file-level failure with no message and no
     * assertions (the parser's fallback), exits 1, and writes a causes file beside its errors file. For B's solo
     * re-run: writes a causes file only.
     */
    function withCauses(f: ReturnType<typeof fake>, opts: { lane?: string | null; solo?: string | null } = {}) {
      const paths: { lane?: string; solo?: string } = {};
      const exec = f.seams.exec;
      f.seams.exec = async (command, args, options) => {
        const result = await exec(command, args, options);
        const errFile = options.env?.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE;
        const out = args.find((a) => a.startsWith('--outputFile='))?.slice('--outputFile='.length);
        if (!errFile || !out || !(f.files.get(out) ?? '').includes(B)) return result;
        const solo = out.includes('-rerun-');
        let answer = result;
        if (!solo) {
          f.files.set(out, JSON.stringify({ testResults: [{ name: path.join(P.runDir, B), status: 'failed', message: '', startTime: 0, endTime: 1, assertionResults: [] }] }));
          answer = { ...result, status: 1 };
        }
        const text = solo ? opts.solo : opts.lane;
        if (text === undefined || text === null) return answer;
        f.files.set(`${errFile}.causes.json`, text);
        if (solo) paths.solo = `${errFile}.causes.json`; else paths.lane = `${errFile}.causes.json`;
        return answer;
      };
      return paths;
    }
    const causes = (marker: string) => JSON.stringify({ v: 1, complete: true, fileCauses: [{ file: path.join(P.runDir, B), cause: `hook or suite error: Error: ${marker}` }] });
    const rawDir = path.join(P.runDir, '.local-verify-reports');
    const evidenceOf = (f: ReturnType<typeof fake>) => f.files.get(path.join(P.runDir, '.local-verify-failures.json'))!;

    it('keeps the exact lane causes file and the solo one; the evidence carries the pointer and never the cause', async () => {
      const base = scenario();
      withCauses(base, { lane: null, solo: null }); // the same message-less failure, no causes files
      const plain = await runVerify(input(), base.seams);
      const f = scenario();
      const paths = withCauses(f, { lane: causes('LANE-CAUSE-MARKER'), solo: causes('SOLO-CAUSE-MARKER') });
      const r = await runVerify(input(), f.seams);
      expect(r.kind === 'record' && r.record.outcome).toBe('failure');
      expect(plain.kind === 'record' && plain.record.outcome).toBe('failure');
      expect(paths.lane).toBeDefined();
      expect(paths.solo).toBeDefined();
      const laneKept = path.join(rawDir, path.basename(paths.lane!));
      const soloKept = path.join(rawDir, path.basename(paths.solo!));
      expect(f.files.get(laneKept)).toContain('LANE-CAUSE-MARKER');
      expect(f.files.get(soloKept)).toContain('SOLO-CAUSE-MARKER');
      const evidence = evidenceOf(f);
      // The lane's message-less failure is recorded with the pointer, the withheld marker, and never the cause.
      const laneFailure = (JSON.parse(evidence).failures as Array<{ file: string; message: string }>).find((x) => x.file === B && x.message.startsWith('file-level failure'));
      expect(laneFailure?.message).toBe('file-level failure (status failed, no message from the reporter): no test results' + FALLBACK_CAUSE_WITHHELD);
      expect(evidence).toContain(JSON.stringify(FALLBACK_CAUSE_WITHHELD).slice(1, -1));
      expect(evidence).not.toContain('LANE-CAUSE-MARKER');
      expect(evidence).not.toContain('SOLO-CAUSE-MARKER');
      expect(f.logs).toContainEqual(expect.objectContaining({ event: 'raw-reports-kept', causesKept: 2 }));
      // Ordinary evidence is the same as without causes files.
      expect(JSON.parse(evidence).failures.map((x: { file: string }) => x.file)).toEqual(JSON.parse(evidenceOf(base)).failures.map((x: { file: string }) => x.file));
    });

    it('a missing, oversized or unwritable causes file is left out without losing the raw reports or changing the verdict', async () => {
      for (const variant of ['missing', 'oversized', 'write-fault'] as const) {
        const f = scenario();
        const paths = withCauses(f, { lane: variant === 'missing' ? null : variant === 'oversized' ? 'x'.repeat(CAUSES_FILE_MAX_BYTES + 1) : causes('M'), solo: null });
        if (variant === 'write-fault') {
          const write = f.seams.fs.writeFile;
          f.seams.fs.writeFile = (p, data, mode) => { if (p.endsWith('.causes.json')) throw new Error('disk full'); write(p, data, mode); };
        }
        const r = await runVerify(input(), f.seams);
        expect(r.kind === 'record' && r.record.outcome).toBe('failure');
        const kept = [...f.files.keys()].filter((k) => k.startsWith(rawDir + path.sep));
        expect(kept.some((k) => k.endsWith('.json') && !k.endsWith('.causes.json') && f.files.get(k)!.includes(B))).toBe(true);
        expect(kept.some((k) => k.endsWith('.causes.json'))).toBe(false);
        if (variant !== 'missing') expect(paths.lane).toBeDefined();
        // The cause was read before keeping failed, so the pointer stays (it says "if kept").
        if (variant === 'write-fault') expect(evidenceOf(f)).toContain(JSON.stringify(FALLBACK_CAUSE_WITHHELD).slice(1, -1));
      }
    });
  });
  it('keeps a bounded summary in place of an oversize lane report on a red run, and the verdict is unchanged', async () => {
    const scenario = () => fake({ laneStatuses: { integration: ['failed'] }, rerun: { 'tests/integration/b.test.ts': ['failed'] } });
    const baseline = await runVerify(input(), scenario().seams);
    const f = scenario();
    const read = f.seams.fs.readRegularBounded!;
    // Every lane report naming the failed file is too large to keep raw.
    f.seams.fs.readRegularBounded = (p, max) => {
      const t = f.files.get(p);
      return t !== undefined && !p.endsWith('.errors.json') && t.includes('tests/integration/b.test.ts') ? { skipped: 'over' } : read(p, max);
    };
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && baseline.kind === 'record' && r.record.outcome === baseline.record.outcome && r.record.errorStep === baseline.record.errorStep).toBe(true);
    if (r.kind === 'record' && baseline.kind === 'record') expect(r.reasons).toEqual(baseline.reasons);
    const rawDir = path.join(P.runDir, '.local-verify-reports');
    const summaries = [...f.files.keys()].filter((k) => k.startsWith(rawDir + path.sep) && k.endsWith('.summary.json'));
    expect(summaries.length).toBeGreaterThan(0);
    for (const k of summaries) {
      const s = JSON.parse(f.files.get(k)!);
      expect(s).toMatchObject({ v: 1, kind: 'oversize-report-summary' });
      expect(s.failedFiles).toContainEqual(expect.objectContaining({ file: 'tests/integration/b.test.ts' }));
      expect(f.files.get(k)).not.toContain('boom');
    }
    expect(f.logs).toContainEqual(expect.objectContaining({ event: 'raw-reports-kept', summarized: summaries.length }));
  });
  it('never trusts an extra failed path a lane report names outside the inventory, even when its solo re-run report repeats it', async () => {
    const extra = 'tests/integration/zq7Kp2Xv9Lm4Rt8Wn3.test.ts';
    const assigned = 'tests/integration/b.test.ts';
    const scenario = () => {
      const f = fake({
        laneFiles: { integration: { [assigned]: ['failed'], [extra]: ['failed'] } },
        rerun: { [assigned]: ['failed'], [extra]: ['failed'] },
        // The tree (so the inventory) holds the assigned file only; the report names both.
        gitOverride: (args) => args[0] === 'ls-tree' && args[2] === '--name-only'
          ? { status: 0, stdout: ['package.json', 'src/index.ts', ...TEST_FILES, 'tests/fixtures/x.test.ts'].join('\n') + '\n', stderr: '', timedOut: false }
          : null,
      });
      return f;
    };
    const baseline = await runVerify(input(), scenario().seams);
    const f = scenario();
    const read = f.seams.fs.readRegularBounded!;
    f.seams.fs.readRegularBounded = (p, max) => (f.files.has(p) && !p.endsWith('.errors.json') ? { skipped: 'over' } : read(p, max));
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && baseline.kind === 'record' && r.record.outcome === baseline.record.outcome && r.record.errorStep === baseline.record.errorStep).toBe(true);
    if (r.kind === 'record' && baseline.kind === 'record') expect(r.reasons).toEqual(baseline.reasons);
    const rawDir = path.join(P.runDir, '.local-verify-reports');
    const summaries = [...f.files.keys()].filter((k) => k.startsWith(rawDir + path.sep) && k.endsWith('.summary.json')).map((k) => ({ k, text: f.files.get(k)!, s: JSON.parse(f.files.get(k)!) }));
    for (const { text } of summaries) expect(text).not.toContain('zq7Kp2Xv9Lm4');
    const solo = summaries.filter(({ k }) => k.includes('-rerun-'));
    // The extra path's own solo summary exists, keeps nothing and counts the withheld path once.
    expect(solo).toContainEqual(expect.objectContaining({ s: expect.objectContaining({ totals: expect.objectContaining({ files: 1, failed: 1 }), failedFiles: [], omitted: expect.objectContaining({ unsafePaths: 1 }), truncated: true }) }));
    // The assigned file's solo summary still names it (the positive case).
    expect(solo).toContainEqual(expect.objectContaining({ s: expect.objectContaining({ failedFiles: [expect.objectContaining({ file: assigned })], omitted: expect.objectContaining({ unsafePaths: 0 }) }) }));
    // The lane report keeps the assigned file and counts the extra once.
    expect(summaries.filter(({ k }) => !k.includes('-rerun-'))).toContainEqual(expect.objectContaining({ s: expect.objectContaining({ failedFiles: [expect.objectContaining({ file: assigned })], omitted: expect.objectContaining({ unsafePaths: 1 }) }) }));
  });
  it('retains unit process output when the report lists no failed tests', async () => {
    const f = fake();
    const exec = f.seams.exec;
    const persist = vi.fn(async () => '/private/unit-transcript.json');
    f.seams.keepUnitTranscripts = persist;
    const transcript = { prefix: 'The first diagnostic', suffix: 'The final diagnostic', omittedBytes: 10 };
    f.seams.exec = async (command, args, options) => {
      const result = await exec(command, args, options);
      if (!command.endsWith('vitest') || !args.some(a => a.endsWith('/unit.json'))) return result;
      f.files.set(options.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE!, JSON.stringify({
        v: 1, unhandledErrors: 5, messages: Array(5).fill('worker error: ' + '\n'.repeat(380)),
      }));
      expect(options.captureUnitOutput).toBe(true);
      return {
        ...result, status: 1, signal: null, stderr: 'Unhandled Errors: worker unexpectedly exited',
        unitOutput: { stdout: transcript, stderr: transcript },
      };
    };
    const result = await runVerify(input(), f.seams);
    expect(result.kind === 'record' && result.record.outcome).toBe('failure');
    expect(persist).toHaveBeenCalledWith(expect.objectContaining({
      transcripts: [{ step: 'unit', status: 1, signal: null, stdout: transcript, stderr: transcript }],
    }));
    expect(f.logs).toContainEqual({ event: 'unit-transcript-kept', path: '/private/unit-transcript.json' });
    const artifact = f.files.get(path.join(P.runDir, '.local-verify-failures.json'));
    expect(JSON.parse(artifact!)).toMatchObject({
      failures: [],
      processFailures: [{
        step: 'unit', status: 1, signal: null, stderr: 'Unhandled Errors: worker unexpectedly exited',
        unhandled: { count: 5, messages: Array(5).fill('worker error: ' + '\n'.repeat(380)) },
      }],
    });
  });

  it('a red run without a failed case names the file and the words of the error outside the tests', async () => {
    const f = fake({ unhandled: { unit: 1 }, laneExit: { unit: 1 } });
    const exec = f.seams.exec;
    f.seams.exec = async (command, args, options) => {
      const result = await exec(command, args, options);
      if (command.endsWith('vitest') && args.some(a => a.endsWith('/unit.json'))) f.files.set(`${options.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE!}.causes.json`, JSON.stringify({
        v: 1, complete: true, fileCauses: [{ file: 'tests/unit/a.test.ts', cause: 'Unhandled Rejection: ReferenceError: document is not defined' }],
      }));
      return result;
    };
    const result = await runVerify(input(), f.seams);
    if (result.kind !== 'record') throw new Error('expected a record');
    expect(result.failures).toEqual([]);
    expect(result.reasons[0]).toBe('lane-exit-nonzero:unit:1');
    expect(result.reasons).toContain('error-outside-tests:tests/unit/a.test.ts: Unhandled Rejection: ReferenceError: document is not defined');
  });

  // #3739 rebuild: an npm ci, build/lint or non-unit lane failure used to keep only "exit 1" or the
  // command name; its output tail now lands in the private failure artifact beside the kept run.
  const failureArtifact = (f: ReturnType<typeof fake>) => JSON.parse(f.files.get(path.join(P.runDir, '.local-verify-failures.json'))!);
  it('keeps the npm ci output tail when the install fails', async () => {
    const f = fake({ npmCiStatus: 1 });
    const exec = f.seams.exec;
    f.seams.exec = async (command, args, opts) => {
      const result = await exec(command, args, opts);
      return command === 'npm' && opts.cwd === P.runDir ? { ...result, stderr: 'npm ERR! code ERESOLVE' } : result;
    };
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome: 'error', errorStep: 'npm-ci' });
    expect(failureArtifact(f).processFailures).toEqual([
      expect.objectContaining({ step: 'npm-ci', status: 1, stderr: 'npm ERR! code ERESOLVE' }),
    ]);
  });
  it('keeps the lint output tail when a lint command fails', async () => {
    const f = fake({ lintStatus: 1 });
    const exec = f.seams.exec;
    f.seams.exec = async (command, args, opts) => {
      const result = await exec(command, args, opts);
      return result.status === 1 && command === 'sh' ? { ...result, stdout: 'src/a.ts:1 lint error' } : result;
    };
    await runVerify(input(), f.seams);
    expect(failureArtifact(f).processFailures).toEqual([
      expect.objectContaining({ step: expect.stringMatching(/^lint:/), status: 1, stdout: 'src/a.ts:1 lint error' }),
    ]);
  });
  it('masks a credential in failed lint output before it is kept (#3739 revision)', async () => {
    const synthetic = 'gh' + 'p_' + 'R'.repeat(36); // a synthetic value in a token shape, never a real key
    const f = fake({ lintStatus: 1 });
    const exec = f.seams.exec;
    f.seams.exec = async (command, args, opts) => {
      const result = await exec(command, args, opts);
      return result.status === 1 && command === 'sh' ? { ...result, stdout: `lint: fetch failed for ${synthetic}\n`, stderr: `token=${'S'.repeat(24)}\n` } : result;
    };
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.reasons[0]).toMatch(/^lint-failed:tsc --noEmit/);
    const text = f.files.get(path.join(P.runDir, '.local-verify-failures.json'))!;
    expect(text).not.toContain(synthetic);
    expect(text).not.toContain('S'.repeat(8));
    expect(JSON.parse(text).processFailures).toEqual([
      expect.objectContaining({ step: expect.stringMatching(/^lint:/), stdout: expect.stringContaining('[REDACTED:github-token]') }),
    ]);
  });
  it('keeps a non-unit lane exit with no failed file, and not a lane whose failure a test names', async () => {
    const f = fake({ laneStatuses: { integration: ['passed', 'failed'] },
      rerun: { 'tests/integration/b.test.ts': ['failed', 'failed'] } });
    const exec = f.seams.exec;
    f.seams.exec = async (command, args, opts) => {
      const result = await exec(command, args, opts);
      return isE2e(args) ? { ...result, status: 1, stderr: 'e2e worker crashed at startup' } : result;
    };
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    const steps = (failureArtifact(f).processFailures as Array<{ step: string; stderr: string }>);
    expect(steps.some((x) => x.step.startsWith('e2e') && x.stderr === 'e2e worker crashed at startup')).toBe(true);
    expect(steps.some((x) => x.step.startsWith('integration'))).toBe(false);
  });

  it('keeps an isolation re-run that hit its deadline with no report', async () => {
    const f = fake({ laneStatuses: { integration: ['passed', 'failed'] }, rerun: { 'tests/integration/b.test.ts': 'deadline' } });
    await runVerify(input(), f.seams);
    expect(failureArtifact(f).processFailures).toContainEqual(
      expect.objectContaining({ step: expect.stringMatching(/-rerun-/), status: null, signal: 'SIGTERM' }));
  });

  it('keeps the failed verdict and the kept run when copying raw reports fails', async () => {
    const f = fake({ laneStatuses: { unit: ['failed'] } });
    const write = f.seams.fs.writeFile;
    f.seams.fs.writeFile = (p, data, mode) => { if (p.includes('.local-verify-reports')) throw new Error('disk full'); write(p, data, mode); };
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(f.logs).toContainEqual(expect.objectContaining({ event: 'raw-reports-write-failed', detail: 'disk full' }));
    expect(f.files.has(path.join(P.runDir, '.local-verify-failures.json'))).toBe(true);
    expect(JSON.parse(f.files.get(P.keptListFile)!)).toContain(P.runDir);
  });
  it('keeps a failed verdict when diagnostic storage fails', async () => {
    const f = fake({ laneStatuses: { unit: ['failed'] } });
    const write = f.seams.fs.writeFile;
    f.seams.fs.writeFile = (p, data) => { if (p.endsWith('.local-verify-failures.json')) throw new Error('disk full'); write(p, data); };
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(f.logs).toContainEqual(expect.objectContaining({ event: 'failure-evidence-write-failed' }));
  });
  it('does not retain diagnostic output for a successful run', async () => {
    const f = fake();
    await runVerify(input(), f.seams);
    expect(f.files.has(path.join(P.runDir, '.local-verify-failures.json'))).toBe(false);
    expect([...f.files.keys()].some((k) => k.includes('.local-verify-reports'))).toBe(false);
    expect(f.logs.some((l) => l.event === 'raw-reports-kept')).toBe(false);
  });

  it('keeps at most three failed-run worktrees', async () => {
    const f = fake({ laneStatuses: { unit: ['failed'] } });
    const heads = ['1', '2', '3', '4'].map((c) => c.repeat(40));
    for (const h of heads) await runVerify(input({ headSha: h }), f.seams);
    const kept = JSON.parse(f.files.get(P.keptListFile)!);
    expect(kept).toHaveLength(3);
    expect(kept).not.toContain(verifyPaths(HOME, heads[0]).runDir);
    expect(f.gitCalls.some((c) => c.args.join(' ') === `worktree remove ${verifyPaths(HOME, heads[0]).runDir}`)).toBe(true);
  });
});

describe('runVerify — task-update RPC timeout in the complete unit lane', () => {
  const timeout = '[vitest-worker]: Timeout calling "onTaskUpdate"';
  const retryFile = 'unit-task-update-retry.json';
  const artifact = path.join(P.runDir, '.local-verify-failures.json');

  const completedReport = (file: string, statuses: string[]): string => {
    const failed = statuses.filter(status => status === 'failed').length;
    return JSON.stringify({
      ...JSON.parse(vitestReport(file, statuses)),
      success: failed === 0, numFailedTests: failed, numFailedTestSuites: failed ? 1 : 0, numPendingTestSuites: 0,
      numPassedTests: statuses.filter(status => status === 'passed').length, numPendingTests: 0, numTodoTests: 0,
      numTotalTests: statuses.length,
    });
  };
  const completedReportMany = (byFile: Record<string, string[]>): string => {
    const statuses = Object.values(byFile).flat();
    const failed = statuses.filter(status => status === 'failed').length;
    return JSON.stringify({
      ...JSON.parse(vitestReportMany(byFile)),
      success: failed === 0, numFailedTests: failed, numFailedTestSuites: failed ? 1 : 0, numPendingTestSuites: 0,
      numPassedTests: statuses.filter(status => status === 'passed').length, numPendingTests: 0, numTodoTests: 0,
      numTotalTests: statuses.length,
    });
  };

  const scenario = (options: {
    repeat?: boolean; initialMessages?: string[]; initialErrorCount?: number;
    initialStatuses?: string[]; initialFile?: string; incompleteSummary?: boolean;
    retryStatuses?: string[]; omitRetryErrors?: boolean; unitParts?: number;
  } = {}) => {
    const unitFiles: Record<string, string[]> | null = options.unitParts ? { 'tests/unit/a.test.ts': ['passed'], 'tests/unit/z.test.ts': ['passed'] } : null;
    const f = fake(unitFiles ? { laneFiles: { unit: unitFiles } } : {});
    const exec = f.seams.exec;
    f.seams.exec = async (command, args, env) => {
      const result = await exec(command, args, env);
      const reportPath = args.find(a => a.startsWith('--outputFile='))?.slice('--outputFile='.length);
      if (!reportPath) return result;
      const errorPath = env.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE!;
      if (unitFiles && (/\/unit-\d+\.json$/.test(reportPath) || reportPath.endsWith('/' + retryFile))) {
        const selected = reportPath.endsWith('/' + retryFile)
          ? unitFiles
          : Object.fromEntries(args.filter((arg) => arg in unitFiles).map((file) => [file, unitFiles[file]]));
        const messages = reportPath.endsWith('/unit-1.json') ? Array(5).fill(timeout) : [];
        f.files.set(reportPath, completedReportMany(selected));
        f.files.set(errorPath, JSON.stringify({ v: 1, unhandledErrors: messages.length, messages }));
        return { ...result, status: messages.length > 0 ? 1 : 0 };
      }
      if (reportPath.endsWith('/unit.json')) {
        const messages = options.initialMessages ?? Array(5).fill(timeout);
        const report = completedReport(options.initialFile ?? TEST_FILES[0], options.initialStatuses ?? ['passed']);
        f.files.set(reportPath, options.incompleteSummary ? JSON.stringify({ ...JSON.parse(report), numTotalTests: 2 }) : report);
        f.files.set(errorPath, JSON.stringify({ v: 1, unhandledErrors: options.initialErrorCount ?? messages.length, messages }));
        return { ...result, status: 1 };
      }
      if (reportPath.endsWith('/' + retryFile)) {
        f.files.set(reportPath, completedReport(TEST_FILES[0], options.retryStatuses ?? ['passed']));
        if (options.omitRetryErrors) f.files.delete(errorPath);
        if (options.repeat) {
          f.files.set(errorPath, JSON.stringify({ v: 1, unhandledErrors: 1, messages: [timeout] }));
          return { ...result, status: 1 };
        }
      }
      return result;
    };
    return f;
  };

  it('retries once within the original unit deadline and records a clean comparable retry', async () => {
    const f = scenario();
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    const init = f.execCalls.find(call => call.args.some(a => a.endsWith('/unit.json')))!;
    const retries = f.execCalls.filter(call => call.args.some(a => a.endsWith('/' + retryFile)));
    expect(retries).toHaveLength(1);
    expect(retries[0].deadlineMs).toBeLessThan(init.deadlineMs);
    expect(f.logs).toContainEqual(expect.objectContaining({ event: 'unit-task-update-retry', timeouts: 5 }));
    expect(f.logs).toContainEqual(expect.objectContaining({ event: 'unit-task-update-retry-result', accepted: true }));
  });

  it('treats the snapshot-saved worker timeout the same way, alone or mixed with task-update timeouts', async () => {
    const snapshot = '[vitest-worker]: Timeout calling "snapshotSaved"';
    for (const initialMessages of [[snapshot], [timeout, snapshot, timeout]]) {
      const f = scenario({ initialMessages });
      const r = await runVerify(input(), f.seams);
      expect(r.kind === 'record' && r.record.outcome).toBe('success');
      expect(f.execCalls.filter(call => call.args.some(a => a.endsWith('/' + retryFile)))).toHaveLength(1);
      expect(f.logs).toContainEqual(expect.objectContaining({ event: 'unit-task-update-retry', timeouts: initialMessages.length }));
      expect(f.logs).toContainEqual(expect.objectContaining({ event: 'unit-task-update-retry-result', accepted: true }));
    }
  });

  it('confirms a clean timeout report from one of several unit parts with a whole-lane retry', async () => {
    const f = scenario({ unitParts: 2 });
    const r = await runVerify(input({ laneShards: { unitParts: 2 } }), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    const retry = f.execCalls.filter(call => call.args.some(a => a.endsWith('/' + retryFile)));
    expect(retry).toHaveLength(1);
    expect(f.logs).toContainEqual(expect.objectContaining({ event: 'unit-task-update-retry', timeouts: 5, files: 2 }));
    expect(f.logs).toContainEqual(expect.objectContaining({ event: 'unit-task-update-retry-result', accepted: true }));
  });

  it('keeps both process receipts when the retry has the same fault', async () => {
    const f = scenario({ repeat: true });
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(JSON.parse(f.files.get(artifact)!)).toMatchObject({
      failures: [],
      processFailures: [
        { step: 'unit', unhandled: { count: 5, messages: Array(5).fill(timeout) } },
        { step: 'unit-task-update-retry', unhandled: { count: 1, messages: [timeout] } },
      ],
    });
  });

  it('does not replace failed assertions from a full retry with an isolation pass', async () => {
    const f = scenario({ retryStatuses: ['failed'] });
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(r.kind === 'record' && r.record.lanes.find(lane => lane.name === 'unit')?.failed).toBe(1);
    expect(f.logs.some(row => row.event === 'isolation-rerun' && row.lane === 'unit')).toBe(false);
  });

  it.each([
    { initialMessages: [timeout, 'unexpected worker exit'] },
    { initialMessages: ['[vitest-worker]: Timeout calling "snapshotSaved"', 'unexpected worker exit'] },
    { initialMessages: ['[vitest-worker]: Timeout calling "onCollected"'] },
    { initialMessages: Array(5).fill(timeout), initialErrorCount: 6 },
    { initialStatuses: ['failed'] },
    { initialStatuses: ['pending'] },
    { incompleteSummary: true },
    { initialFile: 'tests/unit/other.test.ts' },
  ])('does not retry incomplete or mixed evidence (%j)', async options => {
    const f = scenario(options);
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(f.logs.some(row => row.event === 'unit-task-update-retry')).toBe(false);
  });

  it.each([{ omitRetryErrors: true }, { retryStatuses: ['passed', 'passed'] }])(
    'does not accept a retry with missing or changed evidence (%j)', async options => {
      const f = scenario(options);
      const r = await runVerify(input(), f.seams);
      expect(r.kind === 'record' && r.record.outcome).toBe('failure');
      expect(f.logs).toContainEqual(expect.objectContaining({ event: 'unit-task-update-retry-result', accepted: false }));
    },
  );
});

describe('runVerify — repository pinning and the init-skip check', () => {
  it('every git call pins its repository: the bare clone, or the run worktree admin dir + work tree', async () => {
    const f = fake();
    await runVerify(input(), f.seams);
    for (const c of f.gitCalls) {
      if (c.args[0] === 'status' || c.args[0] === 'checkout') {
        expect(c).toMatchObject({ gitDir: `${P.bare}/worktrees/${path.basename(P.runDir)}`, workTree: P.runDir, cwd: P.runDir });
      } else {
        expect(c).toMatchObject({ gitDir: P.bare, cwd: P.verifyRoot });
        expect(c.workTree).toBeUndefined();
      }
    }
  });
  it('a damaged clone (only HEAD) is wiped and re-initialised', async () => {
    const f = fake();
    f.dirs.add(P.bare);
    f.files.set(path.join(P.bare, 'HEAD'), 'ref: refs/heads/main');
    await runVerify(input(), f.seams);
    expect(f.removed).toContain(P.bare);
    expect(f.gitCalls.some((c) => c.args[0] === 'init')).toBe(true);
  });
  it('an intact clone (HEAD, objects/, refs/) is reused without init', async () => {
    const f = fake();
    for (const d of [P.bare, path.join(P.bare, 'objects'), path.join(P.bare, 'refs')]) f.dirs.add(d);
    f.files.set(path.join(P.bare, 'HEAD'), 'ref: refs/heads/main');
    await runVerify(input(), f.seams);
    expect(f.removed).not.toContain(P.bare);
    expect(f.gitCalls.some((c) => c.args[0] === 'init')).toBe(false);
  });
});

describe('runVerify — isolation re-run of failed files (evidence-per-run known-flaky)', () => {
  const vitestCalls = (f: ReturnType<typeof fake>) => f.execCalls.filter((c) => c.command.endsWith('vitest'));
  it('one flaky file: re-run once alone with the same lane flags, the lane passes, the record names it', async () => {
    const f = fake({ laneStatuses: { integration: ['passed', 'failed'] } });
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    // The shared name fields ride on every entry, whatever the import-related switch says (they are what main evidence is made of).
    expect(r.kind === 'record' && r.record.flakyRetried).toEqual([{
      file: 'tests/integration/b.test.ts', lane: 'integration', firstMessage: expect.stringContaining('boom'),
      failedTests: ['t1'], failedTestsTotal: 1, soloPassedByName: [], testSetHash: expect.stringMatching(/^[0-9a-f]{64}$/),
    }]);
    const calls = vitestCalls(f);
    expect(calls).toHaveLength(LANE_PROCS + 1);
    // The lane processes start together; the re-run comes after its lane.
    const re = calls[LANE_PROCS];
    expect(re.args).toContain('tests/integration/b.test.ts');
    expect(re.args).toContain('--allowOnly=false');
    expect(re.args[re.args.indexOf('--config') + 1]).toBe('vitest.integration.config.ts');
    expect(r.kind === 'record' && r.keptWorktree).toBeNull();
  });
  it('two failed files, one fails again: a real failure carrying both messages; the other is still recorded flaky', async () => {
    const f = fake({
      laneFiles: { unit: { 'tests/unit/a.test.ts': ['passed'], 'tests/unit/x.test.ts': ['failed'], 'tests/unit/y.test.ts': ['passed', 'failed'] } },
      rerun: { 'tests/unit/x.test.ts': ['failed'] },
    });
    const r = await runVerify(input(), f.seams);
    if (r.kind !== 'record') throw new Error(r.kind);
    expect(r.record.outcome).toBe('failure');
    expect(r.failures).toEqual([expect.objectContaining({ file: 'tests/unit/x.test.ts', message: expect.stringContaining('boom'), rerunMessage: expect.stringContaining('boom again') })]);
    expect(r.record.flakyRetried?.map((x) => x.file)).toEqual(['tests/unit/y.test.ts']);
  });
  it('more failed files than the per-lane cap: a real break, no re-run', async () => {
    const over = Object.fromEntries(Array.from({ length: LOCAL_VERIFY_LIMITS.isolationRerunMaxFiles + 1 }, (_, k) => [`tests/unit/f${k}.test.ts`, ['failed']]));
    const f = fake({ laneFiles: { unit: { 'tests/unit/a.test.ts': ['passed'], ...over } } });
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    if (r.kind === 'record') expect(r.record.failedFiles).toBeUndefined();
    expect(vitestCalls(f)).toHaveLength(LANE_PROCS); // unit, the integration shards, the e2e shards
    expect(f.logs.some((l) => l.event === 'isolation-rerun-skipped' && l.reason === 'too-many-failures')).toBe(true);
  });
  it('no re-run when the lane has another failure (a file that collected nothing)', async () => {
    const f = fake({ laneFiles: { unit: { 'tests/unit/a.test.ts': ['passed'], 'tests/unit/x.test.ts': ['failed'], 'tests/unit/z.test.ts': [] } } });
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(vitestCalls(f)).toHaveLength(LANE_PROCS); // unit, the integration shards, the e2e shards
  });
  it('the re-run respects the lane deadline: a re-run that hits it is a failure, never a pass or an error', async () => {
    const unitBudget = LOCAL_VERIFY_DEADLINES.lanes.unit;
    const f = fake({ laneStatuses: { unit: ['passed', 'failed'] }, durations: { unit: unitBudget - 30_000 }, rerunMs: 60_000, diff: 'M\tsrc/index.ts\n' });
    const r = await runVerify(input(), f.seams);
    if (r.kind !== 'record') throw new Error(r.kind);
    expect(r.record.outcome).toBe('failure');
    expect(r.failures?.[0].rerunMessage).toMatch(/deadline/);
    const re = vitestCalls(f)[LANE_PROCS];
    expect(re.deadlineMs).toBeLessThanOrEqual(30_000);
  });
  // The budget is 10 files: three lanes of 4 failed files each, so two lanes fit and the third is
  // refused, whichever lane ends first.
  it('the cap covers the whole verify: 4 + 4 + 4 failed files re-run only the first two lanes\' 8', async () => {
    const f = fake({
      laneFiles: {
        unit: { 'tests/unit/a.test.ts': ['passed'], 'tests/unit/x.test.ts': ['failed'], 'tests/unit/y.test.ts': ['failed'], 'tests/unit/z.test.ts': ['failed'], 'tests/unit/z2.test.ts': ['failed'] },
        integration: { 'tests/integration/b.test.ts': ['passed'], 'tests/integration/m.test.ts': ['failed'], 'tests/integration/n.test.ts': ['failed'], 'tests/integration/o.test.ts': ['failed'], 'tests/integration/o2.test.ts': ['failed'] },
        e2e: { 'tests/e2e/c.test.ts': ['passed'], 'tests/e2e/p.test.ts': ['failed'], 'tests/e2e/q.test.ts': ['failed'], 'tests/e2e/s.test.ts': ['failed'], 'tests/e2e/s2.test.ts': ['failed'] },
      },
    });
    const r = await runVerify(input(), f.seams);
    expect(vitestCalls(f)).toHaveLength(LANE_PROCS + 8); // the lane processes + 8 re-runs
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(f.logs.some((l) => l.event === 'isolation-rerun-skipped' && l.reason === 'rerun-budget-spent')).toBe(true);
  });
});

describe('runVerify — isolation re-run safety (second pass)', () => {
  const vitestCalls = (f: ReturnType<typeof fake>) => f.execCalls.filter((c) => c.command.endsWith('vitest'));
  const oneFlake = { laneStatuses: { integration: ['passed', 'failed'] } } as const;
  it('a failed file the PR changed is a real failure: no re-run', async () => {
    const f = fake({ ...oneFlake, diff: 'M\ttests/integration/b.test.ts\n' });
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(vitestCalls(f)).toHaveLength(LANE_PROCS); // unit, the integration shards, the e2e shards
    expect(f.logs.some((l) => l.event === 'isolation-rerun-skipped' && l.reason === 'related-to-change')).toBe(true);
  });
  it('a failed file that imports a file the PR changed is a real failure: no re-run', async () => {
    const f = fake({ ...oneFlake, diff: 'M\tsrc/core/thing.ts\n', imports: { 'tests/integration/b.test.ts': ['tests/helpers/h.ts', 'src/core/thing.ts'] } });
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(vitestCalls(f)).toHaveLength(LANE_PROCS); // unit, the integration shards, the e2e shards
  });
  it('a PR verify with no green main record on this machine never re-runs', async () => {
    const f = fake(oneFlake);
    const r = await runVerify(input({ isolation: { allowed: false, notCleanOnGreenMain: [] } }), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(vitestCalls(f)).toHaveLength(LANE_PROCS); // unit, the integration shards, the e2e shards
  });
  it('a file that was re-run-passed on the last green main is re-run like any other flake (it is flaky on main)', async () => {
    const f = fake(oneFlake);
    const r = await runVerify(input({ isolation: { allowed: true, notCleanOnGreenMain: ['tests/integration/b.test.ts'] } }), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    expect(r.kind === 'record' && r.record.flakyRetried?.map((x) => x.file)).toEqual(['tests/integration/b.test.ts']);
    expect(f.logs.some((l) => l.event === 'isolation-rerun-flaky-on-main')).toBe(true);
  });
  it('a flaky-on-main file the PR changed is still a real failure: no re-run', async () => {
    const f = fake({ ...oneFlake, diff: 'M\ttests/integration/b.test.ts\n' });
    const r = await runVerify(input({ isolation: { allowed: true, notCleanOnGreenMain: ['tests/integration/b.test.ts'] } }), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
  });
  it('a main verify keeps the plain rule (changed-file rule does not apply)', async () => {
    const f = fake({ ...oneFlake, diff: 'M\ttests/integration/b.test.ts\n' });
    const r = await runVerify(input({ kind: 'main', pr: 0, baseSha: HEAD, isolation: undefined }), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    expect(r.kind === 'record' && r.record.flakyRetried?.map((x) => x.file)).toEqual(['tests/integration/b.test.ts']);
  });
  it('an unhandled error in the lane is never hidden: no re-run, the lane fails', async () => {
    const f = fake({ ...oneFlake, unhandled: { integration: 1 } });
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(vitestCalls(f)).toHaveLength(LANE_PROCS); // unit, the integration shards, the e2e shards
    expect(f.logs.some((l) => l.event === 'isolation-rerun-skipped' && l.reason === 'unhandled-errors')).toBe(true);
  });
  it('an unknown unhandled-error count (no trusted reporter) means no re-run', async () => {
    const f = fake({ ...oneFlake, noReporter: true });
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(vitestCalls(f)).toHaveLength(LANE_PROCS); // unit, the integration shards, the e2e shards
  });
  it('a re-run that passes its tests but raises an unhandled error does not pass', async () => {
    const f = fake({ ...oneFlake, rerunUnhandled: 2 });
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
  });
  it('each re-run gets a fresh TMPDIR and TMUX_TMPDIR, cleaned up afterwards', async () => {
    const f = fake(oneFlake);
    await runVerify(input(), f.seams);
    const [lane, , rerun] = [vitestCalls(f)[1], null, vitestCalls(f)[2]];
    expect(rerun.env.TMPDIR).toMatch(/lv-tmp-/);
    expect(rerun.env.TMPDIR).not.toBe(lane.env.TMPDIR);
    expect(rerun.env.TMUX_TMPDIR).not.toBe(lane.env.TMUX_TMPDIR);
    expect(f.removed).toContain(rerun.env.TMPDIR);
    expect(rerun.args).toContain('--reporter=/opt/instar/dist/localVerify/unhandledErrorsReporter.js');
  });
});

describe('runVerify — a failed file that imports a changed file, on named main evidence (spec local-verify-import-related-rerun.md)', () => {
  const vitestCalls = (f: ReturnType<typeof fake>) => f.execCalls.filter((c) => c.command.endsWith('vitest'));
  const X = 'tests/unit/x.test.ts';
  const Y = 'tests/unit/y.test.ts';
  const A = 'tests/unit/a.test.ts';
  const hashOf = (names: string[]) => { const h = crypto.createHash('sha256'); for (const n of names) h.update(JSON.stringify(n) + '\n'); return h.digest('hex'); };
  const LANE: NamedTest[] = [{ name: 's ok', status: 'passed' }, { name: 's flaky', status: 'failed', msg: 'AssertionError: lane boom\n    at x.ts:1:1' }];
  const SOLO_OK: NamedTest[] = [{ name: 's ok', status: 'passed' }, { name: 's flaky', status: 'passed' }];
  const HASH = hashOf(['s ok', 's flaky']);
  const RUNLOG = 'ab'.repeat(16) + '.log';
  const ev = (test: string, over: Record<string, unknown> = {}) => ({ test, at: '2026-11-16T10:00:00.000Z', line: 'Error: main boom', setHash: HASH, runLog: RUNLOG, ...over });
  const iso = (on: boolean, list: Array<{ file: string; tests: ReturnType<typeof ev>[]; namesCut?: true }> = [{ file: X, tests: [ev('s flaky')] }]) =>
    ({ allowed: true, notCleanOnGreenMain: [] as string[], importRelatedRerun: on, flakyOnMain: list });
  /** x.test.ts imports src/core/thing.ts, which the PR changed. */
  const related = (over: FakeOpts = {}): FakeOpts => ({
    diff: 'M\tsrc/core/thing.ts\n', imports: { [X]: ['src/core/thing.ts'], [Y]: ['src/core/thing.ts'] },
    laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: LANE } }, rerunNamed: { [X]: [SOLO_OK] }, ...over,
  });
  const rec = (r: Awaited<ReturnType<typeof runVerify>>) => { if (r.kind !== 'record') throw new Error(r.kind); return r; };
  const ineligibleLog = (f: ReturnType<typeof fake>) => f.logs.find((l) => l.event === 'isolation-rerun-ineligible') as Record<string, unknown> | undefined;

  it('switch off: no re-run and the same log events as before, also when the file is listed', async () => {
    for (const isolation of [iso(false), { allowed: true, notCleanOnGreenMain: [] as string[] }]) {
      const f = fake(related());
      const r = rec(await runVerify(input({ isolation }), f.seams));
      expect(r.record.outcome).toBe('failure');
      expect(vitestCalls(f)).toHaveLength(LANE_PROCS);
      expect(ineligibleLog(f)).toEqual({ event: 'isolation-rerun-ineligible', files: [X] });
      expect(f.logs.some((l) => l.event === 'isolation-rerun-skipped' && l.reason === 'related-to-change')).toBe(true);
      expect(r.isolationRefusals).toBeUndefined();
      expect(r.record.flakyRetried).toBeUndefined();
    }
  });

  it('every failed test on the list, three by-name passes: success, with the shared and clearance fields and exactly three extra runs', async () => {
    const f = fake(related());
    const r = rec(await runVerify(input({ isolation: iso(true) }), f.seams));
    expect(r.record.outcome).toBe('success');
    expect(r.record.flakyRetried).toEqual([{
      file: X, lane: 'unit', firstMessage: expect.stringContaining('lane boom'),
      failedTests: ['s flaky'], failedTestsTotal: 1, soloPassedByName: ['s flaky'], testSetHash: HASH,
      importRelated: true, soloPasses: 3, soloSeconds: [1, 1, 1],
      evidence: [{ test: 's flaky', mainAt: '2026-11-16T10:00:00.000Z', mainLine: 'Error: main boom', prLine: 'AssertionError: lane boom', mainRunLog: RUNLOG }],
    }]);
    const solo = vitestCalls(f).slice(LANE_PROCS);
    expect(solo).toHaveLength(3);
    const outs = solo.map((c) => c.args.find((a) => a.startsWith('--outputFile='))!);
    expect(outs.map((o) => path.basename(o))).toEqual(['unit-rerun-0-1.json', 'unit-rerun-0-2.json', 'unit-rerun-0-3.json']);
    expect(new Set(solo.map((c) => c.env.TMPDIR)).size).toBe(3);
    expect(new Set(solo.map((c) => c.env.TMUX_TMPDIR)).size).toBe(3);
    expect(f.logs.filter((l) => l.event === 'isolation-rerun')).toEqual([1, 2, 3].map((run) => ({ event: 'isolation-rerun', lane: 'unit', file: X, outcome: 'passed', importRelated: true, run, of: 3, detailOnly: false, seconds: 1 })));
    expect(f.logs.filter((l) => l.event === 'failure-full')).toEqual([{ event: 'failure-full', lane: 'unit', file: X, test: 's flaky', message: 'AssertionError: lane boom\n    at x.ts:1:1' }]);
    expect(r.isolationRefusals).toBeUndefined();
    expect(r.flakyTestLines).toBeUndefined(); // a PR run hands no lines to the service
  });

  describe('the reviewed flaky list (tests/flaky-list.json, read at the trusted main commit)', () => {
    const STACK_MAIN = 'd'.repeat(40);
    const entry = (over: Record<string, unknown> = {}) => ({
      file: X, test: 's flaky', line: 'AssertionError: lane boom', owner: 'Small Failures',
      added: '2023-11-10T00:00:00.000Z', expires: '2023-11-20T00:00:00.000Z', subjects: ['src/core/subject.ts'], ...over,
    });
    // The fake clock starts at 1_700_000_000_000 (2023-11-14T22:13Z).
    const doc = (...entries: Array<Record<string, unknown>>) => JSON.stringify({ entries });
    const withList = (at: string, text: string, over: FakeOpts = {}): FakeOpts => related({
      shows: { [`${HEAD}:package.json`]: PKG, [`${HEAD}:tests/unit/a.test.ts`]: UNIT_SRC, [`${MB}:tests/unit/a.test.ts`]: UNIT_SRC, [`${at}:tests/flaky-list.json`]: text },
      ...over,
    });
    const noMain = iso(true, []);

    it('no main evidence, a matching entry on main: three passes clear the lane, and the record names the entry', async () => {
      const f = fake(withList(BASE, doc(entry())));
      const r = rec(await runVerify(input({ isolation: noMain }), f.seams));
      expect(r.record.outcome).toBe('success');
      expect(vitestCalls(f)).toHaveLength(LANE_PROCS + 3);
      const e = r.record.flakyRetried![0];
      expect(e).toMatchObject({ file: X, importRelated: true, soloPasses: 3, evidence: [{ test: 's flaky', mainAt: '2023-11-10T00:00:00.000Z', mainRunLog: 'flaky-list' }] });
      expect(e.flakyList).toEqual([{ test: 's flaky', owner: 'Small Failures', added: '2023-11-10T00:00:00.000Z', expires: '2023-11-20T00:00:00.000Z' }]);
    });

    it('the list is read from the base commit only: an entry only in the PR head gives no rescue', async () => {
      const f = fake(withList(HEAD, doc(entry())));
      const r = rec(await runVerify(input({ isolation: noMain }), f.seams));
      expect(r.record.outcome).toBe('failure');
      expect(vitestCalls(f)).toHaveLength(LANE_PROCS);
      expect(f.gitCalls.filter((c) => c.args[0] === 'show' && String(c.args[1]).endsWith(':tests/flaky-list.json')).map((c) => c.args[1])).toEqual([`${BASE}:tests/flaky-list.json`]);
    });

    it('a stacked run reads the pinned main, so a lower car that adds an entry gives the upper one no rescue', async () => {
      const f = fake(withList(BASE, doc(entry())));
      const r = rec(await runVerify(input({ isolation: noMain, stackReviewBaseSha: STACK_MAIN }), f.seams));
      expect(r.record.outcome).toBe('failure');
      expect(f.gitCalls.some((c) => c.args[0] === 'show' && c.args[1] === `${STACK_MAIN}:tests/flaky-list.json`)).toBe(true);
      expect(f.logs.some((l) => l.event === 'flaky-list-unread')).toBe(true);
    });

    it('a base that is not main reads no list', async () => {
      const f = fake(withList(BASE, doc(entry())));
      const r = rec(await runVerify(input({ isolation: noMain, baseRefName: 'feature' }), f.seams));
      expect(r.record.outcome).toBe('failure');
      expect(f.gitCalls.some((c) => c.args[0] === 'show' && String(c.args[1]).endsWith(':tests/flaky-list.json'))).toBe(false);
    });

    it.each([
      ['the change edits a subject file', withList(BASE, doc(entry()), { diff: 'M\tsrc/core/thing.ts\nM\tsrc/core/subject.ts\n' }), 'subjectEdited'],
      ['the first error line differs', withList(BASE, doc(entry({ line: 'TypeError: something else' }))), 'lineDiffers'],
    ])('refused when %s', async (_n, opts, reason) => {
      const f = fake(opts);
      const r = rec(await runVerify(input({ isolation: noMain }), f.seams));
      expect(r.record.outcome).toBe('failure');
      expect(vitestCalls(f)).toHaveLength(LANE_PROCS);
      expect(f.logs).toContainEqual({ event: 'flaky-list-refused', file: X, reason, test: 's flaky' });
    });

    it('an expired entry or a malformed list rescues nothing', async () => {
      for (const text of [doc(entry({ added: '2023-11-01T00:00:00.000Z', expires: '2023-11-10T00:00:00.000Z' })), '{"entries": 3}']) {
        const f = fake(withList(BASE, text));
        const r = rec(await runVerify(input({ isolation: noMain }), f.seams));
        expect(r.record.outcome).toBe('failure');
        expect(vitestCalls(f)).toHaveLength(LANE_PROCS);
      }
    });

    it('a list-eligible file that gets no attempt is counted as flaky-rescue-not-attempted', async () => {
      const f = fake(withList(BASE, doc(entry()), { unhandled: { unit: 1 } }));
      const r = rec(await runVerify(input({ isolation: noMain }), f.seams));
      expect(r.record.outcome).toBe('failure');
      expect(r.flakyRescueNotAttempted).toEqual({ count: 1, files: [{ file: X, reason: 'unhandled-errors' }] });
      expect(f.logs).toContainEqual({ event: 'flaky-rescue-not-attempted', lane: 'unit', file: X, reason: 'unhandled-errors' });
    });

    it('a solo pass whose test inventory differs from the lane run does not count (main evidence too)', async () => {
      const f = fake(related({ rerunNamed: { [X]: [[...SOLO_OK, { name: 's new', status: 'passed' }]] } }));
      const r = rec(await runVerify(input({ isolation: iso(true) }), f.seams));
      expect(r.record.outcome).toBe('failure');
      expect(f.logs).toContainEqual(expect.objectContaining({ event: 'isolation-rerun', file: X, outcome: 'inventory-changed', run: 1 }));
    });
  });

  describe('one more try for a limited time (oneRetry.ts)', () => {
    const ROWS = path.join(path.dirname(P.durationsPath), 'one-retry.jsonl');
    const go = (f: ReturnType<typeof fake>, over: Partial<VerifyRunInput> = {}) => runVerify(input({ isolation: iso(false), laneShards: { oneRetry: true }, ...over }), f.seams).then(rec);
    const rows = (f: ReturnType<typeof fake>) => (f.files.get(ROWS) ?? '').split('\n').filter(Boolean).map((l) => JSON.parse(l));

    it('a file whose imports reach the change is run once more alone, and the line says the old rule refused it', async () => {
      const f = fake(related());
      const r = await go(f);
      expect(r.record.outcome).toBe('success');
      expect(vitestCalls(f)).toHaveLength(LANE_PROCS + 1);
      expect(rows(f)).toEqual([expect.objectContaining({ pr: 42, head: HEAD, file: X, cases: ['s flaky'], firstError: 'AssertionError: lane boom', ownFile: false, oldRule: false, seconds: 1, result: 'passed' })]);
    });
    it('red again stays red, and so does a case that is missing from the repeat', async () => {
      for (const [solo, result] of [[LANE, 'failed'], [[{ name: 's ok', status: 'passed' }], 'failed-test-not-passed']] as Array<[NamedTest[], string]>) {
        const f = fake(related({ rerunNamed: { [X]: [solo] } }));
        expect((await go(f)).record.outcome).toBe('failure');
        expect(rows(f)[0]).toMatchObject({ file: X, result, oldRule: false });
      }
    });
    it('gives no try to a third failed case, to a test file the change edits, or to a case saved before', async () => {
      const three: NamedTest[] = ['1', '2', '3'].map((n) => ({ name: `s ${n}`, status: 'failed' }));
      const many = fake(related({ laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: three } } }));
      const own = fake(related({ diff: `M\tsrc/core/thing.ts\nM\t${X}\n` }));
      const again = fake(related());
      again.files.set(ROWS, JSON.stringify({ at: new Date(again.now() - 3_600_000).toISOString(), file: X, cases: ['s flaky'], oldRule: false, result: 'passed' }));
      const cut = fake(related());
      cut.files.set(ROWS, '{"at":"2026-');
      expect((await go(cut)).record.outcome).toBe('failure');
      expect(cut.logs).toContainEqual(expect.objectContaining({ event: 'one-retry', file: X, result: 'earlier tries unreadable' }));
      for (const [f, why] of [[many, 'more than two cases'], [own, 'own test file'], [again, 'same case saved before']] as const) {
        expect((await go(f)).record.outcome).toBe('failure');
        expect(vitestCalls(f)).toHaveLength(LANE_PROCS);
        expect(rows(f).at(-1)).toMatchObject({ file: X, seconds: null, result: why });
      }
    });
    it('ends after 60 seconds, and notes a repeat the old rule allowed as such', async () => {
      const slow = fake(related({ rerunMs: 61_000 }));
      expect((await go(slow)).record.outcome).toBe('failure');
      expect(rows(slow)[0]).toMatchObject({ result: 'over 60 seconds' });
      const plain = fake(related({ imports: {} }));
      expect((await go(plain)).record.outcome).toBe('success');
      expect(rows(plain)[0]).toMatchObject({ oldRule: true, result: 'passed' });
    });
    it('with the repeat by name, one line after both passes: a red second pass is no save, and 60 seconds hold for both', async () => {
      const byName: NamedTest[] = [{ name: 's ok', status: 'skipped' }, { name: 's flaky', status: 'passed' }];
      const named = { namedFlakeRetry: { quarantined: [] } };
      for (const [second, ms, outcome, result, seconds] of [[SOLO_OK, 1000, 'success', 'passed', 2], [LANE, 1000, 'failure', 'failed', 2], [SOLO_OK, 40_000, 'failure', 'over 60 seconds', expect.any(Number)]] as Array<[NamedTest[], number, string, string, number]>) {
        const f = fake(related({ rerunNamed: { [X]: [byName, second] }, rerunMs: ms }));
        expect((await go(f, named)).record.outcome).toBe(outcome);
        expect(vitestCalls(f)).toHaveLength(LANE_PROCS + 2);
        expect(rows(f)).toEqual([expect.objectContaining({ file: X, oldRule: false, result, seconds })]);
      }
    });
    it('is over at the named time, and a time more than 48 hours ahead is no trial', () => {
      const now = Date.parse('2026-12-29T08:00:00Z');
      expect(oneRetryOn('2026-12-31T08:00:00Z', now)).toBe(true);
      for (const until of ['2026-12-29T08:00:00Z', '2026-12-31T08:00:01Z', 'soon', true, undefined]) expect(oneRetryOn(until, now)).toBe(false);
    });
  });

  describe('no import edge to the change (runtimeImportGraph.ts)', () => {
    /** x.test.ts imports only a test helper; the PR changed src/core/thing.ts. */
    const unlinked = (over: FakeOpts = {}): FakeOpts => related({ imports: { [X]: ['tests/helpers/h.ts'] }, ...over });

    it('control: no edge and no runtime reach is plain: one solo run clears the lane', async () => {
      const f = fake(unlinked());
      const r = rec(await runVerify(input({ isolation: iso(false) }), f.seams));
      expect(r.record.outcome).toBe('success');
      expect(vitestCalls(f)).toHaveLength(LANE_PROCS + 1);
      expect(f.logs.some((l) => l.event === 'isolation-runtime-reach' || l.event === 'import-scan-failed')).toBe(false);
    });

    for (const reason of ['built-output', 'runnable-entry', 'spawns-process', 'names-changed-file'] as const) {
      it(`a reached test helper with runtime reach (${reason}) is never plain: refused with the rule off`, async () => {
        const f = fake(unlinked({ runtimeReach: { 'tests/helpers/h.ts': reason } }));
        const r = rec(await runVerify(input({ isolation: iso(false) }), f.seams));
        expect(r.record.outcome).toBe('failure');
        expect(vitestCalls(f)).toHaveLength(LANE_PROCS);
        expect(f.logs).toContainEqual({ event: 'isolation-runtime-reach', file: X, via: 'tests/helpers/h.ts', reason });
        expect(ineligibleLog(f)).toEqual({ event: 'isolation-rerun-ineligible', files: [X] });
      });
    }

    it('runtime reach on the test file itself counts too, and main evidence still clears it with three passes', async () => {
      const f = fake(unlinked({ runtimeReach: { [X]: 'built-output' } }));
      const r = rec(await runVerify(input({ isolation: iso(true) }), f.seams));
      expect(r.record.outcome).toBe('success');
      expect(vitestCalls(f).slice(LANE_PROCS)).toHaveLength(3);
      expect(r.record.flakyRetried?.[0]).toMatchObject({ file: X, importRelated: true, soloPasses: 3 });
    });

    it('runtime reach without main evidence: refused as noMainEvidenceForTest, no re-run', async () => {
      const f = fake(unlinked({ runtimeReach: { [X]: 'spawns-process' } }));
      const r = rec(await runVerify(input({ isolation: iso(true, [{ file: X, tests: [ev('s other')] }]) }), f.seams));
      expect(r.record.outcome).toBe('failure');
      expect(vitestCalls(f)).toHaveLength(LANE_PROCS);
      expect(r.isolationRefusals?.noMainEvidenceForTestCount).toBe(1);
    });

    it('an import scan that throws refuses (import-scan-failed); it used to read as an empty, unrelated graph', async () => {
      for (const on of [false, true]) {
        const f = fake(unlinked({ importGraphThrows: [X] }));
        const r = rec(await runVerify(input({ isolation: iso(on) }), f.seams));
        expect(r.record.outcome).toBe('failure');
        expect(vitestCalls(f)).toHaveLength(LANE_PROCS);
        expect(f.logs).toContainEqual({ event: 'import-scan-failed', file: X, error: `import-scan-failed: computed import() target in ${X}` });
        expect(ineligibleLog(f)?.files).toEqual([X]);
      }
    });

    it('a runtime-reach check that throws refuses too', async () => {
      const f = fake(unlinked());
      f.seams.runtimeReach = () => { throw new Error('EACCES: tests/helpers/h.ts'); };
      const r = rec(await runVerify(input({ isolation: iso(false) }), f.seams));
      expect(r.record.outcome).toBe('failure');
      expect(vitestCalls(f)).toHaveLength(LANE_PROCS);
      expect(f.logs).toContainEqual({ event: 'import-scan-failed', file: X, error: 'EACCES: tests/helpers/h.ts' });
    });

    it('no runtime-reach seam refuses (fail closed)', async () => {
      const f = fake(unlinked());
      delete f.seams.runtimeReach;
      const r = rec(await runVerify(input({ isolation: iso(false) }), f.seams));
      expect(r.record.outcome).toBe('failure');
      expect(vitestCalls(f)).toHaveLength(LANE_PROCS);
    });
  });

  it('a failed test that is not on the list: no re-run, named in the log and in the result with its count', async () => {
    const f = fake(related());
    const r = rec(await runVerify(input({ isolation: iso(true, [{ file: X, tests: [ev('s other')] }]) }), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(vitestCalls(f)).toHaveLength(LANE_PROCS);
    expect(ineligibleLog(f)).toEqual({ event: 'isolation-rerun-ineligible', files: [X], noMainEvidence: [], noMainEvidenceForTest: [{ file: X, reason: 'noMainEvidenceForTest', test: 's flaky' }], refused: [] });
    expect(r.isolationRefusals).toEqual({
      noMainEvidence: [], noMainEvidenceCount: 0,
      noMainEvidenceForTest: [{ file: X, reason: 'noMainEvidenceForTest', test: 's flaky' }], noMainEvidenceForTestCount: 1,
      importRelatedRefused: [], importRelatedRefusedCount: 0,
    });
  });

  it('two failed tests, one on the list: no re-run; a file that is not listed at all: noMainEvidence; a cut list is marked', async () => {
    const two: NamedTest[] = [{ name: 's flaky', status: 'failed' }, { name: 's new', status: 'failed' }];
    const f1 = fake(related({ laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: two } } }));
    const r1 = rec(await runVerify(input({ isolation: iso(true, [{ file: X, tests: [ev('s flaky', { setHash: hashOf(['s flaky', 's new']) })] }]) }), f1.seams));
    expect(r1.record.outcome).toBe('failure');
    expect(vitestCalls(f1)).toHaveLength(LANE_PROCS);
    expect(r1.isolationRefusals?.noMainEvidenceForTest).toEqual([{ file: X, reason: 'noMainEvidenceForTest', test: 's new' }]);

    const f2 = fake(related());
    const r2 = rec(await runVerify(input({ isolation: iso(true, [{ file: 'tests/unit/elsewhere.test.ts', tests: [ev('s flaky')] }]) }), f2.seams));
    expect(vitestCalls(f2)).toHaveLength(LANE_PROCS);
    expect(r2.isolationRefusals).toMatchObject({ noMainEvidence: [{ file: X, reason: 'noMainEvidence' }], noMainEvidenceCount: 1, noMainEvidenceForTestCount: 0 });

    const f3 = fake(related());
    const r3 = rec(await runVerify(input({ isolation: iso(true, [{ file: X, tests: [], namesCut: true }]) }), f3.seams));
    expect(vitestCalls(f3)).toHaveLength(LANE_PROCS);
    expect(r3.isolationRefusals?.noMainEvidenceForTest).toEqual([{ file: X, reason: 'noMainEvidenceForTest', test: 's flaky', namesCut: true }]);
  });

  it('a file-level PR failure is never re-run, also when the file is listed; nor is a file with more than 20 failed tests', async () => {
    const f1 = fake(related({ laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: { tests: [], message: 'Cannot find module ./thing', status: 'failed' } } } }));
    const r1 = rec(await runVerify(input({ isolation: iso(true) }), f1.seams));
    expect(r1.record.outcome).toBe('failure');
    expect(vitestCalls(f1)).toHaveLength(LANE_PROCS);
    expect(r1.isolationRefusals?.importRelatedRefused).toEqual([{ file: X, reason: 'fileLevelFailure' }]);

    const many: NamedTest[] = Array.from({ length: 21 }, (_, i) => ({ name: `t${i}`, status: 'failed' }));
    const f2 = fake(related({ laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: many } } }));
    const r2 = rec(await runVerify(input({ isolation: iso(true, [{ file: X, tests: many.map((t) => ev(t.name, { setHash: hashOf(many.map((m) => m.name)) })) }]) }), f2.seams));
    expect(vitestCalls(f2)).toHaveLength(LANE_PROCS);
    expect(r2.isolationRefusals?.importRelatedRefused).toEqual([{ file: X, reason: 'tooManyFailedTests' }]);
  });

  it('S1: a failed name that occurs twice in the file is refused (duplicateTestName); across two shards the lane report is not trusted at all', async () => {
    const dup: NamedTest[] = [{ name: 's flaky', status: 'failed' }, { name: 's flaky', status: 'passed' }];
    const f1 = fake(related({ laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: dup } } }));
    const r1 = rec(await runVerify(input({ isolation: iso(true, [{ file: X, tests: [ev('s flaky', { setHash: hashOf(['s flaky', 's flaky']) })] }]) }), f1.seams));
    expect(r1.record.outcome).toBe('failure');
    expect(vitestCalls(f1)).toHaveLength(LANE_PROCS);
    expect(r1.isolationRefusals?.importRelatedRefused).toEqual([{ file: X, reason: 'duplicateTestName' }]);

    // The same file reported by two integration shards: no name can be borrowed across them, because nothing in that lane re-runs.
    const B = 'tests/integration/b.test.ts';
    const f2 = fake({ diff: 'M\tsrc/core/thing.ts\n', imports: { [B]: ['src/core/thing.ts'] } });
    const exec = f2.seams.exec;
    f2.seams.exec = async (c, a, o) => {
      const res = await exec(c, a, o);
      const out = a.find((x) => x.startsWith('--outputFile='))?.slice('--outputFile='.length);
      if (!out || !a.includes('vitest.integration.config.ts')) return res;
      f2.files.set(out, namedReport({ [B]: a.includes('--shard=1/2') ? [{ name: 's flaky', status: 'failed' }] : [{ name: 's flaky', status: 'passed' }] }));
      return { ...res, status: a.includes('--shard=1/2') ? 1 : 0 };
    };
    const r2 = rec(await runVerify(input({ isolation: iso(true, [{ file: B, tests: [ev('s flaky', { setHash: hashOf(['s flaky']) })] }]) }), f2.seams));
    expect(r2.record.outcome).toBe('failure');
    expect(f2.logs.some((l) => l.event === 'file-in-multiple-shards' && l.file === B)).toBe(true);
    expect(vitestCalls(f2)).toHaveLength(LANE_PROCS);
    expect(r2.record.flakyRetried).toBeUndefined();
  });

  it('S1: a file whose sequence of test names differs from the evidence is refused (testSetChanged): a new name, or two names swapped', async () => {
    for (const mainNames of [['s ok', 's flaky', 's gone'], ['s flaky', 's ok']]) {
      const f = fake(related());
      const r = rec(await runVerify(input({ isolation: iso(true, [{ file: X, tests: [ev('s flaky', { setHash: hashOf(mainNames) })] }]) }), f.seams));
      expect(r.record.outcome).toBe('failure');
      expect(vitestCalls(f)).toHaveLength(LANE_PROCS);
      expect(r.isolationRefusals?.importRelatedRefused).toEqual([{ file: X, reason: 'testSetChanged', test: 's flaky' }]);
    }
  });

  it('S3: a named failure beside a file-level error is refused (fileLevelFailure)', async () => {
    const f = fake(related({ laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: { tests: LANE, message: 'afterAll hook threw' } } } }));
    const r = rec(await runVerify(input({ isolation: iso(true) }), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(vitestCalls(f)).toHaveLength(LANE_PROCS);
    expect(r.isolationRefusals?.importRelatedRefused).toEqual([{ file: X, reason: 'fileLevelFailure' }]);
  });

  it('S4: a failed name over 300 characters, or an empty named set, is refused (namedCountMismatch): no vacuous pass', async () => {
    const long = 'n'.repeat(301);
    const cases: NamedTest[][] = [
      [{ name: 's flaky', status: 'failed' }, { name: long, status: 'failed' }], // the failed count is above the named failures
      [{ name: long, status: 'failed' }],
      [{ name: '', status: 'failed' }],
    ];
    for (const tests of cases) {
      const f = fake(related({ laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: tests } } }));
      const r = rec(await runVerify(input({ isolation: iso(true, [{ file: X, tests: [ev('s flaky', { setHash: hashOf(tests.map((t) => t.name)) })] }]) }), f.seams));
      expect(r.record.outcome).toBe('failure');
      expect(vitestCalls(f)).toHaveLength(LANE_PROCS);
      expect(r.isolationRefusals?.importRelatedRefused).toEqual([{ file: X, reason: 'namedCountMismatch' }]);
    }
  });

  it('pass then fail: a failure after two extra runs, the detail names the run, and a long message keeps its end with the cut disclosed', async () => {
    const tail = 'expected 1 to be 2 // THE END';
    const f = fake(related({ rerunNamed: { [X]: [SOLO_OK, [{ name: 's ok', status: 'passed' }, { name: 's flaky', status: 'failed', msg: 'AssertionError: ' + 'y'.repeat(5000) + tail }]] } }));
    const r = rec(await runVerify(input({ isolation: iso(true) }), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(vitestCalls(f)).toHaveLength(LANE_PROCS + 2);
    const d = r.failures!.find((x) => x.file === X)!;
    expect(d.message).toContain('lane boom'); // the lane run's message is kept
    expect(d.rerunMessage!.startsWith('solo run 2 of 3: ')).toBe(true);
    expect(d.rerunMessage).toContain('BOUNDED INPUT');
    expect(d.rerunMessage!.endsWith(tail)).toBe(true);
    expect(d.rerunMessage!.length).toBeLessThanOrEqual('solo run 2 of 3: '.length + 1000);
    expect(r.record.flakyRetried).toBeUndefined();
    expect(f.logs.filter((l) => l.event === 'isolation-rerun').map((l) => [l.run, l.outcome])).toEqual([[1, 'passed'], [2, 'failed']]);
  });

  it('a green solo run that did not pass the failed test by name is not a pass: skipped, missing, or replaced by another passing test', async () => {
    const cases: Array<[NamedTest[], RegExp]> = [
      [[{ name: 's ok', status: 'passed' }, { name: 's flaky', status: 'skipped' }], /"s flaky" was skipped/],
      [[{ name: 's ok', status: 'passed' }], /"s flaky" was missing/],
      [[{ name: 's ok', status: 'passed' }, { name: 's flaky v2', status: 'passed' }], /"s flaky" was missing/],
      [[{ name: 's ok', status: 'passed' }, { name: 's flaky', status: 'todo' }], /"s flaky" was todo/],
    ];
    for (const [solo, want] of cases) {
      const f = fake(related({ rerunNamed: { [X]: [solo] } }));
      const r = rec(await runVerify(input({ isolation: iso(true) }), f.seams));
      expect(r.record.outcome).toBe('failure');
      expect(vitestCalls(f)).toHaveLength(LANE_PROCS + 1); // the first run that does not pass ends the sequence
      expect(f.logs.find((l) => l.event === 'isolation-rerun')).toMatchObject({ outcome: 'failed-test-not-passed', run: 1, of: 3 });
      expect(r.failures!.find((x) => x.file === X)!.rerunMessage).toMatch(/^solo run 1 of 3: failed-test-not-passed: /);
      expect(r.failures!.find((x) => x.file === X)!.rerunMessage).toMatch(want);
    }
  });

  it('three runs that do not fit the lane deadline: failed with its own outcome, not read as a test failure', async () => {
    const MINUTE = 60_000;
    // Each solo run takes just over one third of the configured unit deadline, so the third is killed.
    const rerunMs = Math.floor(LOCAL_VERIFY_DEADLINES.lanes.unit / 3) + MINUTE;
    const f = fake(related({ rerunMs }));
    const r = rec(await runVerify(input({ isolation: iso(true) }), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(f.logs.filter((l) => l.event === 'isolation-rerun').map((l) => [l.run, l.outcome])).toEqual([[1, 'passed'], [2, 'passed'], [3, 'deadline']]);
    expect(r.failures!.find((x) => x.file === X)!.rerunMessage).toBe('solo run 3 of 3: not finished inside the lane deadline');
    expect(r.record.flakyRetried).toBeUndefined();
    // Each run computed its own deadline from what was left of the lane.
    const solo = vitestCalls(f).slice(LANE_PROCS);
    expect(solo).toHaveLength(3);
    expect(solo[0].deadlineMs).toBeGreaterThan(solo[1].deadlineMs);
    expect(solo[1].deadlineMs).toBeGreaterThan(solo[2].deadlineMs);
    expect(solo[2].deadlineMs).toBeLessThan(LOCAL_VERIFY_DEADLINES.lanes.unit - 2 * rerunMs);

    // The lane deadline passes after the first run: the second cannot start, and that is a deadline too.
    const g = fake(related());
    const exec = g.seams.exec;
    g.seams.exec = async (c, a, o) => {
      const res = await exec(c, a, o);
      if (a.some((x) => x.includes('-rerun-0-1.json'))) await g.seams.sleep(LOCAL_VERIFY_DEADLINES.lanes.unit);
      return res;
    };
    const r2 = rec(await runVerify(input({ isolation: iso(true) }), g.seams));
    expect(g.logs.filter((l) => l.event === 'isolation-rerun').map((l) => [l.run, l.outcome])).toEqual([[1, 'passed'], [2, 'deadline']]);
    expect(vitestCalls(g)).toHaveLength(LANE_PROCS + 1);
    expect(r2.failures!.find((x) => x.file === X)!.rerunMessage).toBe('solo run 2 of 3: not finished inside the lane deadline');
  });

  it('an unhandled error in a solo run, or a stop from another lane, is a failure', async () => {
    const f = fake(related({ rerunUnhandled: 1 }));
    const r = rec(await runVerify(input({ isolation: iso(true) }), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(vitestCalls(f)).toHaveLength(LANE_PROCS + 1);
    expect(f.logs.find((l) => l.event === 'isolation-rerun')).toMatchObject({ outcome: 'failed', run: 1 });

    const g = fake(related({ rerunHang: [X], laneStatuses: { integration: ['failed'] }, rerun: { 'tests/integration/b.test.ts': ['failed'] } }));
    const r2 = rec(await runVerify(input({ isolation: iso(true), failFast: true }), g.seams));
    expect(r2.record.outcome).toBe('failure');
    expect(r2.record.flakyRetried?.some((x) => x.file === X) ?? false).toBe(false);
    // The stop is what ended it: one solo run of x was started, it was recorded as stopped (not failed, not passed),
    // and runs 2 and 3 never started. Without the stop the hanging run would never return.
    expect(vitestCalls(g).filter((c) => c.args.at(-1) === X)).toHaveLength(1);
    expect(g.logs.filter((l) => l.event === 'isolation-rerun' && l.file === X)).toEqual([{ event: 'isolation-rerun', lane: 'unit', file: X, outcome: 'stopped', importRelated: true, run: 1, of: 3, detailOnly: false }]);
    expect(r2.failures!.find((x) => x.file === X)!.rerunMessage).toBe('isolation re-run stopped: another lane had already failed');
    expect(g.logs.some((l) => l.event === 'lanes-stop' && l.after === 'integration')).toBe(true);
  });

  it('a solo pass also needs the same skipped count as the lane run: tests skipped behind a nested hook that failed under load, and run alone, are not a pass (skipped-count-changed)', async () => {
    // Lane run: the listed flake failed, and a nested beforeAll failed too, which vitest reports as its tests SKIPPED.
    const lane: NamedTest[] = [{ name: 's ok', status: 'passed' }, { name: 's flaky', status: 'failed', msg: 'AssertionError: lane boom' }, { name: 'inner one', status: 'skipped' }, { name: 'inner two', status: 'skipped' }];
    const names = lane.map((t) => t.name);
    const listed = [{ file: X, tests: [ev('s flaky', { setHash: hashOf(names) })] }];
    // Alone, the hook passes: its tests run and pass, nothing is skipped.
    const allRan: NamedTest[] = names.map((name) => ({ name, status: 'passed' }));
    const f = fake(related({ laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: lane } }, rerunNamed: { [X]: [allRan] } }));
    const r = rec(await runVerify(input({ isolation: iso(true, listed) }), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(vitestCalls(f)).toHaveLength(LANE_PROCS + 1); // the first run that is not a pass ends the sequence
    expect(f.logs.filter((l) => l.event === 'isolation-rerun')).toEqual([{ event: 'isolation-rerun', lane: 'unit', file: X, outcome: 'skipped-count-changed', importRelated: true, run: 1, of: 3, detailOnly: false, seconds: 1 }]);
    expect(r.failures!.find((x) => x.file === X)!.rerunMessage).toBe('solo run 1 of 3: skipped-count-changed: 2 skipped in the lane run, 0 in the solo run');
    expect(r.record.flakyRetried).toBeUndefined();

    // The same skipped count in every solo run, and the failed test passed by name: cleared as before.
    const same: NamedTest[] = [{ name: 's ok', status: 'passed' }, { name: 's flaky', status: 'passed' }, { name: 'inner one', status: 'skipped' }, { name: 'inner two', status: 'skipped' }];
    const g = fake(related({ laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: lane } }, rerunNamed: { [X]: [same] } }));
    const r2 = rec(await runVerify(input({ isolation: iso(true, listed) }), g.seams));
    expect(r2.record.outcome).toBe('success');
    expect(vitestCalls(g)).toHaveLength(LANE_PROCS + 3);
    expect(r2.record.flakyRetried![0]).toMatchObject({ file: X, importRelated: true, soloPasses: 3, soloPassedByName: ['s flaky'] });

    // A count that changes on a later run ends the sequence there; more skipped alone than in the lane is a change too.
    const more: NamedTest[] = [{ name: 's ok', status: 'skipped' }, { name: 's flaky', status: 'passed' }, { name: 'inner one', status: 'skipped' }, { name: 'inner two', status: 'skipped' }];
    const h = fake(related({ laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: lane } }, rerunNamed: { [X]: [same, more] } }));
    const r3 = rec(await runVerify(input({ isolation: iso(true, listed) }), h.seams));
    expect(r3.record.outcome).toBe('failure');
    expect(h.logs.filter((l) => l.event === 'isolation-rerun').map((l) => [l.run, l.outcome])).toEqual([[1, 'passed'], [2, 'skipped-count-changed']]);
    expect(r3.failures!.find((x) => x.file === X)!.rerunMessage).toBe('solo run 2 of 3: skipped-count-changed: 2 skipped in the lane run, 3 in the solo run');
  });

  it('the skipped-count rule is for import-related files only: a plain file and a main verify keep the one-pass rule whatever was skipped', async () => {
    const lane: NamedTest[] = [{ name: 's ok', status: 'passed' }, { name: 's flaky', status: 'failed' }, { name: 'inner one', status: 'skipped' }];
    const allRan: NamedTest[] = lane.map((t) => ({ name: t.name, status: 'passed' }));
    const plain = fake(related({ imports: {}, laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: lane } }, rerunNamed: { [X]: [allRan] } }));
    expect(rec(await runVerify(input({ isolation: iso(true) }), plain.seams)).record.outcome).toBe('success');
    const main = fake({ laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: lane } }, rerunNamed: { [X]: [allRan] } });
    expect(rec(await runVerify(input({ kind: 'main', pr: 0, baseSha: HEAD, isolation: undefined }), main.seams)).record.outcome).toBe('success');
  });

  it('the whole failure message goes to the run log per named test, bounded with its disclosure', async () => {
    const f = fake(related({ laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: [{ name: 's ok', status: 'passed' }, { name: 's flaky', status: 'failed', msg: 'Error: head\n' + 'z'.repeat(20_000) + '\nTHE END' }] } } }));
    const r = rec(await runVerify(input({ isolation: iso(true) }), f.seams));
    expect(r.record.outcome).toBe('success');
    const full = f.logs.filter((l) => l.event === 'failure-full');
    expect(full).toHaveLength(1);
    expect((full[0].message as string).length).toBeLessThanOrEqual(8000);
    expect(full[0].message).toContain('BOUNDED INPUT');
    expect((full[0].message as string).endsWith('THE END')).toBe(true);
    expect(r.record.flakyRetried![0].evidence![0].prLine).toBe('Error: head');
  });

  it('detail-only pin: after a final failure in the lane, the next eligible file gets exactly one solo run, clears nothing and is never recorded', async () => {
    const more = (lane: string) => Object.fromEntries([1, 2].map((k) => [`tests/${lane}/more${k}.test.ts`, [{ name: `more${k}`, status: 'failed' as const }]]));
    const f = fake(related({
      laneNamed: {
        unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: LANE, [Y]: LANE },
        integration: { 'tests/integration/b.test.ts': [{ name: 'b', status: 'passed' }], 'tests/integration/m.test.ts': [{ name: 'm', status: 'failed' }], 'tests/integration/n.test.ts': [{ name: 'n', status: 'failed' }], 'tests/integration/o.test.ts': [{ name: 'o', status: 'failed' }], ...more('integration') },
        e2e: { 'tests/e2e/c.test.ts': [{ name: 'c', status: 'passed' }], 'tests/e2e/p.test.ts': [{ name: 'p', status: 'failed' }], 'tests/e2e/q.test.ts': [{ name: 'q', status: 'failed' }], 'tests/e2e/s.test.ts': [{ name: 's', status: 'failed' }], ...more('e2e') },
      },
      rerunNamed: { [X]: [[{ name: 's ok', status: 'passed' }, { name: 's flaky', status: 'failed', msg: 'AssertionError: again' }]], [Y]: [SOLO_OK] },
    }));
    const r = rec(await runVerify(input({ isolation: iso(true, [{ file: X, tests: [ev('s flaky')] }, { file: Y, tests: [ev('s flaky')] }]) }), f.seams));
    expect(r.record.outcome).toBe('failure');
    const solo = vitestCalls(f).slice(LANE_PROCS);
    expect(solo.map((c) => c.args.at(-1)).filter((file) => file === X || file === Y)).toEqual([X, Y]); // one run each: x failed its first, y is detail only
    // Neither unit file is recorded (with a budget of 10 another lane's files may now be).
    expect((r.record.flakyRetried ?? []).filter((x) => x.file === X || x.file === Y)).toEqual([]);
    const y = r.failures!.find((x) => x.file === Y)!;
    expect(y.rerunMessage).toBe('solo run 1 of 1 (detail only, the lane had already failed): passed');
    expect(y.failed).toBe(1); // still failed, with the lane run's counts
    expect(r.reasons).toContain(`file-failed:${Y}:1`);
    // seconds reads the shared fake clock, which the other lanes' re-runs (now inside the budget of 10) also move.
    expect(f.logs.filter((l) => l.event === 'isolation-rerun' && l.file === Y)).toEqual([{ event: 'isolation-rerun', lane: 'unit', file: Y, outcome: 'passed', importRelated: true, run: 1, of: 1, detailOnly: true, seconds: expect.any(Number) }]);
    // Neither unit file writes a full failure (another lane's files, now inside the budget of 10, may).
    expect(f.logs.some((l) => l.event === 'failure-full' && (l.file === X || l.file === Y))).toBe(false);
    // It counted against the budget of 10 files: after unit's 2, the other two lanes' 5 + 5 no longer both fit.
    expect(f.logs.some((l) => l.event === 'isolation-rerun-skipped' && (l.lane === 'integration' || l.lane === 'e2e') && l.reason === 'rerun-budget-spent')).toBe(true);
  });

  it('a detail-only run that fails says so, bounded', async () => {
    const bad: NamedTest[] = [{ name: 's ok', status: 'passed' }, { name: 's flaky', status: 'failed', msg: 'AssertionError: again' }];
    const f = fake(related({ laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: LANE, [Y]: LANE } }, rerunNamed: { [X]: [bad], [Y]: [bad] } }));
    const r = rec(await runVerify(input({ isolation: iso(true, [{ file: X, tests: [ev('s flaky')] }, { file: Y, tests: [ev('s flaky')] }]) }), f.seams));
    expect(r.failures!.find((x) => x.file === Y)!.rerunMessage).toBe('solo run 1 of 1 (detail only, the lane had already failed): s flaky: AssertionError: again');
  });

  it('a plain file after a final failure is still re-run and recorded as flaky (unchanged)', async () => {
    const f = fake(related({
      imports: { [X]: ['src/core/thing.ts'] }, // y imports nothing the PR changed
      laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: LANE, [Y]: LANE } },
      rerunNamed: { [X]: [[{ name: 's ok', status: 'passed' }, { name: 's flaky', status: 'failed' }]], [Y]: [SOLO_OK] },
    }));
    const r = rec(await runVerify(input({ isolation: iso(true) }), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(r.record.flakyRetried).toEqual([{ file: Y, lane: 'unit', firstMessage: expect.any(String), failedTests: ['s flaky'], failedTestsTotal: 1, soloPassedByName: ['s flaky'], testSetHash: HASH }]);
    expect(f.logs.filter((l) => l.event === 'isolation-rerun' && l.file === Y)).toEqual([{ event: 'isolation-rerun', lane: 'unit', file: Y, outcome: 'passed' }]);
  });

  it('an edited file, no green main, and a flaky-on-main file that imports a changed file without named evidence get no re-run with either switch value', async () => {
    for (const on of [false, true]) {
      const edited = fake(related({ diff: `M\t${X}\n` }));
      expect(rec(await runVerify(input({ isolation: iso(on) }), edited.seams)).record.outcome).toBe('failure');
      expect(vitestCalls(edited)).toHaveLength(LANE_PROCS);

      const noGreen = fake(related());
      expect(rec(await runVerify(input({ isolation: { ...iso(on), allowed: false } }), noGreen.seams)).record.outcome).toBe('failure');
      expect(vitestCalls(noGreen)).toHaveLength(LANE_PROCS);

      const notClean = fake(related());
      expect(rec(await runVerify(input({ isolation: { ...iso(on, []), notCleanOnGreenMain: [X] } }), notClean.seams)).record.outcome).toBe('failure');
      expect(vitestCalls(notClean)).toHaveLength(LANE_PROCS); // notCleanOnGreenMain is not evidence for an import-related file
      expect(notClean.logs.some((l) => l.event === 'isolation-rerun-flaky-on-main')).toBe(true);

      // No import relation: the plain rule, one pass.
      const plain = fake(related({ imports: {} }));
      const r = rec(await runVerify(input({ isolation: { ...iso(on, []), notCleanOnGreenMain: [X] } }), plain.seams));
      expect(r.record.outcome).toBe('success');
      expect(vitestCalls(plain)).toHaveLength(LANE_PROCS + 1);
      expect(r.record.flakyRetried![0].importRelated).toBeUndefined();
    }
  });

  it('an import scan that throws refuses the re-run (it used to leave the file plain)', async () => {
    const f = fake(related());
    f.seams.importGraph = () => { throw new Error('scan failed'); };
    const r = rec(await runVerify(input({ isolation: iso(true) }), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(vitestCalls(f)).toHaveLength(LANE_PROCS);
    expect(f.logs).toContainEqual({ event: 'import-scan-failed', file: X, error: 'scan failed' });
  });

  it('collection: a main solo pass records only the names that failed in the lane and passed by name, with their lines for the service', async () => {
    const lane: NamedTest[] = [{ name: 's ok', status: 'passed' }, { name: 's flaky', status: 'failed', msg: 'Error: mac-desktop-host-timeout\n  at y' }, { name: 's other', status: 'failed', msg: 'AssertionError: nope' }];
    const f = fake({ laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: lane } }, rerunNamed: { [X]: [[{ name: 's ok', status: 'passed' }, { name: 's flaky', status: 'passed' }, { name: 's other', status: 'skipped' }]] } });
    const r = rec(await runVerify(input({ kind: 'main', pr: 0, baseSha: HEAD, isolation: undefined }), f.seams));
    expect(r.record.outcome).toBe('success'); // what main accepts is unchanged: the file passed alone, once
    expect(vitestCalls(f)).toHaveLength(LANE_PROCS + 1);
    expect(r.record.flakyRetried).toEqual([{
      file: X, lane: 'unit', firstMessage: expect.any(String),
      failedTests: ['s flaky', 's other'], failedTestsTotal: 2, soloPassedByName: ['s flaky'], testSetHash: hashOf(['s ok', 's flaky', 's other']),
    }]);
    expect(r.flakyTestLines).toEqual({ [X]: [{ test: 's flaky', line: 'Error: mac-desktop-host-timeout' }, { test: 's other', line: 'AssertionError: nope' }] });
    expect(f.logs.filter((l) => l.event === 'failure-full').map((l) => l.test)).toEqual(['s flaky', 's other']);
  });

  it('collection: a main solo pass with the failed test skipped still clears main and records no name; a duplicated name needs as many passes as failures', async () => {
    const f = fake({ laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: LANE } }, rerunNamed: { [X]: [[{ name: 's ok', status: 'passed' }, { name: 's flaky', status: 'skipped' }]] } });
    const r = rec(await runVerify(input({ kind: 'main', pr: 0, baseSha: HEAD, isolation: undefined }), f.seams));
    expect(r.record.outcome).toBe('success');
    expect(r.record.flakyRetried![0]).toMatchObject({ failedTests: ['s flaky'], soloPassedByName: [] });

    const twice: NamedTest[] = [{ name: 'd', status: 'failed' }, { name: 'd', status: 'failed' }];
    const once = fake({ laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: twice } }, rerunNamed: { [X]: [[{ name: 'd', status: 'passed' }, { name: 'e', status: 'passed' }]] } });
    expect(rec(await runVerify(input({ kind: 'main', pr: 0, baseSha: HEAD, isolation: undefined }), once.seams)).record.flakyRetried![0]).toMatchObject({ failedTests: ['d', 'd'], failedTestsTotal: 2, soloPassedByName: [] });
    const both = fake({ laneNamed: { unit: { [A]: [{ name: 'a', status: 'passed' }], [X]: twice } }, rerunNamed: { [X]: [[{ name: 'd', status: 'passed' }, { name: 'd', status: 'passed' }]] } });
    expect(rec(await runVerify(input({ kind: 'main', pr: 0, baseSha: HEAD, isolation: undefined }), both.seams)).record.flakyRetried![0]).toMatchObject({ soloPassedByName: ['d', 'd'] });
  });
});

describe('runVerify — fail-fast across lanes (PR verifies)', () => {
  const vitestCalls = (f: ReturnType<typeof fake>) => f.execCalls.filter((c) => c.command.endsWith('vitest'));
  it('a lane that fails for real stops the lanes still running; the first reason is the real failure', async () => {
    const f = fake({ laneStatuses: { unit: ['failed'] }, rerun: { 'tests/unit/a.test.ts': ['failed'] }, hang: ['integration', 'e2e'] });
    const r = await runVerify(input({ failFast: true }), f.seams);
    expect(r.kind).toBe('record');
    if (r.kind !== 'record') return;
    expect(r.record.outcome).toBe('failure');
    expect(r.reasons[0]).toMatch(/^lane-failed:unit/);
    expect(r.reasons).toContain('lane-stopped-early:integration');
    expect(r.reasons).toContain('lane-stopped-early:e2e');
    expect(r.reasons.some((x) => x.startsWith('file-not-run:'))).toBe(false);
    expect(f.logs.some((l) => l.event === 'lanes-stop' && l.after === 'unit')).toBe(true);
  });
  it('a flake cleared by its isolation re-run does not stop the other lanes', async () => {
    const f = fake({ laneStatuses: { integration: ['passed', 'failed'] } });
    const r = await runVerify(input({ failFast: true }), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    expect(f.logs.some((l) => l.event === 'lanes-stop')).toBe(false);
  });
  it('without failFast a real failure stops nothing: every lane runs to the end', async () => {
    const f = fake({ laneStatuses: { unit: ['failed'] }, rerun: { 'tests/unit/a.test.ts': ['failed'] } });
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(r.kind === 'record' && r.reasons.some((x) => x.startsWith('lane-stopped-early'))).toBe(false);
    expect(f.logs.some((l) => l.event === 'lanes-stop')).toBe(false);
    expect(vitestCalls(f).length).toBeGreaterThanOrEqual(4);
  });
  it('a lane with a clean report and a null exit (killed by a signal) is not a failure, so nothing stops', async () => {
    const f = fake({ laneExit: { unit: null } });
    const r = await runVerify(input({ failFast: true }), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    expect(f.logs.some((l) => l.event === 'lanes-stop')).toBe(false);
  });
  it('an isolation re-run still running when another lane fails is stopped and counts as failing', async () => {
    const f = fake({
      laneStatuses: { unit: ['failed'], integration: ['passed', 'failed'] },
      rerun: { 'tests/unit/a.test.ts': ['failed'] },
      rerunHang: ['tests/integration/b.test.ts'],
      diff: 'M\tsrc/index.ts\n',
      imports: { 'tests/unit/a.test.ts': ['src/other.ts'] },
      hang: ['e2e'],
    });
    const r = await runVerify(input({ failFast: true }), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(f.logs.some((l) => l.event === 'isolation-rerun' && l.outcome === 'stopped')).toBe(true);
  });
  it('a main verify never stops lanes early for a failure, even with failFast set', async () => {
    const f = fake({ laneStatuses: { unit: ['failed'] }, rerun: { 'tests/unit/a.test.ts': ['failed'] } });
    const r = await runVerify(input({ kind: 'main', pr: 0, baseSha: HEAD, isolation: undefined, failFast: true }), f.seams);
    expect(r.kind === 'record' && r.reasons.some((x) => x.startsWith('lane-stopped-early'))).toBe(false);
    expect(f.logs.some((l) => l.event === 'lanes-stop')).toBe(false);
  });
});

describe('runVerify — a lane deadline (brainstorm 2026-11-12 E2)', () => {
  it('allows a 59-minute integration run within the fixed one-hour limit', async () => {
    expect(LOCAL_VERIFY_DEADLINES.lanes.integration).toBe(60 * MIN);
    const f = fake({ durations: { integration: 59 * MIN } });
    const r = await runVerify(input({ laneShards: { integration: 1, e2e: 1 } }), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
  });
  it('stops the sibling lanes at once, with or without failFast, and the run is a deadline error', async () => {
    for (const failFast of [false, true]) {
      const f = fake({ durations: { integration: LOCAL_VERIFY_DEADLINES.lanes.integration + 1 }, hang: ['e2e'] });
      const r = await runVerify(input({ failFast, laneShards: { integration: 1, e2e: 1 } }), f.seams);
      expect(r.kind === 'record' && r.record.outcome).toBe('error');
      expect(r.kind === 'record' && r.record.errorStep).toBe('deadline:integration');
      expect(f.logs.some((l) => l.event === 'lanes-stop' && l.reason === 'deadline' && l.after === 'integration')).toBe(true);
      expect(f.logs.some((l) => l.event === 'lane-stopped-early' && l.lane === 'e2e')).toBe(true);
    }
  });
  it('names the test files still running at the kill, from the reporter\'s progress file', async () => {
    const f = fake({ durations: { integration: LOCAL_VERIFY_DEADLINES.lanes.integration + 1 } });
    const exec = f.seams.exec;
    f.seams.exec = async (c, a, o) => {
      const progress = o.env.LOCAL_VERIFY_PROGRESS_FILE;
      if (progress && a.some((x) => x.includes('integration'))) {
        f.files.set(progress, JSON.stringify({ v: 1, writtenAt: 0, finishedFiles: 41, running: [
          { file: path.join(P.runDir, 'tests/integration/slow.test.ts'), startedAt: f.now() },
        ] }));
      }
      return exec(c, a, o);
    };
    const r = await runVerify(input({ laneShards: { integration: 1, e2e: 1 } }), f.seams);
    expect(r.kind === 'record' && r.record.errorStep).toBe('deadline:integration');
    const ev = f.logs.find((l) => l.event === 'deadline-in-flight');
    expect(ev).toMatchObject({ step: 'integration', finishedFiles: 41 });
    expect((ev as { running: Array<{ file: string }> }).running[0].file).toBe('tests/integration/slow.test.ts');
    expect(r.kind === 'record' && r.reasons[0]).toMatch(/still running: tests\/integration\/slow\.test\.ts \(\d+s\)/);
  });
  it.each([
    ['still finishing files', 75, 0, 'success', undefined],
    ['quiet for ten minutes', 75, 10, 'error', 'deadline:unit'],
    ['still finishing files at the end of the whole run', 500, 0, 'error', 'deadline:unit'],
  ] as const)('a lane past its limit is stopped when it hangs, not when it is slow: %s', async (_n, minutes, quietMin, outcome, errorStep) => {
    const f = fake({ durations: { unit: minutes * MIN } });
    const read = f.seams.fs.readFile;
    const body = () => JSON.stringify({ v: 1, writtenAt: f.now() - quietMin * MIN, finishedFiles: 41, running: [] });
    f.seams.fs.readFile = (p) => (p.endsWith('unit.progress.json') ? body() : read(p));
    const size = f.seams.fs.size!;
    f.seams.fs.size = (p) => (p.endsWith('unit.progress.json') ? body().length : size(p));
    const r = await runVerify(input({ laneShards: { integration: 1, e2e: 1 } }), f.seams);
    expect(r.kind === 'record' && r.record).toMatchObject({ outcome, ...(errorStep ? { errorStep } : {}) });
    const longer = f.logs.filter((l) => l.event === 'deadline-extended');
    if (quietMin) expect(longer).toEqual([]);
    else expect(longer.length).toBeGreaterThan(1);
    // However long it moves, the run's own total ends it.
    expect(longer.reduce((n, l) => n + (l.moreMs as number), 0)).toBeLessThanOrEqual(LOCAL_VERIFY_DEADLINES.totalActiveMs - LOCAL_VERIFY_DEADLINES.lanes.unit);
  });
  it('the real process goes on for as long as it is given more time, and is stopped at the first no', async () => {
    const start = (answers: number[]) => realExec(process.execPath, ['-e', 'setTimeout(() => {}, 1500)'], { cwd: process.cwd(), env: process.env, deadlineMs: 50, moreTimeMs: () => answers.shift() ?? 0 });
    expect(await start([50, 20_000])).toMatchObject({ status: 0, deadlineKilled: false });
    expect(await start([50])).toMatchObject({ status: null, deadlineKilled: true });
  });
  it('an oversized progress file is ignored (unknown)', async () => {
    const f = fake({ durations: { integration: LOCAL_VERIFY_DEADLINES.lanes.integration + 1 } });
    const exec = f.seams.exec;
    f.seams.exec = async (c, a, o) => {
      const progress = o.env.LOCAL_VERIFY_PROGRESS_FILE;
      if (progress && a.some((x) => x.includes('integration'))) f.files.set(progress, ' '.repeat(70 * 1024));
      return exec(c, a, o);
    };
    await runVerify(input({ laneShards: { integration: 1, e2e: 1 } }), f.seams);
    expect(f.logs.find((l) => l.event === 'deadline-in-flight')).toMatchObject({ unknown: true });
  });
  it('an unreadable progress file is recorded as unknown, never as nothing running', async () => {
    const f = fake({ durations: { integration: LOCAL_VERIFY_DEADLINES.lanes.integration + 1 } });
    const r = await runVerify(input({ laneShards: { integration: 1, e2e: 1 } }), f.seams);
    expect(r.kind === 'record' && r.record.errorStep).toBe('deadline:integration');
    expect(f.logs.find((l) => l.event === 'deadline-in-flight')).toMatchObject({ unknown: true });
  });
});

describe('runVerify — lanes killed by a signal the runner did not send (Studio reboot 2026-12-11)', () => {
  type Lane = 'unit' | 'integration' | 'e2e';
  /** The lane of a lane process or of an isolation re-run; null for any other command. */
  const laneOf = (c: string, a: string[]): Lane | null => {
    if (!c.endsWith('vitest') || a.includes('vitest.push.config.ts') || !a.some((x) => x.startsWith('--outputFile='))) return null;
    const cfg = a[a.indexOf('--config') + 1];
    return cfg === 'vitest.config.ts' ? 'unit' : cfg.includes('integration') ? 'integration' : 'e2e';
  };
  const reportOf = (a: string[]) => a.find((x) => x.startsWith('--outputFile='))!.slice('--outputFile='.length);
  /** The shard number of a lane process (0: not sharded). */
  const shardNo = (a: string[]) => { const s = a.find((x) => x.startsWith('--shard=')); return s ? Number(s.slice('--shard='.length).split('/')[0]) : 0; };
  /**
   * KILL(sig) of the design matrix: the machine takes these processes down. No report, no exit
   * code, a signal. A process the runner stopped itself (deadline, fail-fast) is left as it was.
   */
  const killWhere = (f: ReturnType<typeof fake>, pick: (lane: Lane, a: string[]) => boolean, signal: string | ((lane: Lane) => string) = 'SIGTERM') => {
    const exec = f.seams.exec;
    f.seams.exec = async (c, a, o) => {
      const res = await exec(c, a, o);
      const lane = laneOf(c, a);
      if (!lane || !pick(lane, a) || res.aborted || res.deadlineKilled) return res;
      f.files.delete(reportOf(a));
      return { ...res, status: null, signal: typeof signal === 'string' ? signal : signal(lane) };
    };
  };
  const killLanes = (f: ReturnType<typeof fake>, lanes: Lane[], signal: string | ((lane: Lane) => string) = 'SIGTERM') => killWhere(f, (lane) => lanes.includes(lane), signal);
  /** Change what these processes return after they ran (their report stays unless `drop`). */
  const alter = (f: ReturnType<typeof fake>, pick: (lane: Lane, a: string[]) => boolean, over: Partial<ExecResult>, drop = false) => {
    const exec = f.seams.exec;
    f.seams.exec = async (c, a, o) => {
      const res = await exec(c, a, o);
      const lane = laneOf(c, a);
      if (!lane || !pick(lane, a)) return res;
      if (drop) f.files.delete(reportOf(a));
      return { ...res, ...over };
    };
  };
  const main = (over: Partial<VerifyRunInput> = {}) => input({ kind: 'main', pr: 0, baseSha: HEAD, isolation: undefined, ...over });
  const ALL: Lane[] = ['unit', 'integration', 'e2e'];
  const rec = (r: VerifyRunResult) => { if (r.kind !== 'record') throw new Error(`not a record: ${r.kind}`); return r; };
  const killedRows = (f: ReturnType<typeof fake>) => f.logs.filter((l) => l.event === 'lane-killed-by-signal');

  // ── A. OS signals at reboot ──
  it('A1/A8: every lane killed by SIGTERM in a main verify: an error to re-run, never a red; the log names the signal', async () => {
    const f = fake();
    killLanes(f, ALL);
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record).toMatchObject({ outcome: 'error', errorStep: 'lanes-killed-by-signal' });
    expect(r.reasons).toHaveLength(1);
    for (const lane of ALL) expect(r.reasons[0]).toContain(`lane-killed-by-signal:${lane}:SIGTERM`);
    expect(r.reasons[0]).not.toContain('lane-report-missing');
    expect(r.reasons[0]).not.toContain('file-not-run');
    expect(killedRows(f).map((l) => l.lane).sort()).toEqual([...ALL].sort());
    // A8: each killed lane process's step row carries the signal; one row names the killed lanes.
    const killedSteps = f.logs.filter((l) => l.event === 'step' && l.status === null);
    expect(killedSteps).toHaveLength(LANE_PROCS);
    for (const s of killedSteps) expect(s.signal).toBe('SIGTERM');
    for (const s of f.logs.filter((l) => l.event === 'step' && l.status !== null)) expect('signal' in s).toBe(false);
    const rows = f.logs.filter((l) => l.event === 'lanes-killed-by-signal');
    expect(rows).toHaveLength(1);
    expect([...(rows[0].lanes as string[])].sort()).toEqual(['e2e:SIGTERM', 'integration:SIGTERM', 'unit:SIGTERM']);
  });
  it('A2/D3: the same for a pull request verify with fail-fast, every lane killed by SIGKILL', async () => {
    const f = fake();
    killLanes(f, ALL, 'SIGKILL');
    const r = rec(await runVerify(input({ failFast: true }), f.seams));
    expect(r.record).toMatchObject({ outcome: 'error', errorStep: 'lanes-killed-by-signal' });
    expect(r.reasons[0]).toContain(':SIGKILL');
  });
  it('A3: stop signals mixed per lane (SIGTERM, SIGKILL, SIGHUP): still the error', async () => {
    const f = fake();
    killLanes(f, ALL, (lane) => ({ unit: 'SIGTERM', integration: 'SIGKILL', e2e: 'SIGHUP' })[lane]);
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record).toMatchObject({ outcome: 'error', errorStep: 'lanes-killed-by-signal' });
    expect(r.reasons[0]).toContain('lane-killed-by-signal:e2e:SIGHUP');
  });
  it.each(['SIGINT', 'SIGQUIT'])('A3: %s is a stop signal too', async (sig) => {
    const f = fake();
    killLanes(f, ALL, sig);
    expect(rec(await runVerify(main(), f.seams)).record).toMatchObject({ outcome: 'error', errorStep: 'lanes-killed-by-signal' });
  });
  it('A4: one lane killed late while the others passed: still the error', async () => {
    const f = fake();
    killLanes(f, ['e2e']);
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record).toMatchObject({ outcome: 'error', errorStep: 'lanes-killed-by-signal' });
    expect(killedRows(f).map((l) => l.lane)).toEqual(['e2e']);
  });
  it('A5: a lane killed after writing a clean report is still not a failure (unchanged)', async () => {
    const f = fake({ laneExit: { unit: null } });
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record.outcome).toBe('success');
    expect(killedRows(f)).toEqual([]);
  });
  it.each(['SIGSEGV', 'SIGABRT', 'SIGBUS'])('A6 (G1): a crash signal (%s) on every lane stays a failure: the change under test can cause it', async (sig) => {
    const f = fake();
    killLanes(f, ALL, sig);
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(r.record.errorStep).toBeUndefined();
    expect(r.reasons[0]).toBe('lane-report-missing:unit');
    expect(r.reasons).toContain('file-not-run:tests/unit/a.test.ts');
    expect(killedRows(f)).toEqual([]);
  });
  it('A7: no exit code and no signal (a process that could not start) stays a failure', async () => {
    const f = fake();
    alter(f, () => true, { status: null, signal: null }, true);
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(r.reasons).toContain('lane-report-missing:unit');
    expect(killedRows(f)).toEqual([]);
  });
  it('a lane that exits with a code and no report is missing, not killed: a failure', async () => {
    const f = fake();
    alter(f, (lane) => lane === 'unit', { status: 1, signal: null }, true);
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(r.reasons).toContain('lane-report-missing:unit');
  });

  // ── B. Reported reds stay red ──
  it('B1: a genuine red (a reported failed file) alongside killed lanes: a failure, and the first reason is the real one', async () => {
    const f = fake({ laneStatuses: { e2e: ['failed'] }, rerun: { 'tests/e2e/c.test.ts': ['failed'] } });
    killLanes(f, ['unit', 'integration']);
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(r.record.errorStep).toBeUndefined();
    expect(r.reasons[0]).toMatch(/^lane-failed:e2e/);
    expect(r.reasons).toContain('file-failed:tests/e2e/c.test.ts:1');
    expect(r.reasons).toContain('lane-killed-by-signal:unit:SIGTERM');
  });
  it('B2: a lane that reported clean but exited 1 (an unhandled error) alongside killed lanes: a failure', async () => {
    const f = fake({ unhandled: { unit: 1 }, laneExit: { unit: 1 } });
    killLanes(f, ['integration', 'e2e']);
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(r.record.errorStep).toBeUndefined();
    expect(r.reasons.some((x) => x.startsWith('lane-exit-nonzero:unit'))).toBe(true);
  });
  it('B3 (G2): a shard that reported a failed file beside killed sibling shards: the lane is not killed: a failure', async () => {
    const f = fake({ laneStatuses: { integration: ['failed'] } });
    killWhere(f, (lane, a) => lane === 'integration' && shardNo(a) > 1);
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(r.record.errorStep).toBeUndefined();
    expect(r.reasons).toContain('lane-report-missing:integration');
    expect(killedRows(f)).toEqual([]);
  });
  it('B4 (G2): a shard with a clean report but exit 1 beside killed sibling shards: a failure', async () => {
    const f = fake();
    alter(f, (lane, a) => lane === 'integration' && shardNo(a) === 1, { status: 1 });
    killWhere(f, (lane, a) => lane === 'integration' && shardNo(a) > 1);
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(r.reasons).toContain('lane-report-missing:integration');
    expect(killedRows(f)).toEqual([]);
  });
  it('B5: a file that failed in its lane, whose re-run alone was killed, beside killed lanes: a failure', async () => {
    const f = fake({ laneStatuses: { unit: ['failed'] } });
    killWhere(f, (lane, a) => lane !== 'unit' || reportOf(a).includes('-rerun-'));
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(r.record.errorStep).toBeUndefined();
    expect(r.reasons).toContain('file-failed:tests/unit/a.test.ts:1');
  });
  it('B6: a dirty tree keeps the failure even when every lane was killed', async () => {
    const f = fake({ porcelain: '?? tests/unit/leftover.txt\n' });
    killLanes(f, ALL);
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(r.reasons).toContain('dirty-tree');
  });

  // ── C. Runner deadlines ──
  it('C2: the runner\'s own deadline kill is a deadline error, also next to a killed lane (unchanged)', async () => {
    const f = fake({ durations: { integration: LOCAL_VERIFY_DEADLINES.lanes.integration + 1 }, hang: ['e2e'] });
    killLanes(f, ['unit']);
    const r = rec(await runVerify(input({ laneShards: { integration: 1, e2e: 1 } }), f.seams));
    expect(r.record).toMatchObject({ outcome: 'error', errorStep: 'deadline:integration' });
  });

  // ── D. Fail-fast (pull request verifies) ──
  it('D1: a real red stops the other lanes, one of them killed by the machine: still a failure, the real reason first', async () => {
    const f = fake({ laneStatuses: { unit: ['failed'] }, rerun: { 'tests/unit/a.test.ts': ['failed'] }, hang: ['e2e'] });
    killLanes(f, ['integration']);
    const r = rec(await runVerify(input({ failFast: true }), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(r.record.errorStep).toBeUndefined();
    expect(r.reasons[0]).toMatch(/^lane-failed:unit/);
  });
  it('D2 (G3): a killed lane stops its siblings on a fail-fast run: stopped-early lanes are allowed, the run is the error', async () => {
    const f = fake({ hang: ['integration', 'e2e'] });
    killLanes(f, ['unit']);
    const r = rec(await runVerify(input({ failFast: true }), f.seams));
    expect(r.record).toMatchObject({ outcome: 'error', errorStep: 'lanes-killed-by-signal' });
    expect(r.reasons[0]).toContain('lane-killed-by-signal:unit:SIGTERM');
    expect(r.reasons[0]).toContain('lane-stopped-early:integration');
    expect(r.reasons[0]).toContain('lane-stopped-early:e2e');
    expect(r.reasons[0]).not.toContain('lane-stopped-without-failure');
    expect(killedRows(f).map((l) => l.lane)).toEqual(['unit']);
  });
  it('D7: fail-fast in the input of a main verify changes nothing: every lane killed is the error', async () => {
    const f = fake();
    killLanes(f, ALL);
    expect(rec(await runVerify(main({ failFast: true }), f.seams)).record).toMatchObject({ outcome: 'error', errorStep: 'lanes-killed-by-signal' });
  });
  describe('a lane in two parts', () => {
    const UNIT = { 'tests/unit/a.test.ts': ['passed'], 'tests/unit/b.test.ts': ['passed'], 'tests/unit/c.test.ts': ['passed'] };
    const twoParts = () => input({ failFast: true, likelyFailingFirst: { setting: 'on', previous: [], list: ['tests/unit/b.test.ts'] } });
    it('D4: the first part killed: the error', async () => {
      const f = fake({ laneFiles: { unit: UNIT }, diff: 'M\tsrc/index.ts\n' });
      killWhere(f, (_lane, a) => reportOf(a).endsWith('/unit-first.json'));
      const r = rec(await runVerify(twoParts(), f.seams));
      expect(r.record).toMatchObject({ outcome: 'error', errorStep: 'lanes-killed-by-signal' });
    });
    it('D6: the first part green, the rest killed: the error, and the first part\'s report is kept', async () => {
      const f = fake({ laneFiles: { unit: UNIT }, diff: 'M\tsrc/index.ts\n' });
      killWhere(f, (lane, a) => lane === 'unit' && a.some((x) => x.startsWith('--exclude=')));
      const r = rec(await runVerify(twoParts(), f.seams));
      expect(r.record).toMatchObject({ outcome: 'error', errorStep: 'lanes-killed-by-signal' });
      expect(killedRows(f)).toEqual([expect.objectContaining({ lane: 'unit', killedParts: 1, finishedParts: 1 })]);
    });
  });

  // ── E. Mixed missing reports ──
  it('E1: MIXED missing: one lane killed by a signal, one lane missing its report with no signal: a failure', async () => {
    const f = fake();
    killLanes(f, ['unit']);
    alter(f, (lane) => lane === 'integration', {}, true);
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(r.record.errorStep).toBeUndefined();
    expect(r.reasons[0]).toBe('lane-report-missing:integration');
    expect(r.reasons).toContain('file-not-run:tests/integration/b.test.ts');
    expect(r.reasons).toContain('lane-killed-by-signal:unit:SIGTERM');
    expect(r.reasons).not.toContain('file-not-run:tests/unit/a.test.ts');
  });
  it('E2: a killed lane next to a lane whose report cannot be parsed (exit 1): a failure', async () => {
    const f = fake();
    killLanes(f, ['unit']);
    const exec = f.seams.exec;
    f.seams.exec = async (c, a, o) => {
      const res = await exec(c, a, o);
      if (laneOf(c, a) !== 'integration') return res;
      f.files.set(reportOf(a), '{not json');
      return { ...res, status: 1 };
    };
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(r.reasons).toContain('lane-report-missing:integration');
  });
  it('E4: a lane killed by SIGTERM next to a lane that crashed (SIGSEGV): a failure', async () => {
    const f = fake();
    killLanes(f, ['unit', 'integration'], (lane) => (lane === 'unit' ? 'SIGTERM' : 'SIGSEGV'));
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(r.reasons[0]).toBe('lane-report-missing:integration');
    expect(r.reasons).toContain('lane-killed-by-signal:unit:SIGTERM');
  });
  it('E6: a killed lane next to a lane that passed zero tests: a failure', async () => {
    const f = fake({ laneStatuses: { integration: ['skipped'] } });
    killLanes(f, ['unit']);
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(r.reasons).toContain('lane-zero-passed:integration');
  });
  it('E7 (D-1): one shard killed while its sibling shards finished clean (exit 0, no failed test): the lane is killed: the error', async () => {
    const f = fake();
    killWhere(f, (lane, a) => lane === 'e2e' && shardNo(a) === 1);
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record).toMatchObject({ outcome: 'error', errorStep: 'lanes-killed-by-signal' });
    expect(killedRows(f)).toEqual([expect.objectContaining({ lane: 'e2e', signal: 'SIGTERM', killedParts: 1, finishedParts: E2E_N - 1 })]);
  });
  it('E7 (D-1): the shard that ran the files finished clean, the other shards were killed: the error', async () => {
    const f = fake();
    killWhere(f, (lane, a) => lane === 'e2e' && shardNo(a) > 1);
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record).toMatchObject({ outcome: 'error', errorStep: 'lanes-killed-by-signal' });
    expect(killedRows(f)).toEqual([expect.objectContaining({ lane: 'e2e', killedParts: E2E_N - 1, finishedParts: 1 })]);
  });
  it('E7 (D-1), the strict side: a finished shard that did not exit 0 (killed after its report) beside a killed shard: a failure', async () => {
    const f = fake();
    alter(f, (lane, a) => lane === 'e2e' && shardNo(a) === 1, { status: null, signal: 'SIGTERM' });
    killWhere(f, (lane, a) => lane === 'e2e' && shardNo(a) > 1);
    const r = rec(await runVerify(main(), f.seams));
    expect(r.record.outcome).toBe('failure');
    expect(r.reasons).toContain('lane-report-missing:e2e');
    expect(killedRows(f)).toEqual([]);
  });
});

describe('runVerify — balanced shards from duration history', () => {
  const INT = ['tests/integration/b.test.ts', 'tests/integration/b2.test.ts', 'tests/integration/b3.test.ts'];
  const E2E = ['tests/e2e/c.test.ts', 'tests/e2e/c2.test.ts', 'tests/e2e/c3.test.ts', 'tests/e2e/c4.test.ts'];
  const many = (fs: string[]) => Object.fromEntries(fs.map((f) => [f, ['passed']]));
  it('with history covering the lane, each shard gets an explicit file list: every file exactly once, and the run passes', async () => {
    const f = fake({ laneFiles: { integration: many(INT), e2e: many(E2E) } });
    const hist = Object.fromEntries([...INT, ...E2E].map((x, i) => [x, 1000 * (i + 1)]));
    f.files.set(P.durationsPath, JSON.stringify(hist));
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    const byLane = (lane: string) => f.shardLists.filter((s) => s.lane === lane).map((s) => s.files);
    expect(byLane('integration')).toHaveLength(LOCAL_VERIFY_LIMITS.integrationShards);
    expect(byLane('e2e')).toHaveLength(E2E_N);
    expect(byLane('integration').flat().sort()).toEqual([...INT].sort());
    expect(byLane('e2e').flat().sort()).toEqual([...E2E].sort());
    expect(f.logs.filter((l) => l.event === 'shard-plan').every((l) => l.balanced === true)).toBe(true);
  });
  it('without history it falls back to vitest --shard and logs an unbalanced plan', async () => {
    const f = fake();
    await runVerify(input(), f.seams);
    expect(f.shardLists).toHaveLength(0);
    expect(f.logs.some((l) => l.event === 'shard-plan' && l.balanced === false)).toBe(true);
  });
  it('records unit files in the duration history too (borrowed-unit-slices spec, A), and logs the unit wall factor', async () => {
    const f = fake();
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    const hist = JSON.parse(f.files.get(P.durationsPath) as string) as Record<string, number>;
    expect(Object.keys(hist)).toEqual(expect.arrayContaining(['tests/unit/a.test.ts', 'tests/integration/b.test.ts', 'tests/e2e/c.test.ts']));
    const wf = f.logs.find((l) => l.event === 'unit-wall-factor');
    expect(wf).toMatchObject({ workers: LOCAL_VERIFY_LIMITS.unitWorkersParallel });
    expect(typeof wf?.factor).toBe('number');
  });
  it('unit entries in the history never change a slow lane\'s shard plan', async () => {
    const withUnit = fake({ laneFiles: { integration: many(INT), e2e: many(E2E) } });
    const without = fake({ laneFiles: { integration: many(INT), e2e: many(E2E) } });
    const hist = Object.fromEntries([...INT, ...E2E].map((x, i) => [x, 1000 * (i + 1)]));
    without.files.set(P.durationsPath, JSON.stringify(hist));
    withUnit.files.set(P.durationsPath, JSON.stringify({ ...hist, 'tests/unit/a.test.ts': 999_999, 'tests/unit/z.test.ts': 1 }));
    await runVerify(input(), withUnit.seams);
    await runVerify(input(), without.seams);
    const lists = (f: ReturnType<typeof fake>) => f.shardLists.map((s) => `${s.lane}:${s.files.join(',')}`).sort();
    expect(lists(withUnit)).toEqual(lists(without));
  });
  it('an unreadable history file is ignored, never a failure', async () => {
    const f = fake();
    f.files.set(P.durationsPath, '{not json');
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
  });
});

describe('runVerify — lane shard counts from the run input (monitoring.localVerify.laneShards)', () => {
  const vitestCalls = (f: ReturnType<typeof fake>) => f.execCalls.filter((c) => c.command.endsWith('vitest'));
  it('{ integration: 1, e2e: 2 } restores the pre-2026-10-27 split', async () => {
    const f = fake();
    const r = await runVerify(input({ laneShards: { integration: 1, e2e: 2 } }), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    expect(vitestCalls(f)).toHaveLength(4);
    expect(vitestCalls(f).filter((c) => c.args.includes('vitest.integration.config.ts')).every((c) => !c.args.some((a) => a.startsWith('--shard=')))).toBe(true);
  });
  it('runs five integration processes when explicitly configured', async () => {
    const f = fake();
    const r = await runVerify(input({ laneShards: { integration: 5 } }), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    expect(vitestCalls(f).filter((c) => c.args.includes('vitest.integration.config.ts'))).toHaveLength(5);
  });
  it.each([
    { integration: 5, e2e: 4, expectedIntegration: 5, expectedE2e: 4 },
    { integration: 10, e2e: 8, expectedIntegration: 10, expectedE2e: 8 },
    { integration: 11, e2e: 9, expectedIntegration: 2, expectedE2e: 3 },
  ])('plans every file once at the old, new and rejected limits: %o', async ({ integration, e2e, expectedIntegration, expectedE2e }) => {
    // The fake Git inventory always includes TEST_FILES alongside the added lane files.
    const files = (lane: string) => [
      ...TEST_FILES.filter((file) => file.startsWith('tests/' + lane + '/')),
      ...Array.from({ length: 23 }, (_, i) => 'tests/' + lane + '/case-' + i + '.test.ts'),
    ];
    const reports = (paths: string[]) => Object.fromEntries(paths.map((p) => [p, ['passed']]));
    const f = fake({ laneFiles: { integration: reports(files('integration')), e2e: reports(files('e2e')) } });
    const paths = [...files('integration'), ...files('e2e')];
    f.files.set(P.durationsPath, JSON.stringify(Object.fromEntries(paths.map((p, i) => [p, (i + 1) * 1000]))));
    const r = await runVerify(input({ laneShards: { integration, e2e } }), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    for (const [lane, count] of [['integration', expectedIntegration], ['e2e', expectedE2e]] as const) {
      const parts = f.shardLists.filter((s) => s.lane === lane);
      expect(parts).toHaveLength(count);
      expect(parts.flatMap((s) => s.files).sort()).toEqual(files(lane).sort());
    }
  });
  it('out-of-range or non-integer counts fall back to the defaults', async () => {
    const f = fake();
    await runVerify(input({ laneShards: { integration: 11, e2e: 1.5 } }), f.seams);
    expect(vitestCalls(f)).toHaveLength(LANE_PROCS);
  });
});

describe('runVerify — configurable unit parts', () => {
  it('defaults to one process and assigns every inventoried unit file to exactly one part when configured', async () => {
    const unit = { 'tests/unit/a.test.ts': ['passed'], ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`tests/unit/part-${i}.test.ts`, ['passed']])) };
    const f = fake({ laneFiles: { unit } });
    const r = await runVerify(input({ laneShards: { unitParts: 3 } }), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    const calls = f.execCalls.filter((c) => c.command.endsWith('vitest') && c.args.includes('vitest.config.ts'));
    expect(calls).toHaveLength(3);
    const assigned = calls.flatMap((call) => call.args.filter((arg) => arg.startsWith('tests/unit/')));
    expect(assigned.sort()).toEqual(Object.keys(unit).sort());
    expect(new Set(assigned).size).toBe(Object.keys(unit).length);
    const defaultRun = fake({ laneFiles: { unit } });
    await runVerify(input(), defaultRun.seams);
    expect(defaultRun.execCalls.filter((c) => c.command.endsWith('vitest') && c.args.includes('vitest.config.ts'))).toHaveLength(1);
    const explicitOne = fake({ laneFiles: { unit } });
    await runVerify(input({ laneShards: { unitParts: 1 } }), explicitOne.seams);
    expect(explicitOne.execCalls.filter((c) => c.command.endsWith('vitest') && c.args.includes('vitest.config.ts'))).toHaveLength(1);
  });
  it('fails the unit lane when any part exits with a failure', async () => {
    const unit = { 'tests/unit/a.test.ts': ['passed'], ...Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`tests/unit/part-${i}.test.ts`, [i === 4 ? 'failed' : 'passed']])) };
    const failedFile = 'tests/unit/part-4.test.ts';
    const f = fake({ laneFiles: { unit }, rerun: { [failedFile]: ['failed'] } });
    const r = await runVerify(input({ laneShards: { unitParts: 2 } }), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    const calls = f.execCalls.filter((c) => c.command.endsWith('vitest') && c.args.includes('vitest.config.ts'));
    expect(calls).toHaveLength(3); // two lane parts and the existing isolated retry of the red file
  });
});

describe('runVerify — balanced shards: overlapping paths and a hostile history', () => {
  it('a file whose path contains another file\'s path shares its shard, so nothing runs twice', async () => {
    const INT = ['tests/integration/a.test.ts', 'tests/integration/nested/tests/integration/a.test.ts', 'tests/integration/b.test.ts', 'tests/integration/c.test.ts'];
    const f = fake({ laneFiles: { integration: Object.fromEntries(INT.map((x) => [x, ['passed']])) } });
    f.files.set(P.durationsPath, JSON.stringify(Object.fromEntries(INT.map((x) => [x, 1000]))));
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    expect(f.logs.some((l) => l.event === 'file-in-multiple-shards')).toBe(false);
  });
  it('an oversized history file is ignored unread (logged), and the lanes fall back to --shard', async () => {
    const f = fake();
    f.files.set(P.durationsPath, 'x'.repeat(2 * 1024 * 1024 + 1));
    const r = await runVerify(input(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    expect(f.logs.some((l) => l.event === 'durations-ignored')).toBe(true);
    expect(f.shardLists).toHaveLength(0);
  });
});

describe('a main verify\'s per-file counts for the baseline results (spec local-verify-borrowed-slices-count.md, F "Baseline results")', () => {
  const mainInput = (over: Partial<VerifyRunInput> = {}) => input({ kind: 'main', pr: 0, baseSha: HEAD, isolation: undefined, ...over });
  const strip = (r: VerifyRunResult) => { if (r.kind !== 'record') throw new Error(r.kind); const { fileCounts: _fc, ...rest } = r; void _fc; return rest; };

  it('with the option, every clean file gets its four counts and a names-and-outcomes digest; the record and everything else equal a run without it', async () => {
    const without = await runVerify(mainInput(), fake().seams);
    const withCounts = await runVerify(mainInput({ fileCounts: true }), fake().seams);
    expect(without.kind === 'record' && 'fileCounts' in without).toBe(false);
    if (withCounts.kind !== 'record') throw new Error(withCounts.kind);
    expect(Object.keys(withCounts.fileCounts!).sort()).toEqual([...TEST_FILES].sort());
    for (const row of Object.values(withCounts.fileCounts!)) {
      expect(row.slice(0, 4).every((n) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0)).toBe(true);
      expect(row[4]).toMatch(/^[0-9a-f]{64}$/);
    }
    // Identical apart from the added field (the fake clock gives both runs the same times).
    expect(strip(withCounts)).toEqual(strip(without));
    expect(withCounts.record.outcome).toBe('success');
  });

  it('the digest is the lane report\'s own outcome digest of that file', async () => {
    const r = await runVerify(mainInput({ fileCounts: true }), fake({ laneStatuses: { unit: ['passed', 'skipped', 'todo'] } }).seams);
    if (r.kind !== 'record') throw new Error(r.kind);
    const row = r.fileCounts!['tests/unit/a.test.ts'];
    expect(row.slice(0, 4)).toEqual([1, 0, 1, 1]);
    expect(row[4]).toBe(parseVitestJson(vitestReport('tests/unit/a.test.ts', ['passed', 'skipped', 'todo']), P.runDir, { outcomeDigest: true }).files.get('tests/unit/a.test.ts')!.outcomeDigest);
  });

  it('a file that failed in its lane has no row, even when it passed alone afterwards and the verify is green', async () => {
    const r = await runVerify(mainInput({ fileCounts: true }), fake({ laneStatuses: { integration: ['passed', 'failed'] } }).seams);
    if (r.kind !== 'record') throw new Error(r.kind);
    expect(r.record.outcome).toBe('success');
    expect(r.record.flakyRetried?.map((x) => x.file)).toEqual(['tests/integration/b.test.ts']);
    expect(Object.keys(r.fileCounts!).sort()).toEqual(['tests/e2e/c.test.ts', 'tests/unit/a.test.ts']);
  });

  it('a verify of a waiting change never reports them, whatever its input says', async () => {
    const r = await runVerify(input({ fileCounts: true }), fake().seams);
    expect(r.kind === 'record' && 'fileCounts' in r).toBe(false);
  });
});

describe('runVerify — first parts on the shared fake (spec local-verify-likely-failing-first.md)', () => {
  const UNIT = { 'tests/unit/a.test.ts': ['passed'], 'tests/unit/b.test.ts': ['passed'], 'tests/unit/c.test.ts': ['passed'] };
  const vitestArgs = (f: ReturnType<typeof fake>) => f.execCalls.filter((c) => c.args.includes('--config')).map((c) => c.args);

  it('the setting off, an unassigned or `without` pull request, and a main verify all run exactly the commands of a verify without the block', async () => {
    const plain = fake({ laneFiles: { unit: UNIT } });
    const base = await runVerify(input(), plain.seams);
    const variants: Array<Partial<VerifyRunInput>> = [
      { likelyFailingFirst: { setting: 'alternate', group: 'without', previous: [], list: ['tests/unit/b.test.ts'] } },
      { likelyFailingFirst: { setting: 'alternate', previous: [], list: ['tests/unit/b.test.ts'] } },
    ];
    for (const v of variants) {
      const f = fake({ laneFiles: { unit: UNIT } });
      const r = await runVerify(input(v), f.seams);
      expect(vitestArgs(f)).toEqual(vitestArgs(plain));
      if (r.kind !== 'record' || base.kind !== 'record') throw new Error('expected records');
      expect(r.record).toEqual({ ...base.record, firstPart: { setting: 'alternate', group: 'without', ran: false } });
      expect(r.reasons).toEqual(base.reasons);
    }
    const mainPlain = fake({ laneFiles: { unit: UNIT } });
    await runVerify(input({ kind: 'main', pr: 0, baseSha: HEAD }), mainPlain.seams);
    const mainWith = fake({ laneFiles: { unit: UNIT } });
    await runVerify(input({ kind: 'main', pr: 0, baseSha: HEAD, likelyFailingFirst: { setting: 'on', previous: [], list: ['tests/unit/b.test.ts'] } }), mainWith.seams);
    expect(vitestArgs(mainWith)).toEqual(vitestArgs(mainPlain));
  });

  it('with the setting on: `<lane>-first` runs the named files, the rest excludes them, and every file is reported once', async () => {
    const f = fake({ laneFiles: { unit: UNIT }, diff: 'M\tsrc/index.ts\n' });
    const r = await runVerify(input({ likelyFailingFirst: { setting: 'on', previous: [], list: ['tests/unit/b.test.ts'] } }), f.seams);
    expect(r.kind).toBe('record');
    if (r.kind !== 'record') return;
    expect(r.record.outcome).toBe('success');
    const unitCalls = vitestArgs(f).filter((a) => a.includes('vitest.config.ts'));
    expect(unitCalls).toHaveLength(2);
    expect(unitCalls[0].some((a) => a.endsWith('/unit-first.json'))).toBe(true);
    expect(unitCalls[0].at(-1)).toBe('tests/unit/b.test.ts');
    expect(unitCalls[1].some((a) => a.endsWith('/unit.json'))).toBe(true);
    expect(unitCalls[1]).toContain('--exclude=tests/unit/b.test.ts');
    expect(r.record.lanes.find((l) => l.name === 'unit')).toMatchObject({ files: 3, failed: 0 });
    const steps = f.logs.filter((l) => l.event === 'step').map((l) => l.step);
    expect(steps).toEqual(expect.arrayContaining(['unit-first', 'unit']));
  });
  it('keeps the serial first part and splits only the rest into the configured number of unit processes', async () => {
    const f = fake({ laneFiles: { unit: UNIT }, diff: 'M\tsrc/index.ts\n' });
    const r = await runVerify(input({
      laneShards: { unitParts: 2 },
      likelyFailingFirst: { setting: 'on', previous: [], list: ['tests/unit/b.test.ts'] },
    }), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    const unitCalls = vitestArgs(f).filter((args) => args.includes('vitest.config.ts'));
    expect(unitCalls).toHaveLength(3);
    expect(unitCalls[0]).toContain('tests/unit/b.test.ts');
    const rest = unitCalls.slice(1).flatMap((args) => args.filter((arg) => arg.startsWith('tests/unit/')));
    expect(rest.sort()).toEqual(['tests/unit/a.test.ts', 'tests/unit/c.test.ts']);
    expect(new Set([...unitCalls[0].filter((arg) => arg.startsWith('tests/unit/')), ...rest]).size).toBe(3);
  });
});


it.each(['collection', 'assembly', 'invalid field', 'inconsistent field', 'throwing field', 'logging'])('evidence failure during %s cannot change completion', async (fault) => {
  const opts = { laneFiles: { unit: { 'tests/unit/a.test.ts': ['failed'] } } };
  const baseline = await runVerify(input(), fake(opts).seams);
  const f = fake(opts); const inp = input();
  let restore = () => {};
  if (fault === 'collection' || fault === 'logging') {
    if (fault === 'logging') {
      const log = f.seams.log;
      f.seams.log = (e) => { if (e.event === 'first-part-evidence-incomplete') throw new Error('audit unavailable'); log(e); };
    }
    const set = Map.prototype.set;
    const spy = vi.spyOn(Map.prototype, 'set').mockImplementation(function(this: Map<any, any>, key, value) {
      if (value?.result === 'failed') throw new Error('collection unavailable');
      return set.call(this, key, value);
    }); restore = () => spy.mockRestore();
  } else if (fault === 'assembly') {
    const values = Map.prototype.values;
    const spy = vi.spyOn(Map.prototype, 'values').mockImplementation(function(this: Map<any, any>) {
      if ([...values.call(this)].some((v) => v?.result === 'failed')) throw new Error('assembly unavailable');
      return values.call(this);
    }); restore = () => spy.mockRestore();
  } else if (fault === 'invalid field') inp.firstPartEvidence = { setting: 'bad', group: 'with', ran: false } as any;
  else if (fault === 'inconsistent field') {
    inp.firstPartEvidence = { setting: 'off', group: 'with', ran: false };
    inp.likelyFailingFirst = { setting: 'on', list: ['tests/unit/a.test.ts'], previous: [] };
  }
  else Object.defineProperty(inp, 'firstPartEvidence', { get: () => { throw new Error('unreadable evidence'); } });
  try {
    const result = await runVerify(inp, f.seams);
    expect(result.kind).toBe('record'); expect(baseline.kind).toBe('record');
    if (result.kind !== 'record' || baseline.kind !== 'record') return;
    expect(result.record.outcome).toBe(baseline.record.outcome);
    expect(result.record.lanes).toEqual(baseline.record.lanes);
    expect(result.observation?.incomplete).toBe(true);
    if (fault !== 'logging') expect(f.logs.some((e) => e.event === 'first-part-evidence-incomplete')).toBe(true);
    if (fault.includes('field')) expect(result.record.firstPart).toBeUndefined();
  } finally { restore(); }
});

// ── A borrowed helper in the verify's lane flow (spec local-verify-borrowed-slices-count.md, F) ──

describe('runVerify with a borrowed helper (the lane flow)', () => {
  const UNIT3: Record<string, string[]> = { 'tests/unit/a.test.ts': ['passed'], 'tests/unit/p.test.ts': ['passed'], 'tests/unit/q.test.ts': ['passed'] };
  const DIG = '7'.repeat(64);
  const BLOB = '9'.repeat(40);
  const BORROWED = { port: 4040, token: '1'.repeat(32), baselines: [{ commit: BASE, finishedAt: '2026-11-20T00:00:00.000Z', machineId: 'm_studio', files: { 'tests/unit/p.test.ts': [1, 0, 0, 0, DIG] as [number, number, number, number, string], 'tests/unit/q.test.ts': [1, 0, 0, 0, DIG] as [number, number, number, number, string] } }] };
  // The baseline's commit and the merge tree hold the same content for p and q (same blob ids).
  const gitOverride = (args: string[]): GitResult | null => (args[0] === 'ls-tree' && args[1] === '-r' && args[2] !== '--name-only'
    ? { status: 0, stdout: `100644 blob ${BLOB}\ttests/unit/p.test.ts\n100644 blob ${BLOB}\ttests/unit/q.test.ts\n`, stderr: '', timedOut: false } : null);
  const lane = { state: 'counting', mayCount: true, proven: true, share: 0.5, uncovered: [] as string[] };
  const planBody = (assigned: 'counting' | 'compare-only') => ({
    ok: true, helper: 'm_laptop', mode: 'count', assigned, answered: true, lanes: { unit: { ...lane }, integration: { ...lane, proven: false }, e2e: { ...lane, proven: false } },
    spotOneIn: 1_000_000, learned: [], throughput: 100, prepMs: 0, workersFree: 4,
  });
  const canaryPerFile = BORROWED_CANARY_FILES.map((f) => ({ file: f, tests: 1, ...BORROWED_CANARY[f], ms: 1, digest: DIG, failedTests: [] }));

  /** A fake server proxy; `perFile` answers each non-check slice (null: never answered). The unit lane waits until a counting slice is queued. */
  function harness(o: { assigned?: 'counting' | 'compare-only'; perFile?: (f: string) => Record<string, unknown> | null; throwing?: boolean } = {}) {
    const f = fake({ laneFiles: { unit: UNIT3 }, gitOverride });
    const calls: Array<Record<string, unknown>> = [];
    const slices: Array<{ id: string; files: string[]; use: string }> = [];
    let n = 0;
    let sliceSeen!: () => void;
    const sliceQueued = new Promise<void>((r) => { sliceSeen = r; });
    f.seams.borrowedProxy = () => async (b) => {
      calls.push(b);
      if (o.throwing) throw new Error('proxy down');
      if (b.op === 'plan') return planBody(o.assigned ?? 'counting');
      if (b.op === 'slice') {
        const id = (++n).toString(16).padStart(32, '0');
        slices.push({ id, files: b.files as string[], use: b.use as string });
        if (b.use !== 'check') sliceSeen();
        return { ok: true, attemptId: id, state: 'queued' };
      }
      if (b.op === 'status') {
        const results = slices.flatMap((s, i) => {
          if (s.use === 'check') return [{ seq: i + 1, attemptId: s.id, valid: true, state: 'done', treeHash: TREE, slice: { exitCode: 1, unhandledErrors: 1, collected: true }, perFile: canaryPerFile }];
          const per = s.files.map((x) => o.perFile?.(x) ?? null);
          if (per.some((x) => x === null)) return [];
          return [{ seq: i + 1, attemptId: s.id, valid: true, state: 'done', treeHash: TREE, slice: { exitCode: 0, unhandledErrors: 0, collected: true }, perFile: per }];
        });
        return { ok: true, tree: { state: 'ready', treeHash: TREE }, results };
      }
      return { ok: true };
    };
    f.seams.borrowedSleep = () => new Promise<void>((r) => setImmediate(r));
    const realExec = f.seams.exec;
    f.seams.exec = async (command, args, opts) => {
      // The unit lane's own process runs while the helper works (a real lane takes minutes): it waits for the first counting slice, bounded.
      if (args.includes('vitest.config.ts') && !args.some((a) => a.includes('-back') || a.includes('-rerun-'))) {
        await Promise.race([sliceQueued, new Promise<void>((r) => setTimeout(r, 200))]);
        for (let i = 0; i < 20; i++) await new Promise<void>((r) => setImmediate(r));
      }
      return realExec(command, args, opts);
    };
    return { f, calls, slices };
  }
  const unitRuns = (f: ReturnType<typeof fake>) => f.execCalls.filter((c) => c.args.includes('vitest.config.ts')).map((c) => c.args);
  const passOf = (file: string, digest = DIG) => ({ file, tests: 1, passed: 1, failed: 0, skipped: 0, todo: 0, ms: 5, digest, failedTests: [] });

  it('a silent or throwing proxy: the record and the commands equal a verify without a helper', async () => {
    const plain = fake({ laneFiles: { unit: UNIT3 }, gitOverride });
    const base = await runVerify(input(), plain.seams);
    for (const throwing of [true, false]) {
      const h = harness({ throwing });
      if (!throwing) h.f.seams.borrowedProxy = () => async () => null;
      const r = await runVerify(input({ borrowed: BORROWED }), h.f.seams);
      if (r.kind !== 'record' || base.kind !== 'record') throw new Error('records expected');
      expect(r.record).toEqual(base.record);
      expect(unitRuns(h.f)).toEqual(unitRuns(plain));
      expect(r.borrowed).toBeUndefined();
    }
  });

  it('counting: an accepted pass is held out of the local process and enters the report; the record names the helper', async () => {
    const h = harness({ perFile: (f) => passOf(f) });
    const r = await runVerify(input({ borrowed: BORROWED }), h.f.seams);
    if (r.kind !== 'record') throw new Error(r.kind);
    expect(r.record.outcome).toBe('success');
    const counted = r.borrowed!.lanes.unit!.counted;
    expect(counted.length).toBeGreaterThan(0);
    // The held-out file was excluded from the unit process and never run here.
    const runs = unitRuns(h.f);
    expect(runs).toHaveLength(1);
    for (const c of counted) expect(runs[0]).toContain(`--exclude=${c}`);
    expect(r.record.lanes.find((l) => l.name === 'unit')!.files).toBe(3);
    expect(r.record.borrowed).toMatchObject({ helper: 'm_laptop', assigned: 'counting', lanes: [{ lane: 'unit', files: counted.length }] });
    expect(h.slices[0].use).toBe('check');
  });

  it('counting with a helper that never answers: the shard takes its portion back and runs it in a second process', async () => {
    const h = harness({ perFile: () => null });
    const r = await runVerify(input({ borrowed: BORROWED }), h.f.seams);
    if (r.kind !== 'record') throw new Error(r.kind);
    expect(r.record.outcome).toBe('success');
    const runs = unitRuns(h.f);
    expect(runs).toHaveLength(2);
    expect(runs[1].some((a) => a.endsWith('/unit-back.json'))).toBe(true);
    expect(r.borrowed!.lanes.unit!.counted).toEqual([]);
    expect(r.borrowed!.lanes.unit!.takenBack).toBeGreaterThan(0);
    expect(r.record.lanes.find((l) => l.name === 'unit')!.files).toBe(3);
    expect(h.calls.some((c) => c.op === 'cancel')).toBe(true);
  });

  it('a pass whose digest differs from the baseline is not a pass: taken back and run here', async () => {
    const h = harness({ perFile: (f) => passOf(f, '8'.repeat(64)) });
    const r = await runVerify(input({ borrowed: BORROWED }), h.f.seams);
    if (r.kind !== 'record') throw new Error(r.kind);
    expect(r.borrowed!.lanes.unit!.counted).toEqual([]);
    expect(unitRuns(h.f)).toHaveLength(2);
  });

  it('compare-only (the one in ten): every file runs here, and the helper\'s results are compared by digest', async () => {
    const local = parseVitestJson(vitestReportMany({ 'tests/unit/p.test.ts': ['passed'] }), P.runDir, { outcomeDigest: true }).files.get('tests/unit/p.test.ts')!.outcomeDigest!;
    const h = harness({ assigned: 'compare-only', perFile: (f) => passOf(f, local) });
    const r = await runVerify(input({ borrowed: BORROWED }), h.f.seams);
    if (r.kind !== 'record') throw new Error(r.kind);
    expect(unitRuns(h.f)).toHaveLength(1);
    expect(unitRuns(h.f)[0].some((a) => a.startsWith('--exclude='))).toBe(false);
    expect(r.borrowed!.assigned).toBe('compare-only');
    expect(r.borrowed!.lanes.unit!.counted).toEqual([]);
    expect(r.borrowed!.lanes.unit!.agreed.length).toBeGreaterThan(0);
    expect(r.record.borrowed?.assigned).toBe('compare-only');
  });

  it('a main verify, and a change that edits the check fixtures, never ask the helper', async () => {
    const m = harness({ perFile: (f) => passOf(f) });
    await runVerify(input({ kind: 'main', pr: 0, baseSha: HEAD, isolation: undefined, borrowed: BORROWED }), m.f.seams);
    expect(m.calls).toEqual([]);
    const h = harness({ perFile: (f) => passOf(f) });
    h.f.seams.git = ((orig) => async (args, opts) => (args[0] === 'diff' ? { status: 0, stdout: 'M\ttests/fixtures/borrowed-canary/canary-pass.test.ts\n', stderr: '', timedOut: false } : orig(args, opts)))(h.f.seams.git);
    await runVerify(input({ borrowed: BORROWED }), h.f.seams);
    expect(h.calls).toEqual([]);
  });
});

describe('runVerify with a borrowed helper: the mass rule is the whole verify\'s', () => {
  it('a counting lane that ended early gives its passes back when a later lane takes the verify past five disagreements', async () => {
    const DIG = '7'.repeat(64);
    const BLOB = '9'.repeat(40);
    const UNIT3: Record<string, string[]> = { 'tests/unit/a.test.ts': ['passed'], 'tests/unit/p.test.ts': ['passed'], 'tests/unit/q.test.ts': ['passed'] };
    const INT: Record<string, string[]> = Object.fromEntries(Array.from({ length: 24 }, (_, i) => [`tests/integration/i${i}.test.ts`, ['passed']]));
    const BORROWED = { port: 4040, token: '1'.repeat(32), baselines: [{ commit: BASE, finishedAt: '2026-11-20T00:00:00.000Z', machineId: 'm_studio', files: { 'tests/unit/p.test.ts': [1, 0, 0, 0, DIG] as [number, number, number, number, string], 'tests/unit/q.test.ts': [1, 0, 0, 0, DIG] as [number, number, number, number, string] } }] };
    const gitOverride = (args: string[]): GitResult | null => (args[0] === 'ls-tree' && args[1] === '-r' && args[2] !== '--name-only'
      ? { status: 0, stdout: `100644 blob ${BLOB}\ttests/unit/p.test.ts\n100644 blob ${BLOB}\ttests/unit/q.test.ts\n`, stderr: '', timedOut: false } : null);
    const f = fake({ laneFiles: { unit: UNIT3, integration: INT }, gitOverride });
    const lane = { state: 'counting', mayCount: true, proven: true, share: 0.5, uncovered: [] as string[] };
    const canary = BORROWED_CANARY_FILES.map((x) => ({ file: x, tests: 1, ...BORROWED_CANARY[x], ms: 1, digest: DIG, failedTests: [] }));
    const slices: Array<{ id: string; files: string[]; use: string; lane: string }> = [];
    let n = 0;
    f.seams.borrowedProxy = () => async (b) => {
      if (b.op === 'plan') return { ok: true, helper: 'm_laptop', mode: 'count', assigned: 'counting', answered: true, lanes: { unit: { ...lane }, integration: { ...lane, mayCount: false, state: 'practice' }, e2e: { ...lane, proven: false } }, spotOneIn: 1_000_000, learned: [], throughput: 100, prepMs: 0, workersFree: 4, workersMax: 4 };
      if (b.op === 'slice') { const id = (++n).toString(16).padStart(32, '0'); slices.push({ id, files: b.files as string[], use: b.use as string, lane: b.lane as string }); return { ok: true, attemptId: id, state: 'queued' }; }
      if (b.op === 'status') {
        return { ok: true, tree: { state: 'ready', treeHash: TREE }, results: slices.map((s, i) => ({
          seq: i + 1, attemptId: s.id, valid: true, state: 'done', treeHash: TREE,
          slice: s.use === 'check' ? { exitCode: 1, unhandledErrors: 1, collected: true } : { exitCode: 0, unhandledErrors: 0, collected: true },
          // Unit: a pass with the baseline's digest. Integration (compare): passes whose digest differs from this machine's.
          perFile: s.use === 'check' ? canary : s.files.map((x) => ({ file: x, tests: 1, passed: 1, failed: 0, skipped: 0, todo: 0, ms: 5, digest: s.lane === 'unit' ? DIG : '8'.repeat(64), failedTests: [] })),
        })) };
      }
      return { ok: true };
    };
    f.seams.borrowedSleep = () => new Promise<void>((r) => setImmediate(r));
    let counted!: () => void;
    const unitCounted = new Promise<void>((r) => { counted = r; });
    const log = f.seams.log;
    f.seams.log = (e) => { if (e.event === 'borrowed-counted') counted(); log(e); };
    const realExec = f.seams.exec;
    f.seams.exec = async (command, args, opts) => {
      const unit = args.includes('vitest.config.ts');
      const integration = args.some((a) => a.includes('integration')) && !args.some((a) => a.includes('-rerun-'));
      // The unit lane waits for its counting slice; the integration lane ends only after the unit lane admitted its passes.
      if (unit && !args.some((a) => a.includes('-final') || a.includes('-back') || a.includes('-rerun-'))) {
        for (let i = 0; i < 200 && !slices.some((s) => s.use === 'count'); i++) await new Promise<void>((r) => setTimeout(r, 1));
        for (let i = 0; i < 20; i++) await new Promise<void>((r) => setImmediate(r));
      }
      if (integration) await Promise.race([unitCounted, new Promise<void>((r) => setTimeout(r, 2_000))]);
      return realExec(command, args, opts);
    };
    const r = await runVerify(input({ borrowed: BORROWED }), f.seams);
    if (r.kind !== 'record') throw new Error(r.kind);
    expect(r.borrowed!.disagreements).toBeGreaterThan(5);
    // The unit lane's passes were taken back after every lane ended, and run here in a final pass.
    expect(f.execCalls.some((c) => c.args.some((a) => a.endsWith('/unit-final.json')))).toBe(true);
    expect(r.borrowed!.lanes.unit!.counted).toEqual([]);
    expect(r.borrowed!.lanes.unit!.finalLocalPass).toBe(true);
    expect(f.logs.some((e) => e.event === 'borrowed-final-local-pass' && e.after === 'all-lanes')).toBe(true);
    expect(r.record.lanes.find((l) => l.name === 'unit')!.files).toBe(3);
  });
});


/** The change installs other packages than main, so main gets a folder of its own. */
const otherPackages = (args: string[]): GitResult | null =>
  args[0] === 'diff' && args[1] === '--quiet' ? { status: 1, stdout: '', stderr: '', timedOut: false } : null;

describe('runVerify: one folder for main and the change', () => {
  const steps = (f: ReturnType<typeof fake>): string[] => {
    const seen: string[] = [];
    const { git, exec } = f.seams;
    f.seams.git = (args, opts) => {
      if (args[0] === 'checkout' || (args[0] === 'worktree' && args[1] === 'add')) {
        seen.push(`${args[0]} ${args.at(-1) === BASE ? 'main' : 'change'} in ${(args[3] === P.runDir || opts.workTree === P.runDir) ? 'run' : 'own'}`);
      }
      return git(args, opts);
    };
    f.seams.exec = (command, args, opts) => {
      if (command === 'npm') seen.push(`install in ${opts.cwd === P.runDir ? 'run' : 'own'}`);
      if (command === process.execPath) seen.push(`evaluate in ${opts.cwd === P.runDir ? 'run' : 'own'}`);
      return exec(command, args, opts);
    };
    return seen;
  };
  const way = (f: ReturnType<typeof fake>) => f.logs.filter((l) => l.event === 'base-folder');
  const longWay = ['worktree main in own', 'install in own', 'evaluate in own', 'worktree change in run', 'install in run', 'evaluate in run'];

  it('checks out and installs once, and measures main before the change is in the folder', async () => {
    const f = fake({ universe: { head: ['a', 'new'], main: ['a', 'gone'] } });
    const seen = steps(f);
    const r = await runVerify(input(), f.seams);
    expect(seen).toEqual(['worktree main in run', 'install in run', 'evaluate in run', 'checkout change in run', 'evaluate in run']);
    expect(r).toMatchObject({ kind: 'record', record: { outcome: 'success', switchedOff: { status: 'measured', added: ['new'], left: ['gone'] } } });
    expect(way(f)).toMatchObject([{ way: 'shared' }]);
  });

  it('asks about every file the install reads, with the scripts it starts', () => {
    const root = path.resolve(__dirname, '../../..');
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf-8')) as { scripts: Record<string, string> };
    const lifecycle = ['preinstall', 'install', 'postinstall', 'prepublish', 'preprepare', 'prepare', 'postprepare'];
    expect(Object.fromEntries(lifecycle.flatMap((k) => pkg.scripts[k] ? [[k, pkg.scripts[k]]] : [])))
      .toEqual({ postinstall: 'node scripts/fix-better-sqlite3.cjs', prepare: 'husky' });
    const reached = new Set<string>();
    const follow = (rel: string) => {
      if (reached.has(rel)) return;
      reached.add(rel);
      const text = fs.readFileSync(path.join(root, rel), 'utf-8');
      for (const m of text.matchAll(/require\(\s*['"](\.[^'"]+)['"]/g)) follow(path.join(path.dirname(rel), m[1]));
    };
    follow('scripts/fix-better-sqlite3.cjs');
    expect(INSTALL_INPUTS).toEqual(expect.arrayContaining(['package.json', 'package-lock.json', '.npmrc', ...reached]));
  });

  it.each<[string, FakeOpts['gitOverride'], string[], string]>([
    ['the change installs other packages', otherPackages, longWay, 'packages-differ'],
    ['git cannot compare them', (args) => args[1] === '--quiet' && args[0] === 'diff' ? { status: 128, stdout: '', stderr: 'bad object', timedOut: false } : null, longWay, 'packages-differ'],
    ['the change cannot be put into the folder', (args) => args[0] === 'checkout' ? { status: 1, stdout: '', stderr: 'refused', timedOut: false } : null,
      ['worktree main in run', 'install in run', 'evaluate in run', 'checkout change in run', ...longWay], 'checkout'],
  ])('goes the longer way when %s, with the same result, and says so', async (_name, gitOverride, expected, reason) => {
    const f = fake({ universe: { head: ['a', 'new'], main: ['a', 'gone'] }, gitOverride });
    const seen = steps(f);
    const r = await runVerify(input(), f.seams);
    expect(seen).toEqual(expected);
    expect(r).toMatchObject({ kind: 'record', record: { outcome: 'success', switchedOff: { status: 'measured', added: ['new'], left: ['gone'] } } });
    expect(way(f)).toEqual([expect.objectContaining({ way: 'separate', reason: expect.stringContaining(reason) })]);
  });
});

describe('runVerify: the switched-off set step (fix-classification §4)', () => {
  it('records the set measured on main\'s own tree against the merge tree', async () => {
    const f = fake({ universe: { head: ['a', 'new'], main: ['a', 'gone'] }, gitOverride: otherPackages });
    const exec = f.seams.exec;
    const measurementSteps: string[] = [];
    f.seams.exec = (command, args, opts) => {
      if (command === 'npm' || command === process.execPath) {
        const side = opts.cwd === P.runDir ? 'pr' : 'base';
        measurementSteps.push(`${side}:${command === 'npm' ? 'install' : 'evaluate'}`);
      }
      return exec(command, args, opts);
    };
    const r = await runVerify(input(), f.seams);
    expect(r.kind).toBe('record');
    if (r.kind !== 'record') return;
    expect(r.record.outcome).toBe('success');
    expect(r.record.switchedOff).toEqual({ status: 'measured', added: ['new'], left: ['gone'] });
    // Main got a detached checkout of the exact base and its own install.
    const checkout = f.gitCalls.find(({ args }) => args[0] === 'worktree' && args[1] === 'add' && args[4] === BASE);
    expect(checkout?.args.slice(0, 3)).toEqual(['worktree', 'add', '--detach']);
    const baseDir = checkout!.args[3];
    expect(measurementSteps).toEqual(['base:install', 'base:evaluate', 'pr:install', 'pr:evaluate']);
    expect(path.dirname(baseDir)).toBe(P.runsDir);
    expect(baseDir).not.toBe(P.runDir);
    expect(f.gitCalls.some(({ args }) => args[0] === 'worktree' && args[1] === 'remove' && args[2] === baseDir)).toBe(true);
    const mainInstall = f.execCalls.filter((c) => c.command === 'npm');
    expect(mainInstall).toHaveLength(2);
    expect(String(mainInstall[0].env.PATH)).not.toContain(`${P.runDir}/node_modules/.bin`);
  });
  it.each([false, true])('cleans a real guarded base worktree after a normal or interrupted add (%s)', async (interrupted) => {
    const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lv-base-checkout-')));
    const paths = verifyPaths(home, HEAD);
    const source = path.join(home, 'source');
    const fixtureCheckout = path.join(paths.runsDir, 'base-checkout');
    const git = (...args: string[]) => execFileSync('git', args, {
      cwd: home, encoding: 'utf-8',
      env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
    }).trim();
    try {
      fs.mkdirSync(paths.runsDir, { recursive: true });
      git('init', '--quiet', source);
      fs.writeFileSync(path.join(source, 'base.txt'), 'trusted base\n');
      git('-C', source, 'add', 'base.txt');
      git('-C', source, '-c', 'user.name=fixture', '-c', 'user.email=fixture@example.com', 'commit', '-qm', 'fixture');
      const base = git('-C', source, 'rev-parse', 'HEAD');
      git('clone', '--quiet', '--bare', source, paths.bare);
      fs.writeFileSync(path.join(paths.bare, 'config'), bareConfigTemplate(source));
      const f = fake({ universe: { head: ['head'], main: ['base'] }, gitOverride: otherPackages });
      const fakeGit = f.seams.git;
      let baseDir: string | undefined;
      let actualAdd: GitResult | undefined;
      let actualRemove: GitResult | undefined;
      f.seams.git = async (args, opts) => {
        const fixtureOpts = { ...opts, cwd: paths.verifyRoot, gitDir: paths.bare };
        if (args[0] === 'worktree' && args[1] === 'add' && args[4] === BASE) {
          baseDir = args[3];
          actualAdd = await realGit(['worktree', 'add', '--detach', fixtureCheckout, base], fixtureOpts, paths.verifyRoot);
          await fakeGit(args, opts);
          // Model an interrupted add after Git created the checkout.
          return interrupted ? { status: null, stdout: '', stderr: 'interrupted', timedOut: true } : actualAdd;
        }
        if (baseDir && args[0] === 'worktree' && args[1] === 'remove' && args[2] === baseDir) {
          actualRemove = await realGit(['worktree', 'remove', fixtureCheckout], fixtureOpts, paths.verifyRoot);
        }
        return fakeGit(args, opts);
      };
      const fakeExec = f.seams.exec;
      let measuredBase: string | undefined;
      let basePresentAtPrInstall: boolean | undefined;
      f.seams.exec = (command, args, opts) => {
        if (command === process.execPath && opts.cwd === baseDir) {
          measuredBase = git('-C', fixtureCheckout, 'rev-parse', 'HEAD');
        }
        if (command === 'npm' && opts.cwd === P.runDir) {
          basePresentAtPrInstall = fs.existsSync(fixtureCheckout);
        }
        return fakeExec(command, args, opts);
      };
      const result = await runVerify(input(), f.seams);
      expect(actualAdd).toMatchObject({ status: 0 });
      expect(measuredBase).toBe(interrupted ? undefined : base);
      expect(basePresentAtPrInstall).toBe(false);
      expect(result).toMatchObject({
        kind: 'record', record: { outcome: 'success', switchedOff: { status: interrupted ? 'unmeasurable' : 'measured' } },
      });
      expect(actualRemove).toMatchObject({ status: 0 });
      expect(fs.existsSync(fixtureCheckout)).toBe(false);
      expect(fs.existsSync(path.join(paths.bare, 'worktrees', 'base-checkout'))).toBe(false);
    } finally {
      SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'orchestrator.test.ts' });
    }
  });

  it('a failing evaluation is unmeasurable, re-measured once, and never changes the outcome', async () => {
    const f = fake({ universe: { head: 'fail', main: ['a'] } });
    const r = await runVerify(input(), f.seams);
    expect(r.kind).toBe('record');
    if (r.kind !== 'record') return;
    expect(r.record.outcome).toBe('success');
    expect(r.record.switchedOff).toEqual({ status: 'unmeasurable', added: [], left: [] });
    expect(f.execCalls.filter((c) => c.command === process.execPath)).toHaveLength(3);
  });

  it('keeps the result unmeasurable when guarded base checkout fails, without installing in it', async () => {
    const f = fake({
      universe: { head: ['a'], main: ['a'] },
      gitOverride: (args) => args[0] === 'worktree' && args[1] === 'add' && args[4] === BASE
        ? { status: 1, stdout: '', stderr: 'checkout refused', timedOut: false }
        : otherPackages(args),
    });
    const r = await runVerify(input(), f.seams);
    expect(r.kind).toBe('record');
    if (r.kind !== 'record') return;
    expect(r.record.switchedOff).toEqual({ status: 'unmeasurable', added: [], left: [] });
    expect(f.execCalls.filter((c) => c.command === 'npm')).toHaveLength(1);
    const baseDir = f.gitCalls.find(({ args }) => args[0] === 'worktree' && args[1] === 'add' && args[4] === BASE)!.args[3];
    expect(f.gitCalls.some(({ args }) => args[0] === 'worktree' && args[1] === 'remove' && args[2] === baseDir)).toBe(true);
    expect(f.dirs.has(baseDir)).toBe(false);
  });
});

describe('runVerify: the switched-off step respects the run (second pass, finding 5)', () => {
  it('a failing main evaluation is re-measured once without a second checkout or install', async () => {
    const f = fake({ universe: { head: ['a'], main: 'fail' }, gitOverride: otherPackages });
    let prInstallStarted = false;
    const exec = f.seams.exec;
    f.seams.exec = (command, args, opts) => {
      if (command === 'npm' && opts.cwd === P.runDir) prInstallStarted = true;
      if (command === process.execPath && opts.cwd !== P.runDir) expect(prInstallStarted).toBe(false);
      return exec(command, args, opts);
    };
    const r = await runVerify(input(), f.seams);
    expect(prInstallStarted).toBe(true);
    expect(r.kind).toBe('record');
    if (r.kind !== 'record') return;
    expect(r.record.switchedOff?.status).toBe('unmeasurable');
    expect(r.record.outcome).toBe('success');
    expect(f.gitCalls.filter(({ args }) => args[0] === 'worktree' && args[1] === 'add' && args[4] === BASE)).toHaveLength(1);
    expect(f.execCalls.filter((c) => c.command === 'npm')).toHaveLength(2); // main's install and the run's, once
    expect(f.execCalls.filter((c) => c.command === process.execPath)).toHaveLength(2); // main twice, without evaluating the head
  });
});

describe('main failed-file diagnostic', () => {
  const files = [TEST_FILES[0], TEST_FILES[2]];
  const selected = (paths = files) => input({ pr: 0, kind: 'main', baseSha: HEAD, mainFailureFiles: paths });
  it('runs only the named files with their lane configs and produces no full record', async () => {
    const f = fake();
    const result = await runVerify(selected(), f.seams);
    expect(f.shardLists).toEqual([{ lane: 'unit', files: [files[0]] }, { lane: 'e2e', files: [files[1]] }]);
    expect(result).toMatchObject({ kind: 'main-focus', outcome: 'passed', files, headSha: HEAD });
    expect(result).not.toHaveProperty('record');
  });
  it('recognizes a reproduced failure', async () => {
    const f = fake({ laneStatuses: { e2e: ['failed'] } });
    expect(await runVerify(selected(), f.seams)).toMatchObject({ kind: 'main-focus', outcome: 'failed' });
  });
  it('requires the reporter sidecar even when a test failed', async () => {
    const f = fake({ laneStatuses: { e2e: ['failed'] } });
    const read = f.seams.fs.readFile;
    f.seams.fs.readFile = name => name.endsWith('e2e-focus.json.errors') ? null : read(name);
    expect(await runVerify(selected(), f.seams)).toMatchObject({ kind: 'main-focus', outcome: 'inconclusive' });
  });
  it('rejects absent, skipped, unhandled and incomplete evidence', async () => {
    for (const [opts, paths] of [
      [{}, ['tests/unit/missing.test.ts']], [{ laneStatuses: { unit: ['skipped'] } }, files],
      [{ unhandled: { unit: 1 } }, files], [{ npmCiStatus: 1 }, files],
      [{ laneFiles: { unit: { 'tests/unit/other.test.ts': ['passed'] } } }, files],
    ] as [FakeOpts, string[]][]) {
      expect(await runVerify(selected(paths), fake(opts).seams)).toMatchObject({ kind: 'main-focus', outcome: 'inconclusive' });
    }
  });
});

describe('runVerify — unit files that share test processes (monitoring.localVerify.laneShards.shareProcesses)', () => {
  const LIST = 'tests/setup/shared-process-files.json';
  const OFF = path.join(path.dirname(P.durationsPath), 'shared-process-off.json');
  const [one, two, bad, alone] = ['one', 'two', 'bad', 'alone'].map((n) => `tests/unit/share-${n}.test.ts`);
  const unit = (over: Record<string, string[]> = {}) => ({ 'tests/unit/a.test.ts': ['passed'], [one]: ['passed'], [two]: ['passed'], [bad]: ['passed'], [alone]: ['passed'], ...over });
  const listed = { [LIST]: JSON.stringify(['tests/unit/a.test.ts', one, two, bad]) };
  const on = (o: Parameters<typeof input>[0] = {}) => input({ laneShards: { shareProcesses: true }, ...o });
  const unitCalls = (f: ReturnType<typeof fake>) => f.execCalls.filter((c) => c.command.endsWith('vitest') && c.args.includes('vitest.config.ts'))
    .map((c) => ({ shared: c.args.includes('--no-isolate'), files: c.args.filter((a) => a.startsWith('tests/unit/')), env: c.env, out: c.args.find((a) => a.startsWith('--outputFile='))!.slice(13) }));
  /** The shared process answers with `results` instead; a process of its own answers as the lane does. */
  const shareAnswers = (f: ReturnType<typeof fake>, results: Record<string, string[]>, o: { status?: number; unhandled?: number; leaks?: object[] } = {}) => {
    const exec = f.seams.exec;
    f.seams.exec = async (command, args, opts) => {
      const r = await exec(command, args, opts);
      if (!args.includes('--no-isolate')) return r;
      f.files.set(args.find((a) => a.startsWith('--outputFile='))!.slice(13), vitestReportMany(results));
      if (o.unhandled !== undefined) f.files.set(opts.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE!, JSON.stringify({ v: 1, unhandledErrors: o.unhandled, messages: [] }));
      if (o.leaks) f.files.set(opts.env.LOCAL_VERIFY_SHARED_LEAKS_FILE!, o.leaks.map((l) => JSON.stringify(l)).join('\n'));
      return { ...r, status: o.status ?? 0 };
    };
  };

  it('runs the listed files together first and every other file, also a changed one, in a process of its own', async () => {
    const f = fake({ laneFiles: { unit: unit() }, runFiles: listed });
    const r = await runVerify(on(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    const calls = unitCalls(f);
    expect(calls.map((c) => [c.shared, c.files])).toEqual([[true, [bad, one, two].sort()], [false, ['tests/unit/a.test.ts', alone]]]);
    expect(calls[0].env.LOCAL_VERIFY_SHARED_LEAKS_FILE).toBeTruthy();
    expect(calls[1].env.LOCAL_VERIFY_SHARED_LEAKS_FILE).toBeUndefined();
    expect(f.files.has(OFF)).toBe(false);
  });
  it('off, or the check of main: one process per file as before', async () => {
    const off = fake({ laneFiles: { unit: unit() }, runFiles: listed });
    await runVerify(input(), off.seams);
    expect(unitCalls(off).some((c) => c.shared)).toBe(false);
    const main = fake({ laneFiles: { unit: unit() }, runFiles: listed });
    await runVerify(on({ kind: 'main', pr: 0, baseSha: HEAD, isolation: undefined }), main.seams);
    expect(unitCalls(main).length).toBeGreaterThan(0);
    expect(unitCalls(main).some((c) => c.shared)).toBe(false);
  });
  it('a run that records what each file reads never shares, so every file has a complete list', async () => {
    const f = fake({ laneFiles: { unit: unit() }, runFiles: listed });
    await runVerify({ ...on(), baseEnv: { ...on().baseEnv, INSTAR_TEST_INPUTS: '/records' } }, f.seams);
    expect(unitCalls(f).map((c) => c.shared)).toEqual([false]);
    expect(unitCalls(f)[0].env.INSTAR_TEST_INPUTS).toBe('/records');
  });
  it('a file that is red only when shared runs again alone in the same run, does not fail it, and is off the list next time', async () => {
    const f = fake({ laneFiles: { unit: unit() }, runFiles: listed });
    shareAnswers(f, { [one]: ['passed'], [two]: ['passed'], [bad]: ['failed'] }, { status: 1 });
    const r = await runVerify(on(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('success');
    expect(unitCalls(f)[1].files).toEqual(['tests/unit/a.test.ts', alone, bad].sort());
    expect(JSON.parse(f.files.get(OFF)!)).toEqual({ [bad]: 'passes only in a process of its own' });
    const next = fake({ laneFiles: { unit: unit() }, runFiles: listed });
    next.files.set(OFF, f.files.get(OFF)!);
    await runVerify(on(), next.seams);
    expect(unitCalls(next)[0].files).toEqual([one, two].sort());
  });
  it('a real fault stays red: the run fails by the result of the process of its own', async () => {
    const f = fake({ laneFiles: { unit: unit({ [bad]: ['failed'] }) }, runFiles: listed, rerun: { [bad]: ['failed'] } });
    const r = await runVerify(on(), f.seams);
    expect(r.kind === 'record' && r.record.outcome).toBe('failure');
    expect(f.files.has(OFF)).toBe(false);
  });
  it('an error outside every test, or a failed exit no file explains: nothing of the shared process counts', async () => {
    const all = { [one]: ['passed'], [two]: ['passed'], [bad]: ['passed'] };
    for (const o of [{ unhandled: 1 }, { status: 1 }]) {
      const f = fake({ laneFiles: { unit: unit() }, runFiles: listed });
      shareAnswers(f, all, o);
      const r = await runVerify(on(), f.seams);
      expect(r.kind === 'record' && r.record.outcome).toBe('success');
      expect(unitCalls(f)[1]).toMatchObject({ shared: false, files: [] }); // no names: the whole lane
    }
  });
  it('a file that leaves something behind is off the list from the next run on', async () => {
    const f = fake({ laneFiles: { unit: unit() }, runFiles: listed });
    shareAnswers(f, { [one]: ['passed'], [two]: ['passed'], [bad]: ['passed'] }, { leaks: [{ file: two, left: ['environment X'] }, { file: 'tests/unit/not-there.test.ts', left: ['x'] }] });
    await runVerify(on(), f.seams);
    expect(JSON.parse(f.files.get(OFF)!)).toEqual({ [two]: 'left behind: environment X' });
  });
  it('a listed file that is red in the check of main is off the list', async () => {
    const f = fake({ laneFiles: { unit: unit({ [bad]: ['failed'] }) }, runFiles: listed, rerun: { [bad]: ['failed'] } });
    await runVerify(on({ kind: 'main', pr: 0, baseSha: HEAD, isolation: undefined }), f.seams);
    expect(JSON.parse(f.files.get(OFF)!)).toEqual({ [bad]: 'red in the check of main' });
  });
});
