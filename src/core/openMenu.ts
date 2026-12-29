/**
 * openMenu: does a menu or question stand open in this pane, so that Enter would answer it?
 *
 * A recovery key is meant for OUR text left unsent in the input box. On a menu the same key chooses the focused
 * row, often "1. Yes": an answer nobody gave. Asked right before every such key. A screen whose layout leaves it
 * open counts as a menu: a key that is not sent costs a wait, a wrong one cannot be taken back.
 */
import { detectPersistingMenu, toPaneTailLines } from '../monitoring/PermissionPromptAutoResolver.js';
import { paneShowsAccountOwnerDialog } from './accountOwnerDialog.js';
import { paneShowsDialogFooter } from './claudeReadinessProbe.js';

/** Claude Code draws its box from the first column and indents a draft, so a line drawn inside a draft is no border. */
const RULE_RE = /^[╭┌╰└]?─{5,}/;

/**
 * The input box is recognised first: a rule, directly below it a `❯` line, and a rule again after the draft. So a
 * draft whose words look like a menu (a numbered list, "press enter to continue") is still sent.
 */
function restsInInputBox(lines: string[], row: number): boolean {
  const rules = lines.map((line) => RULE_RE.test(line));
  const top = rules.lastIndexOf(true, row);
  const bottom = rules.indexOf(true, row + 1);
  return top >= 0 && bottom > 0 && lines[top + 1].includes('❯') && !paneShowsDialogFooter(lines.slice(bottom).join('\n'));
}

export function paneShowsOpenMenu(pane: string): boolean {
  const lines = pane.split('\n');
  const row = lines.map((line) => line.includes('❯')).lastIndexOf(true);
  if (row >= 0) {
    if (restsInInputBox(lines, row)) return false;
    if (/❯\s*\d+[.)]\s/.test(lines[row]) || paneShowsDialogFooter(lines.slice(row).join('\n'))) return true;
  }
  return paneShowsAccountOwnerDialog(pane) || detectPersistingMenu(toPaneTailLines(pane), false) !== null;
}

/**
 * The two menus Enter may still answer. Both only wait or go on, and neither closes by itself. The focused row must be
 * the whole label, word for word, and the menu must be the known one: the limit menu by its title above the
 * row, the resume menu by its other row below (a line of explanation may stand between). Anything else, also a longer
 * label, gets no key. Words as in Claude Code 2.1.358; a version with other words gets no key either.
 */
function isKnownRoutineMenu(pane: string): boolean {
  const lines = pane.split('\n').map((line) => line.replace(/^[\s│]+|[\s│]+$/g, '')).filter(Boolean);
  const row = lines.map((line) => line.startsWith('❯')).lastIndexOf(true);
  if (row < 1) return false;
  if (/^❯ *1[.)] +Resume from summary \(instant, recommended\)$/.test(lines[row])) {
    return lines.slice(row + 1, row + 4).some((line) => /^\d[.)] +Resume full session as-is$/.test(line));
  }
  return /^❯ *1[.)] +Stop and wait for limit to reset$/.test(lines[row]) && lines.slice(Math.max(0, row - 3), row).includes('What do you want to do?');
}

/** An open menu that is not one of the two known ones: no key. */
export function menuForbidsEnter(pane: string): boolean {
  return paneShowsOpenMenu(pane) && !isKnownRoutineMenu(pane);
}

/** Why no key may go to this pane now, or null. A screen that cannot be read is no permission. */
export function keyRefusal(pane: string | null | undefined): 'menu-open' | 'pane-unreadable' | null {
  if (!pane?.trim()) return 'pane-unreadable';
  return menuForbidsEnter(pane) ? 'menu-open' : null;
}

/** Refusals that say nothing about the message itself: nobody counts them, the next look asks again. */
export function isPassingKeyRefusal(reason: string | undefined): boolean {
  return reason === 'injection-in-flight' || reason === 'shutting-down' || reason === 'menu-open' || reason === 'pane-unreadable';
}
