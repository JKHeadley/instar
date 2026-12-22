/**
 * When a landing on main leaves a pull request's run alone.
 *
 * A run whose base moved is stopped (or its finished green refused) because main now holds content
 * the run never saw. A landing leaves the run alone when the two change no common file and neither
 * changes shared ground: files that decide how every test runs. Anything unreadable, or a list
 * GitHub may have cut short, is not apart: the run stops as before.
 *
 * This is not a proof that the two work together. Two changes in separate files can still break
 * each other, so at most OPEN_SURVIVORS_MAX such combinations may be on main before a complete
 * later pass has tested them.
 *
 * Pure. Never throws.
 */

import { matchesAny, normalizePath } from './glob.js';
import { HARNESS_GLOBS } from './harnessClassifier.js';

/** Survivors on main that no complete run has tested together with main yet. Raised only on a count of cases. */
export const OPEN_SURVIVORS_MAX = 1;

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

/** Under tests/, only a test file belongs to one change; a helper, fixture or setup file serves many. */
const isShared = (p: string): boolean => matchesAny(p, SHARED_GROUND) || (p.startsWith('tests/') && !p.endsWith('.test.ts'));

/** `own`: the pull request's paths. `landing`: one main commit's paths. A renamed file counts under both names. Null = unreadable. */
export function landingLeavesRunAlone(own: readonly string[] | null | undefined, landing: readonly string[] | null | undefined): boolean {
  if (!own || !landing || own.length === 0 || landing.length === 0) return false;
  const mine = new Set(own.map(normalizePath));
  const theirs = landing.map(normalizePath);
  return !theirs.some((p) => mine.has(p) || isShared(p)) && ![...mine].some(isShared);
}
