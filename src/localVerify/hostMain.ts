/**
 * How `main`'s own CI run at GitHub ended, and which test files it names.
 *
 * GitHub runs other Node versions and another system than this machine, so a red there is not yet a
 * red here: from 21 to 23 December 2026 every finished run there was red on tests that pass here.
 * The service therefore only takes the file names from it and lets this machine answer (checkHostMain).
 * Pure: serviceSeams.ts reads, LocalVerifyService.ts decides.
 */
import type { LineNotice } from './mainRedNotice.js';

export const HOST_MAIN = Object.freeze({
  /** The long tests of main. A green ci.yml there says nothing about tests. */
  workflow: 'main-tests.yml',
  everyMs: 5 * 60_000,
  /** This machine's answer has not even begun after this long: said once, never read as green. */
  startMs: 15 * 60_000,
  /** So many unreadable answers in a row are said. */
  unreadable: 3,
  /** A red that stays is told again after this long. */
  againMs: 24 * 60 * 60_000,
  maxFiles: 30,
  maxJobs: 20,
});

export interface HostMainRun { id: number; sha: string; red: boolean }
export interface HostRunFailures { files: string[]; /** What else failed and is not checked here: jobs that name no test file, and what is over the limits. */ rest: string[] }
export type HostRedAnswer = 'passed' | 'failed' | 'inconclusive' | 'unreadable' | 'not-started';

/** The newest run that has an answer, or 'none'. Cancelled and skipped runs have none. `rows`: newest first. */
export function newestHostMainRun(rows: unknown): HostMainRun | 'none' | null {
  if (!Array.isArray(rows)) return null;
  for (const r of rows as Array<{ id?: unknown; sha?: unknown; conclusion?: unknown } | null>) {
    if (r?.conclusion !== 'success' && r?.conclusion !== 'failure' && r?.conclusion !== 'timed_out') continue;
    if (typeof r.id !== 'number' || typeof r.sha !== 'string' || !/^[0-9a-f]{40}$/.test(r.sha)) return null;
    return { id: r.id, sha: r.sha, red: r.conclusion !== 'success' };
  }
  return 'none';
}

/** Job names carry a Node version and a part number that change; the beginning does not. */
export const isTestJob = (name: string): boolean => /^(?:Unit|Integration|E2E) Tests\b/.test(name);

/** The test file a failure note is about: its title begins with it; its path may be the source line that threw. */
export function testFileOf(note: { path?: unknown; title?: unknown }): string | null {
  for (const text of [note.title, note.path]) {
    const m = typeof text === 'string' ? /^(tests\/[\w./-]+\.test\.ts)(?: > |$)/.exec(text) : null;
    if (m && !m[1].includes('..')) return m[1];
  }
  return null;
}

/** What the session that runs the line is told. Null: nothing to add, the red-main message of this machine says it. */
export function hostRedNotice(i: { run: HostMainRun; files: readonly string[]; rest: readonly string[]; answer: HostRedAnswer; changedSince: readonly string[] | null }): LineNotice | null {
  if (i.answer === 'failed') return null;
  const at = i.run.sha.slice(0, 12);
  const what = i.files.length ? i.files.join(', ') : i.rest.length ? `no test file named (failed: ${i.rest.join(', ')})` : 'no test file named';
  const here = i.answer === 'passed' ? 'passes here'
    : i.answer === 'not-started' ? 'not answered here yet'
      : i.answer === 'unreadable' ? 'unreadable' : 'no clear answer here';
  const why = i.answer === 'passed' ? 'The same files pass on the newest main on this machine, so nothing is held. The cause is likely to be something only GitHub has: another Node version, its system or its load.'
    : i.answer === 'not-started' ? `This machine could not begin to check these files within ${HOST_MAIN.startMs / 60_000} minutes. That is no green. Nothing is held yet.`
      : i.answer === 'unreadable' ? 'GitHub names no test file that could be checked here. Nothing is held.'
        : 'The check of these files on this machine gave no clear answer; a file may no longer be on main. That is no green. Nothing is held.';
  const since = !i.files.length ? '' : i.changedSince === null ? ' Whether these files changed on main since that commit could not be read.'
    : i.changedSince.length ? ` Changed on main since that commit: ${i.changedSince.join(', ')}.` : '';
  const rest = i.files.length && i.rest.length ? ` Failed there too and not checked here: ${i.rest.join(', ')}.` : '';
  return { subject: `Main is red at GitHub on ${at}, ${here}: ${what}`, body: `GitHub's run ${i.run.id} of main is red on commit ${at}: ${what}. ${why}${since}${rest}` };
}

/** One answer and set, however many commits show it. */
export const hostRedKey = (answer: HostRedAnswer, files: readonly string[], rest: readonly string[]): string => [answer, ...files, ...rest].join('|');
