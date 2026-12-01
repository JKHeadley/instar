/**
 * Machine-to-machine authentication middleware.
 *
 * Verifies inter-machine API requests using the 5-header scheme:
 *   X-Machine-Id:  Sender's machine ID (must be active in registry)
 *   X-Timestamp:   Unix seconds (within 30s window)
 *   X-Nonce:       16 random bytes, hex-encoded (never reused)
 *   X-Sequence:    Per-peer monotonic counter
 *   X-Signature:   Ed25519("machineId|timestamp|nonce|sequence|SHA256(body)")
 *
 * Also provides helper to sign outgoing requests.
 *
 * SEC-147 stage 1 (docs/specs/sec147-machine-auth-binding.md): a request may also
 * carry X-Signature-V2, which additionally binds the method, the path and the
 * receiving machine. When present it must verify, or the request is refused as
 * `binding-mismatch` with a rejection this machine signs. A request without it is
 * accepted exactly as before; nothing at this stage refuses the old form.
 *
 * Part of Phase 4 (secret sync infrastructure).
 */

import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { verify, sign } from '../core/MachineIdentity.js';
import type { MachineIdentityManager } from '../core/MachineIdentity.js';
import type { NonceStore } from '../core/NonceStore.js';
import type { SecurityLog } from '../core/SecurityLog.js';

// ── Types ──────────────────────────────────────────────────────────

export interface MachineAuthContext {
  /** The verified machine ID of the sender */
  machineId: string;
  /** The sequence number from this request */
  sequence: number;
}

/**
 * On a sequence refusal: record the refused nonce durably, then sign the refusal,
 * unless the startup grace is active or there is no signing key (§2.4). Returns
 * whether the refusal was signed.
 */
function signSequenceRefusal(
  res: { setHeader: (k: string, v: string) => unknown },
  deps: { nonceStore: { signingGraceActive?: () => boolean; recordRefusedNonceDurably?: (n: string) => boolean }; localMachineId?: string; localSigningKeyPem?: string; identityManager?: { loadSigningKey?: () => string } },
  f: { senderMachineId: string; nonce: string; bodyHash: string; refusedSequence: number; lastSeen: number },
): boolean {
  const store = deps.nonceStore;
  // §2.4: the wired key, else this machine's own key from its identity manager.
  let signingKeyPem = deps.localSigningKeyPem;
  if (!signingKeyPem) {
    try { signingKeyPem = deps.identityManager?.loadSigningKey?.(); } catch { /* @silent-fallback-ok: no readable key leaves the refusal unsigned, so the sender does not retry (today's behavior) */ }
  }
  if (!signingKeyPem || !deps.localMachineId) return false;
  if (typeof store.signingGraceActive !== 'function' || typeof store.recordRefusedNonceDurably !== 'function') return false;
  const correlationId = refusalCorrelationId(f.nonce);
  if (store.signingGraceActive()) {
    try { retryRecorder({ at: new Date().toISOString(), event: 'sequence-refusal-unsigned-grace', peer: f.senderMachineId, correlationId }); } catch { /* @silent-fallback-ok: a record failure never changes the refusal */ }
    return false;
  }
  if (!store.recordRefusedNonceDurably(f.nonce)) return false;
  try { retryRecorder({ at: new Date().toISOString(), event: 'sequence-refusal-signed', peer: f.senderMachineId, correlationId, refusedSequence: f.refusedSequence, lastSeen: f.lastSeen }); } catch { /* @silent-fallback-ok: a record failure never changes the refusal */ }
  try {
    const sig = sign(sequenceRefusalMessage({ receiverMachineId: deps.localMachineId, senderMachineId: f.senderMachineId, refusedNonce: f.nonce, bodyHash: f.bodyHash, refusedSequence: f.refusedSequence, lastSeen: f.lastSeen }), signingKeyPem);
    res.setHeader(MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER, `${deps.localMachineId}.${sig}`);
    res.setHeader(MACHINE_AUTH_LAST_SEEN_HEADER, String(f.lastSeen));
    return true;
  } catch {
    // @silent-fallback-ok: a signing failure leaves the refusal unsigned, so the sender does not retry (today's behavior)
    return false;
  }
}

export interface MachineAuthDeps {
  /** Machine identity manager (for registry lookups and key access) */
  identityManager: MachineIdentityManager;
  /** Nonce store for replay prevention */
  nonceStore: NonceStore;
  /** Security log for audit trail */
  securityLog: SecurityLog;
  /** This machine's ID (to reject self-requests) */
  localMachineId: string;
  /** Durable typed-refusal evidence for identity recovery. */
  onSignatureInvalid?: (machineId: string) => void;
  /** Any fully verified request resets the consecutive-refusal run. */
  onVerified?: (machineId: string, req: Request) => void;
  /**
   * This machine's Ed25519 signing key, used only to sign a `binding-mismatch`
   * rejection so the sender can tell it was refused unexecuted (SEC-147 §4).
   * Absent: the rejection is sent unsigned, which a sender never retries on.
   */
  localSigningKeyPem?: string;
}

// ── SEC-147: the binding signature ─────────────────────────────────

/** Header carrying the binding signature. */
export const MACHINE_AUTH_V2_HEADER = 'X-Signature-V2';
/** Header carrying a signed binding-mismatch rejection. */
export const MACHINE_AUTH_REJECT_HEADER = 'X-Machine-Auth-Reject';

/**
 * The bytes a binding signature covers. The domain prefix keeps a v2 signature
 * from ever verifying as the v1 message (`machineId|ts|nonce|seq|bodyHash`), a
 * mesh ack or a relay answer. `path` is the request target exactly as sent
 * (pathname plus search).
 */
export function machineAuthV2Message(f: {
  machineId: string; timestamp: string; nonce: string; sequence: string; bodyHash: string;
  method: string; path: string; recipientMachineId: string;
}): string {
  return `instar-machine-auth-v2|${f.machineId}|${f.timestamp}|${f.nonce}|${f.sequence}|${f.bodyHash}|${f.method.toUpperCase()}|${f.path}|${f.recipientMachineId}`;
}

/**
 * The bytes a binding-mismatch rejection covers. It names one delivery: the
 * nonce, the body hash and a hash of the binding signature that failed, so a
 * rejection cannot be reused for another request that shared a nonce.
 */
export function machineAuthRejectMessage(receiverMachineId: string, rejectedNonce: string, bodyHash: string, v2SignatureHash: string): string {
  return `instar-machine-auth-reject-v1|${receiverMachineId}|${rejectedNonce}|${bodyHash}|${v2SignatureHash}|binding-mismatch`;
}

/** Header carrying a signed sequence refusal (anti-replay-sender-retry §2.4). */
export const MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER = 'X-Machine-Auth-Sequence-Refusal';
/** Header carrying the receiver's high mark for this sender, covered by that signature. */
export const MACHINE_AUTH_LAST_SEEN_HEADER = 'X-Machine-Auth-Last-Seen';

/**
 * The bytes a sequence refusal covers. The domain prefix keeps it from verifying
 * as a request, a mesh ack, a relay answer or a binding-mismatch rejection. It
 * names one attempt (sender, nonce, body hash, sequence) and the receiver's high
 * mark for that sender.
 */
export function sequenceRefusalMessage(f: {
  receiverMachineId: string; senderMachineId: string; refusedNonce: string; bodyHash: string;
  refusedSequence: number; lastSeen: number;
}): string {
  return `instar-machine-auth-sequence-refusal-v1|${f.receiverMachineId}|${f.senderMachineId}|${f.refusedNonce}|${f.bodyHash}|${f.refusedSequence}|${f.lastSeen}`;
}

/** First 16 hex characters of sha256(nonce): the correlation id both sides record. */
export function refusalCorrelationId(nonce: string): string {
  return crypto.createHash('sha256').update(nonce).digest('hex').slice(0, 16);
}

/**
 * Verify a signed sequence refusal against the attempt that drew it. Only the
 * expected peer's own key counts, and the machine id in the header must be that
 * peer: a key is never looked up by the id in the header.
 */
export function verifySequenceRefusal(
  get: (name: string) => string | null | undefined,
  expectedPeer: { machineId: string; publicKeyPem: string },
  attempt: { selfMachineId: string; nonce: string; bodyHash: string; sequence: number },
): { ok: true; lastSeen: number } | { ok: false; reason: 'missing' | 'wrong-peer' | 'bad-last-seen' | 'bad-signature' } {
  const header = get(MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER);
  const lastSeenRaw = get(MACHINE_AUTH_LAST_SEEN_HEADER);
  if (!header || !lastSeenRaw) return { ok: false, reason: 'missing' };
  // No key means no retry, stated rather than left to crypto.verify throwing on ''.
  if (!expectedPeer.publicKeyPem) return { ok: false, reason: 'bad-signature' };
  const dot = header.indexOf('.');
  if (dot <= 0) return { ok: false, reason: 'missing' };
  const receiver = header.slice(0, dot);
  const signature = header.slice(dot + 1);
  if (receiver !== expectedPeer.machineId) return { ok: false, reason: 'wrong-peer' };
  if (!/^\d{1,16}$/.test(lastSeenRaw)) return { ok: false, reason: 'bad-last-seen' };
  const lastSeen = Number(lastSeenRaw);
  if (!Number.isSafeInteger(lastSeen)) return { ok: false, reason: 'bad-last-seen' };
  const message = sequenceRefusalMessage({ receiverMachineId: receiver, senderMachineId: attempt.selfMachineId, refusedNonce: attempt.nonce, bodyHash: attempt.bodyHash, refusedSequence: attempt.sequence, lastSeen });
  let good = false;
  try { good = verify(message, signature, expectedPeer.publicKeyPem); } catch { good = false; } // @silent-fallback-ok: an unverifiable refusal is reported as bad-signature, so no retry is unlocked
  return good ? { ok: true, lastSeen } : { ok: false, reason: 'bad-signature' };
}

/** The hash of a presented binding signature, as named in a rejection. */
export function v2SignatureHash(v2Signature: string): string {
  return crypto.createHash('sha256').update(v2Signature).digest('hex');
}

/** The request target to verify a binding against: Express keeps the mounted
 *  prefix in `originalUrl`; the raw WebSocket upgrade request has only `url`. */
export function requestTargetPath(req: { originalUrl?: string; url?: string }): string {
  return req.originalUrl ?? req.url ?? '';
}

/** Per-sender counts of what this receiver admitted and refused (SEC-147 §2). */
export interface MachineAuthFormCounts {
  v2Admitted: number;
  v1OnlyAdmitted: number;
  bindingMismatch: number;
  lastV2At: number | null;
}
const __formCounts = new Map<string, MachineAuthFormCounts>();
function countFor(machineId: string): MachineAuthFormCounts {
  let c = __formCounts.get(machineId);
  if (!c) { c = { v2Admitted: 0, v1OnlyAdmitted: 0, bindingMismatch: 0, lastV2At: null }; __formCounts.set(machineId, c); }
  return c;
}
/** A snapshot of the per-sender counts since this process started. */
export function machineAuthFormCounts(): Record<string, MachineAuthFormCounts> {
  const out: Record<string, MachineAuthFormCounts> = {};
  for (const [k, v] of __formCounts) out[k] = { ...v };
  return out;
}
/** Test-only: clear the counts. */
export function __resetMachineAuthFormCountsForTests(): void { __formCounts.clear(); }

// ── Middleware ──────────────────────────────────────────────────────

/**
 * Express middleware that authenticates machine-to-machine requests.
 *
 * On success, attaches `req.machineAuth` with the verified sender info.
 * On failure, responds with 401/403 and logs the event.
 */
export function machineAuthMiddleware(deps: MachineAuthDeps) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const machineId = req.headers['x-machine-id'] as string | undefined;
    const timestamp = req.headers['x-timestamp'] as string | undefined;
    const nonce = req.headers['x-nonce'] as string | undefined;
    const sequence = req.headers['x-sequence'] as string | undefined;
    const signature = req.headers['x-signature'] as string | undefined;

    // 1. All headers must be present
    if (!machineId || !timestamp || !nonce || !sequence || !signature) {
      res.status(401).json({ error: 'Missing machine authentication headers' });
      return;
    }

    // 2. Machine must be in registry and active
    const registry = deps.identityManager.loadRegistry();
    const entry = registry.machines[machineId];
    if (!entry || entry.status !== 'active') {
      deps.securityLog.append({
        event: 'auth_rejected',
        machineId,
        reason: entry ? `Machine status: ${entry.status}` : 'Unknown machine',
        ip: req.ip || req.socket.remoteAddress || 'unknown',
      });
      res.status(403).json({ error: 'Machine not authorized' });
      return;
    }

    // 3. Parse the anti-replay sequence, but do not consume it yet. An
    // unauthenticated request must never advance a legitimate peer's durable
    // watermark.
    const seqNum = parseInt(sequence, 10);
    if (isNaN(seqNum)) {
      res.status(400).json({ error: 'Invalid sequence number' });
      return;
    }

    // 4. Verify Ed25519 signature before mutating replay state.
    const bodyHash = crypto.createHash('sha256')
      .update(JSON.stringify(req.body) || '')
      .digest('hex');
    const signedMessage = `${machineId}|${timestamp}|${nonce}|${sequence}|${bodyHash}`;

    // Look up the machine's public signing key
    const publicKeyPem = deps.identityManager.getSigningPublicKeyPem(machineId);
    if (!publicKeyPem) {
      res.status(403).json({ error: 'Machine public key not found' });
      return;
    }

    try {
      const isValid = verify(signedMessage, signature, publicKeyPem);
      if (!isValid) {
        deps.securityLog.append({
          event: 'signature_invalid',
          machineId,
          ip: req.ip || req.socket.remoteAddress || 'unknown',
        });
        deps.onSignatureInvalid?.(machineId);
        res.status(403).json({ error: 'Invalid signature' });
        return;
      }
    } catch (err) {
      deps.securityLog.append({
        event: 'signature_error',
        machineId,
        error: err instanceof Error ? err.message : String(err),
        ip: req.ip || req.socket.remoteAddress || 'unknown',
      });
      res.status(403).json({ error: 'Signature verification failed' });
      return;
    }

    // 4b. SEC-147: a present binding signature must verify over this method,
    // this path and THIS machine. A failure is refused before any replay state is
    // claimed, and it is not key evidence against the sender (a misrouted or
    // replayed request says nothing about the sender's key), so
    // onSignatureInvalid is NOT called.
    const v2Signature = req.headers['x-signature-v2'] as string | undefined;
    if (v2Signature !== undefined) {
      const v2Message = machineAuthV2Message({
        machineId, timestamp, nonce, sequence, bodyHash,
        method: req.method ?? '', path: requestTargetPath(req), recipientMachineId: deps.localMachineId,
      });
      let bound = false;
      try { bound = verify(v2Message, v2Signature, publicKeyPem); } catch { bound = false; }
      if (!bound) {
        // A rejection is signed only for a delivery that could still have been
        // admitted: inside the window, nonce unseen, sequence ahead. An old or
        // already-run request gets the ordinary anti-replay answer, so a signed
        // rejection always means this delivery was refused unexecuted.
        const fresh = deps.nonceStore.check(parseInt(timestamp, 10) * 1000, nonce, seqNum, machineId);
        if (!fresh.valid) {
          const signedRefusal = fresh.code === 'sequence' && typeof fresh.lastSeen === 'number'
            && signSequenceRefusal(res, deps, { senderMachineId: machineId, nonce, bodyHash, refusedSequence: seqNum, lastSeen: fresh.lastSeen });
          deps.securityLog.append({ event: 'replay_detected', machineId, reason: fresh.reason, ip: req.ip || req.socket?.remoteAddress || 'unknown', ...(fresh.code === 'sequence' ? { correlationId: refusalCorrelationId(nonce), refusedSequence: seqNum, signedRefusal } : {}) });
          res.status(403).json({ error: `Anti-replay check failed: ${fresh.reason}` });
          return;
        }
        countFor(machineId).bindingMismatch += 1;
        deps.securityLog.append({
          event: 'binding_mismatch',
          machineId,
          method: req.method,
          path: requestTargetPath(req),
          ip: req.ip || req.socket?.remoteAddress || 'unknown',
        });
        if (deps.localSigningKeyPem) {
          try {
            res.setHeader(MACHINE_AUTH_REJECT_HEADER, `${deps.localMachineId}.${sign(machineAuthRejectMessage(deps.localMachineId, nonce, bodyHash, v2SignatureHash(v2Signature)), deps.localSigningKeyPem)}`);
          } catch { /* an unsigned rejection is never retried on; nothing else changes */ }
        }
        res.status(403).json({ error: 'binding-mismatch' });
        return;
      }
    }

    // 5. Only an authenticated request may consume nonce/sequence state.
    const nonceResult = deps.nonceStore.validate(
      parseInt(timestamp, 10) * 1000,
      nonce,
      seqNum,
      machineId,
    );
    if (!nonceResult.valid) {
      const signedRefusal = nonceResult.code === 'sequence' && typeof nonceResult.lastSeen === 'number'
        && signSequenceRefusal(res, deps, { senderMachineId: machineId, nonce, bodyHash, refusedSequence: seqNum, lastSeen: nonceResult.lastSeen });
      deps.securityLog.append({
        event: 'replay_detected',
        machineId,
        reason: nonceResult.reason,
        ip: req.ip || req.socket.remoteAddress || 'unknown',
        ...(nonceResult.code === 'sequence' ? { correlationId: refusalCorrelationId(nonce), refusedSequence: seqNum, signedRefusal } : {}),
      });
      res.status(403).json({ error: `Anti-replay check failed: ${nonceResult.reason}` });
      return;
    }

    const counts = countFor(machineId);
    if (v2Signature !== undefined) { counts.v2Admitted += 1; counts.lastV2At = Date.now(); }
    else counts.v1OnlyAdmitted += 1;

    // 6. All checks passed — attach auth context
    (req as any).machineAuth = {
      machineId,
      sequence: seqNum,
    } satisfies MachineAuthContext;

    deps.onVerified?.(machineId, req);

    next();
  };
}

// ── Request Signing ────────────────────────────────────────────────

export interface SignedHeaders {
  'X-Machine-Id': string;
  'X-Timestamp': string;
  'X-Nonce': string;
  'X-Sequence': string;
  'X-Signature': string;
}

/**
 * Process-global monotonic sequence for ALL machineAuth-signed outbound requests.
 *
 * The receiver's NonceStore tracks ONE monotonic sequence PER SENDING MACHINE
 * (src/core/NonceStore.ts) — so EVERY signed channel from this process (lease
 * broadcast, machine heartbeat, handoff, reply-marker, live-tail, …) MUST draw
 * from a single shared counter. They previously each used their own
 * `Date.now()`-seeded counter; the fast-firing heartbeat pushed the receiver's
 * per-machine watermark high while the slow lease counter stayed low, so every
 * lease broadcast was rejected as an out-of-order replay and the standby never
 * learned the holder (found live 2026-05-31:
 * `Sequence 1780200440053 <= last seen 1780200440744`). Seeding from `Date.now()`
 * keeps it monotonic across a process restart (wall-clock only advances), so the
 * receiver's persisted watermark from a prior run is never above our fresh seed.
 */
let __machineAuthSequence = Date.now();
/** The next process-global machineAuth sequence (strictly increasing). */
export function nextMachineAuthSequence(): number {
  // max(now, previous + 1): every process on a machine allocates near the clock,
  // so a second process (the instar machine CLI) and the server can no longer
  // leave each other's numbers an hour apart, and a clock stepped back never
  // makes the sequence go backwards (anti-replay-sender-retry §2.1).
  __machineAuthSequence = Math.max(Date.now(), __machineAuthSequence + 1);
  return __machineAuthSequence;
}

/**
 * Sign an outgoing request with machine credentials.
 *
 * @param machineId - This machine's ID
 * @param privateKeyPem - Ed25519 private key in PEM format
 * @param body - The request body (will be JSON stringified for hashing)
 * @param _legacySequence - IGNORED. Retained for signature compatibility with
 *   existing callers. The sequence is now drawn from the process-global
 *   `nextMachineAuthSequence()` so every channel shares one monotonic counter
 *   (see the note above — per-caller counters collided on the receiver's
 *   per-machine watermark). New callers may omit it.
 * @returns Headers to include in the request
 * @deprecated Send through `signedMachineFetch`, which retries a signed sequence refusal once.
 *   Kept only because the package re-exports it publicly; nothing in src/ may call it
 *   (tests/unit/anti-replay-no-bypass.test.ts).
 */
export function signRequest(
  machineId: string,
  privateKeyPem: string,
  body: unknown,
  _legacySequence?: number,
): SignedHeaders {
  const sequence = nextMachineAuthSequence();
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const nonce = crypto.randomBytes(16).toString('hex');
  const bodyHash = crypto.createHash('sha256')
    .update(JSON.stringify(body) || '')
    .digest('hex');

  const message = `${machineId}|${timestamp}|${nonce}|${sequence}|${bodyHash}`;
  const sig = sign(message, privateKeyPem);

  return {
    'X-Machine-Id': machineId,
    'X-Timestamp': timestamp,
    'X-Nonce': nonce,
    'X-Sequence': sequence.toString(),
    'X-Signature': sig,
  };
}

/** The fetch API's Response (this module also imports Express's Response type). */
type FetchResponse = globalThis.Response;

// ── anti-replay-sender-retry: one shared signed-fetch helper ──────────────────
//
// Every machine-signed fetch goes through signedMachineFetch. When the receiver
// answers with a SIGNED sequence refusal for this exact attempt (§2.4), the helper
// retries exactly once, above the receiver's signed high mark for this peer only.

/** Per-destination floors learned from verified refusals (§2.1), expiring after 10 minutes. */
const PEER_FLOOR_TTL_MS = 10 * 60_000;
const peerFloors = new Map<string, { floor: number; learnedAt: number }>();
/** Headroom kept below MAX_SAFE_INTEGER for a peer-reported high mark (§2.1). */
const FLOOR_HEADROOM = 2 ** 32;

/** Next sequence for a request signed for one destination: above the shared counter and that peer's floor. */
export function nextSequenceFor(peerMachineId: string, now: number = Date.now()): number {
  const shared = nextMachineAuthSequence();
  const f = peerFloors.get(peerMachineId);
  if (!f) return shared;
  if (now - f.learnedAt >= PEER_FLOOR_TTL_MS) { peerFloors.delete(peerMachineId); return shared; }
  const seq = Math.max(shared, f.floor + 1);
  f.floor = seq;
  return seq;
}

/** Learn a verified high mark for one peer. False when it is out of range (no retry). */
export function learnPeerFloor(peerMachineId: string, lastSeen: number, now: number = Date.now()): boolean {
  if (!Number.isSafeInteger(lastSeen) || lastSeen < 0 || lastSeen + 1 >= Number.MAX_SAFE_INTEGER - FLOOR_HEADROOM) return false;
  const cur = peerFloors.get(peerMachineId);
  peerFloors.set(peerMachineId, { floor: Math.max(lastSeen, cur && now - cur.learnedAt < PEER_FLOOR_TTL_MS ? cur.floor : 0), learnedAt: now });
  return true;
}

/** Test seam. */
export function __resetPeerFloors(): void { peerFloors.clear(); }

/** Sign one attempt for a destination: the v1 headers over the exact body string sent. */
export function signRequestFor(selfMachineId: string, privateKeyPem: string, peerMachineId: string, bodyString: string): SignedHeaders {
  const sequence = nextSequenceFor(peerMachineId);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const nonce = crypto.randomBytes(16).toString('hex');
  const bodyHash = crypto.createHash('sha256').update(bodyString).digest('hex');
  const sig = sign(`${selfMachineId}|${timestamp}|${nonce}|${sequence}|${bodyHash}`, privateKeyPem);
  return { 'X-Machine-Id': selfMachineId, 'X-Timestamp': timestamp, 'X-Nonce': nonce, 'X-Sequence': String(sequence), 'X-Signature': sig };
}

export type MachineAuthRetryEvent =
  | 'refusal-verified' | 'retried' | 'retry-accepted' | 'retry-refused' | 'retry-error'
  | 'unsigned-refusal' | 'skipped-aborted' | 'lastseen-out-of-range' | 'retry-prepare-failed';

/** Where retry records go (`logs/machine-auth-retries.jsonl`); wired at boot, a no-op until then. */
let retryRecorder: (row: Record<string, unknown>) => void = () => {};
export function configureMachineAuthRetryRecorder(fn: (row: Record<string, unknown>) => void): void { retryRecorder = fn; }

/** Record one retry outcome. Exported for the WebSocket stream relay, whose dial is not a fetch. */
export function recordMachineAuthRetry(event: MachineAuthRetryEvent, f: { peer: string; url: string; correlationId?: string; status?: number; detail?: string }): void { recordRetry(event, f); }

function recordRetry(event: MachineAuthRetryEvent, f: { peer: string; url: string; correlationId?: string; status?: number; detail?: string }): void {
  let pathOnly = f.url;
  try { pathOnly = new URL(f.url).pathname; } catch { /* @silent-fallback-ok: a malformed url is recorded as given */ }
  try { retryRecorder({ at: new Date().toISOString(), event, peer: f.peer, path: pathOnly, ...(f.correlationId ? { correlationId: f.correlationId } : {}), ...(f.status !== undefined ? { status: f.status } : {}), ...(f.detail ? { detail: f.detail } : {}) }); } catch { /* @silent-fallback-ok: a record failure never changes the send */ }
}

/**
 * A peer's signing key for refusal verification, or '' when the lookup throws (an unreadable
 * identity file). An empty key means the call is sent without a retry, never a failed send.
 */
export function peerKeyOrEmpty(lookup: () => string | null | undefined): string {
  try { return lookup() ?? ''; } catch { return ''; } // @silent-fallback-ok: no key → no retry; the send itself proceeds unchanged
}

export interface SignedMachineFetchInput {
  url: string;
  selfMachineId: string;
  signingKeyPem: string;
  expectedPeer: { machineId: string; publicKeyPem: string };
  /** Called once per attempt, before signing; returns the JSON body (never undefined; an empty body is {}). */
  build: () => { body: unknown };
  /** Extra headers, signal, redirect. The helper always sends POST. */
  init?: Omit<RequestInit, 'body' | 'method'> & { headers?: Record<string, string> };
  fetchImpl?: (url: string, init: RequestInit) => Promise<FetchResponse>;
  /**
   * The whole call's time budget, across the first attempt and its retry, combined with
   * init.signal. The retry gets only what is left, and is skipped when less than a quarter
   * of the budget remains, so a caller's timeout (a lease TTL horizon, a P19 brake) is never
   * stretched by the retry.
   */
  attemptTimeoutMs?: number;
  /** Checked after a refusal verifies, just before the retry is sent. */
  mayRetry?: () => boolean;
}

/**
 * POST a machine-signed request. On a 403 carrying a signed sequence refusal for
 * this exact attempt, retry once above the receiver's high mark for this peer.
 * Returns the response and the headers actually sent on the attempt that
 * produced it (callers check replies against that nonce).
 */
export async function signedMachineFetch(input: SignedMachineFetchInput): Promise<{ response: FetchResponse; headers: SignedHeaders; retried: boolean }> {
  const doFetch = input.fetchImpl ?? ((u: string, i: RequestInit) => fetch(u, i));
  const peer = input.expectedPeer.machineId;
  // prepare() runs build() and signs, synchronously; send() does the network call.
  // They are separate so a failed retry preparation can return the first refusal untouched.
  const startedAt = performance.now();
  const budgetLeft = (): number | null => (input.attemptTimeoutMs ? input.attemptTimeoutMs - (performance.now() - startedAt) : null);
  const prepare = (): { init: RequestInit; headers: SignedHeaders; bodyString: string } => {
    const built = input.build();
    const bodyString = JSON.stringify(built.body === undefined ? {} : built.body);
    const headers = signRequestFor(input.selfMachineId, input.signingKeyPem, peer, bodyString);
    const left = budgetLeft();
    const signals = [input.init?.signal, left !== null ? AbortSignal.timeout(Math.max(1, Math.ceil(left))) : undefined].filter((s): s is AbortSignal => !!s);
    const init: RequestInit = {
      ...input.init,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(input.init?.headers ?? {}), ...headers },
      body: bodyString,
      ...(signals.length ? { signal: signals.length === 1 ? signals[0] : AbortSignal.any(signals) } : {}),
    };
    return { init, headers, bodyString };
  };
  const attempt = async (): Promise<{ response: FetchResponse; headers: SignedHeaders; bodyString: string }> => {
    const p = prepare();
    return { response: await doFetch(input.url, p.init), headers: p.headers, bodyString: p.bodyString };
  };

  const first = await attempt();
  if (first.response.status !== 403) return { response: first.response, headers: first.headers, retried: false };
  // An injected fetch or adapter may hand back a response without a header set; that
  // carries no signed refusal, so it takes the caller's existing failure path.
  const header = (r: FetchResponse, n: string): string | null => (typeof r.headers?.get === 'function' ? r.headers.get(n) : null);
  const bodyHash = crypto.createHash('sha256').update(first.bodyString).digest('hex');
  const verdict = verifySequenceRefusal((n) => header(first.response, n), input.expectedPeer, {
    selfMachineId: input.selfMachineId, nonce: first.headers['X-Nonce'], bodyHash, sequence: Number(first.headers['X-Sequence']),
  });
  const correlationId = refusalCorrelationId(first.headers['X-Nonce']);
  if (!verdict.ok) {
    if (verdict.reason !== 'missing' || header(first.response, MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER)) recordRetry('unsigned-refusal', { peer, url: input.url, correlationId, detail: verdict.reason });
    return { response: first.response, headers: first.headers, retried: false };
  }
  recordRetry('refusal-verified', { peer, url: input.url, correlationId });
  if (!learnPeerFloor(peer, verdict.lastSeen)) {
    recordRetry('lastseen-out-of-range', { peer, url: input.url, correlationId });
    return { response: first.response, headers: first.headers, retried: false };
  }
  if (input.init?.signal?.aborted || (input.mayRetry && !input.mayRetry())) {
    recordRetry('skipped-aborted', { peer, url: input.url, correlationId });
    return { response: first.response, headers: first.headers, retried: false };
  }
  const left = budgetLeft();
  if (left !== null && input.attemptTimeoutMs && left < input.attemptTimeoutMs / 4) {
    recordRetry('skipped-aborted', { peer, url: input.url, correlationId, detail: 'budget' });
    return { response: first.response, headers: first.headers, retried: false };
  }
  // Prepare first: a throw from build() or signing returns the original refusal untouched.
  // `retried` is recorded only once the retry is ready, so every `retried` row ends in
  // exactly one of retry-accepted / retry-refused / retry-error (spec §2.7).
  let prepared: { init: RequestInit; headers: SignedHeaders };
  try {
    prepared = prepare();
  } catch (error) {
    // @silent-fallback-ok: a failed preparation is recorded and the caller gets the original refusal, its existing failure path
    recordRetry('retry-prepare-failed', { peer, url: input.url, correlationId, detail: error instanceof Error ? error.name : 'error' });
    return { response: first.response, headers: first.headers, retried: false };
  }
  recordRetry('retried', { peer, url: input.url, correlationId });
  // Only now release the refused body, then send the retry.
  void first.response.body?.cancel().catch(() => undefined);
  let second: { response: FetchResponse; headers: SignedHeaders };
  try {
    second = { response: await doFetch(input.url, prepared.init), headers: prepared.headers };
  } catch (error) {
    recordRetry('retry-error', { peer, url: input.url, correlationId, detail: error instanceof Error ? error.name : 'error' });
    throw error;
  }
  recordRetry(second.response.ok ? 'retry-accepted' : 'retry-refused', { peer, url: input.url, correlationId, status: second.response.status, ...(second.response.status === 403 && header(second.response, MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER) ? { detail: 'second-sequence-refusal' } : {}) });
  return { response: second.response, headers: second.headers, retried: true };
}

// ── multi-transport-mesh-comms — freshness-bound accept-ack (Decision 9) ──────
// The receiver signs an `ack` proving it (a) is the expected peer, (b) folded the
// caller's CURRENT lease (observedEpoch), and (c) is answering THIS request (the
// echoed reqNonce). Domain-separated under `mesh-ack-v1|` so an ack signature can
// never be replayed as a request signature (the request message format is
// `machineId|ts|nonce|seq|bodyHash`, which never starts with `mesh-ack-v1|`).

/** The signed body of an accept-ack. `reqNonce` echoes the caller's challenge. */
export interface LeaseAck {
  machineId: string;
  reqNonce: string;
  observedEpoch: number;
}

/** Canonical, domain-separated message bytes for an accept-ack. */
function leaseAckMessage(ack: LeaseAck): string {
  return `mesh-ack-v1|${ack.machineId}|${ack.reqNonce}|${ack.observedEpoch}`;
}

// ── messages-reach-renamed-sessions §D: signed relay ack / nack ─────────────
// A relay response is otherwise unsigned, so a proxy, a tunnel edge or another
// server on a reused address could answer. Only a signature from the intended
// machine, over this message id and this request's nonce, proves who answered.
// Domain-separated (`relay-ack-v1|`, `relay-nack-v1|`) like `mesh-ack-v1|`.

export interface RelayAnswer {
  machineId: string;
  messageId: string;
  reqNonce: string;
  /** Present on a refusal (nack): the stable refusal code. */
  code?: string;
}

function relayAnswerMessage(a: RelayAnswer): string {
  return a.code === undefined
    ? `relay-ack-v1|${a.machineId}|${a.messageId}|${a.reqNonce}`
    : `relay-nack-v1|${a.machineId}|${a.messageId}|${a.reqNonce}|${a.code}`;
}

/** Receiver-side: sign a relay ack (no code) or nack (with code). */
export function signRelayAnswer(answer: RelayAnswer, privateKeyPem: string): string {
  return sign(relayAnswerMessage(answer), privateKeyPem);
}

/**
 * Sender-side: 'ack' or 'nack' only when the answer is signed by the expected
 * machine, for this message id and this request's nonce; otherwise false.
 */
export function verifyRelayAnswer(
  answer: RelayAnswer | undefined,
  sig: string | undefined,
  expectedMachineId: string,
  messageId: string,
  sentReqNonce: string,
  peerPublicKeyPem: string,
): 'ack' | 'nack' | false {
  if (!answer || !sig || typeof answer !== 'object') return false;
  if (answer.machineId !== expectedMachineId || answer.messageId !== messageId || answer.reqNonce !== sentReqNonce) return false;
  if (answer.code !== undefined && (typeof answer.code !== 'string' || !/^[a-z0-9-]{1,64}$/.test(answer.code))) return false;
  try {
    if (!verify(relayAnswerMessage(answer), sig, peerPublicKeyPem)) return false;
  } catch { return false; } // @silent-fallback-ok: an unverifiable answer is no proof; the caller tries the next address
  return answer.code === undefined ? 'ack' : 'nack';
}

/** Receiver-side: sign an accept-ack with this machine's private key. */
export function signLeaseAck(ack: LeaseAck, privateKeyPem: string): string {
  return sign(leaseAckMessage(ack), privateKeyPem);
}

/**
 * Caller-side: verify an accept-ack is fresh + from the expected peer + confirms
 * OUR epoch. Returns 'confirmed' (fold of our lease), 'higher-epoch' (a real
 * takeover — stand down, do NOT confirm), or false (replay / wrong responder /
 * bad sig / stale nonce → FAILED rope, fail-closed).
 */
export function verifyLeaseAck(
  ack: LeaseAck | undefined,
  sig: string | undefined,
  expectedPeerId: string,
  sentReqNonce: string,
  sentEpoch: number,
  peerPublicKeyPem: string,
): 'confirmed' | 'higher-epoch' | false {
  if (!ack || !sig) return false;
  if (typeof ack.machineId !== 'string' || typeof ack.reqNonce !== 'string' || typeof ack.observedEpoch !== 'number') {
    return false;
  }
  if (ack.machineId !== expectedPeerId) return false; // responder identity
  if (ack.reqNonce !== sentReqNonce) return false; // freshness — defeats recorded-ack replay
  let sigOk = false;
  try {
    sigOk = verify(leaseAckMessage(ack), sig, peerPublicKeyPem);
  } catch {
    // @silent-fallback-ok: a signature-verify throw ⇒ unverified ⇒ FAILED rope
    // (fail-closed — never a false confirmation; the caller treats it as unreachable).
    sigOk = false;
  }
  if (!sigOk) return false;
  if (ack.observedEpoch === sentEpoch) return 'confirmed';
  if (ack.observedEpoch > sentEpoch) return 'higher-epoch';
  return false; // a lower folded epoch never confirms our renewal
}

/**
 * Caller-side (PULL): verify an accept-ack proves the responder is the expected
 * peer AND is answering THIS request — WITHOUT epoch-equality (a pull reads the
 * peer's lease, it does not fold ours). Used by /api/lease/pull. Returns true iff
 * sig verifies + machineId matches + reqNonce echoes our challenge.
 */
export function verifyLeaseAckIdentity(
  ack: LeaseAck | undefined,
  sig: string | undefined,
  expectedPeerId: string,
  sentReqNonce: string,
  peerPublicKeyPem: string,
): boolean {
  if (!ack || !sig) return false;
  if (typeof ack.machineId !== 'string' || typeof ack.reqNonce !== 'string') return false;
  if (ack.machineId !== expectedPeerId) return false;
  if (ack.reqNonce !== sentReqNonce) return false;
  // E2E-PAIRING: EXEMPT — this commit is comment-only (@silent-fallback-ok ratchet tags);
  // it adds NO new route. The accept-ack routes shipped in the prior commit (1cd2618e)
  // with their integration tests (tests/integration/mesh-accept-ack.test.ts).
  try {
    return verify(leaseAckMessage(ack), sig, peerPublicKeyPem);
  } catch {
    // @silent-fallback-ok: a verify throw ⇒ identity unproven ⇒ FAILED rope (fail-closed).
    return false;
  }
}

/** Caller-side: mint a fresh challenge nonce (Decision 9 — crypto.randomBytes(16) hex). */
export function newReqNonce(): string {
  return crypto.randomBytes(16).toString('hex');
}

// ── Challenge-Response ─────────────────────────────────────────────

export interface Challenge {
  /** Random 32-byte challenge, hex-encoded */
  challenge: string;
  /** When this challenge expires */
  expiresAt: number;
  /** Whether this challenge has been consumed */
  consumed: boolean;
}

/**
 * Manages challenge-response for high-value endpoints.
 * Challenges are single-use, expire after 10 seconds.
 */
export class ChallengeStore {
  private challenges = new Map<string, Challenge>();
  private cleanupTimer: ReturnType<typeof setInterval>;

  constructor() {
    // Clean up expired challenges every 30 seconds
    this.cleanupTimer = setInterval(() => this.cleanup(), 30_000);
    if (this.cleanupTimer.unref) this.cleanupTimer.unref();
  }

  /** Generate a new challenge. Returns the challenge string. */
  generate(): Challenge {
    const challenge: Challenge = {
      challenge: crypto.randomBytes(32).toString('hex'),
      expiresAt: Date.now() + 10_000, // 10 seconds
      consumed: false,
    };
    this.challenges.set(challenge.challenge, challenge);
    return challenge;
  }

  /**
   * Consume a challenge. Returns true if the challenge was valid and unconsumed.
   * The challenge is marked as consumed and cannot be reused.
   */
  consume(challengeStr: string): boolean {
    const challenge = this.challenges.get(challengeStr);
    if (!challenge) return false;
    if (challenge.consumed) return false;
    if (Date.now() > challenge.expiresAt) {
      this.challenges.delete(challengeStr);
      return false;
    }
    challenge.consumed = true;
    this.challenges.delete(challengeStr);
    return true;
  }

  /** Clean up expired challenges. */
  private cleanup(): void {
    const now = Date.now();
    for (const [key, challenge] of this.challenges) {
      if (now > challenge.expiresAt) {
        this.challenges.delete(key);
      }
    }
  }

  /** Stop the cleanup timer. */
  destroy(): void {
    clearInterval(this.cleanupTimer);
  }
}
