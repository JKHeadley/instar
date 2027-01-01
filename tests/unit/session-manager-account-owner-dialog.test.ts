/**
 * Wiring: SessionManager answers the "This session belongs to another account" dialog during
 * its readiness wait, before any message is typed, and never types into it otherwise.
 * tmux is mocked; the pane and key presses are faked on the manager's own capture/sendKey.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as hygiene from '../../src/core/durableSecretScrub.js';
import { makeTmuxTrustDriver } from '../../src/core/codexHookArm.js';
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
  answerAccountOwnerDialogIfShown(s: string, st: { attempted: boolean; attempts?: number; login?: string | null }): Promise<void>;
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
    // After the manager is built, so only the answer's own timers are faked.
    vi.useFakeTimers();
  });

  // The answer's 200 ms re-reads run on a fake clock (Chief, 14 Dec 2026: these cases used to wait
  // about 20 s in real time). Each answer gets one fixed advance, far above its own bounded polling
  // (at most 14 s of 200 ms re-reads); no run-all-timers, so nothing here can loop without end.
  const answer = async (state: { attempted: boolean; attempts?: number; login?: string | null }): Promise<void> => {
    const done = (manager as unknown as Internals).answerAccountOwnerDialogIfShown('s', state);
    await vi.advanceTimersByTimeAsync(60_000);
    await done;
  };

  afterEach(() => {
    vi.mocked(execFileSync).mockReset().mockReturnValue('');
    vi.useRealTimers();
    vi.restoreAllMocks();
    manager.stopMonitoring();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/session-manager-account-owner-dialog.test.ts:cleanup' });
  });

  const file = () => path.join(dir, '.instar', 'logs', 'startup-answers.jsonl');
  const rows = () => fs.existsSync(file())
    ? fs.readFileSync(file(), 'utf8').trim().split('\n').map(l => JSON.parse(l)) : [];

  function failWrites() {
    return vi.spyOn(fs, 'fchmodSync').mockImplementation(() => { throw new Error('read only'); });
  }

  // Only the pane reads and process calls are invented. All four drivers write through the real log.
  function terminal(frames: string[]) {
    const sent: string[] = [];
    const run = vi.mocked(execFileSync);
    run.mockImplementation(((_cmd: string, args: string[]) => {
      if (args[0] === 'capture-pane') return frames.shift() ?? '';
      if (_cmd === 'sleep') vi.advanceTimersByTime(1000);
      if (args[0] === 'send-keys') sent.push(...args.slice(3));
      return '';
    }) as unknown as typeof execFileSync);
    return sent;
  }

  function consent(question: string, history = '') {
    pane.text = [history, question, '❯ 1. No, exit', '2. Yes, I accept', 'other history'].join('\n');
    const sent = terminal([]);
    expect((manager as unknown as Internals).detectClaudePrompt('s')).toBe(false);
    expect(sent).toEqual(['Down', 'Enter']);
  }

  it('shows a different question that matched both consent labels without exposing the sample key', () => {
    const pretend = 'sk-' + 'x'.repeat(24);
    consent('Replace sample ' + pretend + '?', 'unrelated history');
    expect(rows().map(r => r.keySent)).toEqual(['Down', 'Enter']);
    expect(rows()[1]).toMatchObject({
      sessionName: 's', framework: 'claude-code', step: 'start', ts: expect.any(Number),
      question: 'Accept? (any screen with both labels)', choice: 'Yes, I accept', reason: expect.stringContaining('consent'),
      choices: 'No, exit / Yes, I accept', after: 'unknown',
      shown: 'Replace sample [REDACTED:openai-key]?\n❯ 1. No, exit\n2. Yes, I accept',
    });
    expect(JSON.stringify(rows())).not.toContain(pretend);
    expect(JSON.stringify(rows())).not.toContain('history');
    expect(fs.statSync(file()).mode & 0o777).toBe(0o600);
    const failure = failWrites();
    consent('Try again?');
    expect(failure).toHaveBeenCalled();
    expect(rows()).toHaveLength(2);
  });

  it('keeps the known bypass warning above its choices and leaves older history out', () => {
    const warning = [
      'WARNING: Claude Code running in Bypass Permissions mode',
      'This mode should only be used in a sandboxed container/VM.',
      'By proceeding, you accept all responsibility for actions taken while running in Bypass Permissions mode.',
    ];
    consent(warning.join('\n\n'), 'unrelated history');
    expect(rows().map(r => r.shown)).toEqual(Array(2).fill(
      [warning[0], warning[2], '❯ 1. No, exit', '2. Yes, I accept'].join('\n'),
    ));
    expect(rows()[1].question).toBe('Accept? (any screen with both labels)');
  });

  it('names the longer bypass dialog by its heading and the sentence that is accepted', () => {
    consent([
      'WARNING: Claude Code running in Bypass Permissions mode', '',
      'In Bypass Permissions mode, Claude Code will not ask for your approval.',
      'This mode should only be used in a sandboxed container/VM.', '',
      'By proceeding, you accept all responsibility for actions taken while running in Bypass Permissions mode.', '',
      'https://docs.example.com/security', '',
    ].join('\n'), 'unrelated history');
    expect(rows().map(r => r.shown)).toEqual(Array(2).fill([
      'WARNING: Claude Code running in Bypass Permissions mode',
      'By proceeding, you accept all responsibility for actions taken while running in Bypass Permissions mode.',
      '❯ 1. No, exit', '2. Yes, I accept',
    ].join('\n')));
  });

  it('keeps the two consent labels alone when no question stands directly above them', () => {
    consent('Shall we sell the sample boat?\n', 'unrelated history');
    consent('a remark that asks nothing', 'unrelated history');
    consent('WARNING: an older remark\nanother remark', 'unrelated history');
    expect(rows().map(r => r.shown)).toEqual(Array(6).fill('❯ 1. No, exit\n2. Yes, I accept'));
  });

  it('takes an older bypass warning above another question for history', () => {
    consent([
      'WARNING: Claude Code running in Bypass Permissions mode',
      'By proceeding, you accept all responsibility for actions taken while running in Bypass Permissions mode.',
      'unrelated history', 'Replace sample?',
    ].join('\n'));
    expect(rows().map(r => r.shown)).toEqual(Array(2).fill('Replace sample?\n❯ 1. No, exit\n2. Yes, I accept'));
  });

  it('records a refused copy move as failed without claiming an Enter', async () => {
    vi.mocked(manager.sendKey).mockReturnValueOnce(false);
    await answer({ attempted: false });
    expect(rows()).toMatchObject([{ keyAttempted: 'Down', outcome: 'send-failed', after: 'unknown' }]);
    expect(rows()[0]).not.toHaveProperty('keySent');
    expect(manager.sendKey).toHaveBeenCalledTimes(1);
  });

  it('withholds the whole question when cleaning throws or the dialog is oversized', () => {
    const scrub = vi.spyOn(hygiene, 'scrubForStore').mockImplementation(() => { throw new Error('unavailable'); });
    consent('Retain sample?');
    scrub.mockRestore();
    consent('x'.repeat(800) + '?');
    consent('Replace ' + 'x'.repeat(722) + ' a@b?'); // fits before the mask, not after it
    expect(rows().map(r => r.shown)).toEqual(Array(6).fill('shown text left out'));
  });

  it('repairs loose modes on the old log before rotation and on the current log before append', () => {
    fs.mkdirSync(path.dirname(file()), { recursive: true });
    fs.writeFileSync(file(), '');
    fs.truncateSync(file(), 8 * 1024 * 1024 + 1);
    fs.chmodSync(file(), 0o644);
    consent('Continue?');
    expect(fs.existsSync(file() + '.1')).toBe(true);
    expect(fs.statSync(file() + '.1').mode & 0o777).toBe(0o600);
    fs.chmodSync(file(), 0o644);
    consent('Continue?');
    expect(fs.statSync(file()).mode & 0o777).toBe(0o600);
    expect(rows()).toHaveLength(4);
  });

  it('records copy and confirmation separately without login addresses or extra keys', async () => {
    const expected = ['Down', 'Down', 'Enter', 'Up', 'Enter'];
    await answer({ attempted: false });
    expect(keys).toEqual(expected);
    expect(rows().map(r => r.keySent)).toEqual(expected);
    expect(rows().map(r => r.after)).toEqual(['still there', 'still there', 'gone', 'still there', 'unknown']);
    expect(rows()[2].shown).toBe('This session belongs to another account\nExit Claude Code\nChange login\n❯ Copy to <login> and continue');
    expect(rows()[4].shown).toBe('Copy this session to <login>?\n❯ Continue\nGo Back');
    expect(rows().map(r => r.choice)).toEqual(['Copy and continue', 'Copy and continue', 'Copy and continue', 'Continue', 'Continue']);
    expect(JSON.stringify(rows())).not.toContain('@');
    pane = { rows: ROWS, focused: 0, text: ownerPane(ROWS, 0), phase: 'owner', confirmFocused: 1 };
    keys.length = 0;
    const failure = failWrites();
    const state = { attempted: false };
    await answer(state);
    expect(state.attempted).toBe(true);
    expect(keys).toEqual(expected);
    expect(failure).toHaveBeenCalled();
  });

  it('leaves out a login without an address and its spaced name in both dialogs, also when the mask makes the text too long', async () => {
    vi.mocked(manager.captureOutput).mockImplementation(() => pane.text.replaceAll('user@example.com', 'demo  (Sample Person)'));
    await answer({ attempted: false });
    expect(rows()[2]?.shown).toEqual(expect.stringContaining('❯ Copy to <login> and continue'));
    expect(rows()[4]?.shown).toBe('Copy this session to <login>?\n❯ Continue\nGo Back');
    expect(JSON.stringify(rows())).not.toMatch(/demo|Sample/);

    const long = ['x'.repeat(688), 'Change login', 'Copy to d and continue'];
    pane = { rows: long, focused: 0, text: ownerPane(long, 0), phase: 'owner', confirmFocused: 1 };
    vi.mocked(manager.captureOutput).mockImplementation(() => pane.text.replaceAll('user@example.com', 'd'));
    await answer({ attempted: false });
    expect(rows().slice(5, 8).map(r => r.shown)).toEqual(Array(3).fill('shown text left out'));
  });

  it('tracks confined focus and dismissal without recording the typed task or changing the keys', async () => {
    const ws = '/fixture';
    const trust = 'Is this a project you created or one you trust?';
    const browser = 'Claude in Chrome extension detected';
    const rule = '─'.repeat(24);
    const ready = [rule, '❯', rule, "don't ask on"].join('\n');
    const line = 'Your task is in a fixture';
    const drive = async () => {
      keys.length = 0;
      const frames = [
        [ws, trust, 'guide', '❯ No, exit', 'Yes, I trust this folder'].join('\n'),
        [ws, trust, 'guide', 'No, exit', '❯ Yes, I trust this folder'].join('\n'),
        [browser, 'guide', '❯ No, keep browser tools off', 'Yes, use my browser'].join('\n'),
        ready, ready.replace('❯', '❯ ' + line), ready,
      ];
      terminal(frames);
      vi.spyOn(manager, 'tmuxSessionExists').mockReturnValue(true);
      vi.spyOn((manager as any).state, 'saveSession').mockImplementation(() => undefined);
      const driver = manager as unknown as {
        runConfinedStartup(session: { id: string; tmuxSession: string }, workspace: string, line: string, sleep: () => Promise<void>): Promise<boolean>;
      };
      expect(await driver.runConfinedStartup({ id: 'fixture', tmuxSession: 's' }, ws, line, async () => {})).toBe(true);
      expect(keys).toEqual(['Down', 'Enter', 'Enter', 'Enter']);
      expect(frames).toHaveLength(0);
    };
    await drive();
    expect(rows().map(r => r.after)).toEqual(['still there', 'gone', 'gone']);
    expect(rows()[1].shown).toBe([ws, trust, 'No, exit', '❯ Yes, I trust this folder'].join('\n'));
    expect(rows()[2].choice).toBe('Keep off');
    expect(rows()[2].shown).toBe([browser, '❯ No, keep browser tools off', 'Yes, use my browser'].join('\n'));
    expect(JSON.stringify(rows())).not.toContain(line);
    const failure = failWrites();
    await drive();
    expect(failure).toHaveBeenCalled();
  });

  it('records both standalone trust dialogs without changing the launch or teardown keys', () => {
    const trustPrompt = [
      '> You are in /private/tmp',
      '  Do you trust the contents of this directory? Working with untrusted',
      '  contents comes with higher risk of prompt injection.',
      '› 1. Yes, continue',
      '  2. No, quit',
      '  Press enter to continue',
    ].join('\n');
    const hookPrompt = [
      'Hooks need review',
      '1 hook is new or changed.',
      'Hooks can run outside the sandbox after you trust them.',
      '',
      '› 1. Review hooks',
      '  2. Trust all and continue',
      "  3. Continue without trusting (hooks won't run)",
      'Press enter to confirm',
    ].join('\n');
    const drive = () => {
      const sent = terminal([trustPrompt, hookPrompt]);
      makeTmuxTrustDriver({ tmuxPath: '/fixture/tmux', codexBinary: 'fixture' })({
        projectDir: dir, codexHome: dir, hooksJsonPath: path.join(dir, 'hooks.json'),
      });
      expect(sent).toEqual(['fixture', 'Enter', 'Enter', 'Down', 'Enter', 'C-c']);
    };
    drive();
    expect(rows().map(r => r.keySent)).toEqual(['Enter', 'Down', 'Enter']);
    expect(rows()[0]).toMatchObject({ framework: 'codex-cli', choice: 'Yes, continue', after: 'gone' });
    expect(rows()[2]).toMatchObject({ choice: 'Trust all and continue', after: 'unknown' });
    expect(rows()[0].shown).toBe('Do you trust the contents of this directory? Working with untrusted\n› 1. Yes, continue\n2. No, quit');
    expect(rows()[2].shown).toBe("Hooks need review\n› 1. Review hooks\n2. Trust all and continue\n3. Continue without trusting (hooks won't run)");
    const failure = failWrites();
    drive();
    expect(failure).toHaveBeenCalled();
    // A slow disk must not hold up the clean-up: the session is ended before the log is touched.
    const run = vi.mocked(execFileSync).mock;
    const ended = run.calls.findLastIndex(c => c[1]?.[0] === 'kill-session');
    expect(run.invocationCallOrder[ended]).toBeLessThan(failure.mock.invocationCallOrder[0]);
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
    await answer(state);
    expect(keys).toEqual(['Down', 'Down', 'Enter', 'Up', 'Enter']);
    expect(state.attempted).toBe(true);
    pane.phase = 'owner'; pane.focused = 0;
    pane.text = ownerPane(ROWS, 0); // even if it came back, no second answer in this wait
    await answer(state);
    expect(keys).toEqual(['Down', 'Down', 'Enter', 'Up', 'Enter']);
  });

  it('two readiness waits on one session: exactly one answers, and no false alarm fires', async () => {
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report');
    const internals = manager as unknown as Internals;
    const first = { attempted: false };
    const second: { attempted: boolean; attempts?: number } = { attempted: false };
    // Both start on the same dialog at the same moment, as the inject wait and a resumed
    // session's spawn wait did (Token Pacing reproduction, 14 Dec).
    const a = internals.answerAccountOwnerDialogIfShown('s', first);
    const b = internals.answerAccountOwnerDialogIfShown('s', second);
    await vi.advanceTimersByTimeAsync(60_000);
    await Promise.all([a, b]);
    expect(keys).toEqual(['Down', 'Down', 'Enter', 'Up', 'Enter']);
    expect(first.attempted).toBe(true);
    expect(second.attempted).toBe(false);
    expect(second.attempts ?? 0).toBe(0);
    expect(report.mock.calls.filter(c => (c[0] as { feature: string }).feature === 'SessionManager.accountOwnerDialog')).toHaveLength(0);
    // The second wait looks again on its next check: the dialog is gone, so it sends nothing.
    await answer(second);
    expect(keys).toEqual(['Down', 'Down', 'Enter', 'Up', 'Enter']);
  });

  it('the per-session hold is released when an answer ends, even on a throw, and never blocks another session', async () => {
    const internals = manager as unknown as Internals & { ownerDialogAnswering: Set<string> };
    vi.mocked(manager.sendKey).mockImplementationOnce(() => { throw new Error('tmux gone'); });
    // The rejection is handled on the inner promise before any timer moves (Identity 78d04df1).
    const thrown = expect(internals.answerAccountOwnerDialogIfShown('s', { attempted: false })).rejects.toThrow('tmux gone');
    await vi.advanceTimersByTimeAsync(60_000);
    await thrown;
    expect(internals.ownerDialogAnswering.size).toBe(0);
    internals.ownerDialogAnswering.add('another-session');
    pane.phase = 'owner'; pane.focused = 0; pane.text = ownerPane(ROWS, 0); keys.length = 0;
    const state = { attempted: false };
    await answer(state);
    expect(state.attempted).toBe(true);
  });

  it('unrecognised dialog → no keys sent, reported loudly', async () => {
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    pane.rows = ['Exit Claude Code', 'Change login', 'Copy conversation here'];
    pane.text = ownerPane(pane.rows, 0);
    await answer({ attempted: false });
    expect(keys).toEqual([]);
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ feature: 'SessionManager.accountOwnerDialog' }));
    expect(errors.mock.calls.some(c => String(c[0]).includes('ACCOUNT-OWNER DIALOG NOT ANSWERED'))).toBe(true);
    expect(manager.classifyPaneState('s')).toBe('menu');
  });

  it('13 Dec 2026: an unverified answer is looked at again on the next readiness check and then confirmed', async () => {
    const warns = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    const realSend = (manager.sendKey as unknown as { getMockImplementation(): (s: string, k: string) => boolean }).getMockImplementation()!;
    let frozen = true; // the first answer's arrow does not move the focus
    vi.spyOn(manager, 'sendKey').mockImplementation((s: string, key: string) => {
      if (frozen && key !== 'Enter') { keys.push(key); return true; }
      return realSend(s, key);
    });
    const state: { attempted: boolean; attempts?: number } = { attempted: false };
    await answer(state);
    expect(keys).toEqual(['Down']);
    expect(state.attempted).toBe(false);
    expect(report).not.toHaveBeenCalled();
    expect(warns.mock.calls.some(c => String(c[0]).includes('attempt 1 of 3'))).toBe(true);
    frozen = false;
    await answer(state);
    expect(keys).toEqual(['Down', 'Down', 'Down', 'Enter', 'Up', 'Enter']);
    expect(state.attempted).toBe(true);
    expect(pane.phase).toBe('ready');
  }, 20_000);

  it('three unverified answers → reported loudly once, then no further key in this wait', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    vi.spyOn(manager, 'sendKey').mockImplementation((_s: string, key: string) => { keys.push(key); return true; }); // focus never moves
    const state: { attempted: boolean; attempts?: number } = { attempted: false };
    for (let i = 0; i < 4; i++) await answer(state);
    expect(keys).toEqual(['Down', 'Down', 'Down']);
    expect(keys).not.toContain('Enter');
    expect(report).toHaveBeenCalledTimes(1);
    expect(errors.mock.calls.some(c => String(c[0]).includes('after 3 attempts'))).toBe(true);
    expect(state.attempted).toBe(true);
    expect(String((report.mock.calls[0][0] as { fallback: string }).fallback)).toContain('no Enter sent');
    expect(manager.classifyPaneState('s')).toBe('menu');
  }, 20_000);

  it('Identity 80b52151: the first dialog lingering after Enter on Copy → reported once, never a second Enter', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    pane.focused = 2; pane.text = ownerPane(ROWS, 2); // Copy already focused
    vi.spyOn(manager, 'sendKey').mockImplementation((_s: string, key: string) => { keys.push(key); return true; }); // Enter not taken
    const state: { attempted: boolean; attempts?: number; login?: string | null } = { attempted: false };
    for (let i = 0; i < 3; i++) await answer(state);
    expect(keys).toEqual(['Enter']);
    expect(report).toHaveBeenCalledTimes(1);
    expect(errors.mock.calls.some(c => String(c[0]).includes('not retried'))).toBe(true);
  }, 20_000);

  it('Identity 80b52151: the second dialog stuck unfocused → reported on that attempt, not after three', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    const stuck = confirmPane(-1); // no row ever focused
    vi.spyOn(manager, 'captureOutput').mockImplementation(() => (pane.phase === 'confirm' ? stuck : pane.text));
    const state: { attempted: boolean; attempts?: number; login?: string | null } = { attempted: false };
    await answer(state);
    expect(state.attempted).toBe(true);
    expect(report).toHaveBeenCalledTimes(1);
    await answer(state);
    expect(keys.filter(k => k === 'Enter')).toHaveLength(1);
  }, 20_000);

  it('Identity 80b52151: a retry whose dialog now names another login sends no key', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    vi.spyOn(manager, 'sendKey').mockImplementation((_s: string, key: string) => { keys.push(key); return true; }); // focus never moves
    const state: { attempted: boolean; attempts?: number; login?: string | null } = { attempted: false };
    await answer(state);
    expect(keys).toEqual(['Down']);
    expect(state.login).toBe('user@example.com');
    pane.text = pane.text.split('user@example.com').join('other@example.com');
    await answer(state);
    expect(keys).toEqual(['Down']);
    expect(state.attempted).toBe(true);
  }, 20_000);

  it('Identity bad8d525: the login is bound from the frame the answer acted on, never stored as null from an unreadable first frame', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    vi.spyOn(manager, 'sendKey').mockImplementation((_s: string, key: string) => { keys.push(key); return true; }); // focus never moves
    let calls = 0;
    // The first look sees the dialog mid-repaint: headline and footer, no rows (does not parse).
    const torn = ['  This session belongs to another account', '', '  Enter to confirm · Esc to exit'].join('\n');
    vi.spyOn(manager, 'captureOutput').mockImplementation(() => (calls++ === 0 ? torn : pane.text));
    const state: { attempted: boolean; attempts?: number; login?: string | null } = { attempted: false };
    await answer(state);
    expect(keys).toEqual(['Down']);
    expect(state.login).toBe('user@example.com');
    pane.text = pane.text.split('user@example.com').join('other@example.com');
    await answer(state);
    expect(keys).toEqual(['Down']);
  }, 20_000);

  it('Identity bad8d525: an Enter that sendKey reports as failed is never retried, and the report says one Enter was attempted', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    pane.focused = 2; pane.text = ownerPane(ROWS, 2); // Copy already focused
    vi.spyOn(manager, 'sendKey').mockImplementation((_s: string, key: string) => { keys.push(key); return key !== 'Enter'; });
    const state: { attempted: boolean; attempts?: number; login?: string | null } = { attempted: false };
    for (let i = 0; i < 3; i++) await answer(state);
    expect(keys).toEqual(['Enter']);
    expect(state.attempted).toBe(true);
    expect(report).toHaveBeenCalledTimes(1);
    expect(String((report.mock.calls[0][0] as { fallback: string }).fallback)).toContain('after one Enter attempt on the Copy row (delivery not confirmed)');
    expect(errors.mock.calls.some(c => String(c[0]).includes('Enter was attempted once, on the Copy row'))).toBe(true);
  }, 20_000);

  // Identity 2faa2374: after Enter on Copy, a confirmation that cannot be answered is reported with
  // that Enter counted (never as "no Enter sent") and is never answered again.
  for (const [name, change] of [
    ['reworded', (t: string) => t.replace('    Continue', '    Yes, copy it').replace('  ❯ Continue', '  ❯ Yes, copy it')],
    ['naming another login', (t: string) => t.replace('Copy this session to user@example.com?', 'Copy this session to other@example.com?')],
  ] as const) {
    it(`Identity 2faa2374: a confirmation ${name} after Copy is reported as one Enter attempt and never retried`, async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
      const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
      pane.focused = 2; pane.text = ownerPane(ROWS, 2); // Copy already focused
      vi.spyOn(manager, 'captureOutput').mockImplementation(() => (pane.phase === 'confirm' ? change(pane.text) : pane.text));
      const state: { attempted: boolean; attempts?: number; login?: string | null } = { attempted: false };
      for (let i = 0; i < 3; i++) await answer(state);
      expect(keys).toEqual(['Enter']);
      expect(state.attempted).toBe(true);
      expect(report).toHaveBeenCalledTimes(1);
      const fallback = String((report.mock.calls[0][0] as { fallback: string }).fallback);
      expect(fallback).toContain('after one Enter attempt on the Copy row (delivery not confirmed)');
      expect(fallback).not.toContain('no Enter sent');
      expect(errors.mock.calls.some(c => String(c[0]).includes('Enter was attempted once, on the Copy row'))).toBe(true);
    }, 20_000);
  }

  it('Identity 2faa2374: an uncertain Enter on Continue is reported as two attempts and never retried', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    pane.focused = 2; pane.text = ownerPane(ROWS, 2); // Copy already focused; Continue focused after one Up
    const move = manager.sendKey.bind(manager);
    let enters = 0;
    vi.spyOn(manager, 'sendKey').mockImplementation((s: string, key: string) => {
      const ok = move(s, key);
      if (key === 'Enter') enters++;
      return key === 'Enter' && enters === 2 ? false : ok;
    });
    const state: { attempted: boolean; attempts?: number; login?: string | null } = { attempted: false };
    for (let i = 0; i < 3; i++) await answer(state);
    expect(keys.filter(k => k === 'Enter')).toHaveLength(2);
    expect(state.attempted).toBe(true);
    expect(report).toHaveBeenCalledTimes(1);
    expect(String((report.mock.calls[0][0] as { fallback: string }).fallback)).toContain('after Enter attempts on the Copy row and on Continue (delivery not confirmed)');
    expect(errors.mock.calls.some(c => String(c[0]).includes('Enter was attempted twice'))).toBe(true);
  }, 20_000);

  it('an unrecognised dialog is never answered a second time', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    pane.rows = ['Exit Claude Code', 'Change login', 'Copy conversation here'];
    pane.text = ownerPane(pane.rows, 0);
    const state: { attempted: boolean; attempts?: number } = { attempted: false };
    await answer(state);
    await answer(state);
    expect(keys).toEqual([]);
    expect(report).toHaveBeenCalledTimes(1);
  });

  it('the trust dialog is left to its existing handling (no keys from this path)', async () => {
    pane.text = [
      ' Quick safety check: Is this a project you created or one you trust?',
      ' ❯ No, exit',
      '   Yes, I trust this folder',
      ' Enter to confirm · Esc to cancel',
    ].join('\n');
    await answer({ attempted: false });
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
