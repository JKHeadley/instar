/**
 * Which feedback reports the instar package installed on this machine fixes, and since which version.
 *
 * The only evidence is the release notes inside that package: a note is written into the package when
 * its version is built, so the note for a version belongs to code this package contains. A note counts
 * when it holds the exact line "Fixes report fb-1234abcd-567" on its own. A number that is merely
 * mentioned ("reported as", "fixes items 1 and 2 of") never counts.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareSemver } from './MigratorStepEngine.js';

const VERSION = /^\d+\.\d+\.\d+$/;
const FIX_LINE = /^[ \t]*(?:[-*] )?Fixes report (fb-[0-9a-f]{8}-[0-9a-f]{3})\.?[ \t\r]*$/gm;
/** One by one took 0.3 to 1.0 s for 2,673 notes, 16 together 0.1 s. All together saves a few hundredths more, but opens thousands of files at once. */
const READ_AT_ONCE = 16;

/**
 * Fixes released before the line existed. Each was checked by reading the report beside the release
 * note, and still counts only when the installed note of that version names the report.
 */
const CHECKED_BY_HAND: Record<string, string> = {
  'fb-6a8328a1-e98': '1.3.1950',
  'fb-6b354765-24a': '1.3.1951',
  'fb-135e3043-add': '1.3.1952',
  'fb-962cbcf0-0ae': '1.3.1952',
};

const NOTES_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'upgrades');

/** Report number → the newest installed version whose note declares it fixed. */
export async function readReportFixes(installed: string, notesDir: string = NOTES_DIR): Promise<Map<string, string>> {
  const versions = (await fs.promises.readdir(notesDir))
    .filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3))
    .filter((v) => VERSION.test(v) && compareSemver(v, installed) <= 0)
    .sort(compareSemver);
  const fixes = new Map<string, string>();
  for (let i = 0; i < versions.length; i += READ_AT_ONCE) {
    const batch = versions.slice(i, i + READ_AT_ONCE);
    const notes = await Promise.all(batch.map((v) => fs.promises.readFile(path.join(notesDir, `${v}.md`), 'utf8')));
    notes.forEach((note, n) => {
      const version = batch[n]!;
      for (const [, id] of note.matchAll(FIX_LINE)) fixes.set(id!, version);
      for (const [id, checked] of Object.entries(CHECKED_BY_HAND)) if (checked === version && note.includes(id)) fixes.set(id, version);
    });
  }
  return fixes;
}

let known: { installed: string; fixes: Promise<Map<string, string>> } | null = null;

/** The version that fixed this report, or null. The notes are read once per installed version; a failed read is not kept. */
export async function fixedInVersion(id: string, installed: string): Promise<string | null> {
  if (known?.installed !== installed) known = { installed, fixes: readReportFixes(installed) };
  const mine = known;
  try {
    return (await mine.fixes).get(id) ?? null;
  } catch (err) {
    if (known === mine) known = null;
    throw err;
  }
}
