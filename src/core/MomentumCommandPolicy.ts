/**
 * Project Momentum command-check policy (docs/specs/project-momentum-registry-additions.md §5.2), pure.
 *
 * An ALLOWLIST of exact command shapes, never a denylist. Anything not listed is refused, and a refusal
 * is couldn't-check, never a failed check. The listed shapes:
 *
 *   vitest  run <test files...> [-t <name> | --testNamePattern=<name>]
 *   jest    <test files...>     [-t <name> | --testNamePattern=<name>]
 *   tsc     --noEmit [-p <tsconfig or dir>]
 *   eslint  <paths...> [--max-warnings=<n>]
 *
 * written either as `npx <tool> ...` (no npx flags at all, so nothing is fetched from the network) or as
 * `<tool> ...`. The runner always runs the tool's binary from the project's own `node_modules/.bin`, never
 * through npx. Test runs get a JSON reporter appended, so a pass can be proven to have run tests.
 *
 * Every file or path argument must be a plain relative path inside the project tree (no `..` escape, no
 * absolute path, no attached short-flag values), and must not be one of the agent's secret or config files.
 * The runner then re-checks each one against its real path (symlinks resolved) before running.
 */
import path from 'node:path';

export type CheckTool = 'vitest' | 'jest' | 'tsc' | 'eslint';

export interface PlannedCommand {
  tool: CheckTool;
  /** Arguments for the tool's own binary (never includes the binary itself). */
  args: string[];
  /** Relative paths the runner must re-check against their real path inside the tree. */
  paths: string[];
  /** Test files named (a test run must name at least one). */
  testFiles: string[];
  cwd: string;
  heavy: boolean;
  lane: 'suite' | 'targeted';
  /** A pass needs a reported test count above zero. */
  requiresTestCount: boolean;
}

export type CommandPlan = ({ ok: true } & PlannedCommand) | { ok: false; reason: string };

const TOOLS: ReadonlySet<string> = new Set(['vitest', 'jest', 'tsc', 'eslint']);
const TEST_FILE_RE = /\.(test|spec)\.[cm]?[jt]sx?$/;
const SECRET_PATTERNS: RegExp[] = [
  /(^|\/)\.instar(\/|$)/, /(^|\/)\.claude(\/|$)/, /(^|\/)\.codex(\/|$)/, /(^|\/)\.gemini(\/|$)/, /(^|\/)\.git(\/|$)/,
  /(^|\/)\.env(\.|$)/, /\.(pem|key|p12|pfx)$/i, /(^|\/)id_(rsa|ed25519|ecdsa)(\.pub)?$/, /(^|\/)\.ssh(\/|$)/, /(^|\/)\.aws(\/|$)/,
  /(^|\/)\.netrc$/, /(^|\/)\.npmrc$/, /secret/i, /credential/i,
];

/** A plain relative path inside the tree, never a secret or config file. Returns the reason it fails, or null. */
export function pathProblem(rel: string): string | null {
  if (!rel || rel.length > 512 || rel.includes('\0')) return 'bad-path';
  if (path.isAbsolute(rel) || rel.startsWith('-') || rel.includes('\\')) return 'path-outside-project';
  const norm = path.posix.normalize(rel);
  if (norm === '..' || norm.startsWith('../') || norm.startsWith('/')) return 'path-outside-project';
  if (/[*?[\]{}$`|;&<>]/.test(rel)) return 'glob-or-shell-character';
  if (SECRET_PATTERNS.some((re) => re.test(norm))) return 'secret-path-refused';
  return null;
}

/** Plan a command check, or refuse it. `projectDir` is the project's working tree on the origin machine. */
export function planCommandCheck(spec: unknown, projectDir: string): CommandPlan {
  const s = spec as { argv?: unknown } | null;
  if (!s || !Array.isArray(s.argv) || s.argv.length === 0 || s.argv.length > 64 || !s.argv.every((x) => typeof x === 'string' && x.length > 0 && x.length <= 512 && !x.includes('\0'))) {
    return { ok: false, reason: 'command-not-an-argv-array' };
  }
  if (!path.isAbsolute(projectDir)) return { ok: false, reason: 'project-dir-unknown' };
  let argv = [...(s.argv as string[])];
  if (argv[0] === 'npx') {
    // No npx flags at all: `--package=x`, `-y`, `--yes` and friends would fetch and run code from the network.
    if (!argv[1] || argv[1].startsWith('-')) return { ok: false, reason: 'npx-flags-refused' };
    argv = argv.slice(1);
  }
  const tool = argv[0];
  if (!TOOLS.has(tool)) return { ok: false, reason: `command-not-on-allowlist:${path.basename(tool).slice(0, 40)}` };
  const rest = argv.slice(1);
  const cwd = path.resolve(projectDir);
  const paths: string[] = [];
  const testFiles: string[] = [];
  const out: string[] = [];

  const takeName = (i: number): { next: number; err?: string } => {
    const a = rest[i];
    if (a === '-t') {
      const v = rest[i + 1];
      if (v === undefined || v.startsWith('-') || v.length > 200) return { next: i, err: 'bad-test-name' };
      out.push('-t', v);
      return { next: i + 2 };
    }
    if (a.startsWith('--testNamePattern=') && a.length <= 220) { out.push(a); return { next: i + 1 }; }
    return { next: i, err: `flag-not-allowed:${a.slice(0, 40)}` };
  };

  if (tool === 'vitest' || tool === 'jest') {
    let i = 0;
    if (tool === 'vitest') {
      if (rest[0] !== 'run') return { ok: false, reason: 'vitest-needs-run' };
      out.push('run');
      i = 1;
    }
    while (i < rest.length) {
      const a = rest[i];
      if (a.startsWith('-')) {
        const r = takeName(i);
        if (r.err) return { ok: false, reason: r.err };
        i = r.next;
        continue;
      }
      const p = pathProblem(a);
      if (p) return { ok: false, reason: p };
      if (!TEST_FILE_RE.test(a)) return { ok: false, reason: 'not-a-test-file' };
      testFiles.push(a); paths.push(a); out.push(a);
      i++;
    }
    // An empty list runs the whole suite: refuse it.
    if (testFiles.length === 0) return { ok: false, reason: 'empty-test-file-list' };
    // A JSON reporter, so a pass can be proven to have run at least one test.
    out.push(...(tool === 'vitest' ? ['--reporter=json'] : ['--json']));
    return { ok: true, tool, args: out, paths, testFiles, cwd, heavy: true, lane: testFiles.length > 5 ? 'suite' : 'targeted', requiresTestCount: true };
  }

  if (tool === 'tsc') {
    if (!rest.includes('--noEmit')) return { ok: false, reason: 'tsc-needs-noEmit' };
    for (let i = 0; i < rest.length; i++) {
      const a = rest[i];
      if (a === '--noEmit') { out.push(a); continue; }
      if (a === '-p' || a === '--project') {
        const v = rest[i + 1];
        const p = v === undefined ? 'bad-path' : pathProblem(v);
        if (p) return { ok: false, reason: p };
        out.push('-p', v as string); paths.push(v as string); i++;
        continue;
      }
      return { ok: false, reason: `flag-not-allowed:${a.slice(0, 40)}` };
    }
    return { ok: true, tool, args: out, paths, testFiles, cwd, heavy: false, lane: 'targeted', requiresTestCount: false };
  }

  // eslint
  for (const a of rest) {
    if (/^--max-warnings=\d{1,4}$/.test(a)) { out.push(a); continue; }
    if (a.startsWith('-')) return { ok: false, reason: `flag-not-allowed:${a.slice(0, 40)}` };
    const p = pathProblem(a);
    if (p) return { ok: false, reason: p };
    paths.push(a); out.push(a);
  }
  if (paths.length === 0) return { ok: false, reason: 'eslint-needs-paths' };
  return { ok: true, tool: 'eslint', args: out, paths, testFiles, cwd, heavy: false, lane: 'targeted', requiresTestCount: false };
}

/** Names never passed to a check, even if allowlisted: they would hand it the agent's own authority. */
const NEVER_PASS = /^(INSTAR_.*|.*(SECRET|TOKEN|PASSWORD|PASSWD|API_KEY|APIKEY|PRIVATE_KEY|SESSION|COOKIE|CREDENTIAL|AUTH).*|NODE_OPTIONS|npm_config_.*|LD_PRELOAD|DYLD_.*)$/i;
const NAME_RE = /^[A-Z_][A-Z0-9_]{0,63}$/;

/**
 * Build the check's environment from an allowlist of NAMES (set by the project session, stored 0600 on the
 * origin machine), reading values at run time. A minimal base is always included so tools can start.
 * Secret-like and loader-hijack names are dropped even if allowlisted.
 */
export function buildCheckEnv(allowlist: ReadonlyArray<string>, source: Readonly<Record<string, string | undefined>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const n of ['PATH', 'HOME', 'LANG', 'TZ']) if (source[n] !== undefined) out[n] = source[n] as string;
  for (const n of allowlist) {
    if (!NAME_RE.test(n) || NEVER_PASS.test(n)) continue;
    const v = source[n];
    if (v !== undefined) out[n] = v;
  }
  out.CI = '1';
  return out;
}

export interface TestCount { total: number; failed: number }

/** Read the test count from a vitest `--reporter=json` or jest `--json` report in the output, or null when none. */
export function readTestCount(output: string): TestCount | null {
  const t = /"numTotalTests"\s*:\s*(\d+)/.exec(output);
  const f = /"numFailedTests"\s*:\s*(\d+)/.exec(output);
  if (!t) return null;
  return { total: Number(t[1]), failed: f ? Number(f[1]) : 0 };
}

/**
 * A failed run is couldn't-check (environment) only when no test result was reported and the output carries a
 * known tool authentication error line; anything else is a real failure.
 */
export function classifyFailure(exitCode: number | null, outputTail: string, reported: TestCount | null): 'failed' | 'couldnt-check:environment' | 'couldnt-check:timeout' {
  if (exitCode === null) return 'couldnt-check:timeout';
  if (!reported && /^(npm ERR! code E40[13]|error: authentication (failed|required)|fatal: Authentication failed|Error: (Unauthorized|Forbidden): )/m.test(outputTail)) return 'couldnt-check:environment';
  return 'failed';
}
