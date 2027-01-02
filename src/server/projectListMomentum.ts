import { AsyncLocalStorage } from 'node:async_hooks';
import type { MomentumUnionRead } from '../core/ProjectMomentumUnion.js';

// Each list owns a lazy snapshot per reader. Each project still folds its own milestones.
type MomentumReader = () => MomentumUnionRead;
type Snapshot = Map<MomentumReader, MomentumUnionRead | { error: unknown }>;
const current = new AsyncLocalStorage<{ reads?: Snapshot }>();

export function createListReads() {
  const reads: Snapshot = new Map();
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
  if (previous && 'error' in previous) throw previous.error;
  if (previous) return previous;
  let snapshot: MomentumUnionRead;
  try { snapshot = read(); }
  catch (error) { reads.set(read, { error }); throw error; }
  reads.set(read, snapshot);
  return snapshot;
}
