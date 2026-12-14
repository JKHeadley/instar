// safe-fs-allow: test file — tmpdir fixtures only.

/**
 * A pasted message whose Enter is swallowed is recovered every time, not once per session.
 *
 * Observed 14 Dec 2026: two hand-offs were typed into an idle Claude Code session at 04:45:42
 * and 04:45:47, their Enter did not submit them, and they sat in the input box for 9 minutes
 * until a third message's Enter sent all three at once. The monitor's stuck-paste retry (it
 * re-presses Enter when the input box shows "[Pasted text #N]") had already been spent at
 * 03:10 in that session, and it was armed only once per session lifetime.
 *
 * These tests drive the REAL monitor tick of a real SessionManager. Only the tmux edges are
 * stubbed: what the pane shows, whether the session is alive and idle, and the Enter the retry
 * presses (recorded, never sent).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { waitFor } from '../helpers/setup.js';
import { PASTE_PLACEHOLDER, pasteStuckAtLivePrompt } from '../../src/core/stuckPaste.js';
import type { Session } from '../../src/core/types.js';

const RULE = '─'.repeat(60);
const FOOTER = '  ⏵⏵ bypass permissions on (shift+tab to cycle)';
const stuck = (n: number, lines = 22) => ['Earlier output.', '', RULE, `❯ [Pasted text #${n} +${lines} lines]`, RULE, FOOTER].join('\n');
const clean = ['Earlier output.', '', RULE, '❯ ', RULE, FOOTER].join('\n');

describe('pasteStuckAtLivePrompt', () => {
  it('matches both placeholder forms Claude Code draws', () => {
    expect(PASTE_PLACEHOLDER.test('[Pasted text #1]')).toBe(true);
    expect(PASTE_PLACEHOLDER.test('[Pasted text #3 +22 lines]')).toBe(true);
    expect(pasteStuckAtLivePrompt(stuck(1))).toBe(true);
    expect(pasteStuckAtLivePrompt(['x', RULE, '❯ [Pasted text #2]', RULE, FOOTER].join('\n'))).toBe(true);
  });

  it('the multi-line form was missed by the pattern it replaces', () => {
    expect(/\[Pasted text #\d+\]/.test('❯ [Pasted text #1 +22 lines]')).toBe(false);
  });

  it('a placeholder in history above an empty live prompt does not count', () => {
    const history = ['❯ [Pasted text #1 +22 lines]', '', '● Done.', '', RULE, '❯ ', RULE, FOOTER].join('\n');
    expect(pasteStuckAtLivePrompt(history)).toBe(false);
  });

  it('no prompt line, quoted text and empty input do not count', () => {
    expect(pasteStuckAtLivePrompt('[Pasted text #1]\n> bypass permissions on')).toBe(false);
    expect(pasteStuckAtLivePrompt(['x', RULE, '❯ I quoted "Pasted text #1" here', RULE].join('\n'))).toBe(false);
    expect(pasteStuckAtLivePrompt(clean)).toBe(false);
    expect(pasteStuckAtLivePrompt('')).toBe(false);
    expect(pasteStuckAtLivePrompt(null)).toBe(false);
  });

  it('a choice dialog drawn over a stuck paste does not count: Enter would answer the dialog', () => {
    // Claude Code's menus use the same ❯ as their cursor, so the dialog's cursor line is the live one.
    const dialog = ['x', RULE, '❯ [Pasted text #1 +5 lines]', RULE, '', ' Do you want to proceed?', ' ❯ 1. Yes', '   2. No', '', ' Esc to cancel'].join('\n');
    expect(pasteStuckAtLivePrompt(dialog)).toBe(false);
    const boxed = ['x', RULE, '❯ [Pasted text #1 +5 lines]', RULE, '╭' + RULE + '╮', '│ Do you want to proceed?', '│ ❯ 1. Yes', '│   2. No', '╰' + RULE + '╯'].join('\n');
    expect(pasteStuckAtLivePrompt(boxed)).toBe(false);
  });

  it('a placeholder wrapped onto the next line of the input box counts; one below the box does not', () => {
    expect(pasteStuckAtLivePrompt(['x', RULE, '❯ please read this:', '  [Pasted text #4 +9 lines]', RULE, FOOTER].join('\n'))).toBe(true);
    expect(pasteStuckAtLivePrompt(['x', RULE, '❯ ', RULE, '  [Pasted text #4 +9 lines]'].join('\n'))).toBe(false);
  });
});

describe('the monitor re-presses Enter for each stuck paste, not once per session', () => {
  let tmp: string;
  let state: StateManager;
  let manager: SessionManager;
  let tick: () => Promise<void>;
  let pane: string;
  let enters: string[];
  const TMUX = 'fixture-stuck-paste';

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stuck-paste-'));
    fs.mkdirSync(path.join(tmp, '.instar', 'state'), { recursive: true });
    state = new StateManager(path.join(tmp, '.instar'));
    manager = new SessionManager({
      projectName: 'stuck-paste', projectDir: tmp, maxSessions: 5, protectedSessions: [], completionPatterns: [],
      // Every real tmux call made by an injection goes to a program that does nothing.
      tmuxPath: '/usr/bin/true', claudePath: '/usr/bin/true', framework: 'claude-code',
    } as ConstructorParameters<typeof SessionManager>[0], state, { bindMaintenanceTickForTesting: (t) => { tick = t; } });
    const session: Session = {
      id: 'stuck-paste-session', name: 'Stuck paste', tmuxSession: TMUX, status: 'running',
      framework: 'claude-code', startedAt: new Date(Date.now() - 60_000).toISOString(),
    } as Session;
    state.saveSession(session);
    pane = clean;
    enters = [];
    const m = manager as unknown as Record<string, unknown>;
    const stub = (name: string, impl: (...args: never[]) => unknown) => vi.spyOn(m as never, name as never).mockImplementation(impl as never);
    stub('isSessionAliveAsync', async () => true);
    stub('isSessionAlive', () => true);
    stub('tmuxSessionExists', () => true);
    stub('detectSessionCompletionMaybeAsync', async () => false);
    stub('detectCompletionMaybeAsync', async () => false);
    stub('recordBuildContextMaybeAsync', async () => undefined);
    stub('endIfLoginExpired', async () => false);
    stub('captureRawTailMaybeAsync', async () => pane);
    stub('captureOutputMaybeAsync', async () => pane);
    stub('captureMeaningfulTailMaybeAsync', async () => pane);
    stub('captureOutput', () => pane);
    stub('hasActiveProcessesMaybeAsync', async () => false);
    stub('hasActiveProcesses', () => false);
    stub('sendKeyMaybeAsync', async (_t: never, key: never) => { enters.push(String(key)); return true; });
  });

  afterEach(() => {
    manager.stopMonitoring();
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/stuck-paste-retry.test.ts' });
  });

  it('two swallowed Enters in one session lifetime are both recovered', async () => {
    // First stuck paste: the retry presses Enter once.
    pane = stuck(1);
    await tick();
    expect(enters).toEqual(['Enter']);
    // Still stuck on the next ticks: no second press for the same paste (no loop).
    await tick();
    await tick();
    expect(enters).toEqual(['Enter']);

    // The paste went through; later a new message is injected into the same session.
    pane = clean;
    const retried = (manager as unknown as { pasteRetried: Set<string> }).pasteRetried;
    expect(retried.has('stuck-paste-session')).toBe(true);
    manager.injectMessage(TMUX, 'A later hand-off that the session must act on.', { firstParty: { source: 'stuck-paste-test' } });
    // The injection runs asynchronously: wait until it has re-armed this session's retry and
    // finished (the monitor skips a pane whose injection is still in progress).
    const sequencer = (manager as unknown as { injectionSequencer(): { isBusy(t: string): boolean } }).injectionSequencer();
    await waitFor(() => !retried.has('stuck-paste-session') && !sequencer.isBusy(TMUX));

    // Its Enter is swallowed as well: the retry fires again for this new paste.
    pane = stuck(2);
    await tick();
    expect(enters).toEqual(['Enter', 'Enter']);
    await tick();
    expect(enters).toEqual(['Enter', 'Enter']);
  });

  it('a placeholder only in history, with an empty live prompt, presses nothing', async () => {
    pane = ['❯ [Pasted text #1 +22 lines]', '', '● Done.', '', RULE, '❯ ', RULE, FOOTER].join('\n');
    await tick();
    await tick();
    expect(enters).toEqual([]);
  });

  it('the multi-line placeholder form is recovered (the old pattern missed it)', async () => {
    pane = stuck(7, 140);
    await tick();
    expect(enters).toEqual(['Enter']);
  });
});
