/**
 * HttpLeaseTransport — the low-latency wire path for the fenced lease (spec §6:
 * "the low-latency authoritative copy of the lease travels over the tunnel").
 *
 * Implements LeaseTransport over the existing authenticated machine-to-machine
 * HTTP channel (signedMachineFetch + machineAuthMiddleware, the same path /api/heartbeat
 * uses). The git copy remains the durable audit/CAS substrate; this transport
 * ACCELERATES acquisition + carries renewals, and a holder that cannot reach
 * peers for > leaseTtlMs self-suspends (the renewal-requires-medium rule).
 *
 * observed() returns the freshest lease this machine has RECEIVED from a peer
 * (fed by the /api/lease endpoint via recordObserved) plus the per-holder nonce
 * map for replay detection. isReachable() reflects whether a recent broadcast
 * reached at least one peer.
 *
 * The HTTP layer is injected (fetchImpl) so the broadcast/observe/reachability
 * logic is unit-testable without a network.
 */

import { signedMachineFetch, verifyLeaseAck, verifyLeaseAckIdentity, newReqNonce, type LeaseAck } from '../server/machineAuth.js';
import { PeerFailureLogGate } from './PeerFailureLogGate.js';

import { classifyLeaseWireError, type LeaseWireErrorClass } from './leaseWireErrorClass.js';
export { classifyLeaseWireError, type LeaseWireErrorClass };
import type { PeerEndpointResolver, ResolvedEndpoint } from './PeerEndpointResolver.js';
import type { PeerEndpointRecorder } from './PeerEndpointRecorder.js';
import type { KnownMachine } from './MachineIdentity.js';
import type { LeaseTransport } from './LeaseCoordinator.js';
import type { LeaseRecord, MeshEndpoint } from './types.js';
import { createHash } from 'node:crypto';
import {
  INSTAR_MACHINE_HEADER,
  endpointCarriesUnsignedAnswer,
  isTunnelEdgeStatus,
  type PeerProbeRecord,
  type ProbeAnswer,
  type ProbeSilenceCause,
} from './BootClaimHold.js';

/**
 * Instar's response marker value for one machine (takeover-ready-pool R1): a fingerprint
 * bound to the machine id, so a prober can tell "this peer's Instar answered" from any other
 * server, without the header disclosing the machine id itself.
 */
export function instarMachineMarker(machineId: string): string {
  return createHash('sha256').update(`x-instar-machine:v1:${machineId}`).digest('hex').slice(0, 16);
}

/** Probes kept per peer: the boot hold needs only the recent tail. */
const PROBE_TAIL = 32;

type DialOutcome = { confirmed: boolean; lease: LeaseRecord | null; answer: ProbeAnswer };
const ANSWER_RANK: Record<ProbeAnswer, number> = { silent: 0, unsigned: 1, signed: 2 };

export interface LeasePeer {
  machineId: string;
  /** Base URL of the peer (its lastKnownUrl / tunnel URL — the cloudflare rope). */
  url: string;
  /**
   * multi-transport-mesh-comms — the peer's advertised endpoint set (Tailscale/
   * LAN/Cloudflare). When present + the resolver is injected, the transport hedges
   * across these ropes. Absent ⇒ resolves to the single `url` (today's behavior).
   */
  endpoints?: MeshEndpoint[];
  /** The peer's Ed25519 public key (PEM) — required to verify its accept-ack. */
  publicKeyPem?: string | null;
  /**
   * True when the peer is known to support the freshness-bound accept-ack (its
   * protocolVersion is at/above the mesh-ack version). When true the transport
   * REQUIRES a verified ack to count a rope confirmed (fail-closed); when false
   * (an un-upgraded peer) it accepts a 2xx (back-compat for a rolling deploy).
   */
  meshAckCapable?: boolean;
}

export interface HttpLeaseTransportDeps {
  /** The peer itself signed this answer on this address: a stranger on a look-alike network cannot. */
  onSignedConfirmation?: (peerMachineId: string, kind: MeshEndpoint['kind'], url: string) => void;
  selfMachineId: string;
  signingKeyPem: string;
  /** Resolve the current set of reachable peers (excludes self). */
  peers: () => LeasePeer[];
  /** @deprecated ignored: each attempt's sequence comes from signedMachineFetch. */
  nextSequence?: () => number;
  /** Injected fetch (defaults to global fetch). */
  fetchImpl?: typeof fetch;
  /** How recent a successful broadcast counts as "reachable". Default = leaseTtlMs. */
  reachabilityWindowMs?: number;
  /**
   * Per-request abort timeout (P19 brake: a hung socket must not wedge the
   * caller's fixed-cadence loop — the pull loop's `leasePulling` guard would
   * otherwise stay held forever). Default 30s: the timeout must sit ABOVE the
   * fleet's documented 5–40s receiver-side event-loop-stall envelope's bulk —
   * a slow-but-alive peer must NOT be converted into "no medium", because a
   * failed broadcast feeds the renewal path's self-suspend (second-pass
   * reviewer finding). A truly hung socket never returns, so 30s bounds the
   * wedge exactly as well as a smaller value would. server.ts derives this
   * from leaseTtlMs (min(ttl/2, 30s)).
   */
  requestTimeoutMs?: number;
  /**
   * Overall deadline for one broadcast (lease-renew-unreachable-peers). broadcast()
   * resolves true the moment ANY peer confirms, and false once this deadline passes
   * with no confirmation — it never waits on the slowest peer. Without it, one
   * permanently-unreachable peer (a rope that times out at requestTimeoutMs = 30s)
   * held every renewal past the 20s tick await, so the holder's lease lapsed under
   * load even while other peers were confirming (2026-09-27 Studio mute). Must sit
   * well under the tick await so renew() always reaches its hold/grace decision.
   * Default 8s. In-flight dials are not aborted; they settle on requestTimeoutMs.
   */
  broadcastDeadlineMs?: number;
  /**
   * Coarse-reminder interval for the per-peer failure log gate (P19 brake:
   * per-attempt logging is amplification — a down peer at a 5s cadence wrote
   * ~17k lines/day). Default 360 consecutive failures (~30min at 5s).
   */
  failureLogEveryN?: number;
  now?: () => number;
  logger?: (msg: string) => void;
  /**
   * multi-transport-mesh-comms — when present, the transport hedges across each
   * peer's resolved endpoints (Layer 2). Absent ⇒ the legacy single-`url` path
   * (byte-for-byte today's behavior). Gated live by `meshTransportEnabled`.
   */
  resolver?: PeerEndpointResolver;
  /** Read live: false ⇒ legacy single-rope path even when a resolver is wired. Default true when resolver present. */
  meshTransportEnabled?: () => boolean;
  /** Hedge delay before firing the remaining ropes in parallel. Default 1500ms. */
  hedgeDelayMs?: number;
  /**
   * mesh-endpoint-http-propagation — this machine's OWN validated self-endpoints,
   * carried INSIDE the signed lease RPC body (broadcast + pull request bodies, and
   * the pull RESPONSE the holder serves) so a git-less peer learns our fast ropes
   * over the lease channel instead of via the inert git registry-sync path. Absent
   * (or returns undefined/[]) ⇒ the field is simply omitted (un-upgraded behavior).
   */
  getSelfEndpoints?: () => MeshEndpoint[] | undefined;
  /**
   * mesh-endpoint-http-propagation — the chokepoint that records a peer's advertised
   * endpoints into THIS machine's registry. Used on the pull RESPONSE path: after a
   * CONFIRMED pull (responder identity cryptographically verified by interpretResponse),
   * the holder's endpoints from the response body are recorded against the dialed
   * `peer.machineId` (the verified responder). Absent ⇒ pull-response recording is a
   * no-op (the receiver routes still record request-direction endpoints).
   */
  peerEndpointRecorder?: PeerEndpointRecorder;
  /** The machines this one knows, sent with every broadcast so that a pairing made here reaches the others. */
  getKnownMachines?: () => KnownMachine[];
}

export class HttpLeaseTransport implements LeaseTransport {
  private readonly d: HttpLeaseTransportDeps;
  private lastObserved: LeaseRecord | null = null;
  private lastNonceByHolder: Record<string, number> = {};
  private lastEpochByHolder: Record<string, number> = {};
  /**
   * Per-peer lease observations (machine-coherence-guard §5b — NEW retained
   * state): the pull loop's single `lastObserved` slot keeps only the most
   * recent record ACROSS peers, so no per-peer "who claims to hold a lease"
   * view exists — the root cause of awakeMachineCount counting stale registry
   * roles. Recorded inside pullPeer() from the SAME dials it already makes
   * (zero new network traffic), keyed on the DIALED peer's registry machine id
   * (the identity machine-auth verified — NEVER the response body's holder
   * claim: a pulled lease naming a third machine is that peer's hearsay).
   * Pruned when a peer leaves the peer set. Advisory data only (L4/SEC-4) —
   * consumed by the §5b counting rule, never by demotion authority.
   */
  private lastPulledByPeer = new Map<string, { lease: LeaseRecord | null; observedAtMs: number }>();
  /**
   * takeover-ready-pool R1 — per-peer probe history of lease pulls: whether each pull got a
   * signed answer, an unsigned Instar answer (the response marker on a machine-bound
   * endpoint), or silence. Read by the boot hold; bounded to the recent tail per peer.
   */
  private probesByPeer = new Map<string, PeerProbeRecord>();
  /**
   * planned-restart-keeps-lead §2 — per peer, the last pull whose responder identity was VERIFIED
   * (a signed ack bound to our request nonce), with the view it returned (`null` = an honest "no
   * lease"). A qualifying answer for rule 1b is one of these from a live peer. Keyed on the dialed
   * registry id, never a body field.
   */
  private verifiedAnswerByPeer = new Map<string, { lease: LeaseRecord | null; atMs: number; round: number }>();
  /** planned-restart-keeps-lead §2 — pull rounds, so a boot can tell which round an outcome belongs to. */
  private pullRound = 0;
  private roundStartedAtMs = 0;
  private probeListeners: Array<(peerId: string, answer: ProbeAnswer, round: number) => void> = [];
  private lastBroadcastOkAt = 0;
  private lastPullOkAt = 0;
  /**
   * lease-renew-unreachable-peers — the highest epoch any peer has reported in a
   * VERIFIED (signed, challenge-bound) broadcast ack that was higher than the epoch
   * we sent. A monotonic high-water mark: a later same-epoch ack from another peer
   * never lowers it. The coordinator's fencing reads it (see LeaseCoordinator).
   */
  private higherEpochSeen = 0;
  private readonly windowMs: number;
  private readonly requestTimeoutMs: number;
  private readonly broadcastDeadlineMs: number;
  /** State-change failure logging (first/Nth/recovery) — never per-attempt. */
  private readonly logGate: PeerFailureLogGate;

  constructor(deps: HttpLeaseTransportDeps) {
    this.d = deps;
    this.windowMs = deps.reachabilityWindowMs ?? 60_000;
    this.requestTimeoutMs = deps.requestTimeoutMs ?? 30_000;
    this.broadcastDeadlineMs = deps.broadcastDeadlineMs ?? 8_000;
    this.logGate = new PeerFailureLogGate(deps.failureLogEveryN ?? 360);
  }

  /** Gated failure/recovery logging — emits only on state changes + coarse reminders. */
  private logFailure(key: string, detail: string): void {
    const line = this.logGate.failed(key, detail);
    if (line) this.log(line);
    this.notePeerResult(key, false, detail);
  }
  private logSuccess(key: string): void {
    const line = this.logGate.succeeded(key);
    if (line) this.log(line);
    this.notePeerResult(key, true, '');
  }

  /**
   * lease-lapse-deferred-role-restart §2.3 — per-peer tunnel health for the lapse attribution record.
   * Bounded by the peer set; the error class is an enumerated value, never raw error text, so no URL,
   * hostname or query string reaches the record.
   */
  private readonly peerHealth = new Map<string, { lastOkAt: number | null; consecutiveFailures: number; lastErrorClass: LeaseWireErrorClass | null }>();

  private notePeerResult(key: string, ok: boolean, detail: string): void {
    const peer = /\b(m_[0-9a-f]{6,})\b/.exec(key)?.[1];
    if (!peer) return;
    const row = this.peerHealth.get(peer) ?? { lastOkAt: null, consecutiveFailures: 0, lastErrorClass: null };
    if (ok) { row.lastOkAt = this.now(); row.consecutiveFailures = 0; }
    else { row.consecutiveFailures += 1; row.lastErrorClass = classifyLeaseWireError(detail); }
    this.peerHealth.set(peer, row);
  }

  /** Read-only per-peer tunnel health (copies). */
  peerHealthSnapshot(): Array<{ peer: string; lastOkAt: number | null; consecutiveFailures: number; lastErrorClass: LeaseWireErrorClass | null }> {
    return [...this.peerHealth.entries()].map(([peer, r]) => ({ peer, ...r }));
  }

  private now(): number {
    return (this.d.now ?? Date.now)();
  }
  private log(m: string): void {
    this.d.logger?.(`[lease-wire] ${m}`);
  }

  /**
   * Broadcast our lease to every peer over the authenticated channel. Resolves
   * true as soon as one peer confirms (we have a live medium); false if every
   * peer settles unconfirmed or `broadcastDeadlineMs` passes first. The "any
   * one peer confirms" rule is unchanged — only the wait on the slowest peer is cut.
   *
   * A slow-but-valid confirmation is NOT discarded at the deadline: when the
   * broadcast already resolved false on the deadline and a peer confirms THIS
   * lease afterward (still inside requestTimeoutMs), `onLateConfirm` fires once so
   * the coordinator can adopt the renewal under its own epoch/freshness checks. A
   * healthy peer that answers in ~10s therefore keeps the holder serving exactly as
   * the old await-everyone broadcast did.
   */
  async broadcast(lease: LeaseRecord, onLateConfirm?: () => void): Promise<boolean> {
    const peers = this.d.peers();
    if (peers.length === 0) {
      // No peers → a single-machine mesh; treat as "reachable" (nothing to fail).
      this.lastBroadcastOkAt = this.now();
      return true;
    }
    return new Promise<boolean>((resolve) => {
      let pending = peers.length;
      let settled = false;
      let resolvedFalse = false;
      let lateReported = false;
      const sentAt = this.now();
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolvedFalse = !ok;
        clearTimeout(deadline);
        resolve(ok);
      };
      const deadline = setTimeout(() => finish(false), this.broadcastDeadlineMs * 2);
      const machines = this.d.getKnownMachines?.() ?? [];
      const body = machines.length > 0 ? { lease, machines } : { lease };
      for (const peer of peers) {
        this.dialPeer(peer, '/api/lease', body, lease.epoch)
          .then((r) => {
            if (r.confirmed) {
              this.lastBroadcastOkAt = this.now();
              // Only inside the supported response window (requestTimeoutMs): a dial
              // should have aborted by then, so a later answer is not a live confirmation.
              const inWindow = this.now() - sentAt <= this.requestTimeoutMs;
              if (resolvedFalse && !lateReported && onLateConfirm && inWindow) {
                // The deadline already answered false; this is a genuine confirmation
                // of the same signed lease, arriving late. Hand it to the coordinator.
                lateReported = true;
                onLateConfirm();
              }
              finish(true);
            }
          })
          .catch(() => {
            // @silent-fallback-ok: a dial that throws is an unconfirmed peer (dialPeer logs
            // its own failures); it only counts toward `pending`, never toward confirmation.
          })
          .finally(() => {
            pending -= 1;
            if (pending === 0) finish(false);
          });
      }
    });
  }

  private meshOn(): boolean {
    if (!this.d.resolver) return false;
    return this.d.meshTransportEnabled ? this.d.meshTransportEnabled() : true;
  }

  /**
   * Dial one peer over its resolved endpoints with hedged failover (Decision 3):
   * try the best (last-known-good / due) rope first; after `hedgeDelayMs` fire the
   * remaining ropes in parallel; the first rope that genuinely CONFIRMS wins and
   * the losers are aborted. Confirmation = a verified accept-ack from the expected
   * peer (Decision 9) for an ack-capable peer, else a 2xx (back-compat). When the
   * mesh path is off (no resolver / disabled) it is the legacy single-`url` dial.
   */
  private async dialPeer(
    peer: LeasePeer,
    path: '/api/lease' | '/api/lease/pull',
    bodyBase: Record<string, unknown>,
    sentEpoch: number | null,
  ): Promise<DialOutcome & { verified?: boolean; cause?: ProbeSilenceCause }> {
    const fetchImpl = this.d.fetchImpl ?? fetch;
    // mesh-endpoint-http-propagation — carry our own validated self-endpoints inside
    // the SIGNED body (covered by the request signature's body hash). Omit the field entirely
    // when we have none, so an un-upgraded peer sees byte-for-byte today's body.
    const selfEndpoints = this.d.getSelfEndpoints?.();
    const withSelf =
      Array.isArray(selfEndpoints) && selfEndpoints.length > 0
        ? { ...bodyBase, endpoints: selfEndpoints }
        : bodyBase;
    bodyBase = withSelf;
    if (!this.meshOn()) {
      return this.legacyDial(peer, path, bodyBase, fetchImpl);
    }
    const resolved = this.d.resolver!.resolve(peer.machineId, peer.endpoints, peer.url);
    if (resolved.length === 0) return { confirmed: false, lease: null, answer: 'silent', cause: 'no-route' };
    // The best answer any rope got: a rope can carry Instar's unsigned answer while
    // another times out, and the hedge resolves with whichever settles last.
    let best: ProbeAnswer = 'silent';
    const note = (a: ProbeAnswer) => { if (ANSWER_RANK[a] > ANSWER_RANK[best]) best = a; };
    // planned-restart-keeps-lead §2 — every route (Tailscale, LAN, tunnel) is dialed by the hedge. When
    // ALL of them fail on this machine's side (no route, permission) and no byte came back from any,
    // the silence is ours, not the peer's, and the probe says so.
    let attempts = 0;
    let localRefusals = 0;
    let anyResponse = false;

    const attempt = async (ep: ResolvedEndpoint, signal: AbortSignal) => {
      const reqNonce = newReqNonce();
      const body = { ...bodyBase, reqNonce };
      const started = this.now();
      attempts += 1;
      try {
        // Spec §2.6: the hedge signal is init.signal, so once a rope wins the hedge
        // aborts it and the helper skips any retry; each attempt gets its own timeout.
        const { response: res } = await signedMachineFetch({
          url: `${ep.url.replace(/\/$/, '')}${path}`,
          selfMachineId: this.d.selfMachineId, signingKeyPem: this.d.signingKeyPem,
          expectedPeer: { machineId: peer.machineId, publicKeyPem: peer.publicKeyPem ?? '' },
          build: () => ({ body }),
          init: { signal },
          attemptTimeoutMs: this.requestTimeoutMs,
          fetchImpl,
        });
        anyResponse = true;
        const httpOk = !!res && (res as Response).ok;
        const data = httpOk ? ((await (res as Response).json().catch(() => null)) as MeshAckResponse | null) : null;
        const outcome = this.interpretResponse(peer, path, reqNonce, sentEpoch, data, httpOk);
        note(this.classifyAnswer(peer, ep, res as Response, outcome.confirmed));
        this.d.resolver!.recordResult(peer.machineId, ep.kind, outcome.confirmed, this.now() - started, ep.url);
        if (outcome.confirmed && peer.meshAckCapable && peer.publicKeyPem) {
          this.d.onSignedConfirmation?.(peer.machineId, ep.kind, ep.url);
        }
        if (outcome.confirmed) this.logSuccess(`${path} ${peer.machineId}/${ep.kind}`);
        else this.logFailure(`${path} ${peer.machineId}/${ep.kind}`, 'unconfirmed');
        return outcome;
      } catch (err) {
        // U4.3 R-r2-1 (REQUIRED transport fix) — hedge-abort neutrality: when the
        // hedge WINNER's finish() aborted this loser attempt (the hedge controller's
        // `signal` is aborted and the rejection is abort-shaped), record NEUTRALLY —
        // never recordResult(false). Without this, a recovering rope dialed as a
        // hedge loser had its recoveryStreak reset perpetually by its healthy
        // sibling's win (the week-long presumed-dead Tailscale rope). A real dial
        // failure (network error, or OUR per-attempt timeout — whose abort fires the
        // MERGED signal, not the hedge controller's) still records failure.
        const abortedByWinner = signal.aborted && isAbortShapedError(err);
        if (abortedByWinner) attempts -= 1; // a loser the winner aborted says nothing either way
        else if (isLocalRefusal(err)) localRefusals += 1;
        if (!abortedByWinner) {
          this.d.resolver!.recordResult(peer.machineId, ep.kind, false, this.now() - started, ep.url);
          this.logFailure(`${path} ${peer.machineId}/${ep.kind}`, err instanceof Error ? err.message : String(err));
        }
        return { confirmed: false, lease: null as LeaseRecord | null };
      }
    };

    const r = await this.hedge(resolved, attempt);
    const cause: ProbeSilenceCause | undefined = best === 'silent' && !anyResponse && attempts > 0 && localRefusals === attempts ? 'local-refusal' : undefined;
    // On the mesh dial a confirmed pull from an ack-capable peer IS identity-verified (interpretResponse).
    return { ...r, answer: best, verified: r.confirmed && !!peer.meshAckCapable && !!peer.publicKeyPem, ...(cause ? { cause } : {}) };
  }

  /**
   * One rope's answer for the boot hold. Signed: a verified accept-ack from the dialed peer.
   * Unsigned: any reply (an error included, as a server still starting gives) that carries
   * this peer's Instar marker, on a Tailscale or named-tunnel endpoint. A 52x/530 is the
   * tunnel edge speaking for a dead origin, never the peer. Everything else is silence.
   */
  private classifyAnswer(peer: LeasePeer, ep: ResolvedEndpoint, res: Response | undefined, confirmed: boolean): ProbeAnswer {
    if (confirmed && peer.meshAckCapable && peer.publicKeyPem) return 'signed';
    if (!res) return 'silent';
    if (typeof res.status === 'number' && isTunnelEdgeStatus(res.status)) return 'silent';
    if (!endpointCarriesUnsignedAnswer(ep.kind, ep.url)) return 'silent';
    let marker: string | null = null;
    try {
      marker = res.headers?.get?.(INSTAR_MACHINE_HEADER) ?? null;
    } catch {
      marker = null; // @silent-fallback-ok: a reply without readable headers carries no marker, so it is silence
    }
    return marker === instarMachineMarker(peer.machineId) ? 'unsigned' : 'silent';
  }

  private recordProbe(peerId: string, answer: ProbeAnswer, cause?: ProbeSilenceCause): void {
    const at = this.now();
    const rec = this.probesByPeer.get(peerId) ?? { probes: [], unsignedSinceMs: null, firstSignedAtMs: null };
    rec.probes.push(cause && answer === 'silent' ? { atMs: at, answer, cause } : { atMs: at, answer });
    if (rec.probes.length > PROBE_TAIL) rec.probes.splice(0, rec.probes.length - PROBE_TAIL);
    if (answer === 'signed') {
      rec.unsignedSinceMs = null;
      if (rec.firstSignedAtMs == null) rec.firstSignedAtMs = at;
    }
    else if (answer === 'unsigned' && rec.unsignedSinceMs === null) rec.unsignedSinceMs = at;
    this.probesByPeer.set(peerId, rec);
    for (const l of this.probeListeners) {
      try { l(peerId, answer, this.pullRound); } catch { /* @silent-fallback-ok: a listener fault must never break a pull */ }
    }
  }

  /**
   * planned-restart-keeps-lead §2 step 2 — be told when a probe lands (the moment a round may have
   * become evaluable). Listeners are error-isolated. Returns a detach.
   */
  attachProbeListener(listener: (peerId: string, answer: ProbeAnswer, round: number) => void): () => void {
    this.probeListeners.push(listener);
    return () => { this.probeListeners = this.probeListeners.filter((l) => l !== listener); };
  }

  /** The current pull round and when it started (0 before the first round). */
  currentPullRound(): { round: number; startedAtMs: number } {
    return { round: this.pullRound, startedAtMs: this.roundStartedAtMs };
  }

  /** Per-peer identity-verified pull answers (copies). */
  verifiedAnswers(): Map<string, { lease: LeaseRecord | null; atMs: number; round: number }> {
    return new Map(this.verifiedAnswerByPeer);
  }

  /** takeover-ready-pool R1 — per-peer probe records (copies). */
  probeHistory(): Map<string, PeerProbeRecord> {
    const out = new Map<string, PeerProbeRecord>();
    for (const [id, rec] of this.probesByPeer) out.set(id, { probes: rec.probes.map((p) => ({ ...p })), unsignedSinceMs: rec.unsignedSinceMs, firstSignedAtMs: rec.firstSignedAtMs ?? null });
    return out;
  }

  /** The peers this transport can dial right now (excludes self). */
  knownPeerIds(): string[] {
    return this.d.peers().map((p) => p.machineId);
  }

  /**
   * Legacy single-`url` dial — 2xx = confirmed, as today. planned-restart-keeps-lead: when the peer's
   * key is known the pull carries a request nonce, and a reply whose identity ack verifies is recorded
   * `signed` for the boot hold (today every legacy probe read as silence, so a mesh-off pool read its
   * answering peers as silent). Broadcast confirmation on this dial stays a 2xx.
   */
  private async legacyDial(
    peer: LeasePeer,
    path: '/api/lease' | '/api/lease/pull',
    bodyBase: Record<string, unknown>,
    fetchImpl: typeof fetch,
  ): Promise<DialOutcome & { verified?: boolean; cause?: ProbeSilenceCause }> {
    try {
      const canVerify = path === '/api/lease/pull' && !!peer.publicKeyPem;
      const reqNonce = canVerify ? newReqNonce() : null;
      const body = reqNonce ? { ...bodyBase, reqNonce } : bodyBase;
      const { response: res } = await signedMachineFetch({
        url: `${peer.url.replace(/\/$/, '')}${path}`,
        selfMachineId: this.d.selfMachineId, signingKeyPem: this.d.signingKeyPem,
        expectedPeer: { machineId: peer.machineId, publicKeyPem: peer.publicKeyPem ?? '' },
        build: () => ({ body }),
        attemptTimeoutMs: this.requestTimeoutMs,
        fetchImpl,
      });
      const httpOk = !!res && (res as Response).ok;
      if (!httpOk) {
        this.logFailure(`${path} to ${peer.machineId}`, `status ${(res as Response)?.status}`);
        return { confirmed: false, lease: null, answer: 'silent' };
      }
      this.logSuccess(`${path} to ${peer.machineId}`);
      if (path === '/api/lease/pull') {
        const data = (await (res as Response).json().catch(() => null)) as MeshAckResponse | null;
        const verified = !!reqNonce && verifyLeaseAckIdentity(data?.ack, data?.sig, peer.machineId, reqNonce, peer.publicKeyPem as string);
        return { confirmed: true, lease: data?.lease ?? null, answer: verified ? 'signed' : 'silent', verified };
      }
      return { confirmed: true, lease: null, answer: 'silent' };
    } catch (err) {
      this.logFailure(`${path} to ${peer.machineId}`, err instanceof Error ? err.message : String(err));
      return { confirmed: false, lease: null, answer: 'silent', ...(isLocalRefusal(err) ? { cause: 'local-refusal' as const } : {}) };
    }
  }

  /** Interpret a mesh response (accept-ack semantics, Decision 9). */
  private interpretResponse(
    peer: LeasePeer,
    path: '/api/lease' | '/api/lease/pull',
    sentReqNonce: string,
    sentEpoch: number | null,
    data: MeshAckResponse | null,
    httpOk: boolean,
  ): { confirmed: boolean; lease: LeaseRecord | null } {
    if (!httpOk) return { confirmed: false, lease: null };
    const ackCapable = !!peer.meshAckCapable && !!peer.publicKeyPem;
    if (path === '/api/lease/pull') {
      const folded = data?.lease ?? null;
      if (!ackCapable) return { confirmed: true, lease: folded }; // legacy 2xx
      const idOk = verifyLeaseAckIdentity(data?.ack, data?.sig, peer.machineId, sentReqNonce, peer.publicKeyPem as string);
      // mesh-endpoint-http-propagation (pull RESPONSE, the live-bug fix): record the
      // HOLDER's advertised endpoints ONLY when the responder identity is verified
      // (idOk). Bound to the DIALED `peer.machineId` — never a self-asserted body
      // field — so a compromised responder can't inject a third machine's ropes. The
      // recorder is itself gated (meshTransport), validating, and idempotent.
      if (idOk && this.d.peerEndpointRecorder) {
        this.d.peerEndpointRecorder.record(peer.machineId, data?.endpoints);
      }
      return { confirmed: idOk, lease: idOk ? folded : null };
    }
    // /api/lease (broadcast) — epoch-equality confirmation.
    if (!ackCapable) return { confirmed: true, lease: null }; // legacy 2xx back-compat
    const verdict = verifyLeaseAck(
      data?.ack,
      data?.sig,
      peer.machineId,
      sentReqNonce,
      sentEpoch ?? -1,
      peer.publicKeyPem as string,
    );
    // 'higher-epoch' is a real takeover signal — NOT a renewal confirmation. Keep the
    // verified evidence (it fences our older epoch in LeaseCoordinator), and recover
    // the signed holder lease through the existing pull path: the responder is not
    // necessarily the holder, so we never fabricate a holder lease from the ack.
    if (verdict === 'higher-epoch' && data?.ack) this.noteHigherEpoch(peer, data.ack.observedEpoch);
    return { confirmed: verdict === 'confirmed', lease: null };
  }

  /**
   * Hedged race over an ordered endpoint list: fire endpoint[0] immediately, then
   * after hedgeDelayMs fire the rest in parallel; resolve on the FIRST confirmed
   * (aborting the losers), else return the last outcome once all settle.
   */
  private async hedge(
    endpoints: ResolvedEndpoint[],
    attempt: (ep: ResolvedEndpoint, signal: AbortSignal) => Promise<{ confirmed: boolean; lease: LeaseRecord | null }>,
  ): Promise<{ confirmed: boolean; lease: LeaseRecord | null }> {
    const controller = new AbortController();
    const hedgeMs = this.d.hedgeDelayMs ?? 1500;
    return new Promise((resolve) => {
      let settled = false;
      let pending = 0;
      let last: { confirmed: boolean; lease: LeaseRecord | null } = { confirmed: false, lease: null };
      const finish = (r: { confirmed: boolean; lease: LeaseRecord | null }) => {
        if (settled) return;
        settled = true;
        controller.abort();
        clearTimeout(hedgeTimer);
        resolve(r);
      };
      const fire = (ep: ResolvedEndpoint) => {
        pending += 1;
        attempt(ep, controller.signal)
          .then((r) => {
            last = r;
            if (r.confirmed) finish(r);
          })
          .catch(() => {})
          .finally(() => {
            pending -= 1;
            if (!settled && pending === 0 && !firedRest) {
              // first rope settled unconfirmed before the hedge timer → fire the rest now
              fireRest();
            } else if (!settled && pending === 0 && firedRest) {
              finish(last);
            }
          });
      };
      let firedRest = false;
      const fireRest = () => {
        if (firedRest) return;
        firedRest = true;
        const rest = endpoints.slice(1);
        if (rest.length === 0) {
          if (pending === 0) finish(last);
          return;
        }
        for (const ep of rest) fire(ep);
      };
      const hedgeTimer = setTimeout(() => {
        if (!settled) fireRest();
      }, hedgeMs);
      // kick off the best rope
      fire(endpoints[0]);
    });
  }

  observed(): { lease: LeaseRecord | null; lastNonceByHolder: Record<string, number> } {
    return { lease: this.lastObserved, lastNonceByHolder: { ...this.lastNonceByHolder } };
  }

  /** Highest epoch a peer reported in a verified broadcast ack above what we sent (0 = none). */
  higherEpochEvidence(): number {
    return this.higherEpochSeen;
  }

  private noteHigherEpoch(peer: LeasePeer, epoch: number): void {
    if (epoch <= this.higherEpochSeen) return;
    this.higherEpochSeen = epoch;
    this.log(`peer ${peer.machineId} reports verified epoch ${epoch} above ours — pulling its signed lease`);
    this.pullPeer(peer).catch(() => {
      // @silent-fallback-ok: the pull is best-effort recovery of the holder's signed
      // lease; the verified epoch evidence already fences our older epoch without it.
    });
  }

  isReachable(): boolean {
    // Reachability is bidirectional: a successful broadcast (we pushed to a peer) OR
    // a successful pull (we reached a peer to read its lease) both prove a live
    // medium. A standby behind a one-way NAT — can pull but can't be pushed to — is
    // now correctly seen as connected.
    const last = Math.max(this.lastBroadcastOkAt, this.lastPullOkAt);
    return this.now() - last <= this.windowMs;
  }

  /**
   * Record a lease received from a peer (called by the /api/lease endpoint after
   * machine-auth verification). Keeps only the highest-epoch observed lease and
   * advances the per-holder nonce watermark (replay detection happens in
   * FencedLease.acceptTunnelLease which reads this map).
   *
   * multi-transport-mesh-comms — returns the resulting highest observed epoch (or
   * the just-folded lease's epoch), so the /api/lease receiver can sign a
   * freshness-bound accept-ack proving WHAT it folded (Decision 9). When this
   * machine already holds a HIGHER epoch than the broadcast (a takeover the
   * broadcaster hasn't seen), the returned epoch is that higher value — which the
   * caller reads as a stand-down signal, never a confirmation.
   */
  recordObserved(lease: LeaseRecord): number | undefined {
    if (!lease || typeof lease.epoch !== 'number') return undefined;
    const prevEpoch = this.lastEpochByHolder[lease.holder] ?? -1;
    const prevNonce = this.lastNonceByHolder[lease.holder] ?? -1;
    // An older epoch cannot move either watermark. A higher epoch starts a new
    // nonce sequence for this holder; within an epoch, nonces must advance.
    if (lease.epoch < prevEpoch || (lease.epoch === prevEpoch && lease.nonce <= prevNonce)) {
      return this.lastObserved?.epoch;
    }
    this.lastEpochByHolder[lease.holder] = lease.epoch;
    this.lastNonceByHolder[lease.holder] = lease.nonce;
    if (!this.lastObserved || lease.epoch >= this.lastObserved.epoch) {
      this.lastObserved = lease;
    }
    // The resulting observed epoch = max(what we held, the folded lease).
    return Math.max(this.lastObserved?.epoch ?? lease.epoch, lease.epoch);
  }

  /**
   * Active PULL (Cross-Machine Coherence): GET a peer's current lease over the
   * authenticated channel and fold it into our effective view via the SAME
   * recordObserved path the push receiver uses. This lets a standby *ask* for the
   * holder's lease instead of only waiting to be pushed to — so a quiet or one-way
   * network can't blind it. Returns the peer's lease (may name a third machine as
   * holder — re-served), or null when the peer has none / is unreachable.
   *
   * Uses POST /api/lease/pull with a signed empty body: machine-auth is body-hash
   * based (signs SHA256(body)), so a POST with `{}` authenticates cleanly where a
   * GET (whose body fetch would drop) cannot. A successful pull — even one that
   * returns no lease — proves reachability.
   */
  async pullPeer(peer: LeasePeer): Promise<LeaseRecord | null> {
    const round = this.pullRound;
    // The machines paired here directly go along, so that a pairing made here reaches the lease holder.
    const paired = (this.d.getKnownMachines?.() ?? []).filter((machine) => machine.direct)
      .map(({ identity, endpoints }) => ({ identity, ...(endpoints ? { endpoints } : {}) }));
    const outcome = await this.dialPeer(peer, '/api/lease/pull', paired.length > 0 ? { machines: paired } : {}, null);
    if (outcome.confirmed && outcome.verified) {
      const lease = outcome.lease && typeof outcome.lease.epoch === 'number' ? outcome.lease : null;
      this.verifiedAnswerByPeer.set(peer.machineId, { lease, atMs: this.now(), round });
    }
    this.recordProbe(peer.machineId, outcome.answer, outcome.cause);
    if (!outcome.confirmed) return null;
    // A confirmed pull (verified reachability) proves the medium is live.
    this.lastPullOkAt = this.now();
    const lease = outcome.lease;
    const valid = lease && typeof lease.epoch === 'number' ? lease : null;
    // §5b per-peer observation: a CONFIRMED pull records what THIS peer just
    // disclosed (including "no lease" — an honest null), keyed on the dialed
    // registry id. An unconfirmed dial records nothing (the stale entry ages
    // out via the counting rule's freshness bound, never a fake refresh).
    this.lastPulledByPeer.set(peer.machineId, { lease: valid, observedAtMs: this.now() });
    if (valid) {
      this.recordObserved(valid);
      return valid;
    }
    return null;
  }

  /**
   * The per-peer lease-observation view (machine-coherence-guard §5b): what
   * each peer most recently disclosed as its lease view, with the receiver-side
   * observation time. A COPY — callers can't mutate transport state.
   */
  observedByPeer(): Map<string, { lease: LeaseRecord | null; observedAtMs: number }> {
    return new Map(this.lastPulledByPeer);
  }

  /**
   * Best-effort fan-out pull of every peer's lease. Failures are advisory (a peer
   * being unreachable is data, not an error) — mirrors broadcast()'s tolerance.
   * Cadence/jitter is owned by the caller (the standby loop), not here.
   */
  async pullAllPeers(): Promise<void> {
    const peers = this.d.peers();
    // §5b: prune per-peer observations for machines no longer in the peer set
    // (a de-paired machine must not linger as a countable lease claimant).
    const current = new Set(peers.map((p) => p.machineId));
    for (const id of this.lastPulledByPeer.keys()) {
      if (!current.has(id)) this.lastPulledByPeer.delete(id);
    }
    for (const id of this.probesByPeer.keys()) {
      if (!current.has(id)) this.probesByPeer.delete(id);
    }
    for (const id of this.verifiedAnswerByPeer.keys()) {
      if (!current.has(id)) this.verifiedAnswerByPeer.delete(id);
    }
    this.pullRound += 1;
    this.roundStartedAtMs = this.now();
    if (peers.length === 0) return;
    await Promise.all(peers.map((p) => this.pullPeer(p).catch(() => null)));
  }
}

/** The accept-ack-bearing shape of an /api/lease[/pull] response (Decision 9). */
interface MeshAckResponse {
  ok?: boolean;
  lease?: LeaseRecord | null;
  ack?: LeaseAck;
  sig?: string;
  /** mesh-endpoint-http-propagation — the holder's advertised endpoints (pull RESPONSE). */
  endpoints?: unknown;
}

/**
 * U4.3 R-r2-1 — is this rejection abort-shaped (a cancelled dial), as opposed to a
 * real network/protocol failure? fetch rejects an aborted request with a DOMException
 * named 'AbortError' (AbortSignal.timeout yields 'TimeoutError', which is a REAL
 * per-attempt failure — but that abort fires only the merged signal, so the caller's
 * hedge-controller `signal.aborted` check already excludes it unless a winner also
 * confirmed, in which case neutrality is the correct call anyway).
 */
/**
 * planned-restart-keeps-lead §2 — a dial that failed on THIS machine's side before any byte left:
 * no route to the host, the network down, or the OS refusing the connection (macOS Local Network
 * permission answers EHOSTUNREACH or EPERM for a home-network address). A refused port
 * (ECONNREFUSED), a reset or a timeout is NOT local: the far side, or its absence, answered.
 */
export function isLocalRefusal(err: unknown): boolean {
  const codes = new Set(['EHOSTUNREACH', 'ENETUNREACH', 'EPERM', 'EACCES', 'ENETDOWN', 'EADDRNOTAVAIL', 'EHOSTDOWN']);
  let e: unknown = err;
  for (let depth = 0; e && typeof e === 'object' && depth < 4; depth++) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === 'string' && codes.has(code)) return true;
    const errors = (e as { errors?: unknown }).errors; // AggregateError from a dual-stack connect
    if (Array.isArray(errors) && errors.length > 0 && errors.every((x) => isLocalRefusal(x))) return true;
    e = (e as { cause?: unknown }).cause;
  }
  return false;
}

export function isAbortShapedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: unknown }).name;
  const code = (err as { code?: unknown }).code;
  return name === 'AbortError' || code === 'ABORT_ERR' || code === 20;
}
