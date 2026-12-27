/**
 * A stop of merging and held changes move with the lead of the test line.
 *
 * Every latch is already written to the shared journal (kind `guard-latch`), so a machine that takes
 * the lead has the earlier leader's rows on its own disk, with their times. This class reads them.
 *
 * While leading, a machine writes one `lead-view` row every VIEW_EVERY_MS: "I lead, and this many stops
 * and holds of mine are in force". The row makes "nothing is stopped" different from "nothing arrived",
 * and its counts show a row that was pushed out of the journal.
 *
 * On a change of lead the new leader takes over the rows of the machine that led LAST, once, into its own
 * store. Rows of machines that did not lead last never count, so an old stop on a machine that is gone
 * stops nobody. Between two rows for one latch the higher lease epoch wins; on a tie the stop wins.
 *
 * A machine that `mustKnow` (it leads without a source checkout: a reserve) lands nothing until it knows
 * the earlier leader's state, and says why. "Too old" is measured ONCE, when it takes the lead, never
 * against the clock afterwards: the copy of a dead machine does not get worse by waiting. Time this machine
 * was itself off does not count either: a power cut takes both machines, and the first one back must be able
 * to work. (So it can miss a stop set while it alone was off, if the leader dies before it is back.)
 * The unknown state ends by itself when the earlier leader returns, even as a standby: it then writes its
 * view once. Every other machine keeps its own state and only reports what it could not read.
 */

import fs from 'node:fs';
import path from 'node:path';

import { EMERGENCY_PAUSE_FAMILY, ROLLBACK_FAMILY, type GuardLatchStore, type LeadStateGate } from './GuardLatchStore.js';

export const QUEUE_HOLD_FAMILY = 'queue-hold';
export const LEAD_VIEW_FAMILY = 'lead-view';
const LEAD_VIEW_ID = 'now';
const STOP_FAMILIES = [ROLLBACK_FAMILY, EMERGENCY_PAUSE_FAMILY];
const CARRIED = [...STOP_FAMILIES, QUEUE_HOLD_FAMILY];

/** How often the leader writes its view. */
export const VIEW_EVERY_MS = 2 * 60_000;
/**
 * The oldest view a machine may take the lead with: 10 minutes for the journal to carry it over, and 5
 * for noticing that the old leader is gone and for the one restart (3 min 36 s measured, 2026-12-26).
 */
export const VIEW_MAX_AGE_MS = 15 * 60_000;
/** A longer gap between two looks (they are 30 s apart) means this machine was off. */
export const OFF_AFTER_MS = 2 * 60_000;
/** The operator is told only when the earlier leader did not come back by itself in this time. */
export const TELL_AFTER_MS = 10 * 60_000;
/** Ended holds remembered in this machine's own file. */
const ENDED_HOLDS_KEPT = 200;
const REFUSED_AGAIN_MS = 5 * 60_000;

export interface CarriedRow { family: string; id: string; action: 'set' | 'clear'; epoch: number; reason?: string }

/** One machine's rows, folded. `problem` = the rows cannot be trusted to be complete. */
export interface LeadPicture { machine: string; viewAt: number; viewEpoch: number;
  /** The machine did not know the state before its own lead when it wrote the view. */
  unsure: boolean; rows: CarriedRow[]; problem: string | null }

export interface HeldChanges {
  list(): Array<{ pr: number; reason: string }>;
  hold(pr: number, by: string, reason: string): Promise<boolean>;
  release(pr: number, by: string): Promise<boolean>;
}

export interface MergeLeadHandoverDeps {
  stateDir: string;
  machineId: string;
  mustKnow: boolean;
  /** This machine holds the lead now. */
  leading: () => boolean;
  epoch: () => number;
  /** The machine that holds the lead now, or null when unknown. */
  holder: () => string | null;
  /** Null on a machine whose merge watcher is not built. */
  store: () => GuardLatchStore | null;
  /** Null while the queue controls are off. */
  holds: () => HeldChanges | null;
  /** This machine has read its own held changes from disk since it started; before that it vouches for nothing. */
  holdsRead: () => boolean;
  audit: (e: Record<string, unknown>) => void;
  /** One message to the operator that this reserve waits for them; null = settled, take it back. */
  tell?: (why: string | null) => void;
  now?: () => number;
}

interface Taken { from: string | null; at: number;
  /** `at` without the time this machine was off since the view it holds. */
  awakeAt: number; told?: true; known?: { viewAt: number } | { accepted: true } }
interface Saved {
  /** The other machine last seen leading. */
  other?: string;
  /** This lead began by taking over from another machine. Absent = this machine's own lead goes on. */
  taken?: Taken;
  /** This machine has led before (with this program). */
  led?: true;
  /** The epoch of this machine's newest lead, and of the lead before this one. */
  ownEpoch?: number;
  sinceEpoch?: number;
  /** This machine, while it led last, did not know the state before it. */
  unsure?: boolean;
  /** As a standby: the last look, and the time off since the newest view arrived. */
  lookedAt?: number;
  offMs?: number;
  viewAt?: number;
}

/** Fold one machine's journal rows, oldest first. Pure. */
export function foldLeadPicture(machine: string, lines: string[]): LeadPicture | null {
  const parsed: Array<{ seq: number; at: number; d: Record<string, unknown> } | null> = lines.map((line) => {
    try {
      const e = JSON.parse(line) as { seq?: unknown; ts?: unknown; data?: Record<string, unknown> };
      const at = Date.parse(String(e.ts));
      return typeof e.seq === 'number' && e.data && Number.isFinite(at) ? { seq: e.seq, at, d: e.data } : null;
    } catch { return null; } // @silent-fallback-ok: counted below; a damaged row after the last view makes the picture incomplete
  });
  let damaged = false;
  let view: { at: number; epoch: number; ok: boolean; unsure: boolean } | null = null;
  const latest = new Map<string, CarriedRow>();
  const active = (families: string[]) => [...latest.values()].filter((r) => r.action === 'set' && families.includes(r.family)).length;
  for (const e of parsed) {
    if (!e) { damaged = true; continue; }
    const family = String(e.d.latchKind);
    const epoch = Number(e.d.epoch);
    if (family === LEAD_VIEW_FAMILY) {
      const said = String(e.d.reason);
      const unsure = said.endsWith(UNSURE);
      view = { at: e.at, epoch, unsure, ok: (unsure ? said.slice(0, -UNSURE.length) : said) === viewText(active(STOP_FAMILIES), active([QUEUE_HOLD_FAMILY])) };
      damaged = false; // the view's own counts vouch for everything before it
    } else if (CARRIED.includes(family)) {
      const id = String(e.d.latchId);
      latest.set(`${family} ${id}`, {
        family, id, action: e.d.action === 'clear' ? 'clear' : 'set', epoch,
        ...(typeof e.d.reason === 'string' ? { reason: e.d.reason } : {}),
      });
    }
  }
  if (!view) return null;
  return {
    machine, viewAt: view.at, viewEpoch: view.epoch, unsure: view.unsure, rows: [...latest.values()],
    problem: damaged ? 'its newest rows are damaged' : view.ok ? null : 'some of its rows are missing',
  };
}

const UNSURE = ' unsure';
function viewText(stops: number, holds: number): string { return `stops=${stops} holds=${holds}`; }

export class MergeLeadHandover implements LeadStateGate {
  private saved: Saved;
  private readonly now: () => number;
  private readonly pending = new Set<number>();
  /** A hold or release this machine refused, and when it is tried again. */
  private readonly refused = new Map<string, { again: number; hold: boolean }>();
  private readonly cache = new Map<string, { sig: string; picture: LeadPicture | null }>();
  private lastViewAt = 0;
  private lastView = '';
  private lastSaid = '';
  private toldAsStandby = false;

  constructor(private readonly d: MergeLeadHandoverDeps) {
    this.now = d.now ?? (() => Date.now());
    this.saved = this.load();
  }

  /** Every half minute, on every machine of the line, and before each landing. */
  tick(): void {
    if (!this.d.leading()) {
      this.watch();
      return;
    }
    this.toldAsStandby = false;
    const epoch = this.d.epoch();
    if (this.saved.other || !this.saved.led) this.begin(epoch);
    if (this.saved.ownEpoch !== epoch) { this.saved.ownEpoch = epoch; this.save(); }
    const store = this.d.store();
    if (!store) return;
    const last = this.lastLeader(epoch);
    // A reserve carries nothing over from a record it does not trust yet: it lands nothing meanwhile.
    if (last && !last.problem && !(this.d.mustKnow && this.unknown() !== null)) this.takeOver(store, last);
    this.shareHolds(store);
    if (this.d.holdsRead()) this.writeView(store);
  }

  /** As a standby: who leads, and for how long this machine was itself off. */
  private watch(): void {
    const other = this.d.holder();
    if (!other || other === this.d.machineId) return;
    if (this.saved.other !== other || this.saved.taken) {
      if (this.saved.taken?.told) this.d.tell?.(null);
      this.saved.other = other;
      delete this.saved.taken;
      delete this.saved.lookedAt;
    }
    this.countOff();
    this.saved.lookedAt = this.now();
    this.save();
    const store = this.d.store();
    if (!store || !this.saved.led || this.toldAsStandby || !this.d.holdsRead()) return;
    this.toldAsStandby = true;
    this.shareHolds(store, this.saved.ownEpoch); // a hold set or ended right before it went down is not in the journal yet
    this.writeView(store, this.saved.ownEpoch);
  }

  private countOff(): void {
    const viewAt = this.saved.other ? this.picture(this.saved.other)?.viewAt : undefined;
    if (viewAt !== this.saved.viewAt) { this.saved.viewAt = viewAt; this.saved.offMs = 0; }
    const gap = this.saved.lookedAt === undefined ? 0 : this.now() - this.saved.lookedAt;
    // A view written after the last look was fetched since: that gap is not time off with an old view.
    if (gap > OFF_AFTER_MS && !(viewAt !== undefined && viewAt > this.saved.lookedAt!)) this.saved.offMs = (this.saved.offMs ?? 0) + gap;
  }

  /** This machine leads now and did not a moment ago (or never before). */
  private begin(epoch: number): void {
    const from = this.saved.other ?? null;
    this.saved.sinceEpoch = from ? this.saved.ownEpoch ?? 0 : epoch;
    if (from) this.countOff();
    if (from || this.d.mustKnow) this.saved.taken = { from, at: this.now(), awakeAt: this.now() - (from ? this.saved.offMs ?? 0 : 0) };
    delete this.saved.other;
    delete this.saved.lookedAt;
    this.saved.led = true;
    this.save();
    this.d.audit({ event: 'merge-lead-taken', from, epoch });
  }

  /** The newest picture written by another machine since this machine last led. */
  private lastLeader(epoch: number): LeadPicture | null {
    let best: LeadPicture | null = null;
    for (const machine of this.machines()) {
      const p = this.picture(machine);
      if (p && p.viewEpoch > (this.saved.sinceEpoch ?? epoch) && p.viewEpoch <= epoch && (!best || p.viewEpoch > best.viewEpoch)) best = p;
    }
    return best;
  }

  private takeOver(store: GuardLatchStore, p: LeadPicture): void {
    const own = new Map(CARRIED.flatMap((f) => store.ownTransitions(f).map((t) => [`${f} ${t.latchId}`, t] as const)));
    for (const r of p.rows) {
      const mine = own.get(`${r.family} ${r.id}`);
      const differs = r.action === 'set'
        ? mine?.action !== 'set' && (!mine || r.epoch >= mine.epoch) // a tie: the stop wins
        : mine?.action === 'set' && r.epoch > mine.epoch;
      if (!differs) { this.refused.delete(r.id); continue; } // settled by hand or on the other machine
      if (r.family === QUEUE_HOLD_FAMILY) { this.carryHold(store, p.machine, r); continue; }
      store.adopt(r.family, r.id, r.action, r.reason);
      this.d.audit({ event: 'merge-lead-carried', family: r.family, id: r.id, action: r.action, from: p.machine });
    }
  }

  private carryHold(store: GuardLatchStore, from: string, r: CarriedRow): void {
    const pr = Number(/^pr-(\d+)$/.exec(r.id)?.[1]);
    const holds = this.d.holds();
    if (!pr || !holds || this.pending.has(pr) || (this.refused.get(r.id)?.again ?? 0) > this.now()) return;
    this.pending.add(pr);
    const by = `carried over from ${from}`.slice(0, 100);
    void (r.action === 'set' ? holds.hold(pr, by, r.reason ?? 'held before the lead changed') : holds.release(pr, by))
      .catch(() => false)
      .then((ok) => {
        this.pending.delete(pr);
        if (ok) { this.refused.delete(r.id); store.adopt(r.family, r.id, r.action, r.reason); }
        else this.refused.set(r.id, { again: this.now() + REFUSED_AGAIN_MS, hold: r.action === 'set' });
        this.d.audit({ event: 'merge-lead-carried', family: r.family, id: r.id, action: r.action, from, ok });
      });
  }

  /** Holds set or ended here since the last look, into the journal. */
  private shareHolds(store: GuardLatchStore, epoch?: number): void {
    const holds = this.d.holds();
    if (!holds) return;
    const now = new Map(holds.list().map((h) => [`pr-${h.pr}`, h.reason]));
    const shared = new Set(store.ownTransitions(QUEUE_HOLD_FAMILY).filter((t) => t.action === 'set').map((t) => t.latchId));
    const busy = (id: string) => this.pending.has(Number(id.slice(3)));
    for (const [id, reason] of now) if (!shared.has(id) && !busy(id)) store.adopt(QUEUE_HOLD_FAMILY, id, 'set', reason, epoch);
    for (const id of shared) if (!now.has(id) && !busy(id)) store.adopt(QUEUE_HOLD_FAMILY, id, 'clear', undefined, epoch);
    store.forgetEnded(QUEUE_HOLD_FAMILY, ENDED_HOLDS_KEPT);
  }

  /** `epoch`: a standby signs with the epoch it led under, so it never passes for the newest leader. */
  private writeView(store: GuardLatchStore, epoch?: number): void {
    const count = (families: string[]) => families.flatMap((f) => store.ownTransitions(f)).filter((t) => t.action === 'set').length;
    if (epoch === undefined && this.d.mustKnow) {
      const unsure = this.unknown() !== null || this.pending.size > 0 || [...this.refused.values()].some((x) => x.hold);
      if (unsure !== (this.saved.unsure ?? false)) { this.saved.unsure = unsure; this.save(); }
    }
    const text = viewText(count(STOP_FAMILIES), count([QUEUE_HOLD_FAMILY])) + (this.saved.unsure ? UNSURE : '');
    if (epoch === undefined && text === this.lastView && this.now() - this.lastViewAt < VIEW_EVERY_MS) return;
    store.setMarker(LEAD_VIEW_FAMILY, LEAD_VIEW_ID, true, text, epoch);
    this.lastView = text;
    this.lastViewAt = this.now();
  }

  verdict(): string | null {
    this.tick();
    if (!this.d.leading()) return null; // the watcher itself asks for the lead
    const why = this.unknown();
    if (why !== null && why !== this.lastSaid) this.d.audit({ event: 'merge-lead-state-unknown', why, holds: this.d.mustKnow });
    this.lastSaid = why ?? '';
    const t = this.saved.taken;
    if (this.d.mustKnow && t && (why !== null ? !t.told && this.now() - t.at >= TELL_AFTER_MS : t.told)) {
      if (why !== null) t.told = true; else delete t.told;
      this.save();
      this.d.tell?.(why);
    }
    if (why !== null && this.d.mustKnow) return why;
    const lost = [...this.refused].filter(([, x]) => x.hold).map(([id]) => id);
    if (lost.length > 0 && this.d.mustKnow) return `changes held on the machine that led before could not be held here: ${lost.join(', ')}`;
    return this.pending.size > 0 ? 'held changes of the machine that led before are being taken over' : null;
  }

  /** Why the earlier leader's state is not known, or null. The answer "known" is kept for the whole lead. */
  private unknown(): string | null {
    const t = this.saved.taken;
    if (!t || t.known) return null;
    if (!t.from) return 'this machine never saw another machine lead, so it does not know whether merging was stopped';
    const p = this.picture(t.from);
    if (!p) return `no readable record of ${t.from}, which led before`;
    // Its "no stops" would only mean that it knew of none: the next machine must not take that for an answer.
    if (p.unsure) return `${t.from}, which led before, did not know itself whether merging had been stopped`;
    if (p.problem) return `the record of ${t.from}, which led before, is incomplete: ${p.problem}`;
    const age = t.awakeAt - p.viewAt; // negative when the earlier leader is back and has written again
    if (!(age <= VIEW_MAX_AGE_MS)) return `the last known state of ${t.from} was already ${Math.round(age / 60_000)} minutes old when this machine took the lead`;
    if (p.rows.some((r) => r.family === QUEUE_HOLD_FAMILY && r.action === 'set') && !this.d.holds()) return `${t.from} held changes back, and this machine cannot hold any (queue controls are off)`;
    t.known = { viewAt: p.viewAt };
    this.save();
    return null;
  }

  accept(): void {
    if (!this.saved.taken || this.saved.taken.known) return;
    this.saved.taken.known = { accepted: true };
    this.save();
    this.d.audit({ event: 'merge-lead-state-accepted' });
  }

  status(): Record<string, unknown> {
    const t = this.saved.taken;
    if (!t) return { takenFrom: null };
    const known = t.known && 'viewAt' in t.known ? new Date(t.known.viewAt).toISOString() : null;
    return { takenFrom: t.from, takenAt: new Date(t.at).toISOString(), lastKnownAt: known, ...(t.known && 'accepted' in t.known ? { accepted: true } : {}) };
  }

  // ---- disk ----

  private get peersDir(): string { return path.join(this.d.stateDir, 'state', 'coherence-journal', 'peers'); }

  /** Every machine's current file and its archives, oldest first (quarantined files are not rows of record). */
  private files(): Array<{ machine: string; file: string; stamp: number }> {
    let names: string[];
    try { names = fs.readdirSync(this.peersDir); } catch { return []; } // @silent-fallback-ok: no journal = no picture, which a reserve treats as unknown
    return names.flatMap((n) => {
      const m = /^(.+)\.guard-latch(?:\.(\d+))?\.jsonl$/.exec(n);
      return m ? [{ machine: m[1], file: path.join(this.peersDir, n), stamp: m[2] ? Number(m[2]) : Infinity }] : [];
    }).sort((a, b) => (a.stamp < b.stamp ? -1 : a.stamp > b.stamp ? 1 : 0));
  }

  private machines(): string[] { return [...new Set(this.files().map((f) => f.machine))].filter((m) => m !== this.d.machineId); }

  /** Read again only when a file of that machine changed. */
  private picture(machine: string): LeadPicture | null {
    try {
      const files = this.files().filter((f) => f.machine === machine).map((f) => f.file);
      if (!files.length) return null;
      const sig = files.map((f) => { const s = fs.statSync(f); return `${f}:${s.size}:${s.mtimeMs}`; }).join('|');
      const hit = this.cache.get(machine);
      if (hit?.sig === sig) return hit.picture;
      const lines = files.flatMap((f) => fs.readFileSync(f, 'utf-8').split('\n').filter((l) => l.trim()));
      const picture = foldLeadPicture(machine, lines);
      this.cache.set(machine, { sig, picture });
      return picture;
    } catch { return null; } // @silent-fallback-ok: unreadable = no picture; unknown() names it
  }

  private get file(): string { return path.join(this.d.stateDir, 'state', 'local-verify', 'lead-handover.json'); }

  private load(): Saved {
    try {
      const o = JSON.parse(fs.readFileSync(this.file, 'utf-8')) as Saved;
      return o && typeof o === 'object' ? o : {};
    } catch { return {}; } // @silent-fallback-ok: a reserve without its note does not know who led and lands nothing
  }

  private save(): void {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(`${this.file}.tmp`, JSON.stringify(this.saved), { mode: 0o600 }); /* state-registry: local-verify-lead-handover */
      fs.renameSync(`${this.file}.tmp`, this.file);
    } catch (e) {
      this.d.audit({ event: 'merge-lead-note-not-saved', detail: e instanceof Error ? e.message : String(e) });
    }
  }
}
