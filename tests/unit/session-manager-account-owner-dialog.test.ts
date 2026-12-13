/**
 * Wiring: SessionManager answers the "This session belongs to another account" dialog during
 * its readiness wait, before any message is typed, and never types into it otherwise.
 * tmux is mocked; the pane and key presses are faked on the manager's own capture/sendKey.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

vi.mock('node:child_process', () => ({
  execFileSync: vi.fn().mockReturnValue(''),
  execFile: vi.fn().mockImplementation((_c: string, _a: string[], o: unknown, cb?: (e: Error | null, r: { stdout: string }) => void) => {
    const done = typeof o === 'function' ? (o as typeof cb) : cb;
    done?.(null, { stdout: '' });
  }),
}));

import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import type { SessionManagerConfig } from '../../src/core/types.js';

const READY = [
  '╭──────────────────────────────╮',
  '│ ❯                            │',
  '╰──────────────────────────────╯',
  '  ⏵⏵ bypass permissions on (shift+tab to cycle)',
].join('\n');

function ownerPane(rows: string[], focused: number): string {
  return [
    '  This session belongs to another account',
    '',
    '  Started as    another account',
    '  Logged in as  user@example.com',
    '',
    ...rows.map((r, i) => (i === focused ? `  ❯ ${r}` : `    ${r}`)),
    '',
    '  Enter to confirm · Esc to exit',
  ].join('\n');
}

const ROWS = ['Exit Claude Code', 'Change login', 'Copy to user@example.com and continue'];

/** The confirmation Enter on Copy opens (claude 2.1.337), focus on "Go Back" by default. */
function confirmPane(focused: number): string {
  return [
    '  Copy this session to user@example.com?',
    '',
    '  Continuing this conversation in a new account shares its history, including the files that Claude read, with that account.',
    '',
    ...['Continue', 'Go Back'].map((r, i) => (i === focused ? `  ❯ ${r}` : `    ${r}`)),
    '',
    '  Enter to confirm · Esc to cancel',
  ].join('\n');
}

type Internals = {
  answerAccountOwnerDialogIfShown(s: string, st: { attempted: boolean }): Promise<void>;
  detectClaudePrompt(s: string): boolean;
};

describe('SessionManager — account-owner dialog wiring', () => {
  let dir: string;
  let manager: SessionManager;
  let pane: { text: string; focused: number; rows: string[]; phase: 'owner' | 'confirm' | 'ready'; confirmFocused: number };
  let keys: string[];

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'owner-dialog-'));
    fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
    const config = {
      tmuxPath: '/usr/bin/tmux', claudePath: '/usr/local/bin/claude',
      projectDir: dir, maxSessions: 5, protectedSessions: [],
      completionPatterns: ['done'], framework: 'claude-code',
    } as unknown as SessionManagerConfig;
    manager = new SessionManager(config, new StateManager(path.join(dir, 'state')));
    pane = { rows: ROWS, focused: 0, text: ownerPane(ROWS, 0), phase: 'owner', confirmFocused: 1 };
    keys = [];
    vi.spyOn(manager, 'captureOutput').mockImplementation(() => pane.text);
    vi.spyOn(manager, 'sendKey').mockImplementation((_s: string, key: string) => {
      keys.push(key);
      if (pane.phase === 'owner') {
        if (key === 'Down') pane.focused = Math.min(pane.rows.length - 1, pane.focused + 1);
        if (key === 'Up') pane.focused = Math.max(0, pane.focused - 1);
        if (key === 'Enter') pane.phase = 'confirm';
      } else if (pane.phase === 'confirm') {
        if (key === 'Down') pane.confirmFocused = 1;
        if (key === 'Up') pane.confirmFocused = 0;
        if (key === 'Enter' && pane.confirmFocused === 0) pane.phase = 'ready';
      }
      pane.text = pane.phase === 'owner' ? ownerPane(pane.rows, pane.focused)
        : pane.phase === 'confirm' ? confirmPane(pane.confirmFocused) : READY;
      return true;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    manager.stopMonitoring();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/session-manager-account-owner-dialog.test.ts:cleanup' });
  });

  it('the dialog is never ready and classifies as a menu (so the fallback never blind-injects)', () => {
    expect((manager as unknown as Internals).detectClaudePrompt('s')).toBe(false);
    expect(manager.classifyPaneState('s')).toBe('menu');
    expect(keys).toEqual([]);
  });

  it('a normal ready prompt is unchanged', () => {
    pane.text = READY;
    expect((manager as unknown as Internals).detectClaudePrompt('s')).toBe(true);
    expect(manager.classifyPaneState('s')).toBe('ready');
  });

  it('the "Copy this session" confirmation is never ready either', () => {
    pane.text = confirmPane(1);
    expect((manager as unknown as Internals).detectClaudePrompt('s')).toBe(false);
    expect(manager.classifyPaneState('s')).toBe('menu');
  });

  it('selects Copy, then Continue, by their words and confirms once; a second pass sends nothing', async () => {
    const state = { attempted: false };
    await (manager as unknown as Internals).answerAccountOwnerDialogIfShown('s', state);
    expect(keys).toEqual(['Down', 'Down', 'Enter', 'Up', 'Enter']);
    expect(state.attempted).toBe(true);
    pane.phase = 'owner'; pane.focused = 0;
    pane.text = ownerPane(ROWS, 0); // even if it came back, no second answer in this wait
    await (manager as unknown as Internals).answerAccountOwnerDialogIfShown('s', state);
    expect(keys).toEqual(['Down', 'Down', 'Enter', 'Up', 'Enter']);
  });

  it('unrecognised dialog → no keys sent, reported loudly', async () => {
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    pane.rows = ['Exit Claude Code', 'Change login', 'Copy conversation here'];
    pane.text = ownerPane(pane.rows, 0);
    await (manager as unknown as Internals).answerAccountOwnerDialogIfShown('s', { attempted: false });
    expect(keys).toEqual([]);
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ feature: 'SessionManager.accountOwnerDialog' }));
    expect(errors.mock.calls.some(c => String(c[0]).includes('ACCOUNT-OWNER DIALOG NOT ANSWERED'))).toBe(true);
    expect(manager.classifyPaneState('s')).toBe('menu');
  });

  it('the trust dialog is left to its existing handling (no keys from this path)', async () => {
    pane.text = [
      ' Quick safety check: Is this a project you created or one you trust?',
      ' ❯ No, exit',
      '   Yes, I trust this folder',
      ' Enter to confirm · Esc to cancel',
    ].join('\n');
    await (manager as unknown as Internals).answerAccountOwnerDialogIfShown('s', { attempted: false });
    expect(keys).toEqual([]);
  });

  it('waitForClaudeReady answers the dialog, then waits for the real prompt', async () => {
    vi.useFakeTimers();
    vi.spyOn(manager, 'tmuxSessionExists').mockReturnValue(true);
    vi.spyOn(manager, 'isPaneDead').mockReturnValue(false);
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const result = manager.waitForClaudeReady('s', 20_000);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await result).toBe(true);
    expect(keys).toEqual(['Down', 'Down', 'Enter', 'Up', 'Enter']);
  });
});
