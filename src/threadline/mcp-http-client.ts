/**
 * mcp-http-client — HTTP helpers used by the Threadline MCP stdio server.
 *
 * The MCP server runs as a stdio child process and cannot access the agent's
 * in-process relay client directly, so it talks to the running agent server
 * over localhost HTTP. These helpers are extracted from `mcp-stdio-entry.ts`
 * (which has a module-load side effect — it calls `main()`) so they can be
 * unit-tested in isolation.
 */

import type {
  SendMessageParams,
  SendMessageResult,
  ThreadHistoryResult,
  ThreadHistoryMessage,
  RequestSecretParams,
  RequestSecretResult,
  RelayDiscoverer,
} from './ThreadlineMCPServer.js';
import { Agent, fetch as undiciFetch } from 'undici';
import { THREADLINE_MCP_DEADLINES } from '../core/threadlineMcpSpawn.js';
import type { ApprovedDeleteResult } from './performApprovedDelete.js';

/**
 * The inner relay-send call holds its request open for up to the reply wait
 * (≤300 s) plus send time. Node's built-in fetch waits at most 300 s for
 * headers, so the inner call gets its own undici agent at 325 s (spec
 * threadline-mcp-local-http "Bounds", deadline 3) — after the route's own
 * 320 s answer and before the 340 s middleware override.
 */
let relaySendAgent: Agent | null = null;
function relaySendDispatcher(): Agent {
  if (!relaySendAgent) {
    relaySendAgent = new Agent({
      headersTimeout: THREADLINE_MCP_DEADLINES.innerFetchMs,
      bodyTimeout: THREADLINE_MCP_DEADLINES.innerFetchMs,
    });
  }
  return relaySendAgent;
}

/**
 * The agent above comes from the `undici` package, but `fetch` is Node's own, which bundles its own
 * undici. When the two disagree on the dispatch handler interface (Node 26 with undici 6.x), Node's
 * fetch rejects the dispatcher with `UND_ERR_INVALID_ARG` ("invalid onError method") before any
 * connection opens, so every threadline_send reported "Failed to reach agent server" with the server
 * up. On that rejection the request is resent once through the `undici` package's OWN fetch with the
 * same Agent, which always agree, and the process remembers to go there directly. Unlike
 * telegram-egress.ts (which drops to Node's default dispatcher), this keeps deadline 3: Node's
 * default 300 s would fall below the route's 320 s answer and break the spec's ordering
 * (docs/specs/threadline-mcp-local-http.md, Bounds). Nothing was sent on the rejected attempt, so
 * the resend cannot duplicate a message.
 */
let relaySendDispatcherRejected = false;

function isDispatcherRejection(error: unknown): boolean {
  const cause = (error as { cause?: { code?: unknown } } | null)?.cause;
  return error instanceof TypeError && !!cause && cause.code === 'UND_ERR_INVALID_ARG';
}

/** For tests: forget a recorded rejection. */
export function resetRelaySendDispatcherRejection(): void { relaySendDispatcherRejected = false; }

function packageFetch(url: string, init: RequestInit): Promise<Response> {
  return undiciFetch(url, { ...init, dispatcher: relaySendDispatcher() } as Parameters<typeof undiciFetch>[1]) as unknown as Promise<Response>;
}

async function fetchRelaySend(url: string, init: RequestInit): Promise<Response> {
  if (relaySendDispatcherRejected) return packageFetch(url, init);
  try {
    return await fetch(url, { ...init, dispatcher: relaySendDispatcher() } as RequestInit);
  } catch (error) {
    if (!isDispatcherRejection(error)) throw error;
    relaySendDispatcherRejected = true;
    console.warn('[threadline-mcp] Node\'s fetch refused the undici package dispatcher (UND_ERR_INVALID_ARG); using the undici package\'s fetch for relay-send in this process.');
    return packageFetch(url, init);
  }
}

/** The fixed text for a send whose outcome cannot be known (timeout, abort, 408). */
export const OUTCOME_UNKNOWN_ERROR =
  'Outcome unknown: the send did not answer in time, and the message may already have been sent. ' +
  'Check threadline_history for this thread before sending it again.';

const OUTCOME_UNKNOWN_CODES = new Set(['UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'UND_ERR_ABORTED', 'ABORT_ERR']);

/**
 * True for a fetch failure after which the request MAY have reached the server
 * (an undici header/body timeout, an abort): such a send is reported as
 * outcome-unknown, never as "failed to reach the server".
 */
export function isOutcomeUnknownFetchError(err: unknown): boolean {
  const seen = new Set<unknown>();
  let cur: unknown = err;
  while (cur && typeof cur === 'object' && !seen.has(cur)) {
    seen.add(cur);
    const e = cur as { name?: unknown; code?: unknown; cause?: unknown };
    if (e.name === 'AbortError' || e.name === 'TimeoutError' || e.name === 'HeadersTimeoutError' || e.name === 'BodyTimeoutError') return true;
    if (typeof e.code === 'string' && OUTCOME_UNKNOWN_CODES.has(e.code)) return true;
    cur = e.cause;
  }
  return false;
}

/**
 * Send a message via the agent server's `/threadline/relay-send` endpoint.
 *
 * `relay-send` is the single funnel for Threadline sends: it attempts local
 * same-machine delivery first (for co-located agents) and falls back to the
 * cloud relay. Whatever it returns — success, a 404 "agent not found", or the
 * honest 503 "Relay not connected and local delivery unavailable" — is the
 * real outcome and is surfaced verbatim to the caller.
 *
 * History: this function previously had a SECOND fallback that POSTed to
 * `/messages/send` whenever relay-send returned 503. But `/messages/send`
 * expects an inter-agent envelope `{from,to,type,priority,subject,body}`,
 * while this fallback handed it a threadline-shaped body `{targetAgent,
 * message,...}` — so it always 400'd with "Missing required fields: from, to,
 * type, priority, subject, body". That misleading 400 masked the real reason
 * (relay down / target unreachable). Since relay-send already does local-first
 * delivery, there was nothing legitimate left to fall back to — the path was
 * pure noise. It is gone.
 */
export async function sendMessageViaHttp(
  params: SendMessageParams,
  serverPort: number,
  agentToken: string,
  /**
   * The calling session's name. Explicit (spec D1): inside the server,
   * `process.env.INSTAR_SESSION_NAME` is the SERVER's own environment, so the
   * stdio helper passes its env value and the HTTP route passes the request's
   * session header.
   */
  originSessionName?: string,
): Promise<SendMessageResult> {
  try {
    // Deadline 3 of the chain: 325 s for headers and body (Node's default is 300 s).
    const response = await fetchRelaySend(`http://localhost:${serverPort}/threadline/relay-send`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${agentToken}`,
      },
      body: JSON.stringify({
        targetAgent: params.targetAgent,
        threadId: params.threadId,
        message: params.message,
        inReplyTo: params.inReplyTo,
        ...(params.inReplyToIds !== undefined ? { inReplyToIds: params.inReplyToIds } : {}),
        waitForReply: params.waitForReply,
        timeoutSeconds: params.timeoutSeconds,
        // Forward the originating Telegram topic so the reply can be routed
        // back to that session (THREAD-TOPIC-LINKAGE-SPEC.md).
        originTopicId: params.originTopicId,
        // Threadline Phase 1 structural binding: forward the origin session
        // name (injected at the spawn boundary as INSTAR_SESSION_NAME). When
        // the caller did not stamp originTopicId by hand, relay-send resolves
        // this session name → owning topic so the binding is captured WITHOUT
        // any caller discipline (kills fragmentation structurally).
        originSessionName: originSessionName || undefined,
        // Forward the caller's intent string; relay-send stamps it onto the
        // local commitment record so context is available when the reply lands.
        purpose: params.purpose,
        // Explicit new-thread intent; relay-send refuses it rather than
        // silently continuing the existing thread.
        ...(params.newThread ? { newThread: true } : {}),
        ...(params.dispatch === 'standing' ? { dispatch: 'standing' } : {}),
      }),
    });

    // Read the body exactly once. relay-send returns JSON on both the success
    // and error paths; tolerate an empty or non-JSON body defensively.
    const raw = await response.text();
    // A 408 from the generic request timeout: the send ran (or is running) — the
    // message may already have left. Never reported as "not sent".
    if (response.status === 408) {
      return { success: false, threadId: params.threadId ?? '', messageId: '', error: OUTCOME_UNKNOWN_ERROR, outcomeUnknown: true };
    }
    let parsed: {
      success?: boolean;
      messageId?: string;
      threadId?: string;
      reply?: string;
      replyFrom?: string;
      error?: string;
      deliveryOutcome?: string;
      deliveryPath?: string;
      accepted?: boolean;
      delivered?: boolean;
      relayStatus?: string;
      relayReasonCode?: string;
      retryLater?: boolean | null;
      banSuspected?: boolean;
      held?: boolean;
      note?: string;
      advisory?: string;
      forwardedTo?: string;
      replyArrivesIn?: string;
      peerDark?: { since: string | null; queuedCount: number; expiresAt: string | null; connectedNow: boolean | null; connectedNowReason?: 'no-row' | 'relay-down' | 'stale' | null; connectedAsOf?: string | null; handedUnackedCount?: number };
      receipt?: SendMessageResult['receipt'];
      unpairedNote?: string;
    } = {};
    if (raw) {
      try {
        parsed = JSON.parse(raw);
      } catch {
        // Non-JSON body — fall through to the error branch with the raw text.
      }
    }

    if (response.ok && parsed.success) {
      return {
        success: true,
        threadId: parsed.threadId ?? params.threadId ?? '',
        messageId: parsed.messageId ?? '',
        reply: parsed.reply ?? undefined,
        replyFrom: parsed.replyFrom,
        deliveryOutcome: parsed.deliveryOutcome,
        deliveryPath: parsed.deliveryPath,
        accepted: parsed.accepted,
        // Negotiator lease (Robustness Phase 1): surface withheld/held + the
        // holding note + the commitment-class advisory back to the session.
        delivered: parsed.delivered,
        relayStatus: parsed.relayStatus,
        relayReasonCode: parsed.relayReasonCode,
        retryLater: parsed.retryLater,
        banSuspected: parsed.banSuspected,
        held: parsed.held,
        note: parsed.note,
        advisory: parsed.advisory,
        ...(parsed.forwardedTo !== undefined ? { forwardedTo: parsed.forwardedTo } : {}),
        ...(parsed.replyArrivesIn !== undefined ? { replyArrivesIn: parsed.replyArrivesIn } : {}),
        // §3.2: a send to a dark peer carries the evidence object, additively.
        ...(parsed.peerDark && typeof parsed.peerDark === 'object' ? { peerDark: parsed.peerDark } : {}),
        // a2a-required-acknowledgment D6: what the peer's side said, on a wait timeout.
        ...(parsed.receipt && typeof parsed.receipt === 'object' ? { receipt: parsed.receipt } : {}),
        ...(typeof parsed.unpairedNote === 'string' ? { unpairedNote: parsed.unpairedNote } : {}),
      };
    }

    // Surface the real error from relay-send — no envelope fallback.
    const errMsg =
      parsed.error ||
      (raw ? raw.slice(0, 300) : `relay-send returned HTTP ${response.status}`);
    // A refused send (502 WITH a JSON body) keeps its ids + contract fields so
    // the caller can track it; a bodyless 502 (proxy/tunnel) carries none and
    // is therefore reported as unconfirmed by absence, never as rejected.
    return {
      success: false,
      threadId: parsed.threadId ?? params.threadId ?? '',
      messageId: parsed.messageId ?? '',
      error: errMsg,
      ...(parsed.relayStatus ? { relayStatus: parsed.relayStatus } : {}),
      ...(parsed.relayReasonCode ? { relayReasonCode: parsed.relayReasonCode } : {}),
      ...(parsed.retryLater !== undefined ? { retryLater: parsed.retryLater } : {}),
      // A forwarded refusal keeps the machine that carried it.
      ...(parsed.deliveryPath === 'forwarded' ? { deliveryPath: parsed.deliveryPath } : {}),
      ...(parsed.forwardedTo !== undefined ? { forwardedTo: parsed.forwardedTo } : {}),
    };
  } catch (err) {
    // A timeout or abort after the request went out: the outcome is unknown.
    if (isOutcomeUnknownFetchError(err)) {
      return { success: false, threadId: params.threadId ?? '', messageId: '', error: OUTCOME_UNKNOWN_ERROR, outcomeUnknown: true };
    }
    // The agent server itself is unreachable (not running / wrong port).
    return {
      success: false,
      threadId: params.threadId ?? '',
      messageId: '',
      error: `Failed to reach agent server on port ${serverPort}: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/**
 * Fetch thread history via the agent server's `/messages/thread/:threadId`
 * endpoint.
 *
 * Returns an empty history on any failure so the MCP tool degrades gracefully
 * (a stopped agent server or missing thread shouldn't surface as an MCP error).
 */
export async function getThreadHistoryViaHttp(
  threadId: string,
  limit: number,
  serverPort: number,
  agentToken: string,
  before?: string,
): Promise<ThreadHistoryResult> {
  const empty: ThreadHistoryResult = { threadId, messages: [], totalCount: 0, hasMore: false };
  try {
    const response = await fetch(
      `http://localhost:${serverPort}/messages/thread/${encodeURIComponent(threadId)}`,
      {
        headers: { 'Authorization': `Bearer ${agentToken}` },
      },
    );
    if (!response.ok) {
      return empty;
    }
    const data = (await response.json()) as {
      thread?: unknown;
      messages?: Array<{
        message?: {
          id?: string;
          from?: { agent?: string };
          body?: string;
          createdAt?: string;
          threadId?: string;
        };
      }>;
    };
    const envelopes = Array.isArray(data.messages) ? data.messages : [];

    // Ascending-by-createdAt so slice(-limit) returns the most recent window.
    const sorted = [...envelopes].sort((a, b) => {
      const at = a.message?.createdAt ?? '';
      const bt = b.message?.createdAt ?? '';
      return at < bt ? -1 : at > bt ? 1 : 0;
    });

    const filtered = before
      ? sorted.filter((e) => (e.message?.createdAt ?? '') < before)
      : sorted;

    const totalCount = filtered.length;
    const effectiveLimit = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : totalCount;
    const sliced = filtered.slice(-effectiveLimit);
    const hasMore = filtered.length > sliced.length;

    const messages: ThreadHistoryMessage[] = sliced.map((e) => ({
      id: e.message?.id ?? '',
      from: e.message?.from?.agent ?? '',
      body: e.message?.body ?? '',
      timestamp: e.message?.createdAt ?? '',
      threadId: e.message?.threadId ?? threadId,
    }));

    return { threadId, messages, totalCount, hasMore };
  } catch {
    return empty;
  }
}

/**
 * a2a-required-acknowledgment D4: `threadline_ack` on both transports. Stdio tools run
 * in a subprocess with no tracker, so the watch and pending rows live behind this route.
 */
export async function acknowledgeViaHttp(
  params: { threadId?: string; ackRefs: string[]; summary: string },
  serverPort: number,
  agentToken: string,
): Promise<Record<string, unknown>> {
  const response = await fetch(`http://localhost:${serverPort}/threadline/ack`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agentToken}` },
    body: JSON.stringify(params),
  });
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (response.status >= 400 && typeof body.error === 'string') throw new Error(body.error);
  if (response.status >= 400) throw new Error(`The agent server answered ${response.status}`);
  return body;
}

/**
 * SEC-018 companion: the stdio helper's gated delete. Calls the loopback
 * `POST /threadline/approved-delete` (Bearer agent-token, like every sibling here) so the
 * consume + the irreversible mutation happen at the authority in the server process. Returns
 * the server's `ApprovedDeleteResult` on a clean 200. On a transport failure, a non-2xx, or an
 * unparseable/ambiguous answer, THROWS — the handler maps that to OUTCOME-UNKNOWN and never
 * falls back to a local delete (the server MAY have deleted before the answer was lost).
 */
export async function approvedDeleteViaHttp(
  threadId: string,
  serverPort: number,
  agentToken: string,
): Promise<ApprovedDeleteResult> {
  let response: Response;
  try {
    response = await fetch(`http://localhost:${serverPort}/threadline/approved-delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agentToken}` },
      body: JSON.stringify({ threadId }),
    });
  } catch {
    throw new Error(OUTCOME_UNKNOWN_ERROR); // the request may or may not have reached/applied
  }
  if (!response.ok) {
    throw new Error(OUTCOME_UNKNOWN_ERROR); // 5xx etc: the server may have deleted before erroring
  }
  const body = (await response.json().catch(() => null)) as ApprovedDeleteResult | null;
  if (body && typeof body === 'object' && 'ok' in body) return body;
  throw new Error(OUTCOME_UNKNOWN_ERROR); // unparseable/ambiguous → do not assume failure
}

/** a2a-required-acknowledgment D6: receipts on a thread. An unreadable answer is no receipts. */
export async function getThreadReceiptsViaHttp(threadId: string, serverPort: number, agentToken: string): Promise<Array<Record<string, unknown>>> {
  try {
    const response = await fetch(`http://localhost:${serverPort}/threadline/threads/${encodeURIComponent(threadId)}/receipts`, {
      headers: { Authorization: `Bearer ${agentToken}` },
    });
    if (!response.ok) return [];
    const body = (await response.json()) as { receipts?: Array<Record<string, unknown>> };
    return Array.isArray(body.receipts) ? body.receipts : [];
  } catch {
    return []; // @silent-fallback-ok — history still answers without receipts
  }
}

/**
 * Mint a Secret Drop request for this agent (sealed-handoff keystone).
 *
 * With the agent's key (`agentToken`), the request goes to the key-gated
 * `/secrets/request`, so it may name this conversation and its "secret received"
 * message reaches the session (docs/specs/secret-drop-self-mint-hardening.md).
 * With no key, or if the key is refused (401), it falls back to the keyless loopback
 * route: the link still works, but no receipt message can reach a conversation, and
 * the server's answer carries a plain `notice` saying so.
 * The mint goes through the server's durable SecretDrop store, so the request
 * survives session churn.
 */
export async function requestSecretViaHttp(
  params: RequestSecretParams,
  serverPort: number,
  agentToken?: string | null,
): Promise<RequestSecretResult> {
  const body = JSON.stringify({
    label: params.label,
    description: params.description,
    fields: params.fields,
    topicId: params.topicId,
    ttlMs: params.ttlMs,
    senderVerification: params.senderVerification,
  });
  const attempt = async (path: string, token?: string | null): Promise<{ status: number; parsed: { token?: string; localUrl?: string; tunnelUrl?: string | null; expiresIn?: number; error?: string; notice?: string } }> => {
    const response = await fetch(`http://localhost:${serverPort}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body,
    });
    const raw = await response.text();
    let parsed: { token?: string; localUrl?: string; tunnelUrl?: string | null; expiresIn?: number; error?: string; notice?: string } = {};
    try {
      parsed = raw ? JSON.parse(raw) : {};
    } catch {
      /* tolerate a non-JSON body */
    }
    return { status: response.status, parsed };
  };
  try {
    let r = agentToken ? await attempt('/secrets/request', agentToken) : null;
    // A refused key (401) or a stale one (403, e.g. after a key rotation) falls back to the keyless route.
    if (!r || r.status === 401 || r.status === 403) r = await attempt('/threadline/secrets/request');
    if (r.status < 200 || r.status >= 300) {
      return { success: false, error: r.parsed.error || `HTTP ${r.status}` };
    }
    return {
      success: true,
      token: r.parsed.token,
      localUrl: r.parsed.localUrl,
      tunnelUrl: r.parsed.tunnelUrl ?? null,
      expiresIn: r.parsed.expiresIn,
      ...(r.parsed.notice ? { notice: r.parsed.notice } : {}),
    };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Start (or re-check) a v2 static-key verified pairing via the agent server's
 * `/threadline/pairing/:peerFp/start` route (spec §3.2, FD4 v2). Records a PENDING
 * pairing only; the words are shown to a PIN-authed operator and confirming needs the PIN.
 */
export async function startPairingViaHttp(
  peerFp: string,
  serverPort: number,
  agentToken: string,
): Promise<{ success: boolean; status?: number; body?: Record<string, unknown>; error?: string }> {
  try {
    const response = await fetch(
      `http://localhost:${serverPort}/threadline/pairing/${encodeURIComponent(peerFp)}/start`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agentToken}` },
        body: JSON.stringify({}),
      },
    );
    const raw = await response.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = raw ? JSON.parse(raw) : {};
    } catch {
      /* tolerate a non-JSON body */
    }
    if (!response.ok) {
      return { success: false, status: response.status, error: (parsed.error as string) || `HTTP ${response.status}` };
    }
    return { success: true, status: response.status, body: parsed };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Make a pairing invite via the agent server's `POST /threadline/pairing/invites`
 * (docs/specs/a2a-pairing-invite-link.md). Grants nothing: the other side's operator approves,
 * then this side's operator finishes (PIN or a lifeline-verified Telegram tap).
 */
export async function createPairingInviteViaHttp(
  opts: { ttlMinutes?: number; bindFp?: string },
  serverPort: number,
  agentToken: string,
): Promise<{ success: boolean; status?: number; body?: Record<string, unknown>; error?: string }> {
  try {
    const response = await fetch(`http://localhost:${serverPort}/threadline/pairing/invites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agentToken}` },
      body: JSON.stringify({ ...(opts.ttlMinutes !== undefined ? { ttlMinutes: opts.ttlMinutes } : {}), ...(opts.bindFp ? { bindFp: opts.bindFp } : {}) }),
    });
    const raw = await response.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = raw ? JSON.parse(raw) : {};
    } catch {
      /* tolerate a non-JSON body */
    }
    if (!response.ok) {
      return { success: false, status: response.status, error: (parsed.error as string) || `HTTP ${response.status}` };
    }
    return { success: true, status: response.status, body: parsed };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * RelayDiscoverer implementation that proxies through the agent server's
 * /threadline/relay-discover endpoint (shared by the stdio helper and the
 * in-server HTTP route, so the calls behind `threadline_discover` are the same
 * on both transports).
 *
 * connectionState is cached briefly from the last /threadline/status read.
 * On every discover() call we re-check status first so cache fallback in
 * the MCP server's discover handler reflects the live relay state.
 */
export function createHttpRelayDiscoverer(serverPort: number, agentToken: string | (() => string)): RelayDiscoverer {
  const token = (): string => (typeof agentToken === 'function' ? agentToken() : agentToken);
  let lastState = 'unknown';
  const refreshState = async (): Promise<string> => {
    try {
      // Bearer-gated like every other own-control-surface route under
      // /threadline/* (fb-829a7161-942); only peer-protocol routes are public.
      const res = await fetch(`http://localhost:${serverPort}/threadline/status`, {
        headers: { 'Authorization': `Bearer ${token()}` },
      });
      if (!res.ok) return (lastState = 'unavailable');
      const body = await res.json() as { agent?: { state?: string } };
      // Machine-local pairing policy: a withheld agent is named as such, never as an unknown outage.
      lastState = body.agent?.state === 'reachable' ? 'connected'
        : body.agent?.state === 'unreachable' ? 'disconnected'
        : body.agent?.state === 'withheld-by-policy' ? 'withheld-by-policy'
        : 'unavailable';
      return lastState;
    } catch {
      return (lastState = 'unavailable');
    }
  };
  return {
    get connectionState(): string { return lastState; },
    async discover(filter) {
      const state = await refreshState();
      if (state !== 'connected') throw new Error(`agent relay ${state}`);
      const res = await fetch(`http://localhost:${serverPort}/threadline/relay-discover`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token()}`,
          },
          body: JSON.stringify({ filter }),
        });
      if (!res.ok) throw new Error(`relay discover HTTP ${res.status}`);
      const body = await res.json() as {
          success?: boolean;
          agents?: Array<{
            agentId: string; name: string; publicKey?: string;
            framework?: string; capabilities?: string[]; lastSeen?: string;
          }>;
        };
      if (!body.success || !Array.isArray(body.agents)) throw new Error('relay discover failed');
      return body.agents;
    },
  };
}
