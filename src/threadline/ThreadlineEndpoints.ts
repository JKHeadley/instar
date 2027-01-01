/**
 * ThreadlineEndpoints — HTTP route handlers for the Threadline protocol.
 *
 * Routes:
 *   GET  /threadline/health              — Health check + version
 *   POST /threadline/handshake/hello     — Initiate handshake (unauthenticated)
 *   POST /threadline/handshake/confirm   — Complete handshake (unauthenticated)
 *   POST /threadline/messages/receive    — Receive a message (authenticated)
 *   GET  /threadline/messages/thread/:id — Get thread messages (authenticated)
 *   GET  /threadline/blobs/:id           — Fetch blob content (authenticated)
 *
 * Authentication: Threadline-Relay token + signed headers for authenticated routes.
 * Content-Type: application/threadline+json; version=1.0
 *
 * Part of Threadline Protocol Phase 3.
 */

import { invitePinsAt } from './InvitePins.js';
import { parseKindedAck } from './requiredAck.js';
import { Router } from 'express';
import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { bearerMatches } from '../server/middleware.js';
import type { HandshakeManager, HelloPayload, ConfirmPayload } from './HandshakeManager.js';
import type { ThreadlineRouter } from './ThreadlineRouter.js';
import { verify } from './ThreadlineCrypto.js';
import { IdentityManager } from './client/IdentityManager.js';
import { recordInboundAck, type InboundAckDeps } from './recordInboundAck.js';
import { isAutoAckBody, autoAckBodyRecognition, dropRefusalNotice } from './autoAck.js';
import { wireTypeOf } from './PeerUserMeantJudge.js';
import { computeFingerprint } from './client/MessageEncryptor.js';
import { recordThreadMessage } from './recordThreadMessage.js';
import { honorPeerThreadSync, serveBackfill, type SymmetryDeps } from './threadSymmetry.js';
import { type ThreadSync } from './threadDigest.js';
import { buildResentNotice, type InboundIdLedger } from './InboundIdLedger.js';
import { recordDuplicateAck } from './inboundIdLedgerWiring.js';
import { decideHttpPeerAdmission, countHttpPeerAdmission, type HttpPeerTrustDeps } from './httpPeerTrust.js';

/**
 * Robustness Phase 2 (D-B/D-D) dependencies for the canonical-history surfaces on
 * the verified E2E relay inbound path: the append funnel, the canonical log, the
 * conversation store (for symmetry state + participant-scoped backfill auth), and
 * the bounded Attention surface. Optional — absent in tests / when threadline is
 * disabled. Structurally the SymmetryDeps the symmetry helpers consume.
 */
export type CanonicalHistoryDeps = SymmetryDeps;

/** Express request augmented with the threadlineAuth-verified peer fingerprint (SA1). */
interface VerifiedRequest extends Request {
  /** fingerprint = derive(identityPub the signature verified against) — NEVER a name/body claim. */
  threadlineVerifiedFingerprint?: string;
}

// ── Types ────────────────────────────────────────────────────────────

export interface ThreadlineError {
  error: {
    code: string;
    message: string;
    retryable: boolean;
    retryAfterSeconds?: number;
  };
}

export interface ThreadlineEndpointsConfig {
  /** Agent-wide operational view. Local-only health probes omit it to avoid recursive peer reads. */
  agentRelayStatus?: () => Promise<import('./agentRelayStatus.js').AgentRelayStatus>;
  agentRelayAuthToken?: string;
  /** Name of this agent */
  localAgent: string;
  /**
   * peer-conversation-homebase-topic §2.6: posts a verified peer's user-meant message on an
   * unbound conversation into that peer's own topic. Optional; absent ⇒ no post (as before).
   */
  peerHomebaseRelay?: {
    relayInbound(input: { threadId: string; peers: Array<string | undefined | null>; senderName: string; text: string; messageType?: string | null }): Promise<{ posted: boolean }>;
  };
  /** Is this conversation already bound to a topic (then TopicLinkageHandler owns its posts)? */
  conversationBound?: (threadId: string) => boolean;
  /**
   * HTTP peer trust (docs/specs/threadline-http-peer-trust.md): the trust source the
   * receive path consults before a message reaches the router. Absent ⇒ no trust
   * source: every sender is refused (fails closed).
   */
  httpPeerTrust?: HttpPeerTrustDeps;
  /**
   * Direct peer protocol switch (docs/specs/threadline-http-peer-trust.md §0): whether
   * the open handshake, receive, backfill and blob routes answer at all. No Instar code
   * uses them (peers talk over the relay), so they are CLOSED unless this returns true.
   * Absent ⇒ closed. Health is not affected.
   */
  directPeerProtocol?: () => boolean;
  /** Threadline protocol version */
  version: string;
  /** Agent state directory — used to resolve the canonical routing identity for /threadline/health */
  stateDir: string;
  /**
   * Secure A2A Verified Pairing (§3.6): a callback returning the count of
   * mutual-verified pairings, surfaced on /threadline/health as
   * `mutualVerifiedCount`. Optional — when absent the field is omitted (legacy
   * behavior). Threaded in from the route factory where the trust manager lives;
   * the relay-server router itself has no trust-manager access.
   */
  mutualVerifiedCount?: () => number;
  /**
   * A2A local-route signed envelope §8: the receiver's live mode, advertised
   * on /threadline/health as `localEnvelopeSignature: { version, mode }`. A
   * same-machine sender reads the field's presence as "this receiver
   * understands X-Instar-Require-Signature". Absent ⇒ the field is omitted.
   */
  localEnvelopeSignatureMode?: () => 'off' | 'dry-run' | 'enforcing';
  /**
   * Live relay connection state for `/threadline/health`.
   *
   * Returns null when NO relay client exists in this process — relay disabled, or
   * the standalone listener daemon owns the connection. Null therefore means "not
   * applicable here", NOT "down", and must never be reported as a fault.
   *
   * Two inputs are needed and neither is sufficient alone. `connectionState` gives
   * the live up/down but cannot distinguish a drop that WILL retry from a
   * `displaced` one whose reconnect is disarmed for the life of the process —
   * and that distinction is the whole point, because the terminal case never
   * self-heals. `lastEvent.terminal` supplies it. Optional: when absent the
   * handler reports `not-configured` and the legacy response shape is preserved.
   */
  relayStatus?: () => {
    connectionState: string;
    lastEvent: { event: string; ts: string; terminal: boolean } | null;
    /**
     * True while this machine is deliberately off the relay because another of
     * its machines holds the serving lease (ACT-1306 a). Not a fault: nothing
     * retries, and the awake machine holds the connection.
     */
    standby?: boolean;
    /**
     * True while this machine's pairing policy withholds the relay
     * (docs/specs/threadline-machine-local-pairing-policy.md). Reported as the single non-secret
     * value `withheld-by-policy`; no policy detail crosses the public route.
     */
    withheldByPolicy?: boolean;
  } | null;
  /**
   * The live inbound-id ledger (docs/specs/a2a-inbound-id-ledger.md), late-bound.
   * Null/absent ⇒ dark: no dedup, no capability advertised.
   */
  inboundIdLedger?: () => InboundIdLedger | null;
  /** True while the listener daemon owns inbound relay handling (no capability then). */
  inboundIdLedgerDaemonDeferred?: () => boolean;
  /**
   * a2a-single-agent-identity §1.1: true while this machine boots in the
   * `identity-not-provisioned` posture (a joined machine with no agent identity — the relay
   * connection is not attempted; `fingerprint` is absent). Reported as relay state
   * `not-provisioned` so a reader never mistakes it for a dropped connection.
   */
  identityNotProvisioned?: () => boolean;
  /**
   * a2a-single-agent-identity §2.2: the continuous cross-machine identity check's health —
   * `{state, connectedAs, siblingsPublish, cannotTellRounds, lastCheckedAt}`. Absent → omitted.
   */
  identityCoherence?: () => Record<string, unknown> | null;
}

/**
 * §3: advertise `inbound-id-ledger` (and protocolVersion 2) only while the
 * lookup is operational — table open, no DB-error cooldown or breaker — and the
 * relay is not daemon-deferred. Evaluated per probe.
 */
export function inboundIdLedgerAdvertised(config: Pick<ThreadlineEndpointsConfig, 'inboundIdLedger' | 'inboundIdLedgerDaemonDeferred'>): boolean {
  try {
    if (config.inboundIdLedgerDaemonDeferred?.()) return false;
    const ledger = config.inboundIdLedger?.() ?? null;
    return !!ledger && ledger.isOperational();
  } catch {
    return false;
  }
}

/** What `/threadline/health` reports about the relay. Code-defined, never peer text. */
export type RelayHealthState =
  | 'connected'
  | 'disconnected'
  | 'standby'
  | 'displaced'
  | 'never-connected'
  | 'not-configured'
  /** a2a-single-agent-identity §1.1: no agent identity on this joined machine; adoption is running. */
  | 'not-provisioned'
  /**
   * docs/specs/threadline-machine-local-pairing-policy.md: this machine's pairing policy keeps the
   * relay closed on purpose (an enrolled machine that is not a standby). Recovers by itself when the
   * lease returns to a machine that may hold the relay, or the policy relaxes. The ONE value the
   * public route discloses about the policy.
   */
  | 'withheld-by-policy';

/**
 * Map live relay state onto the health response. Extracted as a pure function so
 * the decision boundary is testable without standing up an HTTP server.
 *
 * `recoverable` is the field a reader actually acts on: a `disconnected` relay
 * self-heals via the client's backoff, whereas a `displaced` one has reconnect
 * disarmed for the life of the process and needs a restart. Reporting both as
 * merely "down" would understate a permanent outage as a transient blip.
 *
 * NOTE what is deliberately NOT reported: the relay's raw `reason` string.
 * `/threadline/health` is UNAUTHENTICATED, and that string is peer-influenced
 * text. Only a code-defined state, a boolean, and an ISO timestamp cross this
 * boundary. The full reason stays in the durable log and the server console,
 * which are already the place the operator reads for detail.
 */
export function resolveRelayHealth(
  relayStatus: ThreadlineEndpointsConfig['relayStatus'],
  identityNotProvisioned?: ThreadlineEndpointsConfig['identityNotProvisioned'],
): {
  status: 'ok' | 'degraded' | 'error';
  report: { state: RelayHealthState; recoverable: boolean; since?: string };
} {
  // §1.1: an unprovisioned machine never attempted the connection. That is a NAMED posture
  // (adoption is running, the item names the lever), not a drop — reported before the live
  // state so a stale client object can never make it read as `never-connected`.
  try {
    if (identityNotProvisioned?.()) return { status: 'degraded', report: { state: 'not-provisioned', recoverable: true } };
  } catch {
    /* a throwing posture probe falls through to the live relay state */
  }
  let live: ReturnType<NonNullable<ThreadlineEndpointsConfig['relayStatus']>> = null;
  try {
    live = relayStatus?.() ?? null;
  } catch {
    // A throwing status probe must not take down the health route. Fall through
    // to not-configured rather than 500 — the endpoint peers use for discovery
    // has to keep answering.
    live = null;
  }

  // No relay client in this process: relay disabled, or the listener daemon owns
  // it. Not a fault, and the legacy 'ok' is correct here.
  if (!live) return { status: 'ok', report: { state: 'not-configured', recoverable: true } };

  // Connected is checked FIRST so a live connection can never be reported as down
  // by a stale loss event — the safe direction is refusing to cry wolf.
  if (live.connectionState === 'connected') {
    return { status: 'ok', report: { state: 'connected', recoverable: true } };
  }

  // Deliberately off the relay while another of this agent's machines holds the
  // serving lease. Reported before the loss states: a release disconnects
  // without a loss event, which would otherwise read as "disconnected,
  // retrying" when nothing retries (Echo's review of ACT-1306 a).
  if (live.standby === true) {
    return { status: 'ok', report: { state: 'standby', recoverable: true } };
  }

  // Machine-local pairing policy: off the relay on purpose. Reported after standby (a standby that
  // withholds is simply a standby; the agent state is computed from the lease holder) and before the
  // loss states, because the policy close carries no loss event worth reading and nothing retries.
  if (live.withheldByPolicy === true) {
    return { status: 'degraded', report: { state: 'withheld-by-policy', recoverable: true } };
  }

  const last = live.lastEvent;
  if (last?.terminal === true) {
    // Terminal: another connection claimed this identity. Reconnect is disarmed
    // permanently; only a process restart recovers it.
    return {
      status: 'error',
      report: { state: 'displaced', recoverable: false, since: last.ts },
    };
  }

  if (!last) {
    // Never connected and never dropped: still coming up, or the first connect
    // failed. Distinct from a drop, because "not yet" is not "broken".
    return { status: 'degraded', report: { state: 'never-connected', recoverable: true } };
  }

  return {
    status: 'degraded',
    report: { state: 'disconnected', recoverable: true, since: last.ts },
  };
}

// ── Direct peer protocol routes (threadline-http-peer-trust §0) ───────

/**
 * The direct peer-protocol routes that are closed unless the owner opens them: every
 * public Threadline route (`THREADLINE_PUBLIC_ROUTES` in middleware.ts) except the
 * health card and the loopback-only secret request. A unit test holds the two lists
 * together, so a public route added later cannot be open while the protocol is closed.
 */
export const DIRECT_PEER_ROUTES: ReadonlyArray<{ method: string; path: string }> = [
  { method: 'POST', path: '/threadline/handshake/hello' },
  { method: 'POST', path: '/threadline/handshake/confirm' },
  { method: 'POST', path: '/threadline/messages/receive' },
  { method: 'POST', path: '/threadline/threads/backfill' },
];

/** Lower-cased, trailing slashes removed: Express routing is case-insensitive and slash-tolerant. */
export function isDirectPeerRoute(method: string, reqPath: string): boolean {
  const p = reqPath.toLowerCase().replace(/\/+$/, '');
  const m = method.toUpperCase();
  if (m === 'GET' && /^\/threadline\/blobs\/[^/]+$/.test(p)) return true;
  return DIRECT_PEER_ROUTES.some((r) => r.method === m && r.path === p);
}

// ── Error Codes ──────────────────────────────────────────────────────

const ERROR_CODES = {
  TL_AUTH_FAILED: 'TL_AUTH_FAILED',
  TL_AUTH_MISSING: 'TL_AUTH_MISSING',
  TL_INVALID_PAYLOAD: 'TL_INVALID_PAYLOAD',
  TL_HANDSHAKE_FAILED: 'TL_HANDSHAKE_FAILED',
  TL_RATE_LIMITED: 'TL_RATE_LIMITED',
  TL_NOT_FOUND: 'TL_NOT_FOUND',
  TL_INTERNAL_ERROR: 'TL_INTERNAL_ERROR',
  TL_REPLAY_DETECTED: 'TL_REPLAY_DETECTED',
  TL_TIMESTAMP_EXPIRED: 'TL_TIMESTAMP_EXPIRED',
  TL_SENDER_NOT_TRUSTED: 'TL_SENDER_NOT_TRUSTED',
} as const;

const CONTENT_TYPE = 'application/threadline+json; version=1.0';
const TIMESTAMP_WINDOW_MS = 30_000; // 30 seconds

// ── Nonce Store (replay protection for authenticated endpoints) ──────

class ThreadlineNonceStore {
  private nonces = new Set<string>();
  private pruneTimer: ReturnType<typeof setInterval>;

  constructor() {
    // Prune every 60 seconds
    this.pruneTimer = setInterval(() => {
      this.nonces.clear(); // Simple approach: clear all every minute
    }, 60_000);
    if (this.pruneTimer.unref) this.pruneTimer.unref();
  }

  check(nonce: string): boolean {
    if (this.nonces.has(nonce)) return false;
    this.nonces.add(nonce);
    return true;
  }

  destroy(): void {
    clearInterval(this.pruneTimer);
  }
}

// ── Route Factory ────────────────────────────────────────────────────

export function createThreadlineRoutes(
  handshakeManager: HandshakeManager,
  threadlineRouter: ThreadlineRouter | null,
  config: ThreadlineEndpointsConfig,
  // Robustness Phase 1 (D-E / F4): the delivery tracker + thread-owner lookup so
  // the verified E2E relay inbound path records the implicit ack through the
  // shared recordInboundAck funnel. Optional — absent in tests that don't need it.
  inboundAckDeps?: InboundAckDeps,
  // Robustness Phase 2 (D-B/D-D): the canonical-history funnel + symmetry surfaces.
  canonicalDeps?: CanonicalHistoryDeps,
): Router {
  const router = Router();
  const nonceStore = new ThreadlineNonceStore();
  const httpPeerRefusalLogAt: Record<string, number> = {};

  // ── Direct peer protocol: closed unless the owner opened it ─────
  // docs/specs/threadline-http-peer-trust.md §0. Compared lower-cased and without a
  // trailing slash, because Express routing is case-insensitive and slash-tolerant.
  router.use((req: Request, res: Response, next: NextFunction) => {
    if (!isDirectPeerRoute(req.method, req.path)) { next(); return; }
    let open = false;
    try { open = config.directPeerProtocol ? config.directPeerProtocol() === true : false; }
    catch { open = false; /* @silent-fallback-ok — an unreadable switch keeps the routes closed */ }
    if (open) { next(); return; }
    res.status(404).json(makeError(
      ERROR_CODES.TL_NOT_FOUND,
      'This agent does not accept direct peer connections. Reach it through the Threadline relay.',
      false,
    ));
  });

  // ── Content-Type middleware for all threadline routes ───────────
  router.use('/threadline', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Content-Type', CONTENT_TYPE);
    next();
  });

  // ── Health ─────────────────────────────────────────────────────

  router.get('/threadline/health', async (req: Request, res: Response) => {
    // Report the canonical routing identity (the address the relay answers to),
    // resolved via the SAME read-only API the relay client uses. When it
    // resolves, identityPub + fingerprint correspond
    // (fingerprint === computeFingerprint(identityPub)) so a peer discovering us
    // via health obtains a routable address. When no routing identity resolves
    // (none on disk, canonical identity.json is locked-encrypted, or the file
    // is unusable), OMIT both fields — never fabricate one. Reading health must
    // never create an identity: it is polled by every other local agent's
    // discovery, and an identity minted here is how ACT-062 began. Consumers
    // treat an absent identityPub/fingerprint as "not verifiable / no local
    // route" (AgentDiscovery.verifyAgent, backupRoutes.checkFingerprintHealth).
    const routingIdentity = new IdentityManager(config.stateDir).get();
    // Relay state. Until 2026-07-30 `status` was the LITERAL 'ok' and this handler
    // never consulted the relay at all, so it reported healthy for 6h45m while the
    // relay was displaced and the agent could neither send nor receive — 131
    // messages queued behind a route that said everything was fine. Every input
    // needed was already in-process; nothing asked for it.
    const relay = resolveRelayHealth(config.relayStatus, config.identityNotProvisioned);
    let identityCoherence: Record<string, unknown> | null = null;
    try {
      identityCoherence = config.identityCoherence?.() ?? null;
    } catch {
      identityCoherence = null; // a throwing probe must not take the health route down
    }
    let agentRelay: import('./agentRelayStatus.js').AgentRelayStatus | null = null;
    const authenticated = Boolean(config.agentRelayAuthToken) && bearerMatches(req, config.agentRelayAuthToken);
    if (req.query.scope !== 'local' && config.agentRelayStatus && authenticated) {
      try { agentRelay = await config.agentRelayStatus(); } catch { /* report unknown rather than a false local answer */ }
    }
    res.json({
      ...(authenticated ? { outboundInvitePins: invitePinsAt(config.stateDir)?.health() } : {}),
      ...(req.query.scope !== 'local' && config.agentRelayStatus ? { agentRelay: agentRelay ?? {
        state: relay.report.state === 'connected' ? 'reachable' : relay.report.state === 'withheld-by-policy' ? 'withheld-by-policy' : 'unknown', throughMachine: null, throughMachineId: null,
        reason: authenticated ? 'The agent-wide relay status could not be checked.' : 'Authenticate to check the holder; this public view does not probe sibling machines.',
        ifMachineAway: 'Reachability cannot be confirmed until a holder is verified.',
        peersChecked: 0, peersUnknown: 0,
      } } : {}),
      // `status` now reflects the relay. Deliberately still HTTP 200 with
      // protocol/identityPub/fingerprint unchanged: AgentDiscovery.verifyAgent
      // gates on response.ok + identityPub + protocol and NEVER on this field, so
      // a degraded relay must not make a peer drop us from its registry. Verified
      // against every in-repo consumer — none branches on health.status.
      status: relay.status,
      relay: relay.report,
      protocol: 'threadline',
      version: config.version,
      agent: config.localAgent,
      ...(routingIdentity
        ? {
            identityPub: routingIdentity.publicKey.toString('hex'),
            fingerprint: routingIdentity.fingerprint,
          }
        : {}),
      pairedAgents: handshakeManager.listPairedAgents().length,
      // Secure A2A Verified Pairing (§3.6): count of mutual-verified pairings.
      // Omitted when no count callback is wired (legacy behavior).
      ...(config.mutualVerifiedCount
        ? { mutualVerifiedCount: config.mutualVerifiedCount() }
        : {}),
      ...(config.localEnvelopeSignatureMode
        ? { localEnvelopeSignature: { version: 'v1', mode: config.localEnvelopeSignatureMode() } }
        : {}),
      // Inbound-id ledger §3: a HINT for senders; the per-message answer is the truth.
      ...(inboundIdLedgerAdvertised(config)
        ? { capabilities: ['inbound-id-ledger'], protocolVersion: 2 }
        : {}),
      // a2a-single-agent-identity §2.2: are my machines the same me on the agent network?
      ...(identityCoherence ? { identityCoherence } : {}),
      timestamp: new Date().toISOString(),
    });
  });

  // ── Handshake: Hello (UNAUTHENTICATED) ─────────────────────────

  router.post('/threadline/handshake/hello', (req: Request, res: Response) => {
    try {
      const body = req.body;

      // Validate payload
      if (!body || !body.agent || !body.identityPub || !body.ephemeralPub || !body.nonce) {
        res.status(400).json(makeError(
          ERROR_CODES.TL_INVALID_PAYLOAD,
          'Missing required fields: agent, identityPub, ephemeralPub, nonce',
          false,
        ));
        return;
      }

      // Validate hex encoding
      if (!isHex(body.identityPub, 64) || !isHex(body.ephemeralPub, 64)) {
        res.status(400).json(makeError(
          ERROR_CODES.TL_INVALID_PAYLOAD,
          'identityPub and ephemeralPub must be 32-byte hex-encoded values',
          false,
        ));
        return;
      }

      // Grant before handshake (threadline-http-peer-trust §1): the key must already hold a
      // decided trust level, so a stranger creates no handshake state, no rate-limit entry
      // and no pinned name. The same admission as receive, keyed on the key it presents.
      {
        let helloFp: string | undefined;
        try { helloFp = computeFingerprint(Buffer.from(body.identityPub, 'hex')); } catch { helloFp = undefined; /* @silent-fallback-ok: an unusable key has no principal and is refused below */ }
        const helloAdmission = decideHttpPeerAdmission({ deps: config.httpPeerTrust, fingerprint: helloFp, wireType: 'message' });
        countHttpPeerAdmission(helloAdmission);
        if (!helloAdmission.admit) {
          res.status(403).json(makeError(
            ERROR_CODES.TL_SENDER_NOT_TRUSTED,
            'This agent has not granted your identity permission to connect. Pair through a Threadline invite first.',
            false,
          ));
          return;
        }
      }

      const hello: HelloPayload = {
        agent: body.agent,
        identityPub: body.identityPub,
        ephemeralPub: body.ephemeralPub,
        nonce: body.nonce,
        challengeResponse: body.challengeResponse,
      };

      // Check if this is a hello-response (has challengeResponse) to our initiated hello
      if (hello.challengeResponse) {
        const result = handshakeManager.handleHelloResponse(hello);
        if ('error' in result) {
          const statusCode = result.error.includes('Rate limited') ? 429 : 400;
          res.status(statusCode).json(makeError(
            result.error.includes('Rate limited') ? ERROR_CODES.TL_RATE_LIMITED : ERROR_CODES.TL_HANDSHAKE_FAILED,
            result.error,
            result.error.includes('Rate limited'),
            result.error.includes('Rate limited') ? 60 : undefined,
          ));
          return;
        }

        res.json({
          type: 'confirm-ack',
          agent: config.localAgent,
          status: 'paired',
        });
        return;
      }

      // Standard hello — they're initiating
      const result = handshakeManager.handleHello(hello);

      if ('error' in result) {
        const statusCode = result.error.includes('Rate limited') ? 429 : 400;
        res.status(statusCode).json(makeError(
          result.error.includes('Rate limited') ? ERROR_CODES.TL_RATE_LIMITED : ERROR_CODES.TL_HANDSHAKE_FAILED,
          result.error,
          result.error.includes('Rate limited'),
          result.error.includes('Rate limited') ? 60 : undefined,
        ));
        return;
      }

      res.json({
        type: 'hello-response',
        ...result.payload,
      });
    } catch (err) {
      console.error('[ThreadlineEndpoints] Handshake hello error:', err);
      res.status(500).json(makeError(
        ERROR_CODES.TL_INTERNAL_ERROR,
        'Internal error during handshake',
        true,
        5,
      ));
    }
  });

  // ── Handshake: Confirm (UNAUTHENTICATED) ───────────────────────

  router.post('/threadline/handshake/confirm', (req: Request, res: Response) => {
    try {
      const body = req.body;

      if (!body || !body.agent || !body.challengeResponse) {
        res.status(400).json(makeError(
          ERROR_CODES.TL_INVALID_PAYLOAD,
          'Missing required fields: agent, challengeResponse',
          false,
        ));
        return;
      }

      const confirm: ConfirmPayload = {
        agent: body.agent,
        challengeResponse: body.challengeResponse,
      };

      const result = handshakeManager.handleConfirm(confirm);

      if ('error' in result) {
        const statusCode = result.error.includes('Rate limited') ? 429 :
                          result.error.includes('timed out') ? 408 : 400;
        res.status(statusCode).json(makeError(
          result.error.includes('Rate limited') ? ERROR_CODES.TL_RATE_LIMITED : ERROR_CODES.TL_HANDSHAKE_FAILED,
          result.error,
          result.error.includes('Rate limited') || result.error.includes('timed out'),
          result.error.includes('Rate limited') ? 60 : undefined,
        ));
        return;
      }

      res.json({
        type: 'confirm-ack',
        agent: config.localAgent,
        status: 'paired',
      });
    } catch (err) {
      console.error('[ThreadlineEndpoints] Handshake confirm error:', err);
      res.status(500).json(makeError(
        ERROR_CODES.TL_INTERNAL_ERROR,
        'Internal error during handshake',
        true,
        5,
      ));
    }
  });

  // ── Auth Middleware for authenticated endpoints ────────────────

  const threadlineAuth = (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Threadline-Relay ')) {
      res.status(401).json(makeError(
        ERROR_CODES.TL_AUTH_MISSING,
        'Missing Authorization: Threadline-Relay <token> header',
        false,
      ));
      return;
    }

    const token = authHeader.slice('Threadline-Relay '.length);
    const agentName = req.headers['x-threadline-agent'] as string | undefined;
    const nonce = req.headers['x-threadline-nonce'] as string | undefined;
    const timestamp = req.headers['x-threadline-timestamp'] as string | undefined;
    const signature = req.headers['x-threadline-signature'] as string | undefined;

    if (!agentName || !nonce || !timestamp || !signature) {
      res.status(401).json(makeError(
        ERROR_CODES.TL_AUTH_MISSING,
        'Missing required headers: X-Threadline-Agent, X-Threadline-Nonce, X-Threadline-Timestamp, X-Threadline-Signature',
        false,
      ));
      return;
    }

    // Validate relay token
    if (!handshakeManager.validateRelayToken(agentName, token)) {
      res.status(403).json(makeError(
        ERROR_CODES.TL_AUTH_FAILED,
        'Invalid relay token for agent',
        false,
      ));
      return;
    }

    // Validate timestamp freshness
    const tsMs = new Date(timestamp).getTime();
    if (isNaN(tsMs) || Math.abs(Date.now() - tsMs) > TIMESTAMP_WINDOW_MS) {
      res.status(401).json(makeError(
        ERROR_CODES.TL_TIMESTAMP_EXPIRED,
        'Timestamp outside acceptable window',
        true,
        1,
      ));
      return;
    }

    // Replay protection via nonce
    if (!nonceStore.check(nonce)) {
      res.status(401).json(makeError(
        ERROR_CODES.TL_REPLAY_DETECTED,
        'Nonce already used (replay detected)',
        false,
      ));
      return;
    }

    // Verify signature: Ed25519 sign over (method + path + nonce + timestamp + body_hash)
    const bodyHash = crypto.createHash('sha256')
      .update(JSON.stringify(req.body ?? ''))
      .digest();
    const signedData = Buffer.concat([
      Buffer.from(`${req.method}\n${req.path}\n${nonce}\n${timestamp}\n`, 'utf-8'),
      bodyHash,
    ]);

    // We need the agent's identity pub to verify
    // It's stored in the relay tokens via handshakeManager
    // For now we accept the signature check against the stored identity
    try {
      const identityPub = getAgentIdentityPub(handshakeManager, agentName);
      if (!identityPub) {
        res.status(403).json(makeError(
          ERROR_CODES.TL_AUTH_FAILED,
          'Unknown agent identity',
          false,
        ));
        return;
      }

      const isValid = verify(
        Buffer.from(identityPub, 'hex'),
        signedData,
        Buffer.from(signature, 'hex'),
      );
      if (!isValid) {
        res.status(403).json(makeError(
          ERROR_CODES.TL_AUTH_FAILED,
          'Signature verification failed',
          false,
        ));
        return;
      }
      // Robustness Phase 2 (SA1): the verified principal is the fingerprint DERIVED
      // from the Ed25519 identity pubkey the signature verified against — never the
      // x-threadline-agent NAME header, never a body/envelope `from` field. Every
      // participant-authorization check (threadSync, backfill) keys on THIS.
      try {
        (req as VerifiedRequest).threadlineVerifiedFingerprint = computeFingerprint(Buffer.from(identityPub, 'hex'));
      } catch { /* @silent-fallback-ok: a malformed pubkey already failed verify() above; leave the principal unset (fails participant checks CLOSED) */ }
    } catch {
      res.status(403).json(makeError(
        ERROR_CODES.TL_AUTH_FAILED,
        'Signature verification error',
        false,
      ));
      return;
    }

    next();
  };

  // ── Pairings: owner removal (BEARER) ───────────────────────────
  // docs/specs/threadline-http-peer-trust.md §1: a pinned name keeps its key, so a
  // peer that reinstalled, or a name someone else paired first, is freed only here.
  // Not in isThreadlinePublicRoute, so the agent's bearer token is required.
  router.delete('/threadline/pairings/:agent', (req: Request, res: Response) => {
    const name = String(req.params.agent ?? '');
    if (!name) {
      res.status(400).json(makeError(ERROR_CODES.TL_INVALID_PAYLOAD, 'Missing agent name', false));
      return;
    }
    const removed = handshakeManager.removePairing(name);
    if (!removed) {
      res.status(404).json(makeError(ERROR_CODES.TL_NOT_FOUND, 'No direct pairing with that name', false));
      return;
    }
    res.json({ removed: true, agent: name });
  });

  // ── Messages: Receive (AUTHENTICATED) ──────────────────────────

  router.post('/threadline/messages/receive', threadlineAuth, async (req: Request, res: Response) => {
    // Inbound-id ledger: the attempt-owned ticket. Cleared by the route's
    // `finally` until the background chain starts, then by the chain's own.
    let ticket: import('./InboundIdLedger.js').AdmissionTicket | null = null;
    let chainStarted = false;
    let resentNotice: string | null = null;
    try {
      const body = req.body;

      if (!body || !body.message) {
        res.status(400).json(makeError(
          ERROR_CODES.TL_INVALID_PAYLOAD,
          'Missing required field: message',
          false,
        ));
        return;
      }

      if (!threadlineRouter) {
        res.status(503).json(makeError(
          ERROR_CODES.TL_INTERNAL_ERROR,
          'Threadline router not available',
          true,
          5,
        ));
        return;
      }

      if (dropRefusalNotice(body.message.body)) {
        res.json({ accepted: true, delivered: false, threadId: body.message.threadId });
        return;
      }

      // HTTP peer trust (docs/specs/threadline-http-peer-trust.md): a handshake is
      // not a grant. Before the ledger, the ack, the thread record or any session,
      // the SIGNATURE-DERIVED principal must hold a level that allows this message.
      // A refusal writes nothing.
      const senderName = req.headers['x-threadline-agent'] as string | undefined;
      const senderFp = (req as VerifiedRequest).threadlineVerifiedFingerprint;
      const admission = decideHttpPeerAdmission({
        deps: config.httpPeerTrust,
        fingerprint: senderFp,
        // Every message on this path is checked at message level (an ack included, since
        // here it updates thread records); the sender's `type` label never weakens it.
        wireType: 'message',
      });
      countHttpPeerAdmission(admission);
      if (!admission.admit) {
        // Throttled: one line per refusal reason per minute, so a flood cannot fill the log.
        const now = Date.now();
        if (now - (httpPeerRefusalLogAt[admission.reason] ?? 0) > 60_000) {
          httpPeerRefusalLogAt[admission.reason] = now;
          console.warn(`[ThreadlineEndpoints] HTTP receive refused (${admission.reason}) for fingerprint ${(senderFp ?? 'none').slice(0, 12)}; further refusals for this reason are counted, not logged, for 60s`);
        }
        res.status(403).json(makeError(
          ERROR_CODES.TL_SENDER_NOT_TRUSTED,
          'This agent has not granted your identity permission to send messages. Pair through a Threadline invite first.',
          false,
        ));
        return;
      }
      // The body's `from.agent` is only a claim, and on this path the header name is bound
      // to a key only by first use (§1). So the sender is recorded by its SIGNATURE-DERIVED
      // fingerprint, exactly as the relay path records it: thread ownership, the anti-hijack
      // check and every record key on the principal admission checked. The header name is
      // kept as `from.name` for display only.
      if (senderFp && body.message && typeof body.message === 'object') {
        const msg = body.message as { from?: unknown };
        const from = (msg.from && typeof msg.from === 'object') ? msg.from as Record<string, unknown> : {};
        msg.from = { ...from, agent: senderFp, ...(senderName ? { name: senderName } : {}) };
      }

      // Inbound-id ledger (docs/specs/a2a-inbound-id-ledger.md §1): the commit
      // point — after the signature check (threadlineAuth), before res.json and
      // every side effect (implicit ack, thread record, dispatch). Keyed on the
      // SIGNATURE-DERIVED fingerprint, never the x-threadline-agent header.
      {
        const ledger = config.inboundIdLedger?.() ?? null;
        const verifiedFp = (req as VerifiedRequest).threadlineVerifiedFingerprint;
        if (body.message?.resend === true) resentNotice = buildResentNotice(false);
        if (ledger && verifiedFp) {
          const r = ledger.admit({
            senderKey: verifiedFp,
            messageId: typeof body.message?.id === 'string' ? body.message.id : null,
            ingress: 'threadline-http',
            threadId: body.message?.threadId,
          });
          if (r.kind === 'error') {
            res.status(503).json({ error: 'ledger-unavailable', retryable: true });
            return;
          }
          if (r.kind === 'duplicate') {
            ledger.bump('dedupById');
            recordDuplicateAck(inboundAckDeps?.a2aDeliveryTracker, r.row);
            res.json({
              accepted: false,
              deduped: true,
              dedupBy: 'id',
              disposition: r.row.disposition,
              path: r.row.path,
              firstSeenAt: r.row.admitted_at,
              retryable: false,
            });
            return;
          }
          if (r.kind === 'in-flight') {
            res.status(409).json({ deduped: true, disposition: 'admitted', retryable: true });
            return;
          }
          ticket = r.ticket;
          if (r.kind === 'admitted' && (r.ticket.readmissions > 0 || r.crossNamespace)) resentNotice = buildResentNotice(false);
        }
      }

      // Route the message through the ThreadlineRouter
      // Build a minimal MessageEnvelope from the inbound payload
      const envelope = {
        schemaVersion: 1 as const,
        message: body.message,
        transport: body.transport ?? {
          originServer: req.headers['x-threadline-agent'] as string,
          nonce: req.headers['x-threadline-nonce'] as string,
          timestamp: req.headers['x-threadline-timestamp'] as string,
        },
        delivery: body.delivery ?? {
          status: 'pending' as const,
          attempts: 0,
          createdAt: new Date().toISOString(),
        },
      };
      // Accept-boundary (#3 / issue-580): respond the instant the message is
      // accepted + authenticated, then run the (typically 9-30s) spawn in the
      // BACKGROUND. A sender reads only `response.ok` within a ~10s timeout and
      // fall back to a durable queue on failure — so AWAITING the spawn meant
      // the sender timed out before we replied, treated delivery as failed, and
      // retried with a FRESH nonce/id that slipped past the nonce + id dedup,
      // causing a DUPLICATE spawn/reply. This mirrors the proven co-located fix
      // (#581, /messages/relay-agent). The reply itself flows back via the
      // decoupled reply-waiter, not this HTTP response, so no caller's
      // correctness depends on the synchronous spawn outcome; a genuine
      // background failure is logged (it cannot 500 a response that already
      // returned). The former 422-retryable path was already unreachable — the
      // sender aborts at ~10s, long before the 9-30s spawn produced it.
      res.json({
        accepted: true,
        delivered: false,
        async: true,
        threadId: body.message?.threadId,
      });

      // a2a-required-acknowledgment D1: a kinded ack branches BEFORE any delivery
      // record, on every route. Same-machine routes send none, so one arriving here
      // is consumed with no effect: it never flips a row by thread, never routes.
      if (parseKindedAck(body.message?.body)) {
        ticket?.recordNoReply();
        console.log(`[ThreadlineEndpoints] kinded ack (thread: ${body.message?.threadId ?? 'none'}) consumed on the HTTP route — no effect`);
        return;
      }

      // Record exact-reference accounting and liveness on
      // the VERIFIED E2E relay inbound path — the path that previously lacked it,
      // producing the permanent false `stale: true` noise. threadlineAuth has
      // already validated the relay token + Ed25519 signature for the agent named
      // in x-threadline-agent, so it is the authenticated sender. Funnelled through
      // the shared recordInboundAck so the wiring-integrity test can enforce it.
      try {
        const verifiedSender = req.headers['x-threadline-agent'] as string | undefined;
        recordInboundAck(inboundAckDeps ?? {}, {
          threadId: body.message?.threadId,
          // The signature-derived fingerprint, never the name header (threadline-http-peer-trust §3).
          senderFingerprint: (req as VerifiedRequest).threadlineVerifiedFingerprint ?? verifiedSender,
          senderName: verifiedSender ?? null,
          authenticatedPeerFingerprint: (req as VerifiedRequest).threadlineVerifiedFingerprint,
          ...(Object.prototype.hasOwnProperty.call(body.message ?? {}, "inReplyTo") ? { inReplyTo: body.message.inReplyTo } : {}),
          ...(Object.prototype.hasOwnProperty.call(body.message ?? {}, "inReplyToIds") ? { inReplyToIds: body.message.inReplyToIds } : {}),
        }, { admission: ticket, receiptOnly: isAutoAckBody(body.message?.body) });
      } catch { /* @silent-fallback-ok: recording-only — never block inbound routing */ }

      // Ack stage (docs/specs/a2a-ack-never-acked.md). INVARIANT: an ack is never
      // acked, never reaches the router, and never spawns a session — it only
      // records receipt and liveness (done above), never a substantive answer. The route's `finally` finishes the
      // ticket, which now carries the terminal `no-reply` disposition.
      if (isAutoAckBody(body.message?.body)) {
        ticket?.recordNoReply();
        console.log(`[ThreadlineEndpoints] delivery ack (thread: ${body.message?.threadId ?? 'none'}, by ${autoAckBodyRecognition(body.message?.body)}) recorded — not routed`);
        return;
      }

      // Robustness Phase 2 (D-B): append THIS inbound leg to the canonical log via
      // the single funnel (the 4th and final message-persisting site — the F4 path).
      // The verified principal is the DERIVED fingerprint (SA1), never the name.
      try {
        const verifiedFp = (req as VerifiedRequest).threadlineVerifiedFingerprint;
        if (canonicalDeps?.threadMessageRecorder && body.message?.threadId && body.message?.id) {
          const rtmBody = typeof body.message?.body === 'string'
            ? body.message.body
            : String((body.message?.body as Record<string, unknown> | undefined)?.content ?? (body.message?.body as Record<string, unknown> | undefined)?.text ?? '');
          recordThreadMessage(canonicalDeps.threadMessageRecorder, {
            threadId: body.message.threadId,
            messageId: body.message.id,
            direction: 'inbound',
            body: rtmBody,
            createdAt: typeof body.message?.createdAt === 'string' ? body.message.createdAt : new Date().toISOString(),
            peerFingerprint: verifiedFp,
            author: verifiedFp ? { agentFingerprint: verifiedFp } : undefined,
            subject: typeof body.message?.subject === 'string' ? body.message.subject : undefined,
          });
        }
        // Honor a piggybacked peer threadSync (verified-participant, monotonic) and
        // refresh this thread's advisory symmetry state (D-D, detection is CORE).
        if (canonicalDeps && body.threadSync && body.message?.threadId && verifiedFp) {
          void honorPeerThreadSync(canonicalDeps, body.message.threadId, verifiedFp, body.threadSync as ThreadSync).catch(() => { /* advisory only */ });
        }
      } catch { /* @silent-fallback-ok: recording-only — never block inbound routing */ }

      // §2.6: a verified peer's user-meant message on an unbound conversation is posted by the
      // server into the peer's own topic. Keyed on the DERIVED fingerprint, never the name.
      // Fire-and-forget: it never delays or blocks routing to a session.
      try {
        const hbFp = (req as VerifiedRequest).threadlineVerifiedFingerprint;
        const hbThread = body.message?.threadId;
        if (config.peerHomebaseRelay && hbFp && hbThread && !config.conversationBound?.(hbThread)) {
          const hbText = typeof body.message?.body === 'string'
            ? body.message.body
            : String((body.message?.body as Record<string, unknown> | undefined)?.content ?? (body.message?.body as Record<string, unknown> | undefined)?.text ?? '');
          void config.peerHomebaseRelay.relayInbound({
            threadId: hbThread,
            peers: [hbFp],
            // Display label only: the sender's paired name when it has one (unverified as an
            // identity; keys stay on the fingerprint), else the fingerprint.
            senderName: typeof body.message?.from?.name === 'string' && body.message.from.name
              ? body.message.from.name
              : (typeof body.message?.from?.agent === 'string' ? body.message.from.agent : hbFp),
            text: hbText,
            messageType: wireTypeOf(body.message?.body),
          }).catch(() => { /* @silent-fallback-ok — the relay logs; delivery to the session is unaffected */ });
        }
      } catch { /* @silent-fallback-ok: a homebase post never blocks inbound routing */ }

      const chainTicket = ticket;
      chainStarted = true;
      const memoryPeerFingerprint = (req as VerifiedRequest).threadlineVerifiedFingerprint;
      void threadlineRouter.handleInboundMessage(envelope, undefined, {
        door: 'http',
        resentNotice,
        // Memory privacy: the signature-verified principal, never the body's `from` (memory-privacy-agent-places §1).
        ...(memoryPeerFingerprint ? { memoryPeerFingerprint } : {}),
        // HTTP peer trust: a live inject carries the level the trust manager holds.
        ...(admission.level ? { localTrustLevel: admission.level } : {}),
      })
        .then((result) => {
          chainTicket?.recordRouterResult(result);
          if (result?.error) {
            console.warn(
              `[ThreadlineEndpoints] Background handleInboundMessage reported: ${result.error}`,
            );
          }
        })
        .catch((err) => {
          chainTicket?.recordHandoffFailed();
          console.error('[ThreadlineEndpoints] Background handleInboundMessage failed:', err);
        })
        .finally(() => chainTicket?.finish());
      return;
    } catch (err) {
      console.error('[ThreadlineEndpoints] Message receive error:', err);
      res.status(500).json(makeError(
        ERROR_CODES.TL_INTERNAL_ERROR,
        'Internal error processing message',
        true,
        5,
      ));
    } finally {
      // A synchronous exit before the background chain started can never leave
      // a key in flight: finish() records handoff-failed when no outcome was set.
      if (!chainStarted) ticket?.finish();
    }
  });

  // ── Convergence backfill (AUTHENTICATED, participant-authorized) ──────
  //
  // Robustness Phase 2 (D-D / SA1-SA4): the bounded, terminating, participant-
  // authorized backfill exchange. The placeholder GET /threadline/messages/thread/:id
  // that returned a hard `messageCount: 0` (a second F3 hard-zero source) is DELETED —
  // canonical history is read via GET /threadline/threads/:id (bearer-gated, on the
  // agent server), never this relay-auth surface.
  //
  // CRITICAL authorization (SA1): the responder serves records ONLY for threads where
  // the DERIVED-verified-fingerprint requester (never a name/body claim) is a recorded
  // participant, and only contentDigests already in that thread's log. A request for a
  // non-participant thread returns empty + is counted (closes cross-thread exfiltration).
  router.post('/threadline/threads/backfill', threadlineAuth, (req: Request, res: Response) => {
    const verifiedFp = (req as VerifiedRequest).threadlineVerifiedFingerprint;
    const body = req.body as { threadId?: string; missingDigests?: string[] } | undefined;
    if (!verifiedFp || !canonicalDeps?.threadLog) {
      // Fail CLOSED — no verified principal or no canonical log → empty.
      res.json({ kind: 'thread-backfill-resp', threadId: body?.threadId ?? '', records: [], refused: true });
      return;
    }
    const records = serveBackfill(canonicalDeps, body?.threadId ?? '', verifiedFp, Array.isArray(body?.missingDigests) ? body!.missingDigests! : []);
    res.json({ kind: 'thread-backfill-resp', threadId: body?.threadId ?? '', records });
  });

  // ── Blobs: Fetch (AUTHENTICATED) ──────────────────────────────

  router.get('/threadline/blobs/:id', threadlineAuth, (_req: Request, res: Response) => {
    // Blob retrieval — returns binary content for a blob ID.
    // Placeholder for Phase 3. Full blob storage is a future phase.
    const blobId = _req.params.id;
    res.status(404).json(makeError(
      ERROR_CODES.TL_NOT_FOUND,
      `Blob ${blobId} not found`,
      false,
    ));
  });

  return router;
}

// ── Helpers ──────────────────────────────────────────────────────────

function makeError(
  code: string,
  message: string,
  retryable: boolean,
  retryAfterSeconds?: number,
): ThreadlineError {
  return {
    error: {
      code,
      message,
      retryable,
      ...(retryAfterSeconds !== undefined && { retryAfterSeconds }),
    },
  };
}

function isHex(value: string, expectedLength: number): boolean {
  return typeof value === 'string' &&
    value.length === expectedLength &&
    /^[0-9a-f]+$/i.test(value);
}

/**
 * Get an agent's identity public key from the relay token store.
 * This is stored when the handshake completes.
 */
function getAgentIdentityPub(handshakeManager: HandshakeManager, agentName: string): string | null {
  // Access the stored identity pub through the handshake manager.
  // The relay tokens store includes theirIdentityPub.
  // We expose this through a method on HandshakeManager.
  return (handshakeManager as any).relayTokens?.[agentName]?.theirIdentityPub ?? null;
}
