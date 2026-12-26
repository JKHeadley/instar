/**
 * TeamAccessSync — how machines share the access log (team-roles-and-access, "Step 2b").
 *
 * Not the journal: that treats another machine's entry as forged and serves only a machine's own
 * stream, and rows here must be able to reach a machine through whoever has them. So a peer is asked
 * for what this machine lacks, by vector, and rows verify themselves on arrival.
 *
 */
import fs from 'node:fs';
import type { TeamAccessLog, TeamAccessRow } from './TeamAccessLog.js';

/** What a machine understands of team access. A joiner below this is refused while a team exists. */
export const TEAM_ENFORCEMENT_VERSION = 1;

/** What a machine says about itself on each exchange. */
export interface MachineStanding { enforcement: number; native: boolean; privacy: boolean }

export interface PeerRows { rows: TeamAccessRow[]; vector: Record<string, number>; standing?: MachineStanding; starts?: Record<string, number> }

/** A peer on a build with no log route answers this way, and is not waited for. */
export class PeerHasNoLog extends Error {}

export interface SyncPeer {
  machineId: string;
  fetchRows(have: Record<string, number>, heads: Record<string, string>): Promise<PeerRows>;
  /** Rows the peer lacks. How a machine that cannot be dialled still gets its rows out. */
  pushRows?(rows: TeamAccessRow[]): Promise<void>;
}

export interface PeerOutcome { machineId: string; answered: boolean; added: number; refused: number; noLog?: boolean; standing?: MachineStanding; behind?: boolean }

export type PullResult = { outcomes: PeerOutcome[]; anyAnswered: boolean; lastAnsweredAt: number | null; touched: string[] };

/** A peer sends at most this many rows in one exchange. Each stream stays in order, so the rest is only pending. */
export const ROWS_PER_CALL = 500;
const MAX_PAGES = 40;

/** Ask each peer for what is missing, and give it what it lacks. A peer that does not answer is not an error: laptops sleep. */
export async function pullFromPeers(log: Pick<TeamAccessLog, 'vector' | 'unbroken' | 'heads' | 'ingest' | 'rowsBeyond' | 'starts' | 'disputed'>, peers: ReadonlyArray<SyncPeer>, now: () => number = Date.now): Promise<PullResult> {
  const outcomes: PeerOutcome[] = [];
  const touched = new Set<string>();
  let lastAnsweredAt: number | null = null;
  for (const peer of peers) {
    try {
      // A long log comes in pages, and each stream stays in order.
      let page = await peer.fetchRows(log.unbroken(), log.heads());
      let result = log.ingest(page.rows);
      let added = result.added;
      let refused = result.refused;
      for (const ref of result.touched) touched.add(ref);
      for (let i = 0; i < MAX_PAGES && page.rows.length >= ROWS_PER_CALL && result.added > 0; i += 1) {
        page = await peer.fetchRows(log.unbroken(), log.heads());
        result = log.ingest(page.rows);
        added += result.added;
        refused += result.refused;
        for (const ref of result.touched) touched.add(ref);
      }
      // A stream whose start this machine refused looks whole from here, so the peer's start is compared.
      const mine = log.starts();
      const short = Object.entries(page.starts ?? {}).filter(([stream, first]) => mine[stream] !== undefined && first < mine[stream]).map(([stream]) => stream);
      if (short.length > 0) {
        const have = log.unbroken();
        for (const stream of short) delete have[stream];
        const again = log.ingest((await peer.fetchRows(have, log.heads())).rows);
        added += again.added;
        refused += again.refused;
        for (const ref of again.touched) touched.add(ref);
      }
      const { vector, standing } = page;
      const held = log.vector();
      const behind = Object.entries(vector).some(([stream, seq]) => (held[stream] ?? 0) < seq);
      outcomes.push({ machineId: peer.machineId, answered: true, added, refused, behind, ...(standing ? { standing } : {}) });
      lastAnsweredAt = now();
      const theirs = [...log.disputed(), ...log.rowsBeyond(vector)].slice(0, ROWS_PER_CALL);
      // @silent-fallback-ok — the peer answered; rows it lacks go at the next exchange.
      if (theirs.length > 0) await peer.pushRows?.(theirs).catch(() => undefined);
    } catch (err) {
      // @silent-fallback-ok — an unanswered pull is recorded in the outcome; shouldRefuseForStaleness judges it.
      outcomes.push({ machineId: peer.machineId, answered: false, added: 0, refused: 0, ...(err instanceof PeerHasNoLog ? { noLog: true } : {}) });
    }
  }
  return { outcomes, anyAnswered: outcomes.some((o) => o.answered), lastAnsweredAt, touched: [...touched] };
}

/** Evidence a peer is awake: a heartbeat or a signed row. A closed lid produces none. */
export const AWAKE_EVIDENCE_MS = 5 * 60_000;
export const PULL_STALENESS_BOUND_MS = 15 * 60_000;

export interface PeerLiveness { machineId: string; lastEvidenceAt: number | null; firstUnansweredAt: number | null }

/**
 * Should this machine refuse its team phones? Only when a peer is known to be awake and has gone
 * unanswered past the bound. A laptop's closed lid gives no evidence, so it never stops anything;
 * a peer that is not pullable answers by pushing, which clears `firstUnansweredAt`.
 */
export function shouldRefuseForStaleness(peers: ReadonlyArray<PeerLiveness>, now: number): boolean {
  return peers.some((p) => p.lastEvidenceAt !== null && now - p.lastEvidenceAt <= AWAKE_EVIDENCE_MS
    && p.firstUnansweredAt !== null && now - p.firstUnansweredAt >= PULL_STALENESS_BOUND_MS);
}

export interface BelowFloor { machineId: string; reason: 'old-build' | 'native-off' | 'memory-privacy-off' }

export const PULL_INTERVAL_MS = 60_000;
/** With `strictStaleness` on, a machine with no peer answering for this long refuses its team phones. */
export const STRICT_STALENESS_MS = 24 * 60 * 60_000;

export interface TeamPullerDeps {
  log(): TeamAccessLog | null;
  peers(): SyncPeer[];
  /** When a peer's lease last showed it awake, however that reached this machine. */
  leaseEvidenceAt?(machineId: string): number | null;
  /** Rows arrived: the conversations they touch, for ending live sessions, and phones to re-check. */
  afterIngest(touched: string[]): Promise<void> | void;
  strictStaleness?(): boolean;
  /** Where what each peer last said about itself is kept. */
  standingFile?: string;
  reportError?(err: unknown): void;
  now?(): number;
}

/** The regular exchange with peers, and what it shows about whether this machine may serve its team phones. */
export class TeamAccessPuller {
  private readonly evidence = new Map<string, number>();
  private readonly firstUnanswered = new Map<string, number>();
  private readonly noLog = new Set<string>();
  private readonly standing = new Map<string, MachineStanding>();
  private readonly behindPeers = new Set<string>();
  /** Open document-audience wait intervals, keyed by machine. */
  private readonly audienceWaits = new Map<string, number>();
  private lastAnsweredAt: number;
  private settled = false;
  private running = false;

  constructor(private readonly deps: TeamPullerDeps) {
    this.lastAnsweredAt = this.now();
    if (!deps.standingFile) return;
    try {
      const saved = JSON.parse(fs.readFileSync(deps.standingFile, 'utf8')) as Record<string, MachineStanding>;
      for (const [id, s] of Object.entries(saved)) this.standing.set(id, s);
    } catch {
      // @silent-fallback-ok — none yet: every peer is heard from at the next exchange.
    }
  }

  private recordStanding(machineId: string, standing: MachineStanding): void {
    const held = this.standing.get(machineId);
    if (held && JSON.stringify(held) === JSON.stringify(standing)) return;
    this.standing.set(machineId, standing);
    if (!this.deps.standingFile) return;
    try {
      fs.writeFileSync(this.deps.standingFile, JSON.stringify(Object.fromEntries(this.standing)), { mode: 0o600 });
    } catch (err) { this.deps.reportError?.(err); } // @silent-fallback-ok — reported; held in memory until the next change
  }

  private now(): number { return (this.deps.now ?? Date.now)(); }

  /** A peer called here. Pulling shows it is awake; pushing also answers. */
  noteInbound(machineId: string, answered: boolean): void {
    this.evidence.set(machineId, this.now());
    if (!answered) return;
    this.firstUnanswered.delete(machineId);
    this.lastAnsweredAt = this.now();
  }

  /** After sleep this machine knows nothing new, so it waits for one exchange to finish. */
  noteWake(): void { this.settled = false; }

  private evidenceAt(machineId: string): number | null {
    const direct = this.evidence.get(machineId) ?? null;
    const lease = this.deps.leaseEvidenceAt?.(machineId) ?? null;
    if (direct === null) return lease;
    return lease === null ? direct : Math.max(direct, lease);
  }

  async tick(): Promise<PullResult | null> {
    const log = this.deps.log();
    if (this.running || !log) return null;
    this.running = true;
    try {
      // A read that failed once at boot is not damage, so it gets a second look before anything changes.
      if (log.healthState() === 'unreadable') log.load();
      if (log.healthState() === 'unreadable' || log.listDamaged()) {
        await this.repair(log);
        if (log.healthState() === 'unreadable' || log.listDamaged()) return null;
        // Serving waits for the whole exchange below, not just this first page.
        this.settled = false;
      }
      const result = await pullFromPeers(log, this.deps.peers(), () => this.now());
      const now = this.now();
      for (const o of result.outcomes) {
        if (o.noLog) {
          this.noLog.add(o.machineId);
          this.recordStanding(o.machineId, { enforcement: 0, native: false, privacy: false });
        } else if (o.answered) this.noLog.delete(o.machineId);
        // Only a peer that can be reached counts: one that stopped answering must not hold the lease back for good.
        if (o.behind) this.behindPeers.add(o.machineId); else this.behindPeers.delete(o.machineId);
        if (o.standing) this.recordStanding(o.machineId, o.standing);
        if (o.answered) {
          this.evidence.set(o.machineId, now);
          this.firstUnanswered.delete(o.machineId);
          continue;
        }
        const at = this.evidenceAt(o.machineId);
        // The wait starts only while the peer shows it is awake, and a lapse starts it over.
        if (at === null || now - at > AWAKE_EVIDENCE_MS) this.firstUnanswered.delete(o.machineId);
        else if (!this.firstUnanswered.has(o.machineId)) this.firstUnanswered.set(o.machineId, now);
      }
      if (result.lastAnsweredAt !== null) this.lastAnsweredAt = result.lastAnsweredAt;
      this.settled = true;
      // Conversations whose sessions a crash or a failure left running are tried again each time.
      const pending = [...new Set([...result.touched, ...log.pendingEnds()])];
      if (pending.length > 0 || result.outcomes.some((o) => o.added > 0)) await this.deps.afterIngest(pending);
      this.reconcileAudienceWaits();
      return result;
    } catch (err) {
      this.deps.reportError?.(err);
      return null;
    } finally {
      this.running = false;
    }
  }

  /** An answering peer is what lets a damaged machine mend itself. With none, the owner's restore is the way forward. */
  private async repair(log: TeamAccessLog): Promise<void> {
    for (const peer of this.deps.peers()) {
      try {
        const { rows } = await peer.fetchRows({}, {});
        if (log.healthState() === 'unreadable') {
          if (rows.length === 0) continue;
          log.rebuildFromPeer(rows);
        }
        if (log.listDamaged()) log.rebuildLocks();
        return;
      } catch (err) {
        // @silent-fallback-ok — the next peer may answer; reported so a machine stuck damaged is seen.
        this.deps.reportError?.(err);
      }
    }
  }

  /** A machine the owner named as gone is not waited for and blocks nothing, until it returns on a new stream. */
  private gone(machineId: string): boolean { return this.deps.log()?.isGone(machineId) ?? false; }

  /** Is this one of this machine's peers? */
  knows(machineId: string): boolean { return this.deps.peers().some((p) => p.machineId === machineId); }

  private liveness(): PeerLiveness[] {
    return this.deps.peers().filter((p) => !this.noLog.has(p.machineId) && !this.gone(p.machineId)).map((p) => ({
      machineId: p.machineId, lastEvidenceAt: this.evidenceAt(p.machineId), firstUnansweredAt: this.firstUnanswered.get(p.machineId) ?? null,
    }));
  }

  /** Machines last known to be unable to keep a team's promises, with why. They block new invites and grants. */
  belowFloor(): BelowFloor[] {
    return this.deps.peers().flatMap((p): BelowFloor[] => {
      const s = this.standing.get(p.machineId);
      if (!s || this.gone(p.machineId)) return [];
      if (s.enforcement < TEAM_ENFORCEMENT_VERSION) return [{ machineId: p.machineId, reason: 'old-build' }];
      if (!s.native) return [{ machineId: p.machineId, reason: 'native-off' }];
      return s.privacy ? [] : [{ machineId: p.machineId, reason: 'memory-privacy-off' }];
    });
  }

  /** What each peer last said about itself, for the agent-level settings line. A machine marked gone is left out. */
  standings(): Array<{ machineId: string; standing: MachineStanding }> {
    return this.deps.peers().flatMap((p) => {
      const s = this.standing.get(p.machineId);
      return s && !this.gone(p.machineId) ? [{ machineId: p.machineId, standing: s }] : [];
    });
  }

  /** Is a reachable peer holding rows this machine has not taken in? Such a machine must not take the serving lease. */
  behind(): boolean { return this.behindPeers.size > 0; }

  /** The peers this machine is waiting on, for the owner's screen. */
  waitingOn(): string[] {
    const now = this.now();
    return this.liveness().filter((p) => shouldRefuseForStaleness([p], now)).map((p) => p.machineId);
  }

  /** Record the machine interval behind an unknown document audience, once per interval. */
  noteAudienceUnknown(): void {
    this.reconcileAudienceWaits();
    for (const machineId of this.waitingOn()) {
      const since = this.firstUnanswered.get(machineId);
      if (since === undefined || this.audienceWaits.has(machineId)) continue;
      this.audienceWaits.set(machineId, since);
      this.logAudienceNotice(`[team-access] document audience waiting for ${machineId} since ${new Date(since).toISOString()}`);
    }
  }

  private reconcileAudienceWaits(): void {
    const peers = new Set(this.deps.peers().filter((p) => !this.gone(p.machineId)).map((p) => p.machineId));
    for (const [machineId, since] of [...this.audienceWaits]) {
      if (peers.has(machineId) && this.firstUnanswered.get(machineId) === since) continue;
      this.audienceWaits.delete(machineId);
      this.logAudienceNotice(`[team-access] document audience wait ended for ${machineId}`);
    }
  }

  private logAudienceNotice(line: string): void {
    try { console.log(line); } catch { /* @silent-fallback-ok — an observability failure cannot change the audience answer */ }
  }

  /** Should this machine refuse its team phones right now? */
  refusing(): boolean {
    const peers = this.liveness();
    if (peers.length === 0) return false;
    if (!this.settled) return true;
    if (this.deps.strictStaleness?.() && this.now() - this.lastAnsweredAt >= STRICT_STALENESS_MS) return true;
    return shouldRefuseForStaleness(peers, this.now());
  }
}
