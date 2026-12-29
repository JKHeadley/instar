/**
 * How `main`'s own CI run at GitHub ended, and which test files it names.
 *
 * GitHub runs other Node versions and another system than this machine, so a red there is not yet a
 * red here: from 21 to 23 December 2026 every finished run there was red on tests that pass here.
 * The service therefore only takes the file names from it and lets this machine answer (checkHostMain).
 * Pure: serviceSeams.ts reads, LocalVerifyService.ts decides.
 */
import { changedSinceText, type LineNotice } from './mainRedNotice.js';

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

/** By day a full check of main waits for GitHub's; this machine runs it only after so long without a full answer. */
export const HOST_DAY = Object.freeze({ fromHour: 7, toHour: 23, silentMs: 2 * 60 * 60_000 });
export function isHostDay(now: number): boolean {
  const hour = new Date(now).getHours();
  return hour >= HOST_DAY.fromHour && hour < HOST_DAY.toHour;
}

/** The commit a check of main first waited for GitHub with, and since when: a newer landing takes its place in the line, not its turn. */
export function hostSinceOf(e: { headSha: string; firstQueuedAt: number; hostSince?: { sha: string; at: number } }): { sha: string; at: number } {
  return e.hostSince ?? { sha: e.headSha, at: e.firstQueuedAt };
}

export interface HostMainRun { id: number; sha: string; red: boolean; /** When it ended (ms). */ at?: number }
export interface HostRunFailures { files: string[]; /** What else failed and is not checked here: jobs that name no test file, and what is over the limits. */ rest: string[]; /** Jobs that never began a test (notTested): neither red nor green. */ untested?: string[] }
export type HostRedAnswer = 'passed' | 'failed' | 'inconclusive' | 'unreadable' | 'not-started';

/** The newest run that has an answer, or 'none'. Cancelled and skipped runs have none. `rows`: newest first. */
export function newestHostMainRun(rows: unknown): HostMainRun | 'none' | null {
  if (!Array.isArray(rows)) return null;
  for (const r of rows as Array<{ id?: unknown; sha?: unknown; conclusion?: unknown; at?: unknown } | null>) {
    if (r?.conclusion !== 'success' && r?.conclusion !== 'failure' && r?.conclusion !== 'timed_out') continue;
    if (typeof r.id !== 'number' || typeof r.sha !== 'string' || !/^[0-9a-f]{40}$/.test(r.sha)) return null;
    const at = typeof r.at === 'string' ? Date.parse(r.at) : NaN;
    return { id: r.id, sha: r.sha, red: r.conclusion !== 'success', ...(Number.isFinite(at) ? { at } : {}) };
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

/** The title of the note a test job leaves when the test model's host refused it (tests/setup/real-embedding-model.globalSetup.ts). */
export const MODEL_REFUSED = 'Not tested: test model download refused';

/**
 * Whether a failed job had not begun a test: it left that note, and beside it only GitHub's own about the exit.
 * Any other note keeps the job among the failures.
 */
export function notTested(notes: ReadonlyArray<{ path?: unknown; title?: unknown; message?: unknown }>): boolean {
  return notes.some((n) => n.title === MODEL_REFUSED) && notes.every((n) => n.title === MODEL_REFUSED
    || (n.path === '.github' && !n.title && typeof n.message === 'string' && /^Process completed with exit code \d+\.$/.test(n.message)));
}

/** What the session that runs the line is told. Null: nothing to add, the red-main message of this machine says it. */
export function hostRedNotice(i: { run: HostMainRun; files: readonly string[]; rest: readonly string[]; untested?: readonly string[]; answer: HostRedAnswer; changedSince: readonly string[] | null }): LineNotice | null {
  if (i.answer === 'failed') return null;
  const at = i.run.sha.slice(0, 12);
  const untested = i.untested?.join(', ') ?? '';
  if (untested && !i.files.length && !i.rest.length) {
    return { subject: `Not tested at GitHub on ${at}: test model download refused`, body: `GitHub's run ${i.run.id} of main on commit ${at} did not test ${untested}: the host of the test model refused the download before a test began. That is no green and says nothing about main. Nothing is held.` };
  }
  const what = i.files.length ? i.files.join(', ') : i.rest.length ? `no test file named (failed: ${i.rest.join(', ')})` : 'no test file named';
  const here = i.answer === 'passed' ? 'passes here'
    : i.answer === 'not-started' ? 'not answered here yet'
      : i.answer === 'unreadable' ? 'unreadable' : 'no clear answer here';
  const why = i.answer === 'passed' ? 'The same files pass on the newest main on this machine, so nothing is held. The cause is likely to be something only GitHub has: another Node version, its system or its load.'
    : i.answer === 'not-started' ? `This machine could not begin to check these files within ${HOST_MAIN.startMs / 60_000} minutes. That is no green. Nothing is held yet.`
      : i.answer === 'unreadable' ? 'GitHub names no test file that could be checked here. Nothing is held.'
        : 'The check of these files on this machine gave no clear answer; a file may no longer be on main. That is no green. Nothing is held.';
  const since = i.files.length ? changedSinceText(i.changedSince) : '';
  const rest = i.files.length && i.rest.length ? ` Failed there too and not checked here: ${i.rest.join(', ')}.` : '';
  const none = untested ? ` Not tested there, because the host of the test model refused the download: ${untested}.` : '';
  return { subject: `Main is red at GitHub on ${at}, ${here}: ${what}`, body: `GitHub's run ${i.run.id} of main is red on commit ${at}: ${what}. ${why}${since}${rest}${none}` };
}

/** One answer and set, however many commits show it. */
export const hostRedKey = (answer: HostRedAnswer, files: readonly string[], rest: readonly string[], untested: readonly string[] = []): string =>
  [answer, ...files, ...rest, ...untested.map((job) => `not tested: ${job}`)].join('|');
