/**
 * Peer drain (docs/specs/local-verify-peer-drain.md).
 *
 * The machine owner marks THIS machine "draining": it accepts no new Local Verify work
 * (full verify runs, failed-file diagnosis runs, borrowed-helper slices) while the work
 * it already holds finishes and reports normally. The record lives on the peer itself,
 * so every coordinator, whichever machine holds the lease and whatever version it runs,
 * sees it through the peer's status (`slotBusy`) and its acceptance (`peer-busy`).
 *
 * The record is read from disk on every call (a few hundred bytes), so a write is seen by
 * the very next decision: there is no cache that could lose a race to a run ending.
 * A lapsed record is ignored, never deleted on read: a delete on read could race a new
 * drain written in between. Only `setPeerDrain` / `liftPeerDrain` change the file.
 */
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';

/** Longest drain one write may ask for: a forgotten drain cannot strand a machine for weeks. */
export const PEER_DRAIN_MAX_MS = 7 * 24 * 60 * 60_000;
export const PEER_DRAIN_REASON_MAX = 1000;
export const PEER_DRAIN_REQUESTED_BY_MAX = 100;

export interface PeerDrainRecord { v: 1; until: string | null; reason: string; setAt: string; setBy: string }

/** What a reader sees. `null` = not draining (no file, a lapsed record, or a non-JSON file). */
export interface PeerDrainView {
  until: string | null;
  reason: string;
  setAt: string | null;
  setBy: string;
  /** The `until` field could not be parsed: read as draining (the conservative reading). */
  untilUnreadable?: true;
  /** Past the 7-day bound counted from `setAt` (or `setAt` unreadable): shown so the owner sees it. */
  stale?: true;
}

export interface PeerDrainRead {
  view: PeerDrainView | null;
  /** The file exists but is not a JSON object: not draining, shown so the owner can rewrite it. */
  unreadable?: true;
  /** A record exists whose `until` has passed (it is ignored, and the caller may audit the lapse once). */
  lapsedAt?: string;
}

export function peerDrainPath(stateDir: string): string {
  return path.join(stateDir, 'state', 'local-verify', 'peer-drain.json');
}

function parseTime(v: unknown): number | null {
  if (typeof v !== 'string' || !v) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
}

/** Read the drain record as of `nowMs`. Never throws. */
export function readPeerDrain(stateDir: string, nowMs: number): PeerDrainRead {
  let raw: string;
  try { raw = fs.readFileSync(peerDrainPath(stateDir), 'utf8'); }
  catch { return { view: null }; } // @silent-fallback-ok: no file (or an unreadable one) means no drain; the route's write is the only writer
  let rec: unknown;
  try { rec = JSON.parse(raw); } catch { return { view: null, unreadable: true }; } // @silent-fallback-ok: a non-JSON file is reported as unreadable to the owner, never as a drain
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return { view: null, unreadable: true };
  const r = rec as Record<string, unknown>;
  const reason = typeof r.reason === 'string' ? r.reason.slice(0, PEER_DRAIN_REASON_MAX) : '';
  const setBy = typeof r.setBy === 'string' ? r.setBy.slice(0, PEER_DRAIN_REQUESTED_BY_MAX) : '';
  const setAtMs = parseTime(r.setAt);
  const setAt = setAtMs === null ? null : new Date(setAtMs).toISOString();
  if (r.until === null || r.until === undefined) {
    // Drained until lifted. Still shown stale past the bound so a forgotten drain is visible.
    const stale = setAtMs === null || nowMs - setAtMs > PEER_DRAIN_MAX_MS;
    return { view: { until: null, reason, setAt, setBy, ...(stale ? { stale: true as const } : {}) } };
  }
  const untilMs = parseTime(r.until);
  if (untilMs === null) {
    // Unparseable end: draining, but the 7-day bound still holds from setAt.
    if (setAtMs !== null && nowMs - setAtMs > PEER_DRAIN_MAX_MS) return { view: null, lapsedAt: new Date(setAtMs + PEER_DRAIN_MAX_MS).toISOString() };
    return { view: { until: null, reason, setAt, setBy, untilUnreadable: true, ...(setAtMs === null ? { stale: true as const } : {}) } };
  }
  if (untilMs <= nowMs) return { view: null, lapsedAt: new Date(untilMs).toISOString() };
  return { view: { until: new Date(untilMs).toISOString(), reason, setAt, setBy } };
}

export function isPeerDraining(stateDir: string, nowMs: number): boolean {
  return readPeerDrain(stateDir, nowMs).view !== null;
}

export type PeerDrainInput =
  | { lift: true }
  | { lift?: false; until: string | null; reason: string; setBy: string };

/**
 * Validate a route body. `minutes` (1..10080) or `until` (ISO, within 7 days) sets a timed
 * drain; neither sets a drain with no end; `lift: true` lifts. `reason` and `requestedBy`
 * are required for a set.
 */
export function parsePeerDrainBody(body: unknown, nowMs: number): { ok: true; input: PeerDrainInput } | { ok: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'body must be an object' };
  const b = body as Record<string, unknown>;
  const allowed = new Set(['minutes', 'until', 'reason', 'requestedBy', 'lift']);
  for (const k of Object.keys(b)) if (!allowed.has(k)) return { ok: false, error: `unknown field ${k}` };
  if (b.lift === true) {
    if (b.minutes !== undefined || b.until !== undefined) return { ok: false, error: 'lift takes no minutes or until' };
    return { ok: true, input: { lift: true } };
  }
  if (b.lift !== undefined && b.lift !== false) return { ok: false, error: 'lift must be true or absent' };
  if (typeof b.reason !== 'string' || !b.reason.trim() || b.reason.length > PEER_DRAIN_REASON_MAX) return { ok: false, error: `reason must be 1..${PEER_DRAIN_REASON_MAX} characters` };
  if (typeof b.requestedBy !== 'string' || !b.requestedBy.trim() || b.requestedBy.length > PEER_DRAIN_REQUESTED_BY_MAX) return { ok: false, error: `requestedBy must be 1..${PEER_DRAIN_REQUESTED_BY_MAX} characters` };
  if (b.minutes !== undefined && b.until !== undefined) return { ok: false, error: 'give minutes or until, not both' };
  let until: string | null = null;
  if (b.minutes !== undefined) {
    if (typeof b.minutes !== 'number' || !Number.isInteger(b.minutes) || b.minutes < 1 || b.minutes * 60_000 > PEER_DRAIN_MAX_MS) return { ok: false, error: 'minutes must be an integer 1..10080' };
    until = new Date(nowMs + b.minutes * 60_000).toISOString();
  } else if (b.until !== undefined) {
    const t = parseTime(b.until);
    if (t === null) return { ok: false, error: 'until must be an ISO time' };
    if (t <= nowMs) return { ok: false, error: 'until must be in the future' };
    if (t - nowMs > PEER_DRAIN_MAX_MS) return { ok: false, error: 'until must be within 7 days' };
    until = new Date(t).toISOString();
  }
  return { ok: true, input: { until, reason: b.reason.trim(), setBy: b.requestedBy.trim() } };
}

/** Write a drain record atomically. Returns the record written. */
export function setPeerDrain(stateDir: string, input: { until: string | null; reason: string; setBy: string }, nowMs: number): PeerDrainRecord {
  const record: PeerDrainRecord = { v: 1, until: input.until, reason: input.reason, setAt: new Date(nowMs).toISOString(), setBy: input.setBy };
  fs.mkdirSync(path.dirname(peerDrainPath(stateDir)), { recursive: true });
  SafeFsExecutor.atomicWriteJsonSync(peerDrainPath(stateDir), record, { operation: 'local-verify:peer-drain' }); /* state-registry: local-verify-peer-drain */
  return record;
}

/** Remove the drain record. Returns true when a record was there. */
export function liftPeerDrain(stateDir: string): boolean {
  const file = peerDrainPath(stateDir);
  if (!fs.existsSync(file)) return false;
  SafeFsExecutor.safeRmSync(file, { force: true, operation: 'local-verify:peer-drain-lift' }); /* state-registry: local-verify-peer-drain */
  return true;
}
