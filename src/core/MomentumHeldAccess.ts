/**
 * Project Momentum S12b: the held-access inventory and the away-machine rule
 * (docs/specs/project-momentum-s12-states.md §0, "Held-access inventory", "An away machine", "Provenance").
 *
 * The inventory is what the judge is shown before it answers whether the owner really has to act: each pool
 * machine's browser-profile account listing (service names and masked identities only), the vault item names relevant
 * to the wait's service (never values), the capability registry and the "Access you already hold" listing. It is read
 * once per Chief of Staff pass (cached, 10-minute time-to-live), through readers the runtime injects, and fenced as
 * untrusted data in the prompt.
 *
 * An away machine: a pool machine whose listing cannot be read contributes its last-known listing, marked with its age,
 * as a lead. Its first failed read is persisted in a replicated `machine-away` record. For up to 6 hours after that the
 * inventory counts as incomplete for waits whose service that machine's last listing held (ownerConfirm is
 * couldnt-check, no new card). A machine whose last listing held nothing for the service does not hold the card. A
 * never-read machine starts its clock when it joined the pool and contributes no leads (it holds every service).
 *
 * Signal only: nothing here decides a card. The judge answers; the server floors and records.
 */
import crypto from 'node:crypto';
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';
import { isServiceName } from './ProjectMomentumRecords.js';

export type InventorySource = 'profile' | 'vault' | 'capability' | 'access';

/** One inventory item: a name only (a masked identity for a profile account), never a secret value. */
export interface InventoryItem { source: InventorySource; service: string; name: string; machineId?: string }

/** One pool machine's browser-profile account listing, as the sibling-machine read returned it. */
export interface MachineListing { machineId: string; ok: boolean; items: InventoryItem[]; joinedAt?: number | null; reason?: string }

export interface HeldAccessReaders {
  /** Every pool machine's listing (this one included), through the existing sibling-machine path. */
  profileListings: () => Promise<MachineListing[]>;
  /** Vault item names (never values). Null: unreadable. */
  vaultItemNames: () => Promise<InventoryItem[] | null>;
  /** The capability registry as items (service = capability). Null: unreadable. */
  capabilityRegistry: () => Promise<InventoryItem[] | null>;
  /** "Access you already hold". Null: unreadable. */
  accessHeld: () => Promise<InventoryItem[] | null>;
}

export interface InventoryMachine { machineId: string; ok: boolean; ageMs: number | null; lead: boolean; services: string[] | null; joinedAt: number | null }

export interface InventorySnapshot {
  at: number;
  items: InventoryItem[];
  machines: InventoryMachine[];
  /** Sources that could not be read this pass (vault, capability, access). */
  couldNotRead: string[];
}

/** s12 §0: one read per pass, cached for 10 minutes. */
export const INVENTORY_TTL_MS = 10 * 60_000;
export const INVENTORY_PROMPT_VERSION = 'momentum-wait-s12b-v1';
const MAX_ITEMS = 400;
const MAX_RELEVANT = 64;

/** A masked identity: an email keeps its first character and its domain; anything else keeps its first and last. */
export function maskIdentity(s: string): string {
  const t = String(s ?? '').replace(/[\r\n\u0000-\u001f]/g, ' ').trim().slice(0, 120);
  const at = t.indexOf('@');
  if (at > 0) return `${t[0]}***${t.slice(at)}`.slice(0, 120);
  return t.length <= 2 ? '**' : `${t[0]}***${t[t.length - 1]}`;
}

function cleanItem(i: InventoryItem): InventoryItem | null {
  if (!i || typeof i !== 'object' || !isServiceName(i.service)) return null;
  const source: InventorySource = i.source === 'profile' || i.source === 'vault' || i.source === 'capability' || i.source === 'access' ? i.source : 'access';
  // Every identity-like name is masked: a profile account, a held subscription's email, and any name carrying an '@'.
  // Other names (vault item names, capability names) pass with control characters and length bounded.
  const raw = String(i.name ?? '');
  const name = source === 'profile' || source === 'access' || raw.includes('@') ? maskIdentity(raw) : raw.replace(/[\r\n\u0000-\u001f]/g, ' ').trim().slice(0, 80);
  if (!name) return null;
  return { source, service: i.service, name, ...(i.machineId ? { machineId: String(i.machineId).slice(0, 64) } : {}) };
}

/** The item's stable name in provenance: `<source>:<service>:<name>` (never a read time). */
export function itemName(i: InventoryItem): string { return `${i.source}:${i.service}:${i.name}`.slice(0, 200); }

/**
 * The inventory reader. `snapshot()` reads every source at most once per time-to-live; a failed profile read keeps the
 * machine's last-known listing as an aged lead (machine-local memory: a new lease holder starts with none, so a machine
 * it never read contributes no leads, as for a never-read machine).
 */
export class HeldAccessInventory {
  private cached: InventorySnapshot | null = null;
  private inflight: Promise<InventorySnapshot> | null = null;
  private lastListing = new Map<string, { at: number; items: InventoryItem[] }>();
  constructor(private readonly readers: HeldAccessReaders, private readonly opts: { ttlMs?: number; now?: () => number } = {}) {}
  private now(): number { return this.opts.now ? this.opts.now() : Date.now(); }

  /** The last snapshot taken, if any (no read). */
  peek(): InventorySnapshot | null { return this.cached; }
  /** Drop the cache (a lease move: the new holder reads fresh). */
  invalidate(): void { this.cached = null; }

  async snapshot(): Promise<InventorySnapshot> {
    const now = this.now();
    if (this.cached && now - this.cached.at < (this.opts.ttlMs ?? INVENTORY_TTL_MS)) return this.cached;
    if (this.inflight) return this.inflight;
    this.inflight = this.read(now).finally(() => { this.inflight = null; });
    return this.inflight;
  }

  private async read(now: number): Promise<InventorySnapshot> {
    const items: InventoryItem[] = [];
    const machines: InventoryMachine[] = [];
    const couldNotRead: string[] = [];
    let listings: MachineListing[] = [];
    try { listings = await this.readers.profileListings(); } catch { listings = []; couldNotRead.push('profiles'); } // @silent-fallback-ok: an unreadable listing set is an incomplete inventory, never "nothing held"
    for (const l of listings) {
      if (!l || typeof l.machineId !== 'string') continue;
      const joinedAt = typeof l.joinedAt === 'number' && Number.isFinite(l.joinedAt) ? l.joinedAt : null;
      if (l.ok) {
        const own = (l.items ?? []).map(cleanItem).filter((x): x is InventoryItem => !!x).map((x) => ({ ...x, source: 'profile' as const, machineId: l.machineId }));
        this.lastListing.set(l.machineId, { at: now, items: own });
        items.push(...own);
        machines.push({ machineId: l.machineId, ok: true, ageMs: null, lead: false, services: [...new Set(own.map((x) => x.service))].sort(), joinedAt });
      } else {
        const last = this.lastListing.get(l.machineId);
        if (last) items.push(...last.items);
        machines.push({ machineId: l.machineId, ok: false, ageMs: last ? now - last.at : null, lead: !!last, services: last ? [...new Set(last.items.map((x) => x.service))].sort() : null, joinedAt });
      }
    }
    const extra = async (name: string, fn: () => Promise<InventoryItem[] | null>, source: InventorySource) => {
      let r: InventoryItem[] | null = null;
      try { r = await fn(); } catch { r = null; } // @silent-fallback-ok: recorded as couldNotRead; the inventory then reads incomplete
      if (r === null) { couldNotRead.push(name); return; }
      for (const i of r) { const c = cleanItem({ ...i, source }); if (c) items.push(c); }
    };
    await extra('vault', () => this.readers.vaultItemNames(), 'vault');
    await extra('capability', () => this.readers.capabilityRegistry(), 'capability');
    await extra('access', () => this.readers.accessHeld(), 'access');
    const seen = new Set<string>();
    const uniq = items.filter((i) => { const k = `${itemName(i)}\u0000${i.machineId ?? ''}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, MAX_ITEMS);
    this.cached = { at: now, items: uniq, machines: machines.sort((a, b) => a.machineId.localeCompare(b.machineId)), couldNotRead };
    return this.cached;
  }
}

/** The items relevant to a wait: those naming one of its services (all, capped, when it names none yet). */
export function relevantItems(snap: InventorySnapshot, services: ReadonlyArray<string>): InventoryItem[] {
  const want = new Set(services.filter(isServiceName).map((s) => s.toLowerCase()));
  const list = want.size ? snap.items.filter((i) => want.has(i.service.toLowerCase())) : snap.items;
  return [...list].sort((a, b) => itemName(a).localeCompare(itemName(b))).slice(0, MAX_RELEVANT);
}

/**
 * The per-wait digest (§0 Provenance): over whether each named item is present now, never read times. A changed digest
 * makes that wait's ownerConfirm stale.
 */
export function presenceDigest(names: ReadonlyArray<string>, snap: InventorySnapshot): string {
  const present = new Set(snap.items.map(itemName));
  const rows = [...new Set(names)].sort().map((n) => [n, present.has(n)]);
  return crypto.createHash('sha256').update(JSON.stringify(rows)).digest('hex');
}

/** The inventory as fenced prompt text (untrusted data: names only, a lead marked with its age). */
export function inventoryPromptLines(snap: InventorySnapshot, items: ReadonlyArray<InventoryItem>): string {
  const lines = items.map((i) => {
    const m = i.machineId ? snap.machines.find((x) => x.machineId === i.machineId) : undefined;
    const lead = m && !m.ok ? ` (last-known listing, ${m.ageMs === null ? 'age unknown' : `${Math.round(m.ageMs / 60_000)} min old`}; the machine is away)` : '';
    return `- ${i.source} ${i.service}: ${i.name}${i.machineId ? ` on ${i.machineId}` : ''}${lead}`;
  });
  const away = snap.machines.filter((m) => !m.ok).map((m) => m.machineId);
  if (away.length) lines.push(`- machines that could not be read this pass: ${away.join(', ')}`);
  if (snap.couldNotRead.length) lines.push(`- sources that could not be read: ${snap.couldNotRead.join(', ')}`);
  return lines.join('\n') || '- (nothing held for this service)';
}

// ── the away-machine rule (replicated `machine-away` records) ──────────────────────────────────────────────────────

const H = 3_600_000;
/** s12 Fixed limits: the away hold, tunable, clamped [1, 24 h]. */
export function clampAwayHoldMs(hours: unknown): number {
  const n = typeof hours === 'number' && Number.isFinite(hours) ? hours : 6;
  return Math.min(24, Math.max(1, n)) * H;
}

export interface AwayState {
  machineId: string;
  /** When its first failed read was recorded (this away episode). */
  firstFailedAt: number;
  /** When it joined the pool (a never-read machine's clock starts here). */
  joinedAt: number | null;
  /** The services its last listing held; null when it was never read (it then holds every service). */
  services: string[] | null;
  away: boolean;
  /** The one reassessment at the end of the hold was recorded. */
  reassessed: boolean;
}

/** Every machine's away state from the replicated `machine-away` records (server-written only); the newest episode stands. */
export function awayMachines(entries: ReadonlyArray<MomentumUnionEntry>): Map<string, AwayState> {
  const rows: Array<{ b: Record<string, unknown>; at: number; p: number; l: number }> = [];
  for (const e of entries) {
    const d = e.data as { recordType?: string; writerRole?: string; body?: Record<string, unknown>; hlc?: { physical?: number; logical?: number } };
    if (d.recordType !== 'machine-away' || d.writerRole !== 'server' || !d.body) continue;
    const b = d.body;
    if (typeof b.machineId !== 'string' || typeof b.firstFailedAt !== 'number' || typeof b.at !== 'number') continue;
    rows.push({ b, at: b.at, p: d.hlc?.physical ?? 0, l: d.hlc?.logical ?? 0 });
  }
  rows.sort((a, b) => a.at - b.at || a.p - b.p || a.l - b.l);
  const out = new Map<string, AwayState>();
  for (const { b } of rows) {
    const id = String(b.machineId);
    const cur = out.get(id);
    const ff = Number(b.firstFailedAt);
    const state = b.state === 'back' ? 'back' : b.state === 'reassessed' ? 'reassessed' : 'away';
    if (state === 'away') {
      if (cur && cur.away && cur.firstFailedAt === ff) continue;
      out.set(id, { machineId: id, firstFailedAt: ff, joinedAt: typeof b.joinedAt === 'number' ? b.joinedAt : null, services: Array.isArray(b.services) ? (b.services as string[]) : null, away: true, reassessed: false });
    } else if (state === 'reassessed') {
      if (cur && cur.firstFailedAt === ff) cur.reassessed = true;
    } else if (cur && cur.firstFailedAt === ff) {
      cur.away = false;
    }
  }
  return out;
}

/** When a machine's hold started: its first failed read, or (never read) the time it joined the pool. */
export function holdStart(a: AwayState): number { return a.services === null && a.joinedAt !== null ? Math.min(a.joinedAt, a.firstFailedAt) : a.firstFailedAt; }

/**
 * Does an away machine hold this service right now? Only machines whose last listing held the service (or that were
 * never read) hold it, and only inside the hold. `expired` names the away machines past their hold that hold it.
 */
export function awayHoldFor(service: string, away: ReadonlyMap<string, AwayState>, now: number, holdMs: number): { held: boolean; machines: string[]; expired: string[] } {
  const s = service.toLowerCase();
  const machines: string[] = []; const expired: string[] = [];
  for (const a of away.values()) {
    if (!a.away) continue;
    const holds = a.services === null || a.services.some((x) => x.toLowerCase() === s);
    if (!holds) continue;
    if (now - holdStart(a) < holdMs) machines.push(a.machineId); else expired.push(a.machineId);
  }
  return { held: machines.length > 0, machines: machines.sort(), expired: expired.sort() };
}

/**
 * The `machine-away` records one pass should write (lease holder only): a first failed read opens an away episode
 * (with the services of its last listing, or none for a never-read machine); a readable machine closes its episode; a
 * hold that ran out is marked reassessed exactly once (the caller then asks one look of each affected wait).
 */
export function planAwayWrites(snap: InventorySnapshot, away: ReadonlyMap<string, AwayState>, now: number, holdMs: number): Array<{ keyParts: string[]; body: Record<string, unknown>; reassess?: string }> {
  const out: Array<{ keyParts: string[]; body: Record<string, unknown>; reassess?: string }> = [];
  for (const m of snap.machines) {
    if (!/^[\w-]{1,64}$/.test(m.machineId)) continue;
    const cur = away.get(m.machineId);
    if (!m.ok) {
      if (!cur || !cur.away) {
        const body: Record<string, unknown> = { machineId: m.machineId, firstFailedAt: now, state: 'away', at: now, ...(m.joinedAt !== null ? { joinedAt: m.joinedAt } : {}), ...(m.services ? { services: m.services.slice(0, 64) } : {}) };
        out.push({ keyParts: ['away', m.machineId, String(now)], body });
      } else if (!cur.reassessed && now - holdStart(cur) >= holdMs) {
        out.push({ keyParts: ['away', m.machineId, String(cur.firstFailedAt), 'reassessed'], body: { machineId: m.machineId, firstFailedAt: cur.firstFailedAt, state: 'reassessed', at: now }, reassess: m.machineId });
      }
    } else if (cur && cur.away) {
      out.push({ keyParts: ['away', m.machineId, String(cur.firstFailedAt), 'back'], body: { machineId: m.machineId, firstFailedAt: cur.firstFailedAt, state: 'back', at: now } });
    }
  }
  return out;
}
