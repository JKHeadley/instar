/**
 * Cross-machine Antigravity state for placement (antigravity-ai-pro-lane §6.4; round-6 D3,
 * D6): "the freshest reading of the account, whichever of the agent's machines measured
 * it", plus each machine's own walls and outstanding reservations on the same account.
 *
 * The same Google account can be signed in on several machines. There is no lock and no
 * shared store: every machine publishes its OWN view of each Antigravity account on
 * GET /subscription-pool/antigravity/quota (reading, active wall {until, setAt}, outstanding
 * reservations per model group, whether it holds the account's browser profile). This
 * cache asks every online peer for that view every 10 minutes and hands it to the
 * admission gate (`peerStates`), which takes the later wall and subtracts the peers'
 * reservations. Peers are matched by framework + email, never by row id (row ids are
 * per machine). A peer running a release without that route answers 404: its plain
 * `/subscription-pool` is read instead, for readings only.
 *
 * Signal only: a dark, slow or refusing peer is skipped and its last good state is kept
 * (age decides its weight; the gate uses a peer's reservations only from a pull at most
 * two intervals old, else adds the D26 margin); nothing here writes the pool. Only
 * snapshots whose source is an Antigravity reading source are kept (D46): a measuredAt
 * more than two minutes in the future is dropped, a smaller skew is clamped to the
 * receive time, anything older than a day is dropped; a peer wall's `until` is capped at
 * receive time + 5 h, or the group's weekly reset when that is later.
 *
 * D37: setting a wall pushes a best-effort notice to every peer (`pushWall`); a peer that
 * holds the same account (framework + email) pulls at once. Reservations stay pull-only.
 * D58 / D35: each peer's configured reserve and whether it runs the reader come along.
 */

import type { AccountQuotaSnapshot } from '../../../core/SubscriptionPool.js';
import type { AntigravityLane, AntigravityQuotaGroup, QuotaCost } from './admission.js';
import { AGY_POOL_FRAMEWORK, ANTIGRAVITY_GROUPS, ANTIGRAVITY_READING_SOURCES, ANTIGRAVITY_PEER_RUN_PAD_MIN_MS, type AgyPeerAccountState } from './quotaFailover.js';

export const ANTIGRAVITY_PEER_READINGS_INTERVAL_MS = 10 * 60_000;
export const ANTIGRAVITY_PEER_READING_MAX_AGE_MS = 24 * 3_600_000;
/** D46: a peer reading dated further ahead than this is dropped; less is clamped. */
export const ANTIGRAVITY_PEER_FUTURE_SKEW_MS = 2 * 60_000;
/** D46: a peer wall's `until` is capped at receive + 5 h (or the weekly reset when later). */
export const ANTIGRAVITY_PEER_WALL_CAP_MS = 5 * 3_600_000;
const FUTURE_SKEW_MS = ANTIGRAVITY_PEER_FUTURE_SKEW_MS;

export interface AgyPeerRef { machineId: string; url: string }

export interface AgyPeerReadingsDeps {
  peers: () => AgyPeerRef[];
  fetchImpl: (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;
  authToken: string;
  timeoutMs?: number;
  intervalMs?: number;
  now?: () => number;
  logger?: { warn: (m: string) => void };
  /** D37 wall notices (default: global fetch POST). */
  postImpl?: (url: string, init: { headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<unknown>;
  /** D66: a peer's published agent-wide reserve record (merged by agentReserve.ts). */
  onPeerReserve?: (raw: unknown, machineId: string) => void;
  /** D67: a peer's canary records from this pull (the caller imports a usable pass). */
  onPeerCanaryRecords?: (records: AgyPeerCanaryRecord[], machineId: string) => void | Promise<void>;
  /** D117/P24: a peer's AI-credit override verification records (proxied on read; the caller imports under helper C's rules). */
  onPeerCreditVerification?: (records: unknown, machineId: string) => void;
  /** Should-fix 3: a peer's grant runs and today's discretionary spend (proxied on read). */
  onPeerGrantShare?: (share: unknown, machineId: string) => void;
  /**
   * D92: a wall a peer published at its last pull is gone (or ends earlier) at this pull —
   * a peer's wall-lift. The server replays held conversations (SessionManager.onAgyWallLifted).
   */
  onPeerWallLifted?: (lift: { email: string; machineId: string; group: AntigravityQuotaGroup }) => void;
}

/**
 * D67: one canary record as a peer's quota route carries it (reviewCanary.canaryRecordsForRoute:
 * key, outcome, coreOutcome, externalFetch, expiresAt, ranAt, agyVersion). Imported by
 * the caller with canaryRecordFromRoute + importPeerCanaryPass (helper C's rules).
 */
export interface AgyPeerCanaryRecord {
  key: { cdHash: string; macosBuild: string; argvHash: string };
  outcome: 'pass' | 'fail' | 'inconclusive';
  coreOutcome: 'pass' | 'fail' | 'inconclusive';
  externalFetch: 'denied' | 'fetched' | 'unconfirmed' | null;
  expiresAt: string;
  ranAt: string;
  agyVersion: string;
}

const VERDICTS = new Set(['pass', 'fail', 'inconclusive']);
const FETCHES = new Set(['denied', 'fetched', 'unconfirmed']);

/** D67: parse a quota body's canaryRecords (malformed and expired entries dropped). */
export function agyCanaryRecordsFromQuotaBody(body: unknown, nowMs: number): AgyPeerCanaryRecord[] {
  const raw = body && typeof body === 'object' ? (body as { canaryRecords?: unknown }).canaryRecords : null;
  if (!Array.isArray(raw)) return [];
  const out: AgyPeerCanaryRecord[] = [];
  for (const r of raw.slice(0, 200)) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const k = o.key as Record<string, unknown> | null;
    if (!k || typeof k !== 'object' || typeof k.cdHash !== 'string' || typeof k.macosBuild !== 'string' || typeof k.argvHash !== 'string') continue;
    if (typeof o.outcome !== 'string' || !VERDICTS.has(o.outcome)) continue;
    const core = typeof o.coreOutcome === 'string' && VERDICTS.has(o.coreOutcome) ? o.coreOutcome : o.outcome;
    if (typeof o.expiresAt !== 'string' || typeof o.ranAt !== 'string' || typeof o.agyVersion !== 'string') continue;
    const exp = Date.parse(o.expiresAt);
    if (!Number.isFinite(exp) || exp <= nowMs || !Number.isFinite(Date.parse(o.ranAt))) continue;
    out.push({
      key: { cdHash: k.cdHash.slice(0, 200), macosBuild: k.macosBuild.slice(0, 100), argvHash: k.argvHash.slice(0, 200) },
      outcome: o.outcome as AgyPeerCanaryRecord['outcome'],
      coreOutcome: core as AgyPeerCanaryRecord['coreOutcome'],
      externalFetch: typeof o.externalFetch === 'string' && FETCHES.has(o.externalFetch) ? o.externalFetch as AgyPeerCanaryRecord['externalFetch'] : null,
      expiresAt: o.expiresAt,
      ranAt: o.ranAt,
      agyVersion: o.agyVersion.slice(0, 60),
    });
  }
  return out;
}

const defaultPost = (url: string, init: { headers: Record<string, string>; body: string; signal?: AbortSignal }): Promise<unknown> =>
  fetch(url, { method: 'POST', headers: init.headers, body: init.body, signal: init.signal, redirect: 'manual' }); // a token-carrying POST never follows a redirect

let activePeerReadings: AntigravityPeerReadings | null = null;

/**
 * D59: which machines can run pinned Antigravity work — the framework enabled (it runs the
 * reader) and some account's work home signed in. This machine: `selfEnabled` (its own
 * enabledFrameworks). Peers: from the last pull; unknown peers → null (never excluded).
 * Interim source until /capability-registry carries framework readiness (requested).
 */
export function agyMachineReadiness(input: { selfMachineId: string | null; selfEnabled: boolean; peers?: AntigravityPeerReadings | null }): (machineId: string) => boolean | null {
  const peers = input.peers ?? activePeerReadings;
  return (machineId) => {
    if (machineId === input.selfMachineId) return input.selfEnabled;
    const states = peers?.machineStates(machineId) ?? null;
    if (!states || states.length === 0) return null;
    if (states.some((s) => s.readerEnabled === false)) return false;
    return states.some((s) => s.readerEnabled === true && s.workSignedIn === true) ? true : null;
  };
}
/** The server's running peer cache (the wall-notice route uses it). */
export function setActiveAntigravityPeerReadings(p: AntigravityPeerReadings | null): void { activePeerReadings = p; }
export function activeAntigravityPeerReadings(): AntigravityPeerReadings | null { return activePeerReadings; }

/** The peer-matching key: framework + email, lowercased (D3). */
export function agyPeerKey(email: string | null | undefined): string | null {
  const e = (email ?? '').trim().toLowerCase();
  return e ? `${AGY_POOL_FRAMEWORK}\u0000${e}` : null;
}

function goodSnapshot(q: unknown, nowMs: number): AccountQuotaSnapshot | null {
  if (!q || typeof q !== 'object') return null;
  const s = q as AccountQuotaSnapshot;
  if (typeof s.source !== 'string' || !ANTIGRAVITY_READING_SOURCES.includes(s.source)) return null;
  const t = Date.parse(typeof s.measuredAt === 'string' ? s.measuredAt : '');
  if (!Number.isFinite(t) || t > nowMs + FUTURE_SKEW_MS || nowMs - t > ANTIGRAVITY_PEER_READING_MAX_AGE_MS) return null;
  // D46: a small future skew is clamped to the receive time (a skewed clock never looks fresher).
  return t > nowMs ? { ...s, measuredAt: new Date(nowMs).toISOString() } : s;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Pull the Antigravity readings out of one peer's plain /subscription-pool body, keyed by framework + email. */
export function agyReadingsFromPoolBody(body: unknown, nowMs: number): Map<string, AccountQuotaSnapshot> {
  const out = new Map<string, AccountQuotaSnapshot>();
  const accounts = body && typeof body === 'object' && Array.isArray((body as { accounts?: unknown }).accounts)
    ? (body as { accounts: unknown[] }).accounts : [];
  for (const raw of accounts) {
    if (!raw || typeof raw !== 'object') continue;
    const a = raw as { email?: unknown; framework?: unknown; lastQuota?: unknown };
    if (a.framework !== AGY_POOL_FRAMEWORK) continue;
    const key = agyPeerKey(typeof a.email === 'string' ? a.email : null);
    const q = goodSnapshot(a.lastQuota, nowMs);
    if (!key || !q) continue;
    out.set(key, q);
  }
  return out;
}

/**
 * Pull each account's published state out of one peer's
 * GET /subscription-pool/antigravity/quota body (D3), keyed by framework + email.
 */
export function agyStatesFromQuotaBody(body: unknown, machineId: string, nowMs: number): Map<string, AgyPeerAccountState> {
  const out = new Map<string, AgyPeerAccountState>();
  const top = body && typeof body === 'object' ? body as { accounts?: unknown; thresholds?: unknown; readerRunning?: unknown } : {};
  const accounts = Array.isArray(top.accounts) ? top.accounts as unknown[] : [];
  const th = top.thresholds && typeof top.thresholds === 'object' ? top.thresholds as { minFiveHourPct?: unknown; minWeeklyPct?: unknown } : null;
  const reserve = th && isNum(th.minFiveHourPct) && isNum(th.minWeeklyPct)
    ? { minFiveHourPct: Math.max(0, Math.min(100, th.minFiveHourPct)), minWeeklyPct: Math.max(0, Math.min(100, th.minWeeklyPct)) }
    : null;
  for (const raw of accounts) {
    if (!raw || typeof raw !== 'object') continue;
    const a = raw as { email?: unknown; framework?: unknown; snapshot?: unknown; groups?: unknown; holdsProfile?: unknown };
    if (a.framework !== undefined && a.framework !== AGY_POOL_FRAMEWORK) continue;
    const key = agyPeerKey(typeof a.email === 'string' ? a.email : null);
    if (!key) continue;
    const state: AgyPeerAccountState = { machineId, fetchedAtMs: nowMs, snapshot: goodSnapshot(a.snapshot, nowMs) };
    if (reserve) state.reserve = reserve;
    if (typeof top.readerRunning === 'boolean') state.readerEnabled = top.readerRunning;
    const groups = a.groups && typeof a.groups === 'object' ? a.groups as Record<string, unknown> : {};
    const walls: NonNullable<AgyPeerAccountState['walls']> = {};
    const outstanding: NonNullable<AgyPeerAccountState['outstanding']> = {};
    const suspect: NonNullable<AgyPeerAccountState['suspect']> = {};
    for (const g of ANTIGRAVITY_GROUPS) {
      const v = groups[g] as { wall?: { untilMs?: unknown; setAtMs?: unknown; setBy?: unknown } | null; outstanding?: Partial<QuotaCost>; suspect?: unknown } | undefined;
      if (!v || typeof v !== 'object') continue;
      if (v.suspect === true) suspect[g as AntigravityQuotaGroup] = true;
      const w = v.wall;
      // D46: setAt clamped to the receive time; `until` capped at receive + 5 h, or the
      // group's weekly reset (from the peer's own reading) when that is later.
      if (w && isNum(w.untilMs) && isNum(w.setAtMs) && w.untilMs > nowMs) {
        const weekly = Date.parse(String((state.snapshot?.groups as Record<string, { sevenDay?: { resetsAt?: unknown } }> | undefined)?.[g]?.sevenDay?.resetsAt ?? ''));
        const cap = Math.max(nowMs + ANTIGRAVITY_PEER_WALL_CAP_MS, Number.isFinite(weekly) ? weekly : 0);
        walls[g as AntigravityQuotaGroup] = {
          untilMs: Math.min(w.untilMs, cap),
          setAtMs: Math.min(w.setAtMs, nowMs),
          ...(typeof w.setBy === 'string' ? { setBy: w.setBy } : {}),
        };
      }
      const o = v.outstanding;
      if (o && (isNum(o.fiveHourPct) || isNum(o.weeklyPct))) {
        outstanding[g as AntigravityQuotaGroup] = {
          fiveHourPct: isNum(o.fiveHourPct) ? Math.max(0, Math.min(100, o.fiveHourPct)) : 0,
          weeklyPct: isNum(o.weeklyPct) ? Math.max(0, Math.min(100, o.weeklyPct)) : 0,
        };
      }
    }
    if (Object.keys(walls).length) state.walls = walls;
    if (Object.keys(outstanding).length) state.outstanding = outstanding;
    if (Object.keys(suspect).length) state.suspect = suspect;
    if (typeof a.holdsProfile === 'boolean') state.holdsProfile = a.holdsProfile;
    // D64/D81: the peer's run intervals on this account (bounded; a future time is clamped
    // to the receive time). `recentRuns[{start,end?,lane}]`, or the round-8 `runs` shape.
    // D110: the peer's clock skew, measured from the history end it states (its own "now")
    // against the receive time; its run intervals are padded by it, at least 2 minutes.
    const hc = a as { historyCompleteFrom?: unknown; historyCompleteThrough?: unknown; lastBalanceReadAt?: unknown };
    const skewMs = isNum(hc.historyCompleteThrough) ? Math.abs(hc.historyCompleteThrough - nowMs) : 0;
    const pad = Math.max(ANTIGRAVITY_PEER_RUN_PAD_MIN_MS, Math.min(skewMs, ANTIGRAVITY_PEER_WALL_CAP_MS));
    const rr = (a as { recentRuns?: unknown; runs?: unknown });
    const runList = Array.isArray(rr.recentRuns) ? rr.recentRuns : Array.isArray(rr.runs) ? rr.runs : null;
    if (runList) {
      state.runs = runList.slice(0, 100).flatMap((r) => {
        const x = r as { start?: unknown; end?: unknown; fromMs?: unknown; toMs?: unknown; lane?: unknown };
        const from = isNum(x.start) ? x.start : x.fromMs;
        const to = isNum(x.start) ? x.end : x.toMs;
        if (!isNum(from)) return [];
        const laneOf = (v: unknown): AntigravityLane | null => (v === 'job' || v === 'reviewer' || v === 'session' ? v : null);
        const l = laneOf(x.lane);
        const lane: { lane?: AntigravityLane } = l ? { lane: l } : {};
        return [{ fromMs: Math.min(from, nowMs) - pad, toMs: isNum(to) ? Math.min(to, nowMs) + pad : null, ...lane }];
      });
    }
    // D98/D110: the span the peer's history is complete for: `through` clamped to the receive
    // time, and the start moved later by the skew pad (never trust more than was served).
    if (isNum(hc.historyCompleteFrom) && isNum(hc.historyCompleteThrough) && hc.historyCompleteFrom <= hc.historyCompleteThrough) {
      const through = Math.min(hc.historyCompleteThrough, nowMs);
      const from = Math.min(hc.historyCompleteFrom + pad, through);
      state.historyComplete = { fromMs: from, throughMs: through };
    }
    // D105: when the peer last read the account's balance (null = never/unknown).
    const lbr = typeof hc.lastBalanceReadAt === 'string' ? Date.parse(hc.lastBalanceReadAt) : NaN;
    state.lastBalanceReadAtMs = Number.isFinite(lbr) ? Math.min(lbr, nowMs) : null;
    // D63: the peer's CLI /usage reading (counts only when it carries its identity stamp).
    const cli = goodSnapshot((a as { cliSnapshot?: unknown }).cliSnapshot, nowMs);
    if (cli && cli.source === 'antigravity-cli-usage' && typeof (cli as { identity?: unknown }).identity === 'string') state.cliSnapshot = cli;
    const homes = (a as { homes?: { work?: { state?: unknown } } }).homes;
    if (homes && homes.work && typeof homes.work.state === 'string') {
      state.workSignedIn = homes.work.state === 'verified' || homes.work.state === 'unverified';
    }
    out.set(key, state);
  }
  return out;
}

/** D92: the walls that were live in `before` and are gone (or no longer live) in `after`. */
export function agyPeerWallLifts(
  before: ReadonlyMap<string, AgyPeerAccountState>,
  after: ReadonlyMap<string, AgyPeerAccountState>,
  machineId: string,
  nowMs: number,
): Array<{ email: string; machineId: string; group: AntigravityQuotaGroup }> {
  const out: Array<{ email: string; machineId: string; group: AntigravityQuotaGroup }> = [];
  for (const [email, prev] of before) {
    for (const [g, w] of Object.entries(prev.walls ?? {})) {
      if (!w || w.untilMs <= nowMs) continue;
      const next = after.get(email)?.walls?.[g as AntigravityQuotaGroup];
      if (!next || next.untilMs <= nowMs) out.push({ email, machineId, group: g as AntigravityQuotaGroup });
    }
  }
  return out;
}

export class AntigravityPeerReadings {
  private readonly byPeer = new Map<string, Map<string, AgyPeerAccountState>>();
  private timer: NodeJS.Timeout | null = null;
  private inFlight: Promise<void> | null = null;
  private readonly now: () => number;

  constructor(private readonly deps: AgyPeerReadingsDeps) {
    this.now = deps.now ?? Date.now;
  }

  /** The gate's `peerStates` hook: every peer's kept state of this account (by email). */
  states(email: string | null | undefined): AgyPeerAccountState[] {
    const key = agyPeerKey(email);
    if (!key) return [];
    const nowMs = this.now();
    const out: AgyPeerAccountState[] = [];
    for (const m of this.byPeer.values()) {
      const s = m.get(key);
      if (!s) continue;
      const t = s.snapshot ? Date.parse(s.snapshot.measuredAt ?? '') : NaN;
      const snapshot = Number.isFinite(t) && nowMs - t <= ANTIGRAVITY_PEER_READING_MAX_AGE_MS ? s.snapshot : null;
      out.push({ ...s, snapshot });
    }
    return out;
  }

  /** Every account state one peer published at its last pull (D59 readiness). */
  machineStates(machineId: string): AgyPeerAccountState[] {
    const m = this.byPeer.get(machineId);
    return m ? [...m.values()] : [];
  }

  /** Every peer's kept reading of this account (by email). */
  readings(email: string | null | undefined): AccountQuotaSnapshot[] {
    return this.states(email).map((s) => s.snapshot).filter((s): s is AccountQuotaSnapshot => s !== null);
  }

  /** Ask every online peer once (overlapping calls coalesce). */
  refresh(): Promise<void> {
    if (this.inFlight) return this.inFlight;
    const run = this.refreshInner();
    this.inFlight = run;
    return run.finally(() => { if (this.inFlight === run) this.inFlight = null; });
  }

  private async refreshInner(): Promise<void> {
    let peers: AgyPeerRef[] = [];
    try { peers = this.deps.peers(); } catch { peers = []; /* @silent-fallback-ok — no peers known: local state only */ }
    const live = new Set(peers.map((p) => p.machineId));
    for (const id of [...this.byPeer.keys()]) if (!live.has(id)) this.byPeer.delete(id);
    for (const id of [...this.canaryByPeer.keys()]) if (!live.has(id)) this.canaryByPeer.delete(id);
    await Promise.all(peers.map(async (p) => {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), this.deps.timeoutMs ?? 4000);
      const base = p.url.replace(/\/+$/, '');
      const init = { headers: { Authorization: `Bearer ${this.deps.authToken}` }, signal: ctl.signal };
      try {
        const res = await this.deps.fetchImpl(`${base}/subscription-pool/antigravity/quota`, init);
        if (res.ok) {
          const body = await res.json();
          const before = this.byPeer.get(p.machineId);
          const after = agyStatesFromQuotaBody(body, p.machineId, this.now());
          this.byPeer.set(p.machineId, after);
          if (before && this.deps.onPeerWallLifted) {
            for (const lift of agyPeerWallLifts(before, after, p.machineId, this.now())) {
              try { this.deps.onPeerWallLifted(lift); } catch { /* @silent-fallback-ok — SessionManager also replays on its own tick */ }
            }
          }
          const canary = agyCanaryRecordsFromQuotaBody(body, this.now());
          this.canaryByPeer.set(p.machineId, canary);
          if (canary.length) {
            // Awaited, so `firstPull()` resolves only after a usable peer pass is imported.
            try { await this.deps.onPeerCanaryRecords?.(canary, p.machineId); } catch { /* @silent-fallback-ok — this machine runs its own canary */ }
          }
          const creditVerification = body && typeof body === 'object' ? (body as { creditVerification?: unknown }).creditVerification : undefined;
          if (creditVerification !== undefined && creditVerification !== null) {
            try { this.deps.onPeerCreditVerification?.(creditVerification, p.machineId); } catch { /* @silent-fallback-ok — the next pull imports it */ }
          }
          const grantShare = body && typeof body === 'object' ? (body as { creditGrantShare?: unknown }).creditGrantShare : undefined;
          if (grantShare !== undefined && grantShare !== null) {
            try { this.deps.onPeerGrantShare?.(grantShare, p.machineId); } catch { /* @silent-fallback-ok — the next pull brings it */ }
          }
          const reserve = body && typeof body === 'object' ? (body as { agentReserve?: unknown }).agentReserve : undefined;
          if (reserve !== undefined && reserve !== null) {
            try { this.deps.onPeerReserve?.(reserve, p.machineId); } catch { /* @silent-fallback-ok — the next pull merges it */ }
          }
          return;
        }
        if (res.status !== 404) return; // keep the last good state from this peer
        // An older peer without the route: readings only, from its plain pool view.
        const plain = await this.deps.fetchImpl(`${base}/subscription-pool`, init);
        if (!plain.ok) return;
        const nowMs = this.now();
        const m = new Map<string, AgyPeerAccountState>();
        for (const [key, snapshot] of agyReadingsFromPoolBody(await plain.json(), nowMs)) {
          m.set(key, { machineId: p.machineId, fetchedAtMs: nowMs, snapshot });
        }
        this.byPeer.set(p.machineId, m);
      } catch (err) {
        // @silent-fallback-ok — a dark peer keeps its last state; age decides its weight.
        this.deps.logger?.warn(`[antigravity-quota] peer ${p.machineId} state not fetched: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        clearTimeout(timer);
      }
    }));
  }

  /**
   * D37: a wall was set here — tell every peer (best effort). The notice names only the
   * framework and email; a peer holding that account pulls at once. Never throws.
   */
  async pushWall(email: string | null | undefined): Promise<void> {
    const e = (email ?? '').trim().toLowerCase();
    if (!e) return;
    let peers: AgyPeerRef[] = [];
    try { peers = this.deps.peers(); } catch { return; /* @silent-fallback-ok — the 10-minute pull still carries it */ }
    await Promise.all(peers.map(async (p) => {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), this.deps.timeoutMs ?? 4000);
      try {
        await (this.deps.postImpl ?? defaultPost)(`${p.url.replace(/\/+$/, '')}/subscription-pool/antigravity/quota/wall-notice`, {
          headers: { Authorization: `Bearer ${this.deps.authToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ framework: AGY_POOL_FRAMEWORK, email: e }),
          signal: ctl.signal,
        });
      } catch (err) {
        // @silent-fallback-ok — best effort; the peer sees the wall on its next pull.
        this.deps.logger?.warn(`[antigravity-quota] wall notice to ${p.machineId} not sent: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        clearTimeout(timer);
      }
    }));
  }

  /** D37 receiving end: a peer set a wall on (framework, email); pull now if this machine holds it. */
  onWallNotice(framework: unknown, email: unknown, holds: (email: string) => boolean): boolean {
    if (framework !== AGY_POOL_FRAMEWORK || typeof email !== 'string' || !email.trim()) return false;
    let held = false;
    try { held = holds(email.trim().toLowerCase()); } catch { held = false; /* @silent-fallback-ok — ignore the notice */ }
    if (!held) return false;
    void this.refresh();
    return true;
  }

  private readonly canaryByPeer = new Map<string, AgyPeerCanaryRecord[]>();
  private firstPullDone: Promise<void> | null = null;

  /** D67: every peer's unexpired canary records from the last pull (proxied on read). */
  canaryRecords(): Array<AgyPeerCanaryRecord & { machineId: string }> {
    const nowMs = this.now();
    const out: Array<AgyPeerCanaryRecord & { machineId: string }> = [];
    for (const [machineId, list] of this.canaryByPeer) {
      for (const r of list) if (Date.parse(r.expiresAt) > nowMs) out.push({ ...r, machineId });
    }
    return out;
  }

  /**
   * D67: resolves once the first pull has finished (or failed), so the boot canary can
   * look at peers' records first. Bounded: resolves after `maxWaitMs` regardless.
   */
  firstPull(maxWaitMs = 15_000): Promise<void> {
    if (!this.firstPullDone) this.firstPullDone = this.refresh().catch(() => undefined);
    return Promise.race([this.firstPullDone, new Promise<void>((r) => { const t = setTimeout(r, maxWaitMs); t.unref?.(); })]);
  }

  start(): void {
    if (this.timer) return;
    if (!this.firstPullDone) this.firstPullDone = this.refresh().catch(() => undefined);
    else void this.refresh();
    this.timer = setInterval(() => { void this.refresh(); }, this.deps.intervalMs ?? ANTIGRAVITY_PEER_READINGS_INTERVAL_MS);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

/**
 * D64: the function boundary with helper C. C reads the credit balance twice (before at
 * `fromMs`, after at `toMs`) and calls this; it pulls the peers once (so their run lists
 * cover the gap's end), then asks the gate whether any agent run on the account — on any
 * machine — overlapped the gap. C acts on the verdict: `precautionary-pause` pauses the
 * account (C's verification procedure reopens it); `unattributed-account-activity` is
 * booked here and the account stays open; `new-baseline` (a rise) is never evidence of no
 * spend. A peer that cannot be pulled counts as overlapping (the safe side).
 */
export async function judgeAgyCreditChange(
  account: import('../../../core/SubscriptionPool.js').SubscriptionAccount,
  input: { fromMs: number; toMs: number; before: number; after: number },
  deps: { gate: import('./quotaFailover.js').AntigravityQuotaGate; peers?: AntigravityPeerReadings | null; now?: () => number },
): Promise<import('./quotaFailover.js').AntigravityCreditEvent> {
  const peers = deps.peers === undefined ? activePeerReadings : deps.peers;
  if (input.after < input.before && peers) {
    try { await peers.refresh(); } catch { /* @silent-fallback-ok — an unpulled peer counts as overlapping */ }
  }
  return deps.gate.judgeCreditChange(account, input, (deps.now ?? Date.now)());
}
