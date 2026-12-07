/**
 * Where the Antigravity wiring may send the agent's bearer token when it talks to
 * its own other machines (peer quota readings, the credit-verification holder
 * handshake, the internal Gemini day counts).
 *
 * When the mesh resolver returns any machines, exactly those are used (their
 * addresses already passed the credential guard inside the resolver). Only when it
 * returns none does it fall back to a machine's last-known address from the
 * machine registry, and then only to an address the shared peer-URL guard
 * (isPeerUrlAllowedForCredentials) would trust with credentials, as every other
 * peer caller does. A refused address is reported, never silently skipped, and a
 * failed discovery read is its own outcome, never an empty list. A token-carrying
 * request also never follows a redirect.
 */
import { isPeerUrlAllowedForCredentials } from '../../../server/peerUrlGuard.js';

export interface AgyPeerTarget {
  machineId: string;
  url: string;
}

export interface AgyPeerRefusal {
  machineId: string;
  /** The guard's reason code (never the address). */
  reason: string;
  /** 'fallback' = a registry address the fallback refused (the machine is not asked);
   *  'mesh-rope' = a lower-priority address the resolver refused beside a working one (diagnostic only). */
  source: 'fallback' | 'mesh-rope';
}

export type AgyPeerSelection =
  | { outcome: 'ok'; targets: AgyPeerTarget[]; refusals: AgyPeerRefusal[] }
  | { outcome: 'discovery-failed'; targets: []; refusals: [] };

export function agyCredentialedPeerTargets(input: {
  /** The mesh resolver's machines (already guarded); may throw. */
  readMesh: () => ReadonlyArray<{ machineId: string; url: string; ropeRefusals?: ReadonlyArray<{ reason?: string | null }> }>;
  /** The machine registry: last-known addresses, not identity-verified; may throw. */
  readPool: () => ReadonlyArray<{ machineId: string; lastKnownUrl?: string | null }>;
  selfId: string | null | undefined;
  /** config.multiMachine.peerUrlAllowlist */
  extraHostSuffixes?: readonly string[];
}): AgyPeerSelection {
  let viaMesh: ReturnType<typeof input.readMesh>;
  try { viaMesh = input.readMesh(); } catch { /* @silent-fallback-ok — reported as discovery-failed, never an empty list */ return { outcome: 'discovery-failed', targets: [], refusals: [] }; }
  if (viaMesh.length > 0) {
    const refusals: AgyPeerRefusal[] = [];
    for (const p of viaMesh) for (const r of p.ropeRefusals ?? []) refusals.push({ machineId: p.machineId, reason: String(r.reason ?? 'refused'), source: 'mesh-rope' });
    return { outcome: 'ok', targets: viaMesh.map((p) => ({ machineId: p.machineId, url: p.url })), refusals };
  }
  let pool: ReturnType<typeof input.readPool>;
  try { pool = input.readPool(); } catch { /* @silent-fallback-ok — reported as discovery-failed, never an empty list */ return { outcome: 'discovery-failed', targets: [], refusals: [] }; }
  const targets: AgyPeerTarget[] = [];
  const refusals: AgyPeerRefusal[] = [];
  for (const m of pool) {
    if (m.machineId === input.selfId || !m.lastKnownUrl) continue;
    const v = isPeerUrlAllowedForCredentials({ url: m.lastKnownUrl, kind: 'last-known-url' }, input.extraHostSuffixes);
    if (!v.ok) { refusals.push({ machineId: m.machineId, reason: String(v.reason ?? 'refused'), source: 'fallback' }); continue; }
    targets.push({ machineId: m.machineId, url: m.lastKnownUrl });
  }
  return { outcome: 'ok', targets, refusals };
}

/**
 * Logs a refusal once per incident: a (machine, reason, source) entry is logged when it
 * newly appears compared with the previous successful selection (one warning per run of
 * consecutive successful selections that contain it). A failed discovery round
 * is no evidence that a refusal cleared, so it leaves the remembered set unchanged.
 */
export class AgyPeerRefusalLog {
  private previous = new Set<string>();
  constructor(private readonly warn: (line: string) => void) {}
  observe(sel: AgyPeerSelection): void {
    if (sel.outcome !== 'ok') return;
    const now = new Set<string>();
    for (const r of sel.refusals) {
      // The source is part of the key: a spare address refused beside a working one, and the
      // same address refused when the machine is no longer asked, are different incidents.
      const key = `${r.machineId}\u0000${r.reason}\u0000${r.source}`;
      if (now.has(key)) continue;
      now.add(key);
      if (!this.previous.has(key)) {
        this.warn(`[antigravity] peer address for machine ${r.machineId} refused by the credential guard (${r.reason}); ${r.source === 'fallback' ? 'that machine is not asked' : 'a guarded address is used instead'}`);
      }
    }
    this.previous = now;
  }
}

/** The same fetch, refusing redirects: a 3xx is returned as that status and the token goes nowhere else. */
export function agyNoRedirectFetch<I extends object | undefined, R>(f: (url: string, init?: I) => Promise<R>): (url: string, init?: I) => Promise<R> {
  return (url, init) => f(url, { ...(init ?? {}), redirect: 'manual' } as unknown as I);
}

/** A 3xx status (a redirect that was not followed). */
export function agyIsRedirectStatus(status: number | undefined): boolean {
  return typeof status === 'number' && status >= 300 && status < 400;
}

/**
 * The token-bearing POST to a peer (the holder handshake): bearer token, a 10-second
 * cap, redirects refused. A redirect's body is never read: the status alone travels.
 */
export function makeAgyPeerPost(token: string, fetchImpl: typeof fetch = fetch): (url: string, body: unknown) => Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> {
  return async (url, body) => {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 10_000);
    try {
      const res = await fetchImpl(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body), redirect: 'manual', signal: ctl.signal });
      if (agyIsRedirectStatus(res.status)) {
        // Release the connection now: the body is never read, and an open one must not outlive the cap.
        void res.body?.cancel().catch(() => undefined);
        return { ok: false, status: res.status, json: {} };
      }
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      // The status travels: a 404 (a peer on an older release with no hold route) defers the run.
      return { ok: res.ok, status: res.status, json };
    } finally { clearTimeout(t); }
  };
}

/** The holder handshake's view of one selection: whom to ask, and whom it counts but cannot ask. */
export function agyHandshakeSelection(sel: AgyPeerSelection): { peers: AgyPeerTarget[]; notAsked: Array<{ machineId: string; detail: string }> } {
  if (sel.outcome === 'discovery-failed') return { peers: [], notAsked: [{ machineId: '(peer discovery)', detail: 'not asked: peer discovery failed' }] };
  return {
    peers: sel.targets,
    notAsked: sel.refusals.filter((r) => r.source === 'fallback').map((r) => ({ machineId: r.machineId, detail: 'not asked: address refused by the credential guard' })),
  };
}
