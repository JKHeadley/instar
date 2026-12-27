/**
 * Runs a restart the machine starts by itself: gathers the facts, asks once a minute whether a
 * planned one is due, tells this agent's sessions about one another agent started on the same
 * machine, takes the yes back, and tells the owner afterwards how it went
 * (docs/specs/machine-self-maintenance.md, Part D and E; the decision is AutomaticRestart.ts).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { atomicWriteFileSync } from '../../core/hostSemaphoreCore.js';
import { AUTOMATIC_DRAIN_MS, AUTOMATIC_MOVE_MAX_MS, automaticRefusal, type AutomaticFacts, type AutomaticKind, type AutomaticMode, type AutomaticRefusal, type PeerMachine } from './AutomaticRestart.js';
import type { Readiness } from './enrolmentReadiness.js';
import { episodesOf, isTerminal, type HostMaintenanceStore } from './HostMaintenanceStore.js';
import type { MachineSignals } from './readings.js';
import { checkGrant, grantUnchanged, readGrant, RESTART_PERMISSION, stampOfNewGrant, tapsStand, writeGrant, writeWithdrawal, type GrantBasis, type GrantCheck, type GrantEvidenceDeps, type GrantReading, type RestartGrant } from './RestartGrant.js';
import type { ReceiverHistory } from './ReceiverHistory.js';
import { restartNotice, SAME_BOOT_MS, type RestartNowController } from './RestartNowController.js';

export interface AutomaticRunnerDeps {
  hostDir: string;
  agent: string;
  store: HostMaintenanceStore;
  mode: () => AutomaticMode;
  /** The owner said on the card that this machine is to be left alone. */
  leftAlone: () => boolean;
  throwaway: () => boolean;
  ownUser: string;
  signals: () => Promise<MachineSignals | null>;
  otherUsers: () => Promise<string[] | null>;
  shared: () => boolean;
  /** Read now, never from a cache. */
  readiness: () => Promise<Readiness | null>;
  peers: () => Promise<PeerMachine[] | null>;
  grant: GrantEvidenceDeps;
  /** Where this machine's messages stand, and whether the owner wrote since; both read without waiting. */
  historyMark: () => string | null;
  movedSince: (mark: string) => boolean;
  history: ReceiverHistory;
  /** The window a planned restart is due in now, named by its time; null when none is. */
  dueWindow: (leadMs: number, needMs: number) => number | null;
  bootAt: () => Promise<number | null>;
  /** What the owner's words said in this window, and the card he got; survives a start of the server. */
  heldFile: string;
  byDay: () => boolean;
  controller: () => RestartNowController | null;
  noticeSessions: (text: string) => Promise<number>;
  /** Takes the restart rule out where it was laid. */
  removeRule: () => Promise<{ ok: boolean; reason?: string }>;
  record: (row: Record<string, unknown>) => void;
  /** This machine leads now: the one that says when another one stays away. */
  leads: () => boolean;
  tellOwner: (text: string) => Promise<unknown>;
  now?: () => number;
}

/** Between two looks at a planned restart that was refused: the reasons rarely change in a minute. */
export const REFUSED_AGAIN_MS = 15 * 60_000;
/** How often the other machines are looked at; shorter than the time to save, so no countdown is missed. */
export const PEER_LOOK_MS = 5 * 60_000;
export const NOT_BACK_MS = 20 * 60_000;

/**
 * `answer`: the last reading, good for the same window, mode and words, so an unchanged no (or a
 * practice yes) is not asked again. `due`: his words gave no answer in the last look at a due
 * restart. `card`: he has one for this start of the machine, on these messages.
 */
interface Held {
  answer?: { window: number; mode: AutomaticMode; seen: string; reading: NonNullable<GrantReading> };
  due?: { bootAt: number; bearing: string | null };
  card?: { bootAt: number; bearing: string | null };
}

export class AutomaticRestartRunner {
  private readonly now: () => number;
  /** Made directly before a command; the lock only compares it with what stands there now. */
  private ready: { check: Extract<GrantCheck, { ok: true }> | null; history: string | null; refusal: AutomaticRefusal | null } | null = null;
  private lastCheck: Extract<GrantCheck, { ok: true }> | null = null;
  private nextLookAt = 0;
  private last: Record<string, unknown> | null = null;
  private looking = false;
  private window: number | null = null;
  private heldNow: Held | null = null;
  private nextCardAt = 0;
  private readonly told = new Set<string>();
  private nextPeerLookAt = 0;
  private readonly away = new Map<string, { name: string; restartAt: number }>();

  constructor(private readonly deps: AutomaticRunnerDeps) { this.now = deps.now ?? Date.now; }

  /** Every step is written down; the newest one shows in the status. */
  record(row: Record<string, unknown>): void { this.last = { at: this.now(), ...row }; this.deps.record(row); }

  /** Every case, read fresh. `counting`: this machine is in its own countdown. */
  private async facts(kind: AutomaticKind, counting: boolean, grantRefusal: string | null): Promise<AutomaticFacts> {
    const d = this.deps;
    const [signals, otherUsers, readiness, peers] = await Promise.all([
      d.signals().catch(() => null), d.otherUsers().catch(() => null), d.readiness().catch(() => null), d.peers().catch(() => null),
    ]);
    return { kind, counting, mode: d.mode(), throwaway: d.throwaway(), grantRefusal, signals, ownUser: d.ownUser, otherUsers, shared: d.shared(), readiness, machineId: d.grant.who().machineId ?? '', peers };
  }

  /** Before the countdown. The cheap cases come first; the owner's words are read only when nothing else stands against it. */
  async refusal(kind: AutomaticKind): Promise<AutomaticRefusal | null> {
    this.lastCheck = null;
    if (this.deps.leftAlone()) return { id: 'no-yes', reason: 'the owner said this machine is to be left alone' };
    const local = readGrant(this.deps.hostDir, this.deps.grant.who());
    const first = automaticRefusal(await this.facts(kind, false, local.ok ? null : local.reason));
    if (first) return first;
    const check = await this.words(kind === 'scheduled' ? this.window : null);
    if (kind === 'scheduled') await this.noteDue(check);
    if (!check.ok) {
      if (check.why === 'withdrawn') await this.withdraw('owner-message');
      return { id: 'no-yes', reason: check.reason };
    }
    this.keep(check);
    return null;
  }

  /** The whole check. In one window an unchanged answer is used again, except a yes that would restart the machine. */
  private async words(window: number | null): Promise<GrantCheck> {
    const mode = this.deps.mode();
    const a = this.held().answer;
    const check = await checkGrant(this.deps.grant, undefined, (seen) => (a && window !== null && a.window === window && a.mode === mode && a.seen === seen ? a.reading : null));
    const reading: GrantReading = check.ok ? { answer: 'yes', reason: '' } : check.reading ?? null;
    if (window !== null && reading && check.seen && (!check.ok || mode === 'dry-run')) this.hold({ answer: { window, mode, seen: check.seen, reading } });
    return check;
  }

  /** Only when the machine may act and his words gave no answer: a pause, a withdrawal and practice mode stay quiet. */
  private async noteDue(check: GrantCheck): Promise<void> {
    const open = !check.ok && (check.why === 'unread' || check.why === 'too-long' || check.why === 'unclear') && this.deps.mode() === 'on';
    const bootAt = open ? await this.deps.bootAt().catch(() => null) : null;
    this.hold({ due: bootAt === null ? undefined : { bootAt, bearing: (!check.ok && check.reading?.bearing) || null } });
  }

  /**
   * One card for one due restart, by day and once the window is over: the next look at night may still
   * find an answer. A new one only after the machine has started again, or when the messages it rests on changed.
   */
  private async offerCard(): Promise<void> {
    const { due, card } = this.held();
    if (!due || this.window !== null || !this.deps.byDay() || this.now() < this.nextCardAt) return;
    const same = (b: number) => Math.abs(b - due.bootAt) <= SAME_BOOT_MS;
    if (card && same(card.bootAt) && (!due.bearing || !card.bearing || due.bearing === card.bearing)) return;
    this.nextCardAt = this.now() + REFUSED_AGAIN_MS;
    const bootAt = await this.deps.bootAt().catch(() => null);
    if (bootAt === null) return;
    if (!same(bootAt) || this.deps.mode() !== 'on' || this.deps.leftAlone()) { this.hold({ due: undefined }); return; }
    // He may have written since the night: a pause or a clear yes needs no card.
    const check = await this.words(this.held().answer?.window ?? null);
    if (!check.ok && check.why === 'withdrawn') await this.withdraw('owner-message');
    await this.noteDue(check);
    const now = this.held().due;
    if (!now) return;
    const r = await this.deps.controller()?.offer(true);
    if (r?.result !== 'offered') return;
    this.hold({ card: now });
    this.record({ event: 'card-sent', reason: check.ok ? '' : check.reason });
  }

  private held(): Held {
    if (this.heldNow) return this.heldNow;
    try { const v = JSON.parse(fs.readFileSync(this.deps.heldFile, 'utf-8')) as Held; return v && typeof v === 'object' ? v : {}; } catch { return {}; } // @silent-fallback-ok — nothing held: the words are read again
  }

  private hold(part: Held): void {
    this.heldNow = { ...this.held(), ...part }; // also when it cannot be written: no second card from this run
    try {
      fs.mkdirSync(path.dirname(this.deps.heldFile), { recursive: true });
      atomicWriteFileSync(this.deps.heldFile, JSON.stringify(this.heldNow), { mode: 0o600, operation: 'AutomaticRestartRunner.hold' });
    } catch (err) { this.record({ event: 'held-not-written', reason: err instanceof Error ? err.message : String(err) }); }
  }

  private keep(check: Extract<GrantCheck, { ok: true }>): void {
    this.lastCheck = check;
    this.deps.history.noteRead(check.grant.grantId, check.answered, check.readAt);
  }

  /** Directly before a command: everything again. The reading of the words is used again only when no word changed. */
  async prepare(kind: AutomaticKind): Promise<void> {
    this.ready = null;
    const history = this.deps.historyMark();
    let check: GrantCheck | null = this.lastCheck && await grantUnchanged(this.deps.grant, this.lastCheck) ? this.lastCheck : null;
    if (!check) {
      check = await checkGrant(this.deps.grant);
      if (!check.ok && check.why === 'withdrawn') await this.withdraw('owner-message');
      if (check.ok) this.keep(check);
    }
    const refusal = automaticRefusal(await this.facts(kind, true, check.ok ? null : check.reason));
    this.ready = { check: check.ok ? check : null, history, refusal };
  }

  /** Inside the host lock, without waiting. Why the command may not go, or null. */
  inLock(): string | null {
    const r = this.ready;
    this.ready = null; // good for one command
    if (!r) return 'the last look was not made';
    if (r.refusal) return r.refusal.reason;
    if (this.deps.leftAlone()) return 'the owner said this machine is to be left alone';
    if (this.deps.mode() !== 'on') return 'restarting by itself is switched off';
    const local = readGrant(this.deps.hostDir, this.deps.grant.who());
    if (!local.ok) return local.reason;
    if (!r.check || local.stamp !== r.check.stamp || !tapsStand(this.deps.grant, r.check)) return 'the owner\'s yes changed at the last moment';
    if (r.history === null || this.deps.movedSince(r.history)) return 'a message arrived at the last moment';
    return null;
  }

  status(): Record<string, unknown> {
    const local = readGrant(this.deps.hostDir, this.deps.grant.who());
    return { mode: this.deps.mode(), yes: local.ok, ...(local.ok ? { basis: local.grant.basis.kind, since: local.grant.recordedAt } : { whyNot: local.reason }), last: this.last };
  }

  /** Once a minute. */
  async tick(): Promise<void> {
    if (this.looking) return;
    this.looking = true;
    try {
      this.deps.history.observe();
      await this.tellOwnSessions();
      await this.watchCountdown();
      await this.watchPeers();
      if (this.deps.mode() === 'off') return;
      this.window = this.deps.dueWindow(AUTOMATIC_DRAIN_MS, AUTOMATIC_DRAIN_MS + AUTOMATIC_MOVE_MAX_MS);
      await this.offerCard();
      if (this.window === null || this.now() < this.nextLookAt) return;
      this.nextLookAt = this.now() + REFUSED_AGAIN_MS;
      await this.deps.controller()?.startByItself({ kind: 'scheduled', reason: 'a planned restart is due' });
    } finally { this.looking = false; }
  }

  /** A machine that restarted by itself and is not back after 20 minutes cannot say so; the leading one does. */
  private async watchPeers(): Promise<void> {
    if (this.now() < this.nextPeerLookAt) return;
    this.nextPeerLookAt = this.now() + PEER_LOOK_MS;
    const peers = await this.deps.peers().catch(() => null);
    if (!peers) return;
    for (const p of peers) if (p.restartAt !== undefined) this.away.set(p.machineId, { name: p.name ?? 'Another machine', restartAt: p.restartAt }); else if (p.well) this.away.delete(p.machineId);
    for (const [id, a] of [...this.away]) {
      if (this.now() < a.restartAt + NOT_BACK_MS || peers.some((p) => p.machineId === id && p.restartAt !== undefined)) continue;
      this.away.delete(id);
      if (this.deps.leads()) await this.deps.tellOwner(`${a.name} hasn't come back from its restart. Your messages still reach me here, but someone may have to press its power button.`).catch(() => null);
      this.record({ event: 'peer-not-back', machineId: id });
    }
  }

  /** The judge called the machine stuck and asked for a restart now. */
  async wedge(reason: string): Promise<void> {
    if (this.deps.mode() === 'off') return;
    await this.deps.controller()?.startByItself({ kind: 'wedge', reason });
  }

  /** A word of the owner during the countdown ends it, not only one tap on Cancel. */
  private async watchCountdown(): Promise<void> {
    if (!this.deps.controller()?.countingByItself() || !this.lastCheck) return;
    if (await grantUnchanged(this.deps.grant, this.lastCheck)) return;
    const check = await checkGrant(this.deps.grant);
    if (check.ok) { this.keep(check); return; }
    if (check.why === 'withdrawn') { await this.withdraw('owner-message'); return; }
    await this.deps.controller()?.stopByItself('owner-message');
    this.record({ event: 'countdown-ended', reason: check.reason });
  }

  /** Another agent on this machine started a countdown: this agent's sessions save their place too. */
  private async tellOwnSessions(): Promise<void> {
    for (const e of episodesOf(this.deps.store.readLedger() ?? []).values()) {
      const row = [...e.rows].reverse().find((r) => r.restartAt !== undefined);
      if (!row || this.told.has(row.episodeId) || isTerminal(e.latest.state) || e.latest.state !== 'reserved' || row.restartAt! <= this.now()) continue;
      this.told.add(row.episodeId);
      if (row.by !== `itself:${this.deps.agent}`) await this.deps.noticeSessions(restartNotice(row.restartAt!)).catch(() => 0);
    }
  }

  /**
   * Records the owner's yes for this machine: his tap on its card, or his own messages. The same check as before a
   * restart: a message that does not pass, or words that do not allow it, record nothing.
   */
  async give(basis: GrantBasis): Promise<{ ok: true; grantId: string } | { ok: false; reason: string }> {
    const who = this.deps.grant.who();
    if (!who.machineId || !who.ownerId) return { ok: false, reason: 'this machine or its owner is not known yet' };
    const grant: RestartGrant = {
      grantId: crypto.randomUUID(), permission: RESTART_PERMISSION, machineId: who.machineId, agent: this.deps.agent, ownerId: who.ownerId,
      basis, recordedAt: this.now(),
    };
    const check = await checkGrant(this.deps.grant, grant);
    if (!check.ok) { this.record({ event: 'yes-refused', reason: check.reason }); return check; }
    const written = this.deps.store.underLock(() => {
      // A withdrawal that came while the words were read wins.
      if (stampOfNewGrant(this.deps.hostDir, grant, who) !== check.stamp || !tapsStand(this.deps.grant, check)) return false;
      writeGrant(this.deps.hostDir, grant);
      return true;
    });
    if (!written) return { ok: false, reason: 'another agent is writing the record, or it was taken back meanwhile; try again' };
    this.deps.history.noteRead(grant.grantId, check.answered, check.readAt);
    this.record({ event: 'yes-recorded', grantId: grant.grantId, basis: basis.kind });
    return { ok: true, grantId: grant.grantId };
  }

  /** Taken back: first on record, then the countdown, then the rule. Anyone may do it; nobody's record undoes it. */
  async withdraw(by: string): Promise<{ ok: boolean; countdownEnded: boolean; ruleRemoved: boolean }> {
    const written = this.deps.store.underLock(() => writeWithdrawal(this.deps.hostDir, { at: this.now(), by, machineId: this.deps.grant.who().machineId ?? '' }));
    this.lastCheck = null; this.ready = null;
    const ended = await this.deps.controller()?.stopByItself(by) ?? false;
    const rule = await this.deps.removeRule().catch(() => ({ ok: false }));
    this.record({ event: 'yes-taken-back', by, recorded: written !== null, countdownEnded: ended, ruleRemoved: rule.ok });
    return { ok: written !== null, countdownEnded: ended, ruleRemoved: rule.ok };
  }
}

let active: AutomaticRestartRunner | null = null;
export function setActiveAutomaticRestartRunner(r: AutomaticRestartRunner | null): void { active = r; }
export function getActiveAutomaticRestartRunner(): AutomaticRestartRunner | null { return active; }
