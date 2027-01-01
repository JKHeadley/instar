/**
 * CommitmentsSync — P1.5a of multi-machine coherence: the serve / receive /
 * merge engine behind the `commitments-sync` mesh verb.
 *
 * Spec: docs/specs/COMMITMENTS-COHERENCE-SPEC.md §3.2 (read replication) +
 * §3.3 (the merged read). Transport-agnostic, seam-injected (the server
 * registers the serve side as the verb handler; the receive side rides the
 * PeerPresencePuller cadence like journal-sync).
 *
 * Load-bearing rules (§3.2):
 *  - Pages are seq-windowed DELTAS: records with lastMutatedSeq > sinceSeq,
 *    ordered (lastMutatedSeq asc, id tiebreak), EXCLUSIVE cursor, capped at
 *    `syncPageBytes` per page with at least one record per page — a large
 *    store replicates fully over multiple requests, never a flat blob whose
 *    tail stays permanently unreplicated.
 *  - Incarnation fencing: a request carrying a stale incarnation is answered
 *    `incarnationChanged` — the receiver discards the replica wholesale and
 *    re-pulls from 0 (a restored backup must never strand replication).
 *  - First-hop with teeth: the replica's owner identity derives from the
 *    AUTHENTICATED envelope sender; any served row whose originMachineId
 *    names a DIFFERENT machine is rejected + counted (forgedRows) — a peer
 *    cannot inject rows attributed to (or routable to) third machines.
 *  - Disclosure honesty: free-text fields are credential-shape-scanned at
 *    serve time; a flagged FIELD ships REDACTED (the record still
 *    replicates — closeability never depends on the scan).
 *  - Merge: composite key (originMachineId, id) — ids are per-machine
 *    sequential counters and collide across machines by construction.
 */

import fs from 'node:fs';
import { validatePeerBlock, withoutCommitmentDeadlines } from '../orders/orderModel.js';
import path from 'node:path';
import { MachineIdentityManager } from './MachineIdentity.js';
import { isDeepStrictEqual } from 'node:util';

import { redactForLiveTail } from './liveTailRedaction.js';
import type { Commitment } from '../monitoring/CommitmentTracker.js';

export const DEFAULT_SYNC_PAGE_BYTES = 256 * 1024;
/** A tied-seq group may exceed the page cap (it must ship whole) up to this. */
export const MAX_TIED_GROUP_PAGE_BYTES = 4 * 1024 * 1024;
/** Only cuts off a damaged list. The writer and the copy share it, so a copy never drops what the writer accepted. */
export const MAX_ANSWERED_MESSAGES = 100;
export const DEFAULT_REPLICA_STALE_WARN_MS = 10 * 60 * 1000;

/** The free-text fields scanned + redacted per §3.2. */
const TEXT_FIELDS = [
  'userRequest',
  'agentResponse',
  'resolution',
  'escalationDetail',
  'followThroughOptOutReason',
  // promise-review-and-priority §2.1 — new free-text fields travel redacted too.
  'priorityReason',
  'reopenReason',
  'shadowDecision',
  'reviewDateReason',
  // agent-work-cards-default §3: the owner's whole request text travels redacted like every free-text field.
  'requestText',
  'recommendation',
  'whyYou',
] as const;

// ── Wire shapes ─────────────────────────────────────────────────────

export interface CommitmentsSyncRequest {
  sinceSeq: number;
  incarnation?: string;
}

export interface CommitmentsSyncPage {
  incarnation: string;
  replicationSeq: number;
  /** Served records (redacted + origin-stamped). Empty when caught up. */
  records: ReplicatedCommitment[];
  /** EXCLUSIVE cursor for the next request. */
  nextSinceSeq: number;
  /** True when no records remain past nextSinceSeq. */
  done: boolean;
  /** Set when the requester's incarnation is stale — re-pull from 0. */
  incarnationChanged?: boolean;
  /** Set when one tied-seq group exceeds MAX_TIED_GROUP_PAGE_BYTES: nothing served, cursor not advanced. */
  tiedGroupTooLarge?: boolean;
}

/** A commitment as it travels: always origin-stamped, possibly redacted. */
export interface ReplicatedCommitment extends Commitment {
  originMachineId: string;
  textRedacted?: boolean;
}

// ── Serve side (§3.2) ───────────────────────────────────────────────

export interface ServePageDeps {
  ownMachineId: string;
  /** The OWN store's records (CommitmentTracker.getAll()) — never replicas. */
  records: Commitment[];
  advert: { incarnation: string; replicationSeq: number };
  syncPageBytes?: number;
}

export function buildCommitmentsSyncPage(
  req: CommitmentsSyncRequest,
  deps: ServePageDeps,
): CommitmentsSyncPage {
  const { incarnation, replicationSeq } = deps.advert;
  // Incarnation fence: a stale requester re-pulls from 0 (§3.2).
  if (req.incarnation !== undefined && req.incarnation !== incarnation) {
    return { incarnation, replicationSeq, records: [], nextSinceSeq: 0, done: false, incarnationChanged: true };
  }
  const sinceSeq = Number.isFinite(req.sinceSeq) && req.sinceSeq >= 0 ? req.sinceSeq : 0;

  // Delta window, EXCLUSIVE cursor; (lastMutatedSeq asc, id) order.
  const eligible = deps.records
    .filter((c) => (c.lastMutatedSeq ?? 1) > sinceSeq)
    .sort((a, b) => {
      const sa = a.lastMutatedSeq ?? 1;
      const sb = b.lastMutatedSeq ?? 1;
      if (sa !== sb) return sa - sb;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });

  const cap = deps.syncPageBytes ?? DEFAULT_SYNC_PAGE_BYTES;
  const ceiling = Math.max(cap, MAX_TIED_GROUP_PAGE_BYTES);
  const out: ReplicatedCommitment[] = [];
  let bytes = 0;
  let cursor = sinceSeq;
  // The cursor is EXCLUSIVE on lastMutatedSeq, so a page must never end inside
  // a group of records that share one seq: the next request (seq > cursor)
  // would skip the rest of that group for good. Records are taken one whole
  // seq group at a time; a group that pushes past the page cap still ships
  // whole (up to the ceiling). A group too large for even the ceiling is
  // refused without advancing the cursor rather than served in part.
  let i = 0;
  while (i < eligible.length) {
    const seq = eligible[i].lastMutatedSeq ?? 1;
    const group: ReplicatedCommitment[] = [];
    let groupBytes = 0;
    let j = i;
    while (j < eligible.length && (eligible[j].lastMutatedSeq ?? 1) === seq) {
      const served = serveRecord(eligible[j], deps.ownMachineId);
      group.push(served);
      groupBytes += Buffer.byteLength(JSON.stringify(served), 'utf-8');
      j++;
    }
    if (out.length > 0 && bytes + groupBytes > cap) break;
    if (out.length === 0 && groupBytes > ceiling && group.length > 1) {
      return { incarnation, replicationSeq, records: [], nextSinceSeq: sinceSeq, done: false, tiedGroupTooLarge: true };
    }
    out.push(...group);
    bytes += groupBytes;
    cursor = Math.max(cursor, seq);
    i = j;
    if (bytes >= cap) break;
  }
  const done = out.length === eligible.length;
  return { incarnation, replicationSeq, records: out, nextSinceSeq: cursor, done };
}

/** Fields an earlier version wrote and nothing reads any more: neither sent on nor taken over from a machine that still has them. */
const GONE_FIELDS = ['noteLine', 'noteLineAt'];
function withoutGoneFields<T extends Commitment>(row: T): T {
  if (!GONE_FIELDS.some((f) => f in row)) return row;
  return Object.fromEntries(Object.entries(row).filter(([f]) => !GONE_FIELDS.includes(f))) as T;
}

/** Serve-time stamping (legacy rows get OUR id — §3.1) + per-field redaction. */
function serveRecord(c: Commitment, ownMachineId: string): ReplicatedCommitment {
  const served: ReplicatedCommitment = {
    ...withoutGoneFields(c),
    originMachineId: c.originMachineId ?? ownMachineId,
  };
  let redacted = false;
  for (const f of TEXT_FIELDS) {
    const v = served[f];
    if (typeof v === 'string' && v) {
      const r = redactForLiveTail(v);
      if (r.redactedCount > 0) {
        (served as unknown as Record<string, unknown>)[f] = r.text;
        redacted = true;
      }
    }
  }
  // promise-review-and-priority: the nested evidence reference is free text too.
  const ref = (served as unknown as { evidenceRef?: { kind?: unknown; ref?: unknown } }).evidenceRef;
  if (ref && typeof ref.ref === 'string') {
    const r = redactForLiveTail(ref.ref);
    if (r.redactedCount > 0) {
      (served as unknown as Record<string, unknown>).evidenceRef = { ...ref, ref: r.text };
      redacted = true;
    }
  }
  if (redacted) served.textRedacted = true;
  return served;
}

// ── Receive-side enum clamp (C1+C2 agent-owned-followthrough §4.1) ──
// applyPage stores replicated rows wholesale; a peer (or a corrupted row that
// passed the first-hop origin check) must not be able to inject an out-of-enum
// owner/blockedOn that the beacon's owner-routing then branches on. Clamp to the
// known enums, defaulting absent/unrecognized to agent/none — fail-safe toward
// agent-drive + a bounded backstop, never an un-handled routing branch. (A
// replicated row is advisory context, never authoritative, but it must still be
// well-formed.)
const OWNER_VALUES = new Set(['agent', 'user']);
const BLOCKED_ON_VALUES = new Set(['none', 'external', 'user-input', 'user-authorization']);
function clampReplicatedOrder(row: ReplicatedCommitment, nowMs: number): ReplicatedCommitment {
  if (row.order === undefined) return row;
  const checked = validatePeerBlock(row.order, nowMs);
  if (checked.ok) return { ...row, order: checked.value };
  return withoutCommitmentDeadlines({ ...row, order: undefined });
}

export function clampReplicatedRow(row: ReplicatedCommitment): ReplicatedCommitment {
  row = clampReplicatedOrder(withoutGoneFields(row), Date.now());
  if (row.answersMessages !== undefined) {
    const ids = new Set<string>();
    if (Array.isArray(row.answersMessages)) {
      for (const id of row.answersMessages) {
        if (typeof id === 'string' && id && id.trim() === id && id.length <= 200) ids.add(id);
        if (ids.size === MAX_ANSWERED_MESSAGES) break;
      }
    }
    row = { ...row };
    if (ids.size) row.answersMessages = [...ids];
    else delete row.answersMessages;
  }
  const owner = OWNER_VALUES.has(((row as { owner?: string }).owner ?? '')) ? row.owner : 'agent';
  const blockedOn = BLOCKED_ON_VALUES.has(((row as { blockedOn?: string }).blockedOn ?? ''))
    ? row.blockedOn
    : 'none';
  // promise-review-and-priority §2.1: priority / closedBy are enum-clamped
  // (unknown → removed), the new free-text fields are length-clamped, so a peer
  // can neither inject an unknown priority nor forge a review closure marker
  // the dashboard would treat as reopenable (reopen is own-row-only anyway).
  const r = row as ReplicatedCommitment & Record<string, unknown>;
  const priorityOk = r.priority === undefined || PRIORITY_VALUES.has(String(r.priority));
  const closedByOk = r.closedBy === undefined || r.closedBy === 'promise-review';
  const lengthsOk = (typeof r.priorityReason !== 'string' || r.priorityReason.length <= 200)
    && (typeof r.reopenReason !== 'string' || r.reopenReason.length <= 500)
    && (typeof r.shadowDecision !== 'string' || r.shadowDecision.length <= 300)
    && (typeof r.reviewDateReason !== 'string' || r.reviewDateReason.length <= 500);
  const ev = r.evidenceRef as { kind?: unknown; ref?: unknown } | undefined;
  const evidenceOk = ev === undefined || (typeof ev === 'object' && ev !== null
    && ['commitment', 'file', 'commit', 'pr', 'message', 'other'].includes(String(ev.kind))
    && typeof ev.ref === 'string' && ev.ref.length <= 300);
  // agent-work-cards-default §3: the request text is clamped at the card store's `need` ceiling (64,000) and the
  // milestones list at the done-item bound, so a peer cannot ship a row the card store would refuse.
  const requestOk = (typeof r.requestText !== 'string' || r.requestText.length <= REQUEST_TEXT_MAX)
    && (r.milestones === undefined || (Array.isArray(r.milestones) && r.milestones.length <= 256 && r.milestones.every((m) => typeof m === 'string' && m.length <= 8000)));
  if (owner === row.owner && blockedOn === row.blockedOn && priorityOk && closedByOk && lengthsOk && evidenceOk && requestOk) return row;
  const out: Record<string, unknown> = { ...row, owner, blockedOn };
  if (typeof out.requestText === 'string' && (out.requestText as string).length > REQUEST_TEXT_MAX) { delete out.requestText; delete out.requestTextHash; out.sourceVerified = false; out.sourceUnverifiedReason = 'request-too-long'; }
  if (out.milestones !== undefined && !(Array.isArray(out.milestones) && out.milestones.length <= 256 && (out.milestones as unknown[]).every((m) => typeof m === 'string' && m.length <= 8000))) delete out.milestones;
  if (!priorityOk) delete out.priority;
  if (!closedByOk) delete out.closedBy;
  if (typeof out.priorityReason === 'string') out.priorityReason = (out.priorityReason as string).slice(0, 200);
  if (typeof out.reopenReason === 'string') out.reopenReason = (out.reopenReason as string).slice(0, 500);
  if (typeof out.shadowDecision === 'string') out.shadowDecision = (out.shadowDecision as string).slice(0, 300);
  if (typeof out.reviewDateReason === 'string') out.reviewDateReason = (out.reviewDateReason as string).slice(0, 500);
  if (!evidenceOk) delete out.evidenceRef;
  return out as unknown as ReplicatedCommitment;
}
const PRIORITY_VALUES = new Set(['high', 'normal', 'low']);
/** `SCHEMA_MAX.need` of the work-card store (kept in step by tests/unit/agent-work-cards-store.test.ts). */
const REQUEST_TEXT_MAX = 64_000;

// ── Receive side (§3.2) ─────────────────────────────────────────────

interface ReplicaFileShape {
  version: 1;
  ownerMachineId: string;
  incarnation: string;
  /** The EXCLUSIVE cursor — the highest lastMutatedSeq applied. */
  sinceSeq: number;
  receivedAt: string;
  /** Keyed by commitment id (ids are unique WITHIN one owner's store). */
  records: Record<string, ReplicatedCommitment>;
  /**
   * Set while replaying a NEW incarnation from 0 over a populated replica: the
   * ids received so far under it. The previous rows stay readable until the
   * replay reaches `done`; only then are rows not re-sent dropped.
   */
  replaySeen?: string[];
}

export interface ApplyResult {
  applied: number;
  /** Rows claiming an originMachineId ≠ the authenticated sender — rejected. */
  forgedRows: number;
  /** The replica was discarded wholesale (incarnation change). */
  replaced: boolean;
}

/**
 * The per-peer replica store: one JSON file per owner under
 * `state/commitment-replicas/`, written ONLY by this receive path
 * (single-writer), temp-file + atomic rename, corrupt → quarantine +
 * fresh (never silently empty).
 */
export class CommitmentReplicaStore {
  private readonly dir: string;
  private readonly stateDir: string;
  private readonly now: () => Date;
  private readonly logger: (msg: string) => void;
  private cache = new Map<string, ReplicaFileShape>();
  private static readonly writeIntervalMs = 30 * 60_000;
  private readonly lastWrite = new Map<string, number>();
  private readonly pending = new Map<string, NodeJS.Timeout>();
  private stopping = false;
  /**
   * When the owner's advert last showed this replica fully caught up (same
   * incarnation, cursor at or past its replication seq). Kept in memory only:
   * a quiet peer has nothing to pull, so receivedAt alone made an idle but
   * current machine look hours out of date. Staleness is measured from the
   * later of the two. After a restart the first presence pass re-confirms it.
   */
  private confirmedAt = new Map<string, string>();

  constructor(config: { stateDir: string; now?: () => Date; logger?: (msg: string) => void }) {
    this.stateDir = config.stateDir;
    this.dir = path.join(config.stateDir, 'state', 'commitment-replicas');
    this.now = config.now ?? (() => new Date());
    this.logger = config.logger ?? ((msg) => console.warn(msg)); // warning-path: report replica failures without a server logger
  }

  /** The cursor to request next from a peer (0 + no incarnation when fresh). */
  cursorFor(ownerMachineId: string): { sinceSeq: number; incarnation?: string } {
    const r = this.load(ownerMachineId);
    return r ? { sinceSeq: r.sinceSeq, incarnation: r.incarnation } : { sinceSeq: 0 };
  }

  /**
   * Apply a served page. `senderMachineId` is the AUTHENTICATED envelope
   * sender — the replica identity derives from it, never a payload field.
   */
  applyPage(senderMachineId: string, page: CommitmentsSyncPage): ApplyResult {
    let replica = this.load(senderMachineId);
    let replaced = false;
    if (page.incarnationChanged || !replica || replica.incarnation !== page.incarnation) {
      // Incarnation change (or first contact): replay from 0 under the new
      // incarnation (§3.2), never a sinceSeq short-circuit against a restored
      // store. The previous rows are KEPT readable during the replay (a failed
      // or refused page must not turn an incomplete copy into an empty one);
      // rows the new incarnation never re-sends are dropped once it is done.
      const previous = replica?.records ?? {};
      const replay = !!replica || page.incarnationChanged;
      replica = {
        version: 1,
        ownerMachineId: senderMachineId,
        incarnation: page.incarnation,
        sinceSeq: 0,
        receivedAt: this.now().toISOString(),
        records: { ...previous },
        ...(replay ? { replaySeen: [] } : {}),
      };
      replaced = true;
      if (page.incarnationChanged) {
        // The fence response carries no records; persist the reset cursor so
        // the next request starts from 0 under the new incarnation.
        this.save(senderMachineId, replica, true);
        return { applied: 0, forgedRows: 0, replaced };
      }
    }
    let applied = 0;
    let forgedRows = 0;
    const seen = replica.replaySeen ? new Set(replica.replaySeen) : null;
    for (const row of page.records) {
      if (row.originMachineId !== senderMachineId) {
        forgedRows++; // first-hop with teeth (§3.2) — counted, never applied
        continue;
      }
      replica.records[row.id] = clampReplicatedRow(row);
      seen?.add(row.id);
      applied++;
    }
    if (seen) {
      if (page.done) {
        // Replay complete: rows the new incarnation did not re-send are gone.
        for (const id of Object.keys(replica.records)) if (!seen.has(id)) delete replica.records[id];
        delete replica.replaySeen;
      } else {
        replica.replaySeen = [...seen];
      }
    }
    replica.sinceSeq = Math.max(replica.sinceSeq, page.nextSinceSeq);
    replica.receivedAt = this.now().toISOString();
    // An ordinary delta can also be done. Only a replay has a seen set.
    this.save(senderMachineId, replica, replaced || seen !== null);
    return { applied, forgedRows, replaced };
  }

  /**
   * Record that the owner's advert shows nothing new to pull. Returns true
   * when the replica was confirmed current (it exists, the incarnation
   * matches, and the cursor covers the advertised seq); false changes nothing.
   */
  confirmCurrent(ownerMachineId: string, advert: { incarnation?: string; replicationSeq: number }): boolean {
    const r = this.load(ownerMachineId);
    if (!r || !advert.incarnation || r.incarnation !== advert.incarnation || r.sinceSeq < advert.replicationSeq) return false;
    this.confirmedAt.set(ownerMachineId, this.now().toISOString());
    return true;
  }

  /**
   * Machines the registry names as withdrawn. Nobody can close a promise there any more, so their
   * copies stay on disk but leave every read. Only that word counts: a machine that is off, silent
   * or not listed stays in, and an unreadable list leaves out nobody.
   */
  private withdrawnMachines(): string[] {
    try {
      return new MachineIdentityManager(this.stateDir).revokedMachineIds();
    } catch { /* @silent-fallback-ok: without a readable machine list every copy is shown, as before */
      return [];
    }
  }

  /** How many withdrawn machines still have a copy here that the reads leave out. */
  withdrawnLeftOut(): number {
    return this.withdrawnMachines().filter((id) => this.load(id) !== null).length;
  }

  /** Every replica's rows, tagged with owner + receivedAt; a withdrawn machine is left out. */
  allReplicas(): { ownerMachineId: string; receivedAt: string; records: ReplicatedCommitment[] }[] {
    const out: { ownerMachineId: string; receivedAt: string; records: ReplicatedCommitment[] }[] = [];
    const withdrawn = new Set(this.withdrawnMachines());
    let names: string[] = [];
    try {
      names = fs.readdirSync(this.dir).filter((n) => n.endsWith('.json') && !n.includes('.corrupt-'));
    } catch { /* @silent-fallback-ok: replica dir absent = no replicas yet (single-machine or fresh boot) — an empty merge, never an error (COMMITMENTS-COHERENCE-SPEC §3.3) */
    }
    // A first write can fail before there is a directory entry.
    for (const owner of this.pending.keys()) {
      const name = path.basename(this.fileFor(owner));
      if (!names.includes(name)) names.push(name);
    }
    for (const name of names) {
      const owner = name.replace(/\.json$/, '');
      if (name === 'pending-mutations.json') continue; // sibling store, not a replica
      const r = this.load(owner);
      if (!r || withdrawn.has(r.ownerMachineId)) continue;
      const confirmed = this.confirmedAt.get(r.ownerMachineId);
      const receivedAt = confirmed && Date.parse(confirmed) > Date.parse(r.receivedAt) ? confirmed : r.receivedAt;
      out.push({ ownerMachineId: r.ownerMachineId, receivedAt, records: Object.values(r.records) });
    }
    return out;
  }

  private fileFor(owner: string): string {
    // Owner ids are mesh machine ids ([A-Za-z0-9_-]); sanitize defensively.
    return path.join(this.dir, `${owner.replace(/[^A-Za-z0-9_.-]/g, '_')}.json`);
  }

  private load(owner: string): ReplicaFileShape | null {
    const cached = this.cache.get(owner);
    if (cached) return cached;
    const file = this.fileFor(owner);
    let raw: string;
    try {
      raw = fs.readFileSync(file, 'utf-8');
    } catch { /* @silent-fallback-ok: absent replica = first contact with this peer — a fresh pull from 0, never an error (COMMITMENTS-COHERENCE-SPEC §3.2) */
      return null;
    }
    try {
      const parsed = JSON.parse(raw) as ReplicaFileShape;
      if (parsed?.version !== 1 || typeof parsed.records !== 'object') throw new Error('shape');
      this.cache.set(owner, parsed);
      this.lastWrite.set(owner, this.now().getTime());
      return parsed;
    } catch {
      // Corrupt → quarantine + fresh re-pull (never silently empty, §3.2).
      try {
        fs.renameSync(file, `${file}.corrupt-${this.now().getTime()}`);
      } catch { /* @silent-fallback-ok: quarantine rename can lose a race; the fresh re-pull below proceeds either way (COMMITMENTS-COHERENCE-SPEC §3.2) */
      }
      this.logger(`replica for ${owner} unreadable — quarantined; full re-pull will rebuild it`);
      return null;
    }
  }

  /** Drain each owner independently. A pull already in flight may still finish. */
  stop(): void {
    this.stopping = true;
    for (const owner of [...this.pending.keys()]) this.persist(owner);
  }

  private save(owner: string, replica: ReplicaFileShape, immediate: boolean): void {
    this.cache.set(owner, replica);
    const interval = CommitmentReplicaStore.writeIntervalMs;
    const elapsed = this.now().getTime() - (this.lastWrite.get(owner) ?? -Infinity);
    if (immediate || this.stopping || elapsed >= interval) {
      this.persist(owner, true);
    } else if (!this.pending.has(owner)) {
      // Later pages update the same cache without postponing this deadline.
      this.schedule(owner, interval - Math.max(0, elapsed));
    }
  }

  private schedule(owner: string, delay: number): void {
    const timer = setTimeout(() => this.persist(owner), delay);
    timer.unref();
    this.pending.set(owner, timer);
  }

  private persist(owner: string, propagate = false): void {
    clearTimeout(this.pending.get(owner));
    this.pending.delete(owner);
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      const file = this.fileFor(owner);
      const tmp = `${file}.tmp-${process.pid}`;
      fs.writeFileSync(tmp, JSON.stringify(this.cache.get(owner)!));
      fs.renameSync(tmp, file);
      this.lastWrite.set(owner, this.now().getTime());
    } catch (error) {
      this.schedule(owner, 60_000);
      this.logger(`replica write failed for ${owner}, retrying in one minute: ${String(error)}`);
      if (propagate) throw error;
    }
  }
}

// ── The merged read (§3.3) ──────────────────────────────────────────

export interface MergedCommitmentRow extends Commitment {
  /** Named viewSource — Commitment.source ('sentinel'|'agent'|'manual') is taken. */
  viewSource: 'own' | 'replica';
  originMachineId: string;
  /** Replica rows only: now − replica.receivedAt. */
  stalenessMs?: number;
  /** Replica rows only: the machine whose replica file carried this row (the
   *  publisher). Differs from originMachineId when a peer's store holds a
   *  restored/copied record that originated elsewhere. */
  replicaOwnerMachineId?: string;
  /** Computed at merge time from the pending-mutation ledger — never stored. */
  pendingMutation?: boolean;
  /** Heuristic duplicate signal (§3.3a) — composite keys of suspects. */
  possibleDuplicateOf?: string[];
}

export interface MergeDeps {
  ownMachineId: string;
  own: Commitment[];
  replicas: { ownerMachineId: string; receivedAt: string; records: ReplicatedCommitment[] }[];
  /** Pending-mutation join (P1.5b) — composite keys with in-flight mutations. */
  pendingKeys?: Set<string>;
  now?: () => Date;
}

export function compositeKey(originMachineId: string, id: string): string {
  return `${originMachineId}::${id}`;
}

/** Every field either record carries is equal; a field set to undefined counts as absent, as it is on disk. */
function sameStoredFields(a: Commitment, b: Commitment): boolean {
  const x = a as unknown as Record<string, unknown>;
  const y = b as unknown as Record<string, unknown>;
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => isDeepStrictEqual(x[k], y[k]));
}

/**
 * Own + replicas on the composite key. Own records are authoritative for
 * own truth (replica copies of OUR records never appear — only rows whose
 * origin is the replica's owner survive the first-hop filter).
 *
 * The one overlap: a machine restored from a peer holds that peer's records in
 * its own store. Such a copy is left out of the view when the origin's own
 * published row is here too and EVERY stored field is equal, so a person sees
 * the promise once and an action still goes to the origin. Any difference, a
 * field added later included, keeps both rows visible. Nothing is written.
 */
export function mergeCommitmentViews(deps: MergeDeps): MergedCommitmentRow[] {
  const nowMs = (deps.now?.() ?? new Date()).getTime();
  const rows: MergedCommitmentRow[] = [];
  const published = new Map<string, ReplicatedCommitment>();
  for (const rep of deps.replicas) {
    if (rep.ownerMachineId === deps.ownMachineId) continue;
    for (const c of rep.records) if (c.originMachineId === rep.ownerMachineId) published.set(compositeKey(c.originMachineId, c.id), c);
  }
  for (const c of deps.own) {
    const origin = c.originMachineId ?? deps.ownMachineId;
    const original = origin === deps.ownMachineId ? undefined : published.get(compositeKey(origin, c.id));
    if (original && sameStoredFields(c, original)) continue;
    rows.push({
      ...c,
      viewSource: 'own',
      originMachineId: origin,
      ...(deps.pendingKeys?.has(compositeKey(origin, c.id)) ? { pendingMutation: true } : {}),
    });
  }
  for (const rep of deps.replicas) {
    if (rep.ownerMachineId === deps.ownMachineId) continue; // never our own echo
    const staleness = Math.max(0, nowMs - new Date(rep.receivedAt).getTime());
    for (const c of rep.records) {
      rows.push({
        ...clampReplicatedOrder(c, nowMs),
        viewSource: 'replica',
        stalenessMs: staleness,
        replicaOwnerMachineId: rep.ownerMachineId,
        ...(deps.pendingKeys?.has(compositeKey(c.originMachineId, c.id)) ? { pendingMutation: true } : {}),
      });
    }
  }
  annotateDuplicates(rows);
  return rows;
}

/**
 * §3.3a — explicitly HEURISTIC duplicate surfacing: open rows sharing
 * topicId + type whose creation windows overlap (24h). Signal only;
 * never merged, never actuated.
 */
function annotateDuplicates(rows: MergedCommitmentRow[]): void {
  const open = rows.filter((r) => r.status === 'pending');
  for (let i = 0; i < open.length; i++) {
    for (let j = i + 1; j < open.length; j++) {
      const a = open[i];
      const b = open[j];
      if (a.originMachineId === b.originMachineId) continue; // same store would be visible to its own creator
      if (a.topicId === undefined || a.topicId !== b.topicId) continue;
      if (a.type !== b.type) continue;
      const dt = Math.abs(new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      if (dt > 24 * 60 * 60 * 1000) continue;
      (a.possibleDuplicateOf ??= []).push(compositeKey(b.originMachineId, b.id));
      (b.possibleDuplicateOf ??= []).push(compositeKey(a.originMachineId, a.id));
    }
  }
}

/**
 * §3.1 — bare-id resolution over the merged view: exactly one match → the
 * row; several → 'ambiguous' (the route answers 409 listing candidates);
 * none → null.
 *
 * Same-origin collapse (fb-6a8328a1): several rows can share ONE
 * (id, originMachineId) — e.g. a rebuilt machine restored a peer's
 * commitments into its own store, so the merged view holds the restored own
 * copy AND the origin's replica of the same record. Those are copies of one
 * commitment, not a collision, so when `ownMachineId` is given and every match
 * names the same origin, the row PUBLISHED BY THAT ORIGIN wins: our own row
 * when the origin is us, else the origin's replica row (the caller forwards
 * the mutation there). If no match was published by the origin itself the
 * result stays 'ambiguous' — copies held only by third parties are never
 * guessed between.
 */
export function resolveBareId(
  rows: MergedCommitmentRow[],
  id: string,
  origin?: string,
  ownMachineId?: string,
): MergedCommitmentRow | 'ambiguous' | null {
  const matches = rows.filter((r) => r.id === id && (!origin || r.originMachineId === origin));
  if (matches.length === 1) return matches[0];
  if (matches.length === 0) return null;
  if (ownMachineId) {
    const origins = new Set(matches.map((r) => r.originMachineId));
    if (origins.size === 1) {
      const theOrigin = matches[0].originMachineId;
      const authoritative = matches.filter((r) =>
        theOrigin === ownMachineId
          ? r.viewSource === 'own'
          : r.viewSource === 'replica' && r.replicaOwnerMachineId === theOrigin,
      );
      if (authoritative.length === 1) return authoritative[0];
    }
  }
  return 'ambiguous';
}
