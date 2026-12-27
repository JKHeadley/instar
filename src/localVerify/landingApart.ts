/**
 * When a landing on main leaves a pull request's run alone.
 *
 * A run whose base moved is stopped (or its finished green refused) because main now holds content
 * the run never saw. A landing leaves the run alone when the two change no common file and neither
 * changes shared ground: files that decide how every test runs. Anything unreadable, or a list
 * GitHub may have cut short, is not apart: the run stops as before.
 *
 * This is not a proof that the two work together. Two changes in separate files can still break
 * each other, so only so many such combinations (openSurvivorsMax) may be on main before a complete
 * later pass has tested them.
 *
 * Pure. Never throws.
 */

import { matchesAny, normalizePath } from './glob.js';
import { HARNESS_GLOBS } from './harnessClassifier.js';

/**
 * How many survivors may be on main that no complete run has tested together with main yet:
 * `monitoring.localVerify.openSurvivorsMax`, a whole number from 1 to 5. Anything else is 1.
 */
export const openSurvivorsMax = (value: unknown): number =>
  (Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 5 ? value as number : 1);

/** When main itself is run to prove a landing no complete run has seen yet: this long after it, and this long when only a waiting change is in the way. The second is also how long that run waits for the preferred machine. */
export const APART_PROOF = Object.freeze({ afterMs: 10 * 60_000, pastWaitingMs: 20 * 60_000 });

/**
 * The verifier's own harness list, plus dependencies, scripts, workflows and test support files. Without
 * src/localVerify: a run is carried out by the INSTALLED verifier, and no vitest config or setup file
 * loads the checkout's copy. There it is ordinary source, read by its own tests.
 */
export const SHARED_GROUND: readonly string[] = Object.freeze([
  ...HARNESS_GLOBS.filter((g) => g !== 'src/localVerify/**'),
  '**/package.json',
  '**/package-lock.json',
  'pnpm-lock.yaml',
  'scripts/**',
  '.github/**',
  '.husky/**',
]);

/**
 * Files many changes add to. One change that touches such a kind leaves another's run alone; two that
 * touch the same kind do not, also in different files. Notes a change brings as its own file
 * (src/data/awareness, upgrades/next) are ordinary files.
 */
const GATHERING_KINDS: readonly (readonly string[])[] = [
  ['src/core/PostUpdateMigrator.ts', 'src/scaffold/**', 'src/templates/**'],
  ['CHANGELOG.md', 'upgrades/NEXT.md'],
  ['docs/*.json', 'docs/STANDARDS-REGISTRY.md', 'src/data/**'],
];
const gathers = (p: string, kind: readonly string[]): boolean => matchesAny(p, kind) && !p.startsWith('src/data/awareness/');

/** Under tests/, only a test file belongs to one change; a helper, fixture or setup file serves many. */
const isShared = (p: string): boolean => matchesAny(p, SHARED_GROUND) || (p.startsWith('tests/') && !p.endsWith('.test.ts'));

/** `own`: the pull request's paths. `landing`: one main commit's paths. A renamed file counts under both names. Null = unreadable. */
export function landingLeavesRunAlone(own: readonly string[] | null | undefined, landing: readonly string[] | null | undefined): boolean {
  if (!own || !landing || own.length === 0 || landing.length === 0) return false;
  const mine = new Set(own.map(normalizePath));
  const theirs = landing.map(normalizePath);
  if (theirs.some((p) => mine.has(p) || isShared(p)) || [...mine].some(isShared)) return false;
  return !GATHERING_KINDS.some((kind) => theirs.some((p) => gathers(p, kind)) && [...mine].some((p) => gathers(p, kind)));
}

/** Kept on our own Macs by its place: the verifier itself, shell scripts, hook and script templates, macOS service files. */
const HOME_PATHS: readonly string[] = ['src/localVerify/**', 'src/templates/**', '**/*.sh', '**/*.plist'];
/** In a changed place of a source: a branch or a command for macOS, or a script that starts here. */
const MAC_PLACE = /darwin|process\.platform|\bplatform\(\)|launchctl|osascript|plutil|sysctl|\/bin\/zsh|\bsetopt\b|#!\/(?:usr\/)?bin\//;
/** The same for a line of a shell script that a source writes out; its first line may stand far away. */
const SHELL_LINE = /^[-+]?\s*(?:fi|esac|done|then|(?:el)?if \[.*|for \w+ in .*; do)\s*;?\s*$|\\\$[({]|^[-+]?\s*set -[a-z]/m;
/** A test that starts a shell or a shell script. */
const STARTS_A_SHELL = /['"`](?:\/bin\/|\/usr\/bin\/env )?(?:ba|z)?sh['"` ]|\.sh\b/;
/** So many lines around a change belong to its place, before and after it, in the old file and in the new one. */
export const PLACE_LINES = 60;

/**
 * Whether a change may be tested on borrowed Linux machines. Those would run only its Linux branch, with another
 * bash and other command line tools, and could call a fault green that only a Mac shows. `read` gives, for a test, the
 * whole file as it stands in the tested change; for a source its difference with PLACE_LINES around it, removed lines
 * included, so that a removed Mac branch counts too. '' = a removed test; null = unreadable: the change stays home.
 * Without `read` only the paths are asked, which is enough to refuse early, never to start.
 */
export function mayTestOutside(files: readonly string[] | null | undefined, read?: (path: string) => string | null): boolean {
  if (!files || files.length === 0 || files.length >= 100) return false;
  return files.map(normalizePath).every((p) => {
    if (isShared(p) || matchesAny(p, HOME_PATHS)) return false;
    const test = p.startsWith('tests/');
    if (!read || (!test && !/^(src|packages)\//.test(p))) return true;
    const text = read(p);
    if (text === null) return false;
    return test ? !STARTS_A_SHELL.test(text) : !MAC_PLACE.test(text) && !SHELL_LINE.test(text);
  });
}
