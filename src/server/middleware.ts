/**
 * Express middleware — JSON parsing, CORS, auth, error handling.
 */

import { APP_CONVERSATION_KEY_PATTERN } from '../core/appConversationText.js';
import { isStorageFailure, storageMachineName, operatorError } from '../core/storageMachineName.js';
import { memoryReplyChannel, memorySessionAllows } from './memorySessionGuard.js';
import { LASTING_CALL_TIMEOUT_MS, LASTING_RUN_BUDGET_MS } from '../monitoring/lastingWords.js';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';
import type { SessionTokenRecord } from '../users/MemoryPrivacy.js';
import { THREADLINE_MCP_DEADLINES } from '../core/threadlineMcpSpawn.js';
import { answerBodyParseError } from './bodyBudget.js';
import { policyRefusalBodyFromError } from '../threadline/pairingPolicyServer.js';
import { PROJECT_APP_API_PATH, isProjectAppPublicRoute, isWrapperPagePath, wrapperCsp, APP_ID_RE } from './ProjectAppSandbox.js';
import type { Request, Response, NextFunction } from 'express';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { arrivalOf, isSameNetworkPublicRoute, mayBeLocalArrival } from '../core/requestArrival.js';
import { RESUME_CHECK_MAX_WAIT_MS } from '../core/resumedSessionCheck.js';
import { RESTORE_PATH } from './chiefOfStaffAgentItemRoute.js';

/** Three resume checks (move, one more resume, then a fresh start) plus respawn time. */
export const SUBSCRIPTION_SWAP_ROUTE_MS = 3 * RESUME_CHECK_MAX_WAIT_MS + 60_000;

const guardedResponses = new WeakSet<Response>();
const GUARDED_RESPONSE_METHODS = ['json', 'send', 'sendStatus', 'redirect', 'download', 'sendFile'] as const;

function responseAlreadyCommitted(res: Response): boolean {
  return res.headersSent || res.writableEnded;
}

function logDuplicateResponse(req: Request, method: string): void {
  const stack = new Error().stack?.split('\n').slice(2).join('\n');
  console.warn(
    `[server] Suppressed duplicate response send: ${req.method} ${req.originalUrl || req.url} via res.${method}()`
    + (stack ? `\n${stack}` : ''),
  );
}

/**
 * Prevent a late duplicate Express response from throwing
 * ERR_HTTP_HEADERS_SENT after a handler has already committed a response.
 *
 * This is a last-resort process guard; route handlers should still return
 * immediately after early response branches.
 */
export function duplicateResponseGuard(req: Request, res: Response, next: NextFunction): void {
  if (guardedResponses.has(res)) {
    next();
    return;
  }
  guardedResponses.add(res);

  for (const method of GUARDED_RESPONSE_METHODS) {
    const original = res[method].bind(res) as (...args: unknown[]) => Response;
    (res[method] as unknown as (...args: unknown[]) => Response) = (...args: unknown[]) => {
      if (responseAlreadyCommitted(res)) {
        logDuplicateResponse(req, method);
        return res;
      }
      return original(...args);
    };
  }

  next();
}

/** The skill-driven sign-in helper's code route: token-authed, loopback-only, never CORS-enabled. */
export const RELOGIN_HELPER_CODE_PATH = /^\/subscription-relogin\/[A-Za-z0-9._:-]{1,160}\/code$/;

export function corsMiddleware(req: Request, res: Response, next: NextFunction): void {
  // The sign-in helper's code route sends NO CORS headers, so no browser page can reach it
  // cross-origin (spec skill-driven-signin-repair §5). A preflight gets a bare refusal.
  if (RELOGIN_HELPER_CODE_PATH.test(req.path)) {
    if (req.method === 'OPTIONS') { res.sendStatus(403); return; }
    next();
    return;
  }
  // Project app api paths (docs/specs/project-apps-sandbox.md §3.6): the sandboxed frame has an
  // opaque origin, so its fetches carry `Origin: null`. Exactly these paths, ahead of the generic
  // branch; no credentials, and the narrow key header is the only extra header allowed.
  if (PROJECT_APP_API_PATH.test(req.path)) {
    if (req.headers.origin === 'null') res.header('Access-Control-Allow-Origin', 'null');
    res.header('Vary', 'Origin');
    res.header('Access-Control-Allow-Methods', 'GET, PUT, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'X-Project-App-Key, Content-Type');
    res.header('Access-Control-Max-Age', '600');
    if (req.method === 'OPTIONS') { res.sendStatus(204); return; }
    next();
    return;
  }
  // Restrict CORS to localhost origins only — this is a local management API
  const origin = req.headers.origin;
  if (origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    res.header('Access-Control-Allow-Origin', origin);
  }
  res.header('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  // SEC-135 (docs/specs/sec135-approval-link-guess-bound.md §3): X-Instar-Request must NEVER be added
  // to this list. A recommended-services confirm GET counts as an owner open only when it carries
  // X-Instar-Request: 1, and the reason a page on another origin cannot send it is that its preflight
  // fails here. tests/unit/sec135-owner-open-cors.test.ts pins this.
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
}

/**
 * In-memory dedup cache for deprecation log lines.
 *
 * Per spec § Layer 1c "Backward upgrade path": when a client sends a
 * Bearer token without `X-Instar-AgentId`, we accept the request during
 * the deprecation window, but log it at most once per hour per source.
 * The "source" key is the token's SHA-256 prefix (we never log the token
 * itself) plus the request remote — a bare-token caller behind a fixed
 * IP rotates faster than caller behind shifting IPs, but neither floods.
 */
const deprecationLogCache = new Map<string, number>();
const DEPRECATION_LOG_INTERVAL_MS = 60 * 60 * 1000; // 1 hour
const DEPRECATION_LOG_CACHE_MAX = 1024; // bound memory

function shouldLogDeprecation(sourceKey: string, now: number = Date.now()): boolean {
  const last = deprecationLogCache.get(sourceKey);
  if (last !== undefined && now - last < DEPRECATION_LOG_INTERVAL_MS) {
    return false;
  }
  // Bound memory: when at cap, drop the oldest entry before insert.
  if (deprecationLogCache.size >= DEPRECATION_LOG_CACHE_MAX) {
    const oldestKey = deprecationLogCache.keys().next().value;
    if (oldestKey !== undefined) deprecationLogCache.delete(oldestKey);
  }
  deprecationLogCache.set(sourceKey, now);
  return true;
}

/** Test hook — clear the deprecation log cache. */
export function _resetDeprecationLogCache(): void {
  deprecationLogCache.clear();
}

/**
 * Auth middleware — enforces Bearer token on API endpoints.
 * Health endpoint is exempt (used for external monitoring).
 *
 * @param authToken  The configured server bearer token, or a getter that
 *   returns it. A getter is resolved on EVERY request so the token can be
 *   rotated at runtime (tunnel credential rotation, Part 6 of the
 *   tunnel-failure-resilience spec) and take effect immediately — old
 *   bearer tokens and old HMAC-signed view URLs are rejected the moment
 *   rotation completes, without a server restart. If omitted (or the
 *   getter returns undefined), all requests pass through (used in tests
 *   and unauthenticated dev runs).
 * @param agentId    The configured server agent identity (e.g. projectName).
 *   When set, the middleware additionally validates the
 *   `X-Instar-AgentId` request header BEFORE comparing the bearer
 *   token. A mismatch returns a structured 403 — the goal is to make
 *   tokens sent to the wrong agent's server structurally inert before
 *   token bytes are even compared. Missing header is accepted during
 *   the backward-compatibility deprecation window with a deduped log
 *   line. See spec docs/specs/telegram-delivery-robustness.md § Layer 1b.
 */
/**
 * Token-only Bearer compare, extracted from the authenticated branch of
 * `GET /health` so both it and the `/threadline/peers/health?scope=pool` read
 * use ONE comparison (copying auth logic is how comparisons drift). Reads ONLY
 * the `Authorization` header — never a query-string token, which would land in
 * fan-out URLs and logs. No `authToken` configured ⇒ true (an install with no
 * token has no secret to guard — the same posture `/health` has always had).
 * The `X-Instar-AgentId` mismatch rule is NOT part of this helper; callers that
 * need it apply it separately (`/health` never did).
 */
/**
 * The ONLY `/threadline/*` routes the bearer gate lets through. Each is a
 * peer-protocol or self-mint surface that enforces its own authentication in
 * the handler:
 *   - GET  /threadline/health            — peer discovery probe (identity card)
 *   - POST /threadline/handshake/hello   — Ed25519 handshake, step 1
 *   - POST /threadline/handshake/confirm — Ed25519 handshake, step 2
 *   - POST /threadline/messages/receive  — Threadline-Relay token + signature
 *   - POST /threadline/threads/backfill  — Threadline-Relay token + signature
 *   - GET  /threadline/blobs/:id         — Threadline-Relay token + signature
 *   - POST /threadline/secrets/request   — loopback-only self-mint (sealed handoff)
 * Matching is EXACT (method + full path), never a prefix: `/threadline/healthz`
 * or `/threadline/health/anything` is NOT public. Exported so the template
 * auth lint can mirror it without re-deriving it.
 */
export const THREADLINE_PUBLIC_ROUTES: ReadonlyArray<{ method: string; path: string }> = [
  { method: 'GET', path: '/threadline/health' },
  { method: 'POST', path: '/threadline/handshake/hello' },
  { method: 'POST', path: '/threadline/handshake/confirm' },
  { method: 'POST', path: '/threadline/messages/receive' },
  { method: 'POST', path: '/threadline/threads/backfill' },
  { method: 'POST', path: '/threadline/secrets/request' },
];

/** `/threadline/blobs/:id` — one path segment, nothing after it. */
const THREADLINE_PUBLIC_BLOB_ROUTE = /^\/threadline\/blobs\/[^/]+$/;

/** True iff this exact (method, path) is one of the public Threadline routes above. */
export function isThreadlinePublicRoute(method: string, reqPath: string): boolean {
  const m = method.toUpperCase();
  if (m === 'GET' && THREADLINE_PUBLIC_BLOB_ROUTE.test(reqPath)) return true;
  return THREADLINE_PUBLIC_ROUTES.some((r) => r.method === m && r.path === reqPath);
}

/**
 * Credential-management routes that a dashboard SCOPED session token (dst_) may reach only with a
 * fresh live-PIN STEP-UP (docs/specs/dashboard-scoped-session-token.md §5). These read or write a
 * STANDING credential — the raw API token, the PIN, token rotation, credential swaps — so a thief
 * holding only a stolen session token must not reach them without the owner re-proving the PIN.
 *
 * This is the KNOWN-direct-route deny-list; the complete deny-by-default allowlist is the tracked
 * follow-up SEC-002c (a blocklist cannot be proven complete against indirect reach). The master
 * token (API/CLI callers) is unaffected — it never takes this branch.
 */
const DST_CREDENTIAL_PREFIXES = ['/credentials/', '/secrets/pending', '/secrets/retrieve', '/secrets/sync-status', '/mobile/secrets', '/identity-recovery/rotate'];
const DST_CREDENTIAL_EXACT = new Set<string>([
  '/identity-recovery/rotate',
  // SEC-045: "sign out all dashboard sessions on this agent" needs a fresh-PIN step-up. The route is
  // registered pre-authMiddleware and self-gates (master OR step-up), so this entry is defense-in-
  // depth: if the route is ever moved onto the authed router, it keeps its step-up requirement.
  '/dashboard/session/revoke-all',
]);
export function isDashboardCredentialRoute(method: string, reqPath: string): boolean {
  const p = reqPath.replace(/\/+$/, '').toLowerCase() || '/';
  if (DST_CREDENTIAL_EXACT.has(p)) return true;
  if (DST_CREDENTIAL_PREFIXES.some((pre) => p === pre || p.startsWith(pre))) return true;
  // Pairing with another agent decides whom this one trusts: reading is free, a change needs the PIN again.
  if (/^\/threadline\/pairing(\/|$)/.test(p) && method.toUpperCase() !== 'GET') return true;
  // PIN / owner-policy mutation (change the dashboard PIN).
  if (/^\/(dashboard\/)?(pin|owner-policy)\b/.test(p) && method.toUpperCase() !== 'GET') return true;
  return false;
}

export function bearerMatches(req: { headers: Record<string, unknown> }, authToken: string | undefined): boolean {
  if (authToken == null || authToken === '') return true;
  if (typeof authToken !== 'string') return false;
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return false;
  const token = header.slice(7);
  const ha = createHash('sha256').update(token).digest();
  const hb = createHash('sha256').update(authToken).digest();
  return timingSafeEqual(ha, hb);
}

export function authMiddleware(
  authToken?: string | (() => string | undefined),
  agentId?: string,
  /**
   * The `/mcp/threadline` admission (docs/specs/threadline-mcp-local-http.md D2):
   * the per-agent local secret, loopback only, no Origin / forwarding headers.
   * Writes its own refusal and returns false, or returns true to continue. When
   * absent the route is refused (401) — fail closed, never the agent token.
   */
  localMcpGate?: (req: Request, res: Response) => boolean,
  /**
   * Mobile device keys (docs/specs/mobile-device-keys.md): a request carrying device headers
   * is judged only by them. Returns 'none' (no device headers / gate off), 'ok' (authenticated,
   * principal set) or 'refused' (already answered).
   */
  deviceAuth?: (req: Request, res: Response) => 'none' | 'ok' | 'refused',
  /**
   * Memory privacy (docs/specs/memory-privacy.md §5): looks up a session token. A
   * session token never counts as the agent's token; it reaches only the routes in
   * memorySessionGuard. When absent, session tokens are refused like any bad token.
   */
  memorySessionLookup?: (token: string) => SessionTokenRecord | null,
  /** Told when a scoped session's reply went out. A record only, after the response. */
  memorySessionReplied?: (session: SessionTokenRecord) => void,
  /**
   * Dashboard scoped session token (docs/specs/dashboard-scoped-session-token.md, SEC-002b): verifies
   * a `Bearer dst_...` token against DashboardSessionStore. A valid scoped token authenticates the
   * dashboard's ordinary reach, but NEVER counts as the master token and must pass a fresh-PIN
   * step-up on credential routes. Absent → dst_ tokens are refused like any bad token.
   */
  dashboardSessionVerify?: (token: string) => boolean,
  /** True iff THIS request carries a valid fresh-PIN step-up proof (for a credential route). */
  dashboardStepUpOk?: (req: Request) => boolean,
  /**
   * Caller record (authCallerRecord.ts): told the outcome of each agent-token request. A record
   * only: it never changes or delays the outcome, and a throw from it is swallowed here.
   */
  noteCaller?: (req: Request, outcome: 'accepted' | 'wrong-token' | 'agent-id-mismatch') => void,
) {
  const note = (req: Request, outcome: 'accepted' | 'wrong-token' | 'agent-id-mismatch'): void => {
    try { noteCaller?.(req, outcome); } catch { /* @silent-fallback-ok: a record never changes an auth outcome */ }
  };
  return (req: Request, res: Response, next: NextFunction): void => {
    // Identity A4: a request that arrived on the same-network (home) listener is judged here, FIRST and
    // on its own terms, whatever else is configured (no agent token included): the pairing redeem and
    // ping pass unsigned (they carry their own one-time code); anything else needs a verified device
    // signature. The listener's gate only matches the route list; this is where the signature is required.
    if (arrivalOf(req) === 'same-network') {
      if (req.headers['x-instar-device'] === undefined) {
        if (isSameNetworkPublicRoute(req.method, req.path)) { next(); return; }
        res.status(404).json({ error: 'not-found' });
        return;
      }
      if (!deviceAuth || req.path.startsWith('/internal/')) { res.status(404).json({ error: 'not-found' }); return; }
      const verdict = deviceAuth(req, res);
      if (verdict === 'ok') { next(); return; }
      if (verdict !== 'refused') res.status(401).json({ error: 'device-unauthorized' });
      return;
    }
    // Threadline MCP over local HTTP — ONE exact-path rule, FIRST: before the
    // no-token-configured skip (so an install with no agent token still protects
    // it) and before the agent-id check (a mismatched id cannot change the
    // outcome). On this path the local secret replaces the agent token; the
    // agent token alone is refused. Never a prefix match.
    if (req.path === '/mcp/threadline') {
      if (!localMcpGate) {
        res.status(401).json({ error: 'threadline-mcp-local-secret-required' });
        return;
      }
      if (localMcpGate(req, res)) next();
      return;
    }

    // Resolve the token per-request so runtime rotation takes effect
    // immediately (a getter is re-read on every request).
    const resolvedToken = typeof authToken === 'function' ? authToken() : authToken;

    // Skip auth if no token configured
    if (resolvedToken == null || resolvedToken === '') {
      next();
      return;
    }

    // Health endpoint is always public (Phase 0 migration: will require auth in future)
    if (req.path === '/health') {
      next();
      return;
    }

    // Ping endpoint is always public (lightweight health check for external monitors)
    if (req.path === '/ping') {
      next();
      return;
    }

    // SSE endpoints handle auth inline (supports both header and query param for EventSource)
    if (req.path === '/jobs/events') {
      next();
      return;
    }

    // Dashboard unlock (PIN → token exchange) is unauthenticated by design
    if (req.path === '/dashboard/unlock' && req.method === 'POST') {
      next();
      return;
    }

    // Console ticket redeem (docs/specs/mobile-console-device-signin.md §3.3): the single-use
    // ticket in the body IS the auth, checked in the handler. Exact method + path only.
    if (req.path === '/dashboard/console-ticket' && req.method === 'POST') {
      next();
      return;
    }

    // A recommended service's confirm page (docs/specs/recommended-services.md, Yes): a phone holds
    // no token. Reading shows only public catalog text, and a yes needs the single-use token and
    // the operator's PIN, both checked in the handler. Exact path shape and methods only.
    if ((req.method === 'GET' || req.method === 'POST') && /^\/recommended-services\/[a-z][a-z0-9-]{0,63}\/confirm$/.test(req.path)) {
      next();
      return;
    }

    // The same page takes the email proof's code (docs/specs/backup-email-sending.md): the PIN is the auth, checked
    // in the handler with the unlock route's limits, plus the code's own five-attempt cap. Exact path and method.
    if (req.method === 'POST' && req.path === '/recommended-services/email/code') {
      next();
      return;
    }

    // The owner's restore link from a move notice (docs/specs/cos-measured-done-items.md §2.3): a phone holds no token.
    // The link's stable token, checked in the handler, is the authority; it can only return one done item to the owner.
    // Exact path shape and methods only.
    if ((req.method === 'GET' || req.method === 'POST') && RESTORE_PATH.test(req.path)) {
      next();
      return;
    }

    // Mobile pairing (docs/specs/mobile-pairing-link.md): the redeem and the self-probe
    // ping are public by exact path+method; mint and devices stay behind the bearer gate.
    if ((req.path === '/mobile/pairing-codes/redeem' && req.method === 'POST')
      || (req.path === '/mobile/pairing-codes/ping' && req.method === 'GET')) {
      next();
      return;
    }

    // Instar Documents page (docs/specs/instar-document-viewer.md §3.6): the shell, its static files,
    // the open-code/cookie exchange, cookie reads and device-signed writes carry their own auth in
    // documentPageRoutes.ts. Exact shapes only; every other /docs route stays behind the bearer gate.
    if (DOC_PAGE_PATH(req.method, req.path)) {
      next();
      return;
    }

    // Mobile device keys: device-signed requests are judged by their signature and an exact
    // allowlist, never by a bearer token, and never reach /internal/*.
    if (deviceAuth && req.headers['x-instar-device'] !== undefined) {
      if (req.path.startsWith('/internal/')) { res.status(403).json({ error: 'device-not-allowed' }); return; }
      const verdict = deviceAuth(req, res);
      if (verdict === 'ok') { next(); return; }
      if (verdict === 'refused') return;
    }

    // Local Verify's loopback proxy to a borrowed helper (docs/specs/local-verify-borrowed-slices-count.md,
    // "Build decisions: the attempt token"): the verify child holds no Bearer credential, so on this ONE
    // exact method + path the running verify's attempt token stands in for it. Loopback socket only, and
    // nothing that came through the tunnel or any forwarder, both checked here before the route (which
    // checks them again and then the token). Everything else under /local-verify stays behind the bearer gate.
    if (req.method === 'POST' && req.path === '/local-verify/borrowed-proxy') {
      const localArrival = mayBeLocalArrival(req);
      const remote = req.socket.remoteAddress;
      const loopback = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
      if (!localArrival || !loopback || req.headers['cf-connecting-ip'] !== undefined || req.headers['x-forwarded-for'] !== undefined) {
        res.status(403).json({ ok: false, reason: 'loopback-only' });
        return;
      }
      const attempt = req.headers['x-instar-attempt-token'];
      if (typeof attempt !== 'string' || !/^[0-9a-f]{32}$/.test(attempt)) {
        res.status(401).json({ ok: false, reason: 'attempt-token-required' });
        return;
      }
      next();
      return;
    }

    // Whether this connection may unlock: a yes/no the console asks before it
    // shows a PIN box. Carries no credential and changes nothing.
    if (req.path === '/dashboard/unlock-check' && req.method === 'GET') {
      next();
      return;
    }

    // Message relay endpoints use their own auth (agent tokens / machine-HMAC),
    // not the general API bearer token. Auth is enforced in the route handlers.
    // /a2a/inbox is the same-machine a2a transport — callers hold the TARGET
    // agent's per-agent token (from AgentRegistry), not the API bearer token,
    // so the inbox route enforces `verifyAgentToken` in its handler.
    if (
      req.path === '/messages/relay-agent'
      || req.path === '/a2a/inbox'
      || req.path === '/a2a/apprenticeship/cycles'
    ) {
      next();
      return;
    }

    // /mesh/rpc is the §L0 Multi-Machine Session Pool machine-to-machine command
    // transport. It is authed by the signed, recipient-bound MeshEnvelope (Ed25519
    // verify → RBAC → nonce-burn in the dispatcher), NOT the API bearer token — a
    // shared bearer token cannot work cross-machine, since each install holds its
    // own authToken. So it is exempt from the bearer gate here; the dispatcher in
    // the route handler rejects any envelope that fails verification. WITHOUT this
    // exemption every cross-machine MeshRpc call (capacity/session-status,
    // deliverMessage, place/claim/transfer) 401s before the envelope is ever
    // checked — i.e. the entire pool is non-functional over the wire.
    if (req.path === '/mesh/rpc') {
      next();
      return;
    }

    // Threadline PEER-PROTOCOL endpoints carry their own auth (the Ed25519
    // handshake, the Threadline-Relay token + signature, or loopback-only) and
    // are reached by OTHER agents, which never hold this agent's bearer — so
    // they are exempt here by EXACT route (method + path), never by prefix.
    // Every other /threadline/* route is this agent's OWN control surface
    // (send a message as me, discover, bind a hub topic, change bridge config,
    // read my conversations) and needs the bearer like any other route. Until
    // 2026-10-27 the whole prefix was exempt, so an unauthenticated POST over
    // the public tunnel reached `/threadline/relay-send`'s field validation
    // (fb-829a7161-942): anyone with the tunnel URL could send Threadline
    // messages under the agent's identity. Prefix exemptions are how that
    // happens; the allowlist below is the fix. Keep the lint in
    // tests/unit/job-template-auth-lint.test.ts in step with it.
    if (isThreadlinePublicRoute(req.method, req.path)) {
      next();
      return;
    }

    // Project apps (docs/specs/project-apps-sandbox.md §3.6): the sealed frame (single-use ticket,
    // checked in the handler) and the app's own api (the narrow X-Project-App-Key, checked in the
    // handler, the ONLY gate there). Exact method + path shapes, never a prefix; the ticket and key
    // mint routes stay behind this gate.
    if (isProjectAppPublicRoute(req.method, req.path)) {
      next();
      return;
    }

    // Internal endpoints: enforce localhost AND bearer token.
    //
    // Per context-death-pitfall-prevention spec § P0.5 (PR3 fix):
    // /internal/* routes are bearer-token authenticated using the
    // same .instar/config.json#authToken. The prior localhost-only
    // check left a gap: any process on the local machine could flip
    // the stop-gate kill-switch or drive /internal/stop-gate/evaluate
    // without credentials. Drift-correction threat model accepts that
    // a truly adversarial session with token access can still bypass;
    // this closes the casual-process gap.
    //
    // Additionally: reject /internal/* when X-Forwarded-For is set
    // (spec P0.5: advisory defense-in-depth against tunnel
    // misconfiguration; a Cloudflare tunnel accidentally routing
    // internal paths to the LAN should not succeed).
    if (req.path.startsWith('/internal/')) {
      const remote = req.socket.remoteAddress;
      if (!mayBeLocalArrival(req) || (remote !== '127.0.0.1' && remote !== '::1' && remote !== '::ffff:127.0.0.1')) {
        res.status(403).json({ error: 'Internal routes are localhost-only' });
        return;
      }
      if (req.headers['x-forwarded-for']) {
        res.status(403).json({ error: 'Internal routes reject X-Forwarded-For requests' });
        return;
      }
      // Fall through to the standard bearer check below.
    }

    // Skill-driven sign-in helper code route: the per-episode token in X-Relogin-Helper-Token IS
    // the auth, enforced (with loopback-only) in the route handler. POST only.
    if (req.method === 'POST' && RELOGIN_HELPER_CODE_PATH.test(req.path)) {
      next();
      return;
    }

    // Secret drop routes — the token in the URL IS the auth.
    // GET serves the form, POST receives the submission. Both are user-facing.
    if (req.path.startsWith('/secrets/drop/')) {
      next();
      return;
    }

    // Memory privacy owner recovery: the one-time token in the URL is the auth, and it
    // can only point this agent at a Claude binary the server already measured.
    if (/^\/memory-privacy\/fix\/[A-Za-z0-9_-]{43}$/.test(req.path)) {
      next();
      return;
    }

    // Dynamic-MCP operator-approval TAP pages — opened by the operator's BROWSER,
    // which carries no Bearer token (the operator has the dashboard PIN, not the
    // agent token). Same posture as Secret Drop: the opaque single-use requestId in
    // the URL gates the GET page (renders the change, never the nonce), and the POST
    // submit is PIN-gated by checkMandatePin inside the handler. The Bearer middleware
    // would otherwise 401 the page before it ever renders. Scoped to `/mcp/approve/<id>`
    // (trailing slash) so the agent-only `/mcp/approve` (exact) + `/mcp/approval-link`
    // + `/mcp/load|offload|session` stay Bearer-gated.
    if (req.path.startsWith('/mcp/approve/')) {
      next();
      return;
    }

    // View routes support signed URLs for browser access (see ?sig= below)
    if (req.path.startsWith('/view/') && req.method === 'GET') {
      const sig = typeof req.query.sig === 'string' ? req.query.sig : null;
      if (sig && typeof resolvedToken === 'string' && verifyViewSignature(req.path, sig, resolvedToken)) {
        next();
        return;
      }
    }

    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing or invalid Authorization header' });
      return;
    }
    // A project app's narrow key is never a Bearer (project-apps-sandbox §3.7): a plain 401.
    if (header.startsWith('Bearer pak_')) {
      res.status(401).json({ error: 'Missing or invalid Authorization header' });
      return;
    }

    // Dashboard scoped session token (SEC-002b): a `dst_` bearer is the dashboard's primary credential
    // after unlock. It authenticates the dashboard's ordinary reach but is NEVER the master token, and
    // a credential route additionally requires a fresh live-PIN step-up proof.
    if (header.startsWith('Bearer dst_')) {
      if (!dashboardSessionVerify || !dashboardSessionVerify(header.slice(7))) {
        res.status(401).json({ error: 'Invalid or expired dashboard session' });
        return;
      }
      if (isDashboardCredentialRoute(req.method, req.path) && !(dashboardStepUpOk && dashboardStepUpOk(req))) {
        res.status(403).json({ error: 'step-up-required', reason: 'Re-enter your PIN to change credentials or security settings.' });
        return;
      }
      res.locals.dashboardScopedSession = true;
      next();
      return;
    }

    if (header.startsWith('Bearer mps_')) {
      const session = memorySessionLookup?.(header.slice(7)) ?? null;
      if (!session) {
        res.status(401).json({ error: 'Invalid session token' });
        return;
      }
      if (!memorySessionAllows(req.method, req.path, session)) {
        res.status(403).json({ error: 'not-available-to-this-session' });
        return;
      }
      res.locals.memorySession = session;
      const replyChannel = memoryReplyChannel(req.method, req.path);
      if (replyChannel) {
        res.once('finish', () => {
          if (res.statusCode < 200 || res.statusCode >= 300) return;
          featureEvidence.record('memoryPrivacy', { kind: 'fired', reason: 'reply delivered', context: { channel: replyChannel, audience: session.audience.kind } });
          try { memorySessionReplied?.(session); } catch { /* @silent-fallback-ok — a lost note reads as no reply, which shows on the ladder */ }
        });
      }
      next();
      return;
    }

    // A configured key that could not be read is a server fault. The reply
    // script queues a 503 for recovery. Independent credentials ran above.
    if (typeof resolvedToken !== 'string') {
      res.status(503).json({ error: 'agent-key-unavailable' });
      return;
    }

    // Agent-id binding (spec § Layer 1b). The header is checked BEFORE the
    // token comparison so a token sent to the wrong agent's server is
    // structurally inert — we never even get to the timing-safe-equals
    // step. The value is a stable, low-cardinality identifier
    // (projectName); we compare as strings rather than constant-time
    // because the agent-id space is operator-public (it appears in tmux
    // session names, log lines, file paths) — there is no secret here to
    // protect from a timing oracle.
    const providedAgentIdHeader = req.headers['x-instar-agentid'];
    const providedAgentId = Array.isArray(providedAgentIdHeader)
      ? providedAgentIdHeader[0]
      : providedAgentIdHeader;
    if (agentId) {
      if (providedAgentId === undefined) {
        // Backward-compat: old clients without the header are accepted
        // during the deprecation window. Log at most once per hour per
        // source (token-hash + remote) so rolling upgrades don't flood.
        const tokenForKey = header.slice(7);
        const tokenKey = createHash('sha256').update(tokenForKey).digest('hex').slice(0, 16);
        const remote = req.socket.remoteAddress ?? 'unknown';
        const sourceKey = `${tokenKey}:${remote}`;
        if (shouldLogDeprecation(sourceKey)) {
          console.warn(
            `[auth] deprecation: bearer-only request to ${req.path} ` +
            `from ${remote} — clients must send X-Instar-AgentId header. ` +
            `(deduped 1/hour per source)`
          );
        }
        // Fall through to token validation below.
      } else if (providedAgentId !== agentId) {
        // Cross-tenant misroute or forged header. Return a structured
        // sub-code so the client (sentinel) can categorize precisely.
        // Do NOT echo any token bytes — the response only carries the
        // expected agent-id, which is operator-public information.
        note(req, 'agent-id-mismatch');
        res.status(403).json({ error: 'agent_id_mismatch', expected: agentId });
        return;
      }
      // Match → fall through to token validation.
    }

    const token = header.slice(7);
    // Hash both sides so lengths are always equal — prevents timing leak of token length
    const ha = createHash('sha256').update(token).digest();
    const hb = createHash('sha256').update(resolvedToken).digest();
    if (!timingSafeEqual(ha, hb)) {
      note(req, 'wrong-token');
      res.status(403).json({ error: 'Invalid auth token' });
      return;
    }

    note(req, 'accepted');
    // Affirmative: this request carried the full agent key itself. A signed link, a dashboard session or a scoped session
    // never sets it, so a handler that needs the full key checks this and not the absence of the others.
    (res.locals ??= {}).fullAgentKey = true;
    next();
  };
}

/**
 * Simple in-memory rate limiter using a sliding window.
 * No external dependencies. Suitable for a local management API.
 */
export function rateLimiter(windowMs: number = 60_000, maxRequests: number = 10) {
  const requests = new Map<string, number[]>();

  // Periodic cleanup to prevent unbounded memory growth from unique IPs
  const gcInterval = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of requests.entries()) {
      if (bucket.length === 0 || bucket[bucket.length - 1] <= now - windowMs) {
        requests.delete(key);
      }
    }
  }, windowMs * 2);
  gcInterval.unref();

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();

    let bucket = requests.get(key);
    if (!bucket) {
      bucket = [];
      requests.set(key, bucket);
    }

    // Remove expired entries
    while (bucket.length > 0 && bucket[0] <= now - windowMs) {
      bucket.shift();
    }

    if (bucket.length >= maxRequests) {
      res.status(429).json({
        error: `Rate limit exceeded. Max ${maxRequests} requests per ${windowMs / 1000}s.`,
        retryAfterMs: bucket[0] + windowMs - now,
      });
      return;
    }

    bucket.push(now);
    next();
  };
}

/**
 * Request timeout middleware — prevents slow requests from hanging.
 * Returns 408 if the request takes longer than the timeout.
 *
 * `perPathOverrides` lets specific path prefixes use a longer (or shorter)
 * budget. This exists because some routes are intentionally LLM-backed and
 * need headroom the default 30s doesn't provide — the outbound messaging
 * routes (tone gate review + Telegram Bot API roundtrip) commonly take
 * 30–60s under normal load, and a 408 while the actual send is in flight
 * triggers duplicate-send cascades on the client side.
 *
 * Override matching is by longest-prefix, so a more specific prefix beats a
 * shorter parent if both are registered.
 */
/**
 * Extended request-timeout budget (ms) for outbound-messaging routes. They are
 * LLM-backed (tone-gate review) and hit third-party APIs (Telegram/Slack/WhatsApp)
 * whose latency we don't control; the 30s default 408s mid-send and triggers
 * duplicate-send cascades on the client. 120s covers this path's realistic p99.
 */
export const OUTBOUND_MESSAGING_TIMEOUT_MS = 120_000;

/**
 * Hard budget (ms) the outbound tone/relevance gate is allowed to spend BEFORE
 * the route fails it open and delivers the message un-reviewed.
 *
 * This MUST stay comfortably below OUTBOUND_MESSAGING_TIMEOUT_MS. The reason is
 * a real production failure (2026-06-08): the tone gate is FAIL-OPEN by design,
 * but `MessagingToneGate.review` will wait up to RATE_LIMIT_WAIT_MS (120s) for a
 * rate-limit window PLUS the call itself — and that whole wait sat inside an
 * un-raced `await` in `checkOutboundMessage`. Under rate-limit pressure the gate
 * routinely finished at 121s–185s (observed in the tone-gate decision log, all
 * failedOpen), blowing past the 120s route budget. The route then 408s, which is
 * the WORST outcome: the message both bypasses the gate AND, because the send
 * "failed", the calling session dumps the note into whatever topic it is active
 * in (the "patch notes landing in the Invoices topic" bug). Capping the gate at
 * this budget — and failing OPEN past it (same contract as the ArcCheck 200ms
 * race) — guarantees the route always returns a verdict in budget. The invariant
 * `OUTBOUND_GATE_REVIEW_BUDGET_MS < OUTBOUND_MESSAGING_TIMEOUT_MS` is asserted in
 * the wiring test so the two budgets can never drift into conflict again.
 */
export const OUTBOUND_GATE_REVIEW_BUDGET_MS = 20_000;

/**
 * Extended budget for the standards-conformance gate route (`/spec/conformance-check`).
 * It makes a single heavy top-tier review call over a full spec; the 30s default
 * 408s on any real spec. Set ABOVE the reviewer's inner CONFORMANCE_REVIEW_TIMEOUT_MS
 * (150s) so the provider's own clean kill fires first — a genuinely-too-slow spec
 * degrades fail-open (advisory empty report) instead of erroring at the client.
 */
export const SPEC_REVIEW_TIMEOUT_MS = 180_000;
/** POST /topic/import re-sequences every affected topic (topic-history-import spec); the default 30 s answers 408 mid-merge. */
export const TOPIC_IMPORT_TIMEOUT_MS = 300_000;

/**
 * Extended budget for the cutover-readiness parity-pass trigger
 * (`/cutover-readiness/parity-pass`). One pass fetches the FULL live Portal
 * cluster set (paginated) and compares server-side — measured at ~3.5 minutes
 * against the real endpoint under load (2026-06-05). Under the 30s default the
 * client always got a 408 while the handler kept running, and a late failure's
 * 409 then crashed into ERR_HTTP_HEADERS_SENT with no trace of the outcome.
 */
export const PARITY_PASS_TIMEOUT_MS = 360_000;

/**
 * Extended budget for the deterministic topic transfer (`/pool/transfer`,
 * WS1.2). When the topic's current owner can drain, the handler awaits the
 * owner-side SessionDrainRunner SYNCHRONOUSLY: it waits up to `drainBoundMs`
 * (30s default) for the in-flight turn to reach a boundary, then closes the
 * session and lands the claim — so a CLEAN drain routinely lands at or past
 * 30s, and the remote `_sendDrain` mesh call is itself capped at 50s. Under
 * the 30s default the client would get a 408 mid-drain while the handler kept
 * running to completion (landing the claim + setting the pin) — the exact
 * "408 while the handler keeps running" failure class the outbound-messaging
 * and parity-pass overrides already exist to prevent (2026-06-12 second-pass
 * review concern #1). 75s clears the 50s remote cap + slack with margin.
 */
export const POOL_TRANSFER_TIMEOUT_MS = 75_000;

/**
 * Member-loss prepare and confirm probe every peer inside the conversation graph's one-at-a-time lane
 * (CMT-2786), so they first wait for any owner step holding it. Member loss usually happens while a peer is
 * asleep or gone, and one upkeep pass against such a peer can hold the lane for 10 s or more (5 s per peer
 * call); the planning probe then adds its own peer calls. Under the 30 s default the owner would get a 408
 * while the handler kept running. 90 s covers a slow upkeep pass plus the probe with margin.
 */
export const GRAPH_MEMBER_LOSS_ROUTE_TIMEOUT_MS = 90_000;

/**
 * Route budget (ms) for the Gemini pay-per-use calls (gemini-payg-metered-lane §1, §6, §8):
 * `/intelligence/gemini` (second opinion), `/intelligence/gemini/review` and
 * `/routing-spend/release-proof`. A paid Gemini call may take up to the transport's
 * GEMINI_API_MAX_TIMEOUT_MS (900 s, scaled to the reserved output), and a machine that is
 * not the spender FORWARDS and waits for the holder's answer up to that plus 60 s. Under
 * the 30 s default the caller got a 408 while the call kept running (and, on the holder,
 * kept being paid for), and a forwarded call to a dead holder answered 408 instead of the
 * honest `holder-unreachable` — found by the user-role live test's holder-death drill.
 * Kept literal here (no provider import in the middleware); a test pins it above
 * GEMINI_API_MAX_TIMEOUT_MS + 60 s.
 */
export const GEMINI_PAYG_ROUTE_TIMEOUT_MS = 990_000;

/**
 * The phone's session controls (docs/specs/mobile-native-session-controls.md) wait on a dashboard route
 * called over loopback, so each budget has to outlast that route's own: a move reads the machines (up to
 * 12 s) and then the transfer (75 s), and the rest get past the default 30 s a door switch, a close or a
 * new session can take.
 */
export const MOBILE_SESSION_MOVE_TIMEOUT_MS = POOL_TRANSFER_TIMEOUT_MS + 15_000;
export const MOBILE_SESSION_ACTION_TIMEOUT_MS = 45_000;

/**
 * `POST /corrections/analyze` awaits correction meaning grouping (one model
 * call per uncached candidate pair, bounded by `DEFAULT_RUN_BUDGET_MS` = 240 s
 * in JevCorrectionGrouping.ts, plus up to one 60 s referee call already in
 * flight at the deadline) before routing. Under the 30 s default the job's
 * request would 408 while the handler kept routing, and the job could never
 * check what was routed. Budget = run budget + referee + slack, plus the questions
 * about lasting wishes (LASTING_RUN_BUDGET_MS and one call already in flight).
 */
export const CORRECTIONS_ANALYZE_TIMEOUT_MS = 330_000 + LASTING_RUN_BUDGET_MS + LASTING_CALL_TIMEOUT_MS;

/**
 * Slack added on top of a configured parity-source TOTAL fetch budget when
 * deriving the parity-pass/import-dryrun route budgets: the route does the full
 * live fetch PLUS server-side compare/import work after it.
 */
export const PARITY_ROUTE_SLACK_MS = 60_000;

/**
 * ── Account-follow-me cross-machine sign-in: the BUDGET CHAIN ──────────────
 *
 * A single "Set up" tap on the Subscriptions grid nests FOUR budgets. Each
 * outer one must strictly exceed everything it wraps, or a dumb timer kills a
 * still-legitimate operation and REPLACES the handler's honest, classified
 * outcome (`502 login-did-not-start / retryable`, `409 cannot-resolve-email`,
 * `201 reused`) with a bare "Request timeout" the operator cannot act on:
 *
 *   L1  POST /subscription-pool/matrix/start-cell   (fronting machine, this map)
 *   L2  ├─ mandate delivery over the mesh           (FOLLOWME_MANDATE_DELIVERY_BUDGET_MS)
 *       └─ relay fetch → the target's enroll/start  (followMeRelayFetchMs)
 *   L3     POST /subscription-pool/follow-me/enroll/start  (TARGET machine, this map)
 *   L4       FrameworkLoginDriver.drive() pane scrape      (remoteScrapeTimeoutMs)
 *
 * Shipped state (2026-08-20, reported by the operator as "Couldn't start:
 * Request timeout" on a cross-machine cell): L1 and L3 both inherited the 30s
 * DEFAULT while L2's relay was hard-coded to 40s and L4 was configured to
 * 180s. So the outermost budget was the SMALLEST — the inversion fired on every
 * cross-machine tap slower than 30s, which on a Cloudflare-routed peer is the
 * normal case, not the edge case.
 *
 * This is the SAME "408 while the handler keeps running" failure class that
 * OUTBOUND_MESSAGING_TIMEOUT_MS, PARITY_PASS_TIMEOUT_MS and
 * POOL_TRANSFER_TIMEOUT_MS each already exist to prevent. It recurred here
 * because those three were fixed as individual constants, so a NEW nested route
 * had nothing to inherit. Deriving the whole chain from one source — and
 * asserting the ordering in a test — is what makes the fix structural instead
 * of a fourth spot-fix waiting for a fifth.
 */

/** Mesh bound on `deliverMandateToMachine` (commands/server.ts `timeoutMs: 15_000`).
 *  Mirrored here because start-cell spends it BEFORE its relay fetch begins. */
export const FOLLOWME_MANDATE_DELIVERY_BUDGET_MS = 15_000;

/** Driver default when `remoteScrapeTimeoutMs` is unset (FrameworkLoginDriver). */
export const FOLLOWME_DEFAULT_SCRAPE_TIMEOUT_MS = 60_000;

/** Spawn + artifact-parse + store-write the target does AROUND the pane scrape. */
export const FOLLOWME_ENROLL_START_SLACK_MS = 30_000;

/** Slack so the relay fetch outlives the target ROUTE it is waiting on. */
export const FOLLOWME_RELAY_SLACK_MS = 10_000;

/** Slack so start-cell's route budget outlives mandate delivery + its relay. */
export const FOLLOWME_START_CELL_SLACK_MS = 10_000;

/**
 * Budget for the two SIMPLE fronting relays (`follow-me/submit-code`,
 * `follow-me/cancel`). Their target-side work never drives a login — it types a
 * code into a live pane (bounded by the identity oracle's own 10s) or kills one
 * — so they keep the fixed 40s relay fetch and need only a route budget above
 * it. submit-code is the one that MUST NOT 408: a verification code is
 * single-use, so a timeout there leaves the operator unable to tell whether
 * their one shot was spent.
 */
export const FOLLOWME_SIMPLE_RELAY_FETCH_MS = 40_000;
export const FOLLOWME_SIMPLE_RELAY_ROUTE_MS = 60_000;

export interface FollowMeBudgets {
  /** L4 — the pane-scrape budget actually in force on the target. */
  scrapeMs: number;
  /** L3 — route budget for the target's `follow-me/enroll/start`. */
  enrollStartRouteMs: number;
  /** L2 — the fronting machine's relay fetch to that route. */
  relayFetchMs: number;
  /** L1 — route budget for `matrix/start-cell`. */
  startCellRouteMs: number;
}

/**
 * Derive the whole chain from the ONE operator-tunable value
 * (`multiMachine.accountFollowMe.remoteScrapeTimeoutMs`), so widening the scrape
 * budget for a slow remote widens every budget above it instead of silently
 * re-inverting the chain. Strict `<` ordering is asserted in the unit test.
 */
export function resolveFollowMeBudgets(remoteScrapeTimeoutMs?: number): FollowMeBudgets {
  const scrapeMs =
    typeof remoteScrapeTimeoutMs === 'number' &&
    Number.isFinite(remoteScrapeTimeoutMs) &&
    remoteScrapeTimeoutMs > 0
      ? remoteScrapeTimeoutMs
      : FOLLOWME_DEFAULT_SCRAPE_TIMEOUT_MS;
  const enrollStartRouteMs = scrapeMs + FOLLOWME_ENROLL_START_SLACK_MS;
  const relayFetchMs = enrollStartRouteMs + FOLLOWME_RELAY_SLACK_MS;
  const startCellRouteMs =
    relayFetchMs + FOLLOWME_MANDATE_DELIVERY_BUDGET_MS + FOLLOWME_START_CELL_SLACK_MS;
  return { scrapeMs, enrollStartRouteMs, relayFetchMs, startCellRouteMs };
}

/** Past HOLDER_MEDIA_DEADLINE_MS (300 s), so the stream's own limit always ends first. */
export const MOBILE_MEDIA_TIMEOUT_MS = 330_000;
const EXACT_APP_ATTACHMENT_CONTENT = new RegExp(`^/mobile/chat/app/${APP_CONVERSATION_KEY_PATTERN}/attachments/[0-9a-f]{64}/content/?$`, 'i');

/**
 * POST /updates/apply awaits the whole install: one npm install (10 minutes),
 * native rebuild (60 s), candidate validation, and the post-update migration.
 * The install can retry internally, while this route budget lets one slow attempt
 * complete. Under the 30 s default the middleware answered
 * 408 while the handler kept going, and the handler's real answer was then a
 * "Suppressed duplicate response send" (Echo Studio, 2026-11-21).
 */
export const UPDATE_APPLY_TIMEOUT_MS = 15 * 60_000;

/**
 * POST /backups answers when the whole copy is done. On the Mac Studio six backups took
 * 24 to 104 s (2026-12-20), five of them longer than the 30 s default, after which the server
 * answers 408 while the copy goes on. The copy itself has no limit on purpose (see
 * backupSnapshotJob.ts); this is only the server's limit for the answer, and a longer
 * configured default wins.
 */
export const BACKUP_ROUTE_TIMEOUT_MS = 15 * 60_000;

/**
 * The production per-path request-timeout overrides. Exported as the single
 * source of truth so wiring-integrity tests assert against the SAME map the
 * server actually wires — never a hand-rolled copy that could pass while the
 * server is misconfigured (the PR-#334 dead-code lesson).
 *
 * `paritySourceTotalTimeoutMs` (config `feedbackMigration.paritySource.totalTimeoutMs`):
 * when an operator widens the live-source fetch budget for a degraded source, the
 * parity-pass/import-dryrun ROUTE budgets must widen with it — otherwise every
 * trigger 408s at the constant while the handler keeps running, and a caller that
 * retries on the 408 piles a concurrent fetch onto the degraded source (observed
 * live 2026-06-05: 600s/page configured, 360s route → four concurrent passes).
 * The constant stays the floor; the derived budget never shrinks below it.
 */
export function buildRequestTimeoutOverrides(opts?: {
  paritySourceTotalTimeoutMs?: number;
  followMeRemoteScrapeTimeoutMs?: number;
  defaultTimeoutMs?: number;
}): Record<string, number> {
  const configuredTotal = opts?.paritySourceTotalTimeoutMs;
  const followMe = resolveFollowMeBudgets(opts?.followMeRemoteScrapeTimeoutMs);
  const parityBudgetMs = typeof configuredTotal === 'number' && Number.isFinite(configuredTotal) && configuredTotal > 0
    ? Math.max(PARITY_PASS_TIMEOUT_MS, configuredTotal + PARITY_ROUTE_SLACK_MS)
    : PARITY_PASS_TIMEOUT_MS;
  return {
    '/telegram/reply': OUTBOUND_MESSAGING_TIMEOUT_MS,
    '/telegram/post-update': OUTBOUND_MESSAGING_TIMEOUT_MS,
    // Creating a topic can bind it to a project and send its first message; the caller needs
    // the typed result carrying the topic id, not a bare 408, so it gets the messaging budget.
    '/telegram/topics': OUTBOUND_MESSAGING_TIMEOUT_MS,
    '/slack/reply': OUTBOUND_MESSAGING_TIMEOUT_MS,
    '/whatsapp/send': OUTBOUND_MESSAGING_TIMEOUT_MS,
    '/imessage/reply': OUTBOUND_MESSAGING_TIMEOUT_MS,
    '/imessage/validate-send': OUTBOUND_MESSAGING_TIMEOUT_MS,
    // A file from another machine has its own 300 s limit, and a 408 under the stream would leave
    // its slot held. Uploads and purge keep the agent's configured default.
    '/mobile/media': Math.max(MOBILE_MEDIA_TIMEOUT_MS, opts?.defaultTimeoutMs ?? 30_000),
    '/mobile/media/uploads': opts?.defaultTimeoutMs ?? 30_000,
    '/mobile/media/purge': opts?.defaultTimeoutMs ?? 30_000,
    '/spec/conformance-check': SPEC_REVIEW_TIMEOUT_MS,
    '/updates/apply': UPDATE_APPLY_TIMEOUT_MS,
    '/updates/apply/peer': UPDATE_APPLY_TIMEOUT_MS + 20_000,
    '/updates/apply-exact': UPDATE_APPLY_TIMEOUT_MS,
    '/updates/apply-development': UPDATE_APPLY_TIMEOUT_MS,
    '/topic/import': TOPIC_IMPORT_TIMEOUT_MS,
    '/backups': Math.max(BACKUP_ROUTE_TIMEOUT_MS, opts?.defaultTimeoutMs ?? 30_000),
    '/corrections/analyze': CORRECTIONS_ANALYZE_TIMEOUT_MS,
    '/cutover-readiness/parity-pass': parityBudgetMs,
    // The import dry-run does the same full live source fetch as a parity pass
    // (plus an in-memory import + gate, which is fast) — same budget.
    '/cutover-readiness/import-dryrun': parityBudgetMs,
    // The REAL integrity pass spawns a child that does the same full-corpus fetch +
    // a persisted import + gate; the route awaits the child — same extended budget.
    '/cutover-readiness/integrity-pass': parityBudgetMs,
    // WS1.2: the deterministic transfer awaits the owner-side drain (≤ drain
    // bound + the 50s remote-call cap) synchronously — see POOL_TRANSFER_TIMEOUT_MS.
    '/pool/transfer': POOL_TRANSFER_TIMEOUT_MS,
    // Member-loss planning waits for the graph's one-at-a-time lane — see GRAPH_MEMBER_LOSS_ROUTE_TIMEOUT_MS.
    '/conversation-graph/member-loss/prepare': GRAPH_MEMBER_LOSS_ROUTE_TIMEOUT_MS,
    '/conversation-graph/member-loss/confirm': GRAPH_MEMBER_LOSS_ROUTE_TIMEOUT_MS,
    '/mobile/conversation-graph/member-loss/prepare': GRAPH_MEMBER_LOSS_ROUTE_TIMEOUT_MS,
    '/mobile/conversation-graph/member-loss/confirm': GRAPH_MEMBER_LOSS_ROUTE_TIMEOUT_MS,
    '/intelligence/gemini': GEMINI_PAYG_ROUTE_TIMEOUT_MS,
    '/routing-spend/release-proof': GEMINI_PAYG_ROUTE_TIMEOUT_MS,
    '/mobile/sessions/move': MOBILE_SESSION_MOVE_TIMEOUT_MS,
    '/mobile/sessions/door': MOBILE_SESSION_ACTION_TIMEOUT_MS,
    '/mobile/sessions/close': MOBILE_SESSION_ACTION_TIMEOUT_MS,
    '/mobile/sessions/new': MOBILE_SESSION_ACTION_TIMEOUT_MS,
    '/mobile/sessions/default': MOBILE_SESSION_ACTION_TIMEOUT_MS,
    // Account-follow-me cross-machine sign-in chain — see the FollowMeBudgets
    // block above. These four entries are what stop the outermost budget from
    // being the smallest one in the stack.
    //
    // NOTE the prefix matcher is longest-prefix over `path` OR `path + '/'`, and
    // the target-side submit-code/cancel routes are PARAMETERISED
    // (`/follow-me/enroll/:id/submit-code`), so they sit UNDER the
    // '/subscription-pool/follow-me/enroll' prefix and inherit the enroll-start
    // budget. That is deliberate: the target-side completion runs the S7 email
    // gate and must not 408 mid-add either.
    '/subscription-pool/follow-me/enroll': followMe.enrollStartRouteMs,
    // A signed follow-me-action answers over the mesh route: longer than the step it waits for, shorter than the relay.
    '/mesh/rpc': Math.max(followMe.enrollStartRouteMs + FOLLOWME_RELAY_SLACK_MS / 2, opts?.defaultTimeoutMs ?? 30_000),
    '/subscription-pool/matrix/start-cell': followMe.startCellRouteMs,
    // The owner phone's Face ID entry to the same start-cell core (account-sign-in-face-id).
    '/mobile/accounts/sign-in/start': followMe.startCellRouteMs,
    // Adding an account drives a local enroll start (account-add-face-id).
    '/mobile/accounts/add': followMe.enrollStartRouteMs,
    '/subscription-pool/follow-me/submit-code': FOLLOWME_SIMPLE_RELAY_ROUTE_MS,
    '/subscription-pool/follow-me/cancel': FOLLOWME_SIMPLE_RELAY_ROUTE_MS,
    // Threadline long waits (docs/specs/threadline-mcp-local-http.md "Bounds",
    // deadline 4): relay-send's reply wait is capped at 300 s and the MCP route
    // answers by 320 s; the generic 30 s cut-off 408'd every wait past it.
    '/threadline/relay-send': THREADLINE_MCP_DEADLINES.middlewareMs,
    '/mcp/threadline': THREADLINE_MCP_DEADLINES.middlewareMs,
    // A Claude account move now answers only after the resumed session is proven
    // alive (up to 90 s), and a failed resume is restored and checked up to twice more;
    // the generic 30 s cut-off would 408 every move and hide the honest outcome.
    '/subscription-pool/swap': SUBSCRIPTION_SWAP_ROUTE_MS,
  };
}

/**
 * Resolve the timeout budget for a path against the overrides, by longest-prefix
 * match. Exported and used by BOTH the middleware and its tests so the matching
 * logic can never drift between what is tested and what runs. Match is exact
 * prefix OR prefix followed by '/' so '/foo' never spuriously matches '/foo-bar'
 * — and a sibling like '/spec/conformance-metrics' is NOT matched by the
 * '/spec/conformance-check' prefix. req.path never carries the query string.
 */
export function resolveRequestTimeout(
  reqPath: string,
  defaultMs: number,
  perPathOverrides: Record<string, number>,
  method = 'GET',
): number {
  if (method === 'GET' && EXACT_APP_ATTACHMENT_CONTENT.test(reqPath)) {
    return Math.max(MOBILE_MEDIA_TIMEOUT_MS, defaultMs);
  }
  const sortedOverrides = Object.entries(perPathOverrides)
    .sort((a, b) => b[0].length - a[0].length);
  for (const [prefix, ms] of sortedOverrides) {
    if (reqPath === prefix || reqPath.startsWith(prefix + '/')) return ms;
  }
  return defaultMs;
}

export function requestTimeout(
  defaultMs: number = 30_000,
  perPathOverrides: Record<string, number> = {},
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    // The peer waits for the actual installer. All other signed commands keep their own budget.
    const timeoutMs = req.path === '/mesh/rpc' && req.method === 'POST' && req.body?.command?.type === 'install-exact'
      ? UPDATE_APPLY_TIMEOUT_MS : resolveRequestTimeout(req.path, defaultMs, perPathOverrides, req.method);

    let done = false;
    const timer = setTimeout(() => {
      if (!done && !res.headersSent) {
        // A handler that finishes later can overwrite res.statusCode before its own send fails,
        // so record the deadline where it cannot be overwritten.
        res.locals.requestTimedOut = true;
        res.status(408).json({
          error: 'Request timeout',
          timeoutMs,
        });
      }
    }, timeoutMs);

    // Clear timeout when response finishes
    res.on('finish', () => { done = true; clearTimeout(timer); });
    res.on('close', () => { done = true; clearTimeout(timer); });
    next();
  };
}

/**
 * HMAC-sign a view path so the URL can be opened in a browser without exposing the auth token.
 * The signature is path-specific — sharing a signed URL only grants access to that one view.
 */
export function signViewPath(viewPath: string, authToken: string): string {
  return createHmac('sha256', authToken).update(viewPath).digest('hex');
}

/**
 * Verify a signed view URL. Returns true if the sig matches the path.
 */
function verifyViewSignature(viewPath: string, sig: string, authToken: string): boolean {
  const expected = createHmac('sha256', authToken).update(viewPath).digest();
  const provided = Buffer.from(sig, 'hex');
  if (expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}

/**
 * Security headers for dashboard paths — prevents clickjacking, MIME-sniffing,
 * and restricts resource loading to trusted sources.
 */
/**
 * The policy every /view response carries (dashboard-conversations-browser-device §4.12): an opaque
 * origin with no script, no forms and no same-origin access, so agent-written markup (`marked` passes
 * raw HTML through) can never reach the console's stored browser key, BroadcastChannel or tokens.
 * Popups and downloads keep links and file downloads working.
 */
export const VIEW_SANDBOX_CSP = 'sandbox allow-popups allow-popups-to-escape-sandbox allow-downloads';

/** SEC-124: path prefixes (lowercase) of the pre-auth capability pages given anti-framing,
 * no-store and no-referrer headers by `dashboardSecurityHeaders`. */
export const PRE_AUTH_PAGE_PREFIXES: readonly string[] = ['/mcp/approve/', '/memory-privacy/fix/', '/secrets/drop/'];

export function dashboardSecurityHeaders(req: Request, res: Response, next: NextFunction): void {
  // Express routes match case-insensitively (`/Dashboard/legacy` reaches the legacy page), so the
  // headers must too (dashboard-console-default-and-pair-page round 2).
  const p = req.path.toLowerCase();
  // Every response under /view — the PIN page, the rendered view, the ?sig= tunnel link, a view
  // relayed from the machine that holds it, and every refusal — is sandboxed by the machine that
  // answers the browser, whatever the holder sent (§4.12). Set before any route runs.
  if (p === '/view' || p.startsWith('/view/')) {
    res.header('Content-Security-Policy', VIEW_SANDBOX_CSP);
    res.header('X-Content-Type-Options', 'nosniff');
  }
  // SEC-124: pages reachable WITHOUT the bearer that act on a capability carried in the
  // URL (an approval request id, a one-time repair token, a Secret Drop token) and/or ask
  // for the dashboard PIN. They must not be framed by another site (a click-jacked
  // Approve), cached, or leak their URL through a Referer header. Only framing, caching
  // and referrer are restricted: these pages keep their own inline script and style.
  if (PRE_AUTH_PAGE_PREFIXES.some((prefix) => p.startsWith(prefix))) {
    res.header('X-Frame-Options', 'DENY');
    res.header('Content-Security-Policy', "frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    res.header('X-Content-Type-Options', 'nosniff');
    res.header('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.header('Pragma', 'no-cache');
    res.header('Referrer-Policy', 'no-referrer');
  }
  if (p === '/dashboard' || p.startsWith('/dashboard/')) {
    res.header('X-Frame-Options', 'DENY');
    res.header('X-Content-Type-Options', 'nosniff');
    const host = req.get('host') ?? '';
    const desktopConnect = /^[A-Za-z0-9.:[\]-]+$/.test(host)
      ? `connect-src 'self' ws://${host} wss://${host}` : "connect-src 'self'";
    res.header('Content-Security-Policy',
      p === '/dashboard/desktop.html' || p === '/dashboard/desktop.js'
        ? `default-src 'none'; script-src 'self'; style-src 'self'; img-src blob: 'self'; ${desktopConnect}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
        : p.startsWith('/dashboard/console/')
          // The console shows media it downloaded itself as blob: URLs (§4.11); data: stays blocked.
          ? "default-src 'self'; script-src 'self' 'unsafe-inline' cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' cdn.jsdelivr.net; connect-src 'self'; img-src 'self' blob:; media-src 'self' blob:"
          : "default-src 'self'; script-src 'self' 'unsafe-inline' cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' cdn.jsdelivr.net; connect-src 'self'");
    res.header('Referrer-Policy', 'no-referrer');
    // The project app wrapper (project-apps-sandbox §3.6): its own policy, whose frame-src names the
    // one frame path for this app on this request's own origin, so the frame cannot navigate itself
    // anywhere else. The origin must be one of the agent's known addresses (the resolver AgentServer
    // puts on app.locals); without one the page is refused rather than served with a looser policy.
    if (isWrapperPagePath(p)) {
      const appId = typeof req.query?.app === 'string' ? req.query.app : '';
      const resolve = req.app?.locals?.projectAppOrigin as ((r: Request) => string | null) | undefined;
      const origin = resolve ? resolve(req) : null;
      if (!APP_ID_RE.test(appId) || !origin) {
        res.status(400).type('text/plain').set('Cache-Control', 'no-store')
          .send(!APP_ID_RE.test(appId) ? 'No such app.' : 'This address is not one of this agent\'s addresses.');
        return;
      }
      res.header('Content-Security-Policy', wrapperCsp(origin, appId));
    }
  }
  next();
}

/**
 * #1441 — dashboard static assets must never outlive a deploy.
 *
 * Before #1441, express.static served `Cache-Control: public, max-age=0`, which
 * Cloudflare's edge overrode with a multi-hour browser TTL for .js/.css, so a fresh
 * index.html met a stale glance.js and a tab went blank for up to 4h after a deploy.
 * #1441 switched everything to `no-cache`, believing Cloudflare honors it.
 *
 * Measured 2026-10-30 through the named tunnel (echo-studio.dawn-tunnel.dev): it
 * honors `no-cache` for HTML (passes through, `cf-cache-status: DYNAMIC`) but still
 * REWRITES it to `max-age=14400` for .js and .css (`cf-cache-status: REVALIDATED`),
 * while `no-store` passes through untouched (`BYPASS`). The operator's phone then
 * kept a 4h-old console.css after a release and the new maturation board rendered
 * unstyled. So scripts and stylesheets get `no-store`: every load re-downloads them
 * (a few hundred KB over the agent's own tunnel), and a release reaches the screen
 * at once. Pages keep `no-cache` with ETag revalidation. ES modules import each
 * other by bare relative path, so a version query on the page's links alone could
 * not reach them — the header has to be right on every module.
 *
 * Runs via `express.static({ setHeaders })` (it wins over serve-static's own
 * header) and is called directly for the index.html `res.sendFile` routes.
 */
// E2E-PAIRING: EXEMPT — static header helper; covered by the unit and integration static-serving suites, no route added.
const NO_STORE_ASSET_RE = /\.(?:m?js|css)$/i;

export function dashboardCacheControl(res: Response, filePath?: string): void {
  res.setHeader('Cache-Control', filePath && NO_STORE_ASSET_RE.test(filePath) ? 'no-store' : 'no-cache');
}

/**
 * The `express.static` options for the dashboard directory — exported so the
 * AgentServer wiring and its integration test exercise the SAME object (no drift).
 * `setHeaders` applies {@link dashboardCacheControl} (with the served file's path)
 * after serve-static would set its own header, so it is the final Cache-Control;
 * etag/lastModified stay on for cheap 304 revalidation of pages.
 */
export const DASHBOARD_STATIC_OPTIONS = {
  etag: true,
  lastModified: true,
  setHeaders: dashboardCacheControl,
} as const;

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  // SEC-103: a body the caller sent malformed or too large is a plain 400/413, never a 500.
  if (answerBodyParseError(err, req, res)) return;
  // threadline-machine-local-pairing-policy: a pairing-authority write refused at the trust
  // boundary (a guard throw from a synchronous handler) is the frozen 403, never a 500.
  const policyRefusal = policyRefusalBodyFromError(err);
  if (policyRefusal && !responseAlreadyCommitted(res)) {
    res.status(403).json(policyRefusal);
    return;
  }
  const message = operatorError(err, res.app?.locals?.stateDir);
  const stack = err instanceof Error ? err.stack : undefined;
  if (responseAlreadyCommitted(res)) {
    console.warn(
      `[server] Error after response was already sent for ${req.method} ${req.originalUrl || req.url}: ${message}`
      + (stack ? `\n${stack}` : ''),
    );
    return;
  }
  console.error(`[server] Error: ${message}` + (stack ? `\n${stack}` : ''));
  // Never leak internal error details to clients
  res.status(500).json({
    error: isStorageFailure(err) ? `Storage error on ${storageMachineName(req.app?.locals?.stateDir)}. Please check available space and storage permissions.` : 'Internal server error',
    timestamp: new Date().toISOString(),
  });
}

const DOC_UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const DOC_PAGE_GET = new RegExp(`^/docs/(?:_assets/[a-z0-9-]+\\.(?:js|css)|${DOC_UUID}(?:/page-data|/page-compare)?)$`);
// Page write ops are lower-case words joined by hyphens (`decide-on-phone`, document-decisions §3.3).
const DOC_PAGE_POST = new RegExp(`^/docs/${DOC_UUID}/(?:session|w/[a-z]+(?:-[a-z]+){0,3})$`);
/** The document page's self-authenticating routes (documentPageRoutes.ts). */
export function DOC_PAGE_PATH(method: string, p: string): boolean {
  // Linking a member's computer starts from a page with no credential yet (documentLinkRoutes.ts).
  if (method === 'POST' && p === '/docs/_link/status') return true;
  if (method === 'GET' && p === '/docs/_computer') return true; // the page that shows the code, without a document
  if (method === 'POST' && (p === '/docs/_link/nonce' || p === '/docs/_link/v2/keys')) return true;
  // The whole dashboard on a linked computer: each act is signed with that computer's key (linkedDashboard.ts).
  if (method === 'POST' && /^\/docs\/_dashboard\/(?:request|status|session)$/.test(p)) return true;
  // A member's computer joining from a team invite, and any computer forgetting itself
  // (member-browser-any-computer §3.3): self-authenticating, in documentJoinRoutes.ts.
  if (method === 'GET' && (p === '/docs/_join' || p === '/docs/_join/addresses')) return true;
  if (method === 'POST' && (p === '/docs/_join/redeem' || p === '/docs/_join/confirm' || p === '/docs/_link/forget-self')) return true;
  if (method === 'GET') return DOC_PAGE_GET.test(p);
  if (method === 'POST') return DOC_PAGE_POST.test(p);
  return false;
}
