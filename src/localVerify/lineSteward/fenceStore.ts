/**
 * Governed by: Judgment Within Floors; Signal vs. Authority; Never Silently Cut the Data a Decision Depends On.
 *
 * Fence records (spec docs/specs/test-machine-version-self-heal.md A2).
 *
 * Today a test machine leaves the line through one config bit, `monitoring.localVerify.peer.enabled=false`,
 * which records neither who set it nor when it may be lifted: that is how the M5 sat out for a
 * day behind a maintenance window nobody had declared an end for. Every fence is now a RECORD
 * in `state/local-verify/peer-fences.json` on the fenced machine, written through one route in
 * two phases (record `pending` → config write → record `active`), bound to the config by
 * `monitoring.localVerify.peer.fenceSetHash` (sha256 over the sorted ids of the active records)
 * so a config bit with no matching record set is `unknown`: alarm-only, never lifted by a machine.
 *
 * `clearsWhen` is the AUTHORITY, not `by`: `manual` is lifted only by a person's principals or
 * the configured alarm session; a checkable condition (`fingerprint-equals-lead`,
 * `lead-version-equals`, `until:<ISO>`) is the caller's declared intent that the fence lift
 * itself when the condition holds, and the steward or any bearer caller may lift it then.
 *
 * Machine-local, proxied-on-read (spec Multi-machine posture): written only by the machine
 * it describes, served in that machine's peer-status, read by the lead's monitor. Excluded
 * from backup and git sync: a record is meaningful only beside the config it binds to.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { atomicWriteFileSync } from '../../core/hostSemaphoreCore.js';
import type { MachineSigner } from '../../core/AppRecordSignatures.js';

export const FENCE_REASON_CODES = Object.freeze(['maintenance-window', 'version-skew', 'memory', 'qualification', 'operator', 'other'] as const);
export type FenceReasonCode = typeof FENCE_REASON_CODES[number];

export type FenceClearsWhen = 'manual' | 'fingerprint-equals-lead' | 'lead-version-equals' | `until:${string}`;

export type FenceState = 'pending' | 'active' | 'lifting';

export interface FenceRecord {
  id: string;
  /** Free-form label restricted to the record alphabet: `stewardship:two-window`, `person`, `line-steward`, `config-patch`. */
  by: string;
  reasonCode: FenceReasonCode;
  /** Optional free text, capped and stripped; rendered quoted and labelled peer-reported. */
  note?: string;
  at: string;
  clearsWhen: FenceClearsWhen;
  state: FenceState;
  /** Lifecycle trail (metadata only). */
  liftRequestedAt?: string;
  liftBy?: string;
  /** The machine key over the other fields: tamper evidence only. */
  sig?: { machineId: string; signerKeyHash: string; sig: string };
}

export const FENCE_LABEL_RE = /^[A-Za-z0-9._:-]{1,64}$/;
const FENCE_ID_RE = /^f-[0-9a-f]{16}$/;

/** The payload the record signature covers: every field but `sig`, keys sorted. */
export function fenceRecordPayload(rec: Omit<FenceRecord, 'sig'>): string {
  const keys = Object.keys(rec).filter((k) => k !== 'sig').sort();
  const obj: Record<string, unknown> = {};
  for (const k of keys) obj[k] = (rec as Record<string, unknown>)[k];
  return `instar-lv-peer-fence-v1\n${JSON.stringify(obj)}`;
}

/** sha256 over the sorted ids of the ACTIVE records (`pending` and `lifting` excluded). */
export function fenceSetHash(records: readonly FenceRecord[]): string | null {
  const ids = records.filter((r) => r.state === 'active').map((r) => r.id).sort();
  if (ids.length === 0) return null;
  return crypto.createHash('sha256').update(ids.join('\n')).digest('hex');
}

/** Strip control characters and newlines; cap the length. */
export function sanitizeNote(raw: unknown, maxChars: number): string | undefined {
  if (typeof raw !== 'string') return undefined;
  // eslint-disable-next-line no-control-regex
  const cleaned = raw.replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return undefined;
  return cleaned.slice(0, maxChars);
}

export type ClearsWhenCheck =
  | { ok: true; value: FenceClearsWhen }
  | { ok: false; reason: string };

/** Validate a `clearsWhen`: `until:` must parse, lie in the future and within the horizon. */
export function parseClearsWhen(raw: unknown, opts: { now: number; untilHorizonDays: number }): ClearsWhenCheck {
  if (raw === 'manual' || raw === 'fingerprint-equals-lead' || raw === 'lead-version-equals') return { ok: true, value: raw };
  if (typeof raw === 'string' && raw.startsWith('until:')) {
    const iso = raw.slice('until:'.length);
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return { ok: false, reason: 'until-not-a-time' };
    if (t <= opts.now) return { ok: false, reason: 'until-in-the-past' };
    if (t - opts.now > opts.untilHorizonDays * 24 * 3_600_000) return { ok: false, reason: `until-beyond-${opts.untilHorizonDays}-days` };
    return { ok: true, value: `until:${new Date(t).toISOString()}` };
  }
  return { ok: false, reason: 'clears-when-unknown' };
}

/** A caller's principal class, as the routes establish it (the A5 authorization matrix). */
export type FencePrincipal =
  | { kind: 'bearer' }
  | { kind: 'person'; via: 'dashboard-pin' | 'paired-app' }
  | { kind: 'alarm-session'; machineId: string }
  | { kind: 'steward' };

/** May this principal create a fence? Any caller may; a person is recorded as `person`. */
export function mayCreateFence(_p: FencePrincipal): boolean {
  return true;
}

/**
 * May this principal lift this record now? A checkable record whose predicate holds: the
 * steward or any caller. A `manual` record: a person's principals or the configured alarm
 * session only. A checkable record whose predicate does NOT hold is treated like `manual`
 * (lifting it early is a person's decision).
 */
export function mayLiftFence(p: FencePrincipal, rec: FenceRecord, predicateHolds: boolean): boolean {
  if (rec.clearsWhen !== 'manual' && predicateHolds) return true;
  return p.kind === 'person' || p.kind === 'alarm-session';
}

/** What the config currently says; read fresh on every decision (config is rewritten by migrations and PATCHes). */
export interface FenceConfigView { peerEnabled: boolean | undefined; fenceSetHash: string | undefined }

/**
 * The one writer of `peer.enabled` + `peer.fenceSetHash`, in ONE config write. The wiring
 * implements it over LiveConfig and the runtime config object; tests use a map.
 */
export interface FenceConfigPort {
  read(): FenceConfigView;
  write(next: { peerEnabled: boolean; fenceSetHash: string | null }): void;
}

export interface FenceStoreDeps {
  stateDir: string;
  config: FenceConfigPort;
  signer?: MachineSigner | null;
  now?: () => number;
  maxActiveFences: number;
  noteMaxChars: number;
  untilHorizonDays: number;
  /** Metadata-only audit sink (the Local Verify audit log). */
  audit?: (row: Record<string, unknown>) => void;
  /** A deduped alarm for an `unknown` disable; delivery is the steward's. */
  onUnknown?: (detail: { peerEnabled: boolean | undefined; fenceSetHash: string | undefined; activeHash: string | null; activeIds: string[] }) => void;
}

export type FenceCreateResult =
  | { ok: true; record: FenceRecord; alreadyActive?: boolean }
  | { ok: false; reason: 'bad-by' | 'bad-reason-code' | 'too-many-active' | 'cas-failed' | 'write-failed' | string; detail?: string };

export type FenceLiftResult =
  | { ok: true; record: FenceRecord; peerEnabled: boolean; remainingActive: number }
  | { ok: false; reason: 'not-found' | 'not-active' | 'forbidden' | 'predicate-not-met' | 'cas-failed' | 'write-failed'; detail?: string };

/** The posture the store reports: active records, or an `unknown` disable. */
export interface FencePosture {
  active: FenceRecord[];
  pending: FenceRecord[];
  peerEnabled: boolean | undefined;
  /** `peer.enabled=false` with no record set that hashes to the config's `fenceSetHash`. */
  unknown: boolean;
  unknownDetail?: string;
}

export class FenceStore {
  private readonly filePath: string;
  private readonly now: () => number;
  private records: FenceRecord[] = [];
  private loaded = false;
  private lastUnknownKey: string | null = null;

  static relPath(): string { return 'state/local-verify/peer-fences.json'; }

  constructor(private readonly d: FenceStoreDeps) {
    this.filePath = path.join(d.stateDir, 'state', 'local-verify', 'peer-fences.json');
    this.now = d.now ?? (() => Date.now());
  }

  private load(): void {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as { version?: number; records?: unknown };
      const list = Array.isArray(raw.records) ? raw.records : [];
      this.records = list.filter((r): r is FenceRecord => this.validRecord(r));
    } catch {
      this.records = []; // no file yet, or unreadable: the config/hash comparison will say `unknown` if a disable exists
    }
  }

  private validRecord(r: unknown): boolean {
    if (!r || typeof r !== 'object') return false;
    const x = r as Record<string, unknown>;
    return typeof x.id === 'string' && FENCE_ID_RE.test(x.id)
      && typeof x.by === 'string' && FENCE_LABEL_RE.test(x.by)
      && typeof x.reasonCode === 'string' && (FENCE_REASON_CODES as readonly string[]).includes(x.reasonCode)
      && typeof x.at === 'string' && Number.isFinite(Date.parse(x.at))
      && typeof x.clearsWhen === 'string'
      && (x.state === 'pending' || x.state === 'active' || x.state === 'lifting');
  }

  private persist(): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true, mode: 0o700 });
    atomicWriteFileSync(this.filePath, JSON.stringify({ version: 1, records: this.records }, null, 2) + '\n', { mode: 0o600, operation: 'FenceStore.persist' });
  }

  private sign(rec: Omit<FenceRecord, 'sig'>): FenceRecord {
    const s = this.d.signer;
    if (!s) return { ...rec };
    try { return { ...rec, sig: s.sign(fenceRecordPayload(rec)) }; } catch { return { ...rec }; } // @silent-fallback-ok — tamper evidence only; an unsigned record is still a record
  }

  /** The active records (the only ones the lead and the peer-status show). */
  active(): FenceRecord[] { this.load(); return this.records.filter((r) => r.state === 'active'); }

  all(): FenceRecord[] { this.load(); return [...this.records]; }

  /**
   * Boot recovery: complete or roll back any `pending`/`lifting` record against the config
   * found, so a crash between the two writes never produces `unknown` by itself.
   */
  recoverAtBoot(): { completed: string[]; rolledBack: string[] } {
    this.load();
    const completed: string[] = [];
    const rolledBack: string[] = [];
    const cfg = this.d.config.read();
    let changed = false;
    for (const rec of this.records) {
      if (rec.state === 'pending') {
        // The config write happened iff the hash INCLUDING this record matches.
        const withIt = fenceSetHash([...this.records.filter((r) => r.state === 'active'), { ...rec, state: 'active' }]);
        if (cfg.peerEnabled === false && cfg.fenceSetHash === withIt) { rec.state = 'active'; completed.push(rec.id); }
        else { rec.state = 'lifting'; rolledBack.push(rec.id); }
        changed = true;
      }
    }
    // A `lifting` record whose id is no longer in the config hash is gone; one still in it stays active.
    const activeHash = fenceSetHash(this.records);
    for (const rec of this.records) {
      if (rec.state === 'lifting') {
        const stillBound = cfg.fenceSetHash !== undefined && cfg.fenceSetHash === fenceSetHash([...this.records.filter((r) => r.state === 'active'), { ...rec, state: 'active' }]);
        if (stillBound) { rec.state = 'active'; completed.push(rec.id); }
        else { this.archive(rec, 'boot-recovery'); }
        changed = true;
      }
    }
    this.records = this.records.filter((r) => r.state !== 'lifting');
    if (changed) this.persist();
    void activeHash;
    return { completed, rolledBack };
  }

  private archive(rec: FenceRecord, how: string): void {
    this.d.audit?.({ event: 'peer-fence-archived', id: rec.id, by: rec.by, reasonCode: rec.reasonCode, clearsWhen: rec.clearsWhen, at: rec.at, how, archivedAt: new Date(this.now()).toISOString() });
  }

  /** The posture: active records, or an `unknown` disable (config bit with no matching set). */
  posture(): FencePosture {
    this.load();
    const cfg = this.d.config.read();
    const active = this.active();
    const hash = fenceSetHash(active);
    let unknown = false;
    let unknownDetail: string | undefined;
    if (cfg.peerEnabled === false) {
      if (active.length === 0) { unknown = true; unknownDetail = 'peer.enabled is false with no active fence record'; }
      else if (cfg.fenceSetHash !== hash) { unknown = true; unknownDetail = 'the active fence set does not hash to peer.fenceSetHash'; }
    }
    if (unknown) {
      const key = `${String(cfg.fenceSetHash)}|${hash ?? ''}|${active.map((r) => r.id).join(',')}`;
      if (key !== this.lastUnknownKey) {
        this.lastUnknownKey = key;
        this.d.audit?.({ event: 'peer-fence-unknown', peerEnabled: cfg.peerEnabled, fenceSetHash: cfg.fenceSetHash ?? null, activeHash: hash, activeIds: active.map((r) => r.id) });
        this.d.onUnknown?.({ peerEnabled: cfg.peerEnabled, fenceSetHash: cfg.fenceSetHash, activeHash: hash, activeIds: active.map((r) => r.id) });
      }
    } else {
      this.lastUnknownKey = null;
    }
    return { active, pending: this.records.filter((r) => r.state === 'pending'), peerEnabled: cfg.peerEnabled, unknown, ...(unknownDetail ? { unknownDetail } : {}) };
  }

  /**
   * Create a fence: record `pending` → one config write (`peer.enabled=false` + the new set
   * hash, CAS on what was read) → record `active`. Several concurrent fences are valid at once
   * up to the cap. The same `by`+`reasonCode`+`clearsWhen` already active is returned as such.
   */
  create(input: { by: string; reasonCode: string; clearsWhen: FenceClearsWhen; note?: unknown; principal?: FencePrincipal }): FenceCreateResult {
    this.load();
    if (!FENCE_LABEL_RE.test(input.by)) return { ok: false, reason: 'bad-by' };
    if (!(FENCE_REASON_CODES as readonly string[]).includes(input.reasonCode)) return { ok: false, reason: 'bad-reason-code' };
    // An `unknown` disable (config bit with no matching record set) is alarm-only: a machine or a plain
    // bearer caller may not write a record over it and so make the bit "known" again; a person may.
    if (this.posture().unknown && input.principal?.kind !== 'person') return { ok: false, reason: 'unknown-posture', detail: 'peer.enabled is false with no matching fence record; only a person (dashboard or app) may record a fence over it' };
    const existing = this.active().find((r) => r.by === input.by && r.reasonCode === input.reasonCode && r.clearsWhen === input.clearsWhen);
    if (existing) return { ok: true, record: existing, alreadyActive: true };
    if (this.active().length >= this.d.maxActiveFences) {
      this.d.audit?.({ event: 'peer-fence-refused', reason: 'too-many-active', cap: this.d.maxActiveFences, by: input.by, reasonCode: input.reasonCode });
      return { ok: false, reason: 'too-many-active', detail: `at most ${this.d.maxActiveFences} active fence records` };
    }
    const before = this.d.config.read();
    const note = sanitizeNote(input.note, this.d.noteMaxChars);
    const rec = this.sign({
      id: `f-${crypto.randomBytes(8).toString('hex')}`,
      by: input.by,
      reasonCode: input.reasonCode as FenceReasonCode,
      ...(note ? { note } : {}),
      at: new Date(this.now()).toISOString(),
      clearsWhen: input.clearsWhen,
      state: 'pending',
    });
    this.records.push(rec);
    try { this.persist(); } catch (err) { this.records = this.records.filter((r) => r !== rec); return { ok: false, reason: 'write-failed', detail: err instanceof Error ? err.message : String(err) }; }
    // CAS: the config must still say what we read (another writer in between restarts the attempt).
    const nowCfg = this.d.config.read();
    if (nowCfg.peerEnabled !== before.peerEnabled || nowCfg.fenceSetHash !== before.fenceSetHash) {
      this.records = this.records.filter((r) => r !== rec);
      this.persist();
      return { ok: false, reason: 'cas-failed' };
    }
    const nextHash = fenceSetHash([...this.active(), { ...rec, state: 'active' }]);
    try {
      this.d.config.write({ peerEnabled: false, fenceSetHash: nextHash });
    } catch (err) {
      this.records = this.records.filter((r) => r !== rec);
      this.persist();
      return { ok: false, reason: 'write-failed', detail: err instanceof Error ? err.message : String(err) };
    }
    rec.state = 'active';
    this.persist();
    this.d.audit?.({ event: 'peer-fence-created', id: rec.id, by: rec.by, reasonCode: rec.reasonCode, clearsWhen: rec.clearsWhen, activeCount: this.active().length });
    return { ok: true, record: rec };
  }

  /**
   * Lift one record: `lifting` → config write (either `peer.enabled=true` with no hash when it
   * was the last active record, or the remaining set's hash with `peer.enabled=false`) → archived.
   * The caller establishes `predicateHolds` (re-evaluated server-side) and the principal.
   */
  lift(id: string, principal: FencePrincipal, predicateHolds: boolean, liftBy: string): FenceLiftResult {
    this.load();
    const rec = this.records.find((r) => r.id === id);
    if (!rec) return { ok: false, reason: 'not-found' };
    if (rec.state !== 'active') return { ok: false, reason: 'not-active' };
    if (!mayLiftFence(principal, rec, predicateHolds)) {
      return { ok: false, reason: rec.clearsWhen !== 'manual' && !predicateHolds ? 'predicate-not-met' : 'forbidden' };
    }
    const before = this.d.config.read();
    const expectedHash = fenceSetHash(this.active());
    if (before.peerEnabled !== false || before.fenceSetHash !== expectedHash) {
      return { ok: false, reason: 'cas-failed', detail: 'config does not match the active record set; the posture is unknown' };
    }
    rec.state = 'lifting';
    rec.liftRequestedAt = new Date(this.now()).toISOString();
    rec.liftBy = FENCE_LABEL_RE.test(liftBy) ? liftBy : 'unknown';
    try { this.persist(); } catch (err) { rec.state = 'active'; return { ok: false, reason: 'write-failed', detail: err instanceof Error ? err.message : String(err) }; }
    const remaining = this.active();
    const nextHash = fenceSetHash(remaining);
    try {
      this.d.config.write({ peerEnabled: remaining.length === 0 ? true : false, fenceSetHash: nextHash });
    } catch (err) {
      rec.state = 'active';
      this.persist();
      return { ok: false, reason: 'write-failed', detail: err instanceof Error ? err.message : String(err) };
    }
    this.archive(rec, `lift:${rec.liftBy}`);
    this.records = this.records.filter((r) => r !== rec);
    this.persist();
    this.d.audit?.({ event: 'peer-fence-lifted', id: rec.id, by: rec.by, liftBy: rec.liftBy, clearsWhen: rec.clearsWhen, remainingActive: remaining.length, peerEnabled: remaining.length === 0 });
    return { ok: true, record: rec, peerEnabled: remaining.length === 0, remainingActive: remaining.length };
  }

  /**
   * `PATCH /config` turned `peer.enabled` true: archive every active record and clear the hash
   * (A2: active records never sit beside `enabled: true`). The route applies the principal
   * matrix first; this only keeps the file coherent.
   */
  archiveAllForEnable(by: string): string[] {
    this.load();
    const ids = this.active().map((r) => r.id);
    for (const rec of this.active()) this.archive(rec, `enable:${by}`);
    this.records = this.records.filter((r) => r.state !== 'active');
    this.persist();
    return ids;
  }

  /**
   * `PATCH /config` turned `peer.enabled` false directly: mint a `manual` record (`by: config-patch`)
   * through the same two-phase step, so a plain config write can no longer produce an unrecorded disable.
   */
  mintForDirectDisable(): FenceCreateResult {
    return this.create({ by: 'config-patch', reasonCode: 'operator', clearsWhen: 'manual' });
  }
}
