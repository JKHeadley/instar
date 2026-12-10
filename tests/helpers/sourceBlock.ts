// Read a piece of source by its braces, not by a character count.
//
// Tests that check production wiring used to take `src.slice(at, at + 1500)` after a marker. Any edit that
// adds lines before the asserted text pushed it out of that window, so a correct change failed the full run
// (planned-restart-keeps-lead-boot-path, 9 Dec 2026: two runs, 86 worker-minutes). These read to a brace instead.

/** Index just past the brace that ends the scan, or src.length. Skips strings, template literals and comments. */
function scan(src: string, from: number, stopWhenClosed: boolean): number {
  let depth = 0;
  let opened = false;
  for (let i = from; i < src.length; i++) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { const nl = src.indexOf('\n', i); if (nl < 0) return src.length; i = nl; continue; }
    if (c === '/' && src[i + 1] === '*') { const end = src.indexOf('*/', i + 2); if (end < 0) return src.length; i = end + 1; continue; }
    if (c === '"' || c === "'" || c === '`') {
      for (i++; i < src.length && src[i] !== c; i++) if (src[i] === '\\') i++;
      continue;
    }
    if (c === '{') { depth++; opened = true; continue; }
    if (c === '}') {
      depth--;
      if (depth < 0) return i + 1; // closed the block the marker sits in
      if (depth === 0 && opened && stopWhenClosed) return i + 1;
    }
  }
  return src.length;
}

function start(src: string, marker: string): number {
  const at = src.indexOf(marker);
  if (at < 0) throw new Error(`marker not found: ${marker}`);
  return at;
}

/** From the marker to the end of the first brace block that opens at or after it (a function body, an object, an if). */
export function blockFrom(src: string, marker: string): string {
  const at = start(src, marker);
  return src.slice(at, scan(src, at, true));
}

/** From the marker to the end of the block that contains it (the rest of the enclosing function or branch). */
export function restOfBlock(src: string, marker: string): string {
  const at = start(src, marker);
  return src.slice(at, scan(src, at, false));
}
