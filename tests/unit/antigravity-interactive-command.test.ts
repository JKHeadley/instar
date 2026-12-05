/**
 * Unit — the agy interactive (tmux topic session) launch command.
 *
 * Each flag pinned here was verified live against agy 1.5.21 in tmux on the
 * Mac Studio, 2026-12-01 (/private/tmp/claude-501/agyprobe/tui-probe.md):
 *   - the workspace-trust prompt appears even with --dangerously-skip-permissions,
 *     and `--settings {"trustedWorkspaces":[cwd]}` removes it without saving;
 *   - `--conversation=<id>` resumes that exact conversation, an unknown id is
 *     SILENTLY ignored (fresh start), and `-c` resumes whatever ran last in the
 *     shared HOME.
 */

import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import {
  AGY_EXTRA_BILLING_ENV_VARS,
  buildAgyInteractiveCommand,
  shellQuote,
} from '../../src/providers/adapters/antigravity-cli/transport/agyInteractive.js';
import { AGY_FORBIDDEN_ENV_VARS } from '../../src/providers/adapters/antigravity-cli/policy.js';

const ID = '94dcc551-6701-48f8-8dc9-64bbc1e30f8b';
const base = {
  bin: '/opt/homebrew/bin/agy',
  home: '/Users/x/.instar/accounts/echo/antigravity-cli-1/toolless',
  cwd: '/tmp/topic-cwd',
  realpath: (p: string) => (p === '/tmp/topic-cwd' ? '/private/tmp/topic-cwd' : p),
  conversationExists: (_h: string, id: string) => id === ID,
};

/** Re-split the command line with a real POSIX shell — proves the quoting. */
function shellSplit(command: string): string[] {
  const script = `${command.replace(/^exec /, 'set -- ')}; for a in "$@"; do printf '%s\\0' "$a"; done`;
  return execFileSync('/bin/sh', ['-c', script], { encoding: 'utf8' }).split('\0').slice(0, -1);
}

describe('buildAgyInteractiveCommand', () => {
  it('fresh launch: skip-permissions + session-only trust of cwd and its realpath', () => {
    const r = buildAgyInteractiveCommand(base);
    expect(r.args[0]).toBe('--dangerously-skip-permissions');
    const i = r.args.indexOf('--settings');
    expect(i).toBeGreaterThan(0);
    expect(JSON.parse(r.args[i + 1])).toEqual({
      trustedWorkspaces: ['/tmp/topic-cwd', '/private/tmp/topic-cwd'],
      useG1Credits: false,
    });
    expect(r.resumed).toBe(false);
    expect(r.resumeDropped).toBeUndefined();
    expect(r.command.startsWith(`exec '/opt/homebrew/bin/agy' `)).toBe(true);
  });

  it('never emits -c / --continue, in any form', () => {
    for (const o of [base, { ...base, resume: true }, { ...base, resume: true, conversationId: ID }]) {
      const r = buildAgyInteractiveCommand(o);
      expect(r.args).not.toContain('-c');
      expect(r.args).not.toContain('--continue');
    }
  });

  it('resumes by id only when the conversation store file exists', () => {
    const r = buildAgyInteractiveCommand({ ...base, resume: true, conversationId: ID });
    expect(r.args).toContain(`--conversation=${ID}`);
    expect(r.resumed).toBe(true);
  });

  it('a missing conversation launches fresh and SAYS so (agy would ignore it silently)', () => {
    const other = '00000000-0000-4000-8000-000000000000';
    const r = buildAgyInteractiveCommand({ ...base, resume: true, conversationId: other });
    expect(r.args.some((a) => a.startsWith('--conversation'))).toBe(false);
    expect(r.resumed).toBe(false);
    expect(r.resumeDropped).toBe('conversation-not-found');
  });

  it('resume without an id, or with a malformed id, is a disclosed fresh start', () => {
    expect(buildAgyInteractiveCommand({ ...base, resume: true }).resumeDropped).toBe('no-conversation-id');
    const bad = buildAgyInteractiveCommand({ ...base, resume: true, conversationId: 'x; rm -rf ~' });
    expect(bad.resumeDropped).toBe('invalid-conversation-id');
    expect(bad.command).not.toContain('rm -rf');
  });

  it('model, effort and log file are passed through; an unknown effort is dropped', () => {
    const r = buildAgyInteractiveCommand({
      ...base,
      model: 'gemini-4-neon-high',
      effort: 'xhigh',
      logFile: '/state/agy-sessions/t1.log',
    });
    expect(r.args).toEqual(expect.arrayContaining(['--model', 'gemini-4-neon-high', '--effort', 'xhigh']));
    expect(r.args).toEqual(expect.arrayContaining(['--log-file', '/state/agy-sessions/t1.log']));
    const bad = buildAgyInteractiveCommand({ ...base, effort: 'ultra' });
    expect(bad.args).not.toContain('--effort');
    expect(buildAgyInteractiveCommand({ ...base, model: '  ' }).args).not.toContain('--model');
  });

  it('env: HOME = signed-in home, auto-update off, every billing var CLEARED', () => {
    const r = buildAgyInteractiveCommand(base);
    expect(r.env['HOME']).toBe(base.home);
    expect(r.env['AGY_CLI_DISABLE_AUTO_UPDATE']).toBe('true');
    for (const k of [...AGY_FORBIDDEN_ENV_VARS, ...AGY_EXTRA_BILLING_ENV_VARS]) {
      expect(r.env[k]).toBe('');
    }
    expect(r.env['CLAUDECODE']).toBe('');
  });

  it('the command line survives a real shell: args round-trip exactly, quotes included', () => {
    const r = buildAgyInteractiveCommand({
      ...base,
      cwd: "/tmp/it's here",
      realpath: (p) => p,
      logFile: '/state/a b/log',
      resume: true,
      conversationId: ID,
    });
    expect(shellSplit(r.command)).toEqual([base.bin, ...r.args]);
  });

  it('shellQuote escapes single quotes', () => {
    expect(shellQuote("a'b")).toBe(`'a'\\''b'`);
  });

  it('every interactive launch turns paid AI-credit overflow off', () => {
    const r = buildAgyInteractiveCommand(base);
    const i = r.args.indexOf('--settings');
    expect(JSON.parse(r.args[i + 1]).useG1Credits).toBe(false);
  });

  it('a realpath failure keeps the given cwd only (no throw)', () => {
    const r = buildAgyInteractiveCommand({
      ...base,
      realpath: () => {
        throw new Error('ENOENT');
      },
    });
    const i = r.args.indexOf('--settings');
    expect(JSON.parse(r.args[i + 1]).trustedWorkspaces).toEqual(['/tmp/topic-cwd']);
  });
});
