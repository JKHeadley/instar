/**
 * Is a pasted message sitting unsubmitted in Claude Code's input box?
 *
 * Claude Code shows a bracketed paste in its input box as a placeholder, `[Pasted text #1]`, or,
 * for a paste of several lines, `[Pasted text #1 +22 lines]` (its own pattern is
 * `Pasted text #\d+(?: \+\d+ lines)?`). When the Enter sent after the paste is swallowed, that
 * placeholder stays in the input box and the message is never submitted.
 *
 * Only the LIVE input counts. A submitted pasted message can still show its placeholder in the
 * history above the prompt, so a match anywhere in the pane would press Enter into an empty
 * prompt. The live input is the last line that starts (after spaces and box borders) with the
 * prompt character `❯`, plus the lines below it up to the next rule or blank line (a multi-line
 * draft wraps inside the box).
 */
export const PASTE_PLACEHOLDER = /\[Pasted text #\d+(?: \+\d+ lines)?\]/;

export function pasteStuckAtLivePrompt(pane: string | null | undefined): boolean {
  if (!pane) return false;
  const lines = pane.split('\n');
  const strip = (line: string): string => line.replace(/^[\s│┃║|]+/, '');
  let live = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (strip(lines[i]).startsWith('❯')) { live = i; break; }
  }
  if (live < 0) return false;
  for (let i = live; i < lines.length; i++) {
    const text = strip(lines[i]);
    if (i > live && (text === '' || text.startsWith('─'))) break;
    if (PASTE_PLACEHOLDER.test(text)) return true;
  }
  return false;
}
