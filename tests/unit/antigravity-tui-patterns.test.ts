/**
 * Unit — agy (Antigravity CLI) pane patterns against REAL panes.
 *
 * Every fixture in tests/fixtures/antigravity-cli/tui/ is a verbatim
 * `tmux capture-pane -p` of agy 1.5.21 on the Mac Studio (2026-12-01; owner
 * email scrubbed, trailing blanks trimmed). See
 * /private/tmp/claude-501/agyprobe/tui-probe.md for the probe. A hand-written
 * fixture is how a detector comes to pass against a shape production never
 * emits, so every boundary here is tested on a captured pane, both sides.
 *
 * stall-class: approval-prompt-wedge — the permission fixtures are the
 * antigravity-cli evidence for that class (docs/frameworks/antigravity-cli-stall-coverage.md).
 */

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AGY_APPROVAL_SIGNATURE,
  AGY_CANCEL_FOOTER_RE,
  AGY_ESCAPE_TO_INTERRUPT_RE,
  AGY_EXIT_RESUME_HINT_RE,
  AGY_IDLE_FOOTER_RE,
  AGY_LIVE_ACTIVITY_RE,
  AGY_PROCESS_SIGNAL,
  AGY_QUOTA_WALL_RE,
  AGY_RUNNING_INDICATOR_RE,
  AGY_SPINNER_GLYPHS,
  AGY_TOOL_CALL_OR_SPINNER_RE,
  agyBoxHoldsMessage,
  agyPaneIsPositivelyIdle,
  agyPaneIsReady,
  agyTail,
  agyTailShowsMenu,
  classifyAgyPane,
} from '../../src/providers/adapters/antigravity-cli/control/agyPatterns.js';
import {
  APPROVAL_PROMPT_SIGNATURES,
  detectApprovalPrompt,
  detectPersistingMenu,
  toPaneTailLines,
} from '../../src/monitoring/PermissionPromptAutoResolver.js';

const DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'fixtures',
  'antigravity-cli',
  'tui',
);
const pane = (name: string): string => fs.readFileSync(path.join(DIR, name), 'utf8');

const EXPECTED_STATE: Record<string, ReturnType<typeof classifyAgyPane>> = {
  'trust-prompt.txt': 'trust',
  'ready-fresh.txt': 'ready',
  'idle-after-turn.txt': 'ready',
  'idle-default-mode.txt': 'ready',
  'resumed.txt': 'ready',
  'typed-not-submitted.txt': 'unknown',
  'pasted-in-full.txt': 'unknown',
  'pasted-placeholder.txt': 'unknown',
  'busy-generating.txt': 'busy',
  'busy-thinking-summary.txt': 'busy',
  'busy-running-command.txt': 'busy',
  'permission-run-command.txt': 'permission',
  'permission-create-file.txt': 'permission',
  'slash-menu.txt': 'menu',
  'ctrlc-armed.txt': 'exit-armed',
  'exited.txt': 'exited',
};

describe('classifyAgyPane — every captured pane', () => {
  for (const [file, state] of Object.entries(EXPECTED_STATE)) {
    it(`${file} → ${state}`, () => {
      expect(classifyAgyPane(pane(file))).toBe(state);
    });
  }

  it('covers every pane fixture on disk (a new capture must get an expectation)', () => {
    const onDisk = fs
      .readdirSync(DIR)
      .filter((f) => f.endsWith('.txt') && !f.startsWith('log-'))
      .sort();
    expect(onDisk).toEqual(Object.keys(EXPECTED_STATE).sort());
  });

  it('an empty or blank frame is unknown, never ready', () => {
    expect(classifyAgyPane('')).toBe('unknown');
    expect(classifyAgyPane('\n\n   \n')).toBe('unknown');
  });
});

describe('ready / positive idle', () => {
  it('ready only on the "? for shortcuts" footer', () => {
    expect(agyPaneIsReady(pane('ready-fresh.txt'))).toBe(true);
    expect(agyPaneIsReady(pane('idle-after-turn.txt'))).toBe(true);
    // Text typed but not submitted drops "? for shortcuts" — typing more there
    // would append to the user's half-written line, so it is NOT ready.
    expect(agyPaneIsReady(pane('typed-not-submitted.txt'))).toBe(false);
    expect(agyPaneIsReady(pane('busy-generating.txt'))).toBe(false);
    expect(agyPaneIsReady(pane('permission-run-command.txt'))).toBe(false);
    expect(agyPaneIsReady(pane('trust-prompt.txt'))).toBe(false);
  });

  it('positive idle: idle panes yes; busy, prompt, menu, exit no', () => {
    for (const f of ['ready-fresh.txt', 'idle-after-turn.txt', 'idle-default-mode.txt', 'resumed.txt']) {
      expect(agyPaneIsPositivelyIdle(pane(f))).toBe(true);
    }
    for (const f of [
      'busy-generating.txt',
      'busy-thinking-summary.txt',
      'busy-running-command.txt',
      'permission-run-command.txt',
      'permission-create-file.txt',
      'slash-menu.txt',
      'trust-prompt.txt',
      'ctrlc-armed.txt',
      'exited.txt',
      'typed-not-submitted.txt',
    ]) {
      expect(agyPaneIsPositivelyIdle(pane(f))).toBe(false);
    }
  });

  it('the idle footer regex reads the LAST line only', () => {
    const last = (f: string) => agyTail(pane(f), 1)[0];
    expect(AGY_IDLE_FOOTER_RE.test(last('idle-after-turn.txt'))).toBe(true);
    expect(AGY_IDLE_FOOTER_RE.test(last('busy-generating.txt'))).toBe(false);
    expect(AGY_CANCEL_FOOTER_RE.test(last('busy-generating.txt'))).toBe(true);
  });
});

describe('live activity', () => {
  it('matches every busy capture (spinner from the 8-dot braille set)', () => {
    for (const f of ['busy-generating.txt', 'busy-thinking-summary.txt', 'busy-running-command.txt']) {
      expect(AGY_LIVE_ACTIVITY_RE.test(pane(f))).toBe(true);
      expect(AGY_SPINNER_GLYPHS.some((g) => pane(f).includes(g))).toBe(true);
    }
  });

  it('the other frameworks\' ⠋ spinner set would MISS the tool-running pane', () => {
    // Pins why agy needs its own set: the running-command pane carries no
    // "generating/thinking/working/streaming" word and no ⠋-family glyph.
    const legacy = /⠋|⠙|⠹|⠸|⠼|⠴|⠦|⠧|⠇|⠏|\b(thinking|working|generating|streaming)\b/i;
    expect(legacy.test(pane('busy-running-command.txt'))).toBe(false);
    expect(AGY_LIVE_ACTIVITY_RE.test(pane('busy-running-command.txt'))).toBe(true);
  });

  it('does NOT match idle panes whose scrollback holds finished tool rows', () => {
    // idle-after-turn / permission panes hold "● Ran (…)", "○ Thought for 6.3s".
    for (const f of ['idle-after-turn.txt', 'ready-fresh.txt', 'resumed.txt', 'permission-run-command.txt']) {
      expect(AGY_LIVE_ACTIVITY_RE.test(pane(f))).toBe(false);
    }
  });

  it('tool-call-or-spinner is broader: persisted tool rows count', () => {
    expect(AGY_TOOL_CALL_OR_SPINNER_RE.test(pane('permission-run-command.txt'))).toBe(true);
    expect(AGY_TOOL_CALL_OR_SPINNER_RE.test(pane('ready-fresh.txt'))).toBe(false);
  });

  it('running indicator only on the running-command status line', () => {
    expect(AGY_RUNNING_INDICATOR_RE.test(pane('busy-running-command.txt'))).toBe(true);
    expect(AGY_RUNNING_INDICATOR_RE.test(pane('idle-after-turn.txt'))).toBe(false);
  });

  it('"esc to cancel" is never an interrupt hint (it also sits under a waiting prompt)', () => {
    expect(pane('permission-run-command.txt')).toMatch(/esc to cancel/);
    expect(AGY_ESCAPE_TO_INTERRUPT_RE.test(pane('permission-run-command.txt'))).toBe(false);
    expect(AGY_ESCAPE_TO_INTERRUPT_RE.test(pane('busy-generating.txt'))).toBe(false);
  });
});

describe('menus', () => {
  it('trust, permission and slash menus are menus; the idle input box is not', () => {
    expect(agyTailShowsMenu(pane('trust-prompt.txt'))).toBe(true);
    expect(agyTailShowsMenu(pane('permission-run-command.txt'))).toBe(true);
    expect(agyTailShowsMenu(pane('permission-create-file.txt'))).toBe(true);
    expect(agyTailShowsMenu(pane('slash-menu.txt'))).toBe(true);
    // The empty input box also starts with ASCII ">" — it must not read as a menu.
    expect(agyTailShowsMenu(pane('ready-fresh.txt'))).toBe(false);
    expect(agyTailShowsMenu(pane('typed-not-submitted.txt'))).toBe(false);
  });
});

describe('agyBoxHoldsMessage: is our pasted message in the input box?', () => {
  const FIRST = '[IMPORTANT: Read /example/telegram-inbound/bootstrap-1.txt before you answer.]\n\nmore';

  it('yes when the box shows it in full, as a placeholder, or on one line', () => {
    expect(agyBoxHoldsMessage(pane('pasted-in-full.txt'), FIRST)).toBe(true);
    expect(agyBoxHoldsMessage(pane('pasted-placeholder.txt'), FIRST)).toBe(true);
    expect(agyBoxHoldsMessage(pane('typed-not-submitted.txt'), 'Reply with exactly the word PONG and nothing else.')).toBe(true);
  });

  it('no for another text, an empty box, or another framework\'s prompt sign', () => {
    expect(agyBoxHoldsMessage(pane('typed-not-submitted.txt'), FIRST)).toBe(false);
    expect(agyBoxHoldsMessage(pane('ready-fresh.txt'), FIRST)).toBe(false);
    expect(agyBoxHoldsMessage(`> ${FIRST}\n❯ Quit`, FIRST)).toBe(false);
  });

  it('no when a menu is on the screen, also below our own message', () => {
    for (const f of ['trust-prompt.txt', 'permission-run-command.txt', 'permission-create-file.txt', 'slash-menu.txt']) {
      expect(agyBoxHoldsMessage(pane(f), FIRST), f).toBe(false);
      expect(agyBoxHoldsMessage(`> ${FIRST}\n${pane(f)}`, FIRST), `${f} below the message`).toBe(false);
    }
  });
});

describe('exit hint + quota', () => {
  it('reads the conversation id from the exit hint', () => {
    const m = AGY_EXIT_RESUME_HINT_RE.exec(pane('exited.txt'));
    expect(m?.[1]).toBe('1d308e71-ce59-4f36-8b08-e1ec34e5a2e5');
    expect(AGY_EXIT_RESUME_HINT_RE.test(pane('idle-after-turn.txt'))).toBe(false);
  });

  it('quota-wall text (binary strings; not yet seen live) — narrow both ways', () => {
    expect(AGY_QUOTA_WALL_RE.test('You have exhausted your quota on this model.')).toBe(true);
    expect(AGY_QUOTA_WALL_RE.test('model gemini-4-neon-high is out of quota until 21:00')).toBe(true);
    expect(AGY_QUOTA_WALL_RE.test('error: RESOURCE_EXHAUSTED')).toBe(true);
    expect(AGY_QUOTA_WALL_RE.test('I checked the quota page and it looks fine.')).toBe(false);
    for (const f of Object.keys(EXPECTED_STATE)) expect(AGY_QUOTA_WALL_RE.test(pane(f))).toBe(false);
  });
});

describe('process signal content', () => {
  const live =
    '/opt/homebrew/Caskroom/antigravity-cli/1.5.21,6662629461196800/antigravity --dangerously-skip-permissions --log-file /x/sess.log';
  it('matches the live session command line seen in ps', () => {
    expect(AGY_PROCESS_SIGNAL.binaryPattern.test(live)).toBe(true);
    expect(AGY_PROCESS_SIGNAL.exclusionSubstrings.some((e) => live.includes(e))).toBe(false);
  });
  it('excludes the desktop IDE and agy server subcommands', () => {
    for (const cmd of [
      '/Applications/Antigravity.app/Contents/MacOS/Antigravity',
      '/opt/homebrew/Caskroom/antigravity-cli/1.5.21,x/antigravity acp',
      '/opt/homebrew/Caskroom/antigravity-cli/1.5.21,x/antigravity mcp list',
    ]) {
      const matched = AGY_PROCESS_SIGNAL.binaryPattern.test(cmd);
      const excluded = AGY_PROCESS_SIGNAL.exclusionSubstrings.some((e) => cmd.includes(e));
      expect(matched && !excluded).toBe(false);
    }
  });
});

describe('permission floor signature (PermissionPromptAutoResolver, intent mode)', () => {
  it('is registered under antigravity-cli (wiring)', () => {
    expect(APPROVAL_PROMPT_SIGNATURES['antigravity-cli']).toBe(AGY_APPROVAL_SIGNATURE);
  });

  it('answers the captured run-command menu with the allow-ONCE digit "1"', () => {
    const m = detectApprovalPrompt(
      toPaneTailLines(pane('permission-run-command.txt')),
      'antigravity-cli',
      false,
    );
    expect(m).not.toBeNull();
    expect(m!.approveKey).toBe('1');
    expect(m!.matchedPatternNames).toEqual(
      expect.arrayContaining(['agy-approval-question', 'agy-requesting-permission']),
    );
  });

  it('never picks a standing-grant row, whatever its position', () => {
    // Same captured menu with the rows reordered: allow-once moved to row 3.
    const reordered = pane('permission-run-command.txt')
      .replace('> 1. Yes, run command', '> 1. Yes, and always allow for everything (Persist to settings.json)')
      .replace(
        "  3. Yes, and always allow for commands that start with 'rm -f victim2.txt' (Persist to settings.json)",
        '  3. Yes, run command',
      );
    const m = detectApprovalPrompt(toPaneTailLines(reordered), 'antigravity-cli', false);
    expect(m?.approveKey).toBe('3');
  });

  it('declines while generating, and on non-approval panes', () => {
    expect(
      detectApprovalPrompt(toPaneTailLines(pane('permission-run-command.txt')), 'antigravity-cli', true),
    ).toBeNull();
    for (const f of ['ready-fresh.txt', 'busy-running-command.txt', 'slash-menu.txt', 'trust-prompt.txt']) {
      expect(detectApprovalPrompt(toPaneTailLines(pane(f)), 'antigravity-cli', false)).toBeNull();
    }
  });

  it('declines an ambiguous menu with two allow-once rows', () => {
    const ambiguous = pane('permission-run-command.txt').replace('  4. No, cancel', '  4. Yes, run command');
    expect(detectApprovalPrompt(toPaneTailLines(ambiguous), 'antigravity-cli', false)).toBeNull();
  });

  it('answers the 2-row file-creation menu (no always row) with "1"', () => {
    const m = detectApprovalPrompt(
      toPaneTailLines(pane('permission-create-file.txt')),
      'antigravity-cli',
      false,
    );
    expect(m?.approveKey).toBe('1');
  });
});

describe('Layer 3 backstop sees the plain ">" cursor menus', () => {
  it('detects both captured permission menus as persisting menus', () => {
    for (const f of ['permission-run-command.txt', 'permission-create-file.txt']) {
      expect(detectPersistingMenu(toPaneTailLines(pane(f)), false)).not.toBeNull();
    }
  });
  it('does not fire on idle, busy, typed-input or slash-menu panes', () => {
    for (const f of ['ready-fresh.txt', 'idle-after-turn.txt', 'busy-running-command.txt', 'typed-not-submitted.txt', 'slash-menu.txt', 'resumed.txt']) {
      expect(detectPersistingMenu(toPaneTailLines(pane(f)), false)).toBeNull();
    }
  });
  it('declines while generating', () => {
    expect(detectPersistingMenu(toPaneTailLines(pane('permission-run-command.txt')), true)).toBeNull();
  });
});
