import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { computeFingerprint, isAcceptableIdentityKey } from '@sagemindai/threadline-core';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import type { AgentTrustManager } from './AgentTrustManager.js';

// This is a first-hop projection of local invite decisions. It never enters the
// pairing reader. Persist signed pages separately from the ordered decisions
// so a damaged key cache cannot erase a withdrawal.
type Mark = { fp: string; digest: string; at: number; withdrawn: boolean };
type Row = Mark & { key: string };
type Options = {
  stateDir: string;
  self: string;
  trust: AgentTrustManager | undefined;
  enabled: () => boolean | undefined;
  allowed: () => boolean;
  active: (id: string) => boolean;
  sign: (text: string) => string;
  verify: (id: string, text: string, signature: string) => boolean;
  now?: () => number;
};
export type Offer = { version: 1; eligible: true; nonce: string; time: number };
type Ticket = { offer: Offer; token: string; marks: Mark[]; signature: string };
export type Page = { token: string; offset: number; offer: Offer };
const hash = (key: string) => createHash('sha256').update(key).digest('hex');
const fresh = (now: number, then: number) => Number.isFinite(then) && Math.abs(now - then) <= 15_000;
const canonical = (from: string, to: string, offer: Offer, token: string, marks: Mark[]) =>
  JSON.stringify(['threadline-invite-pin/v1', from, to, offer, token, marks]);
const valid = (m: Mark) => /^[a-f0-9]{32}$/.test(m.fp) && /^[a-f0-9]{64}$/.test(m.digest)
  && Number.isSafeInteger(m.at) && m.at > 0 && typeof m.withdrawn === 'boolean';
const marksOf = (rows: Row[]): Mark[] => rows.map(({ fp, digest, withdrawn, at }) => ({ fp, digest, withdrawn, at }));
type View = { ticket: Ticket; keys: string[]; generation?: string };
// A later advert alone cannot erase a withdrawal if its page never arrives.
type Decision = Mark & { priorWithdrawal?: number };
type HistoryEntry = [string, Decision[], string?];
function matches(m: Pick<Mark, 'fp' | 'digest'>, key: unknown): key is string {
  if (typeof key !== 'string' || !/^[a-f0-9]{64}$/.test(key) || hash(key) !== m.digest) return false;
  const bytes = Buffer.from(key, 'hex');
  return computeFingerprint(bytes) === m.fp && isAcceptableIdentityKey(bytes);
}
const pageSize = 32;
// A standby signs this reserved token but never issues a page for it.
const unavailable = 'cannot-say';
const instances = new Map<string, InvitePins>();

export function invitePinsAt(dir: string) { return instances.get(dir); }

export class InvitePins {
  private readonly file: string;
  private readonly now: () => number;
  private readonly known = new Map<string, Decision[]>();
  private readonly decisions: string;
  private readonly generations = new Map<string, string>();
  private readonly usable = new Map<string, View>();
  private readonly issued = new Map<string, Ticket>();
  private readonly pending = new Map<string, Offer>();
  private damaged = false;
  private savedHistory = '[]';
  private dirty = false;
  private cacheDamaged = false;

  constructor(private readonly d: Options) {
    this.now = d.now ?? Date.now;
    this.file = path.join(d.stateDir, 'threadline', 'outbound-invite-marks.json');
    this.decisions = path.join(d.stateDir, 'threadline', 'outbound-invite-decisions.json');
    try {
      if (fs.existsSync(this.decisions)) {
        const saved = JSON.parse(fs.readFileSync(this.decisions, 'utf8')) as HistoryEntry[];
        this.savedHistory = JSON.stringify(saved);
        for (const [origin, marks, generation] of saved) {
          if (!origin || !marks.every(valid)) throw new Error('Invalid invite history');
          this.known.set(origin, marks);
          if (generation !== undefined) this.generations.set(origin, generation);
        }
      }
    } catch {
      // @silent-fallback-ok: report unreadable history and never trust an unanchored key.
      this.damaged = true;
    }
    try {
      if (fs.existsSync(this.file)) {
        const saved = JSON.parse(fs.readFileSync(this.file, 'utf8')) as {
          views: [string, View][];
          pending?: { base: string; history: [string, Decision[]][] };
        };
        // A failed decision write replaces the stale page with the pending
        // history. Never replay that backup over a later successful write.
        if (saved.pending?.base === hash(this.savedHistory)) {
          for (const [origin, marks] of saved.pending.history) {
            if (!origin || !marks.every(valid)) throw new Error('Invalid pending invite history');
            this.known.set(origin, marks);
          }
          this.dirty = true;
        }
        for (const [id, view] of saved.views) {
          if (view.generation !== this.generations.get(id)) continue;
          if (this.known.has(id) && this.authentic(id, view.ticket) && Array.isArray(view.keys)
            && view.ticket.marks.every((m, i) => m.withdrawn || matches(m, view.keys[i]))) this.usable.set(id, view);
          else this.cacheDamaged = true;
        }
      }
    } catch {
      // @silent-fallback-ok: independent history still enforces known withdrawals.
      this.cacheDamaged = true;
    }
    for (const id of this.usable.keys()) this.eligible(id);
    instances.set(d.stateDir, this);
  }

  private saveViews() {
    const pending = this.dirty ? { base: hash(this.savedHistory), history: [...this.known] } : undefined;
    this.cacheDamaged = !this.save(this.file, JSON.stringify({ views: [...this.usable], pending }));
  }

  private save(file: string, data: string) {
    try {
      SafeFsExecutor.atomicWriteFileSync(file, data, { mode: 0o600, operation: 'InvitePins.save' });
      return true;
    } catch {
      // @silent-fallback-ok: the caller tracks degraded durability and retries.
      return false;
    }
  }

  private invalidate(ids: string[]) {
    if (!ids.length) return;
    for (const id of ids) this.usable.delete(id);
    this.saveViews();
    if (!this.cacheDamaged) return;
    // The old page is still on disk. Only a newly authenticated page can
    // acquire this local generation. Keep the original signed marks intact.
    for (const id of ids) this.generations.set(id, randomUUID());
    this.dirty = true;
    this.saveHistory();
  }

  private authentic(id: string, t: Ticket) {
    return Array.isArray(t.marks) && t.marks.every(valid) && new Set(t.marks.map(m => m.fp)).size === t.marks.length
      && this.d.verify(id, canonical(id, this.d.self, t.offer, t.token, t.marks), t.signature);
  }

  private eligible(id: string): boolean {
    try {
      const enabled = this.d.enabled();
      if ((enabled === undefined || enabled === true) && this.d.allowed() && this.d.active(this.d.self)) {
        if (id !== this.d.self && this.d.active(id)) return true;
        this.pending.delete(id);
        this.issued.delete(id);
        if (this.usable.has(id)) this.invalidate([id]);
        return false; // Removed origin. Require catch-up if it rejoins.
      }
    } catch {
      // @silent-fallback-ok: unreadable policy cancels all offers and requires fresh pages.
    }
    this.pending.clear();
    this.issued.clear();
    this.invalidate([...this.usable.keys()]);
    return false;
  }

  private snapshot(): Row[] {
    if (!this.d.trust) return [];
    const rows: Row[] = [];
    const published = this.known.get(this.d.self) ?? [];
    for (const p of this.d.trust.listProfiles()) {
      if (!p.fingerprint || p.inheritedFromMachine || !p.peerIdentityPub) continue;
      const withdrawn = p.pairingState === 'verification-failed' || p.invitePausedReason !== undefined;
      const key = p.peerIdentityPub;
      const digest = hash(key);
      const previous = published.find(m => m.fp === p.fingerprint && m.digest === digest);
      // A words check can update an existing invitation, never originate one.
      if (p.pairingMethod === 'sas') {
        if (!previous) continue;
        if (p.pairingState === 'pending-verification' && !withdrawn) {
          if (p.verificationFailedAt !== undefined) {
            // Only a confirmation clears the failure. Starting again does not.
            rows.push({ ...previous, key: '', withdrawn: true, at: Math.max(previous.at, Date.parse(p.verificationFailedAt) || 0) });
          } else if (previous.withdrawn || matches(previous, key)) rows.push({ ...previous, key: previous.withdrawn ? '' : key });
          continue;
        }
      } else if (p.pairingMethod !== 'invite') continue;
      if (withdrawn && !previous) continue;
      if (!withdrawn && (p.pairingState !== 'mutual-verified' || p.source !== 'mutual-verified')) continue;
      let at = Date.parse(p.verifiedAt ?? '');
      if (p.pairingState === 'verification-failed') {
        // Older profiles lack an event time. Use updatedAt only on first publication.
        at = p.verificationFailedAt !== undefined ? Date.parse(p.verificationFailedAt)
          : previous?.withdrawn ? previous.at : Date.parse(p.updatedAt);
      } else if (withdrawn) {
        at = Date.parse(p.invitePausedAt ?? '');
      }
      const row = { fp: p.fingerprint, key, digest, withdrawn, at };
      if (!valid(row) || !key.startsWith(row.fp) || (!withdrawn && !matches(row, key))) continue;
      rows.push(row);
    }
    // A cleared or replaced local profile also withdraws the exact last publication.
    for (const mark of published) {
      if (!rows.some(r => r.fp === mark.fp)) {
        rows.push({ ...mark, at: mark.withdrawn ? mark.at : this.now(), withdrawn: true, key: '' });
      }
    }
    return rows.sort((a, b) => a.fp.localeCompare(b.fp));
  }

  private offer(): Offer { return { version: 1, eligible: true, nonce: randomUUID(), time: this.now() }; }

  begin(id: string) {
    if (!this.eligible(id)) return undefined;
    const offer = this.offer();
    this.pending.set(id, offer);
    return offer;
  }

  private accepts(id: string, offer?: Offer) {
    return this.eligible(id) && offer?.version === 1 && offer.eligible === true
      && typeof offer.nonce === 'string' && offer.nonce.length === 36 && fresh(this.now(), offer.time);
  }

  // Only called after the mesh dispatcher has verified the request envelope.
  advertise(id: string, offer?: Offer): Ticket | undefined {
    this.issued.delete(id);
    if (!offer || !this.accepts(id, offer)) return undefined;
    if (!this.d.trust) {
      const signature = this.d.sign(canonical(this.d.self, id, offer, unavailable, []));
      return { offer, token: unavailable, marks: [], signature };
    }
    const marks = marksOf(this.snapshot());
    if (!this.remember(this.d.self, marks)) return undefined;
    const saved = this.known.get(this.d.self) ?? [];
    // A changed key for a previously published fingerprint is a withdrawal.
    for (const [i, mark] of marks.entries()) {
      const decision = saved.find(m => m.fp === mark.fp);
      if (decision?.withdrawn) marks[i] = decision;
      else if (decision && decision.at > mark.at) return undefined;
    }
    const token = randomUUID();
    const signature = this.d.sign(canonical(this.d.self, id, offer, token, marks));
    const ticket = { offer, token, marks, signature };
    this.issued.set(id, ticket);
    return ticket;
  }

  serve(id: string, page: Page): string[] | undefined {
    const ticket = this.issued.get(id);
    if (!ticket || !this.accepts(id, page.offer) || page.offer.nonce === ticket.offer.nonce || !fresh(this.now(), ticket.offer.time)
      || ticket.token !== page.token || !Number.isSafeInteger(page.offset) || page.offset < 0) return undefined;
    const rows = this.snapshot();
    if (ticket.marks.some((m, i) => !m.withdrawn && (rows[i]?.fp !== m.fp || rows[i].withdrawn
      || rows[i].digest !== m.digest || rows[i].at !== m.at))) return undefined;
    return ticket.marks.slice(page.offset, page.offset + pageSize).map((m, i) => m.withdrawn ? '' : rows[page.offset + i].key);
  }

  private remember(id: string, marks: Mark[]) {
    const before = this.known.get(id) ?? [];
    const next = new Map(before.map(m => [m.fp, m]));
    for (const m of marks) {
      const old = next.get(m.fp);
      if (old && old.digest !== m.digest) {
        next.set(m.fp, { ...old, withdrawn: true, at: Number.MAX_SAFE_INTEGER });
        continue;
      }
      if (old && m.withdrawn && old.at > m.at) {
        next.set(m.fp, { ...old, withdrawn: true });
        continue;
      }
      if (old && (old.at > m.at || (old.withdrawn && old.at === m.at))) continue;
      const priorWithdrawal = old?.withdrawn ? old.at : old?.priorWithdrawal;
      next.set(m.fp, id !== this.d.self && !m.withdrawn && priorWithdrawal
        ? { ...m, priorWithdrawal } : m);
    }
    const rows = [...next.values()];
    if (JSON.stringify(rows) !== JSON.stringify(before)) {
      this.known.set(id, rows);
      this.dirty = true;
    }
    if (!this.saveHistory()) {
      // Apply negatives immediately. Keep other origins usable and preserve
      // the pending decisions across restart if the page store still works.
      this.usable.delete(id);
      this.saveViews();
      return false;
    }
    return true;
  }

  private saveHistory() {
    if (!this.dirty) return true;
    const history = JSON.stringify([...this.known].map(([id, marks]): HistoryEntry => {
      const generation = this.generations.get(id);
      return generation === undefined ? [id, marks] : [id, marks, generation];
    }));
    if (!this.save(this.decisions, history)) return false;
    this.savedHistory = history;
    this.dirty = false;
    return true;
  }

  async receive(id: string, offer: Offer, raw: unknown, pull: (page: Page) => Promise<unknown>) {
    const current = () => this.pending.get(id) === offer && this.accepts(id, offer);
    try {
      if (!current()) return;
      const ticket = raw as Ticket | undefined;
      if (!ticket || ticket.token === unavailable) {
        if (ticket && JSON.stringify(ticket.offer) === JSON.stringify(offer)
          && this.authentic(id, ticket) && !ticket.marks.length) return;
        // Only a signed standby answer can preserve the view without an advert.
        if (this.usable.has(id)) this.invalidate([id]);
        return;
      }
      if (JSON.stringify(ticket.offer) !== JSON.stringify(offer) || !this.authentic(id, ticket)) return;
      const { token, marks } = ticket;
      if (!marks.length && !this.known.has(id)) return;
      if (!this.remember(id, marks)) return;
      const cached = this.usable.get(id);
      if (!this.cacheDamaged && cached && JSON.stringify(cached.ticket.marks) === JSON.stringify(marks) && this.authentic(id, cached.ticket)) return;
      const keys: string[] = [];
      for (let offset = 0; offset < marks.length; offset += pageSize) {
        const part = marks.slice(offset, offset + pageSize);
        if (!current()) return;
        const values = part.every(m => m.withdrawn) ? part.map(() => '') : await pull({ token, offset, offer: this.offer() });
        if (!current() || !Array.isArray(values) || values.length !== part.length) return;
        for (const [i, m] of part.entries()) {
          if (!m.withdrawn && !matches(m, values[i])) return;
          keys.push(m.withdrawn ? '' : values[i]);
        }
      }
      if (current()) {
        this.usable.set(id, { ticket, keys, generation: this.generations.get(id) });
        this.saveViews();
      }
    } finally {
      if (this.pending.get(id) === offer) this.pending.delete(id);
    }
  }

  // Only negative decisions refuse a send. Missing evidence keeps normal routing.
  resolve(fp: string): Buffer | false | null {
    const local = this.d.trust?.getProfileByFingerprint(fp);
    const failed = local?.pairingState === 'verification-failed';
    // Only a key conflict takes an invite back to pending verification.
    if (local?.pairingMethod === 'invite' && (failed || local.pairingState === 'pending-verification')) return false;
    const retried = local?.pairingMethod === 'sas' && local.pairingState === 'pending-verification'
      && local.verificationFailedAt !== undefined ? Date.parse(local.verificationFailedAt) || Infinity : 0;
    const paused = local?.invitePausedReason !== undefined;
    const localKey = local?.peerIdentityPub;
    const confirmed = local?.pairingState === 'mutual-verified' && !!localKey
      && (local.pairingMethod === 'invite' || local.pairingMethod === 'sas');
    let digest = localKey ? hash(localKey) : undefined;
    let withdrawn = paused ? Date.parse(local?.invitePausedAt ?? '') : 0;
    if (paused && (!digest || !Number.isFinite(withdrawn) || withdrawn <= 0)) return false;
    let verified = 0;
    let key: string | undefined;
    for (const [id, marks] of this.known) {
      const mark = marks.find(m => m.fp === fp);
      if (!mark) continue;
      if (failed || (digest && digest !== mark.digest)) return false;
      digest = mark.digest;
      withdrawn = Math.max(withdrawn, retried);
      if (mark.withdrawn) withdrawn = Math.max(withdrawn, mark.at);
      else if (mark.priorWithdrawal !== undefined) {
        if (!Number.isSafeInteger(mark.priorWithdrawal) || mark.priorWithdrawal <= 0) return false;
        withdrawn = Math.max(withdrawn, mark.priorWithdrawal);
      }
      if (mark.withdrawn) continue;
      if (id === this.d.self) {
        // The profile still holds the key even while the words check is unfinished.
        if (local?.pairingMethod === 'sas' && !paused && this.d.active(id) && matches(mark, localKey)) {
          key = localKey;
          verified = Math.max(verified, mark.at);
        }
        continue;
      }
      if (!this.eligible(id)) continue;
      const view = this.usable.get(id);
      if (!view) continue;
      try {
        const i = view.ticket.marks.findIndex(m => m.fp === fp);
        const signed = view.ticket.marks[i];
        if (!signed || signed.withdrawn || signed.at !== mark.at || signed.digest !== digest) continue;
        if (this.authentic(id, view.ticket) && matches(mark, view.keys[i])) {
          key = view.keys[i];
          verified = Math.max(verified, mark.at);
        } else this.damaged = true;
      } catch {
        // @silent-fallback-ok: report the failed check without blocking other recipients.
        this.damaged = true;
      }
    }
    if (confirmed && !paused) {
      const at = Date.parse(local.verifiedAt ?? '');
      if (!withdrawn || (local.source === 'mutual-verified' && at > withdrawn
        && this.d.active(this.d.self) && matches({ fp, digest: hash(localKey) }, localKey))) {
        // The existing resolver supplies local invite keys only.
        if (local.pairingMethod === 'invite') return null;
        withdrawn = 0;
      }
    }
    if (withdrawn && verified <= withdrawn) return false;
    if (!key) return null;
    return Buffer.from(key, 'hex');
  }

  health() {
    try { return this.coverage(); }
    catch {
      // @silent-fallback-ok: never describe unreadable coverage as healthy.
      return { state: 'degraded', known: null, missing: null };
    }
  }

  private coverage() {
    const known = new Set<string>();
    const withdrawn = new Set<string>();
    for (const [origin, marks] of this.known) {
      if (origin !== this.d.self) for (const m of marks) (m.withdrawn ? withdrawn : known).add(m.fp);
    }
    const local = new Set(this.snapshot().filter(r => !r.withdrawn).map(r => r.fp));
    for (const fp of local) known.add(fp);
    let missing = 0;
    for (const fp of known) {
      const decision = this.resolve(fp);
      if (decision === false || (decision === null && !local.has(fp))) missing++;
      else withdrawn.delete(fp);
    }
    return { state: this.damaged || this.dirty || this.cacheDamaged || missing ? 'degraded' : known.size ? 'covered' : withdrawn.size ? 'withdrawn' : 'unknown', known: known.size, withdrawn: withdrawn.size, missing };
  }
}
