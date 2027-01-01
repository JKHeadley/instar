/**
 * poolPeerFetch — the ONE place a pool-scope read dials a peer, so that every
 * rope outcome reaches the shared health authority.
 *
 * Why this exists. Selection (`resolveMeshPeerPreferredSelection`) picks the
 * highest-priority ADMISSIBLE rope, and admissible is not the same as alive.
 * The selection fix shipped on 2026-10-22 without this half, and the result was
 * the original defect in a new costume: pool reads settled on a LAN rope
 * measured dead from the reader (`HTTP 000`) while the same peer answered on
 * its tunnel (`HTTP 200`), and nothing ever told rope health the LAN dial had
 * failed — so the next read chose it again, forever. A selection layer with no
 * feedback cannot converge; it can only be lucky.
 *
 * Recording here closes that loop against the SAME `PeerEndpointResolver`
 * instance the lease transport and the recovery prober already feed, so one
 * failed pool dial demotes the rope and the following read picks the healthy
 * one. No new state, no second source of truth.
 *
 * Rope health is a fact about the ROPE, never about the endpoint's verdict: any
 * Response that came back proves the rope carried traffic, so an HTTP 500
 * records `ok: true` — the path works and the application disagreed. Only a
 * thrown error (DNS failure, connection refused, timeout/abort) is a rope
 * failure. Conflating the two would demote a healthy rope every time a peer
 * returned 503 for a dark feature, which is most of them.
 *
 * A `last-known-url` carries no rope identity — it is not one of the three
 * transports health is keyed on — so its outcome is deliberately not recorded
 * rather than being attributed to a rope it may not belong to.
 */

/** The three transports rope health is keyed on. Narrower than PeerEndpointKind
 *  on purpose: `last-known-url` is not a rope. */
import { isPeerUrlAllowedForCredentials, type PeerEndpointSelection } from './peerUrlGuard.js';
import { isPeerBooting } from './BootReadiness.js';
import { isAuthRefusal, peerAuthRefusals } from '../core/peerAuthRefusals.js';
import { classifyPoolRouteGet, LEGACY_DAYS_READ, POOL_ROUTE_GET_MAX_BYTES, poolRouteMark, poolRouteMayKeep } from '../core/poolRouteGet.js';

export type RopeKind = 'tailscale' | 'lan' | 'cloudflare';

export interface RopeResultRecorder {
  (machineId: string, kind: RopeKind, ok: boolean, latencyMs: number, url?: string): void;
}

/** The shape `resolvePeerUrls()` already hands every fan-out site. `ropes`,
 *  when present, is every rope for the peer in priority order. */
export interface PoolPeerTarget {
  machineId: string;
  url: string;
  kind?: string | null;
  ropes?: ReadonlyArray<{ url: string; kind: string }>;
}

function ropeKindOf(kind: string | null | undefined): RopeKind | null {
  return kind === 'tailscale' || kind === 'lan' || kind === 'cloudflare' ? kind : null;
}

/**
 * A Cloudflare edge error: the tunnel answered on the peer's behalf because it
 * could not reach the peer (520-530, e.g. 530 "origin unreachable"). Instar
 * never sends these codes itself, so the reply proves the ROPE is down, not that
 * the peer disagreed. Recorded as a rope failure; the 2026-11-02 Studio saw a
 * peer's tunnel return 530 on every pooled read while its Tailscale rope worked,
 * and the rope was recorded healthy each time, so it was chosen again forever.
 */
export function isCloudflareEdgeFailure(kind: string | null | undefined, status: number): boolean {
  return kind === 'cloudflare' && status >= 520 && status <= 530;
}

function isAbort(err: unknown): boolean {
  const name = (err as { name?: string } | null)?.name;
  return name === 'AbortError' || name === 'TimeoutError';
}

/** Caller rejected a dial BEFORE network activity. Not a rope failure or a retry signal. */
export class PoolPeerAdmissionError extends Error {
  override readonly name = 'PoolPeerAdmissionError';
}

/**
 * The peer answered with the boot beacon's typed "starting" 503: it is up but still
 * booting, so no route ran. Thrown (like a refused connection was before listen
 * early) so every caller reads it as "unreached, retry" — never as the plain 503
 * most fan-outs read as "feature off there". The rope worked, so it records ok.
 */
export class PoolPeerBootingError extends Error {
  override readonly name = 'PoolPeerBootingError';
  constructor(readonly machineId: string) { super('peer-starting'); }
}

/**
 * Drop-in for `fetch(`${peer.url}${path}`, init)` that reports the rope outcome.
 *
 * Deliberately transparent: it returns the raw `Response` and rethrows the
 * original error, so a call site keeps its own status handling and its own
 * `catch`. Nothing about admission is decided for the FIRST rope — the caller
 * still runs `isPeerUrlAllowedForCredentials` before dialling.
 *
 * Fallthrough (read-only requests only). When the request is a GET and the
 * rope proved dead — the dial threw (refused, no route, DNS) or a Cloudflare
 * edge error came back — the next rope in `peer.ropes` is tried, provided it
 * passes the same credential guard (never relaxed: no caller allowlist is
 * applied, so a fallback rope is held to the strict default). An abort or
 * timeout is not retried: the caller's signal is shared, so its budget is
 * spent. Any real reply from the peer, whatever its status, is returned as-is.
 * Non-GET requests never fall through: they may act on the peer.
 */
export async function poolPeerFetch(
  record: RopeResultRecorder | undefined,
  peer: PoolPeerTarget,
  path: string,
  init?: Parameters<typeof fetch>[1],
  fetchImpl: typeof fetch = fetch,
  admit: (rope: { url: string; kind: string }) => boolean = defaultAdmit,
): Promise<Response> {
  const method = String(init?.method ?? 'GET').toUpperCase();
  // pool-route-get: an allowed read that would send this machine's token goes over the signed mesh
  // instead, and only there (no bearer fallback). Not an allowed path, or no mesh: unchanged below.
  if (method === 'GET' && carriesBearer(init)) {
    const signed = await signedPoolRouteGet(peer.machineId, path, init?.signal ?? null);
    if (signed) return signed;
  }
  const fallbacks = method === 'GET' && Array.isArray(peer.ropes)
    ? peer.ropes.filter((r) => r && r.url !== peer.url && typeof r.url === 'string')
    : [];
  const attempts: Array<{ url: string; kind?: string | null }> = [{ url: peer.url, kind: peer.kind }, ...fallbacks];
  let lastError: unknown = null;
  let lastEdge: Response | null = null;
  for (let i = 0; i < attempts.length; i++) {
    const rope = attempts[i];
    if (i > 0 && !admit({ url: rope.url, kind: String(rope.kind ?? '') })) continue;
    const kind = ropeKindOf(rope.kind);
    const started = Date.now();
    try {
      const res = await fetchImpl(`${rope.url}${path}`, init);
      const edge = isCloudflareEdgeFailure(rope.kind, res.status);
      if (kind && record) record(peer.machineId, kind, !edge, Date.now() - started, rope.url);
      if (!edge && isPeerBooting(res)) {
        void lastEdge?.body?.cancel().catch(() => {});
        void res.body?.cancel().catch(() => {});
        throw new PoolPeerBootingError(peer.machineId);
      }
      if (!edge) { void lastEdge?.body?.cancel().catch(() => {}); await noteAuthOutcome(peer.machineId, init, res); return res; }
      void lastEdge?.body?.cancel().catch(() => {});
      lastEdge = res;
    } catch (err) {
      if (err instanceof PoolPeerAdmissionError || err instanceof PoolPeerBootingError) {
        void lastEdge?.body?.cancel().catch(() => {});
        throw err;
      }
      if (kind && record) record(peer.machineId, kind, false, Date.now() - started, rope.url);
      if (isAbort(err)) { void lastEdge?.body?.cancel().catch(() => {}); throw err; }
      if (i === attempts.length - 1) { if (lastEdge) return lastEdge; throw err; }
      lastError = err;
    }
  }
  if (lastEdge) return lastEdge;
  throw lastError;
}

/** The signed mesh read of one peer route; set once at boot when the signed mesh is wired. */
export type PoolRouteSignedRead = (machineId: string, path: string, timeoutMs: number, have?: string) => Promise<{ ok: boolean; status: number; result?: unknown; reason?: string }>;
let poolRouteSignedRead: PoolRouteSignedRead | null = null;
const POOL_ROUTE_GET_TIMEOUT_MS = 8_000;

/**
 * The last whole answers of other machines, so an unchanged list is not sent again. In memory only: at most
 * 32 MiB of answer text, the one used longest ago goes first: room for one full round of the evolution archive
 * and the attention list of three machines (about 21 MB), so none of them pushes the others out in turn. The keys (machine and path, a search's words
 * included) are not in that count, and after a failed read an answer can stay until it is pushed out.
 */
const KEPT_MIN_BYTES = 1024;
export const KEPT_TOTAL_BYTES = 8 * POOL_ROUTE_GET_MAX_BYTES;
interface KeptAnswer { body: string; mark: string; bytes: number }
const kept = new Map<string, KeptAnswer>();
let keptBytes = 0;

function dropKept(key: string): void {
  const old = kept.get(key);
  if (!old) return;
  kept.delete(key);
  keptBytes -= old.bytes;
}

/** Remember one whole answer under its machine and its exact path (a reader's key is part of the path, so no two readers share one). */
function keepAnswer(key: string, body: string): void {
  dropKept(key);
  const bytes = Buffer.byteLength(body, 'utf8');
  if (bytes < KEPT_MIN_BYTES) return;
  kept.set(key, { body, mark: poolRouteMark(body), bytes });
  keptBytes += bytes;
  while (keptBytes > KEPT_TOTAL_BYTES) dropKept(kept.keys().next().value as string);
}

/** How many answers are held and their size, for tests and a look from outside. */
export function keptPoolAnswers(): { count: number; bytes: number } {
  return { count: kept.size, bytes: keptBytes };
}

/** Called by server.ts once the signed mesh client exists; null (tests, no mesh) keeps the bearer reads. */
export function installPoolRouteGet(read: PoolRouteSignedRead | null): void {
  poolRouteSignedRead = read;
  kept.clear();
  keptBytes = 0;
}

/**
 * pool-route-get (src/core/poolRouteGet.ts): a peer's allowed read-only route over the signed mesh,
 * as a Response its caller reads exactly as it read the bearer reply. Null when this read does not go
 * signed (no mesh wired here, or a route this verb does not cover), so the caller keeps its old read.
 * Throws when the signed read fails or is refused, or a managed route has a query no caller sends:
 * that machine's failure, and no token is sent after.
 * LEGACY_DAYS_READ is signed or not at all, so it throws also when no mesh is wired here.
 *
 * The mark of the answer held from the last read goes along; "same" stands only when the machine answers it now
 * for exactly that mark. Every failure is thrown as before: a held answer is never used in its place.
 */
export async function signedPoolRouteGet(machineId: string, path: string, signal?: AbortSignal | null): Promise<Response | null> {
  if (!poolRouteSignedRead) {
    if (path === LEGACY_DAYS_READ) throw new Error('signed pool read refused: no signed mesh on this machine');
    return null;
  }
  const cls = classifyPoolRouteGet(path);
  if (cls === 'unmanaged') return null;
  // A managed route with a query no caller sends is refused here, and never sent by bearer instead.
  if (cls === 'managed-refused') throw new Error('signed pool read refused: query shape not allowed');
  signal?.throwIfAborted();
  const key = `${machineId}\n${path}`;
  const mayKeep = poolRouteMayKeep(path);
  const held = mayKeep ? kept.get(key) : undefined;
  const pending = held
    ? poolRouteSignedRead(machineId, path, POOL_ROUTE_GET_TIMEOUT_MS, held.mark)
    : poolRouteSignedRead(machineId, path, POOL_ROUTE_GET_TIMEOUT_MS);
  const res = signal
    ? await Promise.race([
      pending,
      new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })),
    ])
    : await pending;
  pending.catch(() => { /* @silent-fallback-ok: the abort above already ended this read */ });
  if (!res.ok && (res.status === 401 || res.status === 403)) peerAuthRefusals.recordSignedReadRefused(machineId);
  const said = res.ok ? res.result as { ok?: unknown; status?: unknown; same?: unknown; body?: unknown } | null | undefined : null;
  const same = held !== undefined && said?.ok === true && said.status === 200 && said.same === held.mark;
  if (res.ok && !same) dropKept(key);
  // One answer is either the mark or the text; one that carries both is malformed, whatever the mark says.
  if (said?.same !== undefined && said.body !== undefined) { dropKept(key); throw new Error('signed pool read refused: malformed answer'); }
  const answer = signedAnswerResponse(same ? { ...res, result: { ok: true, status: 200, body: held.body } } : res);
  if (same) {
    if (kept.get(key) === held) { kept.delete(key); kept.set(key, held); } // used last, so it goes last
  } else if (mayKeep && answer.status === 200) keepAnswer(key, said!.body as string);
  if (answer.status < 300) peerAuthRefusals.recordSignedRead(machineId); // status is always 200 or more here
  return answer;
}

/** Only an absent mesh permits the lazy credentialed callback. A null result here
 * means the direct address was rejected. Never interpret a missing rule as no mesh. */
export async function readPoolDisplay(peer: PoolPeerTarget, path: string, signal: AbortSignal,
  direct: () => Promise<Response>, allow?: readonly string[]): Promise<Response | null> {
  if (classifyPoolRouteGet(path) !== 'allowed') throw new Error('signed pool read refused: query shape not allowed');
  if (poolRouteSignedRead) {
    const answer = await signedPoolRouteGet(peer.machineId, path, signal);
    if (!answer) throw new Error('signed pool read refused: no answer');
    return answer;
  }
  if (!isPeerUrlAllowedForCredentials({ url: peer.url, kind: (peer.kind ?? 'last-known-url') as PeerEndpointSelection['kind'] }, allow).ok) return null;
  return direct();
}

/** Whether a read of `path` goes over the signed mesh here, so no token is sent and the address check for tokens does not apply. */
export function poolRouteGoesSigned(path: string): boolean {
  return poolRouteSignedRead !== null && classifyPoolRouteGet(path) !== 'unmanaged';
}

/**
 * Whether this machine may ask `peer` for `path` at all. Only a read that sends this machine's token needs an
 * address approved for tokens; a signed read sends none, and poolPeerFetch never falls back from it to the token.
 */
export function peerReadAllowed(peer: { url: string; kind?: PeerEndpointSelection['kind'] | null }, path: string, extraHostSuffixes?: readonly string[]): boolean {
  return poolRouteGoesSigned(path) || isPeerUrlAllowedForCredentials({ url: peer.url, kind: peer.kind ?? 'last-known-url' }, extraHostSuffixes).ok;
}

/** Whether a signed read failed because the other machine does not take it yet: an older version without the signed read, or without this path. */
export function signedReadUnauthorized(err: unknown): boolean {
  return err instanceof Error && /^signed pool read refused: (?:claim-unauthorized|path-not-allowed)$/.test(err.message);
}

/** The answer of a signed command that ran one of the peer's own routes, as the Response of that route; throws when it did not run. */
export function signedAnswerResponse(res: Awaited<ReturnType<PoolRouteSignedRead>>): Response {
  if (!res.ok) throw new Error(`signed pool read refused: ${res.reason ?? `HTTP ${res.status}`}`);
  const body = res.result as { ok?: unknown; status?: unknown; body?: unknown; reason?: unknown } | null | undefined;
  if (!body || body.ok !== true || typeof body.status !== 'number' || typeof body.body !== 'string') {
    throw new Error(`signed pool read refused: ${String(body?.reason ?? 'malformed answer')}`);
  }
  if (!Number.isInteger(body.status) || body.status < 200 || body.status > 599) throw new Error('signed pool read refused: bad status');
  if (Buffer.byteLength(body.body, 'utf8') > POOL_ROUTE_GET_MAX_BYTES) throw new Error('signed pool read refused: too large');
  const empty = body.status === 204 || body.status === 205 || body.status === 304;
  return new Response(empty ? null : body.body, { status: body.status, headers: { 'content-type': 'application/json; charset=utf-8' } });
}

/** Whether the request carried a Bearer credential (only those say anything about trust). */
function carriesBearer(init: Parameters<typeof fetch>[1] | undefined): boolean {
  try {
    const v = new Headers(init?.headers as ConstructorParameters<typeof Headers>[0]).get('authorization');
    return typeof v === 'string' && v.startsWith('Bearer ');
  } catch { return false; /* @silent-fallback-ok — unreadable headers record nothing */ }
}

/**
 * Record the auth outcome of an authenticated call that got a real reply: 2xx
 * clears a refusal, an auth-middleware refusal (401, or 403 bad token / agent-id
 * mismatch) marks the peer refused so placement skips it. Any other status says
 * nothing about the credentials and records nothing. Reads a CLONE of the body,
 * only for 401/403, so the caller's Response is untouched. Never throws.
 */
async function noteAuthOutcome(machineId: string, init: Parameters<typeof fetch>[1] | undefined, res: Response): Promise<void> {
  try {
    if (!carriesBearer(init)) return;
    if (res.status >= 200 && res.status < 300) { peerAuthRefusals.recordAccepted(machineId); return; }
    if (res.status !== 401 && res.status !== 403) return;
    let body: unknown = null;
    try { body = await res.clone().json(); } catch { body = null; /* @silent-fallback-ok — a 403 without a readable body is not counted as an auth refusal */ }
    if (isAuthRefusal(res.status, body)) peerAuthRefusals.recordRefused(machineId, res.status);
  } catch { /* @silent-fallback-ok — recording is observational; the caller's reply is returned unchanged */ }
}

// E2E-PAIRING: EXEMPT — no route added or changed; this is the dial helper under the existing pool routes, covered by unit tests.
function defaultAdmit(rope: { url: string; kind: string }): boolean {
  return isPeerUrlAllowedForCredentials({ url: rope.url, kind: rope.kind as PeerEndpointSelection['kind'] }).ok;
}
