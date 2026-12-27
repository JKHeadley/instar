/**
 * Lines of ORG-INTENT.md with their numbers, and the set of those a parser took. What nobody took is reported to
 * the reader of the file: a rule that is written but passed on to no session must not look as if it were in force.
 */
export interface NumberedLine { n: number; text: string }

export function numbered(text: string): NumberedLine[] {
  return text.split('\n').map((t, i) => ({ n: i + 1, text: t }));
}

/** Takes HTML comments out and keeps the number of every line. */
export function withoutComments(lines: NumberedLine[]): NumberedLine[] {
  const text = lines.map((l) => l.text).join('\n').replace(/<!--[\s\S]*?-->/g, (m) => '\n'.repeat(m.split('\n').length - 1));
  return text.split('\n').map((t, i) => ({ n: lines[i]?.n ?? 0, text: t }));
}

/**
 * Items that start with `- ` or `* `. The lines right below an item belong to it, as in every list of this file format,
 * up to an empty line or the start of something else.
 */
export function listItems(lines: NumberedLine[], taken?: Set<number>): string[] {
  const items: string[] = [];
  let open = false;
  for (const { n, text } of lines) {
    const line = text.trim();
    const item = line.match(/^[-*]\s+(.+)/);
    if (item) { items.push(item[1].trim()); open = true; }
    else if (open && line && !/^(?:#{1,6}\s|>|```|~~~|[-*+]$|\+\s|\d+[.)]\s|\||(?:[-*_]\s*){3,}$)/.test(line)) items[items.length - 1] += ` ${line}`;
    else { open = false; continue; }
    taken?.add(n);
  }
  return items;
}
