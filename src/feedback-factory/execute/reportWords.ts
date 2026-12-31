/**
 * The last look before a fix made from somebody's report becomes public: does the change say anything the report says?
 *
 * Its owner agreed that a fix may be public, not the words of the report. Two signs are looked for in what the change
 * adds (new lines and new file names): six words in a row that stand in the report, and any single word of the report
 * that occurs nowhere in our own code, such as a name, a path or a number, alone or inside a longer name. Either one stops the publication. The answer
 * says only which sign it was, never the words.
 */
import type { ChangeEntry } from './changeSet.js';

const RUN = 6;
const wordsOf = (text: string): string[] => text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? [];
/** The parts of names joined with a capital or an underscore. */
const partsOf = (text: string): string[] => wordsOf(text.normalize('NFKC').replace(/(?<=[\p{Ll}\p{N}])(?=\p{Lu})|_/gu, ' '));

export type RepeatedSign = 'six-words-in-a-row' | 'a-word-not-in-our-code' | 'unreadable-file';

export async function repeatsReport(report: { title: string; text: string }, entries: readonly ChangeEntry[], readBase: (relPath: string) => Buffer | null,
  anyAbsent: (words: string[]) => Promise<boolean>): Promise<RepeatedSign | null> {
  const parts = [wordsOf(report.title), wordsOf(report.text)];
  const runs = new Set<string>();
  for (const words of parts) for (let i = 0; i + RUN <= words.length; i++) runs.add(words.slice(i, i + RUN).join(' '));
  const said = [...new Set([...parts.flat(), ...partsOf(report.title), ...partsOf(report.text)])].filter((word) => word.length > 2);
  const shared = new Set<string>();
  for (const entry of entries) {
    if (entry.kind === 'deleted') continue;
    if (!entry.bytes || entry.bytes.includes(0)) return 'unreadable-file';
    const before = entry.kind === 'modified' ? readBase(entry.path) : null;
    const old = new Set(before?.toString('utf8').split('\n') ?? []);
    const added = entry.bytes.toString('utf8').split('\n').filter((line) => !old.has(line));
    const words = wordsOf(`${before ? '' : entry.path}\n${added.join('\n')}`);
    for (let i = 0; i + RUN <= words.length; i++) if (runs.has(words.slice(i, i + RUN).join(' '))) return 'six-words-in-a-row';
    // Also inside a longer name: quillfeatherLamp says it as plainly as the word alone.
    const text = words.join(' ');
    for (const word of said) if (text.includes(word)) shared.add(word);
  }
  return shared.size > 0 && await anyAbsent([...shared]) ? 'a-word-not-in-our-code' : null;
}
