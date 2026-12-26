/**
 * Governed by: Never Silently Cut the Data a Decision Depends On; Cross-Machine Coherence — One Agent, Robust Under Degraded Conditions.
 *
 * The lead's durable Line Steward state (spec docs/specs/test-machine-version-self-heal.md
 * A1 skew rows and A3 out-of-line episodes).
 *
 * Two files under `state/local-verify/`, written only by the lease-holding lead, served
 * pool-wide through `?scope=pool`, adopted by the next lead on takeover through the signed
 * `lineEpisodes` pool read (unified posture):
 *
 * - `skew.json`: one OPEN row per peer whose components differ from the lead's, plus a bounded
 *   ring of CLOSED rows per peer from which the flapping and `lead-unstable` counts are
 *   computed, so a lead restart never resets them.
 * - `line-episodes.json`: per machine, the open out-of-line episode (reason codes, since when,
 *   what has been alarmed) and a ring of closed ones.
 *
 * Bounded accumulation: attempts newest N with `droppedCount`; rings keep the newest `ringKeep`
 * and never drop an entry younger than the flapping window, under a hard `ringCeiling`.
 * Truncation is never silent: the counts are in the file and the alarm says so.
 */

import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../../core/SafeFsExecutor.js';
import type { SkewCause, VerifierComponents } from './verifierComponents.js';

// ── Skew rows (A1) ────────────────────────────────────────────────────────

export type AttemptKind = 'reservation' | 'outcome' | 'waiting';
export type AttemptOutcome = 'ok' | 'failed' | 'waiting' | 'superseded';

export interface SkewAttempt {
  seq: number;
  at: string;
  kind: AttemptKind;
  outcome: AttemptOutcome;
  /** An enumerated reason code (`waiting:restart-held`, `install-failed`, ...); peer text never. */
  reason: string;
  targetVersion?: string;
  leaseEpoch: number;
  /** The peer's own reservation id, so a reservation with no outcome is reconciled after boot. */
  reservationId?: string;
}

/** How long a machine may trail a new lead version before the episode counts towards flapping. */
const VERSION_CATCH_UP_MS = 15 * 60_000;

export type SkewOutcome = 'superseded' | 're-admitted' | 'cleared-externally';

export interface SkewRow {
  episodeId: string;
  machineId: string;
  openedAt: string;
  lastSeenAt: string;
  leaseEpoch: number;
  lead: VerifierComponents;
  peer: VerifierComponents | null;
  causes: SkewCause[];
  attempts: SkewAttempt[];
  droppedCount: number;
  /** Failed repair attempts charged to this episode. */
  failures: number;
  /** When set, repairs for this machine stop until acknowledged (B5). */
  breaker?: 'flapping' | 'permanent-failure' | 'lead-unstable';
  ack?: { at: string; by: string; expiresAt: string; claim?: string };
  outcome?: SkewOutcome;
  closedAt?: string;
  /** Set once the lead's first real lane result from this peer after the repair was recorded. */
  firstLaneAfterRepairAt?: string;
}

export interface SkewFile {
  version: 1;
  open: Record<string, SkewRow>;
  closed: Record<string, SkewRow[]>;
  /** Written by the lead that owns the file; a takeover adopts rows and rewrites it. */
  leadMachineId: string;
  updatedAt: string;
}

// ── Out-of-line episodes (A3) ─────────────────────────────────────────────

/**
 * Reason codes are the enumerated values; a fence's `by` or a peer-written string is rendered
 * quoted beside the code, never inside it.
 */
export type LineReasonCode =
  | `skew:${string}`
  | 'peer-disabled'
  | `memory:${string}`
  | 'unreachable'
  | 'auth-refused'
  | 'restart-pending'
  | 'service-not-built'
  | 'verifier-hold'
  | 'qualification-withdrawn'
  | 'parked'
  | 'unknown';

export interface LineReasonDetail {
  code: LineReasonCode;
  /** Peer-reported labels, already restricted to the record alphabet, rendered quoted. */
  labels?: string[];
  httpStatus?: 401 | 403;
  /** Diagnostic fingerprints only. These do not establish package versions or repair authority. */
  verifierBuilds?: { lead: string; peer: string };
}

export interface LineEpisode {
  id: string;
  machineId: string;
  openedAt: string;
  /** The current reason set (updated each tick). */
  reasons: LineReasonDetail[];
  /** Bounded history of reason-set changes. */
  reasonChanges: Array<{ at: string; codes: string[] }>;
  /** The machine has been in line continuously since this time (hysteresis clock), or null while out. */
  inLineSince: string | null;
  /** Alarm bookkeeping for this episode. */
  alarm: {
    firstAt: string | null;
    remindersSent: number;
    dailyReminders: number;
    lastReminderAt: string | null;
    /** Reason codes that were part of the last alarm; a new code re-arms a reminder. */
    alarmedCodes: string[];
    historyTruncated: boolean;
  };
  closedAt?: string;
}

export interface LineMachineState {
  open: LineEpisode | null;
  closed: LineEpisode[];
  droppedCount: number;
  ack?: { at: string; by: string; expiresAt: string; claim?: string };
}

export interface LineEpisodesFile {
  version: 1;
  machines: Record<string, LineMachineState>;
  leadMachineId: string;
  updatedAt: string;
  /** Set on the first write after a takeover whose adoption read failed. */
  historyNotRecovered?: boolean;
}

export interface RingBounds { keep: number; ceiling: number; windowMs: number }

/**
 * Trim a ring of closed entries: keep the newest `keep`, never drop one younger than the
 * window, and never exceed the ceiling. Returns the kept list and how many were dropped.
 */
export function trimRing<T extends { closedAt?: string; openedAt: string }>(entries: T[], bounds: RingBounds, nowMs: number): { kept: T[]; dropped: number } {
  const sorted = [...entries].sort((a, b) => Date.parse(b.closedAt ?? b.openedAt) - Date.parse(a.closedAt ?? a.openedAt));
  const kept: T[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const e = sorted[i];
    const age = nowMs - Date.parse(e.closedAt ?? e.openedAt);
    const young = Number.isFinite(age) && age <= bounds.windowMs;
    if (kept.length < bounds.keep || (young && kept.length < bounds.ceiling)) kept.push(e);
  }
  return { kept, dropped: sorted.length - kept.length };
}

export interface LineStateDeps {
  stateDir: string;
  leadMachineId: string;
  now?: () => number;
  attemptsKept: number;
  ring: RingBounds;
}

/** One writer for both files: serialized, atomic, 0600, on change only. */
export class LineStateStore {
  private readonly skewPath: string;
  private readonly episodesPath: string;
  private readonly now: () => number;
  private skew: SkewFile | null = null;
  private episodes: LineEpisodesFile | null = null;
  private skewDirty = false;
  private episodesDirty = false;

  static skewRelPath(): string { return 'state/local-verify/skew.json'; }
  static episodesRelPath(): string { return 'state/local-verify/line-episodes.json'; }

  constructor(private readonly d: LineStateDeps) {
    const dir = path.join(d.stateDir, 'state', 'local-verify');
    this.skewPath = path.join(dir, 'skew.json');
    this.episodesPath = path.join(dir, 'line-episodes.json');
    this.now = d.now ?? (() => Date.now());
  }

  private nowIso(): string { return new Date(this.now()).toISOString(); }

  // ── load / persist ──

  private readJson<T>(file: string): T | null {
    try { return JSON.parse(fs.readFileSync(file, 'utf-8')) as T; } catch { return null; } // @silent-fallback-ok — no file yet, or unreadable: start empty and say so through `recovered`
  }

  loadSkew(): SkewFile {
    if (this.skew) return this.skew;
    const raw = this.readJson<SkewFile>(this.skewPath);
    this.skew = raw && raw.version === 1 && raw.open && raw.closed
      ? raw
      : { version: 1, open: {}, closed: {}, leadMachineId: this.d.leadMachineId, updatedAt: this.nowIso() };
    return this.skew;
  }

  loadEpisodes(): LineEpisodesFile {
    if (this.episodes) return this.episodes;
    const raw = this.readJson<LineEpisodesFile>(this.episodesPath);
    this.episodes = raw && raw.version === 1 && raw.machines
      ? raw
      : { version: 1, machines: {}, leadMachineId: this.d.leadMachineId, updatedAt: this.nowIso() };
    return this.episodes;
  }

  /** Whether a prior lead's files were found on disk (takeover adoption from local copies). */
  hasLocalHistory(): boolean {
    return fs.existsSync(this.skewPath) || fs.existsSync(this.episodesPath);
  }

  markSkewDirty(): void { this.skewDirty = true; }
  markEpisodesDirty(): void { this.episodesDirty = true; }

  /** Write whatever changed. One atomic write per file, 0600. */
  flush(): void {
    if (this.skewDirty && this.skew) {
      this.skew.leadMachineId = this.d.leadMachineId;
      this.skew.updatedAt = this.nowIso();
      fs.mkdirSync(path.dirname(this.skewPath), { recursive: true, mode: 0o700 });
      SafeFsExecutor.atomicWriteJsonSync(this.skewPath, this.skew, { operation: 'LineStateStore.skew', mode: 0o600 }); /* state-registry: local-verify-line-steward */
      this.skewDirty = false;
    }
    if (this.episodesDirty && this.episodes) {
      this.episodes.leadMachineId = this.d.leadMachineId;
      this.episodes.updatedAt = this.nowIso();
      fs.mkdirSync(path.dirname(this.episodesPath), { recursive: true, mode: 0o700 });
      SafeFsExecutor.atomicWriteJsonSync(this.episodesPath, this.episodes, { operation: 'LineStateStore.episodes', mode: 0o600 }); /* state-registry: local-verify-line-steward */
      this.episodesDirty = false;
    }
  }

  /** Replace both files with an adopted copy (takeover), then flush. */
  adopt(skew: SkewFile | null, episodes: LineEpisodesFile | null, historyNotRecovered: boolean): void {
    if (skew) { this.skew = { ...skew, leadMachineId: this.d.leadMachineId }; this.skewDirty = true; }
    if (episodes) { this.episodes = { ...episodes, leadMachineId: this.d.leadMachineId }; this.episodesDirty = true; }
    if (historyNotRecovered) {
      const e = this.loadEpisodes();
      e.historyNotRecovered = true;
      this.episodesDirty = true;
    }
    this.flush();
  }

  // ── skew rows ──

  openSkew(machineId: string): SkewRow | null { return this.loadSkew().open[machineId] ?? null; }

  closedSkew(machineId: string): SkewRow[] { return this.loadSkew().closed[machineId] ?? []; }

  /** Open a row (or refresh the open one). Returns the row and whether it is new. */
  upsertSkew(input: { machineId: string; leaseEpoch: number; lead: VerifierComponents; peer: VerifierComponents | null; causes: SkewCause[] }): { row: SkewRow; opened: boolean; leadChanged: boolean } {
    const f = this.loadSkew();
    const existing = f.open[input.machineId];
    const at = this.nowIso();
    if (existing) {
      // A lead version change mid-episode closes the episode as superseded and opens a new one.
      if (existing.lead.instarVersion !== input.lead.instarVersion || existing.lead.verifierVersion !== input.lead.verifierVersion || existing.lead.policyHash !== input.lead.policyHash) {
        this.closeSkew(input.machineId, 'superseded');
      } else {
        existing.lastSeenAt = at;
        existing.peer = input.peer;
        existing.causes = input.causes;
        existing.leaseEpoch = input.leaseEpoch;
        this.skewDirty = true;
        return { row: existing, opened: false, leadChanged: false };
      }
    }
    const row: SkewRow = {
      episodeId: `sk-${this.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      machineId: input.machineId, openedAt: at, lastSeenAt: at, leaseEpoch: input.leaseEpoch,
      lead: input.lead, peer: input.peer, causes: input.causes, attempts: [], droppedCount: 0, failures: 0,
    };
    f.open[input.machineId] = row;
    this.skewDirty = true;
    return { row, opened: true, leadChanged: !!existing };
  }

  /** Append an attempt record to the open row, bounded to `attemptsKept` with `droppedCount`. */
  appendAttempt(machineId: string, a: Omit<SkewAttempt, 'seq' | 'at'>): SkewAttempt | null {
    const row = this.openSkew(machineId);
    if (!row) return null;
    const last = row.attempts[row.attempts.length - 1];
    // A repeated `waiting` record (same reason) is the same wait, not a new row; every reservation
    // and every outcome is its own attempt, so two failures with one reason still count twice.
    if (a.kind === 'waiting' && last && last.kind === 'waiting' && last.reason === a.reason && last.targetVersion === a.targetVersion) return last;
    const seq = (last?.seq ?? row.droppedCount) + 1;
    const rec: SkewAttempt = { seq, at: this.nowIso(), ...a };
    row.attempts.push(rec);
    if (a.kind === 'outcome' && a.outcome === 'failed') row.failures += 1;
    while (row.attempts.length > this.d.attemptsKept) { row.attempts.shift(); row.droppedCount += 1; }
    this.skewDirty = true;
    return rec;
  }

  setSkewBreaker(machineId: string, breaker: SkewRow['breaker'] | undefined): void {
    const row = this.openSkew(machineId);
    if (!row) return;
    if (breaker === undefined) delete row.breaker; else row.breaker = breaker;
    // A permanent failure stops at once: an earlier ack (a person's, or the steward's own tell-after ack) must not
    // let the peer try again, nor hide the stopped card. Only a fresh acknowledgement restarts it.
    if (breaker === 'permanent-failure') {
      if (row.ack) delete row.ack;
      const m = this.loadEpisodes().machines[machineId];
      if (m?.ack) { delete m.ack; this.episodesDirty = true; }
    }
    this.skewDirty = true;
  }

  closeSkew(machineId: string, outcome: SkewOutcome): SkewRow | null {
    const f = this.loadSkew();
    const row = f.open[machineId];
    if (!row) return null;
    row.outcome = outcome;
    row.closedAt = this.nowIso();
    delete f.open[machineId];
    const ring = trimRing([...(f.closed[machineId] ?? []), row], this.d.ring, this.now());
    f.closed[machineId] = ring.kept;
    this.skewDirty = true;
    return row;
  }

  /**
   * Non-superseded episodes for this machine inside the flapping window (plus the open one).
   * A normal update puts the lead ahead for a few minutes, so a quick catch-up to a lead version
   * this machine fell behind on only once is not counted. Falling behind the SAME version again is.
   */
  skewEpisodesInWindow(machineId: string, windowMs: number): number {
    const now = this.now();
    const open = this.openSkew(machineId);
    const rows = [...this.closedSkew(machineId).filter((r) => r.outcome !== 'superseded' && Date.parse(r.openedAt) >= now - windowMs), ...(open ? [open] : [])];
    const catchUp = (r: SkewRow): boolean => r.causes.every((c) => c === 'instar-version') && r.failures === 0
      && (r.closedAt ? Date.parse(r.closedAt) : now) - Date.parse(r.openedAt) <= VERSION_CATCH_UP_MS
      && rows.filter((o) => o.lead.instarVersion === r.lead.instarVersion).length === 1;
    return rows.filter((r) => !catchUp(r)).length;
  }

  /** `superseded` closures for this machine inside the window: the lead-unstable count. */
  supersededInWindow(machineId: string, windowMs: number): number {
    const since = this.now() - windowMs;
    return this.closedSkew(machineId).filter((r) => r.outcome === 'superseded' && Date.parse(r.closedAt ?? r.openedAt) >= since).length;
  }

  /** Drop open rows whose lease epoch is not current (boot reconciliation). */
  reconcileSkewAtBoot(currentEpoch: number | null, live: (machineId: string) => { lead: VerifierComponents; peer: VerifierComponents | null; causes: SkewCause[] } | null): string[] {
    const f = this.loadSkew();
    const dropped: string[] = [];
    for (const [machineId, row] of Object.entries(f.open)) {
      if (currentEpoch !== null && row.leaseEpoch !== currentEpoch) { this.closeSkew(machineId, 'cleared-externally'); dropped.push(machineId); continue; }
      const l = live(machineId);
      if (l && l.causes.length === 0) { this.closeSkew(machineId, 'cleared-externally'); dropped.push(machineId); }
    }
    return dropped;
  }

  // ── episodes ──

  machineState(machineId: string): LineMachineState {
    const f = this.loadEpisodes();
    let m = f.machines[machineId];
    if (!m) { m = { open: null, closed: [], droppedCount: 0 }; f.machines[machineId] = m; this.episodesDirty = true; }
    return m;
  }

  openEpisode(machineId: string, reasons: LineReasonDetail[]): LineEpisode {
    const m = this.machineState(machineId);
    if (m.open) return m.open;
    const at = this.nowIso();
    m.open = {
      id: `ep-${this.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      machineId, openedAt: at, reasons, reasonChanges: [{ at, codes: reasons.map((r) => r.code) }], inLineSince: null,
      alarm: { firstAt: null, remindersSent: 0, dailyReminders: 0, lastReminderAt: null, alarmedCodes: [], historyTruncated: false },
    };
    this.episodesDirty = true;
    return m.open;
  }

  /** Update the open episode's reason set; records a change row when the code set changed (bounded). */
  updateEpisodeReasons(machineId: string, reasons: LineReasonDetail[]): { changed: boolean; added: string[] } {
    const m = this.machineState(machineId);
    if (!m.open) return { changed: false, added: [] };
    const before = new Set(m.open.reasons.map((r) => r.code));
    const after = reasons.map((r) => r.code);
    const added = after.filter((c) => !before.has(c));
    const changed = added.length > 0 || after.length !== before.size;
    m.open.reasons = reasons;
    if (changed) {
      m.open.reasonChanges.push({ at: this.nowIso(), codes: after });
      if (m.open.reasonChanges.length > this.d.attemptsKept) { m.open.reasonChanges.shift(); m.open.alarm.historyTruncated = true; }
    }
    this.episodesDirty = true;
    return { changed, added };
  }

  setInLineSince(machineId: string, since: string | null): void {
    const m = this.machineState(machineId);
    if (!m.open) return;
    if (m.open.inLineSince !== since) { m.open.inLineSince = since; this.episodesDirty = true; }
  }

  noteAlarm(machineId: string, codes: string[], kind: 'first' | 'reminder' | 'daily'): void {
    const m = this.machineState(machineId);
    if (!m.open) return;
    const at = this.nowIso();
    if (kind === 'first') m.open.alarm.firstAt = at;
    else { m.open.alarm.remindersSent += 1; m.open.alarm.lastReminderAt = at; if (kind === 'daily') m.open.alarm.dailyReminders += 1; }
    m.open.alarm.alarmedCodes = codes;
    this.episodesDirty = true;
  }

  closeEpisode(machineId: string): LineEpisode | null {
    const m = this.machineState(machineId);
    if (!m.open) return null;
    const ep = m.open;
    ep.closedAt = this.nowIso();
    m.open = null;
    const ring = trimRing([...m.closed, ep], this.d.ring, this.now());
    m.closed = ring.kept;
    m.droppedCount += ring.dropped;
    this.episodesDirty = true;
    return ep;
  }

  episodesInWindow(machineId: string, windowMs: number): number {
    const m = this.machineState(machineId);
    const since = this.now() - windowMs;
    return m.closed.filter((e) => Date.parse(e.openedAt) >= since).length + (m.open ? 1 : 0);
  }

  setAck(machineId: string, ack: { by: string; expiresAt: string; claim?: string } | null): void {
    const m = this.machineState(machineId);
    if (ack) m.ack = { at: this.nowIso(), ...ack }; else delete m.ack;
    // An ack also resets the flapping count: episodes before it no longer count.
    if (ack) { m.closed = []; }
    const row = this.openSkew(machineId);
    if (row) { if (ack) row.ack = { at: this.nowIso(), ...ack }; else delete row.ack; delete row.breaker; this.skewDirty = true; }
    this.episodesDirty = true;
  }

  activeAck(machineId: string): LineMachineState['ack'] | null {
    const m = this.machineState(machineId);
    if (!m.ack) return null;
    if (Date.parse(m.ack.expiresAt) <= this.now()) { delete m.ack; this.episodesDirty = true; return null; }
    return m.ack;
  }

  /** A read-only view for the routes and the pool read. */
  view(): { skew: SkewFile; episodes: LineEpisodesFile } {
    return { skew: this.loadSkew(), episodes: this.loadEpisodes() };
  }
}
