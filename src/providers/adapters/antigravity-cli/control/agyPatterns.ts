/**
 * agy (Antigravity CLI) TUI pane patterns — the single source every monitor
 * references for antigravity-cli sessions (frameworkActivitySignals,
 * frameworkProcessSignals, SessionReaper, PermissionPromptAutoResolver,
 * claudeReadinessProbe). Those registries hold the framework ENTRY; the
 * pattern CONTENT lives here so it is probed and tested in one place.
 *
 * Every pattern below was characterized against live agy 1.5.21 panes in tmux
 * on the Mac Studio (2026-12-01; /private/tmp/claude-501/agyprobe/tui-probe.md).
 * Verbatim captures live in tests/fixtures/antigravity-cli/tui/ and the unit
 * test (tests/unit/antigravity-tui-patterns.test.ts) runs every pattern
 * against them, both sides of each boundary.
 *
 * Shape of the TUI (bottom of the pane, last non-blank lines):
 *
 *   idle:      ? for shortcuts            auto · Gemini 4 Neon · high
 *   busy:      ⣾  Generating...   /  ⡿  Running command... 2s   (status line)
 *              esc to cancel             auto · Gemini 4 Neon · high
 *   prompt:    Run this command?
 *              > 1. Yes, run command
 *                2. Yes, and always allow in this conversation …
 *                4. No, cancel
 *                ↑/↓ Navigate · tab Amend · ctrl+g edit/expand command
 *              esc to cancel             Gemini 4 Neon · high
 *
 * Three facts drive the design:
 *   1. The spinner is the 8-dot braille family (⣾⣽⣻⢿⡿⣟⣯⣷), NOT the ⠋⠙⠹… set
 *      the other frameworks use.
 *   2. `esc to cancel` is NOT turn-scoped: it is the footer while generating,
 *      while a permission prompt waits, and under the slash-command menu. It
 *      is never read as "working" (that would hide a prompt wedge).
 *   3. The menu selector is an ASCII `>` — the same character as the input
 *      box — so a menu is recognized by `> N. ` rows plus the `↑/↓ Navigate`
 *      affordance, never by `>` alone.
 *
 * Ambiguous panes (none of ready / busy / menu / exited matches) classify as
 * `unknown`. That is deliberate: no new judgment path is added here. An
 * unknown pane is left to the existing framework-agnostic PromptGate detector
 * (with its Jev-first shadow, intelligence.jevFirstPrompt) and the existing
 * stall triage, exactly as for every other framework.
 */

import type { ApprovalSignature } from '../../../../monitoring/PermissionPromptAutoResolver.js';

/** 8-dot braille spinner frames agy paints on its status line while a turn runs. */
export const AGY_SPINNER_GLYPHS = ['⣾', '⣽', '⣻', '⢿', '⡿', '⣟', '⣯', '⣷'] as const;

const SPINNER_CLASS = '[⣾⣽⣻⢿⡿⣟⣯⣷]';

/**
 * The 10-frame braille spinner every other framework's liveActivity accepts.
 * agy itself never paints it, but tools run INSIDE an agy pane do — notably the
 * test runner's wait line (tests/setup/test-runner-semaphore.globalSetup.ts
 * WAIT_SPINNER, ship gate §2.10). Without it, a pane waiting for a test slot
 * would read as positively idle and could be reaped mid-run.
 */
const SHARED_SPINNER_CLASS = '[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]';

/**
 * LIVE-generation markers only — present while a turn runs, gone the moment
 * it ends: the spinner (agy's own, plus the shared 10-frame set a tool in the
 * pane may print), the transient status words, and a tool row still in
 * its `○ Running (` state (it becomes `● Ran (` when done).
 */
export const AGY_LIVE_ACTIVITY_RE = new RegExp(
  `${SPINNER_CLASS}|${SHARED_SPINNER_CLASS}|\\b(?:Generating|Thinking|Running command|Running tool)\\.\\.\\.|^\\s*○ Running \\(`,
  'm',
);

/**
 * Broader "this pane is a tool-using agy session" markers: the live set plus
 * the finished-turn rows that PERSIST in scrollback (`● Ran (…)`,
 * `● Edited 1 file`, `○ Thought for 6.3s`). Never use this for idle proof.
 */
export const AGY_TOOL_CALL_OR_SPINNER_RE = new RegExp(
  `${AGY_LIVE_ACTIVITY_RE.source}|^\\s*[○●] (?:Ran|Running|Edited|Read|Searched|Thought for)\\b`,
  'm',
);

/** The running-tool status line (`Running command... 7s`). Live only. */
export const AGY_RUNNING_INDICATOR_RE = /\bRunning command\.\.\.(?:\s*\d+s)?/;

/**
 * agy has NO turn-scoped interrupt hint: its `esc to cancel` footer also sits
 * under a waiting permission prompt and the slash menu. Unmatchable on
 * purpose, so looksGeneratingNow never reads a prompt-wedged pane as busy.
 */
export const AGY_ESCAPE_TO_INTERRUPT_RE = /antigravity-has-no-turn-scoped-interrupt-hint(?!)/;

/** Idle footer: the last non-blank line starts with this when nothing runs. */
export const AGY_IDLE_FOOTER_RE = /^\s*\? for shortcuts\b/;

/** Footer while generating / prompting / in the slash menu (NOT busy proof by itself). */
export const AGY_CANCEL_FOOTER_RE = /^\s*esc to cancel\b/;

/** First ctrl+c armed the exit. */
export const AGY_CTRL_C_ARMED_RE = /^\s*press ctrl\+c again to exit\b/;

/** Every agy selection menu (trust, permission, slash) carries this affordance. */
export const AGY_MENU_NAVIGATE_RE = /↑\/↓ Navigate/;

/** A menu option row: optional ASCII `>` selector, then `N. label`. */
export const AGY_MENU_OPTION_RE = /^\s*>?\s*\d+\.\s+\S/;

/** The workspace-trust question shown on an untrusted cwd. */
export const AGY_TRUST_PROMPT_RE = /Do you trust the contents of this project\?/;

/** Permission-prompt question lines (live: first two; the rest from the binary). */
export const AGY_APPROVAL_QUESTION_RE =
  /^\s*(?:Run this command|Allow (?:access to this (?:file|URL|directory)|calling this tool|creation of this file|editing this file|deletion of this file|remote debugging)|Grant requested permission)\?\s*$/m;

/** The exit hint agy prints when a session ends. Group 1 = conversation id. */
export const AGY_EXIT_RESUME_HINT_RE =
  /Resume with -c \(or command below\):\s*\n\s*agy --conversation=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/;

/**
 * Quota-wall text. NOT observed live (taken from the 1.5.21 binary's strings);
 * kept narrow so ordinary output mentioning "quota" does not trip it.
 */
export const AGY_QUOTA_WALL_RE =
  /You have exhausted your quota on this model|is out of quota until|\bRESOURCE_EXHAUSTED\b/;

/** One-line description for diagnose prompts (frameworkActivitySignals.promptSignaturesLine). */
export const AGY_PROMPT_SIGNATURES_LINE =
  'the 8-dot braille spinner (⣾⣽⣻⢿⡿⣟⣯⣷) on a status line such as "Generating...", "Thinking... Ns" or "Running command... Ns", '
  + 'and tool rows "○ Running (<cmd>)". IDLE (NOT work): the footer "? for shortcuts" with "<mode> · <model> · <effort>" on the right. '
  + 'NOTE: the footer "esc to cancel" also shows under a waiting permission prompt ("Run this command?" / "> 1. Yes, …" / "↑/↓ Navigate"), so it is not proof of work.';

/** Process-signal content for frameworkProcessSignals (the wrapper execs the cask binary). */
export const AGY_PROCESS_SIGNAL = {
  displayName: 'Antigravity',
  // ONE bracket-escaped token (frameworkProcessSignals contract: `[x]rest`).
  // The live session process is the cask's `antigravity` binary (the `agy`
  // wrapper execs it at once), so `[a]ntigravity` finds every running session;
  // a bare `[a]gy` would also hit any command line containing "agy" as a
  // substring. binaryPattern below still accepts both names.
  psGrepNeedle: '[a]ntigravity',
  binaryPattern: /(^|\/)(antigravity|agy)(\s|$)/,
  // The agy wrapper `exec`s this binary as the tmux pane root (probed 1.5.21:
  // one process, language server in-process), so the stuck-command watchdog
  // matches the pane root by binaryPattern (SessionWatchdog.paneRootIsFrameworkProcess).
  execsAsPaneRoot: true,
  /** Not interactive sessions: the desktop IDE, and agy's own server/daemon subcommands. */
  exclusionSubstrings: [
    'Antigravity.app',
    'Antigravity Helper',
    'antigravity mcp',
    'antigravity acp',
    'antigravity mic-serve',
    'antigravity remote-control',
    'agy mcp',
    'agy acp',
    'agy mic-serve',
    'agy remote-control',
  ],
} as const;

/** The tmux pane_current_command names an agy session reports. */
export const AGY_PANE_PROCESS_NAMES = ['antigravity', 'agy'] as const;

// ─── Pane classification ─────────────────────────────────────────────────────

export type AgyPaneState =
  | 'ready'          // idle at the input box — safe to type
  | 'busy'           // a turn is running
  | 'permission'     // a tool-approval prompt is waiting
  | 'trust'          // the workspace-trust question is waiting
  | 'menu'           // another selection menu (slash autocomplete, …)
  | 'exit-armed'     // first ctrl+c pressed
  | 'exited'         // agy printed its resume hint and ended
  | 'unknown';       // none matched — left to PromptGate (+ Jev shadow) / stall triage

function nonBlankLines(frame: string): string[] {
  return frame.split('\n').map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim() !== '');
}

/** The last `n` non-blank lines of a frame. */
export function agyTail(frame: string, n = 12): string[] {
  const lines = nonBlankLines(frame);
  return lines.slice(Math.max(0, lines.length - n));
}

/** True when the bottom of the frame shows an agy selection menu. */
export function agyTailShowsMenu(frame: string): boolean {
  const tail = agyTail(frame, 12);
  if (!tail.some((l) => AGY_MENU_NAVIGATE_RE.test(l))) return false;
  // A focused row: `> 1. …` (permission) or `> Yes, I trust …` / `> /exit  …`.
  return tail.some((l) => /^\s*>\s+\S/.test(l) && !/\(shift\+tab to cycle\)/.test(l));
}

/**
 * True when agy's input box holds this pasted, not yet submitted message. agy paints the
 * box as `> ` in the first column, shows a paste in full (later lines indented) and a long
 * one as `[Pasted text #1 +41 lines]`. Its menus put the same `> ` on the focused row, so
 * only the LAST such line counts. A pane with another framework's prompt sign is not agy's.
 */
export function agyBoxHoldsMessage(frame: string, message: string): boolean {
  if (/[❯›]/.test(frame)) return false;
  const box = frame.split('\n').filter((l) => /^> /.test(l)).pop()?.slice(2).trimStart() ?? '';
  const start = (message.split('\n').find((l) => l.trim()) ?? '').trim().slice(0, 24);
  return /^\[Pasted text\b/.test(box) || (start.length >= 8 && box.startsWith(start));
}

/**
 * Classify an agy pane from a capture. Pure. Order matters: an exit hint
 * beats everything, then menus (typing into a menu selects an option), then
 * live work, then the idle footer.
 */
export function classifyAgyPane(frame: string): AgyPaneState {
  if (!frame) return 'unknown';
  const tail = agyTail(frame, 14);
  if (tail.length === 0) return 'unknown';
  const tailText = tail.join('\n');
  const last = tail[tail.length - 1];

  if (AGY_EXIT_RESUME_HINT_RE.test(tailText) || /^Pane is dead\b/.test(last)) return 'exited';
  if (AGY_CTRL_C_ARMED_RE.test(last)) return 'exit-armed';

  if (AGY_TRUST_PROMPT_RE.test(tailText) && AGY_MENU_NAVIGATE_RE.test(tailText)) return 'trust';
  if (agyTailShowsMenu(frame)) {
    if (AGY_APPROVAL_QUESTION_RE.test(tailText) || /^Requesting permission for:/m.test(tailText)) {
      return 'permission';
    }
    return 'menu';
  }

  // Live work: a spinner/status line in the bottom region with the cancel footer.
  if (AGY_LIVE_ACTIVITY_RE.test(tailText) && AGY_CANCEL_FOOTER_RE.test(last)) return 'busy';

  if (AGY_IDLE_FOOTER_RE.test(last)) return 'ready';
  return 'unknown';
}

/** Ready for an injected message (the input box is idle and focused). */
export function agyPaneIsReady(frame: string): boolean {
  return classifyAgyPane(frame) === 'ready';
}

/**
 * SessionReaper positive-idle proof for agy: ONLY the idle footer as the last
 * line, with no live marker in the bottom region. Conservative: anything else
 * (including text typed but not submitted, whose footer drops "? for
 * shortcuts") is NOT idle.
 */
export function agyPaneIsPositivelyIdle(frame: string): boolean {
  if (classifyAgyPane(frame) !== 'ready') return false;
  return !AGY_LIVE_ACTIVITY_RE.test(agyTail(frame, 14).join('\n'));
}

// ─── Permission-prompt floor signature ───────────────────────────────────────


/**
 * The PermissionPromptAutoResolver signature for agy, answered in INTENT mode
 * (by label, by digit — never Enter, never position).
 *
 * Interactive sessions launch with `--dangerously-skip-permissions`, which
 * suppresses these menus (verified), so this is the floor for the residual:
 * a session launched without it, or a prompt class the flag does not cover.
 *
 * Captured verbatim (agy 1.5.21, default mode):
 *   Requesting permission for:
 *      rm -f victim2.txt && echo removed2
 *   Run this command?
 *   > 1. Yes, run command
 *     2. Yes, and always allow in this conversation for commands that start with '…'
 *     3. Yes, and always allow for commands that start with '…' (Persist to settings.json)
 *     4. No, cancel
 *     ↑/↓ Navigate · tab Amend · ctrl+g edit/expand command
 *   esc to cancel                                    Gemini 4 Neon · high
 *
 * Row 1 is the allow-ONCE row; the digit `1` commits it (verified live: the
 * command ran). Rows 2 and 3 are standing grants (conversation-wide, and
 * persisted to settings.json) and are never pressed. The selector `>` is
 * ASCII, so `optionPrefix` absorbs it.
 *
 * The 2-row file-creation menu (`> 1. Yes, allow creation` / `2. No, deny
 * creation`) has no always row; `answerWithoutAlwaysRow` lets intent mode
 * answer it (row 1 is still the per-call allow).
 */
export const AGY_APPROVAL_SIGNATURE: ApprovalSignature = {
  prosePatterns: [
    { name: 'agy-requesting-permission', pattern: /^\s*Requesting permission for:/m },
    { name: 'agy-approval-question', pattern: AGY_APPROVAL_QUESTION_RE },
    { name: 'agy-navigate-affordance', pattern: AGY_MENU_NAVIGATE_RE },
    { name: 'agy-cancel-row', pattern: /^\s*>?\s*\d+\.\s+No,\s*(?:cancel|deny)\b/im },
  ],
  // Unused in intent mode (kept so the shape stays uniform across signatures).
  approveLabels: /^(yes|proceed|allow|continue)\b/i,
  intent: {
    approveOnce:
      /^Yes,\s*(?:run command|allow creation|allow access|allow tool call|grant permission|accept this change|proceed)\s*$/i,
    alwaysApprove: /\balways\b|Persist to settings|in this conversation|for commands that start with/i,
    optionPrefix: /^\s*>?\s*\d+\.\s+/,
    // The 2-row file-creation menu has no always row; its row 1 is still allow-once.
    answerWithoutAlwaysRow: true,
  },
};
