/**
 * Rollback move-aside for Antigravity pool rows (spec antigravity-ai-pro-lane §6.3).
 *
 * A release older than the forward-compatible row skip rejects the WHOLE pool file on
 * an `antigravity-cli` row. So before an automatic rollback (UpdateChecker.rollback,
 * reached by PeerSteward) or an exact-version install (installExactVersion) to such a
 * release, every `antigravity-cli` row is moved to
 * `<stateDir>/state/subscription-pool.antigravity-held.json`. The file is kept, never
 * deleted. When a release WITH the skip runs again, boot puts the rows back.
 *
 * The name is pinned under the `state/subscription-pool` prefix, which the file routes
 * never serve and backups never copy (a unit test pins it: a rename must not drop the
 * exclusion). Machine-local, like the pool file.
 */
import path from 'node:path';
import { versionAtLeast } from '../../../core/poolSignedReads.js';
import { AGY_POOL_FRAMEWORK } from './quotaFailover.js';

/**
 * The first release that ships the forward-compatible row skip (`forwardCompatibleRowNote`).
 * INTEGRATION: set this to the release version this change ships in (1.3.2212 is the last
 * release WITHOUT it). (Moved here from the removed enrolment guard, round-6 D4.)
 */
export const AGY_POOL_ROW_SKIP_MIN_VERSION = '1.3.2213';

/** stateDir-relative; MUST stay under `state/subscription-pool` (never served, never backed up). */
export const ANTIGRAVITY_HELD_ROWS_RELATIVE = 'state/subscription-pool.antigravity-held.json';

export function antigravityHeldRowsPath(stateDir: string): string {
  return path.join(stateDir, ...ANTIGRAVITY_HELD_ROWS_RELATIVE.split('/'));
}

export interface HoldablePool {
  holdRowsOfFramework(framework: string, file: string): { held: number };
  restoreHeldRows(file: string): { restored: number };
}

/**
 * Before installing `targetVersion`: when it predates the skip, set the Antigravity rows
 * aside. Throws when they could not be set aside (the install must then be refused).
 */
export function holdAntigravityRowsBeforeDowngrade(
  pool: HoldablePool,
  stateDir: string,
  targetVersion: string,
  minimumVersion: string = AGY_POOL_ROW_SKIP_MIN_VERSION,
): { needed: boolean; held: number } {
  if (versionAtLeast(targetVersion, minimumVersion)) return { needed: false, held: 0 };
  const { held } = pool.holdRowsOfFramework(AGY_POOL_FRAMEWORK, antigravityHeldRowsPath(stateDir));
  return { needed: true, held };
}

/** At boot of a release with the skip: put any set-aside rows back. */
export function restoreAntigravityRowsAfterUpgrade(pool: HoldablePool, stateDir: string): { restored: number } {
  return pool.restoreHeldRows(antigravityHeldRowsPath(stateDir));
}

/**
 * Round-6 F6: the install or rollback the rows were set aside for then FAILED, so this
 * release keeps running — put the rows back at once rather than at the next boot.
 * Returns the number restored (0 when nothing was set aside).
 */
export function undoAntigravityHoldAfterFailedDowngrade(pool: HoldablePool, stateDir: string): { restored: number } {
  return pool.restoreHeldRows(antigravityHeldRowsPath(stateDir));
}

/**
 * The before-downgrade hook for UpdateChecker.setBeforeDowngrade: sets the rows aside and
 * returns the undo the caller runs if the install/rollback then fails (F6), or null when
 * nothing was set aside.
 */
export function makeAntigravityBeforeDowngrade(
  pool: HoldablePool,
  stateDir: string,
  log: (m: string) => void = () => undefined,
): (targetVersion: string) => (() => void) | null {
  return (targetVersion) => {
    const r = holdAntigravityRowsBeforeDowngrade(pool, stateDir, targetVersion);
    if (!r.needed) return null;
    if (r.held > 0) log(`[antigravity] set ${r.held} account(s) aside before installing v${targetVersion}`);
    return () => {
      const back = undoAntigravityHoldAfterFailedDowngrade(pool, stateDir);
      if (back.restored > 0) log(`[antigravity] the install of v${targetVersion} failed; ${back.restored} account(s) put back`);
    };
  };
}
