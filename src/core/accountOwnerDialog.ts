/**
 * Claude Code's "This session belongs to another account" dialog — recognition and the one
 * answer instar gives it.
 *
 * WHY THIS EXISTS
 * ---------------
 * When instar resumes a conversation (`claude --resume <uuid>`) under a different login than
 * the one that started it — any account swap: a wall rescue, a login-expired swap, a manual
 * move — Claude Code (seen on 2.1.337) paints this over the transcript within ~0.8 s:
 *
 *     This session belongs to another account
 *
 *     Started as    another account
 *     Logged in as  user@example.com
 *
 *     ❯ Exit Claude Code
 *       Change login
 *       Copy to user@example.com and continue
 *
 *     Enter to confirm · Esc to exit
 *
 * The focused (default) row is "Exit Claude Code" and Esc also exits. The rows carry no
 * numbers, so the generic menu test did not see a menu; the `❯` on the focused row read as
 * the input box, the pane classified READY, and instar's first message plus Enter selected
 * Exit. The session quit with code 0, "/exit" in its history and no model call.
 *
 * WHAT INSTAR DOES
 * ----------------
 * Exactly one answer: "Copy to <login> and continue", then "Continue" on the confirmation that
 * Enter opens (see THE SECOND DIALOG below). The row is chosen by its WORDS, never by
 * key position (the CLI reorders options between versions): the focus is moved toward the row
 * whose text reads "Copy to <the logged-in login> and continue", the pane is RE-CAPTURED after
 * every key to confirm where the focus actually is, and Enter is pressed only when the
 * re-captured focused row IS that row. Anything else — the dialog reworded, the Copy row
 * missing or worded differently, the focus not landing — sends no Enter (and, when the row
 * cannot be found at all, no key of any kind) and returns a reason the caller logs loudly.
 *
 * Transcripts and their `session-owner` records are never touched; copying is the CLI's own
 * operation, chosen through its own dialog.
 *
 * RULE 3.1 RATIONALE (state-detection)
 * - Criticality: silent-loss-if-wrong. A missed dialog loses the resumed conversation's first
 *   message (the session exits); a wrong ACTION could pick Change login or Exit.
 * - Stability: UNSTABLE (private TUI copy). Hence the fail-closed rule above: an unrecognised
 *   shape is reported, never guessed at.
 * - Fallback: the caller's readiness wait treats the dialog as a menu (never ready, never
 *   typed into), so a refused answer ends at the existing not-ready / menu handling.
 */

/** The focused-row cursor Claude Code paints (shared with its input box). */
const SELECTOR = '❯';

/**
 * The dialog's footer. Must be the LAST non-blank line: the dialog is drawn at the bottom.
 * Case-insensitive: Claude Code 2.1.347 prints it in lower case ("enter to confirm · esc to
 * exit"); the case-sensitive test missed every dialog from that version on (14 Dec 2026).
 */
const FOOTER_RE = /^enter to confirm\b/i;
/** The headline. Used to recognise a REWORDED dialog that the structured parse rejects. */
const HEADLINE_RE = /belongs to another account/i;
const STARTED_RE = /^Started as\s+/;
/**
 * From Claude Code 2.1.347 the login is followed by the account's display name, e.g.
 * "Logged in as  user@example.com (Example Person)". The name is optional in every pattern below,
 * so the bare-login shape of 2.1.337 still parses. Only the login is captured and compared between
 * the two dialogs; the name is for people and never chooses a row.
 */
const LOGGED_RE = /^Logged in as\s+(\S+)(?:\s+\([^()]*\))?\s*$/;
/** "Copy to <login> [(Name)] and continue" — the only row instar will ever select. */
const COPY_ROW_RE = /^Copy to (\S+)(?:\s+\([^()]*\))? and continue$/;

/** How far above the footer the header may sit (rows + spacing). */
const MAX_ROWS_SPAN = 10;
/** How far above the footer the headline may sit for the reworded-dialog check. */
const HEADLINE_SPAN = 14;
/**
 * The headline as a whole line, any case. Fail-closed check: this line near the bottom of the
 * pane with no ready prompt below it is the dialog, whatever its footer says, so a future change
 * to the footer cannot make the pane read ready again. A whole-line match, so a sentence that
 * merely quotes the headline does not count.
 */
const HEADLINE_LINE_RE = /^this session belongs to another account$/i;
/** Markers only the ready input area prints (kept in step with AT_PROMPT_FOOTERS in claudeReadinessProbe.ts). */
const READY_BELOW_RE = /bypass permissions|\? for shortcuts|shift\+tab to cycle|auto-accept edits/i;

export interface AccountOwnerDialogView {
  /** Row labels, top to bottom, cursor glyph removed. */
  rows: string[];
  /** Index of the focused row, or -1 when not exactly one row is focused. */
  focusedIndex: number;
  /** Index of the "Copy to <login> and continue" row, or -1 when it cannot be identified. */
  copyIndex: number;
  /** The "Logged in as" value, when read. */
  login: string | null;
}

function nonBlankLines(text: string): string[] {
  return text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
}

/**
 * Parse the dialog from captured pane text. Returns null when the pane does not show the
 * dialog in its recognised (2.1.337) shape at the bottom of the pane.
 */
export function parseAccountOwnerDialog(text: string | null | undefined): AccountOwnerDialogView | null {
  if (!text) return null;
  const lines = nonBlankLines(text);
  const footer = lines.length - 1;
  if (footer < 0 || !FOOTER_RE.test(lines[footer])) return null;

  let logged = -1;
  for (let i = footer - 1; i >= Math.max(0, footer - MAX_ROWS_SPAN); i--) {
    if (LOGGED_RE.test(lines[i])) { logged = i; break; }
  }
  if (logged < 1 || !STARTED_RE.test(lines[logged - 1])) return null;

  const raw = lines.slice(logged + 1, footer);
  if (raw.length < 2) return null;
  const login = LOGGED_RE.exec(lines[logged])?.[1] ?? null;

  const focused: number[] = [];
  const rows = raw.map((line, i) => {
    if (line.startsWith(SELECTOR)) {
      focused.push(i);
      return line.slice(SELECTOR.length).trim();
    }
    return line;
  });

  const copies: number[] = [];
  rows.forEach((row, i) => {
    const m = COPY_ROW_RE.exec(row);
    // The row must name the login shown on "Logged in as"; a mismatch is a shape we do not know.
    if (m && login !== null && m[1] === login) copies.push(i);
  });

  return {
    rows,
    focusedIndex: focused.length === 1 ? focused[0] : -1,
    copyIndex: copies.length === 1 ? copies[0] : -1,
    login,
  };
}

/**
 * THE SECOND DIALOG (claude 2.1.337, captured 2026-12-11). Enter on the Copy row opens, at once:
 *
 *     Copy this session to user@example.com?
 *
 *     Continuing this conversation in a new account shares its history, including the files
 *     that Claude read, with that account.
 *
 *       Continue
 *     ❯ Go Back
 *
 *     Enter to confirm · Esc to cancel
 *
 * For ~0.6 s no row is focused, then the focus settles on "Go Back" (the default). It is
 * recognised strictly: the headline names the SAME login as the first dialog, the footer is the
 * last non-blank line, and the rows are exactly "Continue" and "Go Back".
 */
/** The display name after the login is optional here too (2.1.347). */
const COPY_CONFIRM_HEADLINE_RE = /^Copy this session to (\S+)(?:\s+\([^()]*\))?\?$/;
/** Loose form, for recognising a reworded second dialog as "a dialog" (never as ready). */
const COPY_CONFIRM_LOOSE_RE = /^Copy this session to\b/;
const CONTINUE_ROW = 'Continue';
const GO_BACK_ROW = 'Go Back';

export interface CopyConfirmDialogView {
  login: string;
  rows: string[];
  /** -1 while no row (or more than one) is focused — the first ~0.6 s. */
  focusedIndex: number;
  continueIndex: number;
}

/** Strict parse of the second dialog; null for anything that is not exactly its known shape. */
export function parseCopyConfirmDialog(text: string | null | undefined): CopyConfirmDialogView | null {
  if (!text) return null;
  const lines = nonBlankLines(text);
  const footer = lines.length - 1;
  if (footer < 3 || !FOOTER_RE.test(lines[footer])) return null;
  // Rows are the two lines directly above the footer; the headline sits above the warning text.
  const raw = lines.slice(footer - 2, footer);
  let headline = -1;
  for (let i = footer - 3; i >= Math.max(0, footer - MAX_ROWS_SPAN); i--) {
    if (COPY_CONFIRM_LOOSE_RE.test(lines[i])) { headline = i; break; }
  }
  if (headline < 0) return null;
  const login = COPY_CONFIRM_HEADLINE_RE.exec(lines[headline])?.[1];
  if (!login) return null;
  const focused: number[] = [];
  const rows = raw.map((line, i) => {
    if (line.startsWith(SELECTOR)) { focused.push(i); return line.slice(SELECTOR.length).trim(); }
    return line;
  });
  const sorted = [...rows].sort();
  if (sorted[0] !== CONTINUE_ROW || sorted[1] !== GO_BACK_ROW) return null;
  return {
    login,
    rows,
    focusedIndex: focused.length === 1 ? focused[0] : -1,
    continueIndex: rows.indexOf(CONTINUE_ROW),
  };
}

/** True when the second dialog (any wording that keeps its headline) is at the bottom of the pane. */
function paneShowsCopyConfirmDialog(text: string): boolean {
  const lines = nonBlankLines(text);
  const footer = lines.length - 1;
  if (footer < 0 || !FOOTER_RE.test(lines[footer])) return false;
  for (let i = footer - 1; i >= Math.max(0, footer - HEADLINE_SPAN); i--) {
    if (COPY_CONFIRM_LOOSE_RE.test(lines[i])) return true;
  }
  return false;
}

/**
 * True when the pane shows either dialog in ANY shape we can tell apart: the recognised shape,
 * a reworded one (its headline above a bottom "Enter to confirm" footer, any case), or the
 * headline line near the bottom with no ready prompt below it (any footer). A pane that shows
 * one is never ready for typing, whatever glyphs it carries.
 */
export function paneShowsAccountOwnerDialog(text: string | null | undefined): boolean {
  if (!text) return false;
  if (parseAccountOwnerDialog(text)) return true;
  if (paneShowsCopyConfirmDialog(text)) return true;
  const lines = nonBlankLines(text);
  const footer = lines.length - 1;
  if (footer < 0) return false;
  if (FOOTER_RE.test(lines[footer])) {
    for (let i = footer - 1; i >= Math.max(0, footer - HEADLINE_SPAN); i--) {
      if (HEADLINE_RE.test(lines[i])) return true;
    }
  }
  // Fail closed whatever the footer: the headline line near the bottom with no ready prompt below.
  for (let i = footer; i >= Math.max(0, footer - HEADLINE_SPAN); i--) {
    if (HEADLINE_LINE_RE.test(lines[i])) return !lines.slice(i + 1).some(l => READY_BELOW_RE.test(l));
  }
  return false;
}

export type AccountOwnerDialogOutcome =
  /** The dialog was not on screen; nothing was sent. */
  | { kind: 'not-shown' }
  /** Both dialogs answered: Copy and then Continue, each verified by re-capture before Enter. */
  | { kind: 'confirmed'; moves: number; confirmMoves: number; login: string }
  /** A dialog is shown but its shape or target row is not recognised; no further key was sent. */
  | { kind: 'unrecognised'; reason: string; rows: string[] }
  /**
   * A focus could not be verified, the second dialog never appeared, or anything after the Copy
   * Enter (a confirmation reworded or naming another login) could not be answered; no further Enter
   * was sent. `entersAttempted` counts the Enters handed to sendKey: 0 = none, 1 = on the Copy row,
   * 2 = on Copy and on Continue. An attempted Enter counts even when sendKey reported a failure (the
   * key may still have arrived), so the number reports attempts, never delivery. Once it is above 0
   * the answer must never be repeated (a lingering dialog could take another Enter), only reported.
   * `login` is the login this answer bound to before its first key; a caller retrying must pass it
   * back as `expectedLogin`.
   */
  | { kind: 'unverified'; reason: string; moves: number; entersAttempted: 0 | 1 | 2; login: string };

export interface AccountOwnerDialogDeps {
  /** Capture the pane's current text (null when unreadable). */
  capture: () => string | null;
  /** Press one tmux key in the pane. False = the key did not go. */
  sendKey: (key: 'Up' | 'Down' | 'Enter') => boolean;
  sleep: (ms: number) => Promise<void>;
  /**
   * The login a previous answer in the same readiness wait read on "Logged in as". When set, a
   * dialog naming any other login is not answered (unrecognised).
   */
  expectedLogin?: string | null;
}

/** At most this many arrow presses on the first dialog (three rows). */
export const MAX_OWNER_DIALOG_MOVES = 3;
/** At most this many arrow presses on the second dialog (two rows). */
export const MAX_COPY_CONFIRM_MOVES = 2;
/**
 * At most this many answers per readiness wait when an answer ends unverified (a focus that could
 * not be confirmed). An unrecognised dialog is never answered again: that is a shape we do not
 * know, and guessing at it could pick Exit or Change login.
 */
export const MAX_OWNER_DIALOG_ATTEMPTS = 3;
/** After each arrow, re-capture up to this many times waiting for the focus to move. */
const REPAINT_POLLS = 8;
const REPAINT_POLL_MS = 200;
/** After the first Enter: wait up to 15 × 200 ms for the second dialog, then as long again for its focus. */
const SECOND_DIALOG_POLLS = 15;

type FocusView = { focusedIndex: number; targetIndex: number };
/** `enterAttempted`: Enter was handed to sendKey (it may have arrived even if sendKey said no). */
type StepResult = { ok: true; moves: number } | { ok: false; reason: string; moves: number; enterAttempted: boolean };

/**
 * Move the focus to the target row, verifying every move by re-capture, then press Enter only
 * when the re-captured focused row IS the target. `read` returns null when the screen is no
 * longer this dialog with its target row present.
 */
async function focusTargetAndConfirm(
  deps: AccountOwnerDialogDeps,
  start: FocusView,
  read: (text: string | null) => FocusView | null,
  maxMoves: number,
  what: string,
): Promise<StepResult> {
  let view = start;
  let moves = 0;
  for (;;) {
    if (view.focusedIndex < 0) return { ok: false, reason: `the focused row of the ${what} could not be read`, moves, enterAttempted: false };
    if (view.focusedIndex === view.targetIndex) {
      if (!deps.sendKey('Enter')) return { ok: false, reason: `Enter may not have reached the ${what} (sendKey reported a failure)`, moves, enterAttempted: true };
      return { ok: true, moves };
    }
    if (moves >= maxMoves) return { ok: false, reason: `the target row of the ${what} was not focused after ${moves} moves`, moves, enterAttempted: false };
    const key = view.targetIndex > view.focusedIndex ? 'Down' : 'Up';
    const before = view.focusedIndex;
    if (!deps.sendKey(key)) return { ok: false, reason: `${key} could not be sent on the ${what}`, moves, enterAttempted: false };
    moves++;
    // An unreadable frame is read again, never taken as the end of the dialog: on 13 Dec 2026 a
    // resume of a long conversation repainted while this wait read it, the first frame after the
    // arrow did not parse, and the answer gave up after 0.5 s. Only a dialog that stays unreadable
    // for the whole repaint window counts as changed or vanished.
    let next: FocusView | null = null;
    for (let p = 0; p < REPAINT_POLLS; p++) {
      await deps.sleep(REPAINT_POLL_MS);
      next = read(deps.capture());
      if (next && next.focusedIndex !== before) break;
    }
    if (!next) return { ok: false, reason: `the ${what} changed or vanished while moving to its target row`, moves, enterAttempted: false };
    if (next.focusedIndex === before) return { ok: false, reason: `the focus did not move after an arrow key on the ${what}`, moves, enterAttempted: false };
    view = next;
  }
}

/**
 * Answer both dialogs: "Copy to <login> and continue", then "Continue" on "Copy this session to
 * <login>?". Rows are chosen by their words and every focus is verified by re-capture before
 * Enter. Bounded throughout; no loop is unbounded.
 */
export async function answerAccountOwnerDialog(deps: AccountOwnerDialogDeps): Promise<AccountOwnerDialogOutcome> {
  const first = deps.capture();
  if (!first || !paneShowsAccountOwnerDialog(first)) return { kind: 'not-shown' };
  const parsed = parseAccountOwnerDialog(first);
  if (!parsed) {
    return { kind: 'unrecognised', reason: 'the account-owner dialog is on screen but its layout is not the recognised one (reworded by a CLI update?)', rows: [] };
  }
  // A Copy row is only ever identified when it names the "Logged in as" login, so a found row
  // implies a read login; the null check states that for the type checker and changes nothing.
  if (parsed.copyIndex < 0 || parsed.login === null) {
    return { kind: 'unrecognised', reason: 'no row reads "Copy to <logged-in login> and continue"', rows: parsed.rows };
  }
  const login: string = parsed.login;
  if (deps.expectedLogin != null && login !== deps.expectedLogin) {
    return { kind: 'unrecognised', reason: 'the account-owner dialog now names a different login than when it was first read', rows: parsed.rows };
  }

  // Step 1: "Copy to <login> and continue".
  const step1 = await focusTargetAndConfirm(
    deps,
    { focusedIndex: parsed.focusedIndex, targetIndex: parsed.copyIndex },
    (text) => {
      const v = parseAccountOwnerDialog(text);
      // Bound to the login first read: a repaint naming another login is not this dialog.
      return v && v.copyIndex >= 0 && v.login === login ? { focusedIndex: v.focusedIndex, targetIndex: v.copyIndex } : null;
    },
    MAX_OWNER_DIALOG_MOVES,
    'account-owner dialog',
  );
  if (!step1.ok) return { kind: 'unverified', reason: step1.reason, moves: step1.moves, entersAttempted: step1.enterAttempted ? 1 : 0, login };

  // Step 2: wait (bounded) for "Copy this session to <login>?" with a focused row.
  let second: CopyConfirmDialogView | null = null;
  let sawSecond = false;
  for (let p = 0; p < SECOND_DIALOG_POLLS * 2; p++) {
    await deps.sleep(REPAINT_POLL_MS);
    const text = deps.capture();
    if (!text) continue;
    if (parseAccountOwnerDialog(text)) {
      // Enter not taken yet; give the first dialog up to the appear budget, never a second Enter.
      if (p >= SECOND_DIALOG_POLLS) break;
      continue;
    }
    if (!paneShowsCopyConfirmDialog(text)) {
      if (sawSecond || p >= SECOND_DIALOG_POLLS) break;
      continue;
    }
    sawSecond = true;
    const v = parseCopyConfirmDialog(text);
    // From here on Enter was already attempted on Copy: every failure is reported as unverified with
    // that Enter counted, never as unrecognised (which a caller reads as "no Enter sent").
    if (!v) {
      return { kind: 'unverified', reason: 'the "Copy this session" confirmation is on screen but not in its recognised shape (rows exactly Continue and Go Back)', moves: step1.moves, entersAttempted: 1, login };
    }
    if (v.login !== login) {
      return { kind: 'unverified', reason: 'the "Copy this session" confirmation names a different login than the first dialog', moves: step1.moves, entersAttempted: 1, login };
    }
    if (v.focusedIndex >= 0) { second = v; break; }
    // No row focused yet (the first ~0.6 s): keep re-capturing.
  }
  if (!second) {
    return {
      kind: 'unverified',
      reason: sawSecond
        ? 'the "Copy this session" confirmation never showed a focused row'
        : 'the "Copy this session" confirmation did not appear after Copy was chosen',
      moves: step1.moves,
      entersAttempted: 1,
      login,
    };
  }

  const step2 = await focusTargetAndConfirm(
    deps,
    { focusedIndex: second.focusedIndex, targetIndex: second.continueIndex },
    (text) => {
      const v = parseCopyConfirmDialog(text);
      return v && v.login === login ? { focusedIndex: v.focusedIndex, targetIndex: v.continueIndex } : null;
    },
    MAX_COPY_CONFIRM_MOVES,
    '"Copy this session" confirmation',
  );
  if (!step2.ok) return { kind: 'unverified', reason: step2.reason, moves: step1.moves + step2.moves, entersAttempted: step2.enterAttempted ? 2 : 1, login };
  return { kind: 'confirmed', moves: step1.moves, confirmMoves: step2.moves, login };
}
