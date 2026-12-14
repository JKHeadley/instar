/**
 * Disk Steward category `update-leftovers` (#4163 part B).
 *
 * An update builds its candidate in `<stateDir>/shadow-install.pending-<uuid>` and removes
 * it when the update ends. A process killed mid-update (a restart, a crash, a full disk)
 * leaves the folder behind (a whole install with its dependencies), and nothing else ever removes it.
 *
 * Runs inside the prune child, never on the server's event loop. Every doubt skips:
 * - only folders named exactly as UpdateChecker names them (`shadow-install.pending-` and
 *   a random UUID). Anything else, such as a `shadow-install.pending-sbu-*` folder a
 *   console booking owns, never matches;
 * - only plain folders directly inside the state folder (no link, no escape);
 * - only while the active install `shadow-install` is present: without it a candidate
 *   may be what startup recovery promotes next, so the whole category skips;
 * - only when nothing in the folder's top levels changed for 6 hours (an update runs for
 *   minutes);
 * - never while any running process names a pending folder: an update in flight.
 *   An unreadable process list counts as busy.
 */
import path from 'node:path';
import type { CategoryResult, PruneSeams } from './pruneCategories.js';

export const UPDATE_LEFTOVER_MIN_AGE_MS = 6 * 3_600_000;
/** Exactly UpdateChecker's `shadow-install.pending-${randomUUID()}`. */
export const UPDATE_LEFTOVER_NAME = /^shadow-install\.pending-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PENDING_MARK = 'shadow-install.pending-';

export function updateInFlight(rows: ReadonlyArray<{ command: string }>): boolean {
  return rows.some((r) => r.command.includes(PENDING_MARK));
}

export async function pruneUpdateLeftovers(
  seams: PruneSeams,
  opts: { stateDir: string; dryRun: boolean; budgetMs: number; minAgeMs?: number },
): Promise<CategoryResult> {
  const base = { category: 'update-leftovers' as const, plannedBytes: 0, plannedItems: 0, removedItems: 0, bytesFreed: 0 };
  const dirSt = seams.lstat(opts.stateDir);
  if (!dirSt) return { ...base, skipped: 'no-state-folder' };
  if (dirSt.isSymbolicLink() || !dirSt.isDirectory()) return { ...base, skipped: 'state-folder-not-plain' };
  const stateDir = seams.realpath(opts.stateDir);
  if (!stateDir) return { ...base, skipped: 'no-state-folder' };
  const active = seams.lstat(path.join(stateDir, 'shadow-install'));
  if (!active || !active.isDirectory()) return { ...base, skipped: 'no-active-install' };
  const names = seams.readdir(stateDir);
  if (names === null) return { ...base, skipped: 'unreadable' };
  const started = seams.now();
  const cutoff = started - (opts.minAgeMs ?? UPDATE_LEFTOVER_MIN_AGE_MS);
  const plain = (p: string): boolean => {
    const st = seams.lstat(p);
    return !!st && !st.isSymbolicLink() && st.isDirectory() && seams.realpath(p) === p && path.dirname(p) === stateDir;
  };
  const candidates: Array<{ p: string; bytes: number }> = [];
  for (const name of names) {
    if (seams.now() - started > opts.budgetMs) break;
    if (!UPDATE_LEFTOVER_NAME.test(name)) continue;
    const p = path.join(stateDir, name);
    if (!plain(p)) continue;
    const newest = Math.max(
      seams.lstat(p)?.mtimeMs ?? Infinity,
      ...['package.json', 'node_modules', 'node_modules/instar'].map((sub) => seams.lstat(path.join(p, sub))?.mtimeMs ?? 0),
    );
    if (!(newest <= cutoff)) continue;
    const bytes = await seams.sizeOf(p, 120_000);
    if (bytes === null) continue;
    candidates.push({ p, bytes });
  }
  const planned = { plannedBytes: candidates.reduce((a, c) => a + c.bytes, 0), plannedItems: candidates.length };
  if (opts.dryRun || candidates.length === 0) return { ...base, ...planned, ...(opts.dryRun ? { skipped: 'dry-run' } : {}) };
  let removedItems = 0;
  let bytesFreed = 0;
  for (const c of candidates) {
    if (seams.now() - started > opts.budgetMs) return { ...base, ...planned, removedItems, bytesFreed, skipped: 'budget' };
    const rows = await seams.processes();
    if (rows === null) return { ...base, ...planned, removedItems, bytesFreed, skipped: 'process-list-unreadable' };
    if (updateInFlight(rows)) return { ...base, ...planned, removedItems, bytesFreed, skipped: 'update-in-flight' };
    if (!plain(c.p)) continue; // changed since planning
    if (!seams.lstat(path.join(stateDir, 'shadow-install'))?.isDirectory()) return { ...base, ...planned, removedItems, bytesFreed, skipped: 'no-active-install' };
    try {
      await seams.remove(c.p, 'src/monitoring/diskSteward/pruneUpdateLeftovers.ts:update-leftovers');
      removedItems++;
      bytesFreed += c.bytes;
    } catch (e) {
      return { ...base, ...planned, removedItems, bytesFreed, error: (e instanceof Error ? e.message : String(e)).slice(0, 200) };
    }
  }
  return { ...base, ...planned, removedItems, bytesFreed };
}
