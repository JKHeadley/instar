/**
 * Without a UTF-8 locale, tmux prints a control character in `-F` format output
 * as `_` (seen on 3.6a and 3.8). A format that separates fields with a tab
 * therefore never splits on an agent server started without a locale: the
 * dead-job-pane sweep read `name_1` as a name and never saw a dead pane, so
 * leftover job panes were never removed, and its tests failed only in the
 * locale-less screens. This guard keeps every tmux format string in src free of
 * control-character escapes (\t, \n, \r, \x1f, ...); use a printable separator
 * such as a space or `|` and split on that.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(__dirname, '../../src');

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|js|mjs)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) out.push(full);
  }
  return out;
}

/** String literals on one line that contain a tmux format variable `#{...}`. */
const FORMAT_LITERAL = /(['"`])((?:(?!\1)[^\\\n]|\\.)*#\{(?:(?!\1)[^\\\n]|\\.)*)\1/g;
const CONTROL_ESCAPE = /\\(?:t|n|r|v|f|0|x[0-1][0-9a-fA-F]|u00[0-1][0-9a-fA-F])|\t/;

describe('tmux format strings carry no control characters', () => {
  it('no string holding #{...} in src uses a tab or other control-character separator', () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(SRC)) {
      const lines = fs.readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, i) => {
        for (const m of line.matchAll(FORMAT_LITERAL)) {
          if (CONTROL_ESCAPE.test(m[2])) offenders.push(`${path.relative(SRC, file)}:${i + 1}: ${m[0]}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });

  it('the guard catches the original tab-separated format', () => {
    const line = "    const listed = await run(['list-sessions', '-F', '#{session_name}\\t#{pane_dead}']);";
    const hits = [...line.matchAll(FORMAT_LITERAL)].filter((m) => CONTROL_ESCAPE.test(m[2]));
    expect(hits).toHaveLength(1);
  });
});
