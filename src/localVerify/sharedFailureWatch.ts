/**
 * Main gone red without a merge (spec docs/specs/local-verify-main-shared-failure.md).
 *
 * `main` is verified only when its head changes, on a re-run, or after it has gone unverified too
 * long. A test that breaks with time (a fixed date that runs out) or with the environment turns
 * `main` red with no merge, so no `main` verify runs and main health stays `healthy`. On 8-9 Dec
 * 2026 that hid a red `main` for 86 minutes (22:50-00:16 PT) while every change on it failed.
 *
 * Two signals, each at most once per `main` head:
 *  - `shared`: two DIFFERENT changes verified on the current head failed finally on the SAME test
 *    file. One change failing a file can be that change; two points at the base. Alert + verify.
 *  - `stale-head`: ONE change failed finally on a head this machine has seen unchanged for at least
 *    `STALE_HEAD_MS`. A head that new was verified at its merge; one that old may have gone red
 *    with time. Verify only; the alert comes from main health if `main` itself fails.
 */

/** 2 hours: on the 9 Dec 2026 journal replay this costs 16 `main` verifies in 12 days. */
export const STALE_HEAD_MS = 2 * 60 * 60 * 1000;

export interface SharedFailure {
  kind: 'shared' | 'stale-head';
  file: string;
  prs: number[];
}

export class SharedFailureWatch {
  private head: string | null = null;
  /** When this machine first saw `head` (a restart restarts it: at worst a later verify). */
  private headSince = 0;
  private readonly byFile = new Map<string, Set<number>>();
  private sharedFired = false;
  private staleFired = false;

  /** The current `main` head as observed; called on every head read. */
  noteHead(mainHead: string | null, now: number): void {
    if (!mainHead || mainHead === this.head) return;
    this.head = mainHead;
    this.headSince = now;
    this.byFile.clear();
    this.sharedFired = false;
    this.staleFired = false;
  }

  /**
   * Count one change's final failures on `mainHead`. Returns a signal the first time one applies
   * to the current head; null otherwise.
   */
  note(mainHead: string | null, rec: { pr: number; baseSha: string; files: readonly string[] }, now: number): SharedFailure | null {
    if (!mainHead || rec.baseSha !== mainHead || rec.files.length === 0) return null;
    this.noteHead(mainHead, now);
    if (!this.sharedFired) {
      for (const file of rec.files) {
        const prs = this.byFile.get(file) ?? new Set<number>();
        prs.add(rec.pr);
        this.byFile.set(file, prs);
        if (prs.size >= 2) {
          this.sharedFired = true;
          this.staleFired = true; // the shared signal already verifies this head
          return { kind: 'shared', file, prs: [...prs].sort((a, b) => a - b) };
        }
      }
    }
    if (!this.staleFired && now - this.headSince >= STALE_HEAD_MS) {
      this.staleFired = true;
      return { kind: 'stale-head', file: rec.files[0], prs: [rec.pr] };
    }
    return null;
  }
}
