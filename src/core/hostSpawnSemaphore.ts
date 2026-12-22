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
 *   (dead local pid, with a stale heartbeat also required for legacy holders).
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

import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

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

// Re-export: classifyDfSourceLocal moved to hostSemaphoreCore (the §2.1
// extraction) but remains part of this module's public export surface.
export { classifyDfSourceLocal };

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

// Old writers reconstruct { version, holders } and idle servers have no holder.
// Keep both declarations and the recount deadline under the existing list lock.
interface Machine {
  caps: Record<string, number>;
  until: number;
}

const MAX_BYTES = 256 * 1024;
const RECOUNT_MS = 5000;

function readJson(file: string): unknown {
  let fd: number;
  try {
    fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK | fs.constants.O_NOFOLLOW);
  } catch (err) {
    // @silent-fallback-ok: only absence means a new list.
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size > MAX_BYTES) throw Error('Invalid semaphore file');
    const bytes = Buffer.alloc(stat.size);
    if (fs.readSync(fd, bytes, 0, bytes.length, 0) !== bytes.length) throw Error('Short semaphore read');
    return JSON.parse(bytes.toString());
  } finally {
    fs.closeSync(fd);
  }
}

interface HoldersFile {
  version: 1;
  holders: SpawnHolder[];
}

/** Heartbeat staleness window. A legacy holder is reclaimed only when its pid is dead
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
  /** Physical memory override for deterministic tests. */
  totalMemBytes?: number;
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
}

/**
 * What this process holds in one list. Shared by every instance on that path:
 * a reconfiguration replaces the singleton while helpers are running, and the
 * new instance must see the old one's grants released, never restored.
 */
interface Grants {
  own: Map<string, SpawnHolder>;
  recounted: number;
  timer?: NodeJS.Timeout;
  current: HostSpawnSemaphore;
  /** From the latest instance. A caller that still holds an older one follows them too. */
  settings: {
    cap: number;
    ceiling: number;
    /** F5 reservation config (resolved+clamped once at construction). */
    priority: { enabled: boolean; ri: number; rb: number };
  };
}
const processGrants = new Map<string, Grants>();

/**
 * Host-wide counting semaphore over LLM-subprocess spawns. One instance per
 * process is fine — the cross-process coordination is the file + flock, not
 * the object. Each process remembers its own grants for recounts.
 */
export class HostSpawnSemaphore {
  private readonly holdersPath: string;
  private readonly grants: Grants;
  private readonly now: () => number;
  private readonly host: string;
  private readonly pidAlive: (pid: number) => boolean;
  private readonly isPathHostLocal: (p: string) => boolean;
  private readonly genId: () => string;
  /** Memoized host-local determination (a fixed path's FS type can't change at
   * runtime; the `df -P` probe is expensive + synchronous, so it runs ONCE per
   * instance — never per acquire() on the hot fan-out path). */
  private _fsLocalCache: boolean | undefined;

  constructor(deps: HostSpawnSemaphoreDeps = {}) {
    this.holdersPath = deps.holdersPath ?? defaultHoldersPath();
    const bytes = deps.totalMemBytes ?? os.totalmem();
    const ceiling = Number.isFinite(bytes) && bytes > 0
      ? Math.max(4, Math.min(64, Math.floor(bytes / (800 * 1024 ** 2)))) : 8;
    const requested = deps.cap ?? resolveSpawnCap();
    const cap = Math.min(ceiling, Number.isFinite(requested) ? Math.max(1, Math.floor(requested)) : 8);
    const ip = deps.interactivePriority;
    const priority = ip?.enabled === true
      ? { enabled: true, ...clampInteractiveReserves(cap, ip.ri, ip.rb) } : { enabled: false, ri: 0, rb: 0 };
    const key = path.resolve(this.holdersPath);
    const settings = { cap, ceiling, priority };
    this.grants = processGrants.get(key) ?? { own: new Map(), recounted: 0, current: this, settings };
    Object.assign(this.grants, { current: this, settings });
    processGrants.set(key, this.grants);
    this.now = deps.now ?? (() => Date.now());
    this.host = (deps.hostname ?? (() => os.hostname()))();
    this.pidAlive = deps.pidAlive ?? isAlive;
    this.isPathHostLocal = deps.isPathHostLocal ?? isPathHostLocalDefault;
    this.genId =
      deps.genId ??
      (() => `${this.host}:${process.pid}:${this.now().toString(36)}:${Math.random().toString(36).slice(2, 10)}`);
  }

  getCap(): number {
    return this.effective(this.machine());
  }

  private effective(machine: Machine): number {
    let { cap } = this.grants.settings;
    for (const [pid, value] of Object.entries(machine.caps)) {
      if (+pid !== process.pid && this.pidAlive(+pid)) cap = Math.max(cap, value);
    }
    return Math.min(this.grants.settings.ceiling, cap);
  }

  /** F5: is interactive-priority reservation active on this instance? The wrapper
   * reads this so its lane-aware ingress stays byte-identical when the feature is off. */
  interactivePriorityEnabled(): boolean {
    return this.grants.settings.priority.enabled;
  }

  /**
   * Try to take a slot under id `id`. Returns true if a slot was appended
   * (liveHolders < cap after pruning), false if the host is at the cap.
   * Holds the exclusive flock for the whole read-prune-decide-write window.
   */
  acquire(id: string, lane: SpawnLane = 'background'): boolean {
    return this.withLock(() => {
      const { live, machine } = this.refresh();
      const cap = this.effective(machine);
      const { priority } = this.grants.settings;
      // The OOM floor — UNCONDITIONAL first predicate of every lane. Never raised by
      // the reservation; the reserve only SUBDIVIDES within `cap`.
      if (machine.until > this.now() || live.length >= cap) {
        this.writeHolders({ version: 1, holders: live });
        return false;
      }
      // F5 symmetric reservation (over the SAME pruned `live` set, this critical
      // section). Counts are equality-based: a missing/garbage lane → background, so a
      // malformed holder can never consume the protected interactive reserve.
      if (priority.enabled) {
        const liveInteractive = live.filter((h) => h.lane === 'interactive').length;
        const liveBackground = live.length - liveInteractive;
        if (lane === 'interactive') {
          if (liveInteractive >= cap - priority.rb) {
            this.writeHolders({ version: 1, holders: live });
            return false;
          }
        } else if (liveBackground >= cap - priority.ri) {
          this.writeHolders({ version: 1, holders: live });
          return false;
        }
      }
      // Crash-safe: an id already present (a retry that already landed) is a
      // no-op-append, not a duplicate slot.
      if (!live.some((h) => h.id === id)) {
        const holder: SpawnHolder = { id, pid: process.pid, hostname: this.host, heartbeat: this.now() };
        // Write `lane` ONLY when the feature is on — disabled state keeps the holder
        // file byte-identical to today (clean rollback / mixed-version safety).
        if (priority.enabled) holder.lane = lane;
        live.push(holder);
        this.writeHolders({ version: 1, holders: live });
        this.grants.own.set(id, holder);
        this.startRecountTimer();
      }
      return true;
    }, /* fallbackOnLockFail */ false);
  }

  /** Release the slot held under `id`. A double-release / unknown id is a no-op. */
  release(id: string): void {
    this.grants.own.delete(id);
    if (!this.grants.own.size) {
      clearInterval(this.grants.timer);
      this.grants.timer = undefined;
    }
    this.withLock(() => {
      const { live } = this.refresh();
      this.writeHolders({ version: 1, holders: live.filter(h => h.id !== id) });
    }, undefined);
  }

  heartbeat(id: string): void {
    this.withLock(() => {
      const { live } = this.refresh();
      for (const h of live) if (h.id === id) h.heartbeat = this.now();
      this.writeHolders({ version: 1, holders: live });
    }, undefined);
  }

  // Take one non-blocking turn per tick. No polling while idle.
  private startRecountTimer(): void {
    const grants = this.grants;
    grants.timer ??= setInterval(() => {
      try {
        const sem = grants.current;
        const until = sem.machine().until;
        if (!until || until === grants.recounted || !fs.existsSync(sem.holdersPath)) return;
        sem.withLock(() => {
          const { live } = sem.refresh();
          sem.writeHolders({ version: 1, holders: live });
          grants.recounted = until;
        }, undefined, true);
      } catch {
        // @silent-fallback-ok: retry next tick. This path cannot grant a slot.
      }
    }, 2000).unref();
  }

  /**
   * LOCK-FREE peek: live-holder count after an in-memory prune, WITHOUT the
   * file lock and WITHOUT writing the holders file. For periodic samplers
   * (the 15 s machine load report) that must never spin on the lock or inflate
   * event-loop lag under spawn contention — `status()` takes the lock and
   * rewrites the file, which is right for the route but wrong on a timer.
   * Best-effort: never throws (a read error reports zero holders).
   */
  peek(): { cap: number; liveHolders: number } {
    let live: SpawnHolder[] = [];
    try {
      live = this.pruneDead(this.readHolders().holders);
    } catch {
      // @silent-fallback-ok: a peek is observability — a read error reports
      // zero holders rather than throwing into a sampler tick.
      live = [];
    }
    return { cap: this.getCap(), liveHolders: live.length };
  }

  /**
   * LOCK-FREE list of live holders (same prune and best-effort contract as
   * `peek()`). The recovery-slot owner uses it to release a holder whose
   * session has already ended (trustworthy-machine-load C2).
   */
  listHolders(): SpawnHolder[] {
    try {
      return this.pruneDead(this.readHolders().holders);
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
        const { live } = this.refresh();
        this.writeHolders({ version: 1, holders: live });
        return live;
      }, this.listHolders());
    } catch {
      // @silent-fallback-ok: status is observability — a read error reports
      // zero holders rather than throwing into the /spawn-limiter route.
      live = [];
    }
    const localHolders = live.filter((h) => h.hostname === this.host).length;
    const liveInteractive = live.filter((h) => h.lane === 'interactive').length;
    return {
      cap: this.getCap(),
      liveHolders: live.length,
      localHolders,
      foreignHolders: live.length - localHolders,
      holdersPath: this.holdersPath,
      interactivePriority: { ...this.grants.settings.priority },
      liveInteractive,
      liveBackground: live.length - liveInteractive,
    };
  }

  // ── Internals ─────────────────────────────────────────────────────

  /**
   * Prune dead holders. A holder is reclaimable ONLY if:
   *   - it is on THIS host (a foreign-hostname holder is NEVER reclaimed —
   *     refuse-loud — the cross-host shared-volume hazard), AND
   *   - its pid is no longer alive (PRIMARY signal), AND
   *   - its pid declared here or its legacy heartbeat is stale (a slow
   *     spawn whose pid is alive is NEVER reclaimed regardless of heartbeat).
   * AND a `df -P` host-local confirmation gates ALL reclaim (fail-closed: if we
   * cannot confirm the holders file is on a local disk, we keep ALL holders —
   * over-counting is the safe direction for a cap; it never under-bounds).
   */
  private pruneDead(holders: SpawnHolder[], machine = this.machine()): SpawnHolder[] {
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
    // declared here or legacy heartbeat stale. A foreign-hostname holder is
    // NEVER reclaimed, and when df can't confirm local, NOTHING is reclaimed
    // (fail-closed; over-counting is the safe direction for the OOM floor).
    return pruneHolders<SpawnHolder>(
      holders,
      isWellFormedHolder,
      (h, c) =>
        c.dfLocal &&
        h.hostname === c.hostname &&
        !c.pidAlive(h.pid) &&
        (machine.caps[h.pid] !== undefined || c.nowMs - h.heartbeat >= HOLDER_STALE_MS),
      ctx,
    );
  }

  /** `damaged`: the file exists but cannot be used, so a running pause may be lost. */
  private machine(): Machine & { damaged?: true } {
    try {
      const m = readJson(this.holdersPath + '.machine') as Machine | undefined;
      if (m === undefined) return { caps: {}, until: 0 };
      if (m && m.caps && typeof m.caps === 'object' && !Array.isArray(m.caps) &&
          Number.isSafeInteger(m.until) && m.until <= this.now() + RECOUNT_MS &&
          Object.entries(m.caps).every(([pid, n]) => /^[1-9]\d{0,9}$/.test(pid) && Number.isSafeInteger(n) && n > 0)) {
        return m;
      }
    } catch {
      // @silent-fallback-ok: lost declarations cannot raise the local limit, and refresh() pauses starts.
    }
    return { caps: {}, until: 0, damaged: true };
  }

  private publish(m: Machine, changed = false): void {
    const { cap } = this.grants.settings;
    if (!changed && m.caps[process.pid] === cap) return;
    m.caps[process.pid] = cap;
    atomicWriteFileSync(this.holdersPath + '.machine', JSON.stringify(m), {
      mode: 0o600, operation: 'HostSpawnSemaphore.publish',
    });
  }

  /** Boot declaration even before the first helper. No df probe or lock spin. */
  declare(): void {
    try {
      if (this.withLock(() => {
        this.publish(this.machine());
        return true;
      }, false, true)) return;
    } catch {
      // @silent-fallback-ok: retry transient boot I/O errors without stopping the server.
    }
    setTimeout(() => {
      if (_singleton === this) this.declare();
    }, 2000).unref();
  }

  private readHolders(): HoldersFile {
    const file = readJson(this.holdersPath) as HoldersFile | undefined;
    if (file === undefined) return { version: 1, holders: [] };
    if (file?.version !== 1 || !Array.isArray(file.holders) || !file.holders.every(isWellFormedHolder)) {
      throw Error('Invalid spawn holders');
    }
    return file;
  }

  /** Called only under the existing exclusive lock. Preserve evidence before replacement. */
  private refresh(): { live: SpawnHolder[]; machine: Machine } {
    const { damaged, ...machine } = this.machine();
    let changed = false;
    if (damaged) {
      // It may have carried the pause of a recount that has not finished: pause again.
      machine.until = this.now() + RECOUNT_MS;
      changed = true;
    }
    let holders: SpawnHolder[];
    try {
      holders = this.readHolders().holders;
    } catch {
      // @silent-fallback-ok: preserve the damaged inode and publish a shared refusal before resetting.
      fs.linkSync(this.holdersPath, this.holdersPath + '.damaged-' + randomUUID());
      machine.until = this.now() + RECOUNT_MS;
      changed = true;
      holders = [];
    }
    const live = this.pruneDead(holders, machine);
    // Keep the last deadline as a generation so a delayed peer can still repair its rows.
    if (machine.until > this.now() || machine.until !== this.grants.recounted) {
      for (const h of this.grants.own.values()) if (!live.some(row => row.id === h.id)) live.push(h);
    }
    for (const pid of Object.keys(machine.caps)) {
      if (!this.pidAlive(+pid)) {
        delete machine.caps[pid];
        changed = true;
      }
    }
    this.publish(machine, changed);
    return { live, machine };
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
  private withLock<T>(fn: () => T, fallbackOnLockFail: T, once = false): T {
    this.ensureDir();
    const lockPath = `${this.holdersPath}.lock`;
    let reclaimed = false;
    const deadline = Date.now() + 2000; // bounded spin — never block the event loop forever
    // Spin-acquire the lock with a tiny busy-wait; the critical section is sub-ms.
    for (;;) {
      const res = tryTakeLockOnce(lockPath, JSON.stringify({ pid: process.pid, at: this.now() }));
      if (!res.ok) {
        if (once) {
          // One look at the owner, no waiting: a dead process must not hold this back for good.
          if (res.reason !== 'held' || reclaimed || !legacyPidDeathLockReclaim(lockPath, this.pidAlive)) return fallbackOnLockFail;
          reclaimed = true;
          continue;
        }
        if (res.reason === 'held') {
          // Lock held. SPAWN-lane lock-reclaim policy: reclaim when the
          // recorded holder pid is confirmed dead (legacy reclaim —
          // the test lane deliberately does NOT ride this, §2.1).
          if (Date.now() >= deadline) return fallbackOnLockFail; // give up safely
          if (legacyPidDeathLockReclaim(lockPath, this.pidAlive)) continue;
          busyWaitTiny();
          continue;
        }
        // Any other open error — fail to the safe fallback rather than throw.
        return fallbackOnLockFail;
      }
      try {
        return fn();
      } catch (err) {
        // @silent-fallback-ok: refuse on filesystem errors. Propagate programming errors.
        if (!(err as NodeJS.ErrnoException).code) throw err;
        return fallbackOnLockFail;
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

/**
 * Moves the holders file off the REAL account home. The test setup
 * (tests/vitest-setup.ts) sets it once per worker, so a test that never
 * thought about the spawn cap cannot take or wait on slots in the live
 * agent's `~/.instar/host-spawn-holders.json` (the "acquire-timeout after
 * 5000ms" flakes). Production never sets it.
 */
const HOST_SPAWN_HOLDERS_PATH_ENV = 'INSTAR_HOST_SPAWN_HOLDERS_PATH';

/** The account's home from the user database; unlike os.homedir() it ignores
 * $HOME and an os.homedir mock. Null when the lookup fails. */
function accountHome(): string | null {
  try {
    return os.userInfo().homedir || null;
  } catch {
    // @silent-fallback-ok: no account entry means the override is not applied,
    // so the path falls back to today's default — never to a wrong file.
    return null;
  }
}

/**
 * Default holders file path: `~/.instar/host-spawn-holders.json` (host-local).
 *
 * When INSTAR_HOST_SPAWN_HOLDERS_PATH is set AND the home in use is the real
 * account home, that path is used instead. A home that is already a fixture
 * (os.homedir mocked, or HOME pointed at a temp dir) keeps its own path, so the
 * per-test isolations that assert `<fixture>/.instar/host-spawn-holders.json`
 * still hold. Unset (production), the result is exactly the old path.
 */
export function defaultHoldersPath(env: NodeJS.ProcessEnv = process.env): string {
  const home = os.homedir();
  const override = env[HOST_SPAWN_HOLDERS_PATH_ENV];
  if (override && path.isAbsolute(override) && home === accountHome()) return override;
  return path.join(home, '.instar', 'host-spawn-holders.json');
}

function isWellFormedHolder(h: unknown): h is SpawnHolder {
  if (!h || typeof h !== 'object') return false;
  const r = h as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    typeof r.pid === 'number' && Number.isSafeInteger(r.pid) && r.pid > 0 &&
    typeof r.hostname === 'string' &&
    Number.isFinite(r.heartbeat)
  );
}

/** A sub-millisecond busy-wait so the spin-lock doesn't peg a core. */
function busyWaitTiny(): void {
  const end = Date.now() + 1;
  while (Date.now() < end) {
    /* spin ~1ms */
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

/** Operator config for the spawn cap (intelligence.spawnCap.*). All optional. */
export interface SpawnCapConfig {
  maxConcurrent?: number;
  acquireMs?: number;
  waitersMax?: number;
  /** F5 interactive-priority reservation (`intelligence.spawnCap.interactivePriority`).
   * `enabled` is resolved by the dev-agent gate at the caller (omitted from
   * ConfigDefaults); when absent here the reservation is OFF (byte-identical). */
  interactivePriority?: InteractivePriorityConfig;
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
  _singleton = new HostSpawnSemaphore({
    cap: resolveSpawnCap(_configuredCap),
    interactivePriority: _configuredPriority,
  });
  _singleton.declare();
}

/** The process-wide semaphore. Lazily constructed with env/config/8 cap. */
export function getHostSpawnSemaphore(): HostSpawnSemaphore {
  if (!_singleton) {
    _singleton = new HostSpawnSemaphore({
      cap: resolveSpawnCap(_configuredCap),
      interactivePriority: _configuredPriority,
    });
  }
  return _singleton;
}

/** Config-aware acquire-budget resolver (env > injected config > 5000). */
export function configuredSpawnAcquireMs(): number {
  return resolveSpawnAcquireMs(_configuredAcquireMs);
}

/**
 * True when the operator set the acquire window (INSTAR_SPAWN_ACQUIRE_MS, or
 * intelligence.spawnCap.acquireMs injected at boot) to a value the resolver uses.
 * A caller-supplied fallback window applies only when this is false.
 */
export function isSpawnAcquireExplicit(env: NodeJS.ProcessEnv = process.env): boolean {
  const fromEnv = env['INSTAR_SPAWN_ACQUIRE_MS'];
  if (fromEnv !== undefined) {
    const n = Number(fromEnv);
    if (Number.isFinite(n) && n >= 0) return true;
  }
  return typeof _configuredAcquireMs === 'number' && Number.isFinite(_configuredAcquireMs) && _configuredAcquireMs >= 0;
}

/** Config-aware waiters-ceiling resolver (env > injected config > 64). */
export function configuredSpawnWaitersMax(): number {
  return resolveSpawnWaitersMax(_configuredWaitersMax);
}

/** Test seam — reset the singleton + injected config. */
export function _resetHostSpawnSemaphoreForTest(): void {
  _singleton = null;
  _configuredCap = undefined;
  _configuredAcquireMs = undefined;
  _configuredWaitersMax = undefined;
}
