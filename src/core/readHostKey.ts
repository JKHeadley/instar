/**
 * readHostKey — a machine identity a file copy cannot carry, for the revival
 * queue's lock (spec: reaper-open-work-revival-cmt2813.md, D2).
 *
 * macOS only. The raw value is `IOPlatformUUID` from
 * `/usr/sbin/ioreg -rd1 -c IOPlatformExpertDevice`. It lives outside the
 * agent's state directory, so a sync tool that copies the state directory
 * (lock included) carries another machine's key, which never matches ours.
 * Unlike `TelemetryHeartbeat.getMachineId`, this never falls back to the
 * hostname: a DHCP rename is exactly the case the key exists to survive.
 *
 * The key is left out (and the queue keeps today's hostname rules) when:
 * - the platform is not macOS (no machine identity on Linux/containers that a
 *   file copy cannot carry and that differs between cloned images);
 * - `ioreg` fails, times out, or returns anything but a canonical non-zero UUID;
 * - `/usr/sbin/sysctl -n kern.hv_vmm_present` does not answer exactly `0`
 *   (a cloned macOS virtual machine can share `IOPlatformUUID`);
 * - the agent's `projectName` is empty (it keys the HMAC).
 *
 * The stored value is HMAC-SHA256(projectName, IOPlatformUUID), so the state
 * directory never holds the raw device id. It is a pseudonym, not a secret.
 *
 * Read ONCE per process at server boot, before the HTTP listener starts; both
 * calls are synchronous, by absolute path, with a 2 s timeout and SIGKILL.
 */

import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { withSyncOp } from './InFlightSyncOpMarker.js';

export const IOREG_PATH = '/usr/sbin/ioreg';
export const SYSCTL_PATH = '/usr/sbin/sysctl';
const PROBE_TIMEOUT_MS = 2000;
const IOREG_MAX_BUFFER = 64 * 1024;
const CANONICAL_UUID = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/i;
const ZERO_UUID = '00000000-0000-0000-0000-000000000000';

export type HostKeyAbsentReason =
  | 'not-macos'
  | 'project-name-missing'
  | 'ioreg-failed'
  | 'ioreg-unusable'
  | 'sysctl-failed'
  | 'sysctl-unexpected'
  | 'virtual-machine';

export interface HostKeyResult {
  /** HMAC-SHA256 hex (64 chars) when a key could be read; absent otherwise. */
  hostKey?: string;
  /** Why the key is absent (absent ⇔ hostKey present). */
  absentReason?: HostKeyAbsentReason;
  /**
   * True when the absence is a failure an agent should see as an
   * `internalOnly` degradation. A non-macOS platform and a macOS virtual
   * machine are by design, not failures, so they are false.
   */
  degraded: boolean;
}

export type HostKeyExec = (
  file: string,
  args: string[],
  opts: { timeout: number; maxBuffer: number; killSignal: 'SIGKILL'; encoding: 'utf8' },
) => string;

export interface ReadHostKeyDeps {
  platform?: NodeJS.Platform;
  /** Test seam only: replaces the two child-process calls. */
  exec?: HostKeyExec;
}

const defaultExec: HostKeyExec = (file, args, opts) => withSyncOp(() => execFileSync(file, args, opts), `host-key:${file}`);

/** HMAC-SHA256 of the raw platform UUID, keyed by the agent's projectName. */
export function hostKeyFromPlatformUuid(projectName: string, platformUuid: string): string {
  return crypto.createHmac('sha256', projectName).update(platformUuid.toUpperCase()).digest('hex');
}

/** Pull `IOPlatformUUID` out of `ioreg` output; null unless canonical and non-zero. */
export function parsePlatformUuid(ioregOutput: string): string | null {
  const m = /"IOPlatformUUID"\s*=\s*"([^"]*)"/.exec(ioregOutput);
  const raw = m?.[1]?.trim() ?? '';
  if (!CANONICAL_UUID.test(raw)) return null;
  if (raw === ZERO_UUID) return null;
  return raw;
}

export function readHostKey(projectName: string | undefined | null, deps: ReadHostKeyDeps = {}): HostKeyResult {
  const platform = deps.platform ?? process.platform;
  if (platform !== 'darwin') return { absentReason: 'not-macos', degraded: false };
  const exec = deps.exec ?? defaultExec;
  const opts = { timeout: PROBE_TIMEOUT_MS, maxBuffer: IOREG_MAX_BUFFER, killSignal: 'SIGKILL' as const, encoding: 'utf8' as const };

  let ioregOut: string;
  try {
    ioregOut = exec(IOREG_PATH, ['-rd1', '-c', 'IOPlatformExpertDevice'], opts);
  } catch {
    // @silent-fallback-ok — not silent: returned as degraded, the caller reports it internalOnly; the queue keeps today's rules
    return { absentReason: 'ioreg-failed', degraded: true };
  }
  const uuid = parsePlatformUuid(String(ioregOut ?? ''));
  if (!uuid) return { absentReason: 'ioreg-unusable', degraded: true };

  let vmm: string;
  try {
    vmm = String(exec(SYSCTL_PATH, ['-n', 'kern.hv_vmm_present'], opts) ?? '').trim();
  } catch {
    // @silent-fallback-ok — not silent: returned as degraded; without the VM check the key is left out (fail safe)
    return { absentReason: 'sysctl-failed', degraded: true };
  }
  if (vmm === '1') return { absentReason: 'virtual-machine', degraded: false };
  if (vmm !== '0') return { absentReason: 'sysctl-unexpected', degraded: true };

  if (typeof projectName !== 'string' || projectName.length === 0) {
    return { absentReason: 'project-name-missing', degraded: true };
  }
  return { hostKey: hostKeyFromPlatformUuid(projectName, uuid), degraded: false };
}
