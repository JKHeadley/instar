import type { IdentityProjectionView } from '../core/IdentityDivergenceMonitor.js';
import { randomBytes } from 'node:crypto';
import { acceptIdentityProjectionBatch } from '../core/IdentityProjectionEnvelope.js';
import { signedMachineFetch, type SignedMachineFetchInput } from './machineAuth.js';
import { isPeerUrlAllowedForCredentials, type PeerEndpointSelection } from './peerUrlGuard.js';

/** One authenticated comparison. The recovery bearer is never used here. */
export async function readIdentityPeer(input: {
  peer: PeerEndpointSelection & { machineId: string };
  extra?: string[];
  self: string | null | undefined;
  peerKey: () => string | null;
  signingKey: () => string;
  fetchImpl?: SignedMachineFetchInput['fetchImpl'];
}) {
  const { peer, self } = input;
  const { machineId } = peer;
  const missed = (status: string) => ({ machineId, status, projections: undefined });
  if (!isPeerUrlAllowedForCredentials(peer, input.extra).ok) return missed('url-rejected');
  let publicKeyPem, signingKeyPem;
  try {
    publicKeyPem = input.peerKey();
    if (!self || !publicKeyPem) return missed('no-key');
    signingKeyPem = input.signingKey();
  } catch { return missed('no-key'); }
  try {
    let nonce = '';
    const { response } = await signedMachineFetch({
      url: peer.url.replace(/\/+$/, '') + '/api/identity/projections',
      selfMachineId: self, signingKeyPem, expectedPeer: { machineId, publicKeyPem },
      build: () => {
        nonce = randomBytes(32).toString('hex');
        return { body: { nonce } };
      },
      init: { redirect: 'error' }, attemptTimeoutMs: 5000, fetchImpl: input.fetchImpl,
    });
    if (!response.ok) return missed(`http-${response.status}`);
    const wire = await response.json();
    const projections = wire == null ? null : acceptIdentityProjectionBatch({
      wire, expectedResponderMachineId: machineId, expectedNonce: nonce, responderSigningPublicKeyPem: publicKeyPem,
    });
    if (!projections) return missed('signature-invalid');
    if (!projections.length) return missed('empty-view');
    return { machineId, status: 'ok', projections };
  } catch (err) {
    return missed(err instanceof Error && ['TimeoutError', 'AbortError'].includes(err.name) ? 'timeout' : 'unreachable');
  }
}

// E2E-PAIRING: EXEMPT — Extracted the existing monitor loop for unit coverage. The route is unchanged and exercised in multi-machine-http.test.ts.
/** Retain failed reads even when enough machines answered to compare. */
export function comparisonViews(
  local: IdentityProjectionView,
  rows: Awaited<ReturnType<typeof readIdentityPeer>>[],
  unread: Array<{ machineId: string; status: string }>,
): IdentityProjectionView[] {
  const views = [local];
  for (const row of rows) {
    if (row.status === 'ok' && row.projections) {
      views.push({ sourceMachineId: row.machineId, projections: row.projections });
    } else {
      unread.push({ machineId: row.machineId, status: row.status });
    }
  }
  return views;
}
