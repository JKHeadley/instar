/**
 * PeerPresencePuller (Multi-Machine Session Pool — HTTP presence transport).
 *
 * The pool registry's notion of which peer machines are ONLINE was originally
 * fed only by the git-synced MachineHeartbeat: each machine writes its heartbeat
 * into the shared agent repo, peers pull it, and recency ⇒ online. That breaks
 * for a *credential-less standby* — a machine paired into the mesh over HTTP but
 * WITHOUT push access to the shared repo (e.g. a second machine gh-authed to a
 * different account). Its heartbeat never reaches the router, so the router
 * marks it offline and the placement engine refuses to transfer to it, even
 * though the two machines can reach each other perfectly over their tunnels.
 *
 * This puller closes that gap with a pull-based HTTP presence channel: on a
 * cadence, ask each reachable peer for its self-capacity over the signed
 * /mesh/rpc `session-status` command (a read-class command any registered peer
 * may issue) and record the answer into the local pool registry. A peer that
 * answers is, by definition, reachable + alive — so it goes online without ever
 * touching git. Symmetric by design: every mesh machine runs one, so each keeps
 * its own HTTP-sourced view of peer liveness, parallel to (and idempotent with)
 * the git-synced path for credentialed peers.
 *
 * Fully injected (peers, fetch, record, clock) so the loop logic is unit-testable
 * without a live mesh. `pullOnce()` NEVER throws — an unreachable peer simply is
 * not recorded this pass and ages out of `online` naturally via the registry's
 * failover threshold.
 */

import { clampCoherenceAdvert } from './machineCoherenceAdvert.js';
import { classifyPullFailure, type PullFailureShape } from './machineLiveness.js';
import { clampLoadReport, type MachineLoadReport } from './machineLoadReport.js';

/** A peer to consider polling: its machine id + resolved tunnel URL (null ⇒ unreachable). */
export interface PeerPresenceMachine {
  machineId: string;
  url: string | null;
}

/** The slice of a peer's self-capacity the puller records (from `session-status`). */
export interface PeerCapacity {
  selfReportedLastSeen?: string;
  loadAvg?: number;
  /**
   * The peer's OWN-stream coherence-journal advert (COHERENCE-JOURNAL-SPEC §3.4
   * rule 5), keyed `kind → { incarnation, lastSeq }`. Present only when the peer
   * runs the journal-sync transport; old peers omit it and the delta drive is a
   * no-op. Replication-gated: the puller only acts on it when the delta deps are
   * wired (server passes them ONLY when replication is explicitly enabled).
   */
  journalAdvert?: Record<string, { incarnation: string; lastSeq: number }>;
  /**
   * The peer's OWN commitments-store advert (COMMITMENTS-COHERENCE-SPEC
   * §3.2). Present only when the peer runs the commitments-sync layer; old
   * peers omit it and the drive is a no-op.
   */
  commitmentsAdvert?: { incarnation: string; replicationSeq: number };
  /**
   * The peer's OWN preferences-store advert (MULTI-MACHINE-SEAMLESSNESS-SPEC
   * §WS2.1). Present only when the peer runs the preferences-sync layer; old
   * peers omit it and the drive is a no-op.
   */
  preferencesAdvert?: { incarnation: string; replicationSeq: number };
  /**
   * The peer's self-reported LLM-account quota state (live-matrix finding A2,
   * 2026-06-06). It IS carried in the peer's session-status response (its
   * getCapacity(self) already includes it) but was being PARSED AWAY on the
   * receive side — so the router only ever saw its OWN quota and quota-aware
   * placement (#804) could never avoid a rate-limited PEER (the original EXO
   * failure). Absent from old peers = treated as not blocked (fail-open).
   */
  quotaState?: { blocked: boolean; blockedUntil?: string; reason?: string };
  /**
   * The peer's compact guard-posture summary (GUARD-POSTURE-ENDPOINT-SPEC
   * §2.3). Carried in the peer's session-status response (its
   * getCapacity(self) includes it); the A2 lesson above applies verbatim —
   * narrowing it away on receive would blind the pool view to every peer's
   * posture. Absent from old peers = no posture ("guards: unknown").
   */
  guardPosture?: import('./types.js').GuardPostureSummary;
  /**
   * The peer's self-advertised seamlessness capabilities (MULTI-MACHINE-
   * SEAMLESSNESS-SPEC invariant 5), the carrier of `stateSyncReceive` — which
   * replicated kinds the peer can durably RECEIVE. Carried in the peer's
   * session-status response (its getCapacity(self) includes it via assemble);
   * the #930/A2/WS2.1 narrowing lesson applies a FOURTH time — dropping it here
   * makes the flag-coherence gate read every peer as "cannot receive" and
   * blocks cross-machine replication in BOTH directions (root-caused live on
   * Laptop↔Mini, 2026-06-14). Absent from old peers = non-participant (the
   * conservative side). See `narrowSessionStatusToPeerCapacity` below — the
   * single pass-through both production and the round-trip test share.
   */
  seamlessnessFlags?: import('./types.js').MachineCapacity['seamlessnessFlags'];
  /** Platform/workspace reachability (placement-platform-workspace-aware) — replicated like the others. */
  servesChannels?: import('./types.js').MachineCapacity['servesChannels'];
  /**
   * Machine-coherence advert (machine-coherence-guard §3.2): the peer's running
   * instar version, protocol version, manifest hash, guard posture, and
   * manifest-resolved effective flag values. CLAMP-PASSED by the narrowing step
   * (M4 — the narrowing applies `clampCoherenceAdvert`, so a value here is
   * already format-validated; a rejected advert lands in
   * `coherenceAdvertRejected` instead). Absent = pre-guard peer (`unknown` →
   * version-class after grace). The #930/A2/WS2.1/seamlessnessFlags narrowing
   * lesson applies a FIFTH time — this field is in SESSION_STATUS_ADVERT_FIELDS
   * so the ratchet covers the narrowing, AND it must survive `pullOnce`'s
   * hand-maintained recordHeartbeat spread (the R2-N1 second enumeration).
   */
  coherenceAdvert?: import('./machineCoherenceAdvert.js').CoherenceAdvert;
  /** Clamp-rejection marker (M4): the peer SENT an advert but it failed the
   *  receive clamp — recorded so the peer classifies `advert-rejected` (a loud
   *  named condition), never silently treated as advert-less. */
  coherenceAdvertRejected?: { atMs: number; reason: string };
  /**
   * The peer's own direct contacts with OTHER machines, as ages on the peer's
   * clock (trustworthy-machine-load A4). Display only — never refreshes our
   * own evidence, never re-relayed, never feeds placement. Sanitized on
   * receive (bounded entry count, finite non-negative ages).
   */
  peerSightings?: Record<string, { ageMs: number }>;
  /**
   * The peer's multi-signal load report (trustworthy-machine-load B1), CLAMPED
   * on receive. Stored in its own receipt-stamped registry slot so a coarse
   * beat can never erase it. Absent = older peer = load `unknown`, never `ok`.
   */
  loadReport?: MachineLoadReport;
}

/** Bound on sighting entries accepted from one peer. */
export const MAX_PEER_SIGHTINGS = 64;

/** Receive clamp for a peer's sightings block. Returns undefined when unusable. */
export function sanitizePeerSightings(raw: unknown): Record<string, { ageMs: number }> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, { ageMs: number }> = {};
  let n = 0;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (n >= MAX_PEER_SIGHTINGS) break;
    if (typeof id !== 'string' || id.length === 0 || id.length > 128) continue;
    const age = (v as { ageMs?: unknown } | null)?.ageMs;
    if (typeof age !== 'number' || !Number.isFinite(age) || age < 0) continue;
    out[id] = { ageMs: age };
    n++;
  }
  return out;
}

/**
 * The advert fields a peer's `session-status` response can carry that the
 * receive mapping MUST pass through. A SINGLE source of truth shared by
 * `narrowSessionStatusToPeerCapacity` and the wiring-integrity ratchet test, so
 * "added a new advert field to the sender without a pass-through" fails LOUDLY
 * (the #930/A2/WS2.1/seamlessnessFlags class — a narrowing return that forgets a
 * field, now four instances deep). Add a new advert field here and the ratchet
 * covers it automatically.
 */
export const SESSION_STATUS_ADVERT_FIELDS = [
  'journalAdvert',
  'commitmentsAdvert',
  'preferencesAdvert',
  'quotaState',
  'guardPosture',
  'seamlessnessFlags',
  'servesChannels',
  'coherenceAdvert',
  'peerSightings',
  'loadReport',
] as const;

/**
 * Narrow a peer's raw `session-status` response into the `PeerCapacity` slice
 * the puller records — the ONE pass-through both the production `fetchPeerCapacity`
 * (src/commands/server.ts) and `peer-presence-roundtrip.test.ts` run, so the test
 * proves the REAL mapping, not a hand-copied mirror that can silently drift from it
 * (the integration-fidelity gap this extraction closes). Presence guards (`!== undefined`),
 * never truthiness, so the "present even when every sub-flag is false/empty" invariant
 * the seamlessnessFlags carry-forward depends on can't be defeated by a normalized-falsy value.
 * `journalAdvert` is passed in ALREADY UNWRAPPED (the caller owns the machine-id-keyed
 * unwrap, which needs closure context the puller doesn't carry).
 */
export function narrowSessionStatusToPeerCapacity(
  raw: unknown,
  unwrappedJournalAdvert?: Record<string, { incarnation: string; lastSeq: number }>,
): PeerCapacity | null {
  if (!raw || typeof raw !== 'object') return null;
  const cap = raw as {
    selfReportedLastSeen?: string;
    loadAvg?: number;
    commitmentsAdvert?: { incarnation: string; replicationSeq: number };
    preferencesAdvert?: { incarnation: string; replicationSeq: number };
    quotaState?: { blocked: boolean; blockedUntil?: string; reason?: string };
    guardPosture?: import('./types.js').GuardPostureSummary;
    seamlessnessFlags?: import('./types.js').MachineCapacity['seamlessnessFlags'];
    servesChannels?: import('./types.js').MachineCapacity['servesChannels'];
    coherenceAdvert?: unknown;
    peerSightings?: unknown;
    loadReport?: unknown;
  };
  const loadReport = cap.loadReport !== undefined ? clampLoadReport(cap.loadReport) : null;
  const sightings = cap.peerSightings !== undefined ? sanitizePeerSightings(cap.peerSightings) : undefined;
  return {
    selfReportedLastSeen: cap.selfReportedLastSeen,
    loadAvg: cap.loadAvg,
    journalAdvert: unwrappedJournalAdvert,
    ...(cap.commitmentsAdvert !== undefined ? { commitmentsAdvert: cap.commitmentsAdvert } : {}),
    ...(cap.preferencesAdvert !== undefined ? { preferencesAdvert: cap.preferencesAdvert } : {}),
    ...(cap.quotaState !== undefined ? { quotaState: cap.quotaState } : {}),
    ...(cap.guardPosture !== undefined ? { guardPosture: cap.guardPosture } : {}),
    ...(cap.servesChannels !== undefined ? { servesChannels: cap.servesChannels } : {}),
    // THE FIX (4th instance of the narrowing-return-forgets-a-field class): the
    // peer's receive advert must cross the wire or replication never starts.
    ...(cap.seamlessnessFlags !== undefined ? { seamlessnessFlags: cap.seamlessnessFlags } : {}),
    ...(sightings !== undefined ? { peerSightings: sightings } : {}),
    ...(loadReport ? { loadReport } : {}),
    // Machine-coherence advert (§3.2): CLAMPED on receive, right here in the
    // narrowing step (M4 — the spec's designated clamp point). A clean advert
    // passes rebuilt-byte-identical; a malformed one becomes a rejection marker
    // (rejected ≠ absent — the peer classifies `advert-rejected`, loudly).
    ...(cap.coherenceAdvert !== undefined
      ? (() => {
          const res = clampCoherenceAdvert(cap.coherenceAdvert);
          return res.ok
            ? { coherenceAdvert: res.advert }
            : { coherenceAdvertRejected: { atMs: Date.now(), reason: res.reason } };
        })()
      : {}),
  };
}

/** One stream slice of a journal-sync delta (mirrors MeshRpc's `journal-sync.batch`). */
export interface JournalDeltaStream {
  kind: string;
  incarnation: string;
  entries: unknown[];
  oldestRetainedSeq?: number;
}

export interface PeerPresencePullerDeps {
  /** This machine's id — never pulled (a machine doesn't poll itself). */
  selfMachineId: string;
  /** The current mesh peers (id + resolved URL). Re-read each pass so newly paired peers are picked up. */
  listPeers: () => PeerPresenceMachine[];
  /**
   * Send a signed `session-status` read to a peer and resolve its self-capacity,
   * or `null` if the peer did not answer / rejected. May reject; `pullOnce`
   * treats a rejection identically to a `null` (peer not recorded this pass).
   */
  fetchPeerCapacity: (machineId: string, url: string) => Promise<PeerCapacity | null>;
  /** Record an observed peer heartbeat into the pool registry (marks it online for the failover window). */
  recordHeartbeat: (obs: { machineId: string; selfReportedLastSeen: string; loadAvg?: number; rttMs?: number; loadReport?: MachineLoadReport; quotaState?: { blocked: boolean; blockedUntil?: string; reason?: string }; guardPosture?: import('./types.js').GuardPostureSummary; seamlessnessFlags?: import('./types.js').MachineCapacity['seamlessnessFlags']; servesChannels?: import('./types.js').MachineCapacity['servesChannels']; coherenceAdvert?: import('./machineCoherenceAdvert.js').CoherenceAdvert; coherenceAdvertRejected?: { atMs: number; reason: string } }) => void;
  /** Wall clock — injectable for tests. Defaults to `Date`. */
  now?: () => Date;
  /** Monotonic ms clock for round-trip timing — injectable for tests. */
  monoNow?: () => number;
  /**
   * Record a failed direct attempt and its shape (trustworthy-machine-load A1).
   * Display-only evidence; MUST NOT throw into the puller.
   */
  recordPullFailure?: (machineId: string, shape: PullFailureShape) => void;
  /** Record a peer's sightings of other machines (A4, display only). MUST NOT throw. */
  recordPeerSightings?: (observerMachineId: string, sightings: Record<string, { ageMs: number }>) => void;
  /** Optional structured log line per pass (e.g. for the boot log). */
  log?: (line: string) => void;

  // ── Coherence-journal delta drive (REPLICATION-GATED) ──────────────────────
  // These three deps are passed by the server ONLY when journal replication is
  // EXPLICITLY enabled (config.multiMachine.coherenceJournal.replication.enabled
  // === true). When any is undefined the puller behaves exactly as before — no
  // delta is ever requested or applied. This is the SEND/drive gate: the engine
  // and transport land dark, and a human flips replication on for a monitored
  // live proof.
  /**
   * Request a journal delta for `kind` from a peer (a signed `journal-sync`
   * request → the peer's served own-stream batch), or null if unavailable.
   * MUST NOT throw into the puller (the puller treats a throw as null).
   */
  requestJournalDelta?: (
    machineId: string,
    url: string,
    kind: string,
    fromSeq: number,
  ) => Promise<JournalDeltaStream | null>;
  /** Apply a served delta into the local replica (delegates to JournalSyncApplier.apply). */
  applyDelta?: (senderMachineId: string, batch: JournalDeltaStream[]) => void;
  /**
   * What this machine ALREADY holds for `machineId` per kind (from the applier's
   * advert state). Used to decide whether the peer's advert is ahead of us.
   * Returns `{ kind → { incarnation, lastSeq } }` (possibly empty).
   */
  localAdvertFor?: (machineId: string) => Record<string, { incarnation: string; lastSeq: number }>;
  /**
   * Fired after one peer's journal advert was received and its deltas applied (work-board-asks §6,
   * "Previous owner caught up"): the consumer records WHEN this exchange completed and what the
   * peer advertised, which the journal reader's own `current` label cannot say. MUST NOT throw.
   */
  onJournalExchange?: (machineId: string, peerAdvert: Record<string, { incarnation: string; lastSeq: number }>) => void;
  /**
   * Fired once per peer recorded online this pass (WORKING-SET-HANDOFF-SPEC
   * §3.4 — the pending-pull re-arm rides the same cadence journal-sync does).
   * MUST NOT throw into the puller; consumers dedupe/stagger themselves.
   */
  onPeerRecorded?: (machineId: string) => void;
  /**
   * REPLICATION-GATED commitments-sync drive (COMMITMENTS-COHERENCE-SPEC
   * §3.2): called with the peer's commitments advert when present; the
   * consumer compares against its replica cursor and pulls delta pages
   * (bounded per tick). MUST NOT throw into the puller.
   */
  driveCommitmentsSync?: (
    machineId: string,
    url: string,
    advert: { incarnation: string; replicationSeq: number },
  ) => Promise<void>;
  /**
   * REPLICATION-GATED preferences-sync drive (MULTI-MACHINE-SEAMLESSNESS-SPEC
   * §WS2.1): called with the peer's preferences advert when present; the
   * consumer compares against its replica cursor and pulls delta pages
   * (bounded per tick). MUST NOT throw into the puller.
   */
  drivePreferencesSync?: (
    machineId: string,
    url: string,
    advert: { incarnation: string; replicationSeq: number },
  ) => Promise<void>;
}

/** The round a pull belongs to, as far as the pull needs it. */
export interface PullRound {
  over: () => boolean;
  waiting: Map<string, string>;
}

export class PeerPresencePuller {
  constructor(private readonly d: PeerPresencePullerDeps) {}

  /**
   * One presence pass: poll every reachable peer in parallel and record any that
   * answer into the pool registry. Resolves with the ids recorded this pass.
   * Never rejects. With a `round`, it notes there what it waits for at each peer,
   * and once the round is over a late answer changes nothing any more.
   */
  async pullOnce(round?: PullRound): Promise<{ recorded: string[] }> {
    const all = this.d.listPeers().filter((m) => m.machineId !== this.d.selfMachineId);
    // A peer with no resolvable URL is a failed attempt of shape `no-route`
    // (display evidence only — it was never recorded online before either).
    for (const m of all) if (!m.url) this.noteFailure(m.machineId, 'no-route');
    const peers = all.filter((m) => !!m.url);
    const mono = this.d.monoNow ?? (() => Number(process.hrtime.bigint() / 1_000_000n));
    const results = await Promise.all(
      peers.map(async (m): Promise<string | null> => {
        let cap: PeerCapacity | null = null;
        let failure: unknown = null;
        const startedMs = mono();
        round?.waiting.set(m.machineId, 'session-status');
        try {
          cap = await this.d.fetchPeerCapacity(m.machineId, m.url as string);
        } catch (err) {
          cap = null; // unreachable / rejected → not recorded; ages out of online
          failure = err ?? new Error('fetch failed');
        }
        if (round?.over()) return null;
        if (!cap) {
          round?.waiting.delete(m.machineId);
          this.noteFailure(m.machineId, classifyPullFailure(failure));
          return null;
        }
        const rttMs = Math.max(0, mono() - startedMs);
        const seen = cap.selfReportedLastSeen ?? (this.d.now?.() ?? new Date()).toISOString();
        if (cap.peerSightings && this.d.recordPeerSightings) {
          try { this.d.recordPeerSightings(m.machineId, cap.peerSightings); } catch { /* @silent-fallback-ok: display-only sightings must never break the presence pass (the puller's never-throw contract) */ }
        }
        this.d.recordHeartbeat({ machineId: m.machineId, selfReportedLastSeen: seen, loadAvg: cap.loadAvg, rttMs, ...(cap.loadReport !== undefined ? { loadReport: cap.loadReport } : {}), ...(cap.quotaState !== undefined ? { quotaState: cap.quotaState } : {}), ...(cap.guardPosture !== undefined ? { guardPosture: cap.guardPosture } : {}), ...(cap.seamlessnessFlags !== undefined ? { seamlessnessFlags: cap.seamlessnessFlags } : {}), ...(cap.servesChannels !== undefined ? { servesChannels: cap.servesChannels } : {}), ...(cap.coherenceAdvert !== undefined ? { coherenceAdvert: cap.coherenceAdvert } : {}), ...(cap.coherenceAdvertRejected !== undefined ? { coherenceAdvertRejected: cap.coherenceAdvertRejected } : {}) });
        // REPLICATION-GATED journal-delta drive — only when the server wired the
        // delta deps (i.e. replication.enabled === true). Otherwise a complete
        // no-op (engine/transport stay dark). Never throws into the puller.
        round?.waiting.set(m.machineId, 'journal');
        await this.driveJournalDelta(m.machineId, m.url as string, cap.journalAdvert, round);
        if (round?.over()) return null;
        if (cap.commitmentsAdvert && this.d.driveCommitmentsSync) {
          round?.waiting.set(m.machineId, 'commitments');
          try {
            await this.d.driveCommitmentsSync(m.machineId, m.url as string, cap.commitmentsAdvert);
          } catch { /* @silent-fallback-ok: the puller's contract is NEVER to throw — a failed commitments pull retries on the next presence pass (COMMITMENTS-COHERENCE-SPEC §3.2) */
          }
        }
        if (round?.over()) return null;
        if (cap.preferencesAdvert && this.d.drivePreferencesSync) {
          round?.waiting.set(m.machineId, 'preferences');
          try {
            await this.d.drivePreferencesSync(m.machineId, m.url as string, cap.preferencesAdvert);
          } catch { /* @silent-fallback-ok: the puller's contract is NEVER to throw — a failed preferences pull retries on the next presence pass (MULTI-MACHINE-SEAMLESSNESS-SPEC §WS2.1) */
          }
        }
        if (round?.over()) return null;
        round?.waiting.delete(m.machineId);
        try {
          this.d.onPeerRecorded?.(m.machineId);
        } catch { /* @silent-fallback-ok: the puller's contract is NEVER to throw — a pending-pull re-arm failure must not break the presence pass (WORKING-SET-HANDOFF-SPEC §3.4) */
        }
        return m.machineId;
      }),
    );
    const recorded = results.filter((r): r is string => r !== null);
    if (recorded.length && this.d.log) this.d.log(`recorded ${recorded.length} peer(s) online over HTTP: ${recorded.join(', ')}`);
    return { recorded };
  }

  /**
   * ownership-nudge: pull one kind from one peer now, walking pages to the head the peer
   * advertises. Records no heartbeat and no presence: this is not a sighting pass. Resolves
   * true only if this machine has reached that head. Never throws.
   */
  async pullKindFrom(machineId: string, url: string, kind: string, maxPages = 3): Promise<boolean> {
    if (!this.d.requestJournalDelta || !this.d.applyDelta || !this.d.localAdvertFor) return false;
    let advert: { incarnation: string; lastSeq: number } | undefined;
    try {
      advert = (await this.d.fetchPeerCapacity(machineId, url))?.journalAdvert?.[kind];
    } catch { /* @silent-fallback-ok: an unreachable peer reads as not reached, and the 30 s pull retries */
      return false;
    }
    if (!advert) return false;
    const reached = (): boolean => {
      try {
        const held = this.d.localAdvertFor?.(machineId)?.[kind];
        return !!held && held.incarnation === advert!.incarnation && held.lastSeq >= advert!.lastSeq;
      } catch { /* @silent-fallback-ok: an unreadable view reads as not reached */
        return false;
      }
    };
    for (let page = 0; page < maxPages && !reached(); page++) {
      await this.driveJournalDelta(machineId, url, { [kind]: advert });
    }
    return reached();
  }

  private noteFailure(machineId: string, shape: PullFailureShape): void {
    try { this.d.recordPullFailure?.(machineId, shape); } catch { /* @silent-fallback-ok: display-only failure evidence must never break the presence pass (the puller's never-throw contract) */ }
  }

  /**
   * REPLICATION-GATED: for a freshly-recorded peer, if the journal-delta deps are
   * wired AND the peer's advert shows a kind ahead of what we hold (same
   * incarnation, higher lastSeq — OR a kind we hold nothing for), request that
   * kind's delta and apply it. The send/drive path is therefore active ONLY when
   * the server passed these deps, which it does ONLY when replication is
   * explicitly enabled. Never throws (a failing fetch/apply is swallowed — the
   * presence pass must always complete).
   */
  private async driveJournalDelta(
    machineId: string,
    url: string,
    peerAdvert?: Record<string, { incarnation: string; lastSeq: number }>,
    round?: PullRound,
  ): Promise<void> {
    // Gate: all three deps must be present (server wires them only when
    // replication.enabled === true). Any absent → no-op (dark).
    const { requestJournalDelta, applyDelta, localAdvertFor } = this.d;
    if (!requestJournalDelta || !applyDelta || !localAdvertFor) return;
    if (!peerAdvert || typeof peerAdvert !== 'object') return;

    let local: Record<string, { incarnation: string; lastSeq: number }> = {};
    try {
      local = localAdvertFor(machineId) || {};
    } catch { /* @silent-fallback-ok: the puller's contract is NEVER to throw (presence must always complete); an empty local view safely treats any peer seq as ahead and the applier de-dupes on apply */
      local = {};
    }

    for (const [kind, peer] of Object.entries(peerAdvert)) {
      try {
        if (!peer || typeof peer.lastSeq !== 'number' || !Number.isFinite(peer.lastSeq)) continue;
        const held = local[kind];
        // We hold nothing for this kind → request from 0. We hold the SAME
        // incarnation but the peer is ahead → request from our lastSeq. A
        // DIFFERENT incarnation is still requested from our lastSeq; the applier
        // performs the incarnation-fencing/quarantine on apply (its job, not
        // ours) — so we still pull and let it reconcile.
        const fromSeq = held && typeof held.lastSeq === 'number' ? held.lastSeq : 0;
        const peerAhead = !held || peer.incarnation !== held.incarnation || peer.lastSeq > fromSeq;
        if (!peerAhead) continue;

        let delta: JournalDeltaStream | null = null;
        try {
          delta = await requestJournalDelta(machineId, url, kind, fromSeq);
        } catch { /* @silent-fallback-ok: an unreachable/rejected delta fetch is a transient, self-healing condition — the next presence pass re-requests; surfacing it here would break the puller's never-throw contract */
          delta = null;
        }
        if (round?.over()) return;
        if (!delta) continue;
        try {
          applyDelta(machineId, [delta]);
        } catch { /* @silent-fallback-ok: apply() is itself fully tolerant + observable via its own counters; this guard only preserves the puller's never-throw contract */ }
      } catch { /* @silent-fallback-ok: per-kind drive is best-effort; one bad kind must never poison the rest of the presence pass (the puller's never-throw contract) */ }
    }
    try { this.d.onJournalExchange?.(machineId, peerAdvert); } catch { /* @silent-fallback-ok: an observer must never break the presence pass (the puller's never-throw contract) */ }
  }
}
