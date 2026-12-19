/**
 * The "This session belongs to another account" dialog (Claude Code 2.1.337).
 *
 * INCIDENT (2026-12-11, reproduced on the Studio): instar resumed a conversation
 * (`claude --resume <uuid>`) under a different login than the one that started it. Within
 * ~0.8 s the CLI painted this dialog over the transcript. Its rows carry no numbers, so the
 * menu test missed it, and the focused row's `❯` read as the input box. instar typed its first
 * message and pressed Enter, which selected the default "Exit Claude Code": the session quit
 * with code 0, "/exit" in its history and no model call.
 *
 * The fixtures are the captured pane text (the login replaced by user@example.com).
 */

import { describe, it, expect } from 'vitest';
import {
  parseAccountOwnerDialog,
  paneShowsAccountOwnerDialog,
  answerAccountOwnerDialog,
  parseCopyConfirmDialog,
  MAX_OWNER_DIALOG_MOVES,
} from '../../src/core/accountOwnerDialog.js';
import { classifyPaneReadiness, isReadyPromptTail } from '../../src/core/claudeReadinessProbe.js';

/** Captured at 0.79 s after `claude --resume` (tmux 200x50), login replaced. */
const OWNER_DIALOG_CAPTURE = [
  '  Message ID: 62bd1f92-9975-4749-8795-49b527a12633',
  '  ' + '─'.repeat(80),
  '',
  '  Ran 1 shell command',
  '',
  '⏺ The Chief asked me to drop my wording about a 58.40 GB Laptop hold, since no such rule exists. I\'ve dropped it.',
  '',
  '  The Laptop limits I work to are its documented stop below 12 GiB and my own report floor.',
  '',
  '✻ Cooked for 23s · done Thursday 11:34 PM',
  '▔'.repeat(200),
  '  This session belongs to another account',
  '',
  '  Started as    another account',
  '  Logged in as  user@example.com',
  '',
  '  ❯ Exit Claude Code',
  '    Change login',
  '    Copy to user@example.com and continue',
  '',
  '',
  '  Enter to confirm · Esc to exit',
  '',
].join('\n');

/**
 * Claude Code 2.1.347 (14 Dec 2026): the same dialog with its footer in LOWER case, from the
 * startup tail of a session that died at it (login replaced). The case-sensitive footer test
 * missed it, the pane read ready, and the first message's Enter chose "Exit Claude Code".
 */
const OWNER_DIALOG_CAPTURE_2_1_347 = [
  '  The rule is noted: any work on the Laptop goes through Turns, one job at a time.',
  '✻ Cooked for 5s · done 4:46 PM',
  '▔'.repeat(200),
  '  This session belongs to another account',
  '  Started as    another account',
  '  Logged in as  user@example.com',
  '  ❯ Exit Claude Code',
  '    Change login',
  '    Copy to user@example.com and continue',
  '  enter to confirm · esc to exit',
].join('\n');

/** The same frames as the 2.1.337 captures, with the 2.1.347 lower-case footer. */
const lowerFooter = (text: string) => text.replace(/Enter to confirm · Esc to/g, 'enter to confirm · esc to');

/** Captured on the same machine (claude 2.1.337): the folder-trust dialog. Must be untouched. */
const TRUST_DIALOG_CAPTURE = [
  '─'.repeat(200),
  ' Accessing workspace:',
  '',
  ' /private/tmp/claude-501/s/516166997560/scratchpad/resume-repro',
  '',
  ' Quick safety check: Is this a project you created or one you trust? (Like your own code, a well-known open source project, or work from your team). If not, take a moment to review what\'s in this',
  ' folder first.',
  '',
  ' Claude Code\'ll be able to read, edit, and execute files here.',
  '',
  ' Security guide',
  '',
  ' ❯ No, exit',
  '   Yes, I trust this folder',
  '',
  ' Enter to confirm · Esc to cancel',
  '',
].join('\n');

/** A normal ready prompt after a resume. */
const READY_CAPTURE = [
  '✻ Cooked for 23s · done Thursday 11:34 PM',
  '╭──────────────────────────────╮',
  '│ ❯                            │',
  '╰──────────────────────────────╯',
  '  ⏵⏵ bypass permissions on (shift+tab to cycle)',
].join('\n');

function tail6(text: string): string {
  return text.split('\n').filter(l => l.trim()).slice(-6).join('\n');
}

/** Build an owner-dialog pane with the given rows and focused index (2.1.337 layout). */
function ownerPane(rows: string[], focused: number, login = 'user@example.com'): string {
  return [
    '✻ Cooked for 23s · done Thursday 11:34 PM',
    '  This session belongs to another account',
    '',
    '  Started as    another account',
    `  Logged in as  ${login}`,
    '',
    ...rows.map((r, i) => (i === focused ? `  ❯ ${r}` : `    ${r}`)),
    '',
    '  Enter to confirm · Esc to exit',
  ].join('\n');
}

const ROWS = ['Exit Claude Code', 'Change login', 'Copy to user@example.com and continue'];

const WARNING = '  Continuing this conversation in a new account shares its history, including the files that Claude read, with that account.';

/** Captured 0.01 s after Enter on the Copy row (claude 2.1.337): no row focused yet. */
const COPY_CONFIRM_UNFOCUSED = [
  '✻ Cooked for 23s · done Thursday 11:34 PM',
  '▔'.repeat(200),
  '  Copy this session to user@example.com?',
  '',
  WARNING,
  '',
  '    Continue',
  '    Go Back',
  '',
  '',
  '  Enter to confirm · Esc to cancel',
  '',
].join('\n');

/** Captured 0.62 s after Enter: the focus has settled on "Go Back" (the default). */
const COPY_CONFIRM_FOCUSED = COPY_CONFIRM_UNFOCUSED.replace('    Go Back', '  ❯ Go Back');

function confirmPane(rows: string[], focused: number, login = 'user@example.com'): string {
  return [
    '✻ Cooked for 23s · done Thursday 11:34 PM',
    `  Copy this session to ${login}?`,
    '',
    WARNING,
    '',
    ...rows.map((r, i) => (i === focused ? `  ❯ ${r}` : `    ${r}`)),
    '',
    '  Enter to confirm · Esc to cancel',
  ].join('\n');
}

const CONFIRM_ROWS = ['Continue', 'Go Back'];

/**
 * A fake pane that behaves like the real two-step flow: arrows move the focus (no wrap), Enter
 * on Copy opens the confirmation (unfocused for `unfocusedCaptures` reads, then on Go Back),
 * Enter on Continue reaches the prompt. Enter on any other row "exits".
 */
function fakePane(rows: string[], focused: number, opts: {
  ignoreArrows?: boolean;
  confirmRows?: string[];
  confirmLogin?: string;
  unfocusedCaptures?: number;
  skipConfirm?: boolean;
} = {}) {
  const confirmRows = opts.confirmRows ?? CONFIRM_ROWS;
  const state = {
    phase: 'owner' as 'owner' | 'confirm' | 'ready' | 'exited',
    focused,
    confirmFocused: -1,
    unfocusedLeft: opts.unfocusedCaptures ?? 3,
    keys: [] as string[],
  };
  const text = (): string => {
    if (state.phase === 'owner') return ownerPane(rows, state.focused);
    if (state.phase === 'confirm') {
      if (state.confirmFocused < 0) {
        if (state.unfocusedLeft > 0) state.unfocusedLeft--;
        else state.confirmFocused = Math.max(0, confirmRows.indexOf('Go Back'));
      }
      return confirmPane(confirmRows, state.confirmFocused, opts.confirmLogin);
    }
    return state.phase === 'ready' ? READY_CAPTURE : 'EXITED';
  };
  return {
    state,
    deps: {
      capture: () => text(),
      sendKey: (key: 'Up' | 'Down' | 'Enter') => {
        state.keys.push(key);
        if (state.phase === 'owner') {
          if (key === 'Enter') {
            state.phase = /^Copy to /.test(rows[state.focused]) ? (opts.skipConfirm ? 'ready' : 'confirm') : 'exited';
          } else if (!opts.ignoreArrows) {
            state.focused = key === 'Down' ? Math.min(rows.length - 1, state.focused + 1) : Math.max(0, state.focused - 1);
          }
        } else if (state.phase === 'confirm' && state.confirmFocused >= 0) {
          if (key === 'Enter') state.phase = confirmRows[state.confirmFocused] === 'Continue' ? 'ready' : 'owner';
          else if (!opts.ignoreArrows) {
            state.confirmFocused = key === 'Down' ? Math.min(confirmRows.length - 1, state.confirmFocused + 1) : Math.max(0, state.confirmFocused - 1);
          }
        }
        return true;
      },
      sleep: async () => {},
    },
  };
}

describe('account-owner dialog — recognition', () => {
  it('parses the captured dialog: three rows, Exit focused, Copy row found by its words', () => {
    const view = parseAccountOwnerDialog(OWNER_DIALOG_CAPTURE);
    expect(view).not.toBeNull();
    expect(view!.rows).toEqual(ROWS);
    expect(view!.focusedIndex).toBe(0);
    expect(view!.copyIndex).toBe(2);
    expect(view!.login).toBe('user@example.com');
  });

  it('the captured dialog is a MENU, never ready (full capture and the 6-line tail)', () => {
    expect(paneShowsAccountOwnerDialog(OWNER_DIALOG_CAPTURE)).toBe(true);
    expect(classifyPaneReadiness(tail6(OWNER_DIALOG_CAPTURE))).toBe('menu');
    expect(isReadyPromptTail(tail6(OWNER_DIALOG_CAPTURE))).toBe(false);
  });

  it('a normal ready prompt is unchanged', () => {
    expect(paneShowsAccountOwnerDialog(READY_CAPTURE)).toBe(false);
    expect(classifyPaneReadiness(tail6(READY_CAPTURE))).toBe('ready');
  });

  it('the folder-trust dialog is not mistaken for it (same footer shape)', () => {
    expect(paneShowsAccountOwnerDialog(TRUST_DIALOG_CAPTURE)).toBe(false);
    expect(parseAccountOwnerDialog(TRUST_DIALOG_CAPTURE)).toBeNull();
  });

  it('a dialog that has scrolled up (footer no longer the last line) is not on screen', () => {
    expect(paneShowsAccountOwnerDialog(`${OWNER_DIALOG_CAPTURE}\n${READY_CAPTURE}`)).toBe(false);
  });

  it('a REWORDED dialog (headline kept, layout changed) is still recognised as the dialog', () => {
    const reworded = [
      '  This session belongs to another account',
      '  It was started by a different login.',
      '  ❯ Quit',
      '    Use this login instead',
      '  Enter to confirm · Esc to exit',
    ].join('\n');
    expect(paneShowsAccountOwnerDialog(reworded)).toBe(true);
    expect(parseAccountOwnerDialog(reworded)).toBeNull();
  });
});

describe('account-owner dialog — Claude Code 2.1.347 lower-case footer, and failing closed', () => {
  it('parses the 2.1.347 capture: three rows, Exit focused, Copy row found by its words', () => {
    const view = parseAccountOwnerDialog(OWNER_DIALOG_CAPTURE_2_1_347);
    expect(view).not.toBeNull();
    expect(view!.rows).toEqual(['Exit Claude Code', 'Change login', 'Copy to user@example.com and continue']);
    expect(view!.focusedIndex).toBe(0);
    expect(view!.copyIndex).toBe(2);
  });

  it('the 2.1.347 capture is a MENU, never ready (full capture and the 6-line tail)', () => {
    expect(paneShowsAccountOwnerDialog(OWNER_DIALOG_CAPTURE_2_1_347)).toBe(true);
    expect(classifyPaneReadiness(tail6(OWNER_DIALOG_CAPTURE_2_1_347))).toBe('menu');
    expect(isReadyPromptTail(tail6(OWNER_DIALOG_CAPTURE_2_1_347))).toBe(false);
  });

  it('the confirmation with the lower-case footer is recognised and never ready', () => {
    expect(parseCopyConfirmDialog(lowerFooter(COPY_CONFIRM_FOCUSED))).not.toBeNull();
    expect(paneShowsAccountOwnerDialog(lowerFooter(COPY_CONFIRM_UNFOCUSED))).toBe(true);
    expect(classifyPaneReadiness(tail6(lowerFooter(COPY_CONFIRM_FOCUSED)))).toBe('menu');
  });

  it('the merged answer works again on the lower-case screens: Copy, then Continue', async () => {
    const keys: string[] = [];
    let text = OWNER_DIALOG_CAPTURE_2_1_347;
    let confirmReads = 0;
    const unfocused = lowerFooter(COPY_CONFIRM_UNFOCUSED);
    const capture = () => {
      if (text === unfocused && ++confirmReads > 3) text = lowerFooter(COPY_CONFIRM_FOCUSED);
      return text;
    };
    const outcome = await answerAccountOwnerDialog({
      capture,
      sendKey: (key) => {
        keys.push(key);
        if (text.includes('This session belongs to another account')) {
          if (key === 'Enter') { text = unfocused; return true; }
          const lines = text.split('\n');
          const at = lines.findIndex(l => l.trimStart().startsWith('❯ '));
          lines[at] = lines[at].replace('❯ ', '  ');
          lines[at + 1] = lines[at + 1].replace(/^(\s*)  /, '$1❯ ');
          text = lines.join('\n');
        } else if (key === 'Up') {
          text = unfocused.replace('    Continue', '  ❯ Continue');
        } else if (key === 'Enter') {
          text = READY_CAPTURE;
        }
        return true;
      },
      sleep: async () => {},
    });
    expect(outcome.kind).toBe('confirmed');
    expect(keys).toEqual(['Down', 'Down', 'Enter', 'Up', 'Enter']);
  });

  it('fails CLOSED: the headline with a footer of any other wording is still the dialog, never ready', () => {
    const unknownFooter = OWNER_DIALOG_CAPTURE_2_1_347.replace('enter to confirm · esc to exit', 'Press return to choose');
    expect(paneShowsAccountOwnerDialog(unknownFooter)).toBe(true);
    const noFooter = OWNER_DIALOG_CAPTURE_2_1_347.replace('  enter to confirm · esc to exit', '');
    expect(paneShowsAccountOwnerDialog(noFooter)).toBe(true);
    // No key is sent to a shape that does not parse.
    expect(parseAccountOwnerDialog(unknownFooter)).toBeNull();
  });

  it('the headline scrolled up under a ready prompt is not on screen (any case)', () => {
    expect(paneShowsAccountOwnerDialog(`${OWNER_DIALOG_CAPTURE_2_1_347}\n${READY_CAPTURE}`)).toBe(false);
    expect(classifyPaneReadiness(tail6(`${OWNER_DIALOG_CAPTURE_2_1_347}\n${READY_CAPTURE}`))).toBe('ready');
  });

  it('a transcript line that only quotes the headline in a sentence does not block a ready pane', () => {
    const quoted = [
      '⏺ Luna saw "This session belongs to another account" and the session exited.',
      READY_CAPTURE,
    ].join('\n');
    expect(paneShowsAccountOwnerDialog(quoted)).toBe(false);
    expect(classifyPaneReadiness(tail6(quoted))).toBe('ready');
  });

  it('the folder-trust dialog is still not mistaken for it, in either case', () => {
    expect(paneShowsAccountOwnerDialog(lowerFooter(TRUST_DIALOG_CAPTURE))).toBe(false);
    expect(parseAccountOwnerDialog(lowerFooter(TRUST_DIALOG_CAPTURE))).toBeNull();
  });
});

describe('account-owner dialog — the "Copy this session" confirmation (recognition)', () => {
  it('parses the captured confirmation: unfocused at first, then focused on Go Back', () => {
    expect(parseCopyConfirmDialog(COPY_CONFIRM_UNFOCUSED)).toEqual({
      login: 'user@example.com', rows: CONFIRM_ROWS, focusedIndex: -1, continueIndex: 0,
    });
    expect(parseCopyConfirmDialog(COPY_CONFIRM_FOCUSED)).toEqual({
      login: 'user@example.com', rows: CONFIRM_ROWS, focusedIndex: 1, continueIndex: 0,
    });
  });

  it('is a MENU, never ready, focused or not (full capture and the 6-line tail)', () => {
    for (const pane of [COPY_CONFIRM_UNFOCUSED, COPY_CONFIRM_FOCUSED]) {
      expect(paneShowsAccountOwnerDialog(pane)).toBe(true);
      expect(classifyPaneReadiness(tail6(pane))).toBe('menu');
    }
  });

  it('strict: other row words are not the recognised confirmation (still never ready)', () => {
    const reworded = confirmPane(['Yes, copy it', 'Go Back'], 1);
    expect(parseCopyConfirmDialog(reworded)).toBeNull();
    expect(paneShowsAccountOwnerDialog(reworded)).toBe(true);
  });
});

describe('account-owner dialog — the answer', () => {
  it('full two-step path: Copy (verified) → Enter → Continue (verified) → Enter', async () => {
    const pane = fakePane(ROWS, 0);
    const outcome = await answerAccountOwnerDialog(pane.deps);
    expect(outcome).toEqual({ kind: 'confirmed', moves: 2, confirmMoves: 1, login: 'user@example.com' });
    expect(pane.state.keys).toEqual(['Down', 'Down', 'Enter', 'Up', 'Enter']);
    expect(pane.state.phase).toBe('ready');
  });

  it('the confirmation unfocused for a while, then focused, is handled (no key while unfocused)', async () => {
    const pane = fakePane(ROWS, 0, { unfocusedCaptures: 6 });
    const outcome = await answerAccountOwnerDialog(pane.deps);
    expect(outcome.kind).toBe('confirmed');
    expect(pane.state.keys).toEqual(['Down', 'Down', 'Enter', 'Up', 'Enter']);
  });

  it('works from the captured screen text itself (both dialogs)', async () => {
    const keys: string[] = [];
    let text = OWNER_DIALOG_CAPTURE;
    let confirmReads = 0;
    const capture = () => {
      if (text === COPY_CONFIRM_UNFOCUSED && ++confirmReads > 3) text = COPY_CONFIRM_FOCUSED;
      return text;
    };
    const outcome = await answerAccountOwnerDialog({
      capture,
      sendKey: (key) => {
        keys.push(key);
        if (text === OWNER_DIALOG_CAPTURE || text.includes('This session belongs to another account')) {
          if (key === 'Enter') { text = COPY_CONFIRM_UNFOCUSED; return true; }
          // Move the real capture's cursor down one row.
          const lines = text.split('\n');
          const at = lines.findIndex(l => l.trimStart().startsWith('❯ '));
          let next = at + 1;
          while (!lines[next].trim()) next++;
          lines[at] = lines[at].replace('❯ ', '  ');
          lines[next] = lines[next].replace(/^(\s*)  /, '$1❯ ');
          text = lines.join('\n');
        } else if (key === 'Up') {
          text = COPY_CONFIRM_UNFOCUSED.replace('    Continue', '  ❯ Continue');
        } else if (key === 'Enter') {
          text = READY_CAPTURE;
        }
        return true;
      },
      sleep: async () => {},
    });
    expect(outcome.kind).toBe('confirmed');
    expect(keys).toEqual(['Down', 'Down', 'Enter', 'Up', 'Enter']);
    expect(text).toBe(READY_CAPTURE);
  });

  it('chooses by words, not position: Copy listed first, Continue listed below Go Back', async () => {
    const pane = fakePane([ROWS[2], ROWS[0], ROWS[1]], 0, { confirmRows: ['Go Back', 'Continue'] });
    // The fake settles the confirmation focus on Go Back (index 0); Continue is below it.
    expect(await answerAccountOwnerDialog(pane.deps)).toEqual({ kind: 'confirmed', moves: 0, confirmMoves: 1, login: 'user@example.com' });
    expect(pane.state.keys).toEqual(['Enter', 'Down', 'Enter']);
  });

  it('moves Up when the Copy row is above the focus', async () => {
    const pane = fakePane([ROWS[2], ROWS[0], ROWS[1]], 2);
    expect((await answerAccountOwnerDialog(pane.deps)).kind).toBe('confirmed');
    expect(pane.state.keys).toEqual(['Up', 'Up', 'Enter', 'Up', 'Enter']);
  });

  it('Identity 2faa2374: confirmation reworded → no key after the first Enter, unverified with that Enter counted', async () => {
    const pane = fakePane(ROWS, 0, { confirmRows: ['Yes, copy it', 'Go Back'] });
    const outcome = await answerAccountOwnerDialog(pane.deps);
    expect(outcome.kind).toBe('unverified');
    expect(outcome.kind === 'unverified' && outcome.reason).toMatch(/Copy this session/);
    expect(outcome.kind === 'unverified' && outcome.entersAttempted).toBe(1);
    expect(outcome.kind === 'unverified' && outcome.login).toBe('user@example.com');
    expect(pane.state.keys).toEqual(['Down', 'Down', 'Enter']);
  });

  it('Identity 2faa2374: confirmation naming a different login → no key after the first Enter, unverified with that Enter counted', async () => {
    const pane = fakePane(ROWS, 0, { confirmLogin: 'other@example.com' });
    const outcome = await answerAccountOwnerDialog(pane.deps);
    expect(outcome.kind).toBe('unverified');
    expect(outcome.kind === 'unverified' && outcome.entersAttempted).toBe(1);
    expect(outcome.kind === 'unverified' && outcome.login).toBe('user@example.com');
    expect(pane.state.keys).toEqual(['Down', 'Down', 'Enter']);
  });

  it('confirmation never focused → no key after the first Enter, unverified', async () => {
    const pane = fakePane(ROWS, 0, { unfocusedCaptures: 1000 });
    const outcome = await answerAccountOwnerDialog(pane.deps);
    expect(outcome.kind).toBe('unverified');
    expect(pane.state.keys).toEqual(['Down', 'Down', 'Enter']);
  });

  it('confirmation never appears → nothing more sent, unverified', async () => {
    const pane = fakePane(ROWS, 0, { skipConfirm: true });
    const outcome = await answerAccountOwnerDialog(pane.deps);
    expect(outcome.kind).toBe('unverified');
    expect(outcome.kind === 'unverified' && outcome.reason).toMatch(/did not appear/);
    expect(pane.state.keys).toEqual(['Down', 'Down', 'Enter']);
  });

  it('focus that does not move on the confirmation → no second Enter, unverified', async () => {
    const pane = fakePane(ROWS, 0);
    const send = pane.deps.sendKey;
    let enters = 0;
    pane.deps.sendKey = (key) => {
      if (key === 'Enter') enters++;
      if (enters >= 1 && key === 'Up') { pane.state.keys.push(key); return true; } // swallowed
      return send(key);
    };
    const outcome = await answerAccountOwnerDialog(pane.deps);
    expect(outcome.kind).toBe('unverified');
    expect(pane.state.keys).toEqual(['Down', 'Down', 'Enter', 'Up']);
  });

  it('Copy row worded differently → NO key at all, reported as unrecognised', async () => {
    const pane = fakePane(['Exit Claude Code', 'Change login', 'Copy conversation to this account'], 0);
    const outcome = await answerAccountOwnerDialog(pane.deps);
    expect(outcome.kind).toBe('unrecognised');
    expect(pane.state.keys).toEqual([]);
  });

  it('Copy row missing → NO key at all, reported as unrecognised', async () => {
    const pane = fakePane(['Exit Claude Code', 'Change login'], 0);
    expect((await answerAccountOwnerDialog(pane.deps)).kind).toBe('unrecognised');
    expect(pane.state.keys).toEqual([]);
  });

  it('Copy row naming a different login than "Logged in as" → NO key, unrecognised', async () => {
    const pane = fakePane(['Exit Claude Code', 'Change login', 'Copy to other@example.com and continue'], 0);
    expect((await answerAccountOwnerDialog(pane.deps)).kind).toBe('unrecognised');
    expect(pane.state.keys).toEqual([]);
  });

  it('an unrecognised (reworded) dialog → NO key at all, reported with a reason', async () => {
    const keys: string[] = [];
    const reworded = [
      '  This session belongs to another account',
      '  ❯ Quit',
      '    Continue here',
      '  Enter to confirm · Esc to exit',
    ].join('\n');
    const outcome = await answerAccountOwnerDialog({
      capture: () => reworded,
      sendKey: (k) => { keys.push(k); return true; },
      sleep: async () => {},
    });
    expect(outcome.kind).toBe('unrecognised');
    expect(outcome.kind === 'unrecognised' && outcome.reason).toMatch(/not the recognised one/);
    expect(keys).toEqual([]);
  });

  it('focus that does not move after an arrow → no Enter, unverified', async () => {
    const pane = fakePane(ROWS, 0, { ignoreArrows: true });
    const outcome = await answerAccountOwnerDialog(pane.deps);
    expect(outcome.kind).toBe('unverified');
    expect(pane.state.keys).toEqual(['Down']);
  });

  it('13 Dec 2026: frames that do not parse after an arrow are read again, and the answer completes', async () => {
    const pane = fakePane(ROWS, 0);
    let flicker = 0;
    const capture = pane.deps.capture;
    const deps = {
      ...pane.deps,
      // Two unreadable frames after every arrow (a long transcript repainting under the dialog).
      sendKey: (k: 'Up' | 'Down' | 'Enter') => { if (k !== 'Enter') flicker = 2; return pane.deps.sendKey(k); },
      capture: () => (flicker-- > 0 ? '⏺ (history repainting)\n  Logged in' : capture()),
    };
    const outcome = await answerAccountOwnerDialog(deps);
    expect(outcome.kind).toBe('confirmed');
    expect(pane.state.phase).toBe('ready');
    expect(pane.state.keys.filter(k => k === 'Enter')).toHaveLength(2);
  });

  it('a dialog that stays unreadable for the whole repaint window → unverified, no Enter', async () => {
    const pane = fakePane(ROWS, 0);
    let gone = false;
    const deps = {
      ...pane.deps,
      sendKey: (k: 'Up' | 'Down' | 'Enter') => { gone = true; return pane.deps.sendKey(k); },
      capture: () => (gone ? 'EXITED' : pane.deps.capture()),
    };
    const outcome = await answerAccountOwnerDialog(deps);
    expect(outcome.kind).toBe('unverified');
    expect(outcome.kind === 'unverified' && outcome.reason).toMatch(/changed or vanished/);
    expect(pane.state.keys).toEqual(['Down']);
  });

  it('Identity 80b52151: a repaint naming a different login is not this dialog (no Enter)', async () => {
    const pane = fakePane(ROWS, 0);
    let moved = false;
    const deps = {
      ...pane.deps,
      sendKey: (k: 'Up' | 'Down' | 'Enter') => { if (k !== 'Enter') moved = true; return pane.deps.sendKey(k); },
      capture: () => (moved ? ownerPane(ROWS.map(r => r.replace('user@example.com', 'other@example.com')), pane.state.focused, 'other@example.com') : pane.deps.capture()),
    };
    const outcome = await answerAccountOwnerDialog(deps);
    expect(outcome.kind).toBe('unverified');
    expect(pane.state.keys).not.toContain('Enter');
  });

  it('Identity 80b52151: an expected login from an earlier answer must match, or no key is sent', async () => {
    const pane = fakePane(ROWS, 0);
    const outcome = await answerAccountOwnerDialog({ ...pane.deps, expectedLogin: 'other@example.com' });
    expect(outcome.kind).toBe('unrecognised');
    expect(pane.state.keys).toEqual([]);
    const same = fakePane(ROWS, 0);
    expect((await answerAccountOwnerDialog({ ...same.deps, expectedLogin: 'user@example.com' })).kind).toBe('confirmed');
  });

  it('entersAttempted: 0 when the answer fails before Enter, 1 once Enter went on Copy', async () => {
    const before = await answerAccountOwnerDialog(fakePane(ROWS, 0, { ignoreArrows: true }).deps);
    expect(before.kind === 'unverified' && before.entersAttempted).toBe(0);
    const after = await answerAccountOwnerDialog(fakePane(ROWS, 2, { unfocusedCaptures: 1000 }).deps);
    expect(after.kind === 'unverified' && after.entersAttempted).toBe(1);
  });

  it('bounded: a Copy row further than the move cap is never confirmed', async () => {
    const rows = ['Exit Claude Code', 'A', 'B', 'C', 'Copy to user@example.com and continue'];
    const pane = fakePane(rows, 0);
    const outcome = await answerAccountOwnerDialog(pane.deps);
    expect(outcome.kind).toBe('unverified');
    expect(pane.state.keys.filter(k => k === 'Down')).toHaveLength(MAX_OWNER_DIALOG_MOVES);
    expect(pane.state.keys).not.toContain('Enter');
  });

  it('Identity bad8d525: an Enter that sendKey reports as failed still counts as sent (it may have arrived)', async () => {
    const pane = fakePane(ROWS, 2);
    const outcome = await answerAccountOwnerDialog({ ...pane.deps, sendKey: (k) => { pane.state.keys.push(k); return k !== 'Enter'; } });
    expect(outcome.kind).toBe('unverified');
    expect(outcome.kind === 'unverified' && outcome.entersAttempted).toBe(1);
    expect(pane.state.keys).toEqual(['Enter']);
  });

  it('Identity 2faa2374: an Enter on Continue that sendKey reports as failed counts as a second attempt, and nothing more is sent', async () => {
    const pane = fakePane(ROWS, 2);
    let enters = 0;
    const outcome = await answerAccountOwnerDialog({
      ...pane.deps,
      sendKey: (k) => { const ok = pane.deps.sendKey(k); if (k === 'Enter') enters++; return k === 'Enter' && enters === 2 ? false : ok; },
    });
    expect(outcome.kind).toBe('unverified');
    expect(outcome.kind === 'unverified' && outcome.entersAttempted).toBe(2);
    expect(outcome.kind === 'unverified' && outcome.login).toBe('user@example.com');
    expect(pane.state.keys.filter(k => k === 'Enter')).toHaveLength(2);
  });

  it('Identity bad8d525: every answer that may have sent a key names the login it bound before the first key', async () => {
    const frozen = await answerAccountOwnerDialog(fakePane(ROWS, 0, { ignoreArrows: true }).deps);
    expect(frozen.kind === 'unverified' && frozen.login).toBe('user@example.com');
    const done = await answerAccountOwnerDialog(fakePane(ROWS, 0).deps);
    expect(done.kind === 'confirmed' && done.login).toBe('user@example.com');
  });

  it('no dialog on screen → nothing sent', async () => {
    const keys: string[] = [];
    const outcome = await answerAccountOwnerDialog({
      capture: () => READY_CAPTURE,
      sendKey: (k) => { keys.push(k); return true; },
      sleep: async () => {},
    });
    expect(outcome).toEqual({ kind: 'not-shown' });
    expect(keys).toEqual([]);
  });
});

/**
 * Claude Code 2.1.347 (captured 19 Dec 2026 on a throwaway cross-login resume, login and name
 * replaced): the login is followed by the account's display name. The patterns required the
 * login to end the line, so both dialogs parsed as unrecognised and no key was sent.
 */
const NAME = '(Example Person)';
const OWNER_DIALOG_CAPTURE_WITH_NAME = [
  '  This session belongs to another account',
  '  Started as    another account',
  `  Logged in as  user@example.com ${NAME}`,
  '  ❯ Exit Claude Code',
  '    Change login',
  `    Copy to user@example.com ${NAME} and continue`,
  '  enter to confirm · esc to exit',
].join('\n');
const confirmWithName = (focused: 'none' | 'Go Back' | 'Continue', login = 'user@example.com') => [
  `  Copy this session to ${login} ${NAME}?`,
  '  Continuing this conversation in a new account shares its history, including the files that Claude read, with that account.',
  focused === 'Continue' ? '  ❯ Continue' : '    Continue',
  focused === 'Go Back' ? '  ❯ Go Back' : '    Go Back',
  '  enter to confirm · esc to cancel',
].join('\n');

describe('account-owner dialog — the display name after the login (2.1.347)', () => {
  it('parses the first dialog with the name: the login alone is read, the Copy row is found', () => {
    expect(parseAccountOwnerDialog(OWNER_DIALOG_CAPTURE_WITH_NAME)).toEqual({
      rows: ['Exit Claude Code', 'Change login', `Copy to user@example.com ${NAME} and continue`],
      focusedIndex: 0, copyIndex: 2, login: 'user@example.com',
    });
  });

  it('parses the confirmation with the name, focused on Go Back, and Continue by its label', () => {
    expect(parseCopyConfirmDialog(confirmWithName('Go Back'))).toEqual({
      login: 'user@example.com', rows: CONFIRM_ROWS, focusedIndex: 1, continueIndex: 0,
    });
  });

  it('the bare-login shapes still parse (2.1.337 and the unnamed 2.1.347 capture)', () => {
    expect(parseAccountOwnerDialog(OWNER_DIALOG_CAPTURE)?.login).toBe('user@example.com');
    expect(parseAccountOwnerDialog(OWNER_DIALOG_CAPTURE_2_1_347)?.copyIndex).toBe(2);
    expect(parseCopyConfirmDialog(COPY_CONFIRM_FOCUSED)?.login).toBe('user@example.com');
  });

  it('answers both named screens: Copy, then Up from Go Back to Continue, each verified', async () => {
    const keys: string[] = [];
    let text = OWNER_DIALOG_CAPTURE_WITH_NAME;
    const setFocus = (row: number) => {
      const lines = text.split('\n').map(l => l.replace('  ❯ ', '    '));
      const rowLines = [3, 4, 5];
      lines[rowLines[row]] = lines[rowLines[row]].replace(/^    /, '  ❯ ');
      text = lines.join('\n');
    };
    let focused = 0;
    const outcome = await answerAccountOwnerDialog({
      capture: () => text,
      sendKey: (key) => {
        keys.push(key);
        if (text.includes('belongs to another account')) {
          if (key === 'Enter') { text = focused === 2 ? confirmWithName('Go Back') : 'EXITED'; return true; }
          focused = key === 'Down' ? Math.min(2, focused + 1) : Math.max(0, focused - 1);
          setFocus(focused);
        } else if (key === 'Up') {
          text = confirmWithName('Continue');
        } else if (key === 'Enter') {
          text = text.includes('❯ Continue') ? READY_CAPTURE : 'WENT BACK';
        }
        return true;
      },
      sleep: async () => {},
    });
    expect(outcome).toEqual({ kind: 'confirmed', moves: 2, confirmMoves: 1, login: 'user@example.com' });
    expect(keys).toEqual(['Down', 'Down', 'Enter', 'Up', 'Enter']);
    expect(text).toBe(READY_CAPTURE);
  });

  it('a Copy row naming another login (with a name) is still refused: no key', async () => {
    const pane = OWNER_DIALOG_CAPTURE_WITH_NAME.replace(`Copy to user@example.com ${NAME}`, `Copy to other@example.com ${NAME}`);
    expect(parseAccountOwnerDialog(pane)?.copyIndex).toBe(-1);
    const keys: string[] = [];
    const outcome = await answerAccountOwnerDialog({ capture: () => pane, sendKey: (k) => { keys.push(k); return true; }, sleep: async () => {} });
    expect(outcome.kind).toBe('unrecognised');
    expect(keys).toEqual([]);
  });

  it('a confirmation naming another login (with a name) gets no key after the Copy Enter', async () => {
    const keys: string[] = [];
    let text = OWNER_DIALOG_CAPTURE_WITH_NAME.replace('  ❯ Exit Claude Code', '    Exit Claude Code')
      .replace(`    Copy to user@example.com ${NAME}`, `  ❯ Copy to user@example.com ${NAME}`);
    const outcome = await answerAccountOwnerDialog({
      capture: () => text,
      sendKey: (k) => { keys.push(k); if (k === 'Enter') text = confirmWithName('Go Back', 'other@example.com'); return true; },
      sleep: async () => {},
    });
    expect(outcome).toMatchObject({ kind: 'unverified', entersAttempted: 1, login: 'user@example.com' });
    expect(keys).toEqual(['Enter']);
  });

  it('a name with parentheses inside, or text after the name, is not the recognised shape', () => {
    expect(parseAccountOwnerDialog(OWNER_DIALOG_CAPTURE_WITH_NAME.replace(NAME, '(Example (Person))'))).toBeNull();
    expect(parseAccountOwnerDialog(OWNER_DIALOG_CAPTURE_WITH_NAME.replace(`Logged in as  user@example.com ${NAME}`, `Logged in as  user@example.com ${NAME} extra`))).toBeNull();
  });
});
