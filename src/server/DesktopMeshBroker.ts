import { createHash, timingSafeEqual } from 'node:crypto';
import { mintDesktopLockedAssertion, mintDesktopOperatorAssertion } from '../core/DesktopOperatorAssertion.js';
import { sign as signMachinePayload } from '../core/MachineIdentity.js';
import type { PeerEndpointKind } from './peerUrlGuard.js';
import type { RopeResultRecorder } from './poolPeerFetch.js';
import { desktopPeerRopes, signedDesktopPeerFetch, type DesktopRope } from './desktopPeerRopeFetch.js';
import { peerKeyOrEmpty } from './machineAuth.js';

// E2E-PAIRING: EXEMPT — error text only: a final 403 anti-replay answer gets a fixed sentence instead of the generic refused text; no new route, status code, signing or admission change; covered through DesktopMeshBroker.begin by tests/unit/desktop-mesh-broker.test.ts
/** The fixed text a front shows when the target's anti-replay check refused a request. */
export const DESKTOP_REPLAY_REFUSED = 'Remote desktop request was refused by the target\'s replay check: it did not accept the request\'s number, time or one-time value (for example because requests arrived out of order). Try again.';

/** Longest the replay sniff may wait for a 403 body before keeping the generic text. */
export const REPLAY_SNIFF_MS = 1_000;
/** Most bytes the replay sniff keeps; a longer body is not the receiver's short answer. */
const REPLAY_SNIFF_BYTES = 1_024;
/** Most reads the sniff makes, so a stream of empty chunks cannot spin it. */
const REPLAY_SNIFF_READS = 64;
/** The receiver's own anti-replay answer starts with exactly this (src/server/machineAuth.ts). */
const REPLAY_ERROR_PREFIX = 'Anti-replay check failed: ';

/**
 * True only when a 403 body is, in full, the receiver's own anti-replay answer
 * (`{"error":"Anti-replay check failed: ..."}`). Keeps at most REPLAY_SNIFF_BYTES and
 * needs the whole body inside that, waits at most REPLAY_SNIFF_MS, never waits on
 * cancel, and never returns the body: the caller shows only a fixed sentence.
 */
async function isReplayRefusal(response: Response): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    reader = response.body?.getReader();
    if (!reader) return false;
    const active = reader;
    const read = (async (): Promise<string | null> => {
      const kept: Buffer[] = [];
      let size = 0;
      for (let reads = 0; reads < REPLAY_SNIFF_READS; reads++) {
        const { value, done } = await active.read();
        if (done) return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(kept, size)); // invalid UTF-8 throws: generic text
        if (!value || value.byteLength === 0) continue;
        if (size + value.byteLength > REPLAY_SNIFF_BYTES) return null; // too long to be the receiver's answer
        kept.push(Buffer.from(value)); // a copy: a small view must not pin a large allocation
        size += value.byteLength;
      }
      return null;
    })();
    read.catch(() => { /* @silent-fallback-ok — a read error after the sniff gave up changes nothing */ });
    const text = await Promise.race([read, new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), REPLAY_SNIFF_MS); })]);
    if (text === null) return false;
    const parsed = JSON.parse(text) as unknown;
    const error = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as { error?: unknown }).error : undefined;
    return typeof error === 'string' && error.startsWith(REPLAY_ERROR_PREFIX) && error.slice(REPLAY_ERROR_PREFIX.length).trim().length > 0;
  } catch {
    // @silent-fallback-ok — a locked, unreadable, cut or non-JSON body keeps the generic refused text.
    return false;
  } finally {
    if (timer) clearTimeout(timer);
    // Not awaited: a pending cancel must never hold the broker.
    try { reader?.cancel().catch(() => { /* @silent-fallback-ok — the body was only sniffed for a fixed word */ }); }
    catch { /* @silent-fallback-ok — cancel on a released reader changes nothing */ }
  }
}

interface DesktopPeer {
  machineId: string; url: string; kind: PeerEndpointKind;
  ropes?: DesktopRope[]; ropeRefusals?: Array<{ url: string; kind: PeerEndpointKind }>;
}
interface RemoteRequest {
  machineId: string;
  frontSessionDigest: string;
  targetSessionToken: string;
  expiresAtMs: number;
  timer: ReturnType<typeof setInterval>;
  inflight: Set<AbortController>;
}

export interface DesktopMeshBrokerDeps {
  selfMachineId: string;
  signingKeyPem: string;
  /** A peer's signing public key (PEM), from the machine registry: verifies a signed
   *  sequence refusal so the call is retried once. Absent → no retry. */
  peerSigningKey?: (machineId: string) => string | null | undefined;
  peers: () => DesktopPeer[];
  verifyFrontSession: (token: string) => boolean;
  now?: () => number;
  fetch?: typeof fetch;
  recordRopeResult?: RopeResultRecorder;
  /** Test seam for the per-rope TCP reachability check (defaults to a real connect). */
  ropeConnectCheck?: (url: string, timeoutMs: number) => Promise<boolean>;
  onForget?: (requestId: string) => void;
  /** A new front process waits out target delegated-session liveness from a
   * previous incarnation before admitting fresh pool reservations. */
  startupQuarantineMs?: number;
}

/** Which rope answered a post — read only for the stream-relay ticket. */
const ANSWERED_URL = Symbol('desktop-answered-url');

/** Dashboard front for remote desktop. It handles routing and PIN-session
 * attestation, while the target alone mints grants and encrypts the stream. */
export class DesktopMeshBroker {
  private readonly requests = new Map<string, RemoteRequest>();
  private readonly tickets = new Map<string, { requestId: string; url: string; expiresAtMs: number }>();
  private readonly now: () => number;
  private readonly doFetch: typeof fetch;
  private readonly admissionAfterMs: number;
  private pendingBegins = 0;
  private closed = false;

  constructor(private readonly d: DesktopMeshBrokerDeps) {
    this.now = d.now ?? Date.now;
    this.doFetch = d.fetch ?? fetch;
    this.admissionAfterMs = this.now() + (d.startupQuarantineMs ?? 25_000);
  }

  hasRequest(requestId: string): boolean { return this.requests.has(requestId); }
  signingKeyPem(): string { return this.d.signingKeyPem; }

  async begin(frontSessionToken: string, input: {
    machineId: string; browserPublicKey: string; browserEcdhPublicKey: string;
    browserNonce: string; videoCodec?: 'jpeg' | 'h264'; client?: 'app' | 'browser'; controlRecords?: boolean;
  }): Promise<{ requestId: string }> {
    if (!this.d.verifyFrontSession(frontSessionToken)) throw new Error('recent dashboard PIN session required');
    // Reserve at most three remote slots, including in-flight admissions. The
    // fourth slot is always held for this front's own physical desktop.
    if (this.closed || this.now() < this.admissionAfterMs || input.machineId === this.d.selfMachineId
      || this.requests.size + this.pendingBegins >= 3
      || typeof input.browserEcdhPublicKey !== 'string' || input.browserEcdhPublicKey.length > 256
      || (input.videoCodec !== undefined && input.videoCodec !== 'jpeg' && input.videoCodec !== 'h264')) {
      throw new Error('desktop target unavailable');
    }
    this.pendingBegins++;
    try {
    const peer = await this.peer(input.machineId);
    if (this.closed) throw new Error('desktop front closed');
    const assertion = mintDesktopOperatorAssertion({
      issuerMachineId: this.d.selfMachineId, targetMachineId: input.machineId,
      browserPublicKey: input.browserPublicKey, browserNonce: input.browserNonce,
      nowMs: this.now(), sign: canonical => signMachinePayload(canonical, this.d.signingKeyPem),
    });
    const result = await this.post(peer, '/api/desktop/operator-begin', {
      assertion, browserPublicKey: input.browserPublicKey,
      browserEcdhPublicKey: input.browserEcdhPublicKey,
      browserNonce: input.browserNonce, videoCodec: input.videoCodec ?? 'h264',
      client: input.client === 'app' ? 'app' : 'browser', controlRecords: input.controlRecords === true,
    });
    if (this.closed) throw new Error('desktop front closed');
    if (!/^[a-f0-9-]{36}$/i.test(String(result.requestId ?? ''))
      || typeof result.targetSessionToken !== 'string' || result.targetSessionToken.length < 32
      || result.targetSessionToken.length > 128 || this.requests.has(result.requestId as string)) {
      throw new Error('desktop target response invalid');
    }
    const requestId = result.requestId as string;
    const timer = setInterval(() => { void this.refresh(requestId, frontSessionToken); }, 5_000);
    timer.unref?.();
    this.requests.set(requestId, {
      machineId: input.machineId, frontSessionDigest: this.digest(frontSessionToken),
      targetSessionToken: result.targetSessionToken, expiresAtMs: this.now() + 10 * 60_000, timer,
      inflight: new Set(),
    });
    return { requestId };
    } finally {
      this.pendingBegins--;
    }
  }

  async control(frontSessionToken: string, requestId: string,
    operation: 'status' | 'cursor' | 'displays' | 'ticket' | 'resume' | 'revoke',
    payload?: Record<string, unknown>): Promise<Record<string, unknown>> {
    const row = this.request(frontSessionToken, requestId);
    if (operation === 'revoke') {
      // Stop is local and immediate. Peer discovery and target revocation are
      // best effort; a partition must never leave the front relay alive.
      this.forget(requestId);
      try {
        const peer = await this.peer(row.machineId);
        await this.post(peer, '/api/desktop/operator-command', {
          targetSessionToken: row.targetSessionToken, requestId, operation,
        });
      } catch {
        // @silent-fallback-ok — the relay is closed; target liveness expires
        // without keepalives even when target revocation cannot be delivered.
      }
      return { revoked: true };
    }
    const peer = await this.peer(row.machineId);
    if (this.requests.get(requestId) !== row || this.closed) throw new Error('desktop request unavailable');
    const controller = new AbortController();
    row.inflight.add(controller);
    let result: Record<string, unknown>;
    try {
      result = await this.post(peer, '/api/desktop/operator-command', {
        targetSessionToken: row.targetSessionToken, requestId, operation,
        ...(payload ? { payload } : {}),
      }, controller.signal);
    } finally { row.inflight.delete(controller); }
    // A Stop may have run while the target was answering. Never mint a fresh
    // relay ticket or report stale control state after local revocation.
    if (this.requests.get(requestId) !== row || this.closed) throw new Error('desktop request unavailable');
    if (operation === 'ticket') {
      if (result.machineId !== row.machineId || typeof result.ticket !== 'string'
        || result.ticket.length < 16 || result.ticket.length > 256) {
        throw new Error('desktop target ticket invalid');
      }
      // The relay connects to the rope that actually answered, not the first one listed.
      const answered = (result as Record<symbol, unknown>)[ANSWERED_URL];
      const answeredUrl = typeof answered === 'string' ? answered : peer.url;
      this.tickets.set(result.ticket, { requestId, url: answeredUrl, expiresAtMs: this.now() + 20_000 });
    }
    if (operation === 'status' && result.status === 'revoked') this.forget(requestId);
    return result;
  }

  /** Settings for one Mac, signed here because the PIN session is local here. */
  async locked(frontSessionToken: string, machineId: string,
    operation: 'locked-settings' | 'locked-disable', settings: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (this.closed || !this.d.verifyFrontSession(frontSessionToken)) throw new Error('recent dashboard PIN session required');
    const peer = await this.peer(machineId);
    const assertion = mintDesktopLockedAssertion({
      issuerMachineId: this.d.selfMachineId, targetMachineId: machineId, operation, settings,
      nowMs: this.now(), sign: canonical => signMachinePayload(canonical, this.d.signingKeyPem),
    });
    return this.post(peer, '/api/desktop/operator-locked', { assertion, settings });
  }

  /** Read-only and machine-authenticated; a dark peer is the caller's row. */
  async lockedStatus(machineId: string): Promise<Record<string, unknown>> {
    return this.post(await this.peer(machineId), '/api/desktop/operator-locked', { status: true });
  }

  /** A ticket is one-use at this relay and at the target. */
  consumeTicket(ticket: string): { requestId: string; url: string; machineId: string } | null {
    const row = this.tickets.get(ticket);
    this.tickets.delete(ticket);
    const request = row ? this.requests.get(row.requestId) : undefined;
    if (!row || this.now() >= row.expiresAtMs || !request) return null;
    // The target's id keys the stream relay's peer floor and its refusal check.
    return { requestId: row.requestId, url: row.url, machineId: request.machineId };
  }

  /** A target's signing public key (PEM) for the stream relay's refusal check. */
  peerSigningKey(machineId: string): string | null {
    return peerKeyOrEmpty(() => this.d.peerSigningKey?.(machineId)) || null;
  }

  close(): void {
    this.closed = true;
    for (const requestId of this.requests.keys()) this.forget(requestId);
  }

  private async refresh(requestId: string, frontSessionToken: string): Promise<void> {
    if (this.closed) return;
    const row = this.requests.get(requestId);
    if (!row) return;
    if (this.now() >= row.expiresAtMs || !this.d.verifyFrontSession(frontSessionToken)) {
      this.forget(requestId);
      // Losing the front PIN closes the relay now. Also tell the target to
      // revoke its grant; its liveness deadline is only the partition fallback.
      try {
        await this.post(await this.peer(row.machineId), '/api/desktop/operator-command', {
          targetSessionToken: row.targetSessionToken, requestId, operation: 'revoke',
        });
      } catch {
        // @silent-fallback-ok — relay is already closed, and the target
        // independently expires the delegated session after missed keepalives.
      }
      return;
    }
    try {
      const peer = await this.peer(row.machineId);
      if (this.closed || this.requests.get(requestId) !== row) return;
      const controller = new AbortController();
      row.inflight.add(controller);
      try {
        await this.post(peer, '/api/desktop/operator-keepalive', {
          targetSessionToken: row.targetSessionToken,
        }, controller.signal);
      } finally { row.inflight.delete(controller); }
    } catch {
      // @silent-fallback-ok — target's 20-second liveness expires closed after
      // a failed refresh; the next control call reports the failure directly.
    }
  }

  private request(frontSessionToken: string, requestId: string): RemoteRequest {
    const row = this.requests.get(requestId);
    if (this.closed || !row || !this.d.verifyFrontSession(frontSessionToken) || this.now() >= row.expiresAtMs
      || !this.equalDigest(this.digest(frontSessionToken), row.frontSessionDigest)) {
      throw new Error('desktop request unavailable');
    }
    return row;
  }

  private forget(requestId: string): void {
    const row = this.requests.get(requestId);
    if (row) {
      clearInterval(row.timer);
      for (const controller of row.inflight) controller.abort();
      row.inflight.clear();
    }
    this.requests.delete(requestId);
    if (row) this.d.onForget?.(requestId);
    for (const [ticket, entry] of this.tickets) if (entry.requestId === requestId) this.tickets.delete(ticket);
  }

  private async peer(machineId: string): Promise<DesktopPeer> {
    const peer = this.d.peers().find(candidate => candidate.machineId === machineId);
    if (!peer) throw new Error('desktop target unavailable');
    return peer;
  }

  private async post(peer: DesktopPeer, endpoint: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<Record<string, unknown>> {
    // Every rope in order, signed once: a rope is skipped only when the request
    // provably never reached a server; any HTTP reply is the target's answer.
    let response: Response;
    let rope: DesktopRope;
    try {
      ({ response, rope } = await signedDesktopPeerFetch({
        machineId: peer.machineId, ropes: desktopPeerRopes(peer), path: endpoint,
        selfMachineId: this.d.selfMachineId, signingKeyPem: this.d.signingKeyPem,
        peerPublicKeyPem: peerKeyOrEmpty(() => this.d.peerSigningKey?.(peer.machineId)), body,
        budgetMs: 3_000, connectCheckCapMs: 1_000, signal, record: this.d.recordRopeResult,
        fetchImpl: this.doFetch, now: this.now, connectCheck: this.d.ropeConnectCheck,
      }));
    } catch (error) {
      if (error instanceof Error && error.message === 'desktop-peer-unreachable') {
        throw new Error('desktop target unavailable');
      }
      throw error;
    }
    if (!response.ok) {
      if (response.status === 503) throw new Error('Remote desktop is unavailable on this machine.');
      // A replay refusal is not a permission answer: say so, so nobody hunts for an
      // authorization problem (2026-11-29: an hour lost to the generic text).
      if (response.status === 403 && await isReplayRefusal(response)) throw new Error(DESKTOP_REPLAY_REFUSED);
      throw new Error('Remote desktop request was refused by the target.');
    }
    const length = Number(response.headers.get('content-length'));
    if (Number.isFinite(length) && length > 8_192) throw new Error('desktop target response too large');
    const reader = response.body?.getReader();
    if (!reader) throw new Error('desktop target response empty');
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8_192) { await reader.cancel(); throw new Error('desktop target response too large'); }
      chunks.push(value);
    }
    const raw = Buffer.concat(chunks.map(chunk => Buffer.from(chunk)), size).toString('utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('desktop target response invalid');
    const reply = parsed as Record<string, unknown>;
    // Non-enumerable, so it never leaks into a caller's JSON reply.
    Object.defineProperty(reply, ANSWERED_URL, { value: rope.url, enumerable: false });
    return reply;
  }

  private digest(value: string): string { return createHash('sha256').update(value).digest('hex'); }
  private equalDigest(left: string, right: string): boolean {
    return timingSafeEqual(Buffer.from(left), Buffer.from(right));
  }
}
