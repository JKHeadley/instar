/**
 * MaturationLadderState — the ladder's small saved state: rung age, the raw values a
 * rung was read from, the silence clock, the newest counted run, the watch start, raise
 * times and the last move. Spec: docs/specs/gap-fix-ladder-truth.md section 2.2.
 *
 * Why a file and not only memory: the silence alarm needs `noEvidenceSince` to be a full
 * evidence window old (7 to 30 days), and agents restart far more often than that. The
 * audit log stays the history; this file is what survives restarts and audit rotation.
 *
 * Failure direction: a lost, corrupt or stale file is rebuilt and the silence clock is
 * re-seeded from evidence on disk. Every refresh raises the clock to at least the newest
 * counted run plus the freshness bound, so no value read from here can claim silence the
 * evidence contradicts.
 */

import fs from 'node:fs';
import path from 'node:path';

import { SafeFsExecutor } from '../core/SafeFsExecutor.js';

export const LADDER_STATE_SCHEMA = 'maturation-ladder-state/1';
/** The registry's own entry limit; a larger state would mean records nobody can own. */
export const MAX_STATE_RECORDS = 1024;

export interface LadderMoveRecord {
  moveId: string;
  at: number;
  action: string;
  set: Record<string, unknown>;
  old: Record<string, unknown>;
}

export interface LadderFeatureState {
  rung?: string;
  rungSince?: number;
  /** The live and shipped values the rung was read from, plus the declared `unset`. */
  raw?: Record<string, unknown>;
  lastRungChangeAt?: number;
  /** Newest counted `ran` row ever seen, kept after it leaves the query window. */
  lastRunAt?: number;
  /** Start of the current unbroken stretch in a state that can be silent. */
  noEvidenceSince?: number;
  /** Last raise time per reason (`harmed`, `ready-to-advance`, `not-started`, `silent`). */
  raisedAt?: Record<string, number>;
  lastMove?: LadderMoveRecord;
}

interface StateFile {
  schema: typeof LADDER_STATE_SCHEMA;
  /** Time of the newest state-changing audit row this file includes. */
  stamp: number;
  features: Record<string, LadderFeatureState>;
}

export type StateLoad =
  | { status: 'loaded'; stamp: number; features: Map<string, LadderFeatureState> }
  | { status: 'absent' }
  | { status: 'corrupt'; reason: string };

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function cleanFeature(raw: unknown): LadderFeatureState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const out: LadderFeatureState = {};
  if (typeof r.rung === 'string') out.rung = r.rung;
  if (isNum(r.rungSince)) out.rungSince = r.rungSince;
  if (r.raw && typeof r.raw === 'object' && !Array.isArray(r.raw)) out.raw = r.raw as Record<string, unknown>;
  if (isNum(r.lastRungChangeAt)) out.lastRungChangeAt = r.lastRungChangeAt;
  if (isNum(r.lastRunAt)) out.lastRunAt = r.lastRunAt;
  if (isNum(r.noEvidenceSince)) out.noEvidenceSince = r.noEvidenceSince;
  if (r.raisedAt && typeof r.raisedAt === 'object' && !Array.isArray(r.raisedAt)) {
    const raised: Record<string, number> = {};
    for (const [k, v] of Object.entries(r.raisedAt as Record<string, unknown>)) if (isNum(v)) raised[k] = v;
    out.raisedAt = raised;
  }
  const m = r.lastMove as Record<string, unknown> | undefined;
  if (m && typeof m === 'object' && typeof m.moveId === 'string' && isNum(m.at) && typeof m.action === 'string') {
    out.lastMove = {
      moveId: m.moveId, at: m.at, action: m.action,
      set: (m.set && typeof m.set === 'object' ? m.set : {}) as Record<string, unknown>,
      old: (m.old && typeof m.old === 'object' ? m.old : {}) as Record<string, unknown>,
    };
  }
  return out;
}

/** Read the state file. A file that cannot be parsed is reported as corrupt and treated as absent. */
export function loadLadderState(file: string): StateLoad {
  let text: string;
  try { text = fs.readFileSync(file, 'utf-8'); } catch (err) { // @silent-fallback-ok — no file is the normal first boot; the caller rebuilds from the audit
    return (err as NodeJS.ErrnoException).code === 'ENOENT' ? { status: 'absent' } : { status: 'corrupt', reason: 'unreadable' };
  }
  let doc: unknown;
  try { doc = JSON.parse(text); } catch { return { status: 'corrupt', reason: 'invalid-json' }; } // @silent-fallback-ok — reported by the caller through DegradationReporter, then rebuilt
  const d = doc as Partial<StateFile> | null;
  if (!d || typeof d !== 'object' || d.schema !== LADDER_STATE_SCHEMA || !isNum(d.stamp) || !d.features || typeof d.features !== 'object') {
    return { status: 'corrupt', reason: 'shape' };
  }
  const features = new Map<string, LadderFeatureState>();
  for (const [id, raw] of Object.entries(d.features)) {
    const f = cleanFeature(raw);
    if (f) features.set(id, f);
  }
  return { status: 'loaded', stamp: d.stamp, features };
}

/**
 * Write the state atomically, keeping only ids still in the registry. Refuses (throws)
 * rather than trims when the record bound would be exceeded.
 */
export function saveLadderState(file: string, stamp: number, features: Map<string, LadderFeatureState>, liveIds: ReadonlySet<string>): void {
  const kept: Record<string, LadderFeatureState> = {};
  let n = 0;
  for (const [id, f] of features) {
    if (!liveIds.has(id)) continue;
    n++;
    kept[id] = f;
  }
  if (n > MAX_STATE_RECORDS) throw new Error(`ladder-state-over-bound:${n}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const doc: StateFile = { schema: LADDER_STATE_SCHEMA, stamp, features: kept };
  SafeFsExecutor.atomicWriteJsonSync(file, doc, { operation: 'maturation-ladder-state:save', mode: 0o600 });
}
