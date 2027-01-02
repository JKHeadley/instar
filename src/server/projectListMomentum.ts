import { AsyncLocalStorage } from 'node:async_hooks';
import { readProjectHistory } from '../core/ProjectHistorySnapshot.js';
import type { MomentumUnionRead } from '../core/ProjectMomentumUnion.js';

// Each list owns a lazy snapshot per reader. Each project still folds its own milestones.
type MomentumReader = (() => MomentumUnionRead) & { forList?: () => MomentumUnionRead };

/** Only the synchronous list renderer opts in. Calling the reader directly
 * (including a ledger read during a render) always uses the full journal. */
export function withProjectListHistory(read: MomentumReader, stateDir: string, machineId: string, flush: () => void) {
  return Object.assign(read, {
    forList(): MomentumUnionRead {
      try {
        flush();
        return readProjectHistory(stateDir, machineId);
      } catch {
        // @silent-fallback-ok: a failed flush cannot establish coverage.
        return { complete: false, entries: [], reason: 'read-failed' };
      }
    },
  });
}
type Snapshot = Map<MomentumReader, MomentumUnionRead>;
const current = new AsyncLocalStorage<{ reads?: Snapshot }>();

export function createListReads() {
  const reads = new Map<MomentumReader, MomentumUnionRead>();
  return {
    run<T>(build: () => T): T {
      // Async tasks started by a synchronous renderer must not inherit an old snapshot.
      const scope: { reads?: Snapshot } = { reads };
      try { return current.run(scope, build); }
      finally { delete scope.reads; }
    },
  };
}

export function readListMomentum(read: MomentumReader): MomentumUnionRead {
  const reads = current.getStore()?.reads;
  if (!reads) return read();
  const previous = reads.get(read);
  if (previous) return previous;
  const snapshot = read.forList?.() ?? read();
  reads.set(read, snapshot);
  return snapshot;
}
