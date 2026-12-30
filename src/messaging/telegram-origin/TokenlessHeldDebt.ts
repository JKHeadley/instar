/**
 * standby-durable-forward-without-token §9 — "a reply is pending on machine X".
 *
 * While a machine that does not lead holds a reply, it is the only machine with
 * that reply, whether or not it has a bot token. So it sends the operation's metadata-only
 * evidence (envelope: destination, digests, authored time — never the text) to
 * every pool peer it can reach. Each peer records a DEBT entry. The entry stays
 * open until the origin machine reports how the hold ended, or the owner records
 * the machine as gone in the owner-signed team records. Nothing ages it out.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { HeldOperationRow, StoredOriginInput } from './StoreTypes.js';
import { sessionAuthored } from './types.js';

export type HeldOutcome = 'delivered' | 'retired' | 'expired' | 'outcome-unknown';
const OUTCOMES: ReadonlySet<string> = new Set<HeldOutcome>(['delivered', 'retired', 'expired', 'outcome-unknown']);
export interface TokenlessHoldNotice { rootOperationId: string; topicId: string | null; authoredAt: number }
export interface HeldDebtEntry extends TokenlessHoldNotice { originMachineId: string; recordedAt: number }
export interface HeldOutcomeReport { rootOperationId: string; outcome: HeldOutcome }

function readJson<T>(file: string, fallback: T): T {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) as T; } catch { return fallback; } // @silent-fallback-ok — a missing/corrupt debt file starts empty and is rebuilt by the next notices
}
function writeJsonAtomic(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value));
  fs.renameSync(tmp, file);
}
const ID = /^[A-Za-z0-9~-]{1,128}$/;

export function sanitizeHoldNotice(raw: unknown): TokenlessHoldNotice | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r.rootOperationId !== 'string' || !ID.test(r.rootOperationId) || typeof r.authoredAt !== 'number' || !Number.isFinite(r.authoredAt)) return null;
  const topicId = typeof r.topicId === 'string' && r.topicId.length <= 32 ? r.topicId : null;
  return { rootOperationId: r.rootOperationId, topicId, authoredAt: r.authoredAt };
}
export function sanitizeOutcomes(raw: unknown): HeldOutcomeReport[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 100).flatMap(o => {
    const r = o as Record<string, unknown>;
    return typeof r?.rootOperationId === 'string' && ID.test(r.rootOperationId) && typeof r.outcome === 'string' && OUTCOMES.has(r.outcome)
      ? [{ rootOperationId: r.rootOperationId, outcome: r.outcome as HeldOutcome }] : [];
  });
}

/** Close (delete) every entry whose machine is gone, reporting each once: the deletion is the
 * brake, so a later pass finds nothing left to report (§9). Mutates `all`; returns the count. */
export function closeGoneEntries(all: Record<string, HeldDebtEntry>, isGone: (machineId: string) => boolean, onLoss?: (entry: HeldDebtEntry) => void): number {
  let n = 0;
  for (const [key, e] of Object.entries(all)) if (isGone(e.originMachineId)) { onLoss?.(e); delete all[key]; n++; }
  return n;
}

/** Peer side: open debt entries for other machines' token-less holds. */
export class PeerHeldDebtStore {
  private readonly file: string;
  constructor(stateDir: string, private readonly now: () => number = Date.now) {
    this.file = path.join(stateDir, 'state', 'tokenless-held-debt.json');
  }
  private load(): Record<string, HeldDebtEntry> { return readJson<Record<string, HeldDebtEntry>>(this.file, {}); }
  add(originMachineId: string, notice: TokenlessHoldNotice): void {
    const all = this.load();
    const key = `${originMachineId}:${notice.rootOperationId}`;
    if (all[key]) return;
    all[key] = { ...notice, originMachineId, recordedAt: this.now() };
    writeJsonAtomic(this.file, all);
  }
  /** Only the origin machine itself may close its entries. Returns the ids closed. */
  close(sender: string, outcomes: readonly HeldOutcomeReport[]): string[] {
    const all = this.load();
    const closed: string[] = [];
    for (const o of outcomes) {
      const key = `${sender}:${o.rootOperationId}`;
      if (all[key]) { delete all[key]; closed.push(o.rootOperationId); }
    }
    if (closed.length) writeJsonAtomic(this.file, all);
    return closed;
  }
  /** Close every entry of a machine the owner recorded as gone: each one is a real loss. */
  closeGone(isGone: (machineId: string) => boolean, onLoss?: (entry: HeldDebtEntry) => void): number {
    const all = this.load();
    const n = closeGoneEntries(all, isGone, onLoss);
    if (n) writeJsonAtomic(this.file, all);
    return n;
  }
  /** Entries past the hold deadline, collapsed per origin machine (count + oldest). */
  overdue(deadlineMs: number): Array<{ originMachineId: string; count: number; oldestAuthoredAt: number; topicIds: string[]; lastToldAt: number; label: string }> {
    const cutoff = this.now() - deadlineMs;
    const by = new Map<string, { count: number; oldest: number; told: number; topics: Set<string> }>();
    for (const e of Object.values(this.load())) {
      if (e.authoredAt > cutoff) continue;
      const g = by.get(e.originMachineId) ?? { count: 0, oldest: e.authoredAt, told: 0, topics: new Set<string>() };
      g.count++; g.oldest = Math.min(g.oldest, e.authoredAt); g.told = Math.max(g.told, e.recordedAt); if (e.topicId) g.topics.add(e.topicId); by.set(e.originMachineId, g);
    }
    return [...by.entries()].map(([originMachineId, g]) => ({ originMachineId, count: g.count, oldestAuthoredAt: g.oldest, topicIds: [...g.topics], lastToldAt: g.told,
      label: `pending on ${originMachineId}, outcome unknown` }));
  }
}

/** Standby side: which peers were told about which holds, and outcomes still to report. */
export class StandbyHeldDebtLedger {
  private readonly file: string;
  constructor(stateDir: string) { this.file = path.join(stateDir, 'state', 'tokenless-held-debt-notified.json'); }
  private load(): { notified: Record<string, string[]>; outcomes: Record<string, HeldOutcome> } {
    return readJson(this.file, { notified: {}, outcomes: {} });
  }
  notified(rootOperationId: string, peers: readonly string[]): void {
    if (!peers.length) return;
    const d = this.load();
    d.notified[rootOperationId] = [...new Set([...(d.notified[rootOperationId] ?? []), ...peers])];
    writeJsonAtomic(this.file, d);
  }
  /** Was `peer` told about this hold? */
  told(rootOperationId: string, peer: string): boolean { return this.load().notified[rootOperationId]?.includes(peer) === true; }
  /** Holds that were told and have no outcome yet. */
  openRoots(): string[] { const d = this.load(); return Object.keys(d.notified).filter(root => !d.outcomes[root]); }
  resolved(rootOperationId: string, outcome: HeldOutcome): void {
    const d = this.load();
    if (!d.notified[rootOperationId]) return;
    d.outcomes[rootOperationId] = outcome;
    writeJsonAtomic(this.file, d);
  }
  /** Outcomes still owed to `peer`. */
  owed(peer: string): HeldOutcomeReport[] {
    const d = this.load();
    return Object.entries(d.outcomes).filter(([root]) => d.notified[root]?.includes(peer)).map(([rootOperationId, outcome]) => ({ rootOperationId, outcome }));
  }
  /** `peer` acknowledged these: forget them for that peer, and drop fully reported roots. */
  acked(peer: string, roots: readonly string[]): void {
    if (!roots.length) return;
    const d = this.load();
    for (const r of roots) {
      d.notified[r] = (d.notified[r] ?? []).filter(p => p !== peer);
      if (!d.notified[r].length) { delete d.notified[r]; delete d.outcomes[r]; }
    }
    writeJsonAtomic(this.file, d);
  }
  peersOwed(): string[] {
    const d = this.load();
    return [...new Set(Object.keys(d.outcomes).flatMap(r => d.notified[r] ?? []))];
  }
}

/** On a machine that does not lead: tells each peer once about every reply held here, also a peer that could not be
 * reached at first, and reports a reply that is no longer held as ended. Never the text. */
export class HeldReporter {
  constructor(private readonly d: {
    ledger: StandbyHeldDebtLedger;
    peers: () => string[];
    record: (operationId: string) => Promise<StoredOriginInput | undefined>;
    send: (machineId: string, command: Record<string, unknown>) => Promise<{ ok: boolean; result?: unknown }>;
  }) {}
  private running = false;
  async sync(rows: readonly HeldOperationRow[], complete: boolean): Promise<void> {
    if (this.running) return; // the next refresh reads everything again
    this.running = true;
    try {
      const held = new Set(rows.map(row => chainRoot(row.operationId)));
      if (complete) for (const root of this.d.ledger.openRoots()) if (!held.has(root)) this.d.ledger.resolved(root, 'outcome-unknown');
      for (const row of rows) {
        // Only an answer of a session: nobody waits for a notice of the server or a message of a job.
        if (!sessionAuthored({ producerKind: row.producerKind ?? '', sessionId: row.sessionId })) continue;
        const rootOperationId = chainRoot(row.operationId);
        const peers = this.d.peers().filter(peer => !this.d.ledger.told(rootOperationId, peer));
        const record = peers.length ? await this.d.record(row.operationId) : undefined;
        if (!record) continue;
        const command = { action: 'evidence', record, tokenlessHold: { rootOperationId, topicId: row.destination.topicId, authoredAt: row.firstPreparedAt ?? row.preparedAt } };
        const told = await Promise.all(peers.map(async peer => {
          const r = await this.d.send(peer, command).catch(() => null);
          return r?.ok && (r.result as { ok?: boolean } | undefined)?.ok ? peer : null;
        }));
        this.d.ledger.notified(rootOperationId, told.filter((peer): peer is string => peer !== null));
      }
    } catch { /* @silent-fallback-ok — asked again on the next refresh */ } finally { this.running = false; }
    await this.flush();
  }
  /** Send the outcomes still owed; a peer that does not answer is asked again next time. */
  async flush(): Promise<void> {
    await Promise.all(this.d.ledger.peersOwed().map(async peer => {
      const outcomes = this.d.ledger.owed(peer);
      const r = await this.d.send(peer, { action: 'capabilities', forwardContext: { outcomes } }).catch(() => null);
      const ack = (r?.result as { outcomesAck?: unknown } | undefined)?.outcomesAck;
      if (Array.isArray(ack)) this.d.ledger.acked(peer, ack.filter((x): x is string => typeof x === 'string'));
    }));
  }
}

/** What the leading machine says about replies that wait on a machine it cannot see (one line per machine and outage). */
export const HELD_ELSEWHERE_AFTER_MS = 15 * 60_000;
export function heldElsewhereKey(machineId: string): string { return `telegram-origin-held-elsewhere:${machineId}`; }
/** Which machines to name now, and whose line to close. A machine is named when the pool lists it as offline and
 * nothing was heard from it for 15 minutes; one that is not listed is unknown, not gone. A server that has just started
 * has heard from nobody yet, so the 15 minutes run from its start (`since`). Its line closes when it is online again or
 * nothing waits there any more; only the machine that leads says one. `said` is the brake: one line until it closes. */
export function heldElsewhere(groups: ReturnType<PeerHeldDebtStore['overdue']>, machines: ReadonlyArray<{ machineId: string; online: boolean; routerReceivedAt?: string }>, said: Set<string>, now: number, since: number, leads: boolean): { say: typeof groups; close: string[] } {
  const by = new Map(machines.map(m => [m.machineId, m]));
  const say = groups.filter(g => {
    const m = by.get(g.originMachineId);
    return leads && !!m && !m.online && !said.has(m.machineId) && now - Math.max(g.lastToldAt, Date.parse(m.routerReceivedAt ?? '') || since) >= HELD_ELSEWHERE_AFTER_MS;
  });
  const waiting = new Set(groups.map(g => g.originMachineId));
  const close = machines.filter(m => m.online || !waiting.has(m.machineId)).map(m => m.machineId);
  for (const g of say) said.add(g.originMachineId);
  for (const id of close) said.delete(id);
  return { say, close };
}
/** The machines whose line went out, kept across a restart: a line that was sent, or closed by the owner, is not said
 * again in the same outage. A machine is written down only after its line went out, so a crash before that loses nothing. */
export class SaidMachines extends Set<string> {
  private readonly file: string;
  constructor(stateDir: string) {
    super();
    this.file = path.join(stateDir, 'state', 'held-elsewhere-said.json');
    for (const id of this.kept()) this.add(id);
  }
  private kept(): string[] { const d = readJson<unknown>(this.file, []); return Array.isArray(d) ? d.filter((x): x is string => typeof x === 'string') : []; }
  keep(machineId: string): void { writeJsonAtomic(this.file, [...new Set([...this.kept(), machineId])]); }
  override delete(machineId: string): boolean {
    const was = super.delete(machineId), kept = this.kept();
    if (kept.includes(machineId)) writeJsonAtomic(this.file, kept.filter(id => id !== machineId));
    return was;
  }
}
export function heldElsewhereItem(group: ReturnType<PeerHeldDebtStore['overdue']>[number], machine: string, topicRef: (id: number) => string): { id: string; conditionKey: string; category: string; priority: 'HIGH'; title: string; summary: string; sourceContext: string; outage: true } {
  const key = heldElsewhereKey(group.originMachineId);
  const where = [...group.topicIds].sort().map(t => topicRef(Number(t))).join(', ');
  // No count and no time: a changed text would be sent again.
  return { id: key, conditionKey: key, category: 'telegram-origin', priority: 'HIGH',
    title: `${machine} does not respond, and answers for you wait there`,
    summary: `They were written${where ? ` in ${where}` : ''}, but ${machine} could not send them. If it is back in time, they come by themselves. If you need one now, ask again.`,
    sourceContext: 'telegram-origin-held-elsewhere', outage: true };
}
/** Raise that line. One that the limit on notices held back, or that failed, is raised again at the next look. */
export async function tellHeldElsewhere(telegram: { createAttentionItem(item: ReturnType<typeof heldElsewhereItem>, routing: { hubOnly: true }): Promise<unknown>; attentionDelivery(id: string): string },
  group: ReturnType<PeerHeldDebtStore['overdue']>[number], machine: string, topicRef: (id: number) => string, said: SaidMachines): Promise<void> {
  const item = heldElsewhereItem(group, machine, topicRef);
  try {
    await telegram.createAttentionItem(item, { hubOnly: true });
    if (telegram.attentionDelivery(item.id) === 'pending') said.delete(group.originMachineId);
    else said.keep(group.originMachineId);
  } catch { said.delete(group.originMachineId); } // @silent-fallback-ok — tried again in a minute
}

/** The root of a supersede chain (`<root>~r<hop>-<plan8>` → `<root>`). */
export function chainRoot(operationId: string): string {
  const m = /^(.*)~r\d+-[0-9a-f]{8}$/.exec(operationId);
  return m ? m[1] : operationId;
}

// ── Process-wide wiring (set by the server; read by the status route) ─────────
let peerStore: PeerHeldDebtStore | null = null;
let goneCheck: ((machineId: string) => boolean) | null = null;
let lossReporter: ((entry: HeldDebtEntry) => void) | null = null;
export function setPeerHeldDebtStore(store: PeerHeldDebtStore | null): void { peerStore = store; }
/** The owner-signed gone record (TeamAccessLog.isGone), and who is told of each real loss. */
export function setHeldDebtGoneCheck(check: ((machineId: string) => boolean) | null, onLoss?: (entry: HeldDebtEntry) => void): void {
  goneCheck = check; lossReporter = onLoss ?? null;
}
export function peerHeldDebtStore(): PeerHeldDebtStore | null { return peerStore; }
/** `peerHeldDebt` for GET /telegram/origins/status: gone machines first close as losses. */
export function peerHeldDebtSummary(deadlineMs: number): ReturnType<PeerHeldDebtStore['overdue']> {
  if (!peerStore) return [];
  if (goneCheck) { try { peerStore.closeGone(goneCheck, lossReporter ?? undefined); } catch { /* @silent-fallback-ok — the list still answers; closure retries on the next read */ } }
  return peerStore.overdue(deadlineMs);
}
