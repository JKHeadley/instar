/** Observation only. A local-floor runner invocation is a prospective write.
 * Only confirmation establishes a landing. No queue, timers, reads from Git or network. */
export interface ProspectiveWrite {
  repo: string;
  writer: 'periodic' | 'handoff';
  mergePr: number;
  mergeHead: string;
  expectedMain: string | null;
  advisoryMain?: string | null;
}
export type ObserveWrite = (write: ProspectiveWrite) => ((result: 'confirmed' | 'declined' | 'unknown') => void) | undefined;
type Lease = { holds: boolean; epoch: number | null; holder: string | null };
type Start = { pr: number; headSha: string; baseSha: string; firstQueuedAt: number; attemptId: string; lane: 'peer' | 'local' };
type Window = ProspectiveWrite & { writeId: string; machine: string; epoch: number | null; opened: number; deadline: number };

// RULE 3: EXEMPT — This class correlates typed coordinator events and lease snapshots.
// It parses no external state. The caller supplies the merge outcome explicitly.
// tests/unit/localVerify/mergeStartObserver.test.ts covers the time and lease boundaries.
export class MergeStartObserver {
  // The watcher serializes its runner. An older completion cannot close a newer window.
  private active?: Window;
  constructor(private machine: string, private now: () => number, private lease: () => Lease,
    private id: () => string, private emit: (row: Record<string, unknown>) => void) {}

  open: ObserveWrite = (write) => {
    const lease = this.lease();
    if (!lease.holds || lease.holder !== this.machine) return;
    const opened = this.now();
    const window = { ...write, writeId: this.id(), machine: this.machine, epoch: lease.epoch, opened, deadline: opened + 45_000 };
    this.emit({ event: 'settle-write', ...window });
    this.active = window;
    return result => {
      if (this.active === window) this.active = undefined;
      this.emit({ event: 'settle-result', ...window, result, resolved: this.now() });
    };
  };

  start(run: Start, admission?: number): void {
    const w = this.active;
    if (!w || w.mergePr === run.pr || (w.expectedMain !== null && w.expectedMain !== run.baseSha)) return;
    const at = admission ?? this.now();
    if (!(at >= w.opened && at < w.deadline)) return;
    const lease = this.lease();
    if (!lease.holds || lease.epoch !== w.epoch || lease.holder !== w.machine) return;
    // Keep every overlap. The report spends the first window once per queued head
    // across process restarts, even when another writer later attempts the same merge.
    const baseEvidence = w.expectedMain !== null ? 'verified'
      : !w.advisoryMain ? 'unknown' : w.advisoryMain === run.baseSha ? 'advisory' : 'conflict';
    this.emit({ event: 'settle-overlap', ...w, ...run, baseEvidence, at, remainingMs: w.deadline - at });
  }
}
