/**
 * CMT-169 (car 1 of CMT-136): headless job prompts leave argv, and the tmux server never starts
 * from a secret-bearing argv.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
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
import { SessionManager } from '../../src/core/SessionManager.js';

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

describe('ensureCleanTmuxServer (CMT-169)', () => {
  let dir: string;
  let fakeTmux: string;
  let log: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmt169-tmux-'));
    fakeTmux = path.join(dir, 'tmux');
    log = path.join(dir, 'calls.log');
    // Logs every call; list-sessions exits with $FAKE_LIST_RC (1 = no server running).
    fs.writeFileSync(fakeTmux, `#!/bin/sh\necho "$*" >> '${log}'\n[ "$1" = list-sessions ] && exit "\${FAKE_LIST_RC:-0}"\nexit 0\n`, { mode: 0o755 });
  });
  afterEach(() => {
    delete process.env.FAKE_LIST_RC;
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/headless-prompt-off-argv.test.ts' });
  });
  const ensure = () => (SessionManager.prototype as unknown as { ensureCleanTmuxServer(this: unknown): void })
    .ensureCleanTmuxServer.call({ config: { tmuxPath: fakeTmux } });
  const calls = () => fs.readFileSync(log, 'utf8').trim().split('\n');

  it('with no server running, starts one from a clean argv and keeps it up while empty', () => {
    process.env.FAKE_LIST_RC = '1';
    ensure();
    expect(calls()).toEqual(['list-sessions', 'start-server ; set-option -g exit-empty off']);
  });

  it('with a server running, does nothing more than ask', () => {
    process.env.FAKE_LIST_RC = '0';
    ensure();
    expect(calls()).toEqual(['list-sessions']);
  });

  it('never throws, so a tmux problem leaves the spawn as it was', () => {
    expect(() => (SessionManager.prototype as unknown as { ensureCleanTmuxServer(this: unknown): void })
      .ensureCleanTmuxServer.call({ config: { tmuxPath: path.join(dir, 'missing-tmux') } })).not.toThrow();
  });
});
