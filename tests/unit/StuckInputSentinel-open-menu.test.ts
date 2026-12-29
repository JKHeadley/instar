/**
 * An open selection menu is not stuck input.
 *
 * Claude Code paints the same `❯` on a menu's focused row as on its input box. The sentinel read that row as text
 * nobody had submitted, pressed Enter on it (which SELECTS the option) and reported `StuckInputSentinel.recover`.
 * The other half matters as much: a real draft that merely looks like a menu must still be submitted.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { StuckInputSentinel } from '../../src/core/StuckInputSentinel.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';

const RULE = '────────────────────────────────────────';
const FOOTER = '  ⏵⏵ bypass permissions on (shift+tab to cycle)';

/** Verbatim capture of a live menu; blank rows and the retry line below it are part of the capture. */
const MODEL_SWITCH_MENU = fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/claude-code-model-switch-menu-pane.txt'), 'utf-8');

function run(pane: string, answer: { status: string; reason?: string } = { status: 'attempted' }, ticks = 7) {
  const press = vi.fn().mockReturnValue(answer);
  const undeliverable = vi.fn();
  const manager = {
    listRunningSessions: () => [{ tmuxSession: 'echo-A', framework: 'claude-code' }],
    tmuxSessionExists: () => true,
    captureOutput: () => pane,
    captureOutputAnsi: () => pane,
    fireStuckInputRecovery: press,
    getStrandedDraftMarker: () => undefined,
    clearStrandedDraftMarker: () => {},
    strandedDraftMarkerSessions: () => [],
  };
  const sentinel = new StuckInputSentinel(manager as never, {
    stateDir: os.tmpdir(), noPersist: true, minTicksBeforeFire: 2, maxAttempts: 4, onUndeliverable: undeliverable,
  });
  for (let i = 0; i < ticks; i++) sentinel.tick();
  return { press, undeliverable };
}

describe('StuckInputSentinel — an open menu is not stuck input', () => {
  let report: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('presses no key and reports no fault while a selection menu waits for an answer', () => {
    const menus = {
      'live model switch menu': MODEL_SWITCH_MENU,
      'its last row, drawn right under a rule': MODEL_SWITCH_MENU.replace('❯ 1.', '  1.').replace('  4. Chat', '❯ 4. Chat'),
      // Seen live on 28 December 2026: Claude Code asks before a command it cannot read safely.
      'question about a removal': [RULE, ' Bash command', ' rm "$x"', '╌╌╌╌╌╌╌╌',
        ' ⚠ Claude Code will automatically block this request in 1:59, to avoid holding up an unattended session',
        ' Do you want to proceed?', ' ❯ 1. Yes', '   2. No', ' tab to amend · esc to cancel'].join('\n'),
      'an install': 'Install the suggested plugin?\n❯ 1. Yes, install\n  2. Not now\n\nEnter to confirm · Esc to cancel',
      'a change of the model': 'Switch model?\n❯ 1. Yes, switch to Opus 5.6\n  2. No\n\nEnter to confirm · Esc to cancel',
      'work still running': 'Background tasks run\n❯ 1. Exit and stop tasks\n  2. Stay\n\nEnter to confirm · Esc to cancel',
      'Codex question': 'Would you like to run the following command?\n› 1. Yes, proceed (y)\n  2. No (esc)\n\n  Press enter to confirm or esc to cancel',
      'numbered menu without a footer': 'Do you want to proceed?\n❯ 1. Yes\n  2. No',
      'unnumbered dialog': 'Leave this session?\n\n❯ Exit Claude Code\n  Stay here\n\nEnter to confirm · Esc to cancel',
    };
    for (const [name, pane] of Object.entries(menus)) {
      const { press, undeliverable } = run(pane);
      expect(press, name).not.toHaveBeenCalled();
      expect(undeliverable, name).not.toHaveBeenCalled();
    }
    expect(report).not.toHaveBeenCalled();
  });

  it('answers the two menus it knows word for word, and no menu that only resembles them', () => {
    const limit = 'What do you want to do?\n❯ 1. Stop and wait for limit to reset\n  2. Upgrade your plan\n\nEnter to confirm · Esc to cancel';
    const resume = 'A long session\n❯ 1. Resume from summary (instant, recommended)\n  2. Resume full session as-is\n\nEnter to confirm · Esc to cancel';
    const explained = [limit.replace('do?\n', 'do?\nThe limit resets at 8am\n'), resume.replace('\n  2.', '\n     Uses less of your limits\n  2.')];
    for (const known of [limit, resume, ...explained]) expect(run(known).press, known).toHaveBeenCalled();
    const others = {
      'another row is focused': limit.replace('❯ 1.', '  1.').replace('  2.', '❯ 2.'),
      'the other row of the resume menu is focused': resume.replace('❯ 1.', '  1.').replace('  2.', '❯ 2.'),
      'a longer label': limit.replace('to reset', 'to reset and buy more'),
      'a shorter label': resume.replace(' (instant, recommended)', ''),
      'the same label in a permission question': limit.replace('What do you want to do?', 'Do you want to proceed?'),
      'the same label above another second row': resume.replace('Resume full session as-is', 'Yes, and do not ask again'),
      'an offer that is declined by its first row': 'An offer\n❯ 1. Not now\n  2. Yes, install\n\nEnter to confirm · Esc to cancel',
    };
    for (const [name, pane] of Object.entries(others)) expect(run(pane).press, name).not.toHaveBeenCalled();
  });

  it('still submits a real draft in the input box, also when its words look like a menu', () => {
    const drafts = {
      'plain draft': [RULE, '❯ hello there friend', RULE, FOOTER],
      'a line drawn in the draft': [RULE, '❯ see below', '  ──────────', '  it asked:', '  ❯ 1. Yes', '  Esc to cancel', RULE, FOOTER],
      'numbered list': [RULE, '❯ 1. fix the login page', '  2. then tell me', RULE, FOOTER],
      'a quoted menu': [RULE, '❯ what do I answer here?', '  ❯ 1. Yes', '    2. No', RULE, FOOTER],
      'words of a dialog footer': [RULE, '❯ the screen says press enter to continue', RULE, FOOTER],
      'a menu quoted in the answer above': ['⏺ It asked: ❯ 1. Yes', '     2. No', '  Esc to cancel', RULE, '❯ hello there friend', RULE, FOOTER],
      'dialog words in the answer above': ['⏺ Enter to confirm, Esc to cancel', RULE, '❯ hello there friend', RULE, FOOTER],
      'box with side borders': ['╭──────────────╮', '│ ❯ 1. fix it  │', '│   2. tell me │', '╰──────────────╯', FOOTER],
    };
    for (const [name, lines] of Object.entries(drafts)) {
      expect(run(lines.join('\n')).press, name).toHaveBeenCalledTimes(4);
    }
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ feature: 'StuckInputSentinel.recover' }));
  });

  it('a key held back in the last moment spends no attempt and raises no alarm', () => {
    const draft = [RULE, '❯ hello there friend', RULE, FOOTER].join('\n');
    for (const reason of ['menu-open', 'pane-unreadable']) {
      const { press, undeliverable } = run(draft, { status: 'refused', reason }, 12);
      expect(press.mock.calls.length, reason).toBeGreaterThan(4);
      expect(press.mock.calls.every(([, attempt]) => attempt === 0), reason).toBe(true);
      expect(undeliverable, reason).not.toHaveBeenCalled();
    }
    expect(report).not.toHaveBeenCalled();
  });
});
