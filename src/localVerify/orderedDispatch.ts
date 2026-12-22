import { parsePeerSlots, type PeerStatus, type PeerTarget, type RemoteMarker } from './peer.js';
import type { PairPermission } from './pairCredit.js';

/** The configured preferred worker leads. A caller cannot promote a slower
 * standby by changing queue order or by substituting a second slot on A. */
export function distinctWorkers(p: PairPermission, peers: readonly PeerTarget[], remoteHelper = false): [PeerTarget, PeerTarget] | null {
  const a = peers.filter(peer => peer.machineId === p.machineId);
  const b = peers.filter(peer => peer.machineId === p.orderedPeerId);
  if (a.length !== 1 || b.length !== 1 || a[0] === b[0]
      || [a[0], b[0]].some(peer => peer.machineId === p.coordinator || peer.slots !== (remoteHelper ? undefined : 2)
        || (peer.deadlineScale ?? 1) !== 1)) return null;
  try {
    if (new URL(a[0].url).origin === new URL(b[0].url).origin) return null;
  } catch { return null; } // @silent-fallback-ok: an invalid endpoint excludes this ordered opening
  return [a[0], b[0]];
}

/** Capacity and authentication are checked separately. Busy-without-a-job
 * can be a draining worker. Empty slots alone never establish eligibility. */
export function orderedWorkerReady(status: PeerStatus | null, permission: PairPermission,
  current?: RemoteMarker, single = false): status is PeerStatus {
  if (!status || status.enabled === false || status.draining || status.smallPeerTrial
    || status.policyHash !== permission.policyHash || status.verifierVersion !== permission.verifierVersion
    || !status.signerKeyHash) return false;
  if (single) {
    if (status.slots !== undefined) return false;
    if (!current) return status.inFlight === null && status.slotBusy === false && status.suiteVacant === true;
    return current.slotId === undefined && current.state === 'accepted' && current.machineId === permission.machineId
      && status.slotBusy === true && status.suiteVacant === undefined && status.inFlight?.attemptId === current.attemptId
      && status.inFlight.pr === current.dispatched.pr;
  }
  const slots = parsePeerSlots(status.slots);
  if (!slots || slots.some(s => s.draining)) return false;
  if (!current) return status.slotBusy === false && status.inFlight === null
    && slots.every(s => s.inFlight === null && s.vacant === true && !s.busy);
  const exact = (running: PeerStatus['inFlight']) => running?.attemptId === current.attemptId
    && running.pr === current.dispatched.pr;
  return current.state === 'accepted' && current.machineId === permission.machineId
    && current.slotId !== undefined && status.slotBusy === true && exact(status.inFlight)
    && slots.every(s => s.slotId === current.slotId ? s.busy && exact(s.inFlight)
      : s.vacant === true && s.inFlight === null);
}
