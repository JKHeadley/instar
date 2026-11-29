/**
 * hostSpawnDeclarations — the PURE half of the host-wide spawn cap
 * (docs/specs/host-wide-spawn-cap.md D1.1–D1.3, CMT-2076).
 *
 * Every process that builds the primary host semaphore declares the cap it RESOLVED
 * into a sibling host-local file, `~/.instar/host-spawn-caps.json`. The effective cap
 * every process then enforces is the MAXIMUM of the live, valid, configured declarations,
 * under a hard memory CEILING that is about the host, not about any agent's config:
 *
 *   configured   = valid, live, this-host rows with source config|env (own included)
 *   sharedMax    = configured non-empty ? max(configured) : 8     // a default-source row never sets the number
 *   effectiveCap = min( ceiling, sharedMax )
 *
 * This module holds no I/O and no lock: it validates rows, decides liveness, computes
 * the effective cap, the host reserves, the host pressure tier and the compaction of
 * the file. `HostSpawnSemaphore` owns the lock, the files and the timers and calls in.
 *
 * Fail directions (spec D1.1): a malformed row is DROPPED from the computation but kept
 * in the file (audited once by the caller); a row above the ceiling is COUNTED AS the
 * ceiling (the request stays visible); a dead pid leaves the MAX at once; a stale-live
 * row is excluded UNLESS its pid still owns live holders; a clock gap (every live row
 * stale together, the reader's own included) keeps the last-known-good values.
 */

import type { NativeMemoryPressure } from './machineLoadReport.js';

/** The parse bound for every count in a row: NOT the ceiling, only "this is a number a cap could be". */
export const HARD_MAX = 1024;
/** Memory ceiling formula constants (D1.2): half of physical memory at ~400 MiB per spawn, clamped. */
export const CEILING_SHARE = 0.5;
export const CEILING_BYTES_PER_SPAWN = 400 * 1024 * 1024;
export const CEILING_MIN = 4;
export const CEILING_MAX = 64;
/** The default cap and the ceiling fallback when memory cannot be read (never looser than the smallest fleet host). */
export const DEFAULT_CAP = 8;
/** Parse-work and file-size bounds (never inclusion bounds). */
export const ROW_BOUND = 64;
export const ROW_BYTES_MAX = 2 * 1024;
export const FILE_BYTES_MAX = 256 * 1024;
/** Heartbeat interval clamp [30 s, 300 s]; the lease is 5 intervals. */
export const HEARTBEAT_MS_MIN = 30_000;
export const HEARTBEAT_MS_MAX = 300_000;
export const HEARTBEAT_MS_DEFAULT = 60_000;
export const LEASE_INTERVALS = 5;
/** A reader rejects a lease more than 24 h ahead or a heartbeat more than 60 s in the future. */
export const LEASE_MAX_AHEAD_MS = 24 * 3_600_000;
export const HEARTBEAT_MAX_FUTURE_MS = 60_000;
/** Pressure: a sample older than the writer's interval + this is `unknown`. */
export const PRESSURE_SAMPLE_GRACE_MS = 60_000;
export const PRESSURE_SAMPLES_KEPT = 3;
/** Reserve operating point: `ri + rb ≤ floor(cap × reserveShare)`, range [0.25, 0.75]. */
export const RESERVE_SHARE_DEFAULT = 0.5;
export const RESERVE_SHARE_MIN = 0.25;
export const RESERVE_SHARE_MAX = 0.75;

export type DeclarationSource = 'config' | 'env' | 'default';
export type Enforces = 'shared' | 'own';
export type PressureTier = NativeMemoryPressure | 'unknown';

export interface PressureSample {
  tier: NativeMemoryPressure;
  at: number;
}

export interface ReservationDeclaration {
  enabled: boolean;
  ri: number;
  rb: number;
}

/** One process's row in `host-spawn-caps.json`. */
export interface CapDeclaration {
  agentId: string;
  pid: number;
  bootId: string;
  hostname: string;
  instarVersion: string;
  /** The value this process RESOLVED (its request, bounded only by HARD_MAX at parse). */
  cap: number;
  source: DeclarationSource;
  enforces: Enforces;
  /** This process's computed host ceiling; readers take the MIN over live rows. */
  ceiling: number;
  reservation?: ReservationDeclaration;
  /** The server's last three native memory-pressure samples (absent on a process without a sampler). */
  pressure?: PressureSample[];
  /** This process's own live slot count (for the recount). */
  liveHolders: number;
  /** The process's own start time (for the pid-reuse check). */
  startedAt: number;
  declaredAt: number;
  heartbeat: number;
  /** A lease: `heartbeat + 5 × this process's heartbeat interval`, written by the writer. */
  expiresAt: number;
  /** Last re-assert of this process's holders (for the recount barrier). */
  holdersAssertedAt: number | null;
}

export interface CapsFile {
  version: 1;
  /** Mirror of the recovery marker's `recountSince` for readers; the marker is the barrier. */
  recountSince: number | null;
  declarations: CapDeclaration[];
}

export type CeilingSource = 'memory' | 'fallback' | 'operator-ceiling' | 'floor-unreadable';

export type EffectiveCapSource =
  | 'declarations' | 'ceiling-bound' | 'operator-ceiling' | 'pressure-bound' | 'env'
  | 'last-known-good' | 'own:unreadable' | 'own:version-ahead' | 'own:kill-switch' | 'shared:uncertified'
  /** D1.2: the ceiling file is present but unreadable and its last known value (or the floor) bound the number. */
  | 'ceiling-unreadable';

const AGENT_ID_RE = /^[a-z0-9][a-z0-9_.-]{0,63}$/;
const BOOT_ID_RE = /^[A-Za-z0-9_-]{8,32}$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]{1,16})?$/;
const SOURCES: readonly DeclarationSource[] = ['config', 'env', 'default'];
const TIERS: readonly NativeMemoryPressure[] = ['normal', 'warn', 'critical'];

function isInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v);
}
function isIntIn(v: unknown, lo: number, hi: number): v is number {
  return isInt(v) && v >= lo && v <= hi;
}

/**
 * D1.2: the host ceiling from physical memory. Pure: `totalMemBytes` is injected
 * (`os.totalmem()` at boot). Reserves NEVER enter this formula.
 */
export function hostCeilingFromMemory(totalMemBytes: number | null | undefined): { ceiling: number; source: CeilingSource } {
  if (typeof totalMemBytes !== 'number' || !Number.isFinite(totalMemBytes) || totalMemBytes <= 0) {
    return { ceiling: DEFAULT_CAP, source: 'fallback' };
  }
  const raw = Math.floor((totalMemBytes * CEILING_SHARE) / CEILING_BYTES_PER_SPAWN);
  return { ceiling: Math.max(CEILING_MIN, Math.min(CEILING_MAX, raw)), source: 'memory' };
}

/** `declarationHeartbeatMs` clamped to [30 s, 300 s]; a non-number falls to the default. */
export function clampHeartbeatMs(v: unknown): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : HEARTBEAT_MS_DEFAULT;
  return Math.max(HEARTBEAT_MS_MIN, Math.min(HEARTBEAT_MS_MAX, n));
}

/** `reserveShare` clamped to [0.25, 0.75]; a non-number falls to the default. */
export function clampReserveShare(v: unknown): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : RESERVE_SHARE_DEFAULT;
  return Math.max(RESERVE_SHARE_MIN, Math.min(RESERVE_SHARE_MAX, n));
}

/**
 * D1.1 "Validation at read": a row counts only if every field is within its parse bound.
 * Returns the reason the row is malformed, or null when it is valid. Pure.
 */
export function declarationProblem(row: unknown, nowMs: number): string | null {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return 'not-object';
  const r = row as Record<string, unknown>;
  if (typeof r.agentId !== 'string' || !AGENT_ID_RE.test(r.agentId)) return 'agentId';
  if (!isIntIn(r.pid, 1, 2 ** 31 - 1)) return 'pid';
  if (typeof r.bootId !== 'string' || !BOOT_ID_RE.test(r.bootId)) return 'bootId';
  if (typeof r.hostname !== 'string' || r.hostname.length === 0 || r.hostname.length > 255) return 'hostname';
  if (typeof r.instarVersion !== 'string' || r.instarVersion.length === 0 || r.instarVersion.length > 32 || !SEMVER_RE.test(r.instarVersion)) return 'instarVersion';
  if (!isIntIn(r.cap, 1, HARD_MAX)) return 'cap';
  if (!SOURCES.includes(r.source as DeclarationSource)) return 'source';
  if (r.enforces !== 'shared' && r.enforces !== 'own') return 'enforces';
  if (!isIntIn(r.ceiling, CEILING_MIN, HARD_MAX)) return 'ceiling';
  if (r.reservation !== undefined) {
    const res = r.reservation as Record<string, unknown> | null;
    if (!res || typeof res !== 'object' || typeof res.enabled !== 'boolean' || !isIntIn(res.ri, 0, HARD_MAX) || !isIntIn(res.rb, 0, HARD_MAX)) return 'reservation';
  }
  if (r.pressure !== undefined) {
    const p = r.pressure;
    if (!Array.isArray(p) || p.length > PRESSURE_SAMPLES_KEPT) return 'pressure';
    for (const s of p) {
      const x = s as Record<string, unknown> | null;
      if (!x || typeof x !== 'object' || !TIERS.includes(x.tier as NativeMemoryPressure) || !isInt(x.at)) return 'pressure';
    }
  }
  if (!isIntIn(r.liveHolders, 0, HARD_MAX)) return 'liveHolders';
  if (!isInt(r.startedAt)) return 'startedAt';
  if (!isInt(r.declaredAt)) return 'declaredAt';
  if (!isInt(r.heartbeat)) return 'heartbeat';
  if (r.heartbeat > nowMs + HEARTBEAT_MAX_FUTURE_MS) return 'heartbeat-future';
  if (!isInt(r.expiresAt)) return 'expiresAt';
  if (r.expiresAt > nowMs + LEASE_MAX_AHEAD_MS) return 'expiresAt-ahead';
  if (!(r.holdersAssertedAt === null || isInt(r.holdersAssertedAt))) return 'holdersAssertedAt';
  return null;
}

export interface ParsedCapsFile {
  file: CapsFile;
  /** Rows dropped from the computation (kept in the file), with the reason, for the once-per-(pid, reason) audit. */
  malformed: Array<{ row: unknown; reason: string }>;
  /** `version` above what this build knows: the file is read-only for this process. */
  versionAhead: boolean;
}

/**
 * Parse the caps file body. A newer `version` is READ-ONLY (never quarantined, never
 * rewritten); unknown fields on known rows are ignored. Throws on an unparseable body so
 * the caller applies the quarantine rule (a corrupt file is never an empty file).
 */
export function parseCapsFile(raw: string, nowMs: number): ParsedCapsFile {
  const obj = JSON.parse(raw) as unknown; // a SyntaxError here is the caller's quarantine signal
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('caps-file-not-object');
  const o = obj as Record<string, unknown>;
  const versionAhead = isInt(o.version) && o.version > 1;
  if (!Array.isArray(o.declarations)) throw new Error('caps-file-no-declarations');
  const declarations: CapDeclaration[] = [];
  const malformed: ParsedCapsFile['malformed'] = [];
  for (const row of o.declarations) {
    const problem = declarationProblem(row, nowMs);
    if (problem) malformed.push({ row, reason: problem });
    else declarations.push(row as CapDeclaration);
  }
  const recountSince = isInt(o.recountSince) ? o.recountSince : null;
  return { file: { version: 1, recountSince, declarations }, malformed, versionAhead };
}

export interface LivenessContext {
  nowMs: number;
  hostname: string;
  pidAlive: (pid: number) => boolean;
  /** df-confirmed host-local holders file (foreign dead rows are pruned only under it). */
  dfLocal: boolean;
  /** pids that own live holders right now (a stale-live declarer with holders stays in the max). */
  holderPids: ReadonlySet<number>;
  /** This process's own identity: its row always counts for itself regardless of lease. */
  self: { pid: number; bootId: string };
  /** The holders' stale window (HOLDER_STALE_MS): a dead row is retired from the file after it. */
  holderStaleMs: number;
}

export type RowLiveness =
  | 'live'
  /** pid alive, lease passed, no live holders: excluded from the max, kept in the file. */
  | 'stale-live'
  /** pid dead: out of the max at once; its liveHolders charge stays until `retire`. */
  | 'dead'
  /** pid dead and heartbeat past the holders' stale window: dropped by the next write. */
  | 'retire'
  /** pid reused by a newer row (same pid, different bootId): retired at once. */
  | 'superseded'
  /** foreign hostname and no live local pid: never counted. */
  | 'foreign-dead';

/**
 * D1.1 liveness per row. A row whose pid is alive on THIS host counts whatever hostname it
 * carries (the holders rule already counts that pid's slots). Pure.
 */
export function classifyRow(row: CapDeclaration, rows: readonly CapDeclaration[], c: LivenessContext): RowLiveness {
  if (row.pid === c.self.pid && row.bootId === c.self.bootId) return 'live';
  const newer = rows.some((o) => o !== row && o.pid === row.pid && o.bootId !== row.bootId && o.declaredAt > row.declaredAt);
  if (newer) return 'superseded';
  const alive = c.pidAlive(row.pid);
  if (!alive) {
    if (row.hostname !== c.hostname) return c.dfLocal ? 'foreign-dead' : 'foreign-dead';
    return c.nowMs - row.heartbeat >= c.holderStaleMs ? 'retire' : 'dead';
  }
  if (c.nowMs > row.expiresAt && !c.holderPids.has(row.pid)) return 'stale-live';
  return 'live';
}

export interface EffectiveReserves {
  ri: number;
  rb: number;
}

/**
 * D1.3 reserves: MAX over valid live declarations (a disabled reservation contributes 0/0),
 * clamped interactive-first to the floor `ri ≤ cap − 1`, `rb ≤ cap − 1 − ri`, then to the
 * operating point `ri + rb ≤ floor(cap × reserveShare)`. Pure.
 */
export function effectiveReserves(cap: number, rows: readonly CapDeclaration[], reserveShare: number): EffectiveReserves {
  let ri = 0;
  let rb = 0;
  for (const r of rows) {
    if (r.reservation && r.reservation.enabled) {
      ri = Math.max(ri, r.reservation.ri);
      rb = Math.max(rb, r.reservation.rb);
    }
  }
  const n = Math.max(1, Math.floor(cap));
  ri = Math.max(0, Math.min(ri, n - 1));
  rb = Math.max(0, Math.min(rb, n - 1 - ri));
  const point = Math.floor(n * clampReserveShare(reserveShare));
  ri = Math.min(ri, point);
  rb = Math.max(0, Math.min(rb, point - ri));
  return { ri, rb };
}

/**
 * D1.3 pressure: per row a 2-of-3 `warn` quorum (`critical` on the latest sample); the host
 * tier is the WORST tier among live server rows that meet their quorum; a sample older than the
 * writer's interval + 60 s is `unknown` and changes nothing. Pure.
 */
export function hostPressureTier(rows: readonly CapDeclaration[], nowMs: number): PressureTier {
  let worst: PressureTier = 'unknown';
  const rank: Record<PressureTier, number> = { unknown: 0, normal: 1, warn: 2, critical: 3 };
  for (const r of rows) {
    if (!r.pressure || r.pressure.length === 0) continue;
    const intervalMs = Math.max(HEARTBEAT_MS_MIN, (r.expiresAt - r.heartbeat) / LEASE_INTERVALS);
    const fresh = r.pressure.filter((s) => nowMs - s.at <= intervalMs + PRESSURE_SAMPLE_GRACE_MS);
    if (fresh.length === 0) continue;
    const latest = fresh.reduce((a, b) => (b.at > a.at ? b : a));
    let tier: PressureTier;
    if (latest.tier === 'critical') tier = 'critical';
    else if (fresh.filter((s) => s.tier === 'warn' || s.tier === 'critical').length >= 2) tier = 'warn';
    else tier = 'normal';
    if (rank[tier] > rank[worst]) worst = tier;
  }
  return worst;
}

export interface EffectiveCapInput {
  rows: readonly CapDeclaration[];
  liveness: ReadonlyMap<CapDeclaration, RowLiveness>;
  /** This process's own computed ceiling (D1.2). */
  ownCeiling: number;
  /** The operator ceiling from `host-spawn-ceiling.json`, or null when there is no override. */
  operatorCeiling: number | null;
  /** This process's own resolved cap and its source (always counted for itself). */
  own: { cap: number; source: DeclarationSource; enforces: Enforces };
  reserveShare: number;
}

export interface EffectiveCap {
  effectiveCap: number;
  effectiveCapSource: EffectiveCapSource;
  /** The MIN ceiling over live rows and the own ceiling, before the operator override. */
  hostCeiling: number;
  /** min(hostCeiling, operatorCeiling). */
  ceiling: number;
  ceilingSource: CeilingSource;
  sharedMax: number;
  /** Rows above the ceiling: counted AS the ceiling; the request stays visible. */
  aboveCeiling: Array<{ pid: number; requested: number; counted: number }>;
  reserves: EffectiveReserves;
  /** The row whose value set the number (null when the default did). */
  setBy: { agentId: string; pid: number } | null;
  /** Any live holder without a `shared`-enforcing declaration makes the number uncertified. */
  ownEnforcers: number;
}

/**
 * D1.3: the effective cap for one acquire. Pure over already-classified rows. The own
 * process always counts (it is `live` by construction in `classifyRow`).
 */
export function computeEffectiveCap(i: EffectiveCapInput): EffectiveCap {
  const live = i.rows.filter((r) => i.liveness.get(r) === 'live');
  const ceilings = live.map((r) => r.ceiling);
  ceilings.push(i.ownCeiling);
  const hostCeiling = Math.min(...ceilings);
  const opCeil = i.operatorCeiling;
  const ceiling = opCeil !== null && opCeil < hostCeiling ? opCeil : hostCeiling;
  const ceilingSource: CeilingSource = opCeil !== null && opCeil < hostCeiling ? 'operator-ceiling' : 'memory';
  const aboveCeiling: EffectiveCap['aboveCeiling'] = [];
  let requestedMax = -1; // the largest configured REQUEST (unclamped), for the source label
  let sharedMax = -1;    // the largest configured value counted AS the ceiling at most
  let setBy: EffectiveCap['setBy'] = null;
  let setBySource: DeclarationSource | null = null;
  for (const r of live) {
    if (r.source === 'default') continue;
    const counted = Math.min(r.cap, ceiling);
    if (r.cap > ceiling) aboveCeiling.push({ pid: r.pid, requested: r.cap, counted });
    if (r.cap > requestedMax) requestedMax = r.cap;
    if (counted > sharedMax) { sharedMax = counted; setBy = { agentId: r.agentId, pid: r.pid }; setBySource = r.source; }
  }
  const configuredAny = sharedMax >= 0;
  if (!configuredAny) { sharedMax = DEFAULT_CAP; requestedMax = DEFAULT_CAP; }
  // Kill switch (`sharedCap: false`): this process enforces ONLY its own value (clamped to the
  // ceiling) and says so; it still declares, so peers see it as a self-enforcer (D1.4).
  const effectiveCap = i.own.enforces === 'own' ? Math.min(ceiling, Math.max(1, i.own.cap)) : Math.min(ceiling, sharedMax);
  let effectiveCapSource: EffectiveCapSource;
  if (i.own.enforces === 'own') effectiveCapSource = 'own:kill-switch';
  else if (requestedMax > ceiling) effectiveCapSource = ceilingSource === 'operator-ceiling' ? 'operator-ceiling' : 'ceiling-bound';
  else if (configuredAny && setBySource === 'env') effectiveCapSource = 'env';
  else effectiveCapSource = 'declarations';
  const ownEnforcers = live.filter((r) => r.enforces === 'own').length;
  return {
    effectiveCap, effectiveCapSource, hostCeiling, ceiling, ceilingSource, sharedMax, aboveCeiling,
    reserves: effectiveReserves(effectiveCap, live, i.reserveShare), setBy, ownEnforcers,
  };
}

/**
 * D1.4 certification (Verify the State, Not Its Symbol). The declarations file is the SYMBOL;
 * the STATE claimed is "every process holding a slot on this host enforces this number". The
 * claim is CERTIFIED only when every live holder's pid has a LIVE declaration with
 * `enforces: 'shared'`: a holder whose pid has no row at all is `undeclared` (a process on an
 * older version, or a declaration lost to compaction), one whose row is not live (stale-live,
 * dead, superseded, foreign-dead) is `excluded`, and a live row with `enforces: 'own'` is a
 * self-enforcer (the kill switch fails certification by design). The VALUE of the cap never
 * changes with certification; only the label and the reservation state do. Pure.
 */
export interface Certification {
  certified: boolean;
  /** Live holder pids with no declaration row at all (sorted ascending, the CERT_LIST_MAX lowest kept). */
  undeclaredHolderPids: number[];
  /** Live holder pids whose declaration row exists but is not live. */
  excludedHolderPids: number[];
  /** Live declaration rows that enforce only their own value (`enforces: 'own'`). */
  ownEnforcerPids: number[];
}

export const CERT_LIST_MAX = 16;

export function certifyHolders(
  rows: readonly CapDeclaration[],
  liveness: ReadonlyMap<CapDeclaration, RowLiveness>,
  holderPids: readonly number[],
): Certification {
  const byPid = new Map<number, RowLiveness>();
  for (const r of rows) {
    const l = liveness.get(r);
    if (!l) continue;
    // A pid may carry more than one row (a superseded one and its live successor): live wins.
    const prev = byPid.get(r.pid);
    if (prev === undefined || l === 'live') byPid.set(r.pid, l);
  }
  const undeclared = new Set<number>();
  const excluded = new Set<number>();
  for (const pid of holderPids) {
    const l = byPid.get(pid);
    if (l === undefined) undeclared.add(pid);
    else if (l !== 'live') excluded.add(pid);
  }
  const ownEnforcers = rows.filter((r) => liveness.get(r) === 'live' && r.enforces === 'own').map((r) => r.pid);
  const cap = (xs: Iterable<number>) => [...xs].sort((a, b) => a - b).slice(0, CERT_LIST_MAX);
  return {
    certified: undeclared.size === 0 && excluded.size === 0 && ownEnforcers.length === 0,
    undeclaredHolderPids: cap(undeclared),
    excludedHolderPids: cap(excluded),
    ownEnforcerPids: cap(ownEnforcers),
  };
}

/**
 * Write-side compaction (every writer, under the lock): drop rows classified `retire`,
 * `superseded` and `foreign-dead` (oldest first past the row bound); keep every live and
 * stale-live row and every dead row inside the holders' stale window; never delete a live row.
 * Pure: returns the rows to write.
 */
export function compactRows(rows: readonly CapDeclaration[], liveness: ReadonlyMap<CapDeclaration, RowLiveness>): CapDeclaration[] {
  const kept = rows.filter((r) => {
    const l = liveness.get(r);
    return l === 'live' || l === 'stale-live' || l === 'dead';
  });
  if (kept.length <= ROW_BOUND) return kept;
  // Past the bound: drop the OLDEST dead rows first (a live row is never dropped by compaction).
  const dead = kept.filter((r) => liveness.get(r) === 'dead').sort((a, b) => a.heartbeat - b.heartbeat);
  const live = kept.filter((r) => liveness.get(r) !== 'dead');
  const room = Math.max(0, ROW_BOUND - live.length);
  return [...live, ...dead.slice(dead.length - room)];
}

/** Pressure samples for a row: append on change or on heartbeat, keep the last three. Pure. */
export function appendPressureSample(existing: readonly PressureSample[] | undefined, sample: PressureSample | null): PressureSample[] {
  const out = [...(existing ?? [])];
  if (sample) out.push(sample);
  return out.slice(-PRESSURE_SAMPLES_KEPT);
}
