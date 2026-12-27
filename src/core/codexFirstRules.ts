/**
 * Codex reads only the first 32,768 bytes of AGENTS.md and drops the rest without a word. The updater
 * appends sections at the end, so rules an agent needs in every turn ended up far behind that limit.
 * This one function puts them first. The updater calls it after its appends, and the places that write a
 * new AGENTS.md call it right after the write (PostUpdateMigrator.completeNewCodexFile).
 */
import { afterLeadingBanner } from '../scaffold/agentSpeedDeadlines.js';

export const CODEX_READ_LIMIT_BYTES = 32_768;

/** Written into the file by the identity renderer. Moved, never added. */
const RENDERED = ['## Telegram Relay (MANDATORY)', '## Clear replies (Codex)', '## Multi-step Work Continuation'];

/** Copied from the full instructions when the file lacks them. */
export const CODEX_FIRST_RULES = [
  '## Operator handoff: minimum effort, verified authority',
  '### Outbound Message Gate',
  '## Agent-speed deadlines',
  '### External Operation Safety (Structural Guardrails)',
  '## Worktree Convention',
];

interface Section { from: number; to: number }

/**
 * Lines of the one section under `heading`: up to the next heading of level 1 to 3, also a lower one, or to
 * a line that starts with one of `stops` (the updater appends blocks without a heading). Null when the
 * heading is missing or not unique.
 */
function sectionAt(lines: readonly string[], heading: string, stops: readonly string[]): Section | null {
  const found: Section[] = [];
  let fenced = false;
  let open: Section | null = null;
  lines.forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; return; }
    if (fenced) return;
    if (open && (/^#{1,3} /.test(line) || stops.some(stop => line.startsWith(stop)))) { open.to = i; open = null; }
    if (line.trimEnd() === heading) { open = { from: i, to: lines.length }; found.push(open); }
  });
  return found.length === 1 ? found[0]! : null;
}

/** Text of the section without the blank lines after it. */
function textOf(lines: readonly string[], section: Section): string {
  return lines.slice(section.from, section.to).join('\n').trimEnd();
}

/**
 * Returns `content` (LF line endings) with the needed rules whole inside the part Codex reads. Unchanged
 * when they already are. Whole sections move; no line is reworded or dropped. A section whose heading
 * stands in the file more than once stays where it is.
 */
export function putCodexRulesFirst(content: string, source: string, stops: readonly string[] = []): string {
  const sourceLines = source.split('\n');
  const added = CODEX_FIRST_RULES
    .filter(heading => !content.includes(heading))
    .map(heading => sectionAt(sourceLines, heading, stops))
    .filter((section): section is Section => section !== null)
    .map(section => textOf(sourceLines, section));
  const text = added.length ? `${content.trimEnd()}\n\n${added.join('\n\n')}\n` : content;

  const lines = text.split('\n');
  const sections = [...RENDERED, ...CODEX_FIRST_RULES]
    .map(heading => sectionAt(lines, heading, stops))
    .filter((section): section is Section => section !== null);
  const endByte = (section: Section): number =>
    Buffer.byteLength(lines.slice(0, section.from).concat(textOf(lines, section)).join('\n'));
  if (sections.every(section => endByte(section) <= CODEX_READ_LIMIT_BYTES)) return text;

  const first = sections.map(section => textOf(lines, section)).join('\n\n');
  const moved = new Set(sections.flatMap(s => Array.from({ length: s.to - s.from }, (_, i) => s.from + i)));
  const rest = lines.filter((_, i) => !moved.has(i)).join('\n');
  const at = afterLeadingBanner(rest);
  const before = rest.slice(0, at);
  const gap = before && !before.endsWith('\n') ? '\n\n' : '';
  return `${before}${gap}${first}\n\n${rest.slice(at)}`;
}
