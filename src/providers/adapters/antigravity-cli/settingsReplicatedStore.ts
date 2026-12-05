/**
 * D114: the carrier for the agent-wide Antigravity settings — `antigravity.admission.*` (the
 * job/review reserve) and `antigravity.reviewerModels` — a small replicated record store on the
 * generic WS2 machinery (ReplicatedRecordEmitter + ReplicatedKindRegistry + the HLC envelope).
 *
 * ONE record key (`agent`): the whole agent shares one value. Each write carries a generation
 * and a logged reason. Merge (the same on every machine, whatever order records arrive in):
 *   - the newest generation wins;
 *   - two records at the SAME generation with different reserve values are a concurrent
 *     conflicting write: the stricter (higher) of each percentage wins;
 *   - for the reviewer model ladder in that same conflict the NEWER write wins (setAtMs, then
 *     the HLC, then the lexically smaller list as the last tie-break).
 * config.json seeds it ONCE (generation 1, reason "seeded from config.json") when no record
 * exists here or on any peer. The machine-local file (agentReserve.ts) is the materialized
 * view the gate reads; replicas only ever reach it through this merge.
 *
 * No secret is carried: two percentages, a reason, a machine id and model names.
 */

import type { HlcTimestamp } from '../../../core/HybridLogicalClock.js';
import type { ReplicatedOp, StoreFieldSchema, StoreValidateContext } from '../../../core/ReplicatedRecordEnvelope.js';

export const AGY_SETTINGS_RECORD_KIND = 'antigravity-settings-record';
export const AGY_SETTINGS_STORE_KEY = 'antigravitySettings';
/** The single record key: the settings are agent-wide, never per machine. */
export const AGY_SETTINGS_RECORD_KEY = 'agent';
export const AGY_SETTINGS_SEED_REASON = 'seeded from config.json';

const MAX_PCT = 50;
const KNOWN_FIELDS = ['minFiveHourPct', 'minWeeklyPct', 'reason', 'setAtMs', 'setBy', 'generation', 'reviewerModels'] as const;
const MACHINE_ID_RE = /^[\w.:-]{1,64}$/;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export interface AgySettingsRecord {
  minFiveHourPct: number;
  minWeeklyPct: number;
  reason: string;
  setAtMs: number;
  setBy: string | null;
  generation: number;
  reviewerModels?: string[];
}

/** Validate a replicated record's store fields (pure). Null rejects the whole record. */
export function validateAgySettingsFields(raw: Readonly<Record<string, unknown>>): AgySettingsRecord | null {
  if (!isNum(raw.minFiveHourPct) || !isNum(raw.minWeeklyPct) || !isNum(raw.setAtMs) || !isNum(raw.generation)) return null;
  if (raw.minFiveHourPct < 0 || raw.minFiveHourPct > MAX_PCT || raw.minWeeklyPct < 0 || raw.minWeeklyPct > MAX_PCT) return null;
  if (!Number.isInteger(raw.generation) || raw.generation < 1 || raw.setAtMs < 0) return null;
  if (typeof raw.reason !== 'string' || !raw.reason.trim() || raw.reason.length > 500) return null;
  if (raw.setBy !== null && raw.setBy !== undefined && (typeof raw.setBy !== 'string' || !MACHINE_ID_RE.test(raw.setBy))) return null;
  let reviewerModels: string[] | undefined;
  if (raw.reviewerModels !== undefined) {
    if (!Array.isArray(raw.reviewerModels) || raw.reviewerModels.length > 10) return null;
    if (!raw.reviewerModels.every((m) => typeof m === 'string' && m.length > 0 && m.length <= 100 && !/[\u0000-\u001f\u007f]/.test(m))) return null;
    reviewerModels = [...raw.reviewerModels as string[]];
  }
  return {
    minFiveHourPct: raw.minFiveHourPct,
    minWeeklyPct: raw.minWeeklyPct,
    reason: raw.reason,
    setAtMs: raw.setAtMs,
    setBy: typeof raw.setBy === 'string' ? raw.setBy : null,
    generation: raw.generation,
    ...(reviewerModels ? { reviewerModels } : {}),
  };
}

export const agySettingsStoreSchema: StoreFieldSchema = {
  knownFields: KNOWN_FIELDS as unknown as ReadonlyArray<string>,
  pathSensitiveFields: [],
  validate(raw: Readonly<Record<string, unknown>>, _ctx: StoreValidateContext): Record<string, unknown> | null {
    // There is no delete: the settings are cleared only by a newer generation.
    if (raw.op === 'delete') return null;
    const v = validateAgySettingsFields(raw);
    return v ? { ...v } : null;
  },
};

/** The dual-registry registration (the static half is CoherenceJournal.JOURNAL_KINDS). Inert:
 *  emission stays gated behind `multiMachine.stateSync.antigravitySettings.enabled`. */
export const AGY_SETTINGS_KIND_REGISTRATION = {
  kind: AGY_SETTINGS_RECORD_KIND,
  store: AGY_SETTINGS_STORE_KEY,
  schema: agySettingsStoreSchema,
} as const;

/** Build a PUT record's envelope data for the emitter. */
export function buildAgySettingsPut(rec: AgySettingsRecord) {
  return (hlc: HlcTimestamp, origin: string, observed?: HlcTimestamp): Record<string, unknown> | null => {
    if (!validateAgySettingsFields(rec as unknown as Record<string, unknown>)) return null;
    return {
      minFiveHourPct: rec.minFiveHourPct, minWeeklyPct: rec.minWeeklyPct, reason: rec.reason,
      setAtMs: rec.setAtMs, setBy: rec.setBy, generation: rec.generation,
      ...(rec.reviewerModels ? { reviewerModels: rec.reviewerModels } : {}),
      recordKey: AGY_SETTINGS_RECORD_KEY, hlc, op: 'put' as ReplicatedOp, origin,
      ...(observed !== undefined ? { observed } : {}),
    };
  };
}

function cmpHlc(a: HlcTimestamp | undefined, b: HlcTimestamp | undefined): number {
  if (!a || !b) return a ? 1 : b ? -1 : 0;
  if (a.physical !== b.physical) return a.physical - b.physical;
  if (a.logical !== b.logical) return a.logical - b.logical;
  return a.node < b.node ? -1 : a.node > b.node ? 1 : 0;
}

/** A candidate for the merge: the record plus (for a replica) its HLC. */
export interface AgySettingsCandidate { record: AgySettingsRecord; hlc?: HlcTimestamp }

/**
 * The D114 merge of two candidates (commutative and associative, so every machine converges).
 * Returns the record to keep.
 */
export function mergeAgySettings(a: AgySettingsCandidate | null, b: AgySettingsCandidate | null): AgySettingsCandidate | null {
  if (!a) return b;
  if (!b) return a;
  if (a.record.generation !== b.record.generation) return a.record.generation > b.record.generation ? a : b;
  const ra = a.record, rb = b.record;
  const ma = JSON.stringify(ra.reviewerModels ?? null), mb = JSON.stringify(rb.reviewerModels ?? null);
  if (ra.minFiveHourPct === rb.minFiveHourPct && ra.minWeeklyPct === rb.minWeeklyPct && ma === mb) {
    // Same values: keep one deterministically (the newer write) so the reason/setBy converge.
    return newer(a, b);
  }
  const n = newer(a, b);
  const sameReserve = ra.minFiveHourPct === rb.minFiveHourPct && ra.minWeeklyPct === rb.minWeeklyPct;
  const merged: AgySettingsRecord = {
    minFiveHourPct: Math.max(ra.minFiveHourPct, rb.minFiveHourPct),
    minWeeklyPct: Math.max(ra.minWeeklyPct, rb.minWeeklyPct),
    reason: sameReserve
      ? n.record.reason
      : 'two machines set the reserve at once; the stricter values were kept',
    setAtMs: Math.max(ra.setAtMs, rb.setAtMs),
    setBy: sameReserve ? n.record.setBy : 'merged',
    generation: ra.generation,
    // The model ladder: the newer write wins (D114), never a blend.
    ...(n.record.reviewerModels ? { reviewerModels: n.record.reviewerModels } : {}),
  };
  return { record: merged, hlc: cmpHlc(a.hlc, b.hlc) >= 0 ? a.hlc : b.hlc };
}

function newer(a: AgySettingsCandidate, b: AgySettingsCandidate): AgySettingsCandidate {
  if (a.record.setAtMs !== b.record.setAtMs) return a.record.setAtMs > b.record.setAtMs ? a : b;
  const h = cmpHlc(a.hlc, b.hlc);
  if (h !== 0) return h > 0 ? a : b;
  const ma = JSON.stringify(a.record.reviewerModels ?? null), mb = JSON.stringify(b.record.reviewerModels ?? null);
  return ma <= mb ? a : b;
}

/** Fold every replica (already envelope-validated, own-origin only) into one candidate. */
export function foldAgySettingsReplicas(
  entries: Array<{ origin: string; data: Record<string, unknown>; envelopeOrigin?: string }>,
  droppedOrigins: ReadonlySet<string> = new Set(),
): AgySettingsCandidate | null {
  let out: AgySettingsCandidate | null = null;
  for (const e of entries) {
    if (droppedOrigins.has(e.origin)) continue;
    if (e.envelopeOrigin !== undefined && e.envelopeOrigin !== e.origin) continue; // anti-forgery
    if (e.data.op === 'delete' || e.data.recordKey !== AGY_SETTINGS_RECORD_KEY) continue;
    const rec = validateAgySettingsFields(e.data);
    if (!rec) continue;
    const hlc = e.data.hlc as HlcTimestamp | undefined;
    out = mergeAgySettings(out, { record: rec, ...(hlc ? { hlc } : {}) });
  }
  return out;
}

/** The config.json values that seed the store once (absent fields fall back to the defaults). */
export interface AgySettingsSeedConfig {
  admission?: { minFiveHourPct?: unknown; minWeeklyPct?: unknown } | null;
  reviewerModels?: unknown;
}

export const AGY_DEFAULT_MIN_FIVE_HOUR_PCT = 20;
export const AGY_DEFAULT_MIN_WEEKLY_PCT = 15;

/** The generation-1 seed record from config.json, or null when config sets nothing. */
export function agySettingsSeedFromConfig(cfg: AgySettingsSeedConfig | null | undefined, nowMs: number, selfMachineId: string | null): AgySettingsRecord | null {
  if (!cfg) return null;
  const a = cfg.admission ?? undefined;
  const five = a && isNum(a.minFiveHourPct) ? a.minFiveHourPct : undefined;
  const week = a && isNum(a.minWeeklyPct) ? a.minWeeklyPct : undefined;
  const models = Array.isArray(cfg.reviewerModels) && cfg.reviewerModels.every((m) => typeof m === 'string' && m.length > 0 && m.length <= 100)
    ? (cfg.reviewerModels as string[]).slice(0, 10) : undefined;
  if (five === undefined && week === undefined && !models?.length) return null;
  const clamp = (v: number) => Math.max(0, Math.min(MAX_PCT, v));
  return {
    minFiveHourPct: clamp(five ?? AGY_DEFAULT_MIN_FIVE_HOUR_PCT),
    minWeeklyPct: clamp(week ?? AGY_DEFAULT_MIN_WEEKLY_PCT),
    reason: AGY_SETTINGS_SEED_REASON,
    setAtMs: nowMs,
    setBy: selfMachineId,
    generation: 1,
    ...(models?.length ? { reviewerModels: models } : {}),
  };
}
