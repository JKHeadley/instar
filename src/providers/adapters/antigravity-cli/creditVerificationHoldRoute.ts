/**
 * D122: the hold handshake for an AI-credit override verification run, both ends.
 *
 * Before the ONE verification run (D120), every OTHER machine that holds the same
 * Antigravity account must confirm, by a direct pool request (never the 10-minute
 * pull), that it has placed a DURABLE admission hold on its copy of the account and
 * has zero live runs on it. An unreachable holder defers the run; a holder with live
 * runs (or that could not hold) refuses it.
 *
 * - Holder side: `makeAgyCreditHoldHandlers(deps)` answers POST hold / release with
 *   `{ held, liveRuns }`, writing the hold through admission.placeAgyCreditHoldForPeer
 *   (under the RUN's hold id, so the release names the same id and a restart keeps the
 *   hold until it expires). `mountAgyCreditHoldRoutes` mounts both on an express router
 *   behind the caller's guards.
 * - Run side: `makeAgyHolderAckFns(deps)` returns the `ackFromHolders` / `releaseHolders`
 *   pair that admission.beginAgyCreditVerificationHold takes, calling those routes on
 *   every peer through an injected `post`.
 *
 * Auth: these are pool-to-peer calls on the same footing as every other Antigravity
 * peer route (GET /subscription-pool/antigravity/quota, POST …/wall-notice): the
 * agent's own bearer token, checked by the server's auth middleware, plus the pool
 * write-capability guard (`enforceSubscriptionPoolWriteCapability`). The route stores
 * nothing beyond the hold, and a peer is matched by framework + email (row ids are per
 * machine), never trusted for identity fields.
 */

import { agyIsRedirectStatus } from './peerTargets.js';
import { agyHomeForPurpose } from './config.js';
import {
  endAgyCreditVerificationHold,
  placeAgyCreditHoldForPeer,
  type AgyHolderAck,
  type AgyHolderAckRequest,
  type AgyLaunchMode,
} from './admission.js';

export const AGY_CREDIT_HOLD_PATH = '/subscription-pool/antigravity/credit-verification/hold';
export const AGY_CREDIT_RELEASE_PATH = '/subscription-pool/antigravity/credit-verification/release';

/** The wire body of a hold or release request. */
export interface AgyCreditHoldWireRequest {
  holdId: string;
  /** The account's email: peers match on framework + email. */
  email: string | null;
  accountId: string | null;
  cdHash: string;
  mode: AgyLaunchMode;
  expiresAtMs: number;
  fromMachineId: string;
}

export interface AgyCreditHoldAnswer {
  held: boolean;
  liveRuns: number;
  /** This machine does not hold the account: it is not a holder and needs no hold. */
  notHeldHere?: true;
  why?: string;
  expiresAtMs?: number;
}

interface AccountRowLike { id: string; email?: string | null; framework?: string; configHome?: string | null }

export interface AgyCreditHoldHandlerDeps {
  /** This machine's pool rows. */
  accounts: () => readonly AccountRowLike[];
  /** Live agy runs on this machine on the account (reservations not yet finished). */
  liveRuns: (row: { id: string; home: string }) => number;
  now?: () => number;
}

function matchRow(rows: readonly AccountRowLike[], email: string, accountId: string): AccountRowLike | null {
  const e = email.trim().toLowerCase();
  return rows.find((a) => a.framework === 'antigravity-cli' && !!a.configHome
    && ((e !== '' && (a.email ?? '').trim().toLowerCase() === e) || (e === '' && accountId !== '' && a.id === accountId))) ?? null;
}

/** The holder side, transport-free: `{status, body}` for a hold or release request. */
export function makeAgyCreditHoldHandlers(deps: AgyCreditHoldHandlerDeps): {
  hold: (body: unknown) => { status: number; body: AgyCreditHoldAnswer | { error: string } };
  release: (body: unknown) => { status: number; body: { released: boolean } | { error: string } };
} {
  const parse = (body: unknown): Partial<AgyCreditHoldWireRequest> => (body && typeof body === 'object' ? body as Partial<AgyCreditHoldWireRequest> : {});
  const rowFor = (b: Partial<AgyCreditHoldWireRequest>) => matchRow(deps.accounts(), typeof b.email === 'string' ? b.email : '', typeof b.accountId === 'string' ? b.accountId : '');
  return {
    hold(body) {
      const b = parse(body);
      if (typeof b.holdId !== 'string' || b.holdId === '' || b.holdId.length > 200) return { status: 400, body: { error: 'holdId required' } };
      if (typeof b.fromMachineId !== 'string' || b.fromMachineId === '') return { status: 400, body: { error: 'fromMachineId required' } };
      const row = rowFor(b);
      if (!row?.configHome) return { status: 200, body: { held: false, liveRuns: 0, notHeldHere: true } };
      const home = agyHomeForPurpose(row.configHome, 'work');
      let live = 0;
      try { live = deps.liveRuns({ id: row.id, home }); } catch { live = Number.POSITIVE_INFINITY; /* @silent-fallback-ok — unknown live runs is not "zero": the run is refused */ }
      const r = placeAgyCreditHoldForPeer({
        home, holdId: b.holdId, fromMachineId: b.fromMachineId, accountId: row.id,
        cdHash: typeof b.cdHash === 'string' ? b.cdHash : '',
        mode: b.mode === 'interactive' ? 'interactive' : b.mode === 'headless' ? 'headless' : ('' as AgyLaunchMode),
        expiresAtMs: typeof b.expiresAtMs === 'number' ? b.expiresAtMs : Number.NaN,
        liveRuns: Number.isFinite(live) ? live : 1,
        nowMs: deps.now?.() ?? Date.now(),
      });
      if (!r.held) return { status: r.why === 'bad-request' ? 400 : 409, body: { held: false, liveRuns: r.liveRuns, why: r.why } };
      return { status: 200, body: { held: true, liveRuns: r.liveRuns, expiresAtMs: r.expiresAtMs } };
    },
    release(body) {
      const b = parse(body);
      if (typeof b.holdId !== 'string' || b.holdId === '') return { status: 400, body: { error: 'holdId required' } };
      const row = rowFor(b);
      if (!row?.configHome) return { status: 200, body: { released: false } };
      return { status: 200, body: { released: endAgyCreditVerificationHold(agyHomeForPurpose(row.configHome, 'work'), b.holdId) } };
    },
  };
}

type Handler = (req: { body?: unknown }, res: { status: (n: number) => { json: (b: unknown) => unknown } }) => unknown;
interface RouterLike { post: (path: string, ...handlers: Handler[]) => unknown }

/** Mount POST hold / release behind the caller's guards (the pool write-capability guard). */
export function mountAgyCreditHoldRoutes(router: RouterLike, deps: AgyCreditHoldHandlerDeps, guards: { hold: Handler; release: Handler }): void {
  const h = makeAgyCreditHoldHandlers(deps);
  router.post(AGY_CREDIT_HOLD_PATH, guards.hold, (req, res) => { const r = h.hold(req.body); res.status(r.status).json(r.body); });
  router.post(AGY_CREDIT_RELEASE_PATH, guards.release, (req, res) => { const r = h.release(req.body); res.status(r.status).json(r.body); });
}

/** An authenticated POST to a peer (the server's existing peer post: bearer + 10 s cap). */
export type AgyPeerPost = (url: string, body: unknown) => Promise<{ ok: boolean; status?: number; json: Record<string, unknown> }>;

export interface AgyHolderAckDeps {
  selfMachineId: string;
  /** Every other machine of this agent (the mesh peer list). */
  peers: () => ReadonlyArray<{ machineId: string; url: string }>;
  /**
   * When set, replaces `peers`: ONE peer selection per handshake, giving both the
   * machines to ask and the machines counted as holders but not asked (an address
   * the credential guard refused, or a failed discovery read). Each not-asked
   * machine becomes an unreachable holder, so the run defers.
   */
  select?: () => { peers: ReadonlyArray<{ machineId: string; url: string }>; notAsked: ReadonlyArray<{ machineId: string; detail: string }> };
  post: AgyPeerPost;
  /** The pool row's email for an account id (peers match by email). */
  accountEmail: (accountId: string | null) => string | null;
}

/**
 * The run side: `ackFromHolders` asks every peer to hold the account; a peer that does
 * not hold it answers notHeldHere and is not a holder. A peer that cannot be reached, or
 * whose release has no hold route (404), is unreachable (the run defers). A peer that
 * could not hold (409, 400, 401/403 …) is reachable with no durable hold (the run is
 * refused). `releaseHolders` releases every peer that was asked for that hold id.
 */
export function makeAgyHolderAckFns(deps: AgyHolderAckDeps): {
  ackFromHolders: (req: AgyHolderAckRequest) => Promise<AgyHolderAck[]>;
  releaseHolders: (holdId: string) => Promise<void>;
} {
  const asked = new Map<string, { urls: string[]; body: AgyCreditHoldWireRequest }>();
  const base = (u: string) => u.replace(/\/$/, '');
  return {
    async ackFromHolders(req) {
      const body: AgyCreditHoldWireRequest = {
        holdId: req.holdId, email: deps.accountEmail(req.accountId), accountId: req.accountId,
        cdHash: req.cdHash, mode: req.mode, expiresAtMs: req.expiresAtMs, fromMachineId: deps.selfMachineId,
      };
      const chosen = deps.select ? deps.select() : { peers: deps.peers(), notAsked: [] };
      const peers = chosen.peers.filter((p) => p.machineId !== deps.selfMachineId);
      const notAsked: AgyHolderAck[] = chosen.notAsked
        .filter((n) => n.machineId !== deps.selfMachineId)
        .map((n) => ({ machineId: n.machineId, reachable: false, detail: n.detail }));
      asked.set(req.holdId, { urls: peers.map((p) => p.url), body });
      const acks = await Promise.all(peers.map(async (p): Promise<AgyHolderAck | null> => {
        try {
          const r = await deps.post(`${base(p.url)}${AGY_CREDIT_HOLD_PATH}`, body);
          // The status is classified before the body: a redirect says nothing about the
          // holder (unreachable, the run defers), and "not held here" counts only on a 2xx.
          if (agyIsRedirectStatus(r.status)) return { machineId: p.machineId, reachable: false, detail: 'redirect not followed' };
          const j = r.json ?? {};
          if (r.ok && j.notHeldHere === true) return null;
          if (r.status === 404) return { machineId: p.machineId, reachable: false, detail: 'no hold route (older release)' };
          const liveRuns = typeof j.liveRuns === 'number' && Number.isFinite(j.liveRuns) ? j.liveRuns : 1;
          return { machineId: p.machineId, reachable: true, holdDurable: r.ok && j.held === true, liveRuns };
        } catch (err) {
          return { machineId: p.machineId, reachable: false, detail: err instanceof Error ? err.message : String(err) };
        }
      }));
      return [...notAsked, ...acks.filter((a): a is AgyHolderAck => a !== null)];
    },
    async releaseHolders(holdId) {
      const a = asked.get(holdId);
      asked.delete(holdId);
      if (!a) return;
      // Re-check each saved address against the current selection before sending the token
      // again: an address no longer selected (for example an allowlist suffix removed since
      // the hold) is not sent the release; that peer's hold expires with its TTL.
      let urls = a.urls;
      if (deps.select) {
        try {
          const now = new Set(deps.select().peers.map((p) => base(p.url)));
          urls = urls.filter((u) => now.has(base(u)));
        } catch { /* @silent-fallback-ok — discovery failed: send no release; peer holds expire with the TTL */ urls = []; }
      }
      await Promise.all(urls.map((u) => deps.post(`${base(u)}${AGY_CREDIT_RELEASE_PATH}`, a.body).catch(() => undefined)));
    },
  };
}
