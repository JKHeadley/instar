/**
 * Readiness of the pull request description route for the shell guard (CMT-2708,
 * docs/specs/pr-description-route.md section 6).
 *
 * Every 15 minutes the lease holder checks four things:
 *  1. the card switch (`trustJourney.prDescriptionCard`) is on;
 *  2. an approval path is available (a paired device with a current acceptance, or an adapter acceptance);
 *  3. a baseline read of every protected repository works with the server's credential;
 *  4. the write path works: a connector description edit on this agent read back `match` within 14 days.
 * It writes a `pr-description-readiness` record naming itself as holder only when the result or the holder
 * changes, plus one heartbeat every 6 hours. Every machine copies the latest record to
 * `.instar/state/pr-description-guard-readiness.json`, adding which machine it sees as the current holder.
 * The shell guard refuses only while its own switch is on and that file shows `ready`, under 7 hours old,
 * written by the machine the file names as the current holder. A missing or unreadable file means allow.
 * When not ready, a degradation names which condition failed, in plain words; it rides the existing
 * self-heal-before-notify path, with no separate operator notice.
 *
 * With the guard's switch (`github.prDescriptionGuard.enabled`) off, which is the shipped default, nothing
 * is checked: no GitHub read, no record, no degradation. The copy says not ready, so the guard allows.
 *
 * Self-action brakes (Capacity Safety; registered as `pr-description-readiness` and
 * `pr-description-readiness-heartbeat` in src/testing/selfActionRegistry.ts, which drive the pure functions
 * below): a record only on a change, else one heartbeat per 6 hours (keyed to the last record's durable
 * time); a degradation report only on a new message, else one repeat per 25 minutes (its time is kept in the
 * guard's copy file, so a restart does not repeat it early). Both end when the guard switch is off.
 *
 * @self-action-controller: pr-description-readiness
 */
import fs from 'node:fs';
import path from 'node:path';
import type { PrDescriptionReadinessRecord, TrustJourneyStore } from './TrustJourneyStore.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
export const READINESS_CHECK_MS = 15 * MINUTE;
export const READINESS_HEARTBEAT_MS = 6 * HOUR;
export const READINESS_FRESH_MS = 7 * HOUR;
export const WRITE_PATH_WINDOW_MS = 14 * 24 * HOUR;
/** How long a degradation stays visible after its last report (DegradationReporter.HEALTH_WINDOW_MS is 30 minutes). */
export const DEGRADE_REPEAT_MS = 25 * MINUTE;
export const READINESS_FILE = path.join('state', 'pr-description-guard-readiness.json');

/** Is a readiness record due: the first, any change in result, holder or reasons, or the 6-hour heartbeat? Pure. */
export function readinessRecordDue(latest: { ready: boolean; holder: string; reasons: readonly string[]; at: string } | null,
  next: { ready: boolean; holder: string; reasons: readonly string[] }, nowMs: number): boolean {
  if (!latest) return true;
  if (latest.ready !== next.ready || latest.holder !== next.holder || latest.reasons.join('\n') !== next.reasons.join('\n')) return true;
  const at = Date.parse(latest.at);
  return !Number.isFinite(at) || nowMs - at >= READINESS_HEARTBEAT_MS;
}

/** Is a degradation report due: a new message, or the same one 25 minutes after its last report? Pure. */
export function degradeReportDue(last: { message: string; atMs: number } | null, message: string, nowMs: number): boolean {
  if (!last || last.message !== message) return true;
  return nowMs - last.atMs >= DEGRADE_REPEAT_MS;
}

export interface PrDescriptionReadinessDeps {
  store: TrustJourneyStore;
  holdsLease: () => boolean;
  /** This machine's id (the holder named in the record). */
  machineId: string;
  /** Which machine this machine sees as the current lease holder, or null when unknown. */
  currentHolder: () => string | null;
  cardOn: () => boolean;
  /** The shell guard's own switch (`github.prDescriptionGuard.enabled` exactly true). Off means no checks at all. */
  guardOn: () => boolean;
  approvalPathAvailable: () => Promise<boolean>;
  /** The repositories the guard protects (config joined with the fallback). */
  protectedRepositories: () => string[];
  /** A baseline read of one repository with the server's credential. */
  readRepository: (repository: string) => Promise<{ ok: true } | { ok: false; why: 'no-credential' | 'no-access' | 'failed' }>;
  /** The agent's state directory (`.instar`), where the guard's copy is written. */
  stateDir: string;
  /** Opens (message) or clears (null) the degradation naming why the route is not ready. */
  degrade: (message: string | null) => void;
  now?: () => number;
  log?: (event: string, detail: Record<string, unknown>) => void;
}

export class PrDescriptionReadiness {
  private readonly now: () => number;
  /** The open degradation's message and last report time, kept in the copy file across a restart. */
  private degraded: { message: string; atMs: number } | null = null;

  constructor(private readonly d: PrDescriptionReadinessDeps) {
    this.now = d.now ?? (() => Date.now());
    try {
      const prior = JSON.parse(fs.readFileSync(path.join(d.stateDir, READINESS_FILE), 'utf8')) as { degraded?: { message?: unknown; atMs?: unknown } };
      if (typeof prior.degraded?.message === 'string' && typeof prior.degraded.atMs === 'number') this.degraded = { message: prior.degraded.message, atMs: prior.degraded.atMs };
    } catch { /* @silent-fallback-ok: no copy yet; the first not-ready check reports at once */ }
  }

  /** The four checks, on the holder. Reasons are plain sentences for the health report. */
  async evaluate(): Promise<{ ready: boolean; reasons: string[] }> {
    const reasons: string[] = [];
    if (!this.d.cardOn()) reasons.push('the description card is switched off');
    if (!(await this.d.approvalPathAvailable().catch(() => false))) reasons.push('no approval path is available (no paired device with a current acceptance and no chat acceptance)');
    for (const repo of this.d.protectedRepositories()) {
      const r = await this.d.readRepository(repo).catch(() => ({ ok: false as const, why: 'failed' as const }));
      if (!r.ok) reasons.push(r.why === 'no-credential' ? `no GitHub read credential on this machine for ${repo}` : r.why === 'no-access' ? `no GitHub read access to ${repo} on this machine` : `GitHub could not be read for ${repo} just now`);
    }
    const since = this.now() - WRITE_PATH_WINDOW_MS;
    if (!this.d.store.allReadbacks().some((r) => r.result === 'match' && Date.parse(r.at) >= since)) reasons.push('no connector description edit has read back as approved in the last 14 days');
    return { ready: reasons.length === 0, reasons };
  }

  /** One check: on the holder, evaluate and publish on change or heartbeat; on every machine, refresh the guard's copy. */
  async tick(): Promise<void> {
    if (!this.d.guardOn()) {
      // Nothing to be ready for: the guard refuses nothing, so no read, no record, and no degradation.
      if (this.degraded !== null) this.d.degrade(null);
      this.degraded = null;
      this.copy(['the shell guard is switched off']);
      return;
    }
    if (this.d.holdsLease()) {
      const { ready, reasons } = await this.evaluate();
      const latest = this.d.store.descriptionReadiness();
      if (readinessRecordDue(latest, { ready, holder: this.d.machineId, reasons }, this.now())) {
        const w = await this.d.store.write('pr-description-readiness', { ready, holder: this.d.machineId, reasons, at: new Date(this.now()).toISOString() }, `tj:pr-description-readiness:${this.d.machineId}:${this.now()}`);
        if (!w.ok) this.d.log?.('pr-description-readiness-not-recorded', { ready });
      }
      this.health(ready, reasons);
    }
    this.copy();
  }

  private health(ready: boolean, reasons: string[]): void {
    if (ready) {
      if (this.degraded !== null) this.d.degrade(null);
      this.degraded = null;
      return;
    }
    const message = `Description card not ready: ${reasons.join('; ')}. Raw description edits are allowed again until it is fixed; the Chief of Staff's rule against them still stands as an instruction.`;
    if (degradeReportDue(this.degraded, message, this.now())) {
      this.d.degrade(message);
      this.degraded = { message, atMs: this.now() };
    }
  }

  /** Writes the latest record, plus this machine's view of the current holder, for the guard. */
  copy(off?: string[]): void {
    const latest: PrDescriptionReadinessRecord | null = off ? null : this.d.store.descriptionReadiness();
    const file = path.join(this.d.stateDir, READINESS_FILE);
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const base = latest ? { ready: latest.ready, holder: latest.holder, reasons: latest.reasons, at: latest.at, currentHolder: this.d.currentHolder() } : { ready: false, holder: null, reasons: off ?? ['no readiness record yet'], at: null, currentHolder: this.d.currentHolder() };
      const body = this.degraded ? { ...base, degraded: this.degraded } : base;
      fs.writeFileSync(`${file}.tmp`, JSON.stringify(body, null, 2));
      fs.renameSync(`${file}.tmp`, file);
    } catch (err) { this.d.log?.('pr-description-readiness-copy-failed', { error: err instanceof Error ? err.message : String(err) }); } // @silent-fallback-ok: a missing file means the guard allows, which the health report already covers
  }
}
