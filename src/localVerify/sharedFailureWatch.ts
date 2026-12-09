/**
 * Main gone red without a merge (spec docs/specs/local-verify-merge-authority.md §3 main-red admission).
 *
 * `main` is verified only when its head changes, on a re-run, or after it has gone unverified too
 * long. A test that breaks with time (a fixed date that runs out) or with the environment turns
 * `main` red with no merge, so no `main` verify runs and main health stays `healthy`. On 8-9 Dec
 * 2026 that hid a red `main` for 86 minutes (22:50-00:16 PT) while every change on it failed.
 *
 * The signal: two DIFFERENT changes, both verified on the current `main` head, failing finally on
 * the SAME test file. One change failing a file can be that change; two unrelated changes failing
 * the same file on the same base points at the base. It fires once per `main` head.
 */

export interface SharedFailure {
  file: string;
  prs: number[];
}

export class SharedFailureWatch {
  private head: string | null = null;
  private readonly byFile = new Map<string, Set<number>>();
  private fired = false;

  /**
   * Count one change's final failures. Returns the shared failure the first time two different
   * changes on the current `main` head have failed the same file; null otherwise.
   */
  note(mainHead: string | null, rec: { pr: number; baseSha: string; files: readonly string[] }): SharedFailure | null {
    if (!mainHead || rec.baseSha !== mainHead) return null;
    if (this.head !== mainHead) {
      this.head = mainHead;
      this.byFile.clear();
      this.fired = false;
    }
    if (this.fired) return null;
    for (const file of rec.files) {
      const prs = this.byFile.get(file) ?? new Set<number>();
      prs.add(rec.pr);
      this.byFile.set(file, prs);
      if (prs.size >= 2) {
        this.fired = true;
        return { file, prs: [...prs].sort((a, b) => a - b) };
      }
    }
    return null;
  }
}
