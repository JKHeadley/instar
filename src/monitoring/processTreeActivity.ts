/**
 * Process-tree activity for the SessionWatchdog's stuck-command selection.
 *
 * A command whose process tree started a new process since the previous poll is
 * doing work, whatever its own CPU or its pane shows. 2026-12-12: the watchdog
 * stopped a test-line lane runner at its 2 h ceiling (`bash q4.sh`, its shell
 * idle in `wait` while its two lane loops started ssh and screen-watch children
 * every minute), and the same shape three times that morning. Its pane showed
 * nothing because the loops wrote to files.
 *
 * Evidence only: the caller decides, and bounds the protection (6 h from the
 * process's own start, which a process cannot reset).
 */

/** How long a command may be treated as working on activity alone; past it the normal rules apply. */
export const ACTIVE_TREE_MAX_MS = 6 * 60 * 60 * 1000;

/** Samples not re-observed within this window are dropped (same window as the CPU tracker). */
const SPAWN_SAMPLE_RETENTION_MS = 30 * 60_000;

interface Row { pid: number; parentPid: number }

/** Every pid below `rootPid` in one process snapshot (breadth-first; the root itself excluded). */
export function descendantPids(rows: readonly Row[], rootPid: number): number[] {
  const below = new Set([rootPid]);
  const out: number[] = [];
  for (let changed = true; changed;) {
    changed = false;
    for (const row of rows) {
      if (row.parentPid !== undefined && below.has(row.parentPid) && !below.has(row.pid)) {
        below.add(row.pid); out.push(row.pid); changed = true;
      }
    }
  }
  return out;
}

/**
 * Per-process descendant sets, keyed by pid. `observe` reports whether a pid
 * below the process appeared since that process's previous observation. The
 * first observation reports false: one sighting proves nothing.
 */
export class DescendantSpawnTracker {
  private readonly seen = new Map<number, { at: number; pids: Set<number> }>();

  observe(pid: number, descendants: readonly number[], now: number = Date.now()): boolean {
    for (const [p, s] of [...this.seen]) if (now - s.at > SPAWN_SAMPLE_RETENTION_MS) this.seen.delete(p);
    const prev = this.seen.get(pid);
    this.seen.set(pid, { at: now, pids: new Set(descendants) });
    return prev !== undefined && descendants.some((d) => !prev.pids.has(d));
  }

  get size(): number { return this.seen.size; }
}
