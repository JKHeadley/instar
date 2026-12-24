/**
 * Spawn-path credentials (15 Dec 2026): SessionManager.runBoundedNewSession writes the whole
 * `new-session` command to a private file and runs `tmux start-server ; source-file <file>`, so `-e` credentials
 * never sit in a client argv. tests/vitest-setup.ts keeps the command in argv ONLY for test files listed in
 * tests/helpers/tmuxDirectArgvFakes.ts, and only while the caller's execFileSync is not node's own. This file (not
 * listed, real child_process) proves:
 *   - against a fake tmux script: the argv holds only the path, the file holds the command, mode 0600, removed after,
 *     a partial write removes the file, an open directory is refused, a stale file is swept;
 *   - a forwarding spy in a file that is not opted in still gets the private file; with the opt-in on, the command
 *     stays in argv only for a fake execFileSync, never for node's own or when none is given;
 *   - against real tmux on private sockets (skipped without a tmux binary), with a made-up client environment and no
 *     config file: a hard value reaches the process unchanged, and the whole session environment and the pane's
 *     variable names (plus PATH, HOME, TMPDIR) are the same as a direct `-e` launch, both when the launch starts the
 *     server and when the server is already running.
 * Every launch file goes to a TMPDIR private to this file, so the real launch directory is never swept or counted.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { SessionManager } from '../../src/core/SessionManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { writeStandInScript } from '../helpers/standInScript.js';
import {
  getTmuxPrivateLaunchDirectOptInForTests, prepareTmuxPrivateLaunch, privateLaunchDir, setTmuxPrivateLaunchDirectOptInForTests,
  tmuxConfigQuote, TmuxPrivateLaunchUnavailableError, writeAll,
} from '../../src/core/tmuxPrivateLaunch.js';
import { TMUX_DIRECT_ARGV_FAKES } from '../helpers/tmuxDirectArgvFakes.js';

const SECRET = 'sk-test-private-launch-value-0123456789';
let dir: string;
let fakeTmux: string;
const savedTmpdir = process.env.TMPDIR;
// The product waits 10 s for tmux. On a busy host the first start of the freshly written fake can take longer
// (19 and 23 Dec 2026: 'session creation unconfirmed after 10 s'). That limit has its own test, bounded-new-session.
const savedNewSessionTimeout = SessionManager.NEW_SESSION_TIMEOUT_MS;

beforeAll(() => {
  SessionManager.NEW_SESSION_TIMEOUT_MS = 60_000;
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tmux-private-launch-')));
  // Before TMPDIR changes: the stand-in is a link to one script shared by the whole run, already checked by macOS.
  fakeTmux = writeStandInScript(path.join(dir, 'tmux'), `#!/bin/sh
printf '%s\\n' "$*" >> "$FAKE_LOG"
if [ "$1" = start-server ] && [ "$3" = source-file ]; then
  cat "$4" > "$FAKE_COPY"
  ls -l "$4" | cut -c1-10 > "$FAKE_MODE"
fi
if [ -n "$FAKE_FAIL" ]; then echo "duplicate session: demo" >&2; exit 1; fi
exit 0
`);
  fs.mkdirSync(path.join(dir, 'tmp'), { mode: 0o700 });
  process.env.TMPDIR = path.join(dir, 'tmp'); // os.tmpdir() follows TMPDIR: the real launch directory is never touched
});

afterAll(() => {
  SessionManager.NEW_SESSION_TIMEOUT_MS = savedNewSessionTimeout;
  if (savedTmpdir === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = savedTmpdir;
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/tmux-private-launch.test.ts' });
});

beforeEach(() => {
  for (const f of ['log', 'copy', 'mode']) fs.writeFileSync(path.join(dir, f), '');
  process.env.FAKE_LOG = path.join(dir, 'log');
  process.env.FAKE_COPY = path.join(dir, 'copy');
  process.env.FAKE_MODE = path.join(dir, 'mode');
  delete process.env.FAKE_FAIL;
});

const ARGS = ['new-session', '-d', '-s', 'demo', '-e', `INSTAR_AUTH_TOKEN=${SECRET}`, '-e', `CLAUDE_CODE_OAUTH_TOKEN=${SECRET}`, '/bin/sh', '-c', "echo 'hi'"];

function runBounded(): () => void {
  const self = { config: { tmuxPath: fakeTmux } };
  return () => SessionManager.prototype.runBoundedNewSession.call(self as never, ARGS, 'demo', 'attempt-1');
}

function launchFiles(): string[] {
  return fs.readdirSync(privateLaunchDir()).filter((n) => /^launch-[0-9a-f]{24}\.conf$/.test(n));
}

describe('runBoundedNewSession sends credentials through a private file, never the tmux argv', () => {
  it('the launch directory is under this file\'s own TMPDIR', () => {
    expect(privateLaunchDir().startsWith(path.join(dir, 'tmp'))).toBe(true);
  });

  it('the tmux argv holds only start-server and the file path; the file holds the full command, mode 0600, and is removed after', () => {
    expect(runBounded()).not.toThrow();
    const log = fs.readFileSync(path.join(dir, 'log'), 'utf-8');
    expect(log).toMatch(/^start-server ; source-file \S+launch-[0-9a-f]{24}\.conf\n$/);
    expect(log).not.toContain(SECRET);
    expect(fs.readFileSync(path.join(dir, 'copy'), 'utf-8')).toBe(`${ARGS.map(tmuxConfigQuote).join(' ')}\n`);
    expect(fs.readFileSync(path.join(dir, 'mode'), 'utf-8').trim()).toBe('-rw-------');
    expect(launchFiles()).toEqual([]);
  });

  it('a failing client keeps today\'s error and still removes the file', () => {
    process.env.FAKE_FAIL = '1';
    expect(runBounded()).toThrow(/Command failed/);
    expect(fs.readFileSync(path.join(dir, 'log'), 'utf-8')).not.toContain(SECRET);
    expect(launchFiles()).toEqual([]);
  });
});

describe('prepareTmuxPrivateLaunch', () => {
  it('a write that fails part-way removes the partial file and refuses the launch', () => {
    const base = fs.mkdtempSync(path.join(dir, 'partial-'));
    const partialWrite = (fd: number, content: string) => {
      fs.writeSync(fd, content.slice(0, 20)); // a synthetic partial credential line reaches the disk
      throw Object.assign(new Error('disk full'), { code: 'ENOSPC' });
    };
    expect(() => prepareTmuxPrivateLaunch(ARGS, { base, write: partialWrite })).toThrow(TmuxPrivateLaunchUnavailableError);
    expect(fs.readdirSync(privateLaunchDir(base))).toEqual([]);
  });

  it('a write that makes no progress refuses the launch at once and removes the file (no endless loop)', () => {
    const base = fs.mkdtempSync(path.join(dir, 'stall-'));
    let calls = 0;
    const stalled = (fd: number, buf: Buffer, off: number, len: number) => {
      calls += 1;
      if (calls >= 3) throw new Error('writeAll kept calling after a zero-progress write'); // a regression fails, never hangs
      return calls === 1 ? fs.writeSync(fd, buf, off, Math.min(len, 7)) : 0; // some bytes, then no progress
    };
    expect(() => prepareTmuxPrivateLaunch(ARGS, { base, write: (fd, content) => writeAll(fd, content, stalled) }))
      .toThrow(TmuxPrivateLaunchUnavailableError);
    expect(calls).toBe(2);
    expect(fs.readdirSync(privateLaunchDir(base))).toEqual([]);
  });

  it('short writes that keep making progress still write the whole command', () => {
    const base = fs.mkdtempSync(path.join(dir, 'short-'));
    const short = (fd: number, buf: Buffer, off: number, len: number) => fs.writeSync(fd, buf, off, Math.min(len, 3));
    const launch = prepareTmuxPrivateLaunch(ARGS, { base, write: (fd, content) => writeAll(fd, content, short) });
    try {
      expect(fs.readFileSync(launch.argv[3], 'utf-8')).toBe(`${ARGS.map(tmuxConfigQuote).join(' ')}\n`);
    } finally { launch.cleanup(); }
  });

  it('refuses a launch directory other users can open, and writes nothing', () => {
    const base = fs.mkdtempSync(path.join(dir, 'base-'));
    const uid = typeof process.getuid === 'function' ? process.getuid() : 'user';
    const open = path.join(base, `instar-tmux-launch-${uid}`);
    fs.mkdirSync(open, { mode: 0o755 });
    fs.chmodSync(open, 0o755);
    expect(() => prepareTmuxPrivateLaunch(ARGS, { base })).toThrow(TmuxPrivateLaunchUnavailableError);
    expect(fs.readdirSync(open)).toEqual([]);
  });

  it('creates the directory 0700 and removes a leftover file older than a minute, keeping a fresh one', () => {
    const base = fs.mkdtempSync(path.join(dir, 'sweep-'));
    const d = privateLaunchDir(base);
    expect(fs.statSync(d).mode & 0o777).toBe(0o700);
    const stale = path.join(d, `launch-${'a'.repeat(24)}.conf`);
    const fresh = path.join(d, `launch-${'b'.repeat(24)}.conf`);
    fs.writeFileSync(stale, 'x', { mode: 0o600 });
    fs.writeFileSync(fresh, 'x', { mode: 0o600 });
    const now = Date.now();
    fs.utimesSync(stale, new Date(now - 120_000), new Date(now - 120_000));
    const launch = prepareTmuxPrivateLaunch(ARGS, { base, now });
    expect(fs.existsSync(stale)).toBe(false);
    expect(fs.existsSync(fresh)).toBe(true);
    launch.cleanup();
    launch.cleanup();
  });

  it('this file is not opted in: a forwarding spy (a fake that calls the real execFileSync) still gets the private file', () => {
    const forwardingSpy = vi.fn((...a: Parameters<typeof execFileSync>) => execFileSync(...a));
    const launch = prepareTmuxPrivateLaunch(ARGS, { execInUse: forwardingSpy });
    try {
      expect(launch.argv.slice(0, 3)).toEqual(['start-server', ';', 'source-file']);
      expect(launch.argv.join(' ')).not.toContain(SECRET);
    } finally {
      launch.cleanup();
    }
  });

  it('the setup file loads only the import-free opt-in module, never tmuxPrivateLaunch and its child_process chain', () => {
    // A setup file's imports keep the real child_process for every test file. Importing tmuxPrivateLaunch there
    // pulled in SafeFsExecutor -> SafeGitExecutor -> child_process, and a test faking child_process ran the real git.
    const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
    const optIn = fs.readFileSync(path.join(root, 'src/core/tmuxPrivateLaunchOptIn.ts'), 'utf-8');
    expect(optIn).not.toMatch(/^\s*import\s/m);
    expect(optIn).not.toMatch(/\brequire\(|\bimport\(/);
    const setup = fs.readFileSync(path.join(root, 'tests/vitest-setup.ts'), 'utf-8');
    expect(setup).toContain("from '../src/core/tmuxPrivateLaunchOptIn.js'");
    expect(setup).not.toMatch(/from '\.\.\/src\/core\/tmuxPrivateLaunch\.js'/);
    const helper = fs.readFileSync(path.join(root, 'tests/helpers/tmuxDirectArgvFakes.ts'), 'utf-8');
    expect(helper).not.toMatch(/^\s*import\s/m);
  });

  it('the opt-in list leaves out forwarding fakes, and every entry exists and reads new-session', () => {
    // Both of these hand calls to the real child_process (tmux included), so they must never be opted in.
    for (const forwarding of ['tests/integration/nuke-teardown-narrowing.test.ts', 'tests/unit/launchd-process-type.test.ts']) {
      expect(TMUX_DIRECT_ARGV_FAKES.has(forwarding)).toBe(false);
    }
    const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
    for (const entry of TMUX_DIRECT_ARGV_FAKES) {
      const text = fs.readFileSync(path.join(root, entry), 'utf-8');
      expect(text, entry).toContain('new-session');
      // Names a caller that runs new-session through the private file.
      expect(/SessionManager|anthropic-interactive-pool|anthropic-headless|openai-codex\/transport\/agenticSessionHeadless/.test(text), entry).toBe(true);
    }
  });

  it('with the opt-in on, the command stays in argv only when the caller\'s execFileSync is not node\'s own', () => {
    const installed = getTmuxPrivateLaunchDirectOptInForTests();
    setTmuxPrivateLaunchDirectOptInForTests(() => true);
    try {
      expect(prepareTmuxPrivateLaunch(ARGS, { execInUse: vi.fn() }).argv).toEqual(ARGS);
      const real = prepareTmuxPrivateLaunch(ARGS, { execInUse: execFileSync });
      expect(real.argv.slice(0, 3)).toEqual(['start-server', ';', 'source-file']);
      real.cleanup();
      const none = prepareTmuxPrivateLaunch(ARGS);
      expect(none.argv.slice(0, 3)).toEqual(['start-server', ';', 'source-file']);
      none.cleanup();
    } finally {
      setTmuxPrivateLaunchDirectOptInForTests(installed);
    }
    expect(getTmuxPrivateLaunchDirectOptInForTests()).toBe(installed);
  });
});

const REAL_TMUX = ['/opt/homebrew/bin/tmux', '/usr/local/bin/tmux', '/usr/bin/tmux'].find((p) => fs.existsSync(p));

describe.skipIf(!REAL_TMUX)('real tmux on private sockets: the file launch matches a direct -e launch', () => {
  const sockets: string[] = [];
  // Every client runs with a small made-up environment and no config file, so no real value from the test worker can
  // reach a session, the pane, a file on disk or a failure message; the whole-environment comparisons below then
  // compare only synthetic values.
  const clientEnv = () => ({ PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: dir, TMPDIR: path.join(dir, 'tmp'), LANG: 'C' });
  const tmuxOn = (sock: string) => (args: string[]) =>
    spawnSync(REAL_TMUX!, ['-L', sock, '-f', '/dev/null', ...args], { encoding: 'utf-8', timeout: 10_000, env: clientEnv() });
  afterAll(() => { for (const s of sockets) tmuxOn(s)(['kill-server']); });

  const tricky = "a'b \"c\" $HOME ${HOME} ~ #{session_name} ; \\ %if x {y} end\nsecond line\ttab";

  /**
   * One session that records only the intended fields: the test value, and its environment as variable NAMES plus
   * the PATH, HOME and TMPDIR values. Then it signals and stays alive until released.
   */
  function launchArgs(name: string, out: string): string[] {
    return ['new-session', '-d', '-s', name, '-c', dir, '-e', `SECRETV=${tricky}`, '-e', `OUT=${out}`,
      '/bin/sh', '-c', `printf '%s' "$SECRETV" > "$OUT.value"; `
        + `{ env | grep -E '^[A-Za-z_][A-Za-z0-9_]*=' | cut -d= -f1 | sort; printf 'PATH=%s\\nHOME=%s\\nTMPDIR=%s\\n' "$PATH" "$HOME" "$TMPDIR"; } > "$OUT.env"; `
        + `"${REAL_TMUX}" wait-for -S ${name}-ready; "${REAL_TMUX}" wait-for ${name}-release`];
  }

  const envShape = (file: string) => fs.readFileSync(file, 'utf-8');

  function viaFile(tmux: ReturnType<typeof tmuxOn>, args: string[]): number | null {
    const launch = prepareTmuxPrivateLaunch(args);
    try { return tmux(launch.argv).status; } finally { launch.cleanup(); }
  }

  for (const order of ['file starts the server', 'direct starts the server'] as const) {
    it(`same value, session environment and pane environment (${order})`, () => {
      const sock = `instar-private-launch-${process.pid}-${order.startsWith('file') ? 'f' : 'd'}`;
      sockets.push(sock);
      const tmux = tmuxOn(sock);
      const out = fs.mkdtempSync(path.join(dir, 'real-'));
      const first = order.startsWith('file') ? 'viafile' : 'direct';
      const run = (name: string) => name === 'viafile'
        ? viaFile(tmux, launchArgs('viafile', path.join(out, 'viafile')))
        : tmux(launchArgs('direct', path.join(out, 'direct'))).status;
      expect(run(first)).toBe(0);
      expect(run(first === 'viafile' ? 'direct' : 'viafile')).toBe(0);
      try {
        expect(tmux(['wait-for', 'viafile-ready']).status).toBe(0);
        expect(tmux(['wait-for', 'direct-ready']).status).toBe(0);
        expect(fs.readFileSync(path.join(out, 'viafile.value'), 'utf-8')).toBe(tricky);
        expect(fs.readFileSync(path.join(out, 'direct.value'), 'utf-8')).toBe(tricky);
        const envF = tmux(['show-environment', '-t', '=viafile']);
        const envD = tmux(['show-environment', '-t', '=direct']);
        expect(envF.status).toBe(0);
        expect(envD.status).toBe(0);
        expect(envF.stdout).toContain('SECRETV=');
        expect(envF.stdout.replace(/viafile/g, 'S')).toBe(envD.stdout.replace(/direct/g, 'S'));
        const shapeF = envShape(path.join(out, 'viafile.env'));
        expect(shapeF).toContain('PATH=');
        expect(shapeF).toBe(envShape(path.join(out, 'direct.env')));
      } finally {
        tmux(['wait-for', '-S', 'viafile-release']);
        tmux(['wait-for', '-S', 'direct-release']);
      }
    });
  }
});
