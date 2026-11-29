/**
 * hostSpawnSemaphore — P1 of the SIMPLE fork-bomb prevention design.
 *
 * Spec: docs/specs/forkbomb-prevention-simple.md (§P1, §P3, §D-CAP).
 * Source postmortem: the-portal/docs/postmortems/2026-06-20-echo-instar-forkbomb-oom.md.
 *
 * THE PRIMARY CONTROL. A single host-local COUNTING SEMAPHORE that bounds how
 * many LLM subprocesses ("claude -p" / "codex exec" / …) run AT ONCE across
 * EVERY compliant Instar agent + server instance on this host. The 2026-06-20
 * incident fork-bombed a 128GB macOS host into OOM twice (~230-289 concurrent
 * `claude -p` ≈ 90-115GB) because `evaluate()` spawned one subprocess per call
 * with ZERO concurrency control and CoherenceGate fans ~10 reviewers in
 * parallel per message. This bounds that.
 *
 * MECHANISM — a holder-SET model (NOT decrement/increment counter math):
 *   A host-local file (`~/.instar/host-spawn-holders.json`, NOT a synced
 *   volume), guarded by an exclusive atomically published lock (the in-tree
 *   ProjectRoundLock pattern). The cap is enforced by COUNTING LIVE holder
 *   records — never by mutating a shared integer:
 *     - acquire(id): under the lock, prune dead holders, and if
 *       liveHolders < cap append `{id, pid, hostname, heartbeat}` (atomic
 *       temp+rename) → true; else false.
 *     - release(id): under the lock, remove THIS id.
 *   Crash-safe by construction: a double-release is a no-op (id already gone),
 *   a pid-reuse can't steal a slot (unique id, not pid), a partial write is
 *   discarded (temp+rename), a crashed holder is reclaimed by prune-dead
 *   (pid not alive AND heartbeat stale, on THIS host only).
 *
 * HOST-LOCAL-LOCK CONTRACT (mirrors ResumeQueue.ts, the 2026-06-15 lesson):
 *   - A FOREIGN-hostname holder is NEVER pruned/reclaimed (refuse-loud — a
 *     pid check is meaningless cross-host on a shared volume).
 *   - A `df -P` host-local-disk confirmation gates reclaim (fail-closed: if we
 *     cannot positively confirm the holders file is on a local disk, we NEVER
 *     prune a holder — we only ever decline to reclaim, never decline to bound).
 *
 * BOUNDED INGRESS (P3) lives in the wrapper (SpawnCapIntelligenceProvider) via
 * poll-retry against `acquire()` — this module is the pure counting primitive.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  atomicWriteFileSync,
  classifyDfSourceLocal,
  legacyPidDeathLockReclaim,
  probeDfHostLocal,
  pruneHolders,
  releaseLock,
  tryTakeLockOnce,
  type ReclaimContext,
} from './hostSemaphoreCore.js';
import { isAlive } from './ProjectRoundLock.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import {
  CEILING_MIN,
  DEFAULT_CAP,
  HEARTBEAT_MS_DEFAULT,
  LEASE_INTERVALS,
  appendPressureSample,
  clampHeartbeatMs,
  clampReserveShare,
  classifyRow,
  compactRows,
  computeEffectiveCap,
  certifyHolders,
  hostCeilingFromMemory,
  hostPressureTier,
  parseCapsFile,
  type CapDeclaration,
  type CapsFile,
  type CeilingSource,
  type Certification,
  type DeclarationSource,
  type EffectiveCapSource,
  type Enforces,
  type PressureSample,
  type PressureTier,
  type RowLiveness,
} from './hostSpawnDeclarations.js';
import type { NativeMemoryPressure } from './machineLoadReport.js';

// Re-export: classifyDfSourceLocal moved to hostSemaphoreCore (the §2.1
// extraction) but remains part of this module's public export surface.
export { classifyDfSourceLocal };

/** Thrown inside the lock when the holders file is present but unparseable after one re-read (it has been quarantined). */
export class HoldersUnreadableError extends Error {
  readonly holdersUnreadable = true as const;
  constructor(readonly path: string) {
    super(`holders file unreadable and quarantined: ${path}`);
    this.name = 'HoldersUnreadableError';
  }
}

/** The recovery marker (`~/.instar/host-spawn-recount.json`): the recount barrier, independent of the caps file. */
export interface RecountMarker {
  recountSince: number;
  by: number;
  quarantined: string;
  participants: Array<{ pid: number; bootId: string }>;
}

/** Why an acquire was refused (docs/specs/host-wide-spawn-cap.md D1.4). */
export type SpawnRefusal =
  | 'cap-full' | 'lock-timeout' | 'pressure-frozen' | 'lane-ceiling' | 'waiters-full' | 'holders-unreadable' | 'recount';

/**
 * Host-wide shared cap (docs/specs/host-wide-spawn-cap.md D1). Set ONLY on the primary
 * semaphore (the one `getHostSpawnSemaphore()` returns); the recovery slot and every test
 * instance without it behave exactly as before (own cap, own reservation).
 */
export interface SharedCapDeps {
  /** Sibling of the holders file by default: `~/.instar/host-spawn-caps.json`. */
  capsPath?: string;
  /** `~/.instar/host-spawn-ceiling.json` (D1.2); absent file = no operator override. */
  ceilingPath?: string;
  agentId: string;
  instarVersion: string;
  /** Which tier `resolveSpawnCap` took for the own cap (a default-source row never sets the number). */
  source: DeclarationSource;
  /** `own` when the kill switch is set: the process enforces only its own value and fails certification. */
  enforces?: Enforces;
  /** `intelligence.spawnCap.declarationHeartbeatMs`, clamped to [30 s, 300 s]. */
  heartbeatMs?: number;
  /** `intelligence.spawnCap.reserveShare`, clamped to [0.25, 0.75]. */
  reserveShare?: number;
  /** Physical memory for the ceiling; default `os.totalmem()`. */
  totalMemBytes?: number;
  bootId?: string;
  startedAt?: number;
  pid?: number;
  /** The server's native memory-pressure reader (absent on a process without a sampler). */
  pressureRead?: () => NativeMemoryPressure | null;
  /** Audit sink (`logs/spawn-cap.jsonl`); absent ⇒ rows are dropped. */
  audit?: (row: Record<string, unknown>) => void;
}

/** What one acquire saw as the host's effective numbers (also the lock-free `peek()` view). */
export interface EffectiveView {
  effectiveCap: number;
  effectiveCapSource: EffectiveCapSource;
  ownCap: number;
  ceiling: number;
  hostCeiling: number;
  /** `floor-unreadable` when the ceiling file is present but unreadable and no value was ever read (D1.2). */
  ceilingSource: CeilingSource;
  operatorCeiling: number | null;
  /** D1.2: the ceiling file is present but unreadable; `operatorCeiling` is the last known value (or the floor). */
  ceilingUnreadable: boolean;
  ri: number;
  rb: number;
  pressureTier: PressureTier;
  declarations: number;
  foreignDeclarations: number;
  staleLiveDeclarations: number;
  declarationsIgnored: number;
  setBy: { agentId: string; pid: number } | null;
  aboveCeiling: Array<{ pid: number; requested: number; counted: number }>;
  /** D1.4 certification: is every live holder's pid backed by a live `shared` declaration? */
  certification: Certification;
  /** `partial` whenever the host is not certified (D2 §Status): the reserve protects only the declared holders. */
  reservationState: 'full' | 'partial';
}

/** One live holder of a spawn slot. */
/**
 * The two reservation lanes (F5, docs/specs/spawn-cap-interactive-priority.md).
 * `interactive` = a synchronous, user-blocking call (the operator-facing tone gate);
 * `background` = everything else (sentinels/sweeps/reflectors). A holder with no
 * lane, or an unrecognized value, is classified `background` (equality, never parse —
 * a garbage value can never consume the protected interactive reserve).
 */
export type SpawnLane = 'interactive' | 'background';

export interface SpawnHolder {
  /** Unique per-acquire id (NOT the pid — pid-reuse must not steal a slot). */
  id: string;
  pid: number;
  hostname: string;
  /** ms epoch of the last heartbeat (acquire time, refreshed by long holders). */
  heartbeat: number;
  /**
   * F5 reservation lane (OPTIONAL — never part of isWellFormedHolder, so a record
   * with a missing/garbage lane is NEVER dropped; it is counted as `background`).
   * Written only when interactive-priority is enabled; absent otherwise (the
   * disabled state writes a byte-identical holder file).
   */
  lane?: SpawnLane;
}

/**
 * F5 symmetric reservation knobs. `Ri` slots are reserved for the interactive lane,
 * `Rb` for background, both WITHIN the existing total cap `N` (never raising it).
 * Clamped so `0 ≤ Ri`, `0 ≤ Rb`, `Ri + Rb ≤ N − 1` (≥1 always-contended slot).
 */
export interface InteractivePriorityConfig {
  enabled: boolean;
  /** interactive reserve (clamped to [0, N-1]). */
  ri: number;
  /** background reserve (clamped to [0, N-1-Ri]). */
  rb: number;
}

/**
 * Resolve+clamp `Ri`/`Rb` against the effective cap `N`. Uses `Number.isFinite` and
 * `>= 0` (NOT the cap's `> 0`) so a legitimate 0 is preserved; NaN/negative fall to
 * the default. Interactive reserve is honored first (documented priority), background
 * takes the remainder — guaranteeing both bands and ≥1 contended slot for any N ≥ 1.
 */
export function clampInteractiveReserves(
  cap: number,
  ri: number | undefined,
  rb: number | undefined,
): { ri: number; rb: number } {
  const n = Number.isFinite(cap) && cap > 0 ? Math.floor(cap) : 8;
  const riReq = Number.isFinite(ri) && (ri as number) >= 0 ? Math.floor(ri as number) : 2;
  const rbReq = Number.isFinite(rb) && (rb as number) >= 0 ? Math.floor(rb as number) : 2;
  const clampedRi = Math.max(0, Math.min(riReq, n - 1));
  const clampedRb = Math.max(0, Math.min(rbReq, n - 1 - clampedRi));
  return { ri: clampedRi, rb: clampedRb };
}

interface HoldersFile {
  version: 1;
  holders: SpawnHolder[];
}

/** Heartbeat staleness window. A holder is reclaimed only when its pid is dead
 * (PRIMARY signal) AND its heartbeat is older than this (SECONDARY signal) AND
 * the holders file is df-confirmed host-local — an AND conjunction (see the
 * authoritative ReclaimPolicy contract in hostSemaphoreCore.ts). Kept long
 * (a slow `claude -p` cold-start + run can legitimately exceed a minute); a
 * live-pid holder is NEVER reclaimed regardless of heartbeat. */
export const HOLDER_STALE_MS = 5 * 60_000;

/**
 * FD1 (from ResumeQueue) — is `p` on a HOST-LOCAL filesystem? FAIL-CLOSED:
 * anything we cannot positively confirm as local returns false, so a holder on
 * a genuine shared/network volume is NEVER reclaimed (the two-hosts-one-volume
 * corruption the host-lock invariant protects against). `df -P` device-column
 * classification — re-implemented here (not imported from monitoring/) so
 * core/ never depends on monitoring/.
 */
export function isPathHostLocalDefault(p: string): boolean {
  // Delegates to the extracted core probe (lint-allow-sync-spawn there: a
  // bounded 3s one-shot, run ONCE per process and then MEMOIZED by
  // HostSpawnSemaphore._fsLocalCache — never on the hot acquire() fan-out
  // path). FAIL-CLOSED: a failed probe reads as not-local (never reclaim on
  // doubt). NOTE: the memoize-a-failed-probe behavior is a §1.2-identified
  // defect (a df timeout under load disables reclaim for the process
  // lifetime); fixing it is part of the tracked spawn-lane back-port — the
  // extraction preserves behavior byte-for-byte.
  return probeDfHostLocal(p);
}

export interface HostSpawnSemaphoreDeps {
  /** Absolute path to the holders file. Default `~/.instar/host-spawn-holders.json`. */
  holdersPath?: string;
  /** Concurrent-spawn cap. Default resolved by `resolveSpawnCap()`. */
  cap?: number;
  now?: () => number;
  hostname?: () => string;
  /** pid liveness probe (tests override). */
  pidAlive?: (pid: number) => boolean;
  /** Host-local FS probe (tests override; default `isPathHostLocalDefault`). */
  isPathHostLocal?: (p: string) => boolean;
  /** Unique-id generator (tests override for determinism). */
  genId?: () => string;
  /**
   * F5 interactive-priority reservation. When `enabled:false` (or absent), `acquire`
   * ignores the lane and is byte-identical to the all-or-nothing cap (no `lane` is
   * written to holders). When enabled, the symmetric reserve in §C applies.
   */
  interactivePriority?: InteractivePriorityConfig;
  /** Host-wide shared cap (D1). Primary semaphore only; absent ⇒ today's per-process behaviour. */
  sharedCap?: SharedCapDeps;
}

/**
 * Resolve the concurrent-spawn cap. Precedence (D-CAP):
 *   INSTAR_HOST_SPAWN_MAX env  >  config intelligence.spawnCap.maxConcurrent  >  8.
 * A safety FLOOR — read with a plain `??` default, NEVER resolveDevAgentGate
 * (it is ON by default, ships never-dark). A non-positive / non-finite value
 * is ignored (falls through to the next source) so a typo can't disable the cap.
 */
export function resolveSpawnCap(configCap?: number, env: NodeJS.ProcessEnv = process.env): number {
  const fromEnv = env['INSTAR_HOST_SPAWN_MAX'];
  if (fromEnv !== undefined) {
    const n = Number(fromEnv);
    if (Number.isFinite(n) && n > 0) return Math.floor(n);
  }
  if (typeof configCap === 'number' && Number.isFinite(configCap) && configCap > 0) {
    return Math.floor(configCap);
  }
  return 8;
}

/**
 * Resolve the bounded-acquire poll budget in ms (P3). Precedence (D-CAP):
 *   INSTAR_SPAWN_ACQUIRE_MS env  >  config intelligence.spawnCap.acquireMs  >  5000.
 * Read with a plain `??` default (safety floor, never resolveDevAgentGate).
 */
export function resolveSpawnAcquireMs(configMs?: number, env: NodeJS.ProcessEnv = process.env): number {
  const fromEnv = env['INSTAR_SPAWN_ACQUIRE_MS'];
  if (fromEnv !== undefined) {
    const n = Number(fromEnv);
    if (Number.isFinite(n) && n >= 0) return Math.floor(n);
  }
  if (typeof configMs === 'number' && Number.isFinite(configMs) && configMs >= 0) {
    return Math.floor(configMs);
  }
  return 5000;
}

/**
 * Resolve the concurrent-pollers ceiling (P3). Precedence (D-CAP):
 *   INSTAR_SPAWN_WAITERS_MAX env  >  config intelligence.spawnCap.waitersMax  >  64.
 */
export function resolveSpawnWaitersMax(configMax?: number, env: NodeJS.ProcessEnv = process.env): number {
  const fromEnv = env['INSTAR_SPAWN_WAITERS_MAX'];
  if (fromEnv !== undefined) {
    const n = Number(fromEnv);
    if (Number.isFinite(n) && n > 0) return Math.floor(n);
  }
  if (typeof configMax === 'number' && Number.isFinite(configMax) && configMax > 0) {
    return Math.floor(configMax);
  }
  return 64;
}

export interface SpawnSemaphoreStatus {
  cap: number;
  /** Live holders after pruning, this host + foreign. */
  liveHolders: number;
  /** Holders whose hostname is THIS host. */
  localHolders: number;
  /** Holders whose hostname is a DIFFERENT host (never reclaimed). */
  foreignHolders: number;
  holdersPath: string;
  /** F5: interactive-priority reservation state. `enabled:false` ⇒ ri/rb 0 and the
   * lane counts are over whatever lanes the holders carry (all background when off). */
  interactivePriority: { enabled: boolean; ri: number; rb: number };
  /** Live holders classified `interactive` (equality; everything else is background). */
  liveInteractive: number;
  liveBackground: number;
  /** D1: the host view (present only on a semaphore built with `sharedCap`). */
  shared?: EffectiveView;
}

/**
 * Host-wide counting semaphore over LLM-subprocess spawns. One instance per
 * process is fine — the cross-process coordination is the file + flock, not
 * the object. Stateless beyond the file.
 */
export class HostSpawnSemaphore {
  private readonly holdersPath: string;
  private readonly cap: number;
  private readonly now: () => number;
  private readonly host: string;
  private readonly pidAlive: (pid: number) => boolean;
  private readonly isPathHostLocal: (p: string) => boolean;
  private readonly genId: () => string;
  /** F5 reservation config (resolved+clamped once at construction against the OWN cap). */
  private readonly priority: { enabled: boolean; ri: number; rb: number };
  /** Memoized host-local determination (a fixed path's FS type can't change at
   * runtime; the `df -P` probe is expensive + synchronous, so it runs ONCE per
   * instance — never per acquire() on the hot fan-out path). */
  private _fsLocalCache: boolean | undefined;

  // ── D1 shared cap (present only when built with `sharedCap`) ──
  private readonly shared: (SharedCapDeps & {
    capsPath: string; ceilingPath: string; enforces: Enforces; heartbeatMs: number; reserveShare: number;
    bootId: string; startedAt: number; pid: number; ownCeiling: number;
  }) | null;
  /** The ids this process holds right now, with the lane each was admitted under (its own grants, for
   *  `liveHolders`, the recount, and the re-assert on every lock entry). */
  private readonly grants = new Map<string, SpawnLane | undefined>();
  /** Parsed caps file served from memory while the file's (mtime, size, inode) is unchanged. */
  private capsCache: { key: string; file: CapsFile; ignored: number; versionAhead: boolean } | null = null;
  /** D1.4 last-known-good shared max while the caps file is unreadable. */
  private lastGood: { sharedMax: number; at: number } | null = null;
  /** D1.4: after a caps-file self-heal (own row only), the last-known-good max bridges the number
   *  until the peers have re-declared (two heartbeats), so a heal never reproduces the incident. */
  private lkgBridgeUntil = 0;
  /** D1.4 heal brakes: no retry before this time; backoff 1 → 2 → 4 min, then every 5 min; reset by the first successful read. */
  private healNotBefore = 0;
  private healBackoffMs = 60_000;
  /** D1.2: the last operator ceiling read successfully (`null` = file absent, no override);
   *  `undefined` = never read successfully (a cold start meeting an unreadable file runs at the floor). */
  private lastKnownCeiling: number | null | undefined = undefined;
  /** D3: refusals since boot by `${lane}:${reason}` (the per-shed counters); audit rows debounced per key. */
  private readonly refused = new Map<string, number>();
  private readonly refusalAuditAt = new Map<string, number>();
  private declared = false;
  private pressureSamples: PressureSample[] = [];
  private lastEffective: { cap: number; source: EffectiveCapSource } | null = null;
  private lastEffectiveAuditAt = 0;
  private readonly auditedOnce = new Set<string>();
  /** The view the last `acquire()` computed (status/peek reuse it between reads). */
  private lastView: EffectiveView | null = null;

  constructor(deps: HostSpawnSemaphoreDeps = {}) {
    this.holdersPath = deps.holdersPath ?? defaultHoldersPath();
    this.cap = deps.cap ?? resolveSpawnCap();
    this.now = deps.now ?? (() => Date.now());
    this.host = (deps.hostname ?? (() => os.hostname()))();
    this.pidAlive = deps.pidAlive ?? isAlive;
    this.isPathHostLocal = deps.isPathHostLocal ?? isPathHostLocalDefault;
    this.genId =
      deps.genId ??
      (() => `${this.host}:${process.pid}:${this.now().toString(36)}:${Math.random().toString(36).slice(2, 10)}`);
    const ip = deps.interactivePriority;
    if (ip && ip.enabled === true) {
      const { ri, rb } = clampInteractiveReserves(this.cap, ip.ri, ip.rb);
      this.priority = { enabled: true, ri, rb };
    } else {
      this.priority = { enabled: false, ri: 0, rb: 0 };
    }
    const sc = deps.sharedCap;
    if (sc) {
      const dir = path.dirname(this.holdersPath);
      this.shared = {
        ...sc,
        capsPath: sc.capsPath ?? path.join(dir, 'host-spawn-caps.json'),
        ceilingPath: sc.ceilingPath ?? path.join(dir, 'host-spawn-ceiling.json'),
        enforces: sc.enforces ?? 'shared',
        heartbeatMs: clampHeartbeatMs(sc.heartbeatMs),
        reserveShare: clampReserveShare(sc.reserveShare),
        bootId: sc.bootId ?? Math.random().toString(36).slice(2, 14).padEnd(12, '0'),
        startedAt: sc.startedAt ?? this.now() - Math.floor(process.uptime() * 1000),
        pid: sc.pid ?? process.pid,
        ownCeiling: hostCeilingFromMemory(sc.totalMemBytes ?? os.totalmem()).ceiling,
      };
    } else {
      this.shared = null;
    }
  }

  /** The cap this process enforces: the host's effective cap when shared, else its own. */
  getCap(): number {
    if (!this.shared) return this.cap;
    return (this.lastView ?? this.viewLockFree()).effectiveCap;
  }

  /** This process's own resolved cap (D1.3 `ownCap`). */
  getOwnCap(): number {
    return this.cap;
  }

  /** The holders file this instance coordinates on. */
  getHoldersPath(): string {
    return this.holdersPath;
  }

  /** F5: is interactive-priority reservation active on this instance? With the shared cap
   * the HOST reserve counts: one process with the reservation off still honours its peers'. */
  interactivePriorityEnabled(): boolean {
    if (this.priority.enabled) return true;
    if (!this.shared) return false;
    const v = this.lastView ?? this.viewLockFree();
    return v.ri > 0 || v.rb > 0;
  }

  /** D1: the host view without the lock (served from the caches; never throws). */
  sharedView(): EffectiveView | null {
    if (!this.shared) return null;
    return this.viewLockFree();
  }

  /**
   * Try to take a slot under id `id`. Returns true if a slot was appended
   * (liveHolders < cap after pruning), false if the host is at the cap.
   * Holds the exclusive flock for the whole read-prune-decide-write window.
   */
  acquire(id: string, lane: SpawnLane = 'background'): boolean {
    return this.tryAcquire(id, lane).ok;
  }

  /**
   * `acquire()` with the reason it refused (D1.4). The boolean contract of `acquire()` is
   * unchanged for every existing caller; a lock timeout is no longer reported as a full cap.
   */
  tryAcquire(id: string, lane: SpawnLane = 'background'): { ok: boolean; reason?: SpawnRefusal } {
    const r = this.withLock<{ ok: boolean; reason?: SpawnRefusal }>(() => {
      let file: HoldersFile;
      try {
        file = this.readHolders();
      } catch (e) {
        if (e instanceof HoldersUnreadableError) return { ok: false, reason: 'holders-unreadable' as const };
        throw e;
      }
      const live = this.pruneDead(file.holders);
      // D1.1 "re-append on every lock entry": a grant this process holds that the file no longer
      // carries (a fresh file after a quarantine, or a deleted file) goes back in — and is WRITTEN
      // before any count or any row stamp, so a `recount` refusal below never leaves the file short.
      if (this.reassertGrants(live)) this.writeHolders({ version: 1, holders: live });
      // D1.1 recount barrier: while a quarantine window is open, re-assert our own holders and
      // refuse every admission until every participant has done the same (or died).
      if (this.recountBarrier(live)) return { ok: false, reason: 'recount' as const };
      // D1: the numbers this acquire enforces — the host's effective cap and reserves when
      // shared (read under the SAME lock, from the cached caps file), else this process's own.
      const eff = this.shared ? this.viewLocked(live) : null;
      const cap = eff ? eff.effectiveCap : this.cap;
      const reserveOn = eff ? (eff.ri > 0 || eff.rb > 0 || this.priority.enabled) : this.priority.enabled;
      const ri = eff ? eff.ri : this.priority.ri;
      const rb = eff ? eff.rb : this.priority.rb;
      const liveInteractive = live.filter((h) => h.lane === 'interactive').length;
      const liveBackground = live.length - liveInteractive;
      // The OOM floor — UNCONDITIONAL first predicate of every lane. Never raised by
      // the reservation; the reserve only SUBDIVIDES within `cap`.
      if (live.length >= cap) {
        this.writeHolders({ version: 1, holders: live });
        return { ok: false, reason: 'cap-full' };
      }
      // D1.3 pressure: at `warn`/`critical` BACKGROUND admission is frozen at the live
      // background count; the interactive predicate is unchanged (a reply is never
      // refused by pressure alone, and a host under pressure never grows its background load).
      if (eff && lane !== 'interactive' && (eff.pressureTier === 'warn' || eff.pressureTier === 'critical')) {
        this.writeHolders({ version: 1, holders: live });
        return { ok: false, reason: 'pressure-frozen' };
      }
      // F5 symmetric reservation (over the SAME pruned `live` set, this critical
      // section). Counts are equality-based: a missing/garbage lane → background, so a
      // malformed holder can never consume the protected interactive reserve.
      if (reserveOn) {
        if (lane === 'interactive') {
          if (liveInteractive >= cap - rb) {
            this.writeHolders({ version: 1, holders: live });
            return { ok: false, reason: 'lane-ceiling' };
          }
        } else if (liveBackground >= cap - ri) {
          this.writeHolders({ version: 1, holders: live });
          return { ok: false, reason: 'lane-ceiling' };
        }
      }
      // Crash-safe: an id already present (a retry that already landed) is a
      // no-op-append, not a duplicate slot.
      if (!live.some((h) => h.id === id)) {
        // The holder's pid is this process's (the shared-cap identity when injected, so a test can model two processes).
        const holder: SpawnHolder = { id, pid: this.shared?.pid ?? process.pid, hostname: this.host, heartbeat: this.now() };
        // Write `lane` ONLY when a reservation is active — the disabled state keeps the
        // holder file byte-identical to today (clean rollback / mixed-version safety).
        if (reserveOn) holder.lane = lane;
        live.push(holder);
      }
      this.writeHolders({ version: 1, holders: live });
      this.grants.set(id, reserveOn ? lane : undefined);
      // D1.1 "Declare on first ADMITTED acquire": a lazily reached process writes its row
      // once its first slot is granted (never on a refusal, never on every acquire).
      if (this.shared && !this.declared) this.declareLocked(live);
      return { ok: true };
    }, /* fallbackOnLockFail */ { ok: false, reason: 'lock-timeout' });
    if (!r.ok && r.reason) this.noteRefusal(lane, r.reason);
    return r;
  }

  /**
   * Release the slot held under `id`. A double-release / unknown id is a no-op. Never throws on
   * a corrupt holders file: the read quarantines it (lock held), the grant is already dropped
   * here, and the recount barrier re-asserts the remaining grants on the next lock entry.
   */
  release(id: string): void {
    this.grants.delete(id);
    this.withLock(() => {
      let file: HoldersFile;
      try {
        file = this.readHolders();
      } catch (e) {
        if (e instanceof HoldersUnreadableError) return undefined; // @silent-fallback-ok: quarantined + audited inside readHolders; the released id is gone with the file and nothing else can be counted from it
        throw e;
      }
      const remaining = file.holders.filter((h) => h.id !== id);
      // Opportunistically GC dead holders on release too (cheap, keeps the file small).
      const live = this.pruneDead(remaining);
      this.reassertGrants(live);
      this.writeHolders({ version: 1, holders: live });
      return undefined;
    }, /* fallbackOnLockFail */ undefined);
  }

  /** Refresh a long-held slot's heartbeat so a slow legit spawn is never reclaimed. */
  heartbeat(id: string): void {
    this.heartbeatAll([id]);
  }

  /**
   * D1.1 "One lock entry per tick": refresh every given holder AND (when shared) this
   * process's own declaration row — heartbeat, lease, `liveHolders`, pressure samples — in
   * ONE lock entry. The declaration heartbeat timer calls this with every id it holds.
   */
  heartbeatAll(ids: readonly string[]): void {
    const want = new Set(ids);
    this.withLock(() => {
      let file: HoldersFile;
      try {
        file = this.readHolders();
      } catch (e) {
        if (e instanceof HoldersUnreadableError) return undefined; // @silent-fallback-ok: quarantined + audited inside readHolders; the next lock entry re-asserts every grant under the recount barrier
        throw e;
      }
      let changed = false;
      for (const h of file.holders) {
        if (want.has(h.id)) {
          h.heartbeat = this.now();
          changed = true;
        }
      }
      const live = this.pruneDead(file.holders);
      // D1.1: a tick is a lock entry, so it re-appends every grant the file lost BEFORE the row is
      // refreshed — `holdersAssertedAt` is only ever stamped after the holders really are in the file.
      if (this.reassertGrants(live)) changed = true;
      if (changed) this.writeHolders({ version: 1, holders: live });
      if (this.shared && !this.recountBarrier(live)) this.declareLocked(live);
      return undefined;
    }, /* fallbackOnLockFail */ undefined);
  }

  /** D1: write this process's declaration row now (server boot). No-op without `sharedCap`. Never throws on a corrupt holders file. */
  declare(): void {
    if (!this.shared) return;
    this.withLock(() => {
      let file: HoldersFile;
      try {
        file = this.readHolders();
      } catch (e) {
        if (e instanceof HoldersUnreadableError) return undefined; // @silent-fallback-ok: quarantined + audited inside readHolders; declared on the next lock entry
        throw e;
      }
      const live = this.pruneDead(file.holders);
      if (this.reassertGrants(live)) this.writeHolders({ version: 1, holders: live });
      if (!this.recountBarrier(live)) this.declareLocked(live);
      return undefined;
    }, undefined);
  }

  /** D1: remove this process's row (shutdown). No-op without `sharedCap`. Never throws. */
  undeclare(): void {
    if (!this.shared) return;
    const sc = this.shared;
    this.withLock(() => {
      let parsed: { file: CapsFile; ignored: number; versionAhead: boolean } | null;
      try {
        parsed = this.readCapsLocked();
      } catch {
        return undefined; // @silent-fallback-ok: an unreadable caps file at shutdown is healed by the next writer; our row is retired by pid death
      }
      if (!parsed || parsed.versionAhead) return undefined;
      const rows = parsed.file.declarations.filter((r) => !(r.pid === sc.pid && r.bootId === sc.bootId));
      this.writeCaps({ version: 1, recountSince: parsed.file.recountSince, declarations: rows });
      this.declared = false;
      return undefined;
    }, undefined);
  }

  /**
   * D1.3: the server's sampler feeds its native memory-pressure tier here. Samples of one tier
   * are kept at most one per 5 s (below the sampler's 15 s cadence, so timer jitter never costs
   * the 2-of-3 quorum). Returns true when the TIER CHANGED, so the caller can push the row at
   * once (`declare()`) instead of waiting for the heartbeat.
   */
  notePressureSample(tier: NativeMemoryPressure | null): boolean {
    if (!this.shared || tier === null) return false;
    const last = this.pressureSamples[this.pressureSamples.length - 1];
    const changed = !!last && last.tier !== tier;
    if (last && last.tier === tier && this.now() - last.at < 5_000) return false;
    this.pressureSamples = appendPressureSample(this.pressureSamples, { tier, at: this.now() });
    return changed;
  }

  /** The ids this process holds right now (its own grants). */
  ownGrants(): string[] {
    return [...this.grants.keys()];
  }

  /** D3: refusals since this process started, by `${lane}:${reason}`. */
  refusedCounts(): Record<string, number> {
    return Object.fromEntries(this.refused);
  }

  /** D1.2: the operator ceiling file as it stands (null = no override), lock-free. An unreadable
   *  file reports the LAST KNOWN value (or the floor on a cold start) with `unreadable: true`. */
  operatorCeiling(): { operatorCeiling: number; by: 'operator' | 'agent'; agentId: string; at: number; unreadable?: true } | null {
    if (!this.shared) return null;
    let raw: string;
    try {
      raw = fs.readFileSync(this.shared.ceilingPath, 'utf-8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      return this.ceilingFallback();
    }
    try {
      const o = JSON.parse(raw) as Record<string, unknown>;
      const v = o?.operatorCeiling;
      if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < CEILING_MIN) return this.ceilingFallback();
      return { operatorCeiling: v, by: o.by === 'operator' ? 'operator' : 'agent', agentId: typeof o.agentId === 'string' ? o.agentId.slice(0, 64) : '', at: typeof o.at === 'number' ? o.at : 0 };
    } catch {
      return this.ceilingFallback(); // @silent-fallback-ok: D1.2 — an unreadable ceiling never fails upward: last known value, or the floor on a cold start
    }
  }

  /** D1.2 fallback for an unreadable ceiling file: the last known value, else the range floor; never "no override". */
  private ceilingFallback(): { operatorCeiling: number; by: 'operator' | 'agent'; agentId: string; at: number; unreadable: true } | null {
    const v = this.lastKnownCeiling === undefined ? CEILING_MIN : this.lastKnownCeiling;
    if (v === null) return null; // the last successful read was "no file": no override stays in force
    return { operatorCeiling: v, by: 'operator', agentId: '', at: 0, unreadable: true };
  }

  /**
   * D1.2: set (lower) or clear the operator ceiling, under the holders lock with a
   * read-compare-write (a stale write loses). The ROUTE owns the acceptance matrix (who may
   * lower, who may clear); this method only enforces the value range and records the principal.
   * Returns the new state, or a refusal reason.
   */
  setOperatorCeiling(value: number | null, principal: { by: 'operator' | 'agent'; agentId: string }, expectedCurrent?: number | null):
    { ok: true; operatorCeiling: number | null } | { ok: false; reason: 'not-shared' | 'out-of-range' | 'stale' | 'lock-timeout' } {
    if (!this.shared) return { ok: false, reason: 'not-shared' };
    const sc = this.shared;
    if (value !== null && (!Number.isSafeInteger(value) || value < 4 || value > sc.ownCeiling)) return { ok: false, reason: 'out-of-range' };
    const r = this.withLock<{ ok: true; operatorCeiling: number | null } | { ok: false; reason: 'stale' | 'lock-timeout' }>(() => {
      const cur = this.operatorCeiling()?.operatorCeiling ?? null;
      if (expectedCurrent !== undefined && expectedCurrent !== cur) return { ok: false, reason: 'stale' };
      if (value === null) {
        try { SafeFsExecutor.safeUnlinkSync(sc.ceilingPath, { operation: 'HostSpawnSemaphore.clearOperatorCeiling' }); } catch { /* @silent-fallback-ok: an already-absent file is the goal state */ }
      } else {
        this.ensureDir();
        atomicWriteFileSync(sc.ceilingPath, JSON.stringify({ operatorCeiling: value, by: principal.by, agentId: principal.agentId.slice(0, 64), at: this.now() }), { mode: 0o600, operation: 'HostSpawnSemaphore.setOperatorCeiling' });
      }
      this.auditShared({ event: 'spawn-cap-operator-ceiling', from: cur, to: value, by: principal.by, agentId: principal.agentId.slice(0, 64) });
      this.lastKnownCeiling = value;
      this.lastView = null;
      return { ok: true, operatorCeiling: value };
    }, { ok: false, reason: 'lock-timeout' });
    return r;
  }

  /** D1.2: this process's computed host ceiling (memory formula), or null when not shared. */
  ownCeiling(): number | null {
    return this.shared?.ownCeiling ?? null;
  }

  /**
   * LOCK-FREE peek: live-holder count after an in-memory prune, WITHOUT the
   * file lock and WITHOUT writing the holders file. For periodic samplers
   * (the 15 s machine load report) that must never spin on the lock or inflate
   * event-loop lag under spawn contention — `status()` takes the lock and
   * rewrites the file, which is right for the route but wrong on a timer.
   * Best-effort: never throws (a read error reports zero holders).
   */
  peek(): { cap: number; liveHolders: number; ownCap: number; effectiveCapSource?: EffectiveCapSource; holdersUnreadable?: true } {
    let live: SpawnHolder[] = [];
    let holdersUnreadable = false;
    try {
      live = this.pruneDead(this.readHolders(false).holders);
    } catch (e) {
      // @silent-fallback-ok: a peek is observability — a read error reports zero holders rather
      // than throwing into a sampler tick; an UNREADABLE file is flagged so a saturation reader
      // takes the safe side (the next lock holder quarantines it).
      live = [];
      holdersUnreadable = e instanceof HoldersUnreadableError;
    }
    const flag = holdersUnreadable ? { holdersUnreadable: true as const } : {};
    if (!this.shared) return { cap: this.cap, liveHolders: live.length, ownCap: this.cap, ...flag };
    const v = this.viewLockFree(live);
    return { cap: v.effectiveCap, liveHolders: live.length, ownCap: this.cap, effectiveCapSource: v.effectiveCapSource, ...flag };
  }

  /**
   * LOCK-FREE list of live holders (same prune and best-effort contract as
   * `peek()`). The recovery-slot owner uses it to release a holder whose
   * session has already ended (trustworthy-machine-load C2).
   */
  listHolders(): SpawnHolder[] {
    try {
      return this.pruneDead(this.readHolders(false).holders);
    } catch {
      // @silent-fallback-ok: observability read — an error reports no holders.
      return [];
    }
  }

  /** Read-only status (count of live holders after a prune). Best-effort: never throws. */
  status(): SpawnSemaphoreStatus {
    let live: SpawnHolder[] = [];
    try {
      live = this.withLock(() => {
        const file = this.readHolders();
        const pruned = this.pruneDead(file.holders);
        this.writeHolders({ version: 1, holders: pruned });
        return pruned;
      }, /* fallbackOnLockFail */ this.readHolders(false).holders);
    } catch {
      // @silent-fallback-ok: status is observability — a read error reports
      // zero holders rather than throwing into the /spawn-limiter route.
      live = [];
    }
    const localHolders = live.filter((h) => h.hostname === this.host).length;
    const liveInteractive = live.filter((h) => h.lane === 'interactive').length;
    const shared = this.shared ? this.viewLockFree(live) : null;
    return {
      cap: shared ? shared.effectiveCap : this.cap,
      liveHolders: live.length,
      localHolders,
      foreignHolders: live.length - localHolders,
      holdersPath: this.holdersPath,
      interactivePriority: shared
        ? { enabled: shared.ri > 0 || shared.rb > 0 || this.priority.enabled, ri: shared.ri, rb: shared.rb }
        : { ...this.priority },
      liveInteractive,
      liveBackground: live.length - liveInteractive,
      ...(shared ? { shared } : {}),
    };
  }

  // ── D1 shared-cap internals ───────────────────────────────────────

  /** The caps file's (mtime, size, inode) key; null when the file is ABSENT (ENOENT). Any other
   *  stat failure (EPERM bursts, EIO) THROWS so the caller takes the D1.4 unreadable path — a
   *  permission error must never read as "no peers declared" (that is the incident shape). */
  private capsStatKey(): string | null {
    try {
      const st = fs.statSync(this.shared!.capsPath, { bigint: true });
      return `${st.mtimeNs}:${st.size}:${st.ino}`;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
  }

  /**
   * D1.1 "re-append on every lock entry": every grant this process still holds that `live` no
   * longer carries goes back in (with the lane it was admitted under). Mutates `live`; returns
   * true when something was appended (the caller writes the file).
   */
  private reassertGrants(live: SpawnHolder[]): boolean {
    const mine = this.shared?.pid ?? process.pid;
    let changed = false;
    for (const [id, lane] of this.grants) {
      if (live.some((h) => h.id === id)) continue;
      const h: SpawnHolder = { id, pid: mine, hostname: this.host, heartbeat: this.now() };
      if (lane) h.lane = lane;
      live.push(h);
      changed = true;
    }
    return changed;
  }

  /** D3 refusal counters + a per-key audit row at most once per 60 s (never one row per refusal). */
  private noteRefusal(lane: SpawnLane, reason: SpawnRefusal): void {
    const key = `${lane}:${reason}`;
    this.refused.set(key, (this.refused.get(key) ?? 0) + 1);
    if (!this.shared?.audit) return;
    const last = this.refusalAuditAt.get(key) ?? 0;
    if (this.now() - last < 60_000) return;
    this.refusalAuditAt.set(key, this.now());
    this.auditShared({ event: 'spawn-cap-refused', lane, reason, count: this.refused.get(key) });
  }

  /**
   * The caps file, parsed, served from memory while its (mtime, size, inode) is unchanged.
   * Returns null when the file is absent; THROWS when it is present but unparseable (the
   * caller applies D1.4: last-known-good, never an empty set).
   */
  private readCapsLocked(): { file: CapsFile; ignored: number; versionAhead: boolean } | null {
    const sc = this.shared!;
    const key = this.capsStatKey();
    if (key === null) return null;
    if (this.capsCache && this.capsCache.key === key) return this.capsCache;
    const raw = fs.readFileSync(sc.capsPath, 'utf-8');
    const parsed = parseCapsFile(raw, this.now());
    for (const m of parsed.malformed) {
      const pid = (m.row as { pid?: unknown } | null)?.pid;
      this.auditOnce(`ignored:${String(pid)}:${m.reason}`, { event: 'spawn-cap-declaration-ignored', pid, reason: m.reason });
    }
    this.capsCache = { key, file: parsed.file, ignored: parsed.malformed.length, versionAhead: parsed.versionAhead };
    // A successful read ends a heal episode (D1.4), whoever healed the file.
    this.healBackoffMs = 60_000;
    this.healNotBefore = 0;
    return this.capsCache;
  }

  /**
   * The operator ceiling file (D1.2). A confirmed-absent file is "no override" (null). A PRESENT
   * but unreadable file never fails upward: the LAST KNOWN value stays in force with no expiry;
   * a process that has never read it successfully (cold start) runs at the RANGE FLOOR. Under the
   * lock the unreadable bytes are COPIED aside (`.corrupt-<ts>`, ≤ 3 kept) and the file is left in
   * place — a rename would turn the next cold process's read into ENOENT, the one direction that
   * fails upward. Only an operator-session PATCH (which overwrites) restores a higher value.
   */
  private readCeilingState(lockHeld: boolean): { value: number | null; unreadable: boolean } {
    const sc = this.shared!;
    let raw: string;
    try {
      raw = fs.readFileSync(sc.ceilingPath, 'utf-8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') {
        this.lastKnownCeiling = null;
        return { value: null, unreadable: false };
      }
      return this.ceilingUnreadable(lockHeld);
    }
    let v: unknown;
    try {
      v = (JSON.parse(raw) as { operatorCeiling?: unknown })?.operatorCeiling;
    } catch {
      return this.ceilingUnreadable(lockHeld); // @silent-fallback-ok: classified as unreadable below — last known value or the floor, never "no override"
    }
    if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < CEILING_MIN) return this.ceilingUnreadable(lockHeld);
    this.lastKnownCeiling = v;
    return { value: v, unreadable: false };
  }

  private ceilingUnreadable(lockHeld: boolean): { value: number | null; unreadable: true } {
    const sc = this.shared!;
    if (lockHeld) {
      const copy = `${sc.ceilingPath}.corrupt-${this.now()}`;
      try {
        fs.copyFileSync(sc.ceilingPath, copy);
        const dir = path.dirname(sc.ceilingPath);
        const base = path.basename(sc.ceilingPath);
        const old = fs.readdirSync(dir).filter((f) => f.startsWith(`${base}.corrupt-`)).sort();
        for (const f of old.slice(0, Math.max(0, old.length - 3))) {
          SafeFsExecutor.safeUnlinkSync(path.join(dir, f), { operation: 'HostSpawnSemaphore.ceiling-quarantine:prune' });
        }
      } catch { /* @silent-fallback-ok: the copy is forensic; the floor rule below is what protects the host */ }
      this.auditOnce('ceiling-unreadable', { event: 'spawn-cap-file-quarantined', file: 'ceiling', copiedTo: copy, lastKnown: this.lastKnownCeiling ?? null });
    }
    const value = this.lastKnownCeiling === undefined ? CEILING_MIN : this.lastKnownCeiling;
    return { value, unreadable: true };
  }

  /** This process's own row as it stands now (the own values; never read from the file). */
  private ownRow(liveHoldersOfThisPid: number): CapDeclaration {
    const sc = this.shared!;
    const now = this.now();
    return {
      agentId: sc.agentId, pid: sc.pid, bootId: sc.bootId, hostname: this.host, instarVersion: sc.instarVersion,
      cap: this.cap, source: sc.source, enforces: sc.enforces, ceiling: sc.ownCeiling,
      reservation: { enabled: this.priority.enabled, ri: this.priority.ri, rb: this.priority.rb },
      ...(this.pressureSamples.length > 0 ? { pressure: [...this.pressureSamples] } : {}),
      liveHolders: liveHoldersOfThisPid, startedAt: sc.startedAt, declaredAt: now, heartbeat: now,
      expiresAt: now + LEASE_INTERVALS * sc.heartbeatMs, holdersAssertedAt: now,
    };
  }

  /** Rows + liveness for a computation: the file's rows with this process's own row substituted in. */
  private rowsWithOwn(fileRows: readonly CapDeclaration[], live: readonly SpawnHolder[]): { rows: CapDeclaration[]; liveness: Map<CapDeclaration, RowLiveness> } {
    const sc = this.shared!;
    const mine = live.filter((h) => h.pid === sc.pid).length;
    const rows = fileRows.filter((r) => !(r.pid === sc.pid && r.bootId === sc.bootId));
    const own = this.ownRow(mine);
    rows.push(own);
    const holderPids = new Set(live.map((h) => h.pid));
    const ctx = {
      nowMs: this.now(), hostname: this.host, pidAlive: this.pidAlive,
      dfLocal: this._fsLocalCache ?? false, holderPids, self: { pid: sc.pid, bootId: sc.bootId },
      holderStaleMs: HOLDER_STALE_MS,
    };
    const liveness = new Map(rows.map((r) => [r, classifyRow(r, rows, ctx)] as const));
    return { rows, liveness };
  }

  /** D1.3 for one acquire, under the lock. Falls to D1.4 last-known-good when the file is unreadable. */
  private viewLocked(live: readonly SpawnHolder[]): EffectiveView {
    let parsed: { file: CapsFile; ignored: number; versionAhead: boolean } | null = null;
    let unreadable = false;
    try {
      parsed = this.readCapsLocked();
    } catch {
      unreadable = true; // @silent-fallback-ok: D1.4 — an unreadable caps file keeps the last known good, never an empty set
      this.auditOnce('caps-unreadable', { event: 'spawn-cap-declarations-unreadable', path: this.shared!.capsPath });
    }
    if (unreadable) parsed = this.healCapsLocked(live);
    const view = this.compute(parsed?.file.declarations ?? [], live, parsed?.ignored ?? 0, unreadable && !parsed, true);
    this.lastView = view;
    this.noteEffectiveChanged(view);
    return view;
  }

  /**
   * D1.4 self-heal of an unreadable caps file, under the lock: the bytes are quarantined
   * (`.corrupt-<ts>`, ≤ 3 kept, audited) and the file is rewritten with ONLY this process's row;
   * the peers re-declare on their next heartbeat, and until then the last-known-good max bridges
   * the number (see `compute`) so the heal never reproduces the incident. Returns the fresh parse,
   * or null when the heal itself failed (the D1.4 last-known-good → own path then applies).
   */
  private healCapsLocked(live: readonly SpawnHolder[]): { file: CapsFile; ignored: number; versionAhead: boolean } | null {
    const sc = this.shared!;
    // Brakes (spec D1.4: 1 / 2 / 4 min, then every 5 min): a heal that failed is not retried on every
    // acquire of a fan-out; the next attempt waits the backoff; the first successful read resets it.
    if (this.now() < this.healNotBefore) return null;
    const target = `${sc.capsPath}.corrupt-${this.now()}`;
    try {
      fs.renameSync(sc.capsPath, target);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') {
        this.auditOnce('caps-heal-failed', { event: 'spawn-cap-declarations-heal-failed', path: sc.capsPath, code: (e as NodeJS.ErrnoException).code ?? null, retryInMs: this.healBackoffMs });
        this.healNotBefore = this.now() + this.healBackoffMs;
        this.healBackoffMs = this.healBackoffMs >= 4 * 60_000 ? 5 * 60_000 : this.healBackoffMs * 2;
        return null;
      }
    }
    try {
      const dir = path.dirname(sc.capsPath);
      const base = path.basename(sc.capsPath);
      const old = fs.readdirSync(dir).filter((f) => f.startsWith(`${base}.corrupt-`)).sort();
      for (const f of old.slice(0, Math.max(0, old.length - 3))) {
        SafeFsExecutor.safeUnlinkSync(path.join(dir, f), { operation: 'HostSpawnSemaphore.caps-quarantine:prune' });
      }
    } catch { /* @silent-fallback-ok: an unpruned quarantine copy is a few KiB; the bound is retried at the next quarantine */ }
    this.auditShared({ event: 'spawn-cap-file-quarantined', file: 'caps', quarantined: target });
    this.capsCache = null;
    const own = this.ownRow(live.filter((h) => h.pid === sc.pid).length);
    this.writeCaps({ version: 1, recountSince: null, declarations: [own] });
    this.declared = true;
    this.healBackoffMs = 60_000;
    this.healNotBefore = 0;
    this.lkgBridgeUntil = this.now() + 2 * sc.heartbeatMs;
    try {
      return this.readCapsLocked();
    } catch {
      return null; // @silent-fallback-ok: a file we just wrote and cannot read back is the EPERM class; D1.4 last-known-good → own applies
    }
  }

  /** Lock-free view for `peek()`/`status()`/`getCap()`: the same computation over the caches. */
  private viewLockFree(live?: readonly SpawnHolder[]): EffectiveView {
    const holders = live ?? (() => { try { return this.pruneDead(this.readHolders(false).holders); } catch { return [] as SpawnHolder[]; } })(); // @silent-fallback-ok: observability read
    let parsed: { file: CapsFile; ignored: number; versionAhead: boolean } | null = null;
    let unreadable = false;
    try {
      const key = this.capsStatKey();
      if (key !== null) {
        if (this.capsCache && this.capsCache.key === key) parsed = this.capsCache;
        else {
          const p = parseCapsFile(fs.readFileSync(this.shared!.capsPath, 'utf-8'), this.now());
          parsed = { file: p.file, ignored: p.malformed.length, versionAhead: p.versionAhead };
          this.capsCache = { key, ...parsed };
        }
      }
    } catch {
      unreadable = true; // @silent-fallback-ok: D1.4 — last known good, never an empty set
    }
    const view = this.compute(parsed?.file.declarations ?? [], holders, parsed?.ignored ?? 0, unreadable, false);
    this.lastView = view;
    return view;
  }

  private compute(fileRows: readonly CapDeclaration[], live: readonly SpawnHolder[], ignored: number, unreadable: boolean, lockHeld: boolean): EffectiveView {
    const sc = this.shared!;
    const ceilState = this.readCeilingState(lockHeld);
    const operatorCeiling = ceilState.value;
    // D1.2: a cold start meeting an unreadable ceiling file runs at the floor and says so.
    const ceilingSourceUnreadable: CeilingSource | null = ceilState.unreadable && this.lastKnownCeiling === undefined ? 'floor-unreadable' : null;
    if (unreadable) {
      // D1.4: min(ceiling, max(ownClamped, lastKnownGoodSharedMax)); a default-source own value never outranks.
      // A kill-switched process (`enforces: 'own'`) enforces min(ceiling, own) here too — the rollback lever
      // must hold whatever state the caps file is in.
      const ceiling = operatorCeiling !== null ? Math.min(sc.ownCeiling, operatorCeiling) : sc.ownCeiling;
      const own = sc.source === 'default' ? 0 : Math.min(this.cap, ceiling);
      const lkgFresh = this.lastGood && (this.now() - this.lastGood.at <= 10 * 60_000 || live.length > this.cap);
      const killSwitch = sc.enforces === 'own';
      const shared = killSwitch ? Math.max(1, this.cap) : (Math.max(own, lkgFresh ? this.lastGood!.sharedMax : 0) || DEFAULT_CAP);
      const effectiveCap = Math.min(ceiling, shared);
      const bound = ceilState.unreadable && effectiveCap === ceiling;
      return {
        effectiveCap,
        effectiveCapSource: killSwitch ? 'own:kill-switch' : bound ? 'ceiling-unreadable' : lkgFresh ? 'last-known-good' : 'own:unreadable',
        ownCap: this.cap,
        ceiling, hostCeiling: sc.ownCeiling,
        ceilingSource: ceilingSourceUnreadable ?? (operatorCeiling !== null && operatorCeiling < sc.ownCeiling ? 'operator-ceiling' : 'memory'),
        operatorCeiling, ceilingUnreadable: ceilState.unreadable, ri: this.priority.ri, rb: this.priority.rb,
        pressureTier: 'unknown', declarations: 0, foreignDeclarations: 0, staleLiveDeclarations: 0, declarationsIgnored: 0,
        setBy: null, aboveCeiling: [],
        // No rows readable: nothing is proven about any holder — and no holder is named "undeclared",
        // because the cause is the file, not an older process (the care row would say so otherwise).
        certification: { certified: false, undeclaredHolderPids: [], excludedHolderPids: [], ownEnforcerPids: [] },
        reservationState: 'partial',
      };
    }
    const { rows, liveness } = this.rowsWithOwn(fileRows, live);
    const e = computeEffectiveCap({
      rows, liveness, ownCeiling: sc.ownCeiling, operatorCeiling,
      own: { cap: this.cap, source: sc.source, enforces: sc.enforces }, reserveShare: sc.reserveShare,
    });
    // D1.4 bridge after a caps-file self-heal: until the peers have re-declared (two heartbeats),
    // the last-known-good max still counts, so the heal never drops the host to one agent's number.
    let effectiveCap = e.effectiveCap;
    let effectiveCapSource = e.effectiveCapSource;
    const bridging = this.lkgBridgeUntil > this.now() && this.lastGood && this.lastGood.sharedMax > e.sharedMax && sc.enforces !== 'own';
    if (bridging) {
      effectiveCap = Math.min(e.ceiling, this.lastGood!.sharedMax);
      if (effectiveCap > e.effectiveCap) effectiveCapSource = 'last-known-good';
    } else {
      this.lastGood = { sharedMax: e.sharedMax, at: this.now() };
    }
    if (ceilState.unreadable && effectiveCap === e.ceiling) effectiveCapSource = 'ceiling-unreadable';
    // D1.4 certification: the number is unchanged; an undeclared / excluded / self-enforcing holder
    // relabels it `shared:uncertified` (the kill-switch label stays first: the rollback lever reads as engaged).
    // A holder on this host whose pid is gone (heartbeat still fresh) is not a process to certify.
    const certification = certifyHolders(rows, liveness, live.filter((h) => h.hostname !== this.host || this.pidAlive(h.pid)).map((h) => h.pid));
    if (!certification.certified && effectiveCapSource !== 'own:kill-switch') effectiveCapSource = 'shared:uncertified';
    const liveRows = rows.filter((r) => liveness.get(r) === 'live');
    for (const a of e.aboveCeiling) this.auditOnce(`above:${a.pid}:${a.requested}`, { event: 'spawn-cap-declaration-above-ceiling', ...a });
    return {
      effectiveCap, effectiveCapSource, ownCap: this.cap,
      ceiling: e.ceiling, hostCeiling: e.hostCeiling, ceilingSource: ceilingSourceUnreadable ?? e.ceilingSource,
      operatorCeiling, ceilingUnreadable: ceilState.unreadable, ri: e.reserves.ri, rb: e.reserves.rb,
      pressureTier: hostPressureTier(liveRows, this.now()),
      declarations: liveRows.length,
      foreignDeclarations: rows.filter((r) => r.hostname !== this.host && liveness.get(r) === 'foreign-dead').length,
      staleLiveDeclarations: rows.filter((r) => liveness.get(r) === 'stale-live').length,
      declarationsIgnored: ignored, setBy: e.setBy, aboveCeiling: e.aboveCeiling,
      certification, reservationState: certification.certified ? 'full' : 'partial',
    };
  }

  /** Write (or refresh) this process's own row, compacting the file; the caller holds the lock. */
  private declareLocked(live: readonly SpawnHolder[]): void {
    const sc = this.shared!;
    if (sc.pressureRead) this.notePressureSample(sc.pressureRead());
    // D1.2: a lock-held read of the ceiling file (boot, every heartbeat) copies a damaged file aside.
    this.readCeilingState(true);
    let parsed: { file: CapsFile; ignored: number; versionAhead: boolean } | null = null;
    try {
      parsed = this.readCapsLocked();
    } catch {
      // D1.4 self-heal: quarantine the unreadable bytes and rewrite the file with ONLY our own row
      // (the peers re-declare within a heartbeat; the last-known-good max bridges until they do).
      this.auditOnce('caps-unreadable', { event: 'spawn-cap-declarations-unreadable', path: sc.capsPath });
      this.healCapsLocked(live);
      return;
    }
    if (parsed?.versionAhead) {
      this.auditOnce('version-ahead', { event: 'spawn-cap-declarations-version-ahead', path: sc.capsPath });
      return; // read-only for this process
    }
    const { rows, liveness } = this.rowsWithOwn(parsed?.file.declarations ?? [], live);
    const kept = compactRows(rows, liveness);
    this.writeCaps({ version: 1, recountSince: parsed?.file.recountSince ?? null, declarations: kept });
    this.declared = true;
  }

  private writeCaps(file: CapsFile): void {
    this.ensureDir();
    atomicWriteFileSync(this.shared!.capsPath, JSON.stringify(file), { mode: 0o600, operation: 'HostSpawnSemaphore.writeCaps' });
    this.capsCache = null; // the next read re-keys on the new stat
  }

  private noteEffectiveChanged(v: EffectiveView): void {
    const prev = this.lastEffective;
    if (prev && prev.cap === v.effectiveCap && prev.source === v.effectiveCapSource) return;
    this.lastEffective = { cap: v.effectiveCap, source: v.effectiveCapSource };
    if (!prev) return;
    if (this.now() - this.lastEffectiveAuditAt < 60_000) return; // debounced to one row per 60 s per process
    this.lastEffectiveAuditAt = this.now();
    this.shared?.audit?.({ event: 'spawn-cap-effective-changed', from: prev.cap, to: v.effectiveCap, source: v.effectiveCapSource });
  }

  private auditOnce(key: string, row: Record<string, unknown>): void {
    if (this.auditedOnce.has(key)) return;
    if (this.auditedOnce.size >= 256) this.auditedOnce.delete(this.auditedOnce.values().next().value as string); // LRU-ish bound
    this.auditedOnce.add(key);
    this.shared?.audit?.(row);
  }

  // ── Internals ─────────────────────────────────────────────────────

  /**
   * Prune dead holders. A holder is reclaimable ONLY if:
   *   - it is on THIS host (a foreign-hostname holder is NEVER reclaimed —
   *     refuse-loud — the cross-host shared-volume hazard), AND
   *   - its pid is no longer alive (PRIMARY signal), AND
   *   - its heartbeat is stale past HOLDER_STALE_MS (SECONDARY signal — a slow
   *     spawn whose pid is alive is NEVER reclaimed regardless of heartbeat).
   * AND a `df -P` host-local confirmation gates ALL reclaim (fail-closed: if we
   * cannot confirm the holders file is on a local disk, we keep ALL holders —
   * over-counting is the safe direction for a cap; it never under-bounds).
   */
  private pruneDead(holders: SpawnHolder[]): SpawnHolder[] {
    if (this._fsLocalCache === undefined) {
      this._fsLocalCache = this.isPathHostLocal(path.dirname(this.holdersPath));
    }
    const ctx: ReclaimContext = {
      nowMs: this.now(),
      hostname: this.host,
      pidAlive: this.pidAlive,
      dfLocal: this._fsLocalCache,
    };
    // The SPAWN-lane ReclaimPolicy (see the contract in hostSemaphoreCore.ts):
    // reclaim only when df-confirmed local AND this host AND pid dead AND
    // heartbeat stale — the AND conjunction; a foreign-hostname holder is
    // NEVER reclaimed, and when df can't confirm local, NOTHING is reclaimed
    // (fail-closed; over-counting is the safe direction for the OOM floor).
    return pruneHolders<SpawnHolder>(
      holders,
      isWellFormedHolder,
      (h, c) =>
        c.dfLocal &&
        h.hostname === c.hostname &&
        !c.pidAlive(h.pid) &&
        c.nowMs - h.heartbeat >= HOLDER_STALE_MS,
      ctx,
    );
  }

  /**
   * Read the holders file. A MISSING file is an empty set (the first acquire on a host). A
   * PRESENT but unparseable file is NEVER an empty set (docs/specs/host-wide-spawn-cap.md
   * D1.1, the foundation flaw this change fixes: counting from zero let twice the cap run):
   * it is re-read once after 50 ms, then QUARANTINED (recovery marker written FIRST, then the
   * file renamed `.corrupt-<ts>`, ≤ 3 kept) and `HoldersUnreadableError` is thrown so the
   * caller refuses THAT attempt `holders-unreadable`. The caller must hold the lock.
   */
  private readHolders(quarantine = true): HoldersFile {
    const parse = (): HoldersFile | 'missing' | 'corrupt' => {
      let raw: string;
      try {
        raw = fs.readFileSync(this.holdersPath, 'utf-8');
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return 'missing';
        return 'corrupt';
      }
      try {
        const obj = JSON.parse(raw);
        if (!obj || typeof obj !== 'object' || !Array.isArray(obj.holders)) return 'corrupt';
        return { version: 1, holders: obj.holders.filter(isWellFormedHolder) };
      } catch {
        return 'corrupt'; // @silent-fallback-ok: classified, re-read and quarantined below — never read as empty
      }
    };
    let r = parse();
    if (r === 'missing') return { version: 1, holders: [] };
    if (r === 'corrupt') {
      busyWaitMs(50); // one re-read: a writer's temp+rename is atomic, so a torn read is a reader-side race, not a corrupt file
      r = parse();
      if (r === 'missing') return { version: 1, holders: [] };
      if (r === 'corrupt') {
        // Only a LOCK holder may quarantine (rename); a lock-free reader just reports the state.
        if (quarantine) this.quarantineHolders();
        throw new HoldersUnreadableError(this.holdersPath);
      }
    }
    return r;
  }

  /** Quarantine the holders file (D1.1): marker FIRST (its own file), then the rename. Caller holds the lock. */
  private quarantineHolders(): void {
    const now = this.now();
    const marker = this.readMarker();
    if (!marker) {
      // Participants = every live-pid declaration at this moment (captured BEFORE the rename, so
      // the barrier never depends on the caps file); without declarations (the recovery slot)
      // the window closes by the holders' own stale bound.
      let participants: Array<{ pid: number; bootId: string }> = [];
      if (this.shared) {
        try {
          const parsed = this.readCapsLocked();
          const rows = parsed?.file.declarations ?? [];
          participants = rows.filter((d) => this.pidAlive(d.pid)).map((d) => ({ pid: d.pid, bootId: d.bootId }));
          if (!participants.some((p) => p.pid === this.shared!.pid)) participants.push({ pid: this.shared.pid, bootId: this.shared.bootId });
        } catch {
          participants = [{ pid: this.shared.pid, bootId: this.shared.bootId }]; // @silent-fallback-ok: an unreadable caps file still gets a barrier (ours); its own quarantine path runs on the next read
        }
      }
      this.writeMarker({ recountSince: now, by: this.shared?.pid ?? process.pid, quarantined: `${this.holdersPath}.corrupt-${now}`, participants });
    }
    const target = `${this.holdersPath}.corrupt-${now}`;
    try {
      fs.renameSync(this.holdersPath, target);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    }
    this.auditShared({ event: 'spawn-cap-file-quarantined', file: 'holders', quarantined: target, participants: marker?.participants.length ?? null });
    // Keep at most 3 quarantined copies (oldest removed).
    try {
      const dir = path.dirname(this.holdersPath);
      const base = path.basename(this.holdersPath);
      const old = fs.readdirSync(dir).filter((f) => f.startsWith(`${base}.corrupt-`)).sort();
      for (const f of old.slice(0, Math.max(0, old.length - 3))) {
        SafeFsExecutor.safeUnlinkSync(path.join(dir, f), { operation: 'HostSpawnSemaphore.quarantine:prune' });
      }
    } catch { /* @silent-fallback-ok: an unpruned quarantine copy is a few KiB; the bound is retried at the next quarantine */ }
  }

  private markerPath(): string {
    return path.join(path.dirname(this.holdersPath), this.shared ? 'host-spawn-recount.json' : `${path.basename(this.holdersPath)}.recount.json`);
  }

  /** The recovery marker, or null when no window is open. An unreadable marker is an OPEN window (rewritten fresh). */
  private readMarker(): RecountMarker | null {
    let raw: string;
    try {
      raw = fs.readFileSync(this.markerPath(), 'utf-8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      return this.freshMarker();
    }
    try {
      const o = JSON.parse(raw) as RecountMarker;
      if (!o || typeof o !== 'object' || !Number.isSafeInteger(o.recountSince) || !Array.isArray(o.participants)) return this.freshMarker();
      return { recountSince: o.recountSince, by: Number(o.by) || 0, quarantined: String(o.quarantined ?? ''), participants: o.participants.filter((p) => p && Number.isSafeInteger(p.pid) && typeof p.bootId === 'string') };
    } catch {
      return this.freshMarker(); // @silent-fallback-ok: an unreadable marker is read as an open window and rewritten fresh (D1.1)
    }
  }

  private freshMarker(): RecountMarker {
    let participants: Array<{ pid: number; bootId: string }> = [];
    if (this.shared) {
      try { participants = (this.readCapsLocked()?.file.declarations ?? []).filter((d) => this.pidAlive(d.pid)).map((d) => ({ pid: d.pid, bootId: d.bootId })); } catch { participants = []; } // @silent-fallback-ok: the caps file's own unreadable path handles itself
    }
    // This process is a participant too (as in quarantineHolders): a marker with no participants would close at once.
    const me = this.shared ? { pid: this.shared.pid, bootId: this.shared.bootId } : null;
    if (me && !participants.some((p) => p.pid === me.pid)) participants.push(me);
    const m: RecountMarker = { recountSince: this.now(), by: this.shared?.pid ?? process.pid, quarantined: '', participants };
    this.writeMarker(m);
    return m;
  }

  private writeMarker(m: RecountMarker): void {
    this.ensureDir();
    atomicWriteFileSync(this.markerPath(), JSON.stringify(m), { mode: 0o600, operation: 'HostSpawnSemaphore.writeMarker' });
  }

  private clearMarker(): void {
    try { SafeFsExecutor.safeUnlinkSync(this.markerPath(), { operation: 'HostSpawnSemaphore.recount-closed' }); } catch { /* @silent-fallback-ok: an already-removed marker is the goal state */ }
  }

  /**
   * D1.1 recount barrier, inside the lock, BEFORE any admission decision: while a window is open
   * every admission is refused until every participant has re-asserted its holders (or is dead
   * past the holders' stale bound). This process re-asserts its own grants and its row on every
   * lock entry during a window. Returns true when the barrier is OPEN (refuse), after re-asserting.
   */
  private recountBarrier(live: SpawnHolder[]): boolean {
    const marker = this.readMarker();
    if (!marker) return false;
    // Re-assert: every grant this process still holds goes back into the (fresh) holders file.
    if (this.reassertGrants(live)) this.writeHolders({ version: 1, holders: live });
    if (this.shared) this.declareLocked(live); // refreshes `holdersAssertedAt` for this process (its holders ARE in the file now)
    // Has every participant re-asserted since the window opened, or died past the holders' stale bound?
    let rows: readonly CapDeclaration[] = [];
    if (this.shared) {
      try { rows = this.readCapsLocked()?.file.declarations ?? []; } catch { rows = []; } // @silent-fallback-ok: no rows readable ⇒ nobody has provably re-asserted ⇒ the barrier stays
    }
    const settled = marker.participants.every((p) => {
      if (this.shared && p.pid === this.shared.pid && p.bootId === this.shared.bootId) return true; // we just re-asserted above
      const row = rows.find((r) => r.pid === p.pid && r.bootId === p.bootId);
      if (!this.pidAlive(p.pid)) {
        // Dead: its `claude -p` children can outlive it, so its charge stays until the holders'
        // stale bound has passed since its last heartbeat (or since the window opened, if its row is gone).
        return this.now() - (row?.heartbeat ?? marker.recountSince) >= HOLDER_STALE_MS;
      }
      // Strictly AFTER the marker: a row asserted in the same millisecond the window opened is not proof.
      return !!row && row.holdersAssertedAt !== null && row.holdersAssertedAt > marker.recountSince;
    });
    // Without declarations (the recovery slot) the window closes by the holders' own stale bound.
    const timeClosed = !this.shared && this.now() - marker.recountSince >= HOLDER_STALE_MS;
    if ((marker.participants.length > 0 && settled) || timeClosed) {
      this.clearMarker();
      this.auditShared({ event: 'spawn-cap-recount-closed', openedAt: marker.recountSince, participants: marker.participants.length });
      return false;
    }
    if (marker.participants.length === 0 && this.shared) {
      // A marker with no participants (written by an unreadable-caps path): ours is the only proof there is.
      this.clearMarker();
      return false;
    }
    return true;
  }

  private auditShared(row: Record<string, unknown>): void {
    this.shared?.audit?.(row);
  }

  private writeHolders(file: HoldersFile): void {
    this.ensureDir();
    // Extracted atomic temp+rename write (byte-identical body — the golden
    // test pins the on-disk format).
    atomicWriteFileSync(this.holdersPath, JSON.stringify(file), {
      mode: 0o600,
      operation: 'HostSpawnSemaphore.writeHolders',
    });
  }

  /**
   * Run `fn` while holding the exclusive atomically published lock on `<holdersPath>.lock`.
   * On a lock-contention failure (another process holds it), returns
   * `fallbackOnLockFail` — for `acquire`, fallback=false is the SAFE direction
   * (refuse the slot under contention rather than over-grant past the cap).
   * The lock is short-held (a file read + JSON parse + write) so contention is
   * brief; a crashed lock-holder's stale lock is reclaimed by pid-death.
   */
  private withLock<T>(fn: () => T, fallbackOnLockFail: T): T {
    this.ensureDir();
    const lockPath = `${this.holdersPath}.lock`;
    const deadline = this.now() + 2000; // bounded spin — never block the event loop forever
    // Spin-acquire the lock with a tiny busy-wait; the critical section is sub-ms.
    for (;;) {
      const res = tryTakeLockOnce(lockPath, JSON.stringify({ pid: process.pid, at: this.now() }));
      if (!res.ok) {
        if (res.reason === 'held') {
          // Lock held. SPAWN-lane lock-reclaim policy: reclaim when the
          // recorded holder pid is confirmed dead (legacy reclaim —
          // the test lane deliberately does NOT ride this, §2.1).
          if (legacyPidDeathLockReclaim(lockPath, this.pidAlive)) continue;
          if (this.now() >= deadline) return fallbackOnLockFail; // give up safely
          busyWaitTiny();
          continue;
        }
        // Any other open error — fail to the safe fallback rather than throw.
        return fallbackOnLockFail;
      }
      try {
        return fn();
      } finally {
        releaseLock(lockPath, res.fd, 'HostSpawnSemaphore.withLock:release');
      }
    }
  }

  private ensureDir(): void {
    const dir = path.dirname(this.holdersPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  }
}

/** Default holders file path: `~/.instar/host-spawn-holders.json` (host-local). */
export function defaultHoldersPath(): string {
  return path.join(os.homedir(), '.instar', 'host-spawn-holders.json');
}

function isWellFormedHolder(h: unknown): h is SpawnHolder {
  if (!h || typeof h !== 'object') return false;
  const r = h as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    typeof r.pid === 'number' &&
    typeof r.hostname === 'string' &&
    typeof r.heartbeat === 'number'
  );
}

/** A sub-millisecond busy-wait so the spin-lock doesn't peg a core. */
function busyWaitTiny(): void {
  busyWaitMs(1);
}

/** A bounded synchronous wait (the lock is held; `ms` is at most the 50 ms re-read gap). */
function busyWaitMs(ms: number): void {
  const end = Date.now() + Math.min(ms, 50);
  while (Date.now() < end) {
    /* spin */
  }
}

// ── Process-wide singleton ────────────────────────────────────────────
//
// The cross-process coordination is the FILE; this singleton just avoids
// re-resolving deps per call within one process. Config-cap is injected once
// at boot via `configureHostSpawnSemaphore`; absent that, the env/8 default holds.

let _singleton: HostSpawnSemaphore | null = null;
let _configuredCap: number | undefined;
let _configuredAcquireMs: number | undefined;
let _configuredWaitersMax: number | undefined;
let _configuredPriority: InteractivePriorityConfig | undefined;
let _configuredShared: Omit<SharedCapDeps, 'source'> | undefined;
let _heartbeatTimer: NodeJS.Timeout | null = null;
let _exitHookInstalled = false;

/** Operator config for the spawn cap (intelligence.spawnCap.*). All optional. */
export interface SpawnCapConfig {
  maxConcurrent?: number;
  acquireMs?: number;
  waitersMax?: number;
  /** F5 interactive-priority reservation (`intelligence.spawnCap.interactivePriority`).
   * `enabled` is resolved by the dev-agent gate at the caller (omitted from
   * ConfigDefaults); when absent here the reservation is OFF (byte-identical). */
  interactivePriority?: InteractivePriorityConfig;
  /**
   * D1 shared host cap (docs/specs/host-wide-spawn-cap.md). The `source` of the own cap is
   * derived here from the same precedence `resolveSpawnCap` uses (env > config > default), so
   * a default-source process never sets the host's number. Absent ⇒ per-process behaviour.
   */
  sharedCap?: Omit<SharedCapDeps, 'source'>;
}

/** Which tier `resolveSpawnCap` takes for this process (D1.1 `source`). */
export function spawnCapSource(configCap?: number, env: NodeJS.ProcessEnv = process.env): DeclarationSource {
  const fromEnv = env['INSTAR_HOST_SPAWN_MAX'];
  if (fromEnv !== undefined) {
    const n = Number(fromEnv);
    if (Number.isFinite(n) && n > 0) return 'env';
  }
  if (typeof configCap === 'number' && Number.isFinite(configCap) && configCap > 0) return 'config';
  return 'default';
}

/** `INSTAR_HOST_SPAWN_SHARED_CAP=off` is the env form of the kill switch (D1.4 rollback lever): the process enforces its own value. */
export function sharedCapEnvOff(env: NodeJS.ProcessEnv = process.env): boolean {
  const v = env['INSTAR_HOST_SPAWN_SHARED_CAP'];
  return v !== undefined && /^(off|0|false)$/i.test(v.trim());
}

/** The instar version for a process that was not configured by server boot (a CLI/helper): the nearest `instar` package.json. */
function instarVersionForDeclaration(): string {
  try {
    let dir = path.dirname(fileURLToPath(import.meta.url));
    for (let i = 0; i < 5; i++) {
      const pkgPath = path.join(dir, 'package.json');
      if (fs.existsSync(pkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as { name?: string; version?: string };
        if (pkg.name === 'instar' && typeof pkg.version === 'string') return pkg.version;
      }
      dir = path.dirname(dir);
    }
  } catch { /* @silent-fallback-ok: the row's version is attributive (mixed-version census); 0.0.0 is an honest "unknown" and parses */ }
  return '0.0.0';
}

/**
 * D1.1 "the lazy getter applies the default": a process that reaches the semaphore WITHOUT server
 * boot (`SpawnCapIntelligenceProvider` in a CLI, `grokSpawn`, the feedback executor, a job) still
 * reads and declares the SHARED number — otherwise the 8-vs-14 starvation shape persists for every
 * helper process. Its agent id is the agent home's name (what `projectName` is for a server here).
 */
function defaultSharedCapDeps(): Omit<SharedCapDeps, 'source'> {
  const raw = (process.env['INSTAR_AGENT_ID'] ?? process.env['INSTAR_PROJECT_NAME'] ?? path.basename(process.cwd())).toLowerCase();
  const agentId = /^[a-z0-9][a-z0-9_.-]{0,63}$/.test(raw) ? raw : 'cli';
  return { agentId, instarVersion: instarVersionForDeclaration() };
}

function buildSingleton(): HostSpawnSemaphore {
  const shared = _configuredShared ?? defaultSharedCapDeps();
  return new HostSpawnSemaphore({
    cap: resolveSpawnCap(_configuredCap),
    interactivePriority: _configuredPriority,
    sharedCap: { ...shared, source: spawnCapSource(_configuredCap), ...(sharedCapEnvOff() ? { enforces: 'own' as const } : {}) },
  });
}

/**
 * Inject the config-resolved spawn-cap knobs once at server boot (server.ts).
 * Idempotent: re-resolves the singleton so a later getter sees the configured
 * cap. The env vars still win inside the `resolve*` helpers.
 */
export function configureHostSpawnSemaphore(cfg?: SpawnCapConfig): void {
  _configuredCap = cfg?.maxConcurrent;
  _configuredAcquireMs = cfg?.acquireMs;
  _configuredWaitersMax = cfg?.waitersMax;
  _configuredPriority = cfg?.interactivePriority;
  _configuredShared = cfg?.sharedCap;
  _singleton = buildSingleton();
}

/** The process-wide semaphore. Lazily constructed with env/config/8 cap. */
export function getHostSpawnSemaphore(): HostSpawnSemaphore {
  if (!_singleton) _singleton = buildSingleton();
  return _singleton;
}

/**
 * D1.1: declare this process's row now and keep it fresh on the heartbeat timer (one lock
 * entry per tick refreshes every held slot and the own row). The timer is `unref()`'d so a
 * CLI one-shot still exits, and an exit hook removes the row. No-op without `sharedCap`.
 * Returns the interval in use (0 when not shared).
 */
export function startHostSpawnDeclarationHeartbeat(): number {
  const sem = getHostSpawnSemaphore();
  if (!_configuredShared) return 0;
  sem.declare();
  const everyMs = clampHeartbeatMs(_configuredShared.heartbeatMs ?? HEARTBEAT_MS_DEFAULT);
  if (_heartbeatTimer) clearInterval(_heartbeatTimer);
  _heartbeatTimer = setInterval(() => {
    try { getHostSpawnSemaphore().heartbeatAll(getHostSpawnSemaphore().ownGrants()); } catch { /* @silent-fallback-ok: a failed refresh is retried on the next tick; the row's lease covers five of them */ }
  }, everyMs);
  _heartbeatTimer.unref();
  if (!_exitHookInstalled) {
    _exitHookInstalled = true;
    process.on('exit', () => { try { _singleton?.undeclare(); } catch { /* @silent-fallback-ok: a row left behind is retired by liveness (pid dead) */ } });
  }
  return everyMs;
}

/** Stop the declaration heartbeat (server shutdown, tests). */
export function stopHostSpawnDeclarationHeartbeat(): void {
  if (_heartbeatTimer) clearInterval(_heartbeatTimer);
  _heartbeatTimer = null;
}

/** Config-aware acquire-budget resolver (env > injected config > 5000). */
export function configuredSpawnAcquireMs(): number {
  return resolveSpawnAcquireMs(_configuredAcquireMs);
}

/** Config-aware waiters-ceiling resolver (env > injected config > 64). */
export function configuredSpawnWaitersMax(): number {
  return resolveSpawnWaitersMax(_configuredWaitersMax);
}

/** Test seam — reset the singleton + injected config. */
export function _resetHostSpawnSemaphoreForTest(): void {
  stopHostSpawnDeclarationHeartbeat();
  _singleton = null;
  _configuredCap = undefined;
  _configuredAcquireMs = undefined;
  _configuredWaitersMax = undefined;
  _configuredPriority = undefined;
  _configuredShared = undefined;
}
