/**
 * CMT-169 (car 1 of CMT-136): headless job prompts leave argv, and the tmux server never starts
 * from a secret-bearing argv.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  moveHeadlessPromptToStdin,
  HEADLESS_STDIN_PROMPT_ARG,
  HEADLESS_STDIN_WRAPPER_SCRIPT,
  buildHeadlessLaunch,
} from '../../src/core/frameworkSessionLaunch.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { writeStandInScript } from '../helpers/standInScript.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { ensureCleanTmuxServer, setCleanTmuxServerCheckForTests, TmuxCleanServerUnavailableError } from '../../src/core/tmuxCleanServer.js';

const PROMPT = 'job prompt with a secret-looking line: PINEAPPLE-42\nand a second line';

describe('moveHeadlessPromptToStdin (CMT-169)', () => {
  let tmp: string;
  beforeEach(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cmt169-')); });
  afterEach(() => { SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/headless-prompt-off-argv.test.ts' }); });

  it('claude: drops the -p value, keeps -p, and writes the prompt to a 0600 file in a private dir', () => {
    const spec = buildHeadlessLaunch('claude-code', { binaryPath: '/usr/local/bin/claude', prompt: PROMPT });
    const moved = moveHeadlessPromptToStdin('claude-code', spec.argv, PROMPT, tmp)!;
    expect(moved).not.toBeNull();
    expect(moved.argv.slice(0, 4)).toEqual(['/bin/sh', '-c', HEADLESS_STDIN_WRAPPER_SCRIPT, moved.promptFile]);
    expect(moved.argv.join('\n')).not.toContain('PINEAPPLE');
    expect(moved.argv[4]).toBe('/usr/local/bin/claude');
    expect(moved.argv[moved.argv.length - 1]).toBe('-p');
    expect(fs.readFileSync(moved.promptFile, 'utf8')).toBe(PROMPT);
    expect(fs.statSync(moved.promptFile).mode & 0o777).toBe(0o600);
    expect(fs.statSync(path.dirname(moved.promptFile)).mode & 0o777).toBe(0o700);
  });

  it('claude: flags inserted before -p after the build (confinement, mcp config) are kept in order', () => {
    const argv = ['/usr/bin/env', '-i', 'PATH=/bin', '/usr/local/bin/claude', '--mcp-config', '/x.json', '-p', PROMPT];
    const moved = moveHeadlessPromptToStdin('claude-code', argv, PROMPT, tmp)!;
    expect(moved.argv.slice(4)).toEqual(['/usr/bin/env', '-i', 'PATH=/bin', '/usr/local/bin/claude', '--mcp-config', '/x.json', '-p']);
  });

  it('codex: the last positional becomes "-"', () => {
    const spec = buildHeadlessLaunch('codex-cli', { binaryPath: '/usr/local/bin/codex', prompt: PROMPT, model: 'gpt-5.5' });
    const moved = moveHeadlessPromptToStdin('codex-cli', spec.argv, PROMPT, tmp)!;
    expect(moved.argv[moved.argv.length - 1]).toBe('-');
    expect(moved.argv.join('\n')).not.toContain('PINEAPPLE');
    expect(fs.readFileSync(moved.promptFile, 'utf8')).toBe(PROMPT);
  });

  it('leaves argv alone when the prompt is not where it is expected, or the framework is not listed', () => {
    expect(moveHeadlessPromptToStdin('codex-cli', ['/usr/local/bin/codex', 'exec', 'something else'], PROMPT, tmp)).toBeNull();
    expect(moveHeadlessPromptToStdin('claude-code', ['/usr/local/bin/claude', '--print'], PROMPT, tmp)).toBeNull();
    expect(moveHeadlessPromptToStdin('gemini-cli', ['/usr/local/bin/gemini', '-p', PROMPT], PROMPT, tmp)).toBeNull();
    expect(fs.readdirSync(tmp)).toEqual([]);
  });

  it('only Claude and Codex are switched', () => {
    expect(HEADLESS_STDIN_PROMPT_ARG).toEqual({ 'claude-code': null, 'codex-cli': '-' });
  });

  it('the wrapper really delivers the file on stdin, deletes it and its dir first, and execs the program', () => {
    // A stand-in CLI: prints its stdin, its argv, and whether the prompt file still exists.
    const moved = moveHeadlessPromptToStdin('claude-code', ['/bin/sh', '-p', PROMPT], PROMPT, tmp)!;
    const file = moved.promptFile;
    const probe = ['/bin/sh', '-c', `cat; echo "ARGS:$*"; [ -e '${file}' ] && echo FILE-STILL-THERE || echo FILE-GONE`, 'probe'];
    const argv = [...moved.argv.slice(0, 4), ...probe];
    const r = spawnSync(argv[0], argv.slice(1), { encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(PROMPT);
    expect(r.stdout).toContain('FILE-GONE');
    expect(r.stdout).not.toMatch(/ARGS:.*PINEAPPLE/);
    expect(fs.existsSync(path.dirname(file))).toBe(false);
  });
});

describe('ensureCleanTmuxServer (CMT-169): proven or refused, never fail-open', () => {
  let dir: string;
  let fakeTmux: string;
  let log: string;
  let state: string;
  /** The one read: persistent, which server, and whether kill-server is refused there already. */
  const READ = 'show-options -gv exit-empty ; display-message -p #{socket_path} ; show-options -sqv command-alias[90]';
  const FAKE_ENV = ['FAKE_HANG', 'FAKE_START_FAIL', 'FAKE_SET_FAIL', 'FAKE_START_EXITS', 'FAKE_SOCKET', 'FAKE_ALIAS', 'FAKE_OLD_TMUX'];
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmt169-tmux-'));
    fakeTmux = path.join(dir, 'tmux');
    log = path.join(dir, 'calls.log');
    state = path.join(dir, 'server-exit-empty'); // present = a server is running; content = its exit-empty
    // A fake tmux that behaves like the real one for the three commands the check uses: show-options
    // fails with "no server" when none runs, start-server starts one, set-option needs a server.
    writeStandInScript(fakeTmux, [
      '#!/bin/sh',
      `echo "$*" >> '${log}'`,
      'case "$1" in',
      `  show-options) [ -n "$FAKE_HANG" ] && exec sleep 5; [ -f '${state}' ] || { echo 'no server running' >&2; exit 1; }; cat '${state}'; [ -n "$FAKE_OLD_TMUX" ] && exit 1; echo "$FAKE_SOCKET"; echo "$FAKE_ALIAS"; exit 0;;`,
      // FAKE_START_EXITS: the start "succeeds" but the server is gone at once (the reviewer's case).
      `  start-server) [ -n "$FAKE_START_FAIL" ] && exit 1; [ -n "$FAKE_START_EXITS" ] && exit 0; echo off > '${state}'; exit 0;;`,
      `  set-option) [ -n "$FAKE_SET_FAIL" ] && exit 1; [ -f '${state}' ] || exit 1; echo off > '${state}'; exit 0;;`,
      'esac',
      'exit 0',
      '',
    ].join('\n'));
  });
  afterEach(() => {
    for (const k of FAKE_ENV) delete process.env[k];
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/headless-prompt-off-argv.test.ts' });
  });
  const calls = () => fs.readFileSync(log, 'utf8').trim().split('\n');
  // Each fake tmux call returns as soon as the fake answers; the bound only caps a slow /bin/sh spawn
  // under load. A fixed 500 ms bound let a slow spawn read as "no server" and fail the proven-clean tests.
  const ensure = () => ensureCleanTmuxServer(fakeTmux, { timeoutMs: 30_000 });

  it('a running persistent server is proven with one read and nothing else', () => {
    fs.writeFileSync(state, 'off\n');
    ensure();
    expect(calls()).toEqual([READ]);
  });

  it('with no server, starts a clean one and proves it by reading exit-empty back', () => {
    ensure();
    expect(calls()).toEqual([READ, 'start-server ; set-option -g exit-empty off', READ]);
  });

  it('a running server with exit-empty on is made persistent, then proven', () => {
    fs.writeFileSync(state, 'on\n');
    ensure();
    expect(calls()).toEqual([READ, 'set-option -g exit-empty off', READ]);
    expect(fs.readFileSync(state, 'utf8').trim()).toBe('off');
  });

  it('kill-server is refused on the server every plain tmux reaches, and on no other; an alias that is there stays', () => {
    fs.writeFileSync(state, 'off\n');
    const uid = process.getuid!();
    const told = (socket: string, alias = '') => {
      fs.writeFileSync(log, '');
      Object.assign(process.env, { FAKE_SOCKET: socket, FAKE_ALIAS: alias });
      ensure();
      return calls().filter((c) => c.startsWith('set-option -s command-alias[90] kill-server=')).length;
    };
    expect(told(`/private/tmp/tmux-${uid}/default`)).toBe(1); // macOS
    expect(told(`/tmp/tmux-${uid}/default`)).toBe(1); // Linux
    for (const other of [`/private/tmp/tmux-${uid}/trial`, `/tmp/p-abc/tmux-${uid}/default`, `/tmp/tmux-${uid + 1}/default`, '']) expect(told(other), other).toBe(0);
    expect(told(`/tmp/tmux-${uid}/default`, 'mine=list-keys')).toBe(0);
  });

  it('an older tmux that answers only the first question is still proven, and simply not protected', () => {
    fs.writeFileSync(state, 'off\n');
    process.env.FAKE_OLD_TMUX = '1';
    ensure();
    expect(calls()).toEqual([READ]);
  });

  it('a shared server that cannot refuse kill-server is used all the same, with one log line, and the next session start tries again', () => {
    fs.writeFileSync(state, 'off\n');
    process.env.FAKE_SET_FAIL = '1';
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const shared = () => ensureCleanTmuxServer(fakeTmux, { timeoutMs: 30_000, isSharedSocket: () => true });
      shared(); shared();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0][0])).toContain('could not be told to refuse kill-server');
      expect(calls().filter((c) => c.startsWith('set-option'))).toHaveLength(2);
      delete process.env.FAKE_SET_FAIL;
      shared();
      process.env.FAKE_SET_FAIL = '1';
      shared();
      expect(warn).toHaveBeenCalledTimes(2);
    } finally { warn.mockRestore(); }
  });

  it('refuses when start-server fails', () => {
    process.env.FAKE_START_FAIL = '1';
    expect(ensure).toThrow(TmuxCleanServerUnavailableError);
  });

  it('refuses when the started server exits before it can be proven (exit-empty server gone)', () => {
    process.env.FAKE_START_EXITS = '1';
    expect(ensure).toThrow(TmuxCleanServerUnavailableError);
  });

  it('refuses when a running server cannot be made persistent', () => {
    fs.writeFileSync(state, 'on\n');
    process.env.FAKE_SET_FAIL = '1';
    expect(ensure).toThrow(/exit-empty reads "on"/);
  });

  it('refuses when the server does not answer in time', () => {
    fs.writeFileSync(state, 'off\n');
    process.env.FAKE_HANG = '1';
    // Short bound on purpose: it must expire before the fake's 5 s hang to prove the timeout refusal.
    expect(() => ensureCleanTmuxServer(fakeTmux, { timeoutMs: 500 })).toThrow(TmuxCleanServerUnavailableError);
  });

  it('refuses when tmux itself is missing', () => {
    expect(() => ensureCleanTmuxServer(path.join(dir, 'missing-tmux'), { timeoutMs: 500 })).toThrow(TmuxCleanServerUnavailableError);
  });

  it('the test setter refuses outside vitest, so production cannot lift the check', () => {
    const saved = process.env.VITEST;
    delete process.env.VITEST;
    try {
      expect(() => setCleanTmuxServerCheckForTests(() => {})).toThrow(/test-only/);
    } finally {
      process.env.VITEST = saved;
    }
  });

  it('SessionManager runs the real check when restored, and its refusal propagates', () => {
    setCleanTmuxServerCheckForTests(null);
    try {
      process.env.FAKE_START_FAIL = '1';
      const run = () => (SessionManager.prototype as unknown as { ensureCleanTmuxServer(this: unknown): void })
        .ensureCleanTmuxServer.call({ config: { tmuxPath: fakeTmux } });
      expect(run).toThrow(TmuxCleanServerUnavailableError);
      // The real check ran: only it ever calls start-server (the suite stub calls nothing). Not calls()[0]:
      // src's fixed 5 s default can SIGKILL the first fake call under load before it logs; the read-first
      // order is proven by the no-server test above, which has a generous bound.
      expect(calls()).toContain('start-server ; set-option -g exit-empty off');
    } finally {
      setCleanTmuxServerCheckForTests(() => {}); // back to the suite-wide setting (tests/vitest-setup.ts)
    }
  });
});
