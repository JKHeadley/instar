/**
 * Governed by: Self-Heal Before Notify — The Operator Hears Only When Self-Healing Fails; Capacity Safety — No Unbounded Self-Action; Judgment Within Floors.
 *
 * The Line Steward, peer half (spec docs/specs/test-machine-version-self-heal.md Part B).
 *
 * On every configured test machine that is not the lease holder, this ticks every 60 s and
 * brings the machine back into the verify line BY ITSELF when the cause is one it can repair:
 *
 *   (a) its own live fingerprint components differ from the lead's SIGNED advert block
 *       (verifierVersion or policyHash unequal) and the cause is the instar version;
 *   (b) an active fence record on this machine has a checkable `clearsWhen` that now holds;
 *   (c) a lift happened but the restart that rebuilds the service never executed.
 *
 * Fences first: nothing is applied while a `manual` or `unknown` fence, a memory hold or a
 * qualification fence is present. Then the idle point: admission is closed through the same
 * pending-update pause the updater uses, the drain is checked, and only then the install
 * (`AutoUpdater.applyExactVersion`, the lead's exact running version) and the planned
 * server-only restart with the steward's tagged reason (holds and dampener kept; the restart
 * window and the same-version cooldown bypassed). The fence lift happens INSIDE the committed
 * restart step, so one restart covers install and re-enable; after boot the live components are
 * re-checked against the lead's block and a mismatch re-fences. Every attempt is reserved with
 * the lead BEFORE any side effect and reported after; budget, breakers and acks live in the
 * lead's skew row (local log with budget one when it cannot be read).
 *
 * Self-triggered controller, registered in SELF_ACTION_CONTROLLERS with a lead-flips-every-tick
 * fixture; the dampener and the lead's flapping / lead-unstable / permanent-failure breakers are its brakes.
 */
/* @self-action-controller: line-steward-repair */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../../core/SafeFsExecutor.js';
import { olderBuild } from '../../core/poolSignedReads.js';
import type { MachineSigner } from '../../core/AppRecordSignatures.js';
import type { VerifierAdvertBlock, VerifierComponents } from '../../core/verifierAdvertShape.js';
import type { ResolvedSelfHealConfig } from './config.js';
import type { FenceRecord, FenceStore } from './fenceStore.js';
import type { SkewRow } from './lineState.js';
import { SKEW_ATTEMPT_SIG_DOMAIN } from './LineSteward.js';
import { compareVerifierComponents, componentsAdmit, type SkewCause } from './verifierComponents.js';
import { componentsOfAdvert, processBootId } from './verifierAdvert.js';

/** The retry rung a failed attempt is reported with (the lead's permanent-failure breaker reads `daily`). */
export type AttemptRung = 'budget' | '60m' | '4h' | 'daily';
const RUNG_NAMES: AttemptRung[] = ['60m', '4h', 'daily'];

const LABEL_RE = /^[A-Za-z0-9._:-]{1,64}$/;

/** What the steward is waiting on this tick (one record per change, never per tick). */
export type WaitingCode =
  | 'components-unavailable' | 'lead-unstable-block' | 'manual-fence' | 'unknown-fence' | 'memory' | 'qualification' | 'parked'
  | 'lead-update-pending' | 'lead-row-missing' | 'budget-exhausted' | 'breaker' | 'attempt-spacing' | 'draining' | 'restart-held' | 'applier-busy' | 'restart-pending' | 'standby' | 'nothing-to-do'
  // The previous install on this machine is under custody (docs/specs/rollback-keeps-previous.md): installs are held on purpose.
  | 'custody-hold' | 'low-disk-space';

export interface PendingRepair {
  episodeId: string;
  leaseEpoch: number;
  holderMachineId: string;
  targetVersion: string;
  /** The running version before the install (the rollback point's version). */
  previousVersion: string;
  /** Records to lift inside the committed restart, each judged by its own predicate then. */
  liftIds: string[];
  reservationId: string;
  stagedAt: string;
  /** The process that staged it: a pending record from another boot is a crash or a restart to reconcile. */
  bootId: string;
  /** Set by the restart-committed listener immediately before the process exits. */
  committed: boolean;
  committedAt?: string;
  committedBootId?: string;
  liftedIds?: string[];
  /** Install-less repair: a clearable fence with equal versions (no skew row on the lead, so attempts stay local). */
  installless: boolean;
}

export interface LocalAttempt { at: string; episodeId: string; seq: number; kind: 'reservation' | 'outcome' | 'waiting'; outcome: string; reason: string; targetVersion?: string; reservationId?: string }

type LeadRowRead = { row: SkewRow | null; historyNotRecovered: boolean } | null;

export interface PeerStewardDeps {
  stateDir: string;
  machineId: string;
  config: () => ResolvedSelfHealConfig;
  now?: () => number;
  lease: { holdsLease(): boolean; holderMachineId(): string | null; leaseEpoch(): number | null } | null;
  /** The lead's block, already accepted (signature, holder, epoch, freshness, monotonic issuedAt) by the wiring. */
  leadBlock: () => VerifierAdvertBlock | null;
  selfComponents: () => VerifierComponents | null;
  installedVersion: () => string | null;
  runningVersion: () => string | null;
  fences: FenceStore;
  /** This machine's own memory pressure (machine care); true ⇒ apply nothing. */
  memoryHold: () => boolean;
  /** The previous install here is under custody (docs/specs/rollback-keeps-previous.md); true ⇒ install nothing. */
  custodyHold?: () => boolean;
  /** Too little disk space here for an install; true ⇒ install nothing and leave the line open. */
  spaceHold?: () => boolean;
  /** No Local Verify run in flight or starting, no peer run, no diagnosis, no wrapper holder, no wrapped push. */
  drained: () => boolean;
  /** Close/open admission through the same pending-update pause the updater uses. */
  setPause: (on: boolean) => void;
  /** Install the lead's exact version (owns isApplying and the restart handshake); `sourceSha` lets it take the released package before the registry lists it. */
  applyExact: (version: string, opts: { reason: string; episodeId: string; stewardRestart: true; sourceSha?: string }) => Promise<{ ok: boolean; reason?: string; detail?: string; restartRequested?: boolean }>;
  /** Request the planned server-only restart with the steward's reason (no install). */
  requestRestart: (opts: { reason: string; episodeId: string }) => Promise<{ requested: boolean; deferred: boolean }>;
  /** Roll the shadow install back to its rollback point. */
  rollback: () => Promise<{ ok: boolean; detail?: string }>;
  /** The lead's skew view for this machine (its open row + the lead's history flag); null when unreadable. */
  readLeadRow: () => Promise<{ row: SkewRow | null; historyNotRecovered: boolean } | null>;
  /** POST a signed attempt record to the lead; null when unreachable. */
  postAttempt: (body: Record<string, unknown>) => Promise<{ status: number; body: unknown } | null>;
  signer: MachineSigner | null;
  /** The lead half on this machine, for `liftedAt` / `bootedAt` and `quiesced`. */
  selfStatus: () => { bootedAt: string; liftedAt: string | null };
  noteLifted: () => void;
  setQuiesced: (v: boolean) => void;
  audit: (row: Record<string, unknown>) => void;
  attention: (key: string, detail: Record<string, unknown>) => void;
  enabled: () => boolean;
  /** This process's boot id (default: the advert's processBootId). */
  bootId?: () => string;
}

interface BlockObservation { issuedAt: string; instarVersion: string; verifierVersion: string; bootId: string; leaseEpoch: string; holder: string }

export class PeerSteward {
  private readonly now: () => number;
  private readonly pendingPath: string;
  private readonly attemptsPath: string;
  private pending: PendingRepair | null | undefined; // undefined = not loaded
  private attempts: LocalAttempt[] | null = null;
  private ticking = false;
  private lastWaiting: WaitingCode | null = null;
  private readonly blocks: BlockObservation[] = [];
  private pauseSince: number | null = null;
  private leadUpdatePendingSince: number | null = null;
  /** An install the updater refused as busy: the same reservation is reused, with 1/2/4 min backoff. */
  private busy: { episodeId: string; reservationId: string; since: number; nextAt: number; retries: number } | null = null;
  private bootChecked = false;
  private leadRowMissingSince: number | null = null;
  private currentRung: AttemptRung | null = null;
  private readonly bootId: () => string;

  constructor(private readonly d: PeerStewardDeps) {
    this.now = d.now ?? (() => Date.now());
    this.bootId = d.bootId ?? processBootId;
    const dir = path.join(d.stateDir, 'state', 'local-verify');
    this.pendingPath = path.join(dir, 'steward-pending.json');
    this.attemptsPath = path.join(dir, 'steward-attempts.json');
  }

  static pendingRelPath(): string { return 'state/local-verify/steward-pending.json'; }
  static attemptsRelPath(): string { return 'state/local-verify/steward-attempts.json'; }

  // ── durable state ──

  private loadPending(): PendingRepair | null {
    if (this.pending !== undefined) return this.pending;
    try {
      const raw = JSON.parse(fs.readFileSync(this.pendingPath, 'utf-8')) as PendingRepair;
      this.pending = raw && typeof raw.episodeId === 'string' && typeof raw.targetVersion === 'string' ? raw : null;
    } catch { this.pending = null; } // @silent-fallback-ok — no pending repair
    return this.pending;
  }

  private savePending(p: PendingRepair | null): void {
    this.pending = p;
    fs.mkdirSync(path.dirname(this.pendingPath), { recursive: true, mode: 0o700 });
    if (p) SafeFsExecutor.atomicWriteJsonSync(this.pendingPath, p, { operation: 'PeerSteward.pending', mode: 0o600 }); /* state-registry: local-verify-steward-peer */
    else if (fs.existsSync(this.pendingPath)) SafeFsExecutor.safeUnlinkSync(this.pendingPath, { operation: 'PeerSteward.pending:clear' });
  }

  private loadAttempts(): LocalAttempt[] {
    if (this.attempts) return this.attempts;
    try {
      const raw = JSON.parse(fs.readFileSync(this.attemptsPath, 'utf-8')) as { attempts?: LocalAttempt[] };
      this.attempts = Array.isArray(raw.attempts) ? raw.attempts : [];
    } catch { this.attempts = []; } // @silent-fallback-ok — no local log yet
    return this.attempts;
  }

  private logAttempt(a: LocalAttempt): void {
    const list = this.loadAttempts();
    list.push(a);
    while (list.length > 50) list.shift();
    fs.mkdirSync(path.dirname(this.attemptsPath), { recursive: true, mode: 0o700 });
    SafeFsExecutor.atomicWriteJsonSync(this.attemptsPath, { version: 1, attempts: list }, { operation: 'PeerSteward.attempts', mode: 0o600 }); /* state-registry: local-verify-steward-peer */
  }

  /** The local view of failures for one episode (the fallback budget source). */
  private localFailures(episodeId: string): { failures: number; lastAt: number | null; lastReason: string | null } {
    const mine = this.loadAttempts().filter((a) => a.episodeId === episodeId && a.kind === 'outcome' && a.outcome === 'failed');
    const last = mine[mine.length - 1];
    return { failures: mine.length, lastAt: last ? Date.parse(last.at) : null, lastReason: last?.reason ?? null };
  }

  // ── reporting to the lead ──

  /**
   * Log an attempt record locally and, for a skew episode the lead opened, post it signed to the lead. The
   * sequence number continues from this machine's own log for that episode, so a restart between attempts
   * never replays a (kind, seq) the lead has already seen.
   */
  private async report(episodeId: string, kind: LocalAttempt['kind'], outcome: string, reason: string, extra: { targetVersion?: string; reservationId?: string; rung?: string; local?: boolean } = {}): Promise<void> {
    const at = new Date(this.now()).toISOString();
    const seq = this.loadAttempts().filter((a) => a.episodeId === episodeId).reduce((m, a) => Math.max(m, a.seq), 0) + 1;
    this.logAttempt({ at, episodeId, seq, kind, outcome, reason, ...(extra.targetVersion ? { targetVersion: extra.targetVersion } : {}), ...(extra.reservationId ? { reservationId: extra.reservationId } : {}) });
    this.d.audit({ event: 'steward-attempt', episodeId, seq, kind, outcome, reason, ...(extra.targetVersion ? { targetVersion: extra.targetVersion } : {}), ...(extra.reservationId ? { reservationId: extra.reservationId } : {}) });
    if (!this.d.signer || extra.local || episodeId.startsWith('local-')) return;
    const rung = extra.rung ?? (kind === 'outcome' && outcome === 'failed' && this.currentRung && this.currentRung !== 'budget' ? this.currentRung : undefined);
    const body: Record<string, unknown> = { episodeId, seq, kind, outcome, reason, at, ...(extra.targetVersion ? { targetVersion: extra.targetVersion } : {}), ...(extra.reservationId ? { reservationId: extra.reservationId } : {}), ...(rung ? { rung } : {}) };
    const canon: Record<string, unknown> = {};
    for (const k of Object.keys(body).sort()) canon[k] = body[k];
    const sig = this.d.signer.sign(`${SKEW_ATTEMPT_SIG_DOMAIN}\n${JSON.stringify(canon)}`);
    const r = await this.d.postAttempt({ ...body, sig }).catch(() => null);
    if (!r || r.status !== 200) this.d.audit({ event: 'steward-attempt-not-recorded-on-lead', episodeId, kind, outcome, status: r?.status ?? null });
  }

  private waiting(code: WaitingCode, episodeId: string | null, detail?: Record<string, unknown>): { acted: false; waiting: WaitingCode } {
    // Admission stays closed only while the repair is genuinely in progress; every other wait gives the line back.
    if (code !== 'draining' && code !== 'restart-pending' && code !== 'restart-held' && code !== 'applier-busy') this.releasePause();
    if (this.lastWaiting !== code) {
      this.lastWaiting = code;
      this.d.audit({ event: 'steward-waiting', code, episodeId, ...(detail ?? {}) });
      if (episodeId && code !== 'standby' && code !== 'nothing-to-do') void this.report(episodeId, 'waiting', 'waiting', `waiting:${code}`, { local: detail?.local === true });
    }
    return { acted: false, waiting: code };
  }

  // ── lead block run acceptance (spec "Shared") ──

  /** Three accepted blocks with strictly increasing issuedAt in one (holder, epoch, bootId) run carrying the same running version. */
  private observeBlock(block: VerifierAdvertBlock): { stable: boolean } {
    const last = this.blocks[this.blocks.length - 1];
    if (!last || last.issuedAt !== block.issuedAt) {
      this.blocks.push({ issuedAt: block.issuedAt, instarVersion: block.instarVersion, verifierVersion: block.verifierVersion, bootId: block.bootId, leaseEpoch: block.leaseEpoch, holder: block.holderMachineId });
      while (this.blocks.length > 10) this.blocks.shift();
    }
    const n = this.d.config().advertFreshnessBeats;
    const recent = this.blocks.slice(-n);
    if (recent.length < n) return { stable: false };
    const first = recent[0];
    const same = recent.every((b) => b.instarVersion === first.instarVersion && b.verifierVersion === first.verifierVersion && b.bootId === first.bootId && b.leaseEpoch === first.leaseEpoch && b.holder === first.holder);
    const increasing = recent.every((b, i) => i === 0 || Date.parse(b.issuedAt) > Date.parse(recent[i - 1].issuedAt));
    const windowMs = n * Math.max(60_000, this.d.config().tickMs) * 2; // n full beats (or ticks, if slower) plus slack
    const spread = Date.parse(recent[recent.length - 1].issuedAt) - Date.parse(first.issuedAt);
    return { stable: same && increasing && spread <= windowMs };
  }

  // ── predicates ──

  /** Does this record's checkable `clearsWhen` hold against the lead's block (the version the target replaces when `afterInstall`)? */
  predicateHolds(rec: FenceRecord, block: VerifierAdvertBlock | null, self: VerifierComponents | null, afterInstall: string | null): boolean {
    if (rec.clearsWhen === 'manual') return false;
    if (rec.clearsWhen.startsWith('until:')) { const t = Date.parse(rec.clearsWhen.slice(6)); return Number.isFinite(t) && this.now() >= t; }
    if (!block || !self) return false;
    if (rec.clearsWhen === 'lead-version-equals') return (afterInstall ?? self.instarVersion) === block.instarVersion;
    // fingerprint-equals-lead: everything the install does not replace (Node, policy, protected paths) must already
    // match; the install replaces the instar version and, with it, the verifier files.
    const lead = componentsOfAdvert(block);
    const probe: VerifierComponents = afterInstall ? { ...self, instarVersion: afterInstall } : self;
    const causes = compareVerifierComponents(lead, probe);
    return causes.length === 0 || (afterInstall !== null && afterInstall === block.instarVersion && causes.every((c) => c === 'instar-version' || c === 'verifier-files'));
  }

  // ── one tick ──

  async tick(): Promise<{ acted: boolean; waiting?: WaitingCode; action?: string }> {
    if (!this.d.enabled()) { this.releasePause(); return { acted: false, waiting: 'nothing-to-do' }; }
    if (!this.d.lease || this.safeHoldsLease()) return this.waiting('standby', null); // the lease holder has no peer half
    if (this.ticking) return { acted: false, waiting: 'nothing-to-do' };
    this.ticking = true;
    try {
      const c = this.d.config();
      if (!this.bootChecked) { this.bootChecked = true; await this.recoverAtBoot(); }
      const pending = this.loadPending();
      if (pending) {
        if (pending.committed && pending.committedBootId !== this.bootId()) {
          // A new process after the committed restart: the post-boot re-check runs on EVERY tick until it resolves
          // (the lead's block may arrive a few beats after boot), never only once.
          await this.recoverAtBoot();
          if (this.loadPending()) return this.waiting('restart-pending', pending.episodeId);
        } else if (pending.committed) {
          return this.waiting('restart-pending', pending.episodeId); // this process is about to exit
        } else {
          // Staged in this process, restart deferred by the updater's holds: admission stays closed up to the bound.
          if (this.now() - Date.parse(pending.stagedAt) > c.restartHoldMaxMs) this.releasePause();
          return this.waiting('restart-held', pending.episodeId);
        }
      }
      const block = this.d.leadBlock();
      const self = this.d.selfComponents();
      if (!block || !self) { this.releasePause(); return this.waiting('components-unavailable', null); }
      const { stable } = this.observeBlock(block);
      const lead = componentsOfAdvert(block);
      const causes: SkewCause[] = compareVerifierComponents(lead, self);
      const skew = !componentsAdmit(lead, self);
      const posture = this.d.fences.posture();
      const liftable = posture.active.filter((r) => this.predicateHolds(r, block, self, skew ? block.instarVersion : null));
      const st = this.d.selfStatus();
      const liftedNoBoot = st.liftedAt !== null && Date.parse(st.liftedAt) > Date.parse(st.bootedAt) && this.now() - Date.parse(st.liftedAt) >= c.attemptSpacingMs;
      if (!skew && liftable.length === 0 && !liftedNoBoot) { this.releasePause(); this.leadUpdatePendingSince = null; return this.waiting('nothing-to-do', null); }
      if (!stable) return this.waiting('lead-unstable-block', null, { blocks: this.blocks.length });
      // The episode is the lead's: its skew row names it, and the lead refuses an attempt record for any other id.
      // A fence-only repair (equal versions) has no skew row; its records stay in the local log.
      const leadRead: LeadRowRead = skew ? await this.d.readLeadRow().catch(() => null) : null;
      const localEpisodeId = `local-${crypto.createHash('sha256').update(`${block.holderMachineId}|${block.leaseEpoch}|${block.instarVersion}|${self.instarVersion}|${liftable.map((r) => r.id).join(',')}`).digest('hex').slice(0, 16)}`;
      let episodeId = localEpisodeId;
      if (skew && leadRead?.row) { episodeId = leadRead.row.episodeId; this.leadRowMissingSince = null; }
      else if (skew && leadRead) {
        // The lead answers but has not opened a row for this machine yet (its probe runs on its own tick): wait one
        // spacing for it, then proceed on the local log with budget one.
        this.leadRowMissingSince ??= this.now();
        if (this.now() - this.leadRowMissingSince < c.attemptSpacingMs) return this.waiting('lead-row-missing', null);
      }

      // B1: fences first.
      if (posture.unknown) return this.waiting('unknown-fence', episodeId);
      if (posture.active.some((r) => r.clearsWhen === 'manual')) return this.waiting('manual-fence', episodeId);
      if (posture.active.some((r) => r.reasonCode === 'qualification')) return this.waiting('qualification', episodeId);
      if (posture.active.some((r) => r.reasonCode === 'memory') || this.d.memoryHold()) return this.waiting('memory', episodeId);
      // A development build ahead of the lead is a pool roll in progress (followers first, lead last). Wait
      // for the lead, bounded like the lead's own pending update, instead of reinstalling the lead's older
      // version (harm: the roll is undone and this machine restarts twice for nothing).
      const rollAhead = skew && /-dev\./.test(self.instarVersion) && olderBuild(block.instarVersion, self.instarVersion);
      if ((block.installedVersion && block.installedVersion !== block.instarVersion) || rollAhead) {
        this.leadUpdatePendingSince ??= this.now();
        if (this.now() - this.leadUpdatePendingSince < c.restartHoldMaxMs) return this.waiting('lead-update-pending', episodeId, { leadInstalled: block.installedVersion });
      } else this.leadUpdatePendingSince = null;

      // Repairable? Only a differing instar version (and the verifier files it brings) is; Node, policy and
      // protected-path differences are alarm-only (the lead names them).
      const repairable = causes.includes('instar-version') && causes.every((x) => x === 'instar-version' || x === 'verifier-files');
      if (skew && !repairable) return this.waiting('nothing-to-do', episodeId, { alarmOnly: causes });
      // A custody hold refuses every install: wait before closing admission or taking a reservation. A restart-only
      // repair (no skew) moves nothing, so it still proceeds.
      if (skew && this.d.custodyHold?.() === true) return this.waiting('custody-hold', episodeId);
      // The same for a full disk: asked only inside the install, every try would close and drain the line for nothing.
      if (skew && this.d.spaceHold?.() === true) return this.waiting('low-disk-space', episodeId);

      // B5: budget, breakers, acks, spacing, rungs.
      const busy = this.busy && this.busy.episodeId === episodeId ? this.busy : null;
      if (busy && this.now() < busy.nextAt) return this.waiting('applier-busy', episodeId, { retries: busy.retries });
      const budget = this.budgetFor(episodeId, leadRead?.row ? leadRead : null, block.instarVersion, busy !== null);
      if (budget.blocked) return this.waiting(budget.code, episodeId, budget.detail);

      // B2: close admission, then check the drain under the same pause.
      if (this.pauseSince === null) { this.pauseSince = this.now(); this.d.setPause(true); this.d.setQuiesced(true); }
      if (!this.d.drained()) {
        if (this.now() - this.pauseSince > c.restartHoldMaxMs) { this.releasePause(); return this.waiting('restart-held', episodeId, { why: 'drain-timeout' }); }
        return this.waiting('draining', episodeId);
      }

      // Act: reserve first, then install (or restart only), then stage the lift for the committed restart.
      const target = skew ? block.instarVersion : (this.d.runningVersion() ?? self.instarVersion);
      // One reservation per attempt: a retry after `applier-busy` reuses it instead of filling the lead's row.
      const reservationId = busy ? busy.reservationId : `r-${crypto.randomBytes(6).toString('hex')}`;
      if (!busy) await this.report(episodeId, 'reservation', 'waiting', skew ? 'install-staged' : 'restart-staged', { targetVersion: target, reservationId });
      const pendingRepair: PendingRepair = {
        episodeId, leaseEpoch: Number(block.leaseEpoch), holderMachineId: block.holderMachineId, targetVersion: target,
        previousVersion: self.instarVersion, liftIds: liftable.map((r) => r.id), reservationId, stagedAt: new Date(this.now()).toISOString(), bootId: this.bootId(), committed: false, installless: !skew,
      };
      this.savePending(pendingRepair);
      if (skew) {
        const r = await this.d.applyExact(target, { reason: 'line-steward', episodeId, stewardRestart: true, ...(block.sourceSha ? { sourceSha: block.sourceSha } : {}) });
        if (!r.ok) {
          this.savePending(null);
          if (r.reason === 'applier-busy') {
            const since = busy?.since ?? this.now();
            const retries = (busy?.retries ?? 0) + 1;
            if (this.now() - since > c.restartHoldMaxMs) {
              // The updater has been busy for the whole hold bound: give the line back and charge one failure.
              this.busy = null; this.releasePause();
              await this.report(episodeId, 'outcome', 'failed', 'applier-busy-too-long', { targetVersion: target, reservationId });
              return { acted: true, action: 'applier-busy-too-long' };
            }
            // Back off 1, 2, 4 minutes (capped) on the SAME reservation.
            this.busy = { episodeId, reservationId, since, retries, nextAt: this.now() + Math.min(4, 2 ** (retries - 1)) * 60_000 };
            return this.waiting('applier-busy', episodeId, { retries });
          }
          this.busy = null;
          // Neither hold spent a repair attempt. Close the reservation and give the line back.
          if (r.reason === 'custody-hold' || r.reason === 'low-disk-space') {
            await this.report(episodeId, 'outcome', 'superseded', r.reason, { targetVersion: target, reservationId });
            return this.waiting(r.reason, episodeId, { detail: r.detail });
          }
          this.releasePause();
          await this.report(episodeId, 'outcome', 'failed', r.reason === 'bad-version' ? 'bad-target-version' : 'install-failed', { targetVersion: target, reservationId });
          return { acted: true, action: 'install-failed' };
        }
        this.busy = null;
        this.d.audit({ event: 'steward-install-staged', episodeId, target, restartRequested: r.restartRequested === true });
        return { acted: true, action: r.restartRequested ? 'installed-restart-requested' : 'installed-restart-deferred' };
      }
      const rr = await this.d.requestRestart({ reason: 'line-steward', episodeId });
      this.d.audit({ event: 'steward-restart-requested', episodeId, requested: rr.requested, deferred: rr.deferred });
      if (!rr.requested && !rr.deferred) { this.savePending(null); this.releasePause(); await this.report(episodeId, 'outcome', 'failed', 'restart-refused', { targetVersion: target, reservationId }); return { acted: true, action: 'restart-refused' }; }
      return { acted: true, action: rr.requested ? 'restart-requested' : 'restart-deferred' };
    } finally {
      this.ticking = false;
    }
  }

  private safeHoldsLease(): boolean {
    try { return this.d.lease!.holdsLease(); } catch { return true; } // @silent-fallback-ok — an unreadable lease reads as "do nothing"
  }

  private releasePause(): void {
    if (this.pauseSince !== null) { this.pauseSince = null; this.d.setPause(false); this.d.setQuiesced(false); }
  }

  private budgetFor(episodeId: string, lead: LeadRowRead, leadVersion: string, retryingBusy: boolean): { blocked: false } | { blocked: true; code: WaitingCode; detail?: Record<string, unknown> } {
    const c = this.d.config();
    const local = this.localFailures(episodeId);
    let failures = local.failures; let lastAt = local.lastAt; let breaker: string | null = null; let acked = false; let budget = 1;
    if (lead) {
      budget = lead.historyNotRecovered ? 1 : 2;
      if (lead.row) {
        failures = Math.max(failures, lead.row.failures);
        breaker = lead.row.breaker ?? null;
        acked = !!lead.row.ack && Date.parse(lead.row.ack.expiresAt) > this.now();
        const lastFailed = [...lead.row.attempts].reverse().find((a) => a.kind === 'outcome' && a.outcome === 'failed');
        if (lastFailed) lastAt = Math.max(lastAt ?? 0, Date.parse(lastFailed.at));
      }
    }
    if (breaker && !acked) return { blocked: true, code: 'breaker', detail: { breaker } };
    const lastAny = this.loadAttempts().filter((a) => a.episodeId === episodeId && a.kind !== 'waiting').map((a) => Date.parse(a.at)).pop() ?? null;
    if (!retryingBusy && lastAny !== null && this.now() - lastAny < c.attemptSpacingMs) return { blocked: true, code: 'attempt-spacing' };
    this.currentRung = 'budget';
    if (failures >= budget) {
      // Past the budget: retry on the rungs (60 min, 4 h, then daily), or at once when the lead's version moved since the last failure.
      const rungIx = Math.min(failures - budget, c.retryBackoffMs.length - 1);
      this.currentRung = RUNG_NAMES[Math.min(rungIx, RUNG_NAMES.length - 1)];
      const wait = c.retryBackoffMs[rungIx];
      const lastFailedLocal = [...this.loadAttempts()].reverse().find((a) => a.episodeId === episodeId && a.kind === 'outcome' && a.outcome === 'failed');
      const changed = !!lastFailedLocal?.targetVersion && lastFailedLocal.targetVersion !== leadVersion;
      if (!changed && lastAt !== null && this.now() - lastAt < wait) return { blocked: true, code: 'budget-exhausted', detail: { failures, budget, nextRungMs: wait, rung: this.currentRung } };
    }
    return { blocked: false };
  }

  // ── the committed restart: lift inside it ──

  /** Called by the updater immediately before the process exits for a steward-tagged restart. */
  onRestartCommitted(version: string): void {
    const p = this.loadPending();
    if (!p || p.committed) return;
    if (!p.installless && p.targetVersion !== version) { this.d.audit({ event: 'steward-commit-version-mismatch', episodeId: p.episodeId, expected: p.targetVersion, got: version }); return; }
    const block = this.d.leadBlock();
    const self = this.d.selfComponents();
    const lifted: string[] = [];
    for (const id of p.liftIds) {
      const rec = this.d.fences.active().find((r) => r.id === id);
      if (!rec) continue;
      const holds = this.predicateHolds(rec, block, self, p.installless ? null : p.targetVersion);
      const r = this.d.fences.lift(id, { kind: 'steward' }, holds, 'line-steward');
      this.d.audit({ event: 'steward-lift-in-restart', episodeId: p.episodeId, id, holds, ok: r.ok, reason: r.ok ? null : r.reason });
      if (r.ok) lifted.push(id);
    }
    if (lifted.length) this.d.noteLifted();
    this.savePending({ ...p, committed: true, committedAt: new Date(this.now()).toISOString(), committedBootId: this.bootId(), liftedIds: lifted });
  }

  // ── after boot: re-check, re-fence or report ──

  async recoverAtBoot(): Promise<void> {
    const p = this.loadPending();
    if (!p) return;
    const c = this.d.config();
    if (!p.committed && p.bootId === this.bootId()) return; // staged by this process, restart still pending with the updater
    if (!p.committed) {
      // The process came back without the committed restart (crash, or held past the bound and restarted for another reason):
      // the staged install must not stay active by accident.
      const rb = p.installless ? { ok: true } : await this.d.rollback().catch((err) => ({ ok: false, detail: err instanceof Error ? err.constructor.name : 'Error' }));
      this.d.audit({ event: 'steward-boot-uncommitted', episodeId: p.episodeId, rolledBack: rb.ok });
      await this.report(p.episodeId, 'outcome', 'failed', rb.ok ? 'restart-not-committed' : 'restart-not-committed-rollback-failed', { targetVersion: p.targetVersion, reservationId: p.reservationId });
      this.savePending(null);
      return;
    }
    const block = this.d.leadBlock();
    const self = this.d.selfComponents();
    if (!block || !self) {
      // Keep the pending record until the lead's block is seen again, bounded by the restart-hold wait.
      if (this.now() - Date.parse(p.committedAt ?? p.stagedAt) < c.restartHoldMaxMs) return;
      await this.report(p.episodeId, 'outcome', 'failed', 'post-boot-no-lead-block', { targetVersion: p.targetVersion, reservationId: p.reservationId });
      this.savePending(null);
      return;
    }
    if (!p.installless && block.instarVersion !== p.targetVersion) {
      const rb = await this.d.rollback().catch(() => ({ ok: false }));
      this.d.audit({ event: 'steward-boot-superseded', episodeId: p.episodeId, target: p.targetVersion, leadNow: block.instarVersion, rolledBack: rb.ok });
      await this.report(p.episodeId, 'outcome', 'superseded', 'lead-left-target', { targetVersion: p.targetVersion, reservationId: p.reservationId });
      this.savePending(null);
      return;
    }
    const lead = componentsOfAdvert(block);
    if (componentsAdmit(lead, self)) {
      await this.report(p.episodeId, 'outcome', 'ok', 'repaired-match', { targetVersion: p.targetVersion, reservationId: p.reservationId });
      this.d.audit({ event: 'steward-boot-repaired', episodeId: p.episodeId, target: p.targetVersion });
      this.savePending(null);
      return;
    }
    // Lifted but unequal: re-fence with the original condition and report the failure.
    for (const id of p.liftedIds ?? []) {
      void id;
      this.d.fences.create({ by: 'line-steward', reasonCode: 'version-skew', clearsWhen: 'fingerprint-equals-lead', principal: { kind: 'steward' } });
      break;
    }
    const causes = compareVerifierComponents(lead, self);
    await this.report(p.episodeId, 'outcome', 'failed', `post-boot-mismatch-${causes.join('+') || 'unknown'}`.replace(/[^A-Za-z0-9._:-]/g, '-').slice(0, 64), { targetVersion: p.targetVersion, reservationId: p.reservationId });
    this.d.audit({ event: 'steward-boot-mismatch', episodeId: p.episodeId, causes });
    this.savePending(null);
  }

  /** For status and tests. */
  view(): { pending: PendingRepair | null; lastWaiting: WaitingCode | null; attempts: LocalAttempt[]; blocksSeen: number; paused: boolean; busy: { reservationId: string; retries: number; nextAt: string } | null; rung: AttemptRung | null } {
    return { pending: this.loadPending(), lastWaiting: this.lastWaiting, attempts: [...this.loadAttempts()], blocksSeen: this.blocks.length, paused: this.pauseSince !== null, busy: this.busy ? { reservationId: this.busy.reservationId, retries: this.busy.retries, nextAt: new Date(this.busy.nextAt).toISOString() } : null, rung: this.currentRung };
  }
}

/** The reason label the steward tags its restarts with (holds and dampener kept; window and same-version cooldown bypassed). */
export const STEWARD_RESTART_REASON = 'line-steward';
export const isLabel = (s: string): boolean => LABEL_RE.test(s);
