/**
 * desktopPeerRopeFetch — remote-desktop calls to a peer machine try EVERY rope
 * that peer advertises, in the resolver's order, instead of only the first.
 *
 * Why this exists. `resolvePeerUrls()` hands each fan-out site ONE selection per
 * machine: the best rope the ordinary credential guard admits. The desktop gate
 * (`desktopPeerUrlAllowed`) admits one more rope than that guard — plain-http
 * Tailscale proven by the local daemon — so for a machine whose Tailscale rope is
 * the only live one (a Windows PC under WSL, whose `lan` rope is the WSL-internal
 * NAT address and whose quick tunnel went stale), the selection the desktop code
 * received was the dead LAN rope, the call failed, and the guided setup reported
 * "Can't reach" a machine that answered fine over Tailscale (2026-11-02).
 *
 * Retry rule. A rope is abandoned for the next one ONLY when the request provably
 * never reached a server: a short TCP connect check failed before the request was
 * sent, or the request itself failed with a connect-class error (refused, no route,
 * DNS failure, connect timeout). Any HTTP reply — whatever its status — is
 * authoritative and returned as-is, and an ambiguous failure (an abort or timeout
 * after the connection opened, a reset mid-request) is rethrown without trying
 * another rope: these requests are signed and some of them act on the target.
 *
 * The connect check runs only when an admissible rope remains after the current
 * one, so a single-rope peer behaves exactly as before. The whole call, including
 * the checks, stays inside the caller's time budget.
 *
 * Signing. By default the caller signs ONCE, before the loop, and the same headers
 * ride every rope: if a "never reached a server" judgment is wrong, the receiver's
 * nonce check refuses the second copy, so a call can never run twice. A caller may
 * instead pass `initAtSend`: the init is then built lazily, once, immediately
 * before the FIRST fetch (after any connect check, which never sends the request),
 * and that same init is reused on every later rope. This keeps the run-at-most-once
 * property and removes the delay between signing and sending: the receiver keeps a
 * per-machine sequence watermark, so a request signed and then held for a connect
 * check (up to `connectCheckCapMs`) is overtaken by later-signed requests and
 * refused as a replay (2026-11-29: the Studio's availability probe to the Mama PC
 * failed every time this way while its Tailscale rope was marked dead).
 */
import { connect } from 'node:net';
import { desktopPeerUrlAllowed } from './DesktopPeerUrlGate.js';
import type { PeerEndpointKind } from './peerUrlGuard.js';
import { poolPeerFetch, type RopeResultRecorder } from './poolPeerFetch.js';
import { signedMachineFetch } from './machineAuth.js';

export interface DesktopRope { url: string; kind: PeerEndpointKind }

/** The shape `resolvePeerUrls()` returns: the selected rope, the ropes the
 *  credential guard skipped ahead of it, and (when wired) every rope in order. */
export interface DesktopPeerEntry extends DesktopRope {
  machineId: string;
  ropes?: DesktopRope[];
  ropeRefusals?: Array<{ url: string; kind: PeerEndpointKind }>;
}

/** Every rope for this peer, in priority order, de-duplicated by URL. With no
 *  full list wired, the refused ropes come first: the resolver ranked them
 *  above the selection. */
export function desktopPeerRopes(peer: DesktopPeerEntry): DesktopRope[] {
  const ordered = peer.ropes && peer.ropes.length > 0
    ? peer.ropes
    : [...(peer.ropeRefusals ?? []), { url: peer.url, kind: peer.kind }];
  const seen = new Set<string>();
  const out: DesktopRope[] = [];
  for (const rope of ordered) {
    if (!rope || typeof rope.url !== 'string' || seen.has(rope.url)) continue;
    seen.add(rope.url);
    out.push({ url: rope.url, kind: rope.kind });
  }
  return out;
}

const CONNECT_CLASS_CODES = new Set([
  'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'ENOTFOUND', 'EAI_AGAIN', 'EADDRNOTAVAIL',
  'UND_ERR_CONNECT_TIMEOUT',
]);

/** True only for failures that prove the request never left this machine. */
export function isConnectClassFailure(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === 'object'; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === 'string' && CONNECT_CLASS_CODES.has(code)) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/** Can a TCP connection to this rope's host and port be opened in time? */
export function tcpConnectCheck(url: string, timeoutMs: number): Promise<boolean> {
  let parsed: URL;
  try { parsed = new URL(url); } catch {
    // @silent-fallback-ok — a malformed rope URL is treated as unreachable; the gate refuses it anyway.
    return Promise.resolve(false);
  }
  const port = Number(parsed.port || (parsed.protocol === 'https:' ? 443 : 80));
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  return new Promise(resolve => {
    let settled = false;
    const socket = connect({ host, port });
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(ok);
    };
    const timer = setTimeout(() => done(false), Math.max(1, timeoutMs));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

export interface DesktopRopeFetchOptions {
  machineId: string;
  ropes: DesktopRope[];
  path: string;
  /** Request init without `signal`; the helper supplies the time budget. Required
   *  unless `initAtSend` is given. */
  init?: Omit<RequestInit, 'signal'>;
  /** Build the (signed) init lazily, once, right before the first fetch, and reuse it on
   *  every later rope (see the header). When set, `init` is ignored and may be omitted. */
  initAtSend?: () => Omit<RequestInit, 'signal'>;
  /** Total time for the whole call, every rope and check included. */
  budgetMs: number;
  /** An absolute deadline (same clock as `now`) that overrides `now() + budgetMs`, so a
   *  re-signed retry of the whole walk gets only what remains of the original budget. */
  deadlineAt?: number;
  /** Longest a connect check may take before the next rope is tried. */
  connectCheckCapMs: number;
  /** Caller cancellation (e.g. a desktop Stop). */
  signal?: AbortSignal;
  record?: RopeResultRecorder;
  fetchImpl?: typeof fetch;
  allowed?: (rope: DesktopRope) => Promise<boolean>;
  connectCheck?: (url: string, timeoutMs: number) => Promise<boolean>;
  now?: () => number;
}

export class DesktopPeerUnreachableError extends Error {
  constructor() { super('desktop-peer-unreachable'); this.name = 'DesktopPeerUnreachableError'; }
}

/**
 * Send one desktop request to a peer over the first rope that carries it.
 * Returns the response and the rope that answered. Throws
 * `DesktopPeerUnreachableError` when no rope is admissible or none could be
 * reached, and rethrows an ambiguous failure from the rope that was in use.
 */
export async function fetchDesktopPeerOverRopes(o: DesktopRopeFetchOptions): Promise<{ response: Response; rope: DesktopRope }> {
  const initFor = o.initAtSend ?? (o.init ? () => o.init as Omit<RequestInit, 'signal'> : null);
  if (!initFor) throw new TypeError('fetchDesktopPeerOverRopes needs init or initAtSend');
  const now = o.now ?? Date.now;
  const deadline = o.deadlineAt ?? now() + o.budgetMs;
  const allowed = o.allowed ?? desktopPeerUrlAllowed;
  const check = o.connectCheck ?? tcpConnectCheck;
  const admissible: DesktopRope[] = [];
  for (const rope of o.ropes) {
    if (now() >= deadline) break;
    if (await allowed(rope)) admissible.push(rope);
  }
  let sentInit: Omit<RequestInit, 'signal'> | undefined;
  for (let index = 0; index < admissible.length; index++) {
    const rope = admissible[index];
    const remaining = deadline - now();
    if (remaining <= 0) break;
    const hasNext = index < admissible.length - 1;
    if (hasNext) {
      const started = now();
      const reachable = await check(rope.url, Math.min(o.connectCheckCapMs, remaining));
      if (!reachable) {
        if (rope.kind !== 'last-known-url') o.record?.(o.machineId, rope.kind, false, now() - started, rope.url);
        continue;
      }
    }
    const left = deadline - now();
    if (left <= 0) break;
    const timeout = AbortSignal.timeout(left);
    try {
      const response = await poolPeerFetch(o.record,
        { machineId: o.machineId, url: rope.url.replace(/\/+$/, ''), kind: rope.kind }, o.path,
        { ...(sentInit ??= initFor()), signal: o.signal ? AbortSignal.any([o.signal, timeout]) : timeout }, o.fetchImpl);
      return { response, rope };
    } catch (error) {
      if (hasNext && !o.signal?.aborted && isConnectClassFailure(error)) continue;
      throw error;
    }
  }
  throw new DesktopPeerUnreachableError();
}

/**
 * A machine-signed desktop call over every rope, retried once on a verified signed sequence
 * refusal (anti-replay-sender-retry §2.5 rows 10-12). The whole rope walk is the helper's fetch,
 * so one signature still covers every rope, and only a signed refusal re-signs. The deadline is
 * computed once, so the retry gets only the remaining budget. Without the peer's key a refusal
 * is not retried and the caller sees the refusal as before.
 */
export async function signedDesktopPeerFetch(o: Omit<DesktopRopeFetchOptions, 'init' | 'initAtSend' | 'deadlineAt'> & {
  selfMachineId: string;
  signingKeyPem: string;
  peerPublicKeyPem: string | null | undefined;
  body: unknown;
}): Promise<{ response: Response; rope: DesktopRope }> {
  const now = o.now ?? Date.now;
  const deadlineAt = now() + o.budgetMs;
  // Sign at send (the #4155 rule, kept under the retry helper): run the admission and connect
  // checks FIRST, then hand the helper only the ropes that passed, with checks off. The helper
  // signs immediately before the walk sends, so no connect check sits between a signature and
  // its send for a later-signed request to overtake. Same selection as the walk's own: a rope
  // that has a next rope is skipped only when its connect check fails; the last is always tried.
  const allowed = o.allowed ?? desktopPeerUrlAllowed;
  const check = o.connectCheck ?? tcpConnectCheck;
  const admissible: DesktopRope[] = [];
  for (const candidate of o.ropes) {
    if (now() >= deadlineAt) break;
    if (await allowed(candidate)) admissible.push(candidate);
  }
  const reachable: DesktopRope[] = [];
  for (let index = 0; index < admissible.length; index++) {
    const candidate = admissible[index];
    const remaining = deadlineAt - now();
    if (remaining <= 0) break;
    if (index < admissible.length - 1) {
      const started = now();
      if (!(await check(candidate.url, Math.min(o.connectCheckCapMs, remaining)))) {
        if (candidate.kind !== 'last-known-url') o.record?.(o.machineId, candidate.kind, false, now() - started, candidate.url);
        continue;
      }
    }
    reachable.push(candidate);
  }
  // The helper's signed init is the only init: a stray initAtSend (blocked by the type, guarded
  // here too) would otherwise be preferred by the walk and replace the signature silently.
  const { initAtSend: _ignored, ...rest } = o as typeof o & { initAtSend?: unknown };
  void _ignored;
  const prechecked = { ...rest, ropes: reachable, allowed: async () => true, connectCheck: async () => true };
  let rope: DesktopRope | undefined;
  const { response } = await signedMachineFetch({
    url: o.path,
    selfMachineId: o.selfMachineId, signingKeyPem: o.signingKeyPem,
    expectedPeer: { machineId: o.machineId, publicKeyPem: o.peerPublicKeyPem ?? '' },
    build: () => ({ body: o.body }),
    init: { redirect: 'manual', ...(o.signal ? { signal: o.signal } : {}) },
    // A spent budget keeps the target's refusal as the answer, as before, instead of a walk that cannot run.
    // It needs room for at least one connect check, or the walk would turn a clear
    // refusal into "unreachable" before trying.
    mayRetry: () => deadlineAt - now() > o.connectCheckCapMs,
    fetchImpl: async (_url, init) => {
      const { signal, ...rest } = init;
      const r = await fetchDesktopPeerOverRopes({ ...prechecked, init: rest, deadlineAt, ...(signal ? { signal } : {}) });
      rope = r.rope;
      return r.response;
    },
  });
  return { response, rope: rope! };
}

/** A fixed word for why a front could not check a peer's desktop, for the server log.
 *  Never the raw error text: only codes this module and the probe throw, an HTTP status,
 *  or a timeout class. */
export function desktopPeerCheckReason(error: unknown): string {
  const e = error as { name?: unknown; message?: unknown; status?: unknown } | null;
  if (e && (e.name === 'TimeoutError' || e.name === 'AbortError')) return 'timeout';
  if (e && e.message === 'desktop-peer-unavailable' && typeof e.status === 'number'
    && Number.isInteger(e.status) && e.status >= 100 && e.status <= 599) return `http-${e.status}`;
  if (e && typeof e.message === 'string' && /^desktop-peer-[a-z-]{1,40}$/.test(e.message)) {
    return e.message.slice('desktop-peer-'.length);
  }
  if (e && e.name === 'PoolPeerBootingError') return 'starting';
  if (e && e.name === 'SyntaxError') return 'reply-invalid';
  if (isConnectClassFailure(error)) return 'connect';
  if (hasCauseCode(error, RESET_CODES)) return 'reset';
  return 'other';
}

/**
 * Why this machine could not check its own desktop when a peer asked: a fixed
 * word that rides in the availability reply (`checkFailure`), so the front's log
 * can say why. Only fixed strings from our own code pass; anything else is `other`.
 */
export function desktopOwnCheckReason(error: unknown): string {
  const e = error as { name?: unknown; message?: unknown } | null;
  if (e && (e.name === 'TimeoutError' || e.name === 'AbortError')) return 'timeout';
  if (e && typeof e.message === 'string' && /^windows-desktop-[a-z-]{1,40}$/.test(e.message)) return e.message;
  if (isConnectClassFailure(error)) return 'connect';
  if (hasCauseCode(error, RESET_CODES)) return 'reset';
  return 'other';
}

/** The shape a peer's `checkFailure` must have before the front logs it. */
export const DESKTOP_CHECK_FAILURE_RE = /^[a-z0-9-]{1,60}$/;

const RESET_CODES = new Set(['ECONNRESET', 'EPIPE', 'UND_ERR_SOCKET', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT']);

function hasCauseCode(error: unknown, codes: Set<string>): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === 'object'; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === 'string' && codes.has(code)) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
