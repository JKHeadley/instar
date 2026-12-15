/**
 * Readiness classification for a framework TUI pane tail.
 *
 * WHY THIS EXISTS AS ITS OWN MODULE
 * ---------------------------------
 * On 2026-07-26 a user's message was injected into a freshly-spawned Claude Code
 * pane 15 seconds before that pane could accept input. The paste was swallowed by
 * the TUI still painting itself, and the delivery was logged as a SUCCESS
 * (`Injected initial message into "…" (915 chars, after stabilization delay)`).
 * The message reached the agent only because an unrelated start-hook backstop
 * re-read recent history.
 *
 * The cause was the readiness probe, not the injector. It accepted a bare
 * slash-command mention anywhere in the captured tail:
 *
 *     if (/\/(effort|model|fast)/.test(tail)) return true;
 *
 * Claude Code's startup banner advertises slash commands IN PROSE — the pane that
 * fooled it carried "…Run /model and select Fable to use it." So the probe matched
 * a promotional line and declared a still-booting pane ready. A string matcher
 * fooled by its own subject: the banner that proves the app is NOT yet accepting
 * input was read as proof that it is.
 *
 * THOSE CLAUSES ARE DELETED, NOT TUNED. The first fix attempt kept them and
 * required "status-bar shape" (line-start, or directly after an interpunct).
 * Second-pass review falsified that:
 *   - The banner uses the same shape. `⚠ CLAUDE.md is over the … limit · /memory
 *     to free up context` and `+1 more · /status` are BANNER lines in interpunct
 *     shape. The only thing separating them from a status bar was that `memory`
 *     and `status` fall outside the three-word set — i.e. still vocabulary, and a
 *     plausible `· /model to opt in` promo line matched outright.
 *   - The line-start branch reinstated the Anthropic-copy dependency it claimed to
 *     remove: at a fixed pane width an edit shifting the wrap by ~14 characters
 *     puts `/model` at column 0 and the original defect returns.
 * A signal that cannot separate an ADVERT for a command from a STATUS BAR showing
 * one carries no information about readiness. Widening the genuinely structural
 * markers below costs nothing and covers the same panes.
 *
 * WHY THE ANSWER IS NOT A BOOLEAN
 * -------------------------------
 * There are three consumers and they want OPPOSITE responses to the two ways a
 * pane can fail to be ready:
 *   - the spawn/inject path — must not type into a pane that is still painting,
 *     and must not type into a MENU (see below);
 *   - `waitForClaudeReadyWithRetry` — waits, then falls back;
 *   - the Slack stuck-session path (`server.ts`) — calls this on an ALREADY-LIVE
 *     session and KILLS it when the answer is not-ready.
 * A bare `false` tells that third caller "kill this" for a pane that is merely
 * mid-boot or politely waiting on a question. So the probe reports WHICH state it
 * saw and each caller applies its own policy. `isReadyPromptTail` is retained as
 * the boolean façade for callers that genuinely only want "can I type now".
 *
 * THE MENU CASE (found by the operator, 2026-07-26)
 * -------------------------------------------------
 * Claude Code paints the SAME `❯` glyph on a menu's focused option as it uses for
 * the input box (`PermissionPromptAutoResolver.SELECTOR_GLYPH`). So a session
 * sitting on a startup question read as READY. This is strictly worse than the
 * banner case: text typed at a banner is lost, but text typed at a menu is not —
 * Enter SELECTS AN OPTION, so an arriving message can answer a permission question
 * on the operator's behalf. A menu is therefore classified as its own state, never
 * as ready, no matter which glyphs it carries.
 *
 * Kept pure (text in, verdict out) so it is testable without tmux, and so the
 * regression fixtures are the literal pane text that caused each finding.
 *
 * RULE 3.1 RATIONALE (state-detection; registry:
 * `specs/provider-portability/06-state-detector-registry.md`)
 * ------------------------------------------------------------------------------
 * - **Criticality:** silent-corruption-if-wrong — the worst class, demonstrated
 *   twice. A false `ready` on a painting pane loses a user message AND writes a
 *   success line for it; a false `ready` on a menu is worse still, because Enter
 *   SELECTS an option, so an arriving message can answer a permission question on
 *   the operator's behalf.
 * - **Frequency:** per-spawn and per-inject, plus per-stuck-check on the Slack
 *   path.
 * - **Stability:** UNSTABLE. Claude Code's TUI is a private surface. This is not a
 *   theoretical rating — the 2026-07-26 incident WAS an upstream copy change (a
 *   Fable-5 promo line) turning a passing detector into a failing one, and the
 *   menu case is an upstream glyph reuse.
 * - **Fallback:** partial and asymmetric. The spawn path has an extended wait and
 *   a blind-inject-if-alive fallback; the loss on 2026-07-26 was caught only by
 *   the start hook's unanswered-message backstop, which is an unrelated path and
 *   cannot be relied on as this detector's safety net. The Slack path's not-ready
 *   branch is DESTRUCTIVE (kill + respawn), so a wrong answer there costs a live
 *   session, not a delay.
 * - **→ Verdict: deterministic + canary REQUIRED.** This module ships the
 *   deterministic half plus regression fixtures carrying the literal pane text of
 *   both known failures. It does NOT ship a canary, so it detects the two shapes
 *   that already bit us and not the next drift. Canary tracked as CMT-1044.
 *   <!-- tracked: CMT-1044 -->
 */

import { paneShowsAccountOwnerDialog } from './accountOwnerDialog.js';

/**
 * What a captured pane tail shows.
 *
 * - `ready`        — an input surface is drawn and accepting input.
 * - `menu`         — a numbered selection menu is focused. NOT ready, and NOT a
 *                    stuck session: something is waiting on an answer. A caller
 *                    that kills on not-ready must not kill on this.
 * - `not-ready`    — no input surface found (typically still painting).
 */
export type PaneReadiness = 'ready' | 'menu' | 'not-ready';

/**
 * Status-bar / footer strings that only exist once the TUI has finished starting.
 *
 * Sourced from the probes already trusted for this elsewhere in the tree
 * (`SessionReaper`, the interactive-pool adapter config) rather than invented
 * here, so the readiness question gets one vocabulary instead of four. Verified
 * absent from the boot banner. `bypass permissions` alone covered only ONE of
 * Claude Code's permission-mode footers — a session in auto-accept mode shows
 * none of it — which is why the `❯`-is-always-present assumption was load-bearing
 * before and is not now.
 */
const AT_PROMPT_FOOTERS = [
  'bypass permissions',
  '? for shortcuts',
  'shift+tab to cycle',
  'auto-accept edits',
];

/**
 * A menu option line: an optional glyph run, then `N.` or `N)` and a label.
 * Matches the shape Claude Code uses for approval / consent / trust prompts.
 */
const MENU_OPTION_RE = /^[^\w\n]{0,4}\s*\d+[.)]\s+\S/;

/** The selector cursor Claude Code paints on the focused option — and on nothing else. */
const SELECTOR_GLYPH = '❯';

/**
 * Codex's selector cursor. Codex paints `›` where Claude Code paints `❯` — on the
 * input box AND on a menu's focused option, the same glyph reuse.
 */
const CODEX_SELECTOR_GLYPH = '›';

/**
 * Every glyph that can mark a focused option. The menu test and the ready test MUST
 * consult the SAME set, or a framework whose glyph only one of them knows falls
 * through the menu branch into the ready branch.
 *
 * THE 2026-08-22 CODEX INCIDENT (why this is a set and not a constant)
 * --------------------------------------------------------------------
 * `tailShowsMenu` opened with `!tail.includes(SELECTOR_GLYPH) → false`, i.e. ❯ only,
 * while `classifyPaneReadiness`'s ready branch already accepted `❯ || ›`. So codex
 * 0.147's blocking startup menu —
 *
 *     ✨ Update available! 0.147.0 -> 0.149.0
 *     › 1. Update now (runs `npm install -g @openai/codex`)
 *       2. Skip
 *       3. Skip until next version
 *     Press enter to continue
 *
 * — never reached the menu branch (no ❯) and was classified READY by the very next
 * line (it has a ›). The spawn path then injected the user's first message plus
 * Enter into a focused menu whose default option is `Update now`, codex shelled out
 * to `npm install -g @openai/codex` and EXITED, and the pane died ~18s after spawn.
 * Verified end-to-end: the injected Enter really did upgrade the local codex
 * 0.147.0 → 0.149.0.
 *
 * That is the exact failure this module's header says is the worst class — "text
 * typed at a menu is not lost, Enter SELECTS AN OPTION" — and the header already
 * states the invariant that was violated: a menu is classified as its own state
 * "no matter which glyphs it carries". It carried a glyph only half the module
 * knew. Adding a framework's glyph to the ready test without adding it to the menu
 * test is the shape of this bug; the shared set is what makes that impossible.
 *
 * NOT extended to `PermissionPromptAutoResolver`'s selector, deliberately. That one
 * gates an ACTUATION (it presses Enter). On this menu the focused option is the
 * irreversible one, so pressing Enter is the defect, not the fix — the same reason
 * the resolver answers grok with a digit rather than Enter.
 */
const SELECTOR_GLYPHS = [SELECTOR_GLYPH, CODEX_SELECTOR_GLYPH] as const;

/** True when the text carries any framework's focused-option selector cursor. */
function hasSelectorGlyph(text: string): boolean {
  return SELECTOR_GLYPHS.some(g => text.includes(g));
}

/**
 * True when the tail shows a FOCUSED selection menu.
 *
 * Requires the selector glyph to sit ON a numbered option line, AND at least two
 * numbered option lines overall. Both halves are load-bearing:
 *
 *   - "glyph on the option line" separates a menu from the input box. The box
 *     renders `❯` alone on its own line; a menu renders `❯ 1. Yes`. Testing only
 *     "the tail contains ❯ somewhere" would classify ordinary assistant output
 *     that happens to list `1.` and `2.` above the prompt as a menu, stalling a
 *     genuinely ready session — an over-block on the inject path.
 *   - "at least two options" separates a menu from a single numbered line of
 *     ordinary output.
 *
 * This mirrors `PermissionPromptAutoResolver`'s requirement (a line whose lead
 * glyphs contain ❯ whose text is `N.` + a label) rather than inventing a second,
 * divergent notion of what a menu looks like.
 */
export function tailShowsMenu(tail: string): boolean {
  if (!tail || !hasSelectorGlyph(tail)) return false;
  let options = 0;
  let glyphOnOption = false;
  for (const line of tail.split('\n')) {
    if (!MENU_OPTION_RE.test(line)) continue;
    options++;
    if (hasSelectorGlyph(line)) glyphOnOption = true;
  }
  return glyphOnOption && options >= 2;
}

/**
 * Classify a captured pane tail.
 *
 * `tail` is the joined last-N non-blank lines of a `capture-pane` read. Never pass
 * the whole scrollback: a banner that has scrolled far above the prompt is not
 * evidence either way, and older content only adds false-positive surface.
 */
export function classifyPaneReadiness(tail: string): PaneReadiness {
  if (!tail) return 'not-ready';

  // A menu is checked FIRST and wins over every positive marker below, because it
  // carries the same `❯` the input box does. Typing here selects an option.
  if (tailShowsMenu(tail)) return 'menu';

  // Claude Code's "This session belongs to another account" dialog (resume under a
  // different login) is a menu with UNNUMBERED rows, so tailShowsMenu does not see it,
  // and its focused row's `❯` read as the input box: the first message's Enter selected
  // the default "Exit Claude Code". See accountOwnerDialog.ts.
  if (paneShowsAccountOwnerDialog(tail)) return 'menu';

  // The framework prompt character. Codex uses ›; keeping this probe Claude-only
  // previously delayed continuation bootstraps to the full timeout. Reads the SAME
  // glyph set the menu test above uses — see SELECTOR_GLYPHS for why that matters.
  if (hasSelectorGlyph(tail)) return 'ready';

  // Footer/status-bar strings that only render once the TUI is up.
  if (AT_PROMPT_FOOTERS.some(marker => tail.includes(marker))) return 'ready';

  return 'not-ready';
}

/**
 * Independent evidence that a ready-looking tail is the input prompt and not the focused
 * row of a dialog. `classifyPaneReadiness` accepts a selector glyph anywhere, so an
 * unrecognised, footerless dialog whose focused row reads "❯ Quit" also reads as ready;
 * typing a first message there would press Enter on "Quit". Accepted evidence:
 *   - a glyph line with nothing typed after the glyph (the bare prompt or an empty box);
 *   - a Claude Code prompt footer (bypass permissions, ? for shortcuts, shift+tab to cycle,
 *     auto-accept edits);
 *   - a glyph line followed by a Codex status line (a line carrying " · ").
 * Used only to hold a first message, never to press a key.
 */
const BARE_PROMPT_LINE_RE = /^[\s│|]*[❯›>][\s│|]*$/;
export function tailHasPromptEvidence(tail: string): boolean {
  if (!tail) return false;
  if (AT_PROMPT_FOOTERS.some(marker => tail.includes(marker))) return true;
  const lines = tail.split('\n').filter(l => l.trim());
  for (let i = 0; i < lines.length; i++) {
    if (BARE_PROMPT_LINE_RE.test(lines[i])) return true;
    if (hasSelectorGlyph(lines[i]) && lines.slice(i + 1).some(l => l.includes(' · '))) return true;
  }
  return false;
}

/**
 * Positive evidence, after a paste, that the input box holds the message and the next
 * Enter submits it: a prompt line carrying a paste placeholder ("[Pasted text #1 +3
 * lines]", "[Pasted Content ...]") or the start of the message itself, a Claude Code
 * prompt footer, or a Codex status line below a glyph line. A menu never counts. Used
 * only to hold an Enter, never to press one.
 */
export function tailShowsComposerWithText(tail: string, message: string): boolean {
  if (!tail || tailShowsMenu(tail)) return false;
  if (tailHasPromptEvidence(tail)) return true;
  const firstLine = (message.split('\n').find(l => l.trim()) ?? '').trim().slice(0, 24);
  return tail.split('\n').some(line => hasSelectorGlyph(line)
    && (/\[Pasted (text|content)\b/i.test(line) || (firstLine.length >= 8 && line.includes(firstLine))));
}

/**
 * True when a pane shows the footer of a choice screen of any kind, recognised or not:
 * "Enter to confirm", "Esc to cancel", "Press enter to continue", "to select" or "to
 * navigate" hints. Used only to REFUSE typing (never to press a key), so a false positive
 * costs a held message, never an answered dialog.
 */
const DIALOG_FOOTER_RE = /\benter to confirm\b|\besc to (cancel|go back|exit)\b|\bpress enter to continue\b|\bto (select|navigate)\b.*\benter\b|\benter to (select|choose)\b/i;
export function paneShowsDialogFooter(text: string): boolean {
  if (!text) return false;
  const tail = text.split('\n').filter(l => l.trim()).slice(-8);
  return tail.some(l => DIALOG_FOOTER_RE.test(l));
}

/**
 * Boolean façade: can text be typed into this pane right now?
 *
 * A menu answers `false` — correct for every caller that is about to type. A
 * caller whose not-ready branch is DESTRUCTIVE (kill/respawn) must use
 * `classifyPaneReadiness` instead and leave a `menu` pane alone.
 */
export function isReadyPromptTail(tail: string): boolean {
  return classifyPaneReadiness(tail) === 'ready';
}
