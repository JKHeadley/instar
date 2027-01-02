/**
 * orderWiring — joins the order pieces to the server (docs/specs/orders-come-back.md).
 *
 * Pure builders over injected functions, so the routes, the timer and the tests
 * share one construction path:
 *  - `locateFromPoolListing`: which machine and session serve a conversation,
 *    read from the pool session listing (`GET /sessions?scope=pool`).
 *  - `buildPeerOrderReader`: the fan-out read of every peer's orders
 *    (`GET /orders?scope=local`), bounded and cached for 60 s.
 *  - `buildOrderRuntime`: store, service, sent ledger, pass and ticker.
 */
import { OrderStore } from './OrderStore.js';
import { OrderService, type OrderServiceDeps, type OrderWritePayload, type ForwardOutcome } from './OrderService.js';
import { SentLedger } from './SentLedger.js';
import { FollowThroughPass, type FollowThroughDeps, type PoolOrderCopy, type SessionLocation } from './FollowThroughPass.js';
import { FollowThroughTicker, resolveFollowThroughIntervalMs } from './FollowThroughTicker.js';
import { normalizeConversationKey, validatePeerBlock, type OrderBlock } from './orderModel.js';

export { normalizeConversationKey };
import type { CommitmentTracker } from '../monitoring/CommitmentTracker.js';

/**
 * Find the running session for a conversation in a pool session listing.
 * `unknown` when no row matched and some machine could not be read: the
 * conversation may be running there, so nothing is started.
 */
/**
 * Find the live session serving a conversation in the pool session listing.
 *
 * `none` is answered only when every machine that matters was read. A machine
 * that did not answer (fan-out failure, asleep, no address, or a registered
 * machine not shown online) makes the answer `unknown` when it matters: when
 * `matters` names the conversation's owner, only that machine counts; when no
 * owner is known (`matters` undefined), every unread machine counts, because
 * then the fully read listing is the only guard against a second session.
 */
export function locateFromPoolListing(listing: unknown, conversationKey: string, matters?: string[]): SessionLocation {
  if (!listing || typeof listing !== 'object') return { state: 'unknown', reason: 'the session list could not be read' };
  const o = listing as { sessions?: unknown; pool?: { failed?: unknown; asleepOrUnreachable?: unknown; machines?: unknown; selfMachineId?: unknown } };
  const rows = (Array.isArray(o.sessions) ? o.sessions : Array.isArray(listing) ? listing : []) as Array<Record<string, unknown>>;
  const want = normalizeConversationKey(conversationKey);
  const row = rows.find((r) => r && typeof r.conversationRef === 'string'
    && normalizeConversationKey(r.conversationRef) === want
    && (r.status === undefined || r.status === 'running' || r.status === 'starting')
    && typeof r.tmuxSession === 'string' && r.tmuxSession);
  if (row) {
    const machineId = row.remote === true && typeof row.machineId === 'string' ? row.machineId : 'local';
    return { state: 'live', session: String(row.tmuxSession), machineId };
  }
  const unread = new Set<string>();
  const idOf = (x: unknown): string | null => {
    const id = x && typeof x === 'object' ? (x as { machineId?: unknown }).machineId : undefined;
    return typeof id === 'string' && id ? id : null;
  };
  for (const list of [o.pool?.failed, o.pool?.asleepOrUnreachable]) {
    if (Array.isArray(list)) for (const f of list) unread.add(idOf(f) ?? '?');
  }
  if (Array.isArray(o.pool?.machines)) {
    for (const m of o.pool!.machines as Array<Record<string, unknown>>) {
      const id = idOf(m);
      if (!id || m.isSelf === true) continue;
      const es = m.emptyState as { kind?: unknown } | undefined;
      // A machine with sessions listed was read; an empty one must be shown online.
      if ((typeof m.sessionCount !== 'number' || m.sessionCount === 0) && es && es.kind !== 'online') unread.add(id);
    }
  }
  const blocking = matters ? [...unread].filter((id) => matters.includes(id)) : [...unread];
  if (blocking.length) return { state: 'unknown', reason: `${blocking.join(', ')} could not be read` };
  return { state: 'none' };
}

export interface PeerOrderReaderDeps {
  peers: () => Array<{ machineId: string; url: string }>;
  /** GET a path on a peer with the agent's bearer; null on a transport failure. */
  fetchPeer: (peer: { machineId: string; url: string }, path: string) => Promise<{ status: number; json(): Promise<unknown> } | null>;
  now?: () => number;
  cacheMs?: number;
  maxPeers?: number;
}

/** Order copies taken from one peer. Real lists stay far below this; it only bounds a broken peer. */
const MAX_PEER_ORDERS = 20_000;

/**
 * Fan-out read, page by page. A 404 (an older peer without the route) or a 503 (the feature
 * off there) counts as holding no orders. A starting peer or other failure counts as
 * unreadable so the digest's coverage line says so.
 */
export function buildPeerOrderReader(d: PeerOrderReaderDeps): (opts: { ref?: string; fresh?: boolean }) => Promise<{ copies: PoolOrderCopy[]; unreadable: string[] }> {
  const cacheMs = d.cacheMs ?? 60_000;
  const cache = new Map<string, { at: number; value: { copies: PoolOrderCopy[]; unreadable: string[] } }>();
  const now = d.now ?? Date.now;
  return async (opts) => {
    const key = opts.ref ?? '';
    const hit = cache.get(key);
    if (!opts.fresh && hit && now() - hit.at < cacheMs) return hit.value;
    const peers = d.peers().slice(0, d.maxPeers ?? 16);
    const copies: PoolOrderCopy[] = [];
    const unreadable: string[] = [];
    await Promise.all(peers.map(async (p) => {
      try {
        const ref = opts.ref ? `&ref=${encodeURIComponent(opts.ref)}` : '';
        let skipped = 0;
        let seen = 0;
        let after = '';
        for (;;) {
          const r = await d.fetchPeer(p, `/orders?scope=local&after=${encodeURIComponent(after)}${ref}`);
          if (!r) { unreadable.push(p.machineId); return; }
          if (after === '' && r.status === 404) return;
          if (after === '' && r.status === 503) {
            // Older disabled routes can also send an empty response.
            const problem = await r.json().catch(() => null) as { error?: unknown } | null; // @silent-fallback-ok — only an explicit startup reply changes legacy 503 handling
            if (problem?.error === 'starting') unreadable.push(p.machineId);
            return;
          }
          if (r.status !== 200) { unreadable.push(p.machineId); return; }
          const body = await r.json() as { schemaVersion?: unknown; orders?: unknown; more?: unknown };
          if (body.schemaVersion !== 1 || !Array.isArray(body.orders)) { unreadable.push(p.machineId); return; }
          const last = after;
          for (const b of body.orders.slice(0, MAX_PEER_ORDERS - seen)) {
            // SEC-203: a peer's copy gets the same shape checks as a locally built block; a malformed one is skipped.
            const checked = validatePeerBlock(b, now());
            if (!checked.ok) { skipped++; continue; }
            copies.push({ block: checked.value, machineId: p.machineId, local: false });
            if (checked.value.orderId > after) after = checked.value.orderId;
          }
          seen += body.orders.length;
          // A page that does not lead on, or more than we take: the rest is missing, and the coverage line says so.
          if (seen > MAX_PEER_ORDERS || (body.more === true && (after === last || seen === MAX_PEER_ORDERS))) {
            unreadable.push(p.machineId);
            console.warn(`[orders] the list of ${p.machineId} was not read to its end (${seen} order copies)`);
            break;
          }
          if (body.more !== true) break; // the last page, or an older peer that sent everything at once
        }
        // A skipped copy is named in the coverage line like any other unreadable data, never silently lost.
        if (skipped > 0) {
          if (!unreadable.includes(p.machineId)) unreadable.push(p.machineId);
          console.warn(`[orders] ${skipped} order copy(ies) from ${p.machineId} failed the shape checks and were skipped`);
        }
      } catch {
        // @silent-fallback-ok — named in the coverage line, never treated as "no orders"
        unreadable.push(p.machineId);
      }
    }));
    const value = { copies, unreadable: unreadable.sort() };
    cache.set(key, { at: now(), value });
    return value;
  };
}

/**
 * Fan-out read of the other machines' sent ledgers, so a new lease holder sees
 * what the previous holder already sent (spec: "Record of sending"). A peer that
 * cannot be read contributes nothing: at worst one day's list repeats, bounded
 * by the attempt cap.
 */
export function buildPeerLedgerReader(d: PeerOrderReaderDeps): () => Promise<unknown[]> {
  const cacheMs = d.cacheMs ?? 60_000;
  const now = d.now ?? Date.now;
  let cache: { at: number; rows: unknown[] } | null = null;
  return async () => {
    if (cache && now() - cache.at < cacheMs) return cache.rows;
    // Peer rows are untrusted data: SentLedger.absorb validates each one before using it.
    const rows: unknown[] = [];
    await Promise.all(d.peers().slice(0, d.maxPeers ?? 16).map(async (p) => {
      try {
        const r = await d.fetchPeer(p, '/follow-through/sent?scope=local');
        if (!r || r.status !== 200) return;
        const body = await r.json() as { schemaVersion?: unknown; rows?: unknown };
        if (body.schemaVersion !== 1 || !Array.isArray(body.rows)) return;
        for (const row of body.rows.slice(0, 5000)) rows.push(row);
      } catch { /* @silent-fallback-ok — an unread ledger can at most repeat one notice per key, capped */ }
    }));
    cache = { at: now(), rows };
    return rows;
  };
}

export interface OrderRuntimeDeps {
  tracker: CommitmentTracker;
  stateDir: string;
  selfMachineId: () => string;
  holdsLease: () => boolean;
  leaseHolder: () => string | null;
  conversationKnown: (key: string) => boolean;
  observe?: OrderServiceDeps['observe'];
  readPeers?: OrderServiceDeps['readPeers'];
  readPeerLedgers?: () => Promise<unknown[]>;
  forward?: (machineId: string, payload: OrderWritePayload) => Promise<ForwardOutcome>;
  locateSession: FollowThroughDeps['locateSession'];
  send: FollowThroughDeps['send'];
  startConversation?: FollowThroughDeps['startConversation'];
  startBlocked?: FollowThroughDeps['startBlocked'];
  chiefOfStaffKey?: () => string | null;
  enabled: () => boolean;
  digestHour: () => number;
  timeZone?: () => string | undefined;
  intervalMs?: unknown;
  redact?: (t: string) => string;
  now?: () => number;
  onFailureStreak?: (streak: number, error: string) => void;
}

export interface OrderRuntime {
  store: OrderStore;
  service: OrderService;
  ledger: SentLedger;
  pass: FollowThroughPass;
  ticker: FollowThroughTicker;
  /** The live `followThrough.enabled` switch. */
  enabled: () => boolean;
}

export function buildOrderRuntime(d: OrderRuntimeDeps): OrderRuntime {
  const now = d.now ?? Date.now;
  const store = new OrderStore(d.tracker);
  let ticker: FollowThroughTicker | null = null;
  const service = new OrderService({
    store,
    selfMachineId: d.selfMachineId,
    leaseHolder: d.leaseHolder,
    forward: d.forward,
    readPeers: d.readPeers,
    observe: d.observe,
    conversationKnown: d.conversationKnown,
    triggerPass: () => ticker?.requestSoon(),
    redact: d.redact,
    now,
  });
  const ledger = new SentLedger(d.stateDir, now);
  const pass = new FollowThroughPass({
    now,
    holdsLease: d.holdsLease,
    selfMachineId: d.selfMachineId,
    store,
    ledger,
    stateDir: d.stateDir,
    cacheHistory: rows => service.cacheHistory(() => rows),
    historyLine: (key, kind, session) => service.historyLine(key, kind, session),
    readOrders: async () => {
      const local: PoolOrderCopy[] = store.listLocal().map((l) => ({ block: l.block, machineId: d.selfMachineId(), local: true }));
      const peers = d.readPeers ? await d.readPeers({}) : { copies: [], unreadable: [] };
      return { copies: [...local, ...peers.copies], unreadable: peers.unreadable };
    },
    readPeerLedgers: d.readPeerLedgers,
    locateSession: d.locateSession,
    send: d.send,
    startConversation: d.startConversation,
    startBlocked: d.startBlocked,
    markAdoptedOnPeer: d.forward
      ? async (machineId, orderId) => {
          const out = await d.forward!(machineId, { op: 'adopt-mark', orderId, hop: 1, origin: d.selfMachineId(), adoptedBy: d.selfMachineId() });
          if (out.kind !== 'applied' || out.block.orderId !== orderId) return false;
          // A peer with no remaining row acknowledges just the id.
          if (Object.keys(out.block).length === 1) return true;
          const checked = validatePeerBlock(out.block, now());
          return checked.ok ? checked.value : false;
        }
      : undefined,
    chiefOfStaffKey: d.chiefOfStaffKey,
    get digestHour() { return d.digestHour(); },
    get timeZone() { return d.timeZone?.(); },
  } as FollowThroughDeps);
  ticker = new FollowThroughTicker({
    pass,
    intervalMs: resolveFollowThroughIntervalMs(d.intervalMs),
    skipReason: () => (d.enabled() ? null : 'feature-off'),
    now,
    onFailureStreak: d.onFailureStreak,
  });
  return { store, service, ledger, pass, ticker, enabled: d.enabled };
}
