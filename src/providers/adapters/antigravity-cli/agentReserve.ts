/**
 * Round-8 D66: the Antigravity job/review reserve is ONE agent-wide value, replicated to
 * every machine and set with a logged reason (it replaces D58's "strictest live peer").
 *
 * Replication rides the existing 10-minute peer pull of GET /subscription-pool/antigravity/quota
 * (each machine serves its record as `agentReserve`; peers merge it). Merge rule:
 *   - a higher generation wins (the newest deliberate write);
 *   - the SAME generation with different values is a concurrent conflicting write: the
 *     strictest of each percentage wins, the generation is kept, and the reason says so —
 *     "strictest" applies ONLY here.
 * A reserve above 50 % is clamped to 50 when set (and the clamp is in the log line).
 * The same record carries the agent-wide `reviewerModels` (round-8 P9): the review lane's
 * agy model list, the same on every machine. A same-generation conflict on it keeps the
 * lexically smaller list, so every machine converges on one answer.
 * Machine-local file: <stateDir>/state/antigravity-reserve.json (0600). No secret is kept.
 *
 * D114: the carrier is now a replicated record store on ReplicatedRecordEmitter
 * (settingsReplicatedStore.ts, kind `antigravity-settings-record`). This file is the local
 * materialized view: `set()` emits the new generation, `current()` folds the peers' replicas in
 * (at most every REPLICA_SYNC_MS), and config.json seeds the store once (`seedFromConfig`). The
 * merge rule is settingsReplicatedStore's: newest generation; a same-generation conflict keeps the
 * stricter reserve and the NEWER model ladder. The older peer-pull (`mergePeer`) stays as a second
 * route and uses the same merge.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { ReplicatedRecordEmitter } from '../../../core/ReplicatedRecordEmitter.js';
import {
  AGY_SETTINGS_STORE_KEY,
  AGY_SETTINGS_RECORD_KEY,
  buildAgySettingsPut,
  foldAgySettingsReplicas,
  mergeAgySettings,
  agySettingsSeedFromConfig,
  type AgySettingsSeedConfig,
} from './settingsReplicatedStore.js';

export const AGY_AGENT_RESERVE_RELATIVE = 'state/antigravity-reserve.json';
export const AGY_AGENT_RESERVE_MAX_PCT = 50;

export interface AgyAgentReserve {
  minFiveHourPct: number;
  minWeeklyPct: number;
  /** Why it was set (required; logged). */
  reason: string;
  setAtMs: number;
  /** The machine that set it (or `merged` for a concurrent-write merge). */
  setBy: string | null;
  generation: number;
  /** Round-8 P9: the agent-wide review-lane model list (absent ⇒ each machine's config). */
  reviewerModels?: string[];
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function parseAgyAgentReserve(v: unknown): AgyAgentReserve | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (!isNum(o.minFiveHourPct) || !isNum(o.minWeeklyPct) || !isNum(o.generation) || !isNum(o.setAtMs)) return null;
  if (typeof o.reason !== 'string' || !o.reason.trim()) return null;
  if (o.generation < 1 || !Number.isInteger(o.generation)) return null;
  return {
    minFiveHourPct: clampPct(o.minFiveHourPct),
    minWeeklyPct: clampPct(o.minWeeklyPct),
    reason: o.reason.slice(0, 500),
    setAtMs: o.setAtMs,
    setBy: typeof o.setBy === 'string' ? o.setBy : null,
    generation: o.generation,
    ...(Array.isArray(o.reviewerModels) && o.reviewerModels.every((m) => typeof m === 'string' && m.length > 0 && m.length <= 100)
      ? { reviewerModels: (o.reviewerModels as string[]).slice(0, 10) } : {}),
  };
}

function clampPct(v: number): number {
  return Math.max(0, Math.min(AGY_AGENT_RESERVE_MAX_PCT, v));
}

/** The D66/D114 merge of a peer's record into ours; returns the record to keep (or null).
 *  Delegates to the replicated store's merge, so both routes agree. Returns `local` itself
 *  (same object) when nothing changes. */
export function mergeAgyAgentReserve(local: AgyAgentReserve | null, peer: AgyAgentReserve | null): AgyAgentReserve | null {
  if (!peer) return local;
  if (!local) return peer;
  const merged = mergeAgySettings({ record: local }, { record: peer });
  if (!merged) return local;
  return JSON.stringify(merged.record) === JSON.stringify(local) ? local : merged.record;
}

/** The replication seams (D114). Both optional: a store without them is machine-local. */
export interface AgyReserveReplication {
  /** Emit a written record (best effort; never throws into the caller). */
  emit?: (rec: AgyAgentReserve) => void;
  /** The peers' replicas of the settings record (own-origin, not yet merged). */
  loadReplicas?: () => Array<{ origin: string; data: Record<string, unknown>; envelopeOrigin?: string }>;
  /** Origins dropped by the operator (their replicas are ignored). */
  droppedOrigins?: () => ReadonlySet<string>;
}

/** How often `current()` folds the replicas in (the journal sync itself is the slower floor). */
export const AGY_RESERVE_REPLICA_SYNC_MS = 30_000;

/**
 * The getter for server wiring (helper A): build the seams from the live emitter and the
 * peer-stream reader. Either may be absent (journal off): that half is then omitted.
 */
export function agyReserveReplicationSeams(input: {
  emitter?: Pick<ReplicatedRecordEmitter, 'emit'> | null;
  peerStreams?: { loadAllOriginRecords(store: string): Map<string, Array<{ origin: string; envelope: { origin?: string }; data: Record<string, unknown> }>> } | null;
  droppedOrigins?: () => ReadonlySet<string>;
}): AgyReserveReplication {
  const out: AgyReserveReplication = {};
  if (input.emitter) {
    const emitter = input.emitter;
    out.emit = (rec) => { try { emitter.emit(AGY_SETTINGS_STORE_KEY, AGY_SETTINGS_RECORD_KEY, buildAgySettingsPut(rec)); } catch { /* @silent-fallback-ok — emission is best effort; the peer pull is the second route */ } };
  }
  if (input.peerStreams) {
    const streams = input.peerStreams;
    out.loadReplicas = () => [...streams.loadAllOriginRecords(AGY_SETTINGS_STORE_KEY).values()].flat()
      .map((r) => ({ origin: r.origin, envelopeOrigin: r.envelope?.origin, data: r.data }));
  }
  if (input.droppedOrigins) out.droppedOrigins = input.droppedOrigins;
  return out;
}

export class AgyAgentReserveStore {
  private readonly file: string;
  private cached: { mtimeMs: number; size: number; value: AgyAgentReserve | null } | null = null;

  private replication: AgyReserveReplication;
  private lastReplicaSyncMs = -Infinity;
  private readonly nowMs: () => number;

  constructor(private readonly deps: { stateDir: string; log?: (m: string) => void; selfMachineId?: () => string | null; replication?: AgyReserveReplication; now?: () => number }) {
    this.file = path.join(deps.stateDir, ...AGY_AGENT_RESERVE_RELATIVE.split('/'));
    this.replication = deps.replication ?? {};
    this.nowMs = deps.now ?? Date.now;
  }

  /** D114: attach (or replace) the replication seams after construction (server wiring). */
  setReplication(r: AgyReserveReplication | null): void {
    this.replication = r ?? {};
    this.lastReplicaSyncMs = -Infinity;
  }

  /** The agent-wide record, or null (the configured/default reserve then applies). */
  current(): AgyAgentReserve | null {
    if (this.replication.loadReplicas && this.nowMs() - this.lastReplicaSyncMs >= AGY_RESERVE_REPLICA_SYNC_MS) this.syncFromReplicas();
    return this.readLocal();
  }

  /**
   * D114: fold every peer replica into the local record (the replicated store's merge).
   * Returns true when the local record changed. A merge result is never re-emitted: every
   * machine computes the same merge from the same records.
   */
  syncFromReplicas(): boolean {
    this.lastReplicaSyncMs = this.nowMs();
    if (!this.replication.loadReplicas) return false;
    let folded: AgyAgentReserve | null = null;
    try {
      const dropped = this.replication.droppedOrigins?.() ?? new Set<string>();
      folded = foldAgySettingsReplicas(this.replication.loadReplicas(), dropped)?.record ?? null;
    } catch { return false; /* @silent-fallback-ok — unreadable replicas = no peer view this round */ }
    if (!folded) return false;
    const local = this.readLocal();
    const merged = mergeAgyAgentReserve(local, folded);
    if (!merged || merged === local) return false;
    this.write(merged);
    this.deps.log?.(`[antigravity] reserve now 5-hour ${merged.minFiveHourPct}%, weekly ${merged.minWeeklyPct}% (generation ${merged.generation}, replicated from ${folded.setBy ?? 'a peer'}): ${merged.reason}`);
    return true;
  }

  /**
   * D114: seed the store ONCE from config.json (`antigravity.admission.*`, `reviewerModels`).
   * Only when no record exists here or on any peer; a later config edit never overrides a
   * replicated generation. Returns the seeded record, or null.
   */
  seedFromConfig(cfg: AgySettingsSeedConfig | null | undefined, nowMs: number = this.nowMs()): AgyAgentReserve | null {
    if (this.replication.loadReplicas) this.syncFromReplicas();
    if (this.readLocal()) return null;
    let self: string | null = null;
    try { self = this.deps.selfMachineId?.() ?? null; } catch { self = null; /* @silent-fallback-ok — unstamped */ }
    const seed = agySettingsSeedFromConfig(cfg, nowMs, self);
    if (!seed) return null;
    this.write(seed);
    this.emit(seed);
    this.deps.log?.(`[antigravity] reserve seeded from config.json: 5-hour ${seed.minFiveHourPct}%, weekly ${seed.minWeeklyPct}% (generation 1)`);
    return seed;
  }

  private emit(rec: AgyAgentReserve): void {
    try { this.replication.emit?.(rec); } catch { /* @silent-fallback-ok — emission is best effort */ }
  }

  private readLocal(): AgyAgentReserve | null {
    let st: fs.Stats | null = null;
    try { st = fs.statSync(this.file); } catch { return null; /* @silent-fallback-ok — never set */ }
    if (this.cached && this.cached.mtimeMs === st.mtimeMs && this.cached.size === st.size) return this.cached.value;
    let value: AgyAgentReserve | null = null;
    try { value = parseAgyAgentReserve(JSON.parse(fs.readFileSync(this.file, 'utf8'))); } catch { value = null; /* @silent-fallback-ok — unreadable = unset (defaults apply) */ }
    this.cached = { mtimeMs: st.mtimeMs, size: st.size, value };
    return value;
  }

  /** The percentages for the gate's `agentReserve` hook. */
  /** The agent-wide reviewer models, or null (each machine's config then applies). */
  reviewerModels(): string[] | null {
    return this.current()?.reviewerModels ?? null;
  }

  values(): { minFiveHourPct: number; minWeeklyPct: number } | null {
    const c = this.current();
    return c ? { minFiveHourPct: c.minFiveHourPct, minWeeklyPct: c.minWeeklyPct } : null;
  }

  /** Set the reserve with a reason (required). Bumps the generation; logs the change. */
  set(input: { minFiveHourPct: number; minWeeklyPct: number; reason: string; reviewerModels?: string[] | null }, nowMs: number = Date.now()): AgyAgentReserve {
    const reason = String(input.reason ?? '').trim();
    if (!reason) throw new Error('a reason is required to change the Antigravity reserve');
    if (!isNum(input.minFiveHourPct) || !isNum(input.minWeeklyPct)) throw new Error('the reserve needs two percentages');
    const prev = this.current();
    let self: string | null = null;
    try { self = this.deps.selfMachineId?.() ?? null; } catch { self = null; /* @silent-fallback-ok — unstamped */ }
    const next: AgyAgentReserve = {
      minFiveHourPct: clampPct(input.minFiveHourPct),
      minWeeklyPct: clampPct(input.minWeeklyPct),
      reason: reason.slice(0, 500),
      setAtMs: nowMs,
      setBy: self,
      generation: (prev?.generation ?? 0) + 1,
    };
    // reviewerModels: given ⇒ replaced (null clears); omitted ⇒ kept from the previous record.
    const models = input.reviewerModels === undefined ? prev?.reviewerModels : input.reviewerModels ?? undefined;
    if (models && models.length) next.reviewerModels = models.filter((m) => typeof m === 'string' && m.length > 0 && m.length <= 100).slice(0, 10);
    const clamped = next.minFiveHourPct !== input.minFiveHourPct || next.minWeeklyPct !== input.minWeeklyPct;
    this.write(next);
    this.emit(next);
    this.deps.log?.(`[antigravity] reserve set to 5-hour ${next.minFiveHourPct}%, weekly ${next.minWeeklyPct}% (generation ${next.generation}): ${next.reason}${clamped ? ` (clamped to at most ${AGY_AGENT_RESERVE_MAX_PCT}%)` : ''}`);
    return next;
  }

  /** Merge a peer's published record (D66). Returns true when the local record changed. */
  mergePeer(raw: unknown): boolean {
    const peer = parseAgyAgentReserve(raw);
    if (!peer) return false;
    const local = this.current();
    const merged = mergeAgyAgentReserve(local, peer);
    if (!merged || merged === local) return false;
    this.write(merged);
    this.deps.log?.(`[antigravity] reserve now 5-hour ${merged.minFiveHourPct}%, weekly ${merged.minWeeklyPct}% (generation ${merged.generation}, from ${peer.setBy ?? 'a peer'}): ${merged.reason}`);
    return true;
  }

  private write(v: AgyAgentReserve): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 });
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(v) + '\n', { mode: 0o600 });
    fs.renameSync(tmp, this.file);
    this.cached = null;
  }
}

let active: AgyAgentReserveStore | null = null;
export function setActiveAgyAgentReserveStore(s: AgyAgentReserveStore | null): void { active = s; }
export function activeAgyAgentReserveStore(): AgyAgentReserveStore | null { return active; }
