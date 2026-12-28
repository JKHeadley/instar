import { isPeerUrlAllowedForCredentials, type PeerEndpointSelection } from './peerUrlGuard.js';
import { poolPeerFetch, PoolPeerAdmissionError, type RopeResultRecorder } from './poolPeerFetch.js';

type Listed = { machineId: string; nickname?: string; lastKnownUrl?: string | null };
type Resolved = PeerEndpointSelection & { machineId: string; ropes?: readonly PeerEndpointSelection[] };
export interface PoolDirectory {
  listPoolMachines?: (() => Listed[]) | null;
  resolvePeerUrls?: (() => Resolved[]) | null;
  meshSelfId?: string | null;
}

/** Combine the active registry with one snapshot of the existing resolver.
 * A configured resolver's omissions must never be overridden with a stale URL. */
export function poolAddresses(directory: PoolDirectory, allow?: readonly string[]) {
  const resolved = new Map(directory.resolvePeerUrls?.().map(p => [p.machineId, p]));
  const active: Listed[] = directory.listPoolMachines?.() ?? [...resolved.values()];
  return active.filter(m => m.machineId !== directory.meshSelfId).map(m => {
    const selected = resolved.get(m.machineId);
    const { url, kind } = selected ?? {
      url: directory.resolvePeerUrls ? '' : m.lastKnownUrl ?? '', kind: 'last-known-url' as const,
    };
    const alt = selected?.ropes?.find(r => r.kind !== kind && r.url.replace(/\/$/, '') !== url.replace(/\/$/, '') && isPeerUrlAllowedForCredentials(r, allow).ok);
    return { machineId: m.machineId, nickname: m.nickname, url: url.replace(/\/$/, ''), kind,
      ropes: alt ? [{ kind: alt.kind, url: alt.url.replace(/\/$/, '') }] : [] };
  });
}

export type PoolAddress = ReturnType<typeof poolAddresses>[number];

/** Share the caller's deadline. A write can change addresses only on a definite
 * pre-connect failure. A lost response, reset or timeout leaves delivery uncertain. */
export async function fetchPoolAddress(record: RopeResultRecorder | null | undefined, peer: PoolAddress,
  path: string, init: RequestInit, allow?: readonly string[]) {
  if (!isPeerUrlAllowedForCredentials(peer, allow).ok) throw new PoolPeerAdmissionError('url-rejected');
  const options = { redirect: 'error' as const, ...init };
  const [alt] = peer.ropes;
  const admitted = (r: { url: string; kind: string }) => !!alt && r.url === alt.url && r.kind === alt.kind &&
    isPeerUrlAllowedForCredentials(alt, allow).ok;
  try {
    return await poolPeerFetch(record ?? undefined, peer, path, options, fetch, admitted);
  } catch (err) {
    const code = (err as { cause?: { code?: string } } | null)?.cause?.code;
    if (!init.method || init.method === 'GET' || !alt || init.signal?.aborted ||
        !['ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH', 'ENOTFOUND'].includes(code ?? '') || !admitted(alt)) throw err;
    return poolPeerFetch(record ?? undefined, { machineId: peer.machineId, ...alt }, path, options);
  }
}
