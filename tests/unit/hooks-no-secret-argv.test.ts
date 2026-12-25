/**
 * The session-start and compaction-recovery hooks keep the agent's bearer
 * token out of every curl argument list and out of a `bash -x` trace.
 *
 * Before this change they ran `curl -H "Authorization: Bearer <token>" ...`, so
 * any local user could read the token from a process listing. They now call
 * ir_curl, which hands the header lines to curl on stdin (`--header @-`).
 *
 * Each hook (the shipped template and the copy PostUpdateMigrator writes) runs
 * offline against a recording stand-in for curl (NOT the shared test prelude,
 * which rewrites argv). The token is a dummy canary. The environment is built
 * from scratch: an isolated HOME, a fixed PATH and only the INSTAR_* variables
 * the hooks read; nothing from the real process environment is passed through.
 *
 * Writer lifecycle: compaction-recovery backgrounds its compaction-resume POST (`ir_curl ... &`),
 * so the hook's bash can exit while the recording curl is still writing. Every run therefore hands
 * the hook an extra inherited pipe (fd 3). Every process the hook starts holds it until it exits,
 * so the pipe closing is the proof that every writer is done: no signals, sleeps or retries. Calls
 * are read only after that, and a run folder is removed only after that, on every path (pass,
 * rejection, timeout). tmux is a stub (the compaction branch needs a session name), so the run
 * never reads the machine's real tmux server and the background POST happens on every machine.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { waitDeadlineMs } from '../helpers/loadScale.js';
import { writeStandInScript } from '../helpers/standInScript.js';

// Dummy canary: distinctive, never a real value.
const CANARY = 'canary-token-XYZ';
const PYTHON_DIR = path.dirname(execFileSync('/bin/sh', ['-c', 'command -v python3']).toString().trim());

const tmpDirs: string[] = [];
/**
 * Hook runs whose process started: a folder is removed only once the completion pipe proves every
 * writer exited. A folder whose process never started is in tmpDirs (nothing can write into it).
 */
const runs: Array<{ dir: string; writersExited: Promise<void>; release?: () => void }> = [];
/** How long teardown waits for a run's writers before it FAILS and leaves the folder (never deletes under a writer). */
const TEARDOWN_WAIT_MS = 30_000;
afterEach(async () => {
  // On every path, a pass, a rejection or a timeout, wait for the writers before removing their folder.
  const stuck: string[] = [];
  for (const r of runs.splice(0)) {
    r.release?.(); // a writer gated on the release pipe can always finish
    let timer: NodeJS.Timeout | undefined;
    const done = await Promise.race([
      r.writersExited.then(() => true),
      new Promise<false>((resolve) => { timer = setTimeout(() => resolve(false), TEARDOWN_WAIT_MS); }),
    ]);
    clearTimeout(timer);
    if (done) SafeFsExecutor.safeRmSync(r.dir, { recursive: true, force: true, operation: 'hooks-no-secret-argv:test-cleanup' });
    else stuck.push(r.dir);
  }
  for (const dir of tmpDirs.splice(0)) {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'hooks-no-secret-argv:test-cleanup' });
  }
  if (stuck.length) throw new Error(`hook writers still running after ${TEARDOWN_WAIT_MS} ms; folders left in place: ${stuck.join(', ')}`);
});

/** How long a run may wait for its writers before it FAILS (a failure bound, never a proof). */
const WRITERS_DEADLINE_MS = waitDeadlineMs(20_000);

/** Test control of a run: a release pipe the hook reads on fd 4, and barriers the test can await. */
interface RunControl {
  /**
   * Resolves when the hook writes "ready" on fd 3, even after bash exited (fd 3 drains to its end).
   * Rejects when the run fails or fd 3 closes without the line. Handled at creation.
   */
  ready?: Promise<void>;
  /** Resolves with bash's exit code when the hook's own bash has exited; rejects on a spawn failure. Handled at creation. */
  exited?: Promise<number | null>;
  /** Releases the fd 4 readers: writes a line and closes the pipe. Safe to call more than once. */
  release?: () => void;
}

interface CurlCall {
  argv: string;
  // Presence flag only: the stub never writes curl's environment to disk.
  envHasCanary: boolean;
  headers: string;
  url: string;
}

interface RunResult {
  stdout: string;
  stderr: string;
  calls: CurlCall[];
}

function generated(name: 'session-start' | 'compaction-recovery', projectDir: string): string {
  const migrator = new PostUpdateMigrator({
    projectDir,
    stateDir: path.join(projectDir, '.instar'),
    port: 49999,
    hasTelegram: true,
    projectName: 'test-agent',
  });
  return (migrator as unknown as { getHookContent(n: string): string }).getHookContent(name);
}

interface RunOptions {
  trace?: boolean;
  input?: string;
  noTmux?: boolean;
  /**
   * Writers bound: past it the run FAILS. A controlled run arms it only once ready AND bash's exit are
   * both seen; an uncontrolled run arms it at spawn.
   */
  deadlineMs?: number;
  /** Controlled runs only: the real safety bound from spawn; past it, with ready or bash's exit still missing, startup FAILS. */
  startupMs?: number;
  /**
   * Controlled runs only: armed when the FIRST startup barrier is observed; past it with the other still
   * missing, startup FAILS. Deterministic ordering for tests of exactly one missing barrier.
   */
  startupGraceMs?: number;
  control?: RunControl;
  /** Harness tests: a directory stands at the call's argv path, so the stub's checked argv write fails for any user. */
  blockArgvWrite?: boolean;
  /** Harness tests: a failing `env` stand-in, so the stub's checked env capture fails. */
  failingEnv?: boolean;
  /** Harness tests: the shell to spawn (a missing path makes the spawn itself fail). */
  bashPath?: string;
}

function run(
  script: string | ((dir: string) => string),
  opts: RunOptions = {},
): Promise<RunResult> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hooks-no-argv-'));
  tmpDirs.push(dir); // moved to `runs` only once a process exists that could write into it
  const bin = path.join(dir, 'bin');
  const log = path.join(dir, 'log');
  const home = path.join(dir, 'home');
  fs.mkdirSync(bin);
  fs.mkdirSync(log);
  fs.mkdirSync(home);
  fs.mkdirSync(path.join(dir, '.instar'));
  fs.writeFileSync(path.join(dir, '.instar', 'config.json'), JSON.stringify({ port: 49999, projectName: 'test-agent' }));

  // Recording curl: argv one per line, a true/false flag for whether its
  // environment holds the canary, stdin (the header lines), then a canned
  // answer: "200" for the health probe, "{}" for everything else.
  // A call folder is claimed with mkdir; only a collision (the folder exists) moves on, any other
  // failure is recorded and fails the run. "done" is written LAST: a folder without it is incomplete.
  writeStandInScript(path.join(bin, 'curl'), `#!/bin/bash
i=0
while :; do
  d='${log}'/call-$i
  if mkdir "$d" 2>/dev/null; then break; fi
  if [ ! -d "$d" ]; then echo "mkdir failed: call-$i" >> '${log}'/stub-errors; exit 97; fi
  i=$((i+1))
  if [ "$i" -ge 1000 ]; then echo "no free call slot" >> '${log}'/stub-errors; exit 97; fi
done
bad() { echo "write failed: $1" >> '${log}'/stub-errors; exit 97; }
${opts.blockArgvWrite ? 'mkdir "$d/argv"\n' : ''}printf '%s\\n' "$@" > "$d/argv" || bad argv
envout=$(env) || { echo "env failed" >> '${log}'/stub-errors; exit 97; }
case "$envout" in *'${CANARY}'*) echo 1 ;; *) echo 0 ;; esac > "$d/env" || bad env
cat > "$d/stdin" || bad stdin
url=''
for a in "$@"; do case "$a" in http*) url="$a" ;; esac; done
printf '%s' "$url" > "$d/url" || bad url
case "$url" in
  */health) printf '200' ;;
  *) printf '{}' ;;
esac
: > "$d/done" || bad done
exit 0
`);
  // tmux stand-in, ALWAYS present: a fixed session name for display-message (or, with noTmux, no
  // session: it fails), failure for anything else. Never the machine's real tmux server
  // (TMUX_TMPDIR below points at an empty folder as well).
  writeStandInScript(path.join(bin, 'tmux'), opts.noTmux ? `#!/bin/bash
exit 1
` : `#!/bin/bash
case "$1" in display-message) printf 'hooks-test\\n' ;; *) exit 1 ;; esac
`);
  fs.mkdirSync(path.join(dir, 'tmux'));
  if (opts.failingEnv) writeStandInScript(path.join(bin, 'env'), '#!/bin/bash\nexit 1\n');

  const hookPath = path.join(dir, 'hook.sh');
  fs.writeFileSync(hookPath, typeof script === 'string' ? fs.readFileSync(script, 'utf8') : script(dir), { mode: 0o755 });

  const env: Record<string, string> = {
    PATH: `${bin}:${PYTHON_DIR}:/usr/bin:/bin:/usr/sbin:/sbin`,
    HOME: home,
    TMPDIR: dir,
    LANG: 'C',
    CLAUDE_PROJECT_DIR: dir,
    INSTAR_AUTH_TOKEN: CANARY,
    INSTAR_AGENT_ID: 'test-agent',
    INSTAR_PORT: '49999',
    INSTAR_TELEGRAM_TOPIC: '4242',
    TMUX_TMPDIR: path.join(dir, 'tmux'),
  };
  const args = opts.trace ? ['-x', hookPath] : [hookPath];
  // /bin/bash on purpose: installed hooks run under it, and on macOS it is bash 3.2.
  // fd 3 is the completion pipe: inherited by the hook and everything it starts, background
  // jobs included; it reaches end-of-file only when the last of them exits. fd 4 (only with a
  // control) is the release pipe the test writes to; nothing here opens a FIFO synchronously.
  const ctl = opts.control;
  const stdio: Array<'pipe'> = ctl ? ['pipe', 'pipe', 'pipe', 'pipe', 'pipe'] : ['pipe', 'pipe', 'pipe', 'pipe'];
  let settled = false;
  let startupTimer: NodeJS.Timeout | undefined;
  let graceTimer: NodeJS.Timeout | undefined;
  let deadline: NodeJS.Timeout | undefined;
  const clearTimers = () => {
    clearTimeout(startupTimer); clearTimeout(graceTimer); clearTimeout(deadline);
    startupTimer = undefined; graceTimer = undefined; deadline = undefined;
  };
  let resolveOutcome!: (r: RunResult) => void;
  let rejectOutcome!: (e: Error) => void;
  const outcome = new Promise<RunResult>((res, rej) => { resolveOutcome = res; rejectOutcome = rej; });
  // Handled at creation: a test that awaits a barrier first still sees this rejection when it awaits the
  // outcome, and a spawn failure that rejects everything at once is never an unhandled rejection.
  outcome.catch(() => {});
  let readySeen = false;
  let readyHit: () => void = () => {};
  let readyMiss: (e: Error) => void = () => {};
  let exitedHit: (c: number | null) => void = () => {};
  let exitedMiss: (e: Error) => void = () => {};
  if (ctl) {
    ctl.ready = new Promise<void>((res, rej) => { readyHit = res; readyMiss = rej; });
    ctl.exited = new Promise<number | null>((res, rej) => { exitedHit = res; exitedMiss = rej; });
    ctl.ready.catch(() => {});
    ctl.exited.catch(() => {});
  }
  // Every terminal path goes through fail() or the one resolve in finish(); both clear every timer.
  const fail = (e: Error) => {
    if (settled) return;
    settled = true;
    clearTimers();
    readyMiss(e); // no effect once ready has resolved
    // An exit wait still pending is released with the failure, so no caller stays blocked on a barrier
    // the failed run will not deliver. A genuine exit code already observed stays (a settled promise
    // ignores this). This is a promise rejection only: it never signals writersDone (EOF alone does).
    exitedMiss(e);
    rejectOutcome(e);
  };

  let child: ChildProcess;
  try {
    child = spawn(opts.bashPath ?? '/bin/bash', args, { cwd: dir, env, stdio });
  } catch (e) {
    exitedMiss(e as Error);
    fail(e as Error); // no process: the folder stays in tmpDirs and is removed as before
    return outcome;
  }
  // A process may now exist: the folder waits for the completion proof before removal.
  let writersDone!: () => void;
  const writersExited = new Promise<void>((res) => { writersDone = res; });
  const releasePipe = ctl ? child.stdio[4] as NodeJS.WritableStream & { destroyed?: boolean; writableEnded?: boolean } : null;
  const release = () => { if (releasePipe && !releasePipe.writableEnded && !releasePipe.destroyed) releasePipe.end('go\n'); };
  tmpDirs.splice(tmpDirs.indexOf(dir), 1);
  runs.push({ dir, writersExited, release: ctl ? release : undefined });

  const completion = child.stdio[3] as NodeJS.ReadableStream;
  let stdout = '';
  let stderr = '';
  let completionText = '';
  // Every barrier must be met before the calls are read: completion EOF (all writers gone),
  // bash's own exit, and both output streams drained to their end.
  const barriers = { completionEnd: false, stdoutEnd: false, stderrEnd: false, exit: false };
  let exitCode: number | null = null;
  let exitSignal: NodeJS.Signals | null = null;
  if (ctl) {
    ctl.release = release;
    releasePipe!.on('error', (e: Error) => fail(new Error(`release pipe failed: ${e.message}`)));
  }

  const writersMs = opts.deadlineMs ?? WRITERS_DEADLINE_MS;
  const startupMs = opts.startupMs ?? WRITERS_DEADLINE_MS;
  const armWriters = () => {
    deadline = setTimeout(() => fail(new Error(`hook writers still running after ${writersMs} ms`)), writersMs);
  };
  // A controlled run's writers bound starts only when BOTH startup barriers are met; until then the
  // startup bound holds, so exactly one missing barrier still fails, with its own message.
  const startupFailure = (ms: number) => new Error(
    `hook startup incomplete after ${ms} ms: ready ${readySeen ? 'seen' : 'missing'}, bash exit ${barriers.exit ? 'seen' : 'missing'}`,
  );
  const startupStep = () => {
    if (!ctl || settled || startupTimer === undefined) return;
    if (readySeen && barriers.exit) {
      clearTimeout(startupTimer); clearTimeout(graceTimer);
      startupTimer = undefined; graceTimer = undefined;
      armWriters();
      return;
    }
    // Exactly one barrier observed: the grace bound (if asked for) starts from it.
    const grace = opts.startupGraceMs;
    if (grace !== undefined && graceTimer === undefined && (readySeen || barriers.exit)) {
      graceTimer = setTimeout(() => fail(startupFailure(grace)), grace);
    }
  };
  const finish = () => {
    if (settled || !Object.values(barriers).every(Boolean)) return;
    if (exitSignal !== null || exitCode !== 0) { fail(new Error(`hook exited unexpectedly: code ${exitCode}, signal ${exitSignal}`)); return; }
    if (ctl && !readySeen) { fail(new Error('controlled run ended without a ready line')); return; }
    try {
      const calls = readRecordings(log);
      settled = true;
      clearTimers();
      resolveOutcome({ stdout, stderr, calls });
    } catch (e) { fail(e as Error); }
  };
  child.on('error', (e) => {
    if (child.pid === undefined) { writersDone(); exitedMiss(e); } // it never started: nothing can be writing
    fail(e);
  });
  child.on('exit', (code, signal) => {
    if (child.pid === undefined) return; // a spawn failure: the 'error' path owns every outcome
    exitCode = code; exitSignal = signal; barriers.exit = true;
    exitedHit(code);
    startupStep();
    finish();
  });
  child.stdout!.on('data', (c) => { stdout += c.toString(); });
  child.stderr!.on('data', (c) => { stderr += c.toString(); });
  child.stdout!.on('error', (e) => fail(new Error(`stdout failed: ${e.message}`)));
  child.stderr!.on('error', (e) => fail(new Error(`stderr failed: ${e.message}`)));
  child.stdout!.on('end', () => { barriers.stdoutEnd = true; finish(); });
  child.stderr!.on('end', () => { barriers.stderrEnd = true; finish(); });
  completion.on('data', (c: Buffer) => {
    completionText += c.toString();
    if (ctl && !readySeen && completionText.split('\n').includes('ready')) {
      readySeen = true;
      readyHit();
      startupStep();
      finish();
    }
  });
  completion.on('error', (e: Error) => fail(new Error(`completion pipe failed: ${e.message}`)));
  completion.on('end', () => {
    barriers.completionEnd = true;
    writersDone();
    // A spawn failure's own error rejects ready (the 'error' path); only a started run misses it here.
    if (ctl && !readySeen && child.pid !== undefined) readyMiss(new Error('completion pipe closed without a ready line'));
    finish();
  });
  if (ctl) {
    startupTimer = setTimeout(() => fail(startupFailure(startupMs)), startupMs);
  } else {
    armWriters();
  }
  child.stdin!.on('error', () => {});
  child.stdin!.end(opts.input ?? '{"source":"startup"}');
  return outcome;
}

/** Read every call, refusing an incomplete recording or a stub error (never treated as clean). */
function readRecordings(log: string): CurlCall[] {
  const errors = path.join(log, 'stub-errors');
  if (fs.existsSync(errors)) throw new Error(`curl stand-in failed: ${fs.readFileSync(errors, 'utf8').trim()}`);
  return fs.readdirSync(log)
    .filter((n) => n.startsWith('call-'))
    .map((n) => {
      const d = path.join(log, n);
      for (const f of ['argv', 'env', 'stdin', 'url', 'done']) {
        if (!fs.existsSync(path.join(d, f))) throw new Error(`incomplete recording ${n}: no ${f}`);
      }
      const read = (f: string) => fs.readFileSync(path.join(d, f), 'utf8');
      const env = read('env').trim();
      if (env !== '0' && env !== '1') throw new Error(`incomplete recording ${n}: env flag ${JSON.stringify(env)}`);
      return { argv: read('argv'), envHasCanary: env === '1', headers: read('stdin'), url: read('url') };
    });
}

/** The backgrounded compaction-resume POST: completed, authenticated on stdin only. */
function expectCompactionResume(r: RunResult): void {
  const resume = r.calls.filter((c) => c.url === 'http://localhost:49999/internal/compaction-resume');
  expect(resume).toHaveLength(1);
  const [c] = resume;
  expect(c.headers.split('\n')).toContain(`Authorization: Bearer ${CANARY}`);
  expect(c.argv.split('\n')).toEqual(expect.arrayContaining(['-X', 'POST']));
  expect(c.argv).not.toContain(CANARY);
  expect(c.envHasCanary).toBe(false);
}

function expectTokenOnlyInHeaderStdin(r: RunResult): void {
  expect(r.calls.length).toBeGreaterThan(0);
  for (const c of r.calls) {
    expect(c.argv).not.toContain(CANARY);
    expect(c.argv).not.toContain('Bearer');
    expect(c.envHasCanary).toBe(false);
  }
  const authed = r.calls.filter((c) => c.headers.split('\n').includes(`Authorization: Bearer ${CANARY}`));
  expect(authed.length).toBeGreaterThan(0);
  for (const c of authed) expect(c.argv.split('\n')[0]).toBe('-q'); // -q first: no .curlrc
  for (const out of [r.stdout, r.stderr]) expect(out).not.toContain(CANARY);
}

const TEMPLATES = {
  'session-start template': path.resolve('src/templates/hooks/session-start.sh'),
  'compaction-recovery template': path.resolve('src/templates/hooks/compaction-recovery.sh'),
};
const GENERATED = {
  'session-start (installed copy)': (dir: string) => generated('session-start', dir),
  'compaction-recovery (installed copy)': (dir: string) => generated('compaction-recovery', dir),
};
const ALL: Array<[string, string | ((dir: string) => string)]> = [...Object.entries(TEMPLATES), ...Object.entries(GENERATED)];
// The explicit compaction-resume check covers the SHIPPED template. The copy PostUpdateMigrator writes
// carries no /internal/compaction-resume call at this base, so it keeps the canary checks above only;
// this test does not force a branch the generated copy does not have.
const COMPACTION: Array<[string, string | ((dir: string) => string)]> = [
  ['compaction-recovery template', TEMPLATES['compaction-recovery template']],
];

describe('session hooks — the bearer token never reaches curl argv', () => {
  it.each(ALL)('%s: the token rides only on curl stdin', async (_name, script) => {
    expectTokenOnlyInHeaderStdin(await run(script));
  });

  it.each(ALL)('%s: bash -x prints no token', async (_name, script) => {
    const r = await run(script, { trace: true });
    expectTokenOnlyInHeaderStdin(r);
    expect(r.stderr).not.toContain(CANARY);
  });

  // The compaction-resume POST is backgrounded: these prove it completed, authenticated, in both modes.
  it.each(COMPACTION.flatMap(([n, s]) => [[`${n}, plain`, s, false], [`${n}, bash -x`, s, true]] as Array<[string, string | ((dir: string) => string), boolean]>))(
    '%s: the backgrounded compaction-resume POST completes with the token on stdin only',
    async (_name, script, trace) => {
      const r = await run(script, { trace });
      expectTokenOnlyInHeaderStdin(r);
      expectCompactionResume(r);
      if (trace) expect(r.stderr).not.toContain(CANARY);
    },
  );

  it('the hook sources carry no curl -H Authorization line', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hooks-no-argv-src-'));
    tmpDirs.push(dir);
    const sources = [
      ...Object.values(TEMPLATES).map((f) => fs.readFileSync(f, 'utf8')),
      ...Object.values(GENERATED).map((g) => g(dir)),
      fs.readFileSync(path.resolve('src/templates/scripts/emit-session-clock.sh'), 'utf8'),
      fs.readFileSync(path.resolve('src/templates/scripts/load-assess.sh'), 'utf8'),
    ];
    for (const src of sources) {
      expect(src).not.toMatch(/-H "Authorization: Bearer/);
      expect(src).toContain('ir_curl() (');
    }
  });

  // A whole hook must define ir_curl before its first call, or the call fails with
  // "command not found" and the hook prints nothing (its injections vanish). The e2e
  // tests that run one block on its own add the same definition in front of it.
  it.each(['session-start', 'compaction-recovery', 'post-compact', 'mcp-health-autorefresh', 'telegram-topic-context'] as const)(
    'generated %s defines ir_curl before its first call',
    (name) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hooks-no-argv-order-'));
      tmpDirs.push(dir);
      const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4042, hasTelegram: true, projectName: 't' });
      const src = (migrator as unknown as { getHookContent(n: string): string }).getHookContent(name);
      const defined = src.indexOf('ir_curl() (');
      const firstCall = src.search(/\bir_curl\s+["'$]/);
      expect(defined).toBeGreaterThanOrEqual(0);
      expect(firstCall).toBeGreaterThan(defined);
    },
  );
});

describe('session clock query — the token is passed in the environment, not as an argument', () => {
  const CLOCK = path.resolve('src/templates/scripts/emit-session-clock.sh');

  it('with "-" for the token, the clock script reads SESSION_CLOCK_AUTH and sends it only on curl stdin', async () => {
    const r = await run((dir) => {
      fs.copyFileSync(CLOCK, path.join(dir, 'clock.sh'));
      return `#!/bin/bash\nSESSION_CLOCK_AUTH="$INSTAR_AUTH_TOKEN" bash "$CLAUDE_PROJECT_DIR/clock.sh" query 4242 49999 - test-agent\n`;
    });
    expectTokenOnlyInHeaderStdin(r);
    expect(r.calls.some((c) => c.url.includes('/session/clock?topic=4242'))).toBe(true);
  });

  it('the installed topic-context hook calls the clock with "-" and the token in SESSION_CLOCK_AUTH', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hooks-no-argv-clock-'));
    tmpDirs.push(dir);
    const hook = generated('telegram-topic-context' as never, dir);
    expect(hook).toContain('SESSION_CLOCK_AUTH="$AUTH_TOKEN" bash "$INSTAR_DIR/scripts/emit-session-clock.sh" query "$TOPIC_ID" "$PORT" - "$AGENT_ID"');
    expect(hook).not.toMatch(/emit-session-clock\.sh" query "\$TOPIC_ID" "\$PORT" "\$AUTH_TOKEN"/);
  });
});

describe('the run harness — writers, recordings and cleanup', () => {
  // A background writer that reports "ready" on fd 3, then waits on the test's release pipe (fd 4).
  const gated = (url: string) => () => `#!/bin/bash
( echo ready >&3; read _ <&4; printf 'x' | curl -q -s ${url} ) >/dev/null 2>&1 &
exit 0
`;

  it('a background writer released only after bash exited is waited for, and its call is read complete', async () => {
    const control: RunControl = {};
    const pending = run(gated('http://localhost:49999/delayed'), { control });
    try {
      await control.ready;
      expect(await control.exited).toBe(0); // bash is gone; the writer has not written yet
      control.release!();
      const r = await pending;
      expect(r.calls.map((c) => c.url)).toEqual(['http://localhost:49999/delayed']);
    } finally {
      control.release?.();
    }
  });

  it('with no tmux session the compaction hook makes zero compaction-resume calls', async () => {
    const r = await run(TEMPLATES['compaction-recovery template'], { noTmux: true });
    expect(r.calls.filter((c) => c.url === 'http://localhost:49999/internal/compaction-resume')).toHaveLength(0);
  });

  it('an incomplete recording rejects the run instead of reading as clean', async () => {
    await expect(run(() => `#!/bin/bash
mkdir -p "$CLAUDE_PROJECT_DIR/log/call-0"; printf 'x' > "$CLAUDE_PROJECT_DIR/log/call-0/argv"
`)).rejects.toThrow(/incomplete recording call-0/);
  });

  // The real stub, not a hand-written error line: a directory at the argv path fails the checked write
  // for every user (privileged ones too), so the recording never gets its done marker.
  const oneCall = () => `#!/bin/bash
printf 'x' | curl -q -s http://localhost:49999/recorded >/dev/null 2>&1
exit 0
`;

  it('a failing argv write in the real stub leaves no done marker and rejects the run', async () => {
    await expect(run(oneCall, { blockArgvWrite: true })).rejects.toThrow(/curl stand-in failed: write failed: argv/);
    const call = path.join(runs[runs.length - 1].dir, 'log', 'call-0');
    expect(fs.statSync(path.join(call, 'argv')).isDirectory()).toBe(true);
    expect(fs.existsSync(path.join(call, 'done'))).toBe(false);
  });

  it('a failing env capture in the real stub is recorded and rejects the run (no canary verdict from it)', async () => {
    await expect(run(oneCall, { failingEnv: true })).rejects.toThrow(/curl stand-in failed: env failed/);
    const call = path.join(runs[runs.length - 1].dir, 'log', 'call-0');
    expect(fs.existsSync(path.join(call, 'env'))).toBe(false);
    expect(fs.existsSync(path.join(call, 'done'))).toBe(false);
  });

  it('a ready line written after bash exited still drains, then the writers bound applies', async () => {
    const control: RunControl = {};
    const pending = run(() => `#!/bin/bash
( read _ <&4; echo ready >&3; printf 'x' | curl -q -s http://localhost:49999/after-exit ) >/dev/null 2>&1 &
exit 0
`, { control });
    try {
      expect(await control.exited).toBe(0); // bash is gone and no ready line exists yet
      control.release!();
      await control.ready;
      const r = await pending;
      expect(r.calls.map((c) => c.url)).toEqual(['http://localhost:49999/after-exit']);
    } finally {
      control.release?.();
    }
  });

  it('exit code 0 without a ready line rejects ready and the run', async () => {
    const control: RunControl = {};
    const pending = run(() => '#!/bin/bash\nexit 0\n', { control });
    try {
      expect(await control.exited).toBe(0);
      await expect(control.ready).rejects.toThrow(/without a ready line/);
      await expect(pending).rejects.toThrow(/controlled run ended without a ready line/);
    } finally {
      control.release?.();
    }
  });

  it('an early non-zero exit rejects with its code, and ready rejects', async () => {
    const control: RunControl = {};
    const pending = run(() => '#!/bin/bash\nexit 3\n', { control });
    try {
      expect(await control.exited).toBe(3);
      await expect(pending).rejects.toThrow(/hook exited unexpectedly: code 3/);
      await expect(control.ready).rejects.toThrow();
    } finally {
      control.release?.();
    }
  });

  it('a spawn failure rejects the run, ready and exited, with no unhandled rejection', async () => {
    const control: RunControl = {};
    const pending = run(oneCall, { control, bashPath: '/nonexistent/hooks-test-bash' });
    await expect(control.exited).rejects.toThrow(/ENOENT/);
    await expect(control.ready).rejects.toThrow(/ENOENT/);
    await expect(pending).rejects.toThrow(/ENOENT/);
  });

  // Exactly one startup barrier missing still fails with the startup message (not the writers bound).
  // The grace bound starts only once the intended first barrier is observed, and the other one is gated
  // on the release pipe, so the ordering is deterministic; the 20 s safety bound stays in place.
  it('startup bound: ready seen, bash exit missing — ready resolves, the exit wait rejects before release', async () => {
    const control: RunControl = {};
    const pending = run(() => '#!/bin/bash\necho ready >&3\nread _ <&4\nexit 0\n', { control, startupGraceMs: 300 });
    try {
      await control.ready;
      await expect(control.exited).rejects.toThrow(/hook startup incomplete after 300 ms: ready seen, bash exit missing/);
      await expect(pending).rejects.toThrow(/hook startup incomplete after 300 ms: ready seen, bash exit missing/);
    } finally {
      control.release?.(); // bash then exits; afterEach removes the folder only on EOF
    }
  });

  it('startup bound: bash exit seen, ready missing — the exit code stays, ready rejects before release', async () => {
    const control: RunControl = {};
    const pending = run(() => '#!/bin/bash\n( read _ <&4 ) >/dev/null 2>&1 &\nexit 0\n', { control, startupGraceMs: 300 });
    try {
      expect(await control.exited).toBe(0);
      await expect(control.ready).rejects.toThrow(/hook startup incomplete after 300 ms: ready missing, bash exit seen/);
      await expect(pending).rejects.toThrow(/hook startup incomplete after 300 ms: ready missing, bash exit seen/);
      expect(await control.exited).toBe(0); // the genuine exit code is kept after the failure
    } finally {
      control.release?.();
    }
  });

  it('a writer still running at the deadline fails the run, and its folder waits for it to exit', async () => {
    const control: RunControl = {};
    const pending = run(gated('http://localhost:49999/late'), { deadlineMs: 300, control });
    try {
      await control.ready;
      await expect(pending).rejects.toThrow(/still running/);
      const rec = runs[runs.length - 1];
      expect(fs.existsSync(rec.dir)).toBe(true);
    } finally {
      control.release?.(); // afterEach's bounded wait then removes the folder, or keeps it and fails
    }
  });

});
