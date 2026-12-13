/**
 * The id Local Verify's planned gaps use for THIS machine: the machine identity's id when one
 * exists, else `m_host_<hostname>` (the same fallback the server gives the Local Verify service).
 * Read live, so an identity created after boot (a new pairing) is used at once.
 *
 * One accessor for the dispatcher's own-machine gap check, the planned-gaps route's
 * `machineId` and the booking script's default, so a booking always names the id the
 * dispatcher asks about (a booking for an id the dispatcher never queries would hold nothing).
 */
import os from 'node:os';
import { MachineIdentityManager } from '../core/MachineIdentity.js';

export function localVerifyMachineId(stateDir: string, hostname: () => string = () => os.hostname()): string {
  try {
    const manager = new MachineIdentityManager(stateDir);
    if (manager.hasIdentity()) {
      const id = manager.loadIdentity().machineId;
      if (typeof id === 'string' && id.length > 0) return id;
    }
  } catch { /* @silent-fallback-ok — an unreadable identity uses the hostname id, the same one the service falls back to */ }
  return `m_host_${hostname()}`;
}
