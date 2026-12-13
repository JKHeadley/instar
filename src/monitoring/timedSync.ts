/**
 * timedSync: the one function the labelled places import (docs/specs/timed-sync.md).
 *
 * It imports nothing, so a place that uses it does not depend on the recorder: an edit to SyncCallRecorder.ts
 * changes no importer's graph (Local Verify's verifierVersion hashes that graph). The recorder registers itself here.
 */

/** What timedSync needs of a recorder. */
export interface TimedSyncRecorder {
  startTimed(): number;
  endTimed(label: string, t0: number): void;
  /** `measureSyncFs`'s body; optional so a copy without it counts as no file-check recorder. */
  measureFs?<T>(callback: FsCallback, pathCategory: FsPathCategory, fn: SyncFsName, file: string, operation: () => T): T;
}

/** The named filesystem checks `measureSyncFs` times, and their fixed callback and path-category names. */
export type SyncFsName = 'existsSync' | 'statSync';
export type FsCallback = 'resume-heartbeat' | 'agent-registry-heartbeat' | 'session-monitor' | 'message-store-housekeeping';
export type FsPathCategory = 'transcript' | 'host-registry' | 'session-state' | 'message-retention';

/** This copy's fast path to the registered recorder. */
let local: TimedSyncRecorder | null = null;

/**
 * The same recorder, shared by every loaded copy of this module (two bundles, dist plus src): the first recorder to
 * install registers itself and a later copy uses it, so there is one writer, one set of caps and one file. Holds only
 * the recorder object.
 */
const SLOT = Symbol.for('instar.syncCallRecorder.instance');
type SharedGlobal = Record<symbol, TimedSyncRecorder | null | undefined>;

export function sharedRecorder(): TimedSyncRecorder | null {
  if (local) return local;
  const other = (globalThis as unknown as SharedGlobal)[SLOT];
  // Anything without the recorder's methods counts as no recorder, and an install replaces it.
  return typeof other?.startTimed === 'function' && typeof other.endTimed === 'function' ? other : null;
}

export function setSharedRecorder(r: TimedSyncRecorder | null): void {
  local = r;
  (globalThis as unknown as SharedGlobal)[SLOT] = r;
}

/**
 * Run `fn` and return or throw exactly what it does. With the recorder installed, a call of its threshold or more
 * becomes one line in logs/sync-calls.jsonl: fn 'fs', the label, the duration and the caller. For the synchronous
 * file and CPU work that a child-process wrapper cannot see. `fn` must be synchronous (an async function would be
 * timed only to its first await) and `label` a string literal. Nested sites each report their own wall time.
 */
export function timedSync<T>(label: string, fn: () => T): T {
  let rec: TimedSyncRecorder | null = null;
  try { rec = sharedRecorder(); } catch { /* @silent-fallback-ok: an object under the shared key whose properties throw counts as no recorder */ }
  if (!rec) return fn();
  let t0 = Number.NaN;
  try { t0 = rec.startTimed(); } catch { /* @silent-fallback-ok: another copy's recorder must never stop the measured work */ }
  try {
    return fn();
  } finally {
    try { rec.endTimed(label, t0); } catch { /* @silent-fallback-ok: a throw here would replace the call's own result */ }
  }
}

/**
 * Time a named filesystem check; return or throw exactly what it does. Lives in this leaf so a caller does not pull
 * the recorder into its import graph. With the recorder installed, a check strictly over 250 ms is one line with the
 * callback, the path category and the path's last two segments, arbitrary names redacted (SyncCallRecorder.measureFs).
 */
export function measureSyncFs<T>(
  callback: FsCallback,
  pathCategory: FsPathCategory,
  fn: SyncFsName,
  file: string,
  operation: () => T,
): T {
  let rec: TimedSyncRecorder | null = null;
  try { rec = sharedRecorder(); } catch { /* @silent-fallback-ok: an object under the shared key whose properties throw counts as no recorder */ }
  let measure: TimedSyncRecorder['measureFs'];
  try { measure = rec?.measureFs; } catch { /* @silent-fallback-ok: as above */ }
  // `.call` on a generic method loses T, so the result is typed back: measureFs returns exactly what `operation` does.
  return typeof measure === 'function' ? (measure.call(rec, callback, pathCategory, fn, file, operation) as T) : operation();
}
