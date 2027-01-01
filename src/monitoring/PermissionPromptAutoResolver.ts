/**
 * PermissionPromptAutoResolver: sees that a session stands at an open menu, and writes down when it began and ended.
 *
 * CLAUDE CODE: it presses nothing. Until January 2027 it could press the focused yes when two known sentences stood on
 * the screen. Those words do not show what is being allowed, so that part is gone. The hook for permission questions
 * gives a valid no instead, and writes its own lines (`refused`) into the same log.
 *
 * GROK and ANTIGRAVITY: it answers with "yes, this one time" and nothing wider. For Grok the operator decided so on
 * 2026-08-16; Antigravity did the same before and is left unchanged by our own choice.
 * The row is chosen by its label, never by its place and never with Enter; an unclear menu gets no key.
 * NOT YET FOR GROK IN A RUNNING SERVER: the loop's first check (`RESOLVER_PREGATE_RE`) knows neither `1 (●)` nor
 * `1/3:select`, so a Grok session gets no key and no line. Found in December 2026, true since the check exists.
 * Teaching it that shape switches the answer on, so it comes together with the next condition and not before.
 * BEFORE GROK IS SWITCHED ON ANYWHERE: a question about deleting or overwriting must not get that answer by itself, and
 * the fingerprint must tell two questions apart: today three quick ones in a row count as one menu that no key closes.
 *
 * FOR EVERY PROGRAM: one log line when a menu is first seen, one when it still stands a few looks later, and one when it
 * is gone, with the seconds it stood, also across a server restart. While it stands, the session's record says so
 * (`openQuestion`), and the next run of a job learns that the last one ended there (JobScheduler). No entry for the owner.
 *
 * Privacy: watcher rows contain no screen text. Only startup answers include bounded, cleaned dialog lines.
 *
 * Spec: docs/specs/framework-permission-prompt-robustness.md
 */

import { createHash } from 'node:crypto';
import { leadGlyphsOf, stripLineLead } from '../core/paneTail.js';
import { AGY_APPROVAL_SIGNATURE } from '../providers/adapters/antigravity-cli/control/agyPatterns.js';
import fs from 'node:fs';
import path from 'node:path';
import { scrubForStore } from '../core/durableSecretScrub.js';
import { ANTIGRAVITY_CLI_FRAMEWORK, CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK } from '../core/frameworkFacts.js';

// ─── Constants ───────────────────────────────────────────────────────────────────

/** Keys sent for one menu before it is left alone. */
export const MAX_ATTEMPTS = 3;
/** Looks in a row that must see the menu before it counts as standing. */
export const LAYER3_PERSIST_TICKS = 4;
/** Looks in a row without the menu before it counts as gone: one look can fall into a redraw. */
export const GONE_TICKS = 2;

/** The same for a menu that gets an answer: stricter, because a key follows. */
const ANSWER_BOTTOM_WINDOW = 6;
/**
 * How many trailing non-empty lines count as "the genuine bottom" of the menu. A host menu may draw a description
 * sub-line under each option and a separator row (Claude Code's model-switch menu, live 2026-10-19: the ❯ row sits
 * eight lines above the bottom).
 */
const LAYER3_MENU_BOTTOM_WINDOW = 12;
/**
 * A transient status line a host draws UNDER a live menu (live 2026-10-19: Claude Code's
 * "✻ Waiting for API response · will retry in 2m 40s · check your network" at the pane
 * bottom while its model-switch menu waited above; and the permission-mode status bar
 * "⏵⏵ bypass permissions on (shift+tab to cycle)" Claude Code keeps at the bottom of every
 * screen). It is not activity (the session is parked on the menu) and it is not menu
 * structure, so without this rule the menu fails
 * the genuine-bottom test and is missed in silence.
 */
const TRANSIENT_TRAILER_RE = /Waiting for API response|will retry in \d|bypass permissions on|shift\+tab to cycle|accept edits on|plan mode on/i;
/**
 * The monitor loop's cheap pre-gate on the last 5 NON-BLANK rows: a glyph-led numbered
 * option, or a generic blocking affordance. It does not see Grok's menus, see the top of this file. Exported so the shape tested is the shape
 * the loop uses.
 */
export const RESOLVER_PREGATE_RE = /(?:[>❯●○◉]\s*)?\d+\.\s|Esc to cancel|Do you want to proceed/i;

// ─── Pane-tail line model ────────────────────────────────────────────────────────

/**
 * One non-empty line of a captured tail, split into the lead-STRIPPED content
 * (`text`, via `stripLineLead`) and the separated leading run (`leadGlyphs`, via
 * `leadGlyphsOf`). `text` lets anchored regexes match the real first token; the
 * separated `leadGlyphs` lets the detector test for a selector in front of an option.
 */
export interface PaneTailLine {
  text: string;
  leadGlyphs: string;
}

/**
 * Split a raw tmux tail capture into `PaneTailLine`s — dropping whitespace-only
 * lines (like `liveTail`), mapping each remaining RAW line → its lead-stripped
 * `text` + its `leadGlyphs`. Pure.
 */
export function toPaneTailLines(rawTail: string): PaneTailLine[] {
  if (!rawTail) return [];
  const out: PaneTailLine[] = [];
  for (const line of rawTail.split('\n')) {
    if (!line.trim()) continue; // drop empties like liveTail
    out.push({ text: stripLineLead(line), leadGlyphs: leadGlyphsOf(line) });
  }
  return out;
}

// ─── Which menus are answered, and how ───────────────────────────────────────────

/** A single registered prose pattern carrying its stable symbolic name. */
export interface ProsePattern {
  name: string;
  pattern: RegExp;
}

/** The registered signature for one framework. */
export interface ApprovalSignature {
  prosePatterns: ProsePattern[];
  /**
   * The menu offers more than one kind of "yes", so the resolver does NOT answer
   * whatever the cursor happens to be on. It reads the option LABELS, positively identifies the one meaning
   * "approve THIS call", positively excludes any meaning "stop asking"/"always",
   * and sends that option's DIGIT.
   *
   * Why this exists: on grok the pre-selected row is
   * `1 (●) Yes, and don't ask again for anything (always-approve mode)` — a
   * USER-GLOBAL, persisted grant across every future session on the machine.
   * Pressing the selected key there is not "approve this call", it is
   * "disable approval for this machine". Position is not safe either: the grok
   * agent's own account of its menu warns the row order changes when optional
   * rows appear. Only the LABEL carries the meaning, so only the label is read.
   */
  intent: {
    /** Label meaning "allow just this one call". The row we WILL press. */
    approveOnce: RegExp;
    /** Label meaning "always / don't ask again". Never pressed; its presence
     *  must not be mistaken for an approve row. */
    alwaysApprove: RegExp;
    /** Selection marker for TUIs that show it in the option text rather than a
     *  leading selector glyph (grok: `1 (●)`). Used ONLY to parse the option
     *  list; the marker never decides which row is answered. */
    optionPrefix: RegExp;
    /**
     * Answer an allow-once row even when the menu has NO always row. Off by
     * default (a menu shape the signature was not characterized against is
     * declined). antigravity-cli sets it: its 2-row file-creation menu
     * ("1. Yes, allow creation / 2. No, deny creation") was characterized live.
     */
    answerWithoutAlwaysRow?: boolean;
  };
}

/**
 * Keyed by framework. A program that is not listed gets no key: claude-code on purpose (see the top of this file),
 * codex and gemini because nobody has seen a menu of theirs. Every signature is tried on every look; the session's
 * framework field may be missing on old records.
 */
export const APPROVAL_PROMPT_SIGNATURES: Record<string, ApprovalSignature> = {
  // Intent mode, digit on the allow-once row; live-characterized on agy 1.5.21
  // (Helper 2). Reachable only without --dangerously-skip-permissions.
  [ANTIGRAVITY_CLI_FRAMEWORK]: AGY_APPROVAL_SIGNATURE,
  // grok-build — VERIFIED against the live wedge captured 2026-08-15, and
  // answered in INTENT mode (see ApprovalSignature.intent).
  //
  // GROK EMITS (at least) TWO DIFFERENT APPROVAL MENUS. Both captured verbatim
  // from a live fresh session on 2026-08-16, because the first cut of this
  // signature was generalised from ONE of them and silently failed the other —
  // the exact hand-idealised-fixture trap the tests warn about.
  //
  //   Shell/tool menu (3 rows, triggered by a mutating command):
  //     1 (●) Yes, and don't ask again for anything (always-approve mode)
  //     2 (○) Yes, proceed
  //     3 (○) No, reject (type to add feedback)
  //     1/3:select │ Tab:next option │ Ctrl+c:cancel │ Esc:scrollback
  //
  //   Edit menu (4 rows, triggered by a file write):
  //     1 (●) Yes, and don't ask again for anything (always-approve mode)
  //     2 (○) Yes, allow all edits during this session
  //     3 (○) Yes
  //     4 (○) No, reject (type to add feedback)
  //     1/4:select │ Tab:next option │ Ctrl+o:always-approve │ Ctrl+c:cancel
  //
  // Two consequences the shell-only reading missed. The allow-once label is not
  // always "Yes, proceed" — on the Edit menu it is a BARE "Yes". And there is a
  // THIRD scope between allow-once and machine-global: row 2's "all edits during
  // this session" is a session-wide blanket, so it must be excluded as an
  // always-row even though it says neither "always" nor "don't ask again".
  //
  // Read-only commands (`ls`) are auto-allowed and raise no menu at all, which is
  // why a plain probe looks like the floor is dead when it is simply not needed.
  //
  // The row we press is the allow-once one, chosen BY LABEL. Never Enter: the dot
  // starts on row 1 on a session's first prompt and is STICKY afterwards, so an
  // Enter floor would flip the machine into always-approve and persist that to
  // user-global config. Never by position either — allow-once is row 2 on one of
  // these menus and row 3 on the other, from the same CLI on the same day.
  'grok-build': {
    prosePatterns: [
      { name: 'grok-always-approve-row', pattern: /don'?t ask again for anything/i },
      // Deliberately `Yes\b` and not `Yes,\s*proceed` — the Edit menu's affirmative
      // row is a bare "Yes", so the narrower pattern matched neither of its rows.
      { name: 'grok-affirmative-row', pattern: /^\s*\d+\s*\([●○]\)\s*Yes\b/im },
      { name: 'grok-reject-row', pattern: /No,\s*reject\b/i },
      { name: 'grok-select-affordance', pattern: /\b\d+\/\d+:select\b/i },
    ],
    intent: {
      // Matches "Yes", "Yes, proceed". The negative lookahead is defence in depth:
      // blanket rows are already excluded by the alwaysApprove pass that runs
      // FIRST, so this only matters if that pass ever fails to recognise a new
      // blanket phrasing — in which case this refuses to treat it as allow-once
      // rather than pressing it.
      approveOnce: /^Yes\b(?!.*\b(?:and don'?t ask|always|all edits|all sessions|this session)\b)/i,
      // "allow all edits during this session" says neither "always" nor "don't ask
      // again"; it is caught by `allow all` and by `during this session`.
      alwaysApprove: /don'?t ask again|always[- ]approve|all sessions|allow all|during this session/i,
      optionPrefix: /^\s*\d+\s*\([●○]\)\s*/,
    },
  },
};

/** A menu that may be answered. */
export interface ApprovalMatch {
  framework: string;
  /** The STATIC registry names that matched, sorted. Never tail text. */
  matchedPatternNames: string[];
  /** Every row of the menu by its meaning, e.g. "1:always 2:once 3:no". Never its words. */
  choices: string;
  /** The single digit of the row that allows this one time. */
  approveKey: string;
  /** hash(framework + sorted matchedPatternNames) — invariant across redraws,
   *  carries NO tail-derived bytes. */
  stableFingerprint: string;
}

// ─── Detector output ─────────────────────────────────────────────────────────────

/** An open menu with a selector in front of an option. */
export interface MenuMatch {
  /** The sorted texts of the numbered option lines (consumed ONLY as hash input). */
  optionLabels: string[];
}

// ─── Pure structural helpers ─────────────────────────────────────────────────────

const NUMBERED_OPTION_RE = /^\s*\d+\.\s/;
/**
 * grok-build's approval menu uses RADIO options, not `N. ` — characterized from a
 * live wedge on 2026-08-15:
 *
 *     1 (●) Yes, and don't ask again for anything (always-approve mode)
 *     2 (○) Yes, proceed
 *     3 (○) No, reject (type to add feedback)
 *     1/3:select │ Tab:next option │ Ctrl+c:cancel │ Esc:scrollback
 *
 * Without this shape every structural test here missed it, and a session stood on it without a line in any log.
 * Deliberately narrow: the radio glyphs make it near-impossible to match ordinary numbered prose, and the
 * other conditions (near the bottom, blocking affordance, not generating) still apply.
 */
const RADIO_OPTION_RE = /^\s*\d+\s*\([●○]\)\s/;
/**
 * antigravity-cli's focused option: an ASCII `>` selector then `N. label`
 * (`> 1. Yes, run command`; probed agy 1.5.21). `>` is not a paneTail lead glyph
 * (it is also agy's input-box prompt), so stripLineLead leaves it in `text`, and
 * without this shape every agy menu was missed. Only `>` IMMEDIATELY
 * followed by `N. ` counts — a bare `>` input line never does.
 */
const ASCII_SELECTOR_OPTION_RE = /^>\s*\d+\.\s/;
/** True for every menu shape — `N. label` (claude-code), `N (●) label` (grok-build), `> N. label` (antigravity-cli). */
function isOptionLine(text: string): boolean {
  return NUMBERED_OPTION_RE.test(text) || RADIO_OPTION_RE.test(text) || ASCII_SELECTOR_OPTION_RE.test(text);
}
/** grok's footer affordance, e.g. `1/3:select` alongside `Esc:scrollback`. */
const AFFORDANCE_RADIO_SELECT_RE = /\b\d+\/\d+:select\b/i;
const AFFORDANCE_ESC_RE = /Esc to cancel/i;
const AFFORDANCE_PROCEED_RE = /Do you want to proceed/i;
/**
 * codex's blocking-menu footer, e.g. the startup update prompt's `Press enter to
 * continue` sitting under `> 1. Update now / 2. Skip / 3. Skip until next version`.
 *
 * A menu whose LAST line is a footer this test does not know is missed, silently.
 */
const AFFORDANCE_PRESS_ENTER_RE = /Press enter to continue/i;
const ANSI_SGR_RE = /\x1b\[[0-9;]*m/g;

function sha256(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

/**
 * True iff the leadGlyphs run contains ANY TUI lead glyph. `leadGlyphs` is the
 * `LEAD_RE` run (ANSI-SGR | whitespace | lead-glyph); strip the ANSI + whitespace
 * and anything remaining must be a lead glyph. (Avoids depending on paneTail's
 * private glyph class.)
 */
function hasAnyLeadGlyph(leadGlyphs: string): boolean {
  return leadGlyphs.replace(ANSI_SGR_RE, '').replace(/\s+/g, '').length > 0;
}

/** A line that is part of a menu's bottom structure (option line OR affordance). */
function isMenuStructureLine(l: PaneTailLine): boolean {
  return (
    // Either menu shape — `N. label` (claude-code) or `N (●) label` (grok-build).
    // This is the THIRD place the option shape is consulted (with the Layer-3
    // scan and the affordance test), and it is why the first cut of the grok fix
    // did not work: I widened two of the three and the detector still declined,
    // because the LAST line of a grok menu is its `1/3:select` footer, which this
    // predicate did not recognise as bottom structure. A shape that must be taught
    // in three places is a shape that gets taught in two.
    isOptionLine(l.text) ||
    AFFORDANCE_ESC_RE.test(l.text) ||
    AFFORDANCE_PROCEED_RE.test(l.text) ||
    AFFORDANCE_RADIO_SELECT_RE.test(l.text) ||
    AFFORDANCE_PRESS_ENTER_RE.test(l.text)
  );
}

function joinedText(tail: PaneTailLine[]): string {
  return tail.map((l) => l.text).join('\n');
}

/** The LAST non-empty line is itself a menu-structure line, so no idle input box stands BELOW the menu. */
function lastLineIsMenuStructure(tail: PaneTailLine[]): boolean {
  const last = tail[tail.length - 1];
  return !!last && isMenuStructureLine(last);
}

function withinBottomWindow(tail: PaneTailLine[], index: number, window: number): boolean {
  return index >= tail.length - window;
}

/** Drop trailing transient status lines (see TRANSIENT_TRAILER_RE), never the whole tail. */
export function stripTransientTrailer(tail: PaneTailLine[]): PaneTailLine[] {
  let end = tail.length;
  while (end > 1 && TRANSIENT_TRAILER_RE.test(tail[end - 1].text)) end--;
  return end === tail.length ? tail : tail.slice(0, end);
}

// ─── Detector ────────────────────────────────────────────────────────────────────

/**
 * Pure: the row that allows this one time, or null. Two or more known sentences on the screen, exactly one such row by
 * its label, at the genuine bottom of a session that is not generating. Anything unclear is null.
 */
export function detectApprovalPrompt(
  tail: PaneTailLine[],
  framework: string,
  isGenerating: boolean,
): ApprovalMatch | null {
  if (isGenerating) return null;
  if (!tail.length) return null;
  const sig = APPROVAL_PROMPT_SIGNATURES[framework];
  if (!sig) return null;

  // (1) ≥2 DISTINCT named prose patterns.
  const joined = joinedText(tail);
  const matched = new Set<string>();
  for (const p of sig.prosePatterns) {
    if (p.pattern.test(joined)) matched.add(p.name);
  }
  if (matched.size < 2) return null;

  // (2) Read every option row, classify it by LABEL, and answer the allow-once row by its DIGIT. Deliberately ignores which row the
  // TUI has selected: on grok the selected row is the machine-wide
  // always-approve grant, so "press the highlighted default" is the one thing
  // that must never happen here.
  let onceIndex = -1;
  let onceDigit = '';
  let sawAlways = false;
  let onceCount = 0;
  const choices: string[] = [];

  for (let i = 0; i < tail.length; i++) {
    const m = sig.intent.optionPrefix.exec(tail[i].text);
    if (!m) continue;
    const digit = /(\d+)/.exec(m[0])?.[1] ?? '';
    const label = tail[i].text.slice(m[0].length);

    // An always/don't-ask-again row is never answerable, and is checked FIRST
    // so a label that satisfies both readings can never be taken as allow-once.
    if (sig.intent.alwaysApprove.test(label)) {
      sawAlways = true;
      choices.push(`${digit}:always`);
      continue;
    }
    const once = sig.intent.approveOnce.test(label);
    choices.push(`${digit}:${once ? 'once' : /^No\b/i.test(label) ? 'no' : 'other'}`);
    if (once) {
      onceCount += 1;
      if (onceIndex < 0) {
        onceIndex = i;
        onceDigit = digit;
      }
    }
  }

  // Fail CLOSED on anything unexpected: no allow-once row, an ambiguous menu
  // with more than one, or a digit we could not read.
  if (onceIndex < 0 || onceCount !== 1 || !/^[1-9]$/.test(onceDigit)) return null;
  // A menu offering allow-once but NO always row is not the shape this
  // signature was characterized against; decline rather than extrapolate.
  if (!sawAlways && sig.intent.answerWithoutAlwaysRow !== true) return null;

  // (3) genuine bottom + not generating (generating handled at the top).
  if (!withinBottomWindow(tail, onceIndex, ANSWER_BOTTOM_WINDOW)) return null;
  if (!lastLineIsMenuStructure(tail)) return null;

  const matchedPatternNames = [...matched].sort();
  const stableFingerprint = sha256(framework + '|' + matchedPatternNames.join(','));
  return { framework, matchedPatternNames, choices: choices.join(' '), approveKey: onceDigit, stableFingerprint };
}

/**
 * Pure detector, on STRUCTURE only: (i) a numbered option line with a selector in front, (ii) a generic blocking
 * affordance (`Esc to cancel` / `Do you want to proceed` / two or more options), (iii) at the genuine bottom,
 * (iv) the session is not generating. So it also sees a menu whose words nobody here has met yet.
 */
export function detectPersistingMenu(
  rawTail: PaneTailLine[],
  isGenerating: boolean,
): MenuMatch | null {
  if (isGenerating) return null;
  if (!rawTail.length) return null;
  const tail = stripTransientTrailer(rawTail);
  const trailerStripped = tail.length !== rawTail.length;

  // The full option set (for the structure key) + the glyph-led subset (the trigger).
  const numberedLines: PaneTailLine[] = [];
  let glyphLedNumberedInWindow = false;
  for (let i = 0; i < tail.length; i++) {
    const l = tail[i];
    if (!isOptionLine(l.text)) continue;
    numberedLines.push(l);
    // The agy `> N.` row carries its selector in `text`, not in leadGlyphs.
    const glyphLed = hasAnyLeadGlyph(l.leadGlyphs) || ASCII_SELECTOR_OPTION_RE.test(l.text);
    if (glyphLed && withinBottomWindow(tail, i, LAYER3_MENU_BOTTOM_WINDOW)) {
      glyphLedNumberedInWindow = true;
    }
  }
  // (i) at least one glyph-led numbered option line near the bottom.
  if (!glyphLedNumberedInWindow) return null;

  // (ii) a generic blocking affordance.
  const joined = joinedText(tail);
  const hasAffordance =
    AFFORDANCE_ESC_RE.test(joined) ||
    AFFORDANCE_PROCEED_RE.test(joined) ||
    // grok-build's footer (`1/3:select`). Added with the radio-option shape so a
    // grok wedge reaches the SAME escalation the claude shapes get.
    AFFORDANCE_RADIO_SELECT_RE.test(joined) ||
    // codex's blocking-menu footer — see AFFORDANCE_PRESS_ENTER_RE.
    AFFORDANCE_PRESS_ENTER_RE.test(joined) ||
    // Two numbered lines alone count only on an UNSTRIPPED tail. Once a trailer was
    // dropped, the bottom is no longer the host's own last line, and a numbered list
    // in a tool result (`⎿  1. …`) above a retry-wait line would read as a menu
    // (second-pass review 2026-10-19, probe A). A real menu under a trailer always
    // carries an affordance line (`Esc to cancel`, a footer), so it is unaffected.
    (!trailerStripped && numberedLines.length >= 2);
  if (!hasAffordance) return null;

  // (iii) genuine bottom.
  if (!lastLineIsMenuStructure(tail)) return null;

  const optionLabels = numberedLines.map((l) => l.text).sort();
  return { optionLabels };
}

// ─── Driver ──────────────────────────────────────────────────────────────────────

/** `permission`: the program asks whether it may go on. `menu`: any other open menu. Never words of the screen. */
export type OpenMenuKind = 'permission' | 'menu';

export type ResolverOutcome =
  /** First seen (one line for each menu). */
  | 'menu-observed'
  /** Still there after `LAYER3_PERSIST_TICKS` looks: the session stands. */
  | 'menu-unanswered-terminal'
  /** Gone from the screen; `stoodSeconds` counts from the first line, also over a server restart. */
  | 'menu-gone'
  /** The session ended while the menu stood. */
  | 'session-ended'
  /** A key was sent for the first time, or again. */
  | 'answered'
  | 'retried'
  /** `MAX_ATTEMPTS` keys did not close it: no more keys. */
  | 'keys-given-up'
  | 'send-failed'
  /** The menu was another one, or gone, right before the key: no key. */
  | 'race-aborted';

export interface ResolverAuditRow {
  ts: number;
  sessionName: string;
  kind: OpenMenuKind;
  fingerprint: string;
  outcome: ResolverOutcome;
  stoodSeconds?: number;
  /** Only on lines about a key. */
  framework?: string;
  matchedPatternNames?: string[];
  keySent?: string;
  /**
   * The choices by meaning, and why this one was taken: with the session and the time, a case can be found again in the
   * conversation and judged anew (operator, 2026-07-26).
   */
  choices?: string;
  reason?: string;
}

interface StartupRow extends Omit<ResolverAuditRow, 'outcome'> {
  outcome: 'key-sent' | 'send-failed';
  step: 'start';
  question: string;
  choice: string;
  keyAttempted: string;
  shown: string;
  after: 'gone' | 'still there' | 'unknown';
}

/** Startup drivers share this private writer, including standalone init and update. */
function appendResolverAudit(file: string, row: StartupRow): void {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const open = () => fs.openSync(file, 'a', 0o600);
    let fd = open();
    try {
      fs.fchmodSync(fd, 0o600);
      if (fs.fstatSync(fd).size > 8 * 1024 * 1024) {
        fs.renameSync(file, `${file}.1`); // already private, even if the old log was created with the default mode
        fs.closeSync(fd);
        fd = -1;
        fd = open();
        fs.fchmodSync(fd, 0o600);
      }
      fs.writeSync(fd, JSON.stringify(row) + '\n');
    } finally {
      if (fd >= 0) fs.closeSync(fd);
    }
  } catch { // @silent-fallback-ok — a local audit failure must never change a key or abort startup
    return;
  }
}

// These labels describe the existing rules. They never decide whether to send a key.
const startup = {
  consent: ['Accept? (any screen with both labels)', 'No, exit / Yes, I accept', 'Yes, I accept', 'Both consent labels appeared in an idle, unconfined pane.', /Yes, I accept|No, exit/],
  owner: ['Resume under another account?', 'Exit / Change login / Copy and continue', 'Copy and continue', 'The copy row names the current login.', /^This session belongs to another account$/i],
  confirm: ['Copy this session?', 'Continue / Go Back', 'Continue', 'The confirmation names the same login and offers Continue and Go Back.', /^Copy this session to /],
  folder: ['Trust this folder?', 'No, exit / Yes, I trust this folder', 'Yes, I trust this folder', 'The trust dialog names the exact confined workspace. Enter requires focus on Yes.', /Is this a project you created or one you trust/],
  browser: ['Enable browser tools?', 'Enable / Keep off', 'Keep off', 'The browser offer has focus on the safe default.', /Claude in Chrome extension detected/],
  directory: ['Trust this directory?', 'Yes, continue / No, quit', 'Yes, continue', 'The directory trust marker appeared. The driver assumes the first choice is focused.', /trust the contents of this directory|Do you trust/i],
  hooks: ['Trust the hooks?', 'Review / Trust all and continue / Continue without', 'Trust all and continue', 'The hook review marker appeared. The driver assumes Review is focused.', /Trust all and continue|Hooks need review|hook is new or changed/i],
} as const;
type StartupQuestion = keyof typeof startup;

const omitted = 'shown text left out';
function shownDialog(id: StartupQuestion, pane: string, workspace?: string): string {
  try {
    const lines = pane.split('\n').map(l => l.trim()).filter(Boolean);
    const marker = startup[id][4];
    // Scrollback may hold a previous exchange. Ambiguous repeated headings are unsafe to quote.
    const at = lines.findIndex(l => marker.test(l));
    if (at < 0) return omitted;
    if (id !== 'hooks' && id !== 'consent' && lines.slice(at + 1).some(l => marker.test(l))) return omitted;
    const selected = [lines[at]];
    if (id === 'consent') {
      const label = /^(?:[❯›>]\s*)?(?:[12][.)]\s*)?(No, exit|Yes, I accept)$/;
      const first = lines[at].match(label);
      const second = lines[at + 1]?.match(label);
      if (!first || !second || first[1] === second[1]) return omitted;
      // The screen above may be private history: keep only the two known warning sentences, or a question that touches the labels.
      const above = lines.slice(Math.max(0, at - 12), at);
      const warning = ['WARNING: Claude Code running in Bypass Permissions mode',
        'By proceeding, you accept all responsibility for actions taken while running in Bypass Permissions mode.'];
      const end = above.lastIndexOf(warning[1]);
      const known = end >= 0 && above.slice(0, end).includes(warning[0])
        && (end === above.length - 1 || (end === above.length - 2 && /^https:\/\/\S+$/.test(above[end + 1])));
      const raw = pane.split('\n').map(l => l.trim());
      const touching = raw[raw.findIndex(l => marker.test(l)) - 1] ?? '';
      if (known) selected.unshift(...warning);
      else if (touching.endsWith('?')) selected.unshift(touching);
      selected.push(lines[at + 1]);
    } else if (id === 'owner' || id === 'confirm') {
      // Both parsers require a footer at the bottom. Do not retain account details or warning prose.
      if (id === 'owner') {
        const logged = lines.findIndex((l, i) => i > at && /^Logged in as /.test(l));
        if (logged < 0) return omitted;
        selected.push(...lines.slice(logged + 1, -1));
      } else selected.push(...lines.slice(-3, -1));
    } else {
      // Keep only the question and adjacent choices. The hook marker may itself be the second option.
      const option = /^(?:[❯›>]\s*)?(?:[1-4][.)]\s+|Yes, |No, |Review hooks|Trust all and continue|Continue without)/i;
      let first = at;
      if (option.test(lines[at])) {
        for (let n = 0; n < 4 && first > 0 && option.test(lines[first - 1]); n++) {
          selected.unshift(lines[--first]);
        }
        if (first > 0 && /\?$/.test(lines[first - 1])) selected.unshift(lines[first - 1]);
      }
      if (id === 'folder' && workspace && lines.includes(workspace)) selected.unshift(workspace);

      const following = lines.slice(at + 1, at + 9);
      if ((id === 'directory' || id === 'hooks') && !option.test(lines[at])) {
        const start = following.findIndex(l => option.test(l));
        if (start < 0) return omitted;
        following.splice(0, start);
      } else if (id === 'folder' || id === 'browser') {
        const start = following.findIndex(l => /^(?:❯\s*)?(?:Yes, |No, )/.test(l));
        if (start < 0) return omitted;
        following.splice(0, start);
      }
      for (const l of following) {
        if (id === 'folder' && l === workspace) continue;
        if (l !== workspace && !option.test(l)) break;
        selected.push(l);
      }
    }
    const raw = selected.join('\n');
    if (selected.length > 7 || /[\x00-\x09\x0b-\x1f\x7f]/.test(raw)) return omitted;
    const clean = scrubForStore(raw, { maxBytes: 768 });
    if (clean.error || clean.truncated || !clean.text || clean.text.length > 768) return omitted;
    const masked = clean.text.replace(/[^\s@]+@[^\s@?]+/g, '<login>');
    if (masked.includes('@')) return omitted;
    if (id !== 'owner' && id !== 'confirm') return masked.length > 768 ? omitted : masked;
    // The login and the optional name, with the spacing the dialog's own parser accepts (accountOwnerDialog.ts).
    const named = masked.replace(/^((?:❯ *)?Copy (?:this session )?to )\S+(?: +\([^()\n]*\))?( and continue|\?)$/gm, '$1<login>$2');
    // A copy line in any other form could still name somebody: then nothing is kept.
    if (named.length > 768 || named.split('\n').some(l => /Copy|\(/.test(l) && !/^(?:❯ *)?Copy (?:this session )?to <login>(?: and continue|\?)$/.test(l))) return omitted;
    return named;
  } catch { // @silent-fallback-ok — retain the decision but no screen text on any cleaning error
    return omitted;
  }
}

/** One per startup exchange. Observe only the driver's own captures. No extra polls or sleeps. */
export class StartupAudit {
  private pending: { id: StartupQuestion; pane: string; key: string; ts: number; sent: boolean }[] = [];

  private rows: StartupRow[] = [];

  constructor(private projectDir: string, private sessionName: string, private workspace?: string) {}

  send<T>(id: StartupQuestion, pane: string, key: string, press: () => T): T {
    const attempt = { id, pane, key, ts: Date.now(), sent: false };
    this.pending.push(attempt);
    const result = press();
    attempt.sent = result !== false;
    return result;
  }

  // Keep disk operations out of the gap between a focus check and its key.
  finish(): void {
    this.observe(null);
    for (const row of this.rows) {
      try {
        appendResolverAudit(path.join(this.projectDir, '.instar', 'logs', 'startup-answers.jsonl'), row);
      } catch { // @silent-fallback-ok — startup proceeds even when the audit destination fails
        continue;
      }
    }
  }

  observe(next: string | null): void {
    if (!this.pending.length) return;
    const pending = this.pending;
    this.pending = [];
    for (const [i, attempt] of pending.entries()) {
      try {
        const { id, key, ts, pane, sent } = attempt;
        const [question, choices, choice, reason, marker] = startup[id];
        const after = !next?.trim() || i !== pending.length - 1 ? 'unknown'
          : next.split('\n').some(l => marker.test(l.trim())) ? 'still there' : 'gone';
        this.rows.push({
          ts, sessionName: this.sessionName, step: 'start', kind: 'menu', fingerprint: sha256(id),
          framework: id === 'directory' || id === 'hooks' ? CODEX_CLI_FRAMEWORK : CLAUDE_CODE_FRAMEWORK,
          question, choices, choice, reason, keySent: sent ? key : undefined, keyAttempted: key,
          outcome: sent ? 'key-sent' : 'send-failed', shown: shownDialog(id, pane, this.workspace), after,
        });
      } catch { // @silent-fallback-ok — observation is best effort, including outside the server
        continue;
      }
    }
  }
}

export interface PermissionPromptResolverDeps {
  /** Send one key to the session's pane. False: it did not go. */
  sendKey: (session: string, key: string) => boolean | Promise<boolean>;
  /** Look again right before a key. Null or a throw: no key. */
  reCaptureTail: (session: string) => Promise<PaneTailLine[] | null>;
  /** Is the session generating right now? (e.g. looksGeneratingNow on the tail.) */
  isGenerating: (rawOrTail: string) => boolean;
  /** Append one log line. Must not throw. */
  appendAudit: (row: ResolverAuditRow) => void;
  /** The end of the log as it was when the server started: a menu that already stood keeps its first time. */
  earlierRows: () => readonly unknown[];
  now: () => number;
  /** The emergency off-switch (absent = false = on). */
  emergencyDisabled: () => boolean;
}

/** For the session's own record. `null`: it no longer stands at a menu. */
export type OpenQuestion = { since: string; kind: OpenMenuKind } | null;

interface OpenMenu {
  fingerprint: string;
  kind: OpenMenuKind;
  since: number;
  seenTicks: number;
  missedTicks: number;
  standing: boolean;
}

/** The menus whose first line has no last line yet, by session. Lines without a kind are from before 2027: they never had a last line. */
function openInLog(rows: readonly unknown[]): Map<string, OpenMenu> {
  const open = new Map<string, OpenMenu>();
  for (const raw of rows) {
    const row = raw as Partial<ResolverAuditRow> | null;
    if (!row || typeof row.sessionName !== 'string' || typeof row.fingerprint !== 'string' || !Number.isFinite(row.ts) || (row.kind !== 'permission' && row.kind !== 'menu')) continue;
    if (row.outcome === 'menu-observed') {
      open.set(row.sessionName, { fingerprint: row.fingerprint, kind: row.kind, since: row.ts!, seenTicks: 0, missedTicks: 0, standing: false });
    } else if (row.outcome === 'menu-unanswered-terminal') {
      const st = open.get(row.sessionName);
      if (st) st.standing = true;
    } else if (row.outcome === 'menu-gone' || row.outcome === 'session-ended') {
      open.delete(row.sessionName);
    }
  }
  return open;
}

function answerable(tail: PaneTailLine[], generating: boolean): ApprovalMatch | null {
  for (const framework of Object.keys(APPROVAL_PROMPT_SIGNATURES)) {
    const match = detectApprovalPrompt(tail, framework, generating);
    if (match) return match;
  }
  return null;
}

export class PermissionPromptAutoResolver {
  /** One open menu for each session at most. */
  private open: Map<string, OpenMenu> | null = null;
  /** Keys sent for the menu that stands now, by session. */
  private readonly keys = new Map<string, { fingerprint: string; sent: number; noted: Set<ResolverOutcome> }>();
  /** Last look, for the GuardRegistry. */
  private lastTickAt = 0;

  constructor(private readonly deps: PermissionPromptResolverDeps) {}

  /**
   * One look at a running session. `tail` null: this look saw no sign of a menu. An unreadable screen is no look.
   * Returns what the session's record should say, null for no open question, or undefined when that is not known to have changed.
   */
  async evaluate(session: string, tail: PaneTailLine[] | null): Promise<OpenQuestion | undefined> {
    const now = this.deps.now();
    this.lastTickAt = now;
    if (this.deps.emergencyDisabled()) return null; // nobody looks, so the record must not claim a question
    const generating = tail !== null && this.deps.isGenerating(joinedText(tail));
    const question = this.watch(session, tail, generating, now);
    const approval = tail && answerable(tail, generating);
    if (approval) await this.answer(session, approval, now);
    else this.keys.delete(session);
    return question;
  }

  private watch(session: string, tail: PaneTailLine[] | null, generating: boolean, now: number): OpenQuestion | undefined {
    const menu = tail && detectPersistingMenu(tail, generating);
    const open = this.menus();
    const known = open.get(session);
    if (!menu) {
      if (!known) return null; // also clears a record whose first line is no longer in the part of the log that was read
      if (++known.missedTicks < GONE_TICKS) return undefined;
      this.close(session, known, 'menu-gone', now);
      return null;
    }
    const fingerprint = sha256(session + '|' + menu.optionLabels.join(','));
    let st = known;
    if (st?.fingerprint !== fingerprint) {
      if (st) this.close(session, st, 'menu-gone', now);
      st = { fingerprint, kind: AFFORDANCE_PROCEED_RE.test(joinedText(tail!)) ? 'permission' : 'menu', since: now, seenTicks: 0, missedTicks: 0, standing: false };
      open.set(session, st);
      this.write({ ts: now, sessionName: session, kind: st.kind, fingerprint, outcome: 'menu-observed' });
    }
    st!.missedTicks = 0;
    if (st!.standing || ++st!.seenTicks < LAYER3_PERSIST_TICKS) return st === known ? undefined : null;
    st!.standing = true;
    this.write({ ts: now, sessionName: session, kind: st!.kind, fingerprint, outcome: 'menu-unanswered-terminal' });
    return { since: new Date(st!.since).toISOString(), kind: st!.kind };
  }

  /** Once a tick: a session that no longer runs has no open menu. Its record keeps the question it ended at. */
  sweep(runningSessions: Set<string>): void {
    const now = this.deps.now();
    this.lastTickAt = now;
    for (const [session, st] of this.menus()) {
      if (!runningSessions.has(session)) this.close(session, st, 'session-ended', now);
    }
    for (const session of this.keys.keys()) if (!runningSessions.has(session)) this.keys.delete(session);
  }

  /** Cheap, no-I/O runtime liveness read for the GuardRegistry (GET /guards). */
  guardStatus(): { enabled: boolean; lastTickAt: number } {
    return { enabled: !this.deps.emergencyDisabled(), lastTickAt: this.lastTickAt };
  }

  /** At most `MAX_ATTEMPTS` keys for one menu, each only if a second look right before it shows the same menu. */
  private async answer(session: string, approval: ApprovalMatch, now: number): Promise<void> {
    let st = this.keys.get(session);
    if (st?.fingerprint !== approval.stableFingerprint) {
      st = { fingerprint: approval.stableFingerprint, sent: 0, noted: new Set() };
      this.keys.set(session, st);
    }
    // What no key did is written once for each menu, not at every look.
    const once = (outcome: ResolverOutcome): void => {
      if (!st!.noted.has(outcome)) line(outcome);
      st!.noted.add(outcome);
    };
    const line = (outcome: ResolverOutcome, keySent?: string): void => this.write({
      ts: now, sessionName: session, kind: 'permission', fingerprint: approval.stableFingerprint, outcome,
      framework: approval.framework, matchedPatternNames: approval.matchedPatternNames, choices: approval.choices,
      ...(keySent ? { keySent, reason: 'the only row that allows this one time and nothing wider' } : {}),
    });
    if (st!.sent >= MAX_ATTEMPTS) {
      once('keys-given-up');
      return;
    }
    const again = await this.deps.reCaptureTail(session).catch(() => null); // @silent-fallback-ok: no second look = no key, and the log says race-aborted
    const same = again && detectApprovalPrompt(again, approval.framework, this.deps.isGenerating(joinedText(again)));
    if (!same || same.stableFingerprint !== approval.stableFingerprint || same.approveKey !== approval.approveKey) {
      once('race-aborted');
      return;
    }
    let ok = false;
    try { ok = await this.deps.sendKey(session, approval.approveKey); } catch { /* @silent-fallback-ok: logged as send-failed below */ }
    if (!ok) return once('send-failed');
    st!.sent += 1;
    line(st!.sent === 1 ? 'answered' : 'retried', approval.approveKey);
  }

  private menus(): Map<string, OpenMenu> {
    return (this.open ??= openInLog(this.deps.earlierRows()));
  }

  private close(session: string, st: OpenMenu, outcome: 'menu-gone' | 'session-ended', now: number): void {
    this.menus().delete(session);
    this.write({ ts: now, sessionName: session, kind: st.kind, fingerprint: st.fingerprint, outcome, stoodSeconds: Math.max(0, Math.round((now - st.since) / 1000)) });
  }

  private write(row: ResolverAuditRow): void {
    try { this.deps.appendAudit(row); } catch { /* @silent-fallback-ok: a log that cannot be written must not stop the monitor loop */ }
  }
}
