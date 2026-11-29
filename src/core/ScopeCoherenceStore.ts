/**
 * ScopeCoherenceStore — the server side of the per-session scope-coherence files.
 *
 * Spec: docs/specs/scope-coherence-per-session.md (items 1, 6, 7; Multi-machine posture).
 *
 * Layout: <instarDir>/state/scope-coherence/<machine>/<key>.json (collector-owned
 * counting fields) and <key>.checkpoint.json (checkpoint-owned cooldown). <machine>
 * is this machine's id from identity.json, or `local` when there is none.
 *
 * The server writes these files directly (not through StateManager) and only for a
 * session id a request names. It deletes only through SafeFsExecutor, only names
 * matching SCOPE_FILE_NAME_RE, only in its own machine directory — except a peer
 * directory whose machine the registry confirms retired and whose files are 7 days
 * idle. Every failure delays a nudge; none creates a false one.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { isRegistryEntryActive } from './MachineIdentity.js';
import {
  CHECKPOINT_FILE_RE,
  COLLECTOR_FILE_RE,
  LOCAL_MACHINE_DIR,
  SCOPE_COHERENCE_LIMITS as L,
  SCOPE_FILE_NAME_RE,
  TMP_FILE_RE,
  emptyCollectorState,
  isValidMachineId,
  resolveMachineDir,
  scopeRootDir,
  sessionKey,
  type CheckpointFileState,
  type CollectorState,
  type MachineDirResolution,
  type ScopeResolver,
} from './scopeCoherenceRules.js';

const OP = 'ScopeCoherenceStore';

export interface ScopeSummary {
  version: 2;
  scope: 'machine';
  resolver: ScopeResolver;
  truncated: boolean;
  counters: { evictions: number; sweepErrors: number; skips: number };
  sessions: Array<{ key: string; implementationDepth: number; lastActivity: string }>;
}

export interface ScopeSessionDetail {
  key: string;
  exists: boolean;
  implementationDepth: number;
  sessionStart: string | null;
  lastScopeCheck: string | null;
  lastActivity: string | null;
  resetAt: string | null;
  lastCheckpointPrompt: string | null;
  checkpointsDismissed: number;
}

export interface SweepCounters {
  evictions: number;
  sweepErrors: number;
  skips: number;
  skipReasons: Record<string, number>;
}

export interface ScopeCoherenceStoreOptions {
  /** The `.instar` directory (StateManager.baseDir). */
  instarDir: string;
  now?: () => number;
  /** Logger for sweep errors and evictions (server log only; no notices). */
  log?: (msg: string) => void;
}

/** Atomic whole-file write through an exclusively created temporary file (item 1). */
export function writeJsonAtomic(target: string, value: unknown): void {
  const tmp = `${target}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
  const fd = fs.openSync(tmp, 'wx', 0o644);
  try {
    fs.writeSync(fd, JSON.stringify(value, null, 2));
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, target);
}

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8')) as T;
  } catch {
    return null;
  }
}

export class ScopeCoherenceStore {
  private readonly instarDir: string;
  private readonly now: () => number;
  private readonly log: (msg: string) => void;
  readonly counters: SweepCounters = { evictions: 0, sweepErrors: 0, skips: 0, skipReasons: {} };
  /** Sessions known in this machine's directory: last sweep's listing plus sessions the server created since. */
  private knownSessions: number | null = null;
  private sweeping = false;
  private timer: NodeJS.Timeout | null = null;

  constructor(opts: ScopeCoherenceStoreOptions) {
    this.instarDir = opts.instarDir;
    this.now = opts.now ?? (() => Date.now());
    this.log = opts.log ?? ((m) => console.log(m));
  }

  get rootDir(): string {
    return scopeRootDir(this.instarDir);
  }

  resolve(): MachineDirResolution {
    return resolveMachineDir(this.instarDir);
  }

  private machineDirPath(machine: string): string {
    return path.join(this.rootDir, machine);
  }

  private filesFor(machine: string, sessionId: string): { key: string; collector: string; checkpoint: string } {
    const key = sessionKey(sessionId);
    const dir = this.machineDirPath(machine);
    return { key, collector: path.join(dir, `${key}.json`), checkpoint: path.join(dir, `${key}.checkpoint.json`) };
  }

  private nowIso(): string {
    return new Date(this.now()).toISOString();
  }

  // ── Per-session reads and writes ─────────────────────────────────────

  readCollector(machine: string, sessionId: string): CollectorState | null {
    return readJson<CollectorState>(this.filesFor(machine, sessionId).collector);
  }

  readCheckpoint(machine: string, sessionId: string): CheckpointFileState | null {
    return readJson<CheckpointFileState>(this.filesFor(machine, sessionId).checkpoint);
  }

  detail(machine: string | null, sessionId: string): ScopeSessionDetail {
    const key = sessionKey(sessionId);
    const base: ScopeSessionDetail = {
      key, exists: false, implementationDepth: 0, sessionStart: null, lastScopeCheck: null,
      lastActivity: null, resetAt: null, lastCheckpointPrompt: null, checkpointsDismissed: 0,
    };
    if (!machine) return base;
    const c = this.readCollector(machine, sessionId);
    const k = this.readCheckpoint(machine, sessionId);
    if (!c && !k) return base;
    const resetAt = c?.resetAt ?? null;
    const cooldown = effectiveCheckpoint(k, resetAt);
    return {
      key,
      exists: true,
      implementationDepth: c?.implementationDepth ?? 0,
      sessionStart: c?.sessionStart ?? null,
      lastScopeCheck: c?.lastScopeCheck ?? null,
      lastActivity: c?.lastActivity ?? null,
      resetAt,
      lastCheckpointPrompt: cooldown.lastCheckpointPrompt,
      checkpointsDismissed: cooldown.checkpointsDismissed,
    };
  }

  /** Writes the collector file (record route). Returns false when creation is refused by the session cap. */
  writeCollector(machine: string, sessionId: string, state: CollectorState, creating: boolean): boolean {
    const { collector } = this.filesFor(machine, sessionId);
    if (creating) {
      if ((this.knownSessions ?? 0) >= L.sessionCap) return false;
    }
    fs.mkdirSync(path.dirname(collector), { recursive: true });
    writeJsonAtomic(collector, state);
    if (creating) this.knownSessions = (this.knownSessions ?? 0) + 1;
    return true;
  }

  /**
   * Reset (item 1): rewrites whichever files already exist — collector first, its
   * `resetAt` authoritative — and never creates a file. Returns which were reset.
   */
  reset(machine: string, sessionId: string): { collector: boolean; checkpoint: boolean } {
    const { collector, checkpoint } = this.filesFor(machine, sessionId);
    const now = this.nowIso();
    const out = { collector: false, checkpoint: false };
    if (fs.existsSync(collector)) {
      const s = emptyCollectorState(now);
      s.resetAt = now;
      writeJsonAtomic(collector, s);
      out.collector = true;
    }
    if (fs.existsSync(checkpoint)) {
      writeJsonAtomic(checkpoint, { lastCheckpointPrompt: null, checkpointsDismissed: 0, epoch: now });
      out.checkpoint = true;
    }
    return out;
  }

  // ── Summary (item 7) ────────────────────────────────────────────────

  async summary(): Promise<ScopeSummary> {
    const res = this.resolve();
    const out: ScopeSummary = {
      version: 2,
      scope: 'machine',
      resolver: res.resolver,
      truncated: false,
      counters: { evictions: this.counters.evictions, sweepErrors: this.counters.sweepErrors, skips: this.counters.skips },
      sessions: [],
    };
    if (!res.machine) return out;
    const dir = this.machineDirPath(res.machine);
    let names: string[];
    try { names = await fsp.readdir(dir); } catch { return out; }
    const rows: Array<{ key: string; implementationDepth: number; lastActivity: string; t: number }> = [];
    for (const name of names) {
      const m = COLLECTOR_FILE_RE.exec(name);
      if (!m) continue;
      try {
        const st = await fsp.lstat(path.join(dir, name));
        if (!st.isFile()) continue;
        const c = JSON.parse(await fsp.readFile(path.join(dir, name), 'utf-8')) as CollectorState;
        const lastActivity = typeof c.lastActivity === 'string' ? c.lastActivity : new Date(st.mtimeMs).toISOString();
        rows.push({ key: m[1], implementationDepth: Number(c.implementationDepth) || 0, lastActivity, t: st.mtimeMs });
      } catch { /* unreadable: left for the sweep */ }
    }
    rows.sort((a, b) => b.t - a.t);
    out.truncated = rows.length > L.summaryCap;
    out.sessions = rows.slice(0, L.summaryCap).map(({ key, implementationDepth, lastActivity }) => ({ key, implementationDepth, lastActivity }));
    return out;
  }

  // ── Sweep (item 6) ──────────────────────────────────────────────────

  /** Start the hourly sweep: once now, then every hour, unref'd, never overlapping. */
  /**
   * Start the sweep: once now, then hourly. Skipped when there is no state directory, and
   * under the test runner (VITEST) unless a test opts in with
   * INSTAR_SCOPE_SWEEP_UNDER_TEST=1, so ordinary test servers never sweep real or shared
   * directories in the background.
   */
  start(): void {
    if (this.timer) return;
    if (!this.instarDir) return;
    if (process.env.VITEST && process.env.INSTAR_SCOPE_SWEEP_UNDER_TEST !== '1') return;
    void this.sweep();
    this.timer = setInterval(() => { void this.sweep(); }, L.sweepIntervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  get isSweeping(): boolean {
    return this.sweeping;
  }

  private skip(reason: string): void {
    this.counters.skips += 1;
    this.counters.skipReasons[reason] = (this.counters.skipReasons[reason] ?? 0) + 1;
  }

  private async yieldTick(): Promise<void> {
    await new Promise<void>(r => setImmediate(r));
  }

  /** 'removed' | 'absent' (already gone: the step counts as done) | 'failed'. */
  private unlinkOutcome(file: string): 'removed' | 'absent' | 'failed' {
    try {
      SafeFsExecutor.safeUnlinkSync(file, { operation: `${OP}.sweep` });
      return 'removed';
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return 'absent';
      this.counters.sweepErrors += 1;
      this.log(`[scope-coherence] sweep: could not remove ${path.basename(file)}: ${(err as Error).message}`);
      return 'failed';
    }
  }

  private unlink(file: string): boolean {
    return this.unlinkOutcome(file) !== 'failed';
  }

  /** One sweep. Returns false when a sweep was already running (the tick is skipped). */
  async sweep(): Promise<boolean> {
    if (this.sweeping) return false;
    this.sweeping = true;
    try {
      const res = this.resolve();
      let root: string[];
      try { root = await fsp.readdir(this.rootDir); } catch { return true; }
      for (const entry of root) {
        const dir = path.join(this.rootDir, entry);
        let st: fs.Stats;
        try { st = await fsp.lstat(dir); } catch { continue; }
        if (st.isSymbolicLink()) { this.skip('symlink'); continue; }
        if (!st.isDirectory()) continue;
        if (res.machine && entry === res.machine) {
          this.knownSessions = await this.sweepDir(dir, { cap: true, orphans: true });
        } else if (entry === LOCAL_MACHINE_DIR) {
          // A leftover local/ after pairing (an unpaired machine's own local/ is handled above):
          // the 48-hour age sweep only, with no session cap and no one-hour orphan cleanup.
          await this.sweepDir(dir, { cap: false, orphans: false });
        } else if (isValidMachineId(entry)) {
          await this.maybeRemoveRetiredPeer(entry, dir);
        } else {
          this.skip('unknown-dir');
        }
      }
      return true;
    } catch (err) {
      this.counters.sweepErrors += 1;
      this.log(`[scope-coherence] sweep error: ${(err as Error).message}`);
      return true;
    } finally {
      this.sweeping = false;
    }
  }

  /** Age and cap sweep of one machine directory, by session. Returns the remaining session count. */
  private async sweepDir(dir: string, opts: { cap: boolean; orphans: boolean }): Promise<number> {
    const now = this.now();
    let names: string[];
    try { names = await fsp.readdir(dir); } catch { return 0; }
    const sessions = new Map<string, { collector?: number; checkpoint?: number }>();
    const tmps: Array<{ name: string; mtime: number }> = [];
    for (const name of names) {
      if (!SCOPE_FILE_NAME_RE.test(name)) continue;
      let st: fs.Stats;
      try { st = await fsp.lstat(path.join(dir, name)); } catch { continue; }
      if (st.isSymbolicLink()) { this.skip('symlink'); continue; }
      if (!st.isFile()) continue;
      if (TMP_FILE_RE.test(name)) { tmps.push({ name, mtime: st.mtimeMs }); continue; }
      const c = COLLECTOR_FILE_RE.exec(name);
      const k = CHECKPOINT_FILE_RE.exec(name);
      const key = (c ?? k)![1];
      const rec = sessions.get(key) ?? {};
      if (c) rec.collector = st.mtimeMs; else rec.checkpoint = st.mtimeMs;
      sessions.set(key, rec);
    }

    const toDelete: Array<{ name: string }> = [];
    for (const t of tmps) if (now - t.mtime > L.tmpMaxAgeMs) toDelete.push({ name: t.name });

    const live: Array<{ key: string; age: number; rec: { collector?: number; checkpoint?: number } }> = [];
    const evict: string[] = [];
    for (const [key, rec] of sessions) {
      if (opts.orphans && rec.collector === undefined && rec.checkpoint !== undefined) {
        // Orphan checkpoint: an interrupted eviction finishes here.
        if (now - rec.checkpoint > L.orphanCheckpointMaxAgeMs) evict.push(key);
        continue;
      }
      const newest = Math.max(rec.collector ?? 0, rec.checkpoint ?? 0);
      if (now - newest > L.idleSweepMs) evict.push(key);
      else live.push({ key, age: newest, rec });
    }
    if (opts.cap && live.length > L.sessionCap) {
      live.sort((a, b) => a.age - b.age);
      const over = live.splice(0, live.length - L.sessionCap);
      for (const o of over) evict.push(o.key);
    }

    let n = 0;
    for (const t of toDelete) {
      this.unlink(path.join(dir, t.name));
      if (++n % L.sweepBatch === 0) await this.yieldTick();
    }
    let removed = 0;
    for (const key of evict) {
      // Collector first; the checkpoint only after the collector is gone (item 6).
      const outcome = this.unlinkOutcome(path.join(dir, `${key}.json`));
      if (outcome !== 'failed') {
        this.unlink(path.join(dir, `${key}.checkpoint.json`));
        // An eviction counts only when this sweep really removed a collector file (an
        // orphan checkpoint being finished off is cleanup, not an eviction).
        if (outcome === 'removed') { this.counters.evictions += 1; removed += 1; }
      }
      n += 2;
      if (n % L.sweepBatch < 2) await this.yieldTick();
    }
    if (removed > 0) this.log(`[scope-coherence] sweep: removed ${removed} idle or over-cap session(s) in ${path.basename(dir)}`);
    return live.length;
  }

  /**
   * A peer directory is removed only on confirmed retirement: a cleanly loaded
   * registry, this machine's own active entry in it, the peer's entry present and
   * inactive, and no file in the peer directory changed for 7 days.
   */
  private async maybeRemoveRetiredPeer(peerId: string, dir: string): Promise<void> {
    const self = this.resolve();
    if (self.resolver !== 'ok' || !self.machine) { this.skip('no-own-identity'); return; }
    let registry: { machines?: Record<string, { status?: string; revokedAt?: string | null }> } | null = null;
    try {
      const raw = fs.readFileSync(path.join(this.instarDir, 'machines', 'registry.json'), 'utf-8');
      registry = JSON.parse(raw);
    } catch { this.skip('registry-unreadable'); return; }
    const machines = registry && typeof registry === 'object' ? registry.machines : undefined;
    if (!machines || typeof machines !== 'object') { this.skip('registry-unreadable'); return; }
    const own = machines[self.machine];
    if (!own || !isRegistryEntryActive(own)) { this.skip('own-entry-missing'); return; }
    const peer = machines[peerId];
    if (!peer) { this.skip('peer-entry-absent'); return; }
    if (isRegistryEntryActive(peer)) return; // active peer: never touched

    let names: string[];
    try { names = await fsp.readdir(dir); } catch { return; }
    const now = this.now();
    const ours: string[] = [];
    let foreign = false;
    for (const name of names) {
      let st: fs.Stats;
      try { st = await fsp.lstat(path.join(dir, name)); } catch { continue; }
      if (now - st.mtimeMs <= L.peerIdleMs) { this.skip('peer-recently-written'); return; }
      if (st.isSymbolicLink() || !st.isFile() || !SCOPE_FILE_NAME_RE.test(name)) { foreign = true; continue; }
      ours.push(name);
    }
    // Collector files before checkpoint files.
    ours.sort((a, b) => Number(a.includes('.checkpoint.')) - Number(b.includes('.checkpoint.')));
    let n = 0;
    for (const name of ours) {
      this.unlink(path.join(dir, name));
      if (++n % L.sweepBatch === 0) await this.yieldTick();
    }
    if (foreign) { this.skip('kept: holds other files'); return; }
    let left: string[];
    try { left = await fsp.readdir(dir); } catch { return; }
    if (left.length > 0) { this.skip('kept: holds other files'); return; }
    try {
      SafeFsExecutor.safeRmdirSync(dir, { operation: `${OP}.retiredPeer` });
      this.log(`[scope-coherence] removed retired machine directory ${peerId}`);
    } catch (err) {
      this.counters.sweepErrors += 1;
      this.log(`[scope-coherence] could not remove retired machine directory ${peerId}: ${(err as Error).message}`);
    }
  }
}

/**
 * The checkpoint fields under the shared checkpoint-validity rule
 * (docs/specs/scope-checkpoint-signal-only.md, Epoch binding; the collector hook carries the
 * same rule). A checkpoint with an `epoch` counts only while that epoch equals the count
 * file's current `resetAt`. One without an `epoch` keeps the older rule: void only when
 * `lastCheckpointPrompt` is strictly earlier than `resetAt` (an equal timestamp counts).
 */
export function effectiveCheckpoint(k: CheckpointFileState | null, resetAt: string | null): CheckpointFileState {
  const none: CheckpointFileState = { lastCheckpointPrompt: null, checkpointsDismissed: 0 };
  if (!k || typeof k !== 'object') return none;
  const live: CheckpointFileState = {
    lastCheckpointPrompt: typeof k.lastCheckpointPrompt === 'string' ? k.lastCheckpointPrompt : null,
    checkpointsDismissed: Number(k.checkpointsDismissed) || 0,
  };
  if (Object.prototype.hasOwnProperty.call(k, 'epoch')) {
    return (k.epoch ?? null) === (resetAt ?? null) ? live : none;
  }
  if (resetAt && live.lastCheckpointPrompt && Date.parse(live.lastCheckpointPrompt) < Date.parse(resetAt)) return none;
  return live;
}
