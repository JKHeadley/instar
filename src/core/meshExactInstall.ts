/** A peer can match a release the leader runs. No download URL or install options travel with the order. */
import type { MeshCommand } from './MeshRpc.js';
import type { MachineCapacity } from './types.js';

export function isExactRelease(value: unknown): value is string {
  return typeof value === 'string' && /^(?:0|[1-9]\d{0,14})(?:\.(?:0|[1-9]\d{0,14})){2}$/.test(value);
}

/** Heartbeats carry the running version independently of the optional verifier block. */
export function observedRelease(cap: MachineCapacity | null, now: number): string | null {
  const age = now - Date.parse(cap?.coherenceAdvertReceivedAt ?? '');
  if (!cap?.online || cap.coherenceAdvertRejected || !(age >= 0 && age <= 3 * 60_000)) return null;
  return cap.coherenceAdvert?.instarVersion ?? null;
}

interface InstallDeps {
  holder(): string | null;
  advertised(machine: string): string | null;
  installed(): string | null;
  blocked(): string | null;
  apply(version: string): Promise<{ ok: true; restartRequested: boolean } | { ok: false; reason: string }>;
  audit(entry: { sender: string; version: string | null; result: string }): void;
}

export function createExactInstallHandler(d: InstallDeps) {
  return async (cmd: MeshCommand, sender: string) => {
    const version = cmd.type === 'install-exact' && isExactRelease(cmd.version) ? cmd.version : null;
    const refused = (reason: string) => {
      d.audit({ sender, version, result: reason });
      return { ok: false as const, reason };
    };
    if (d.holder() !== sender) return refused('not-router');
    if (!version || Object.keys(cmd).some(k => k !== 'type' && k !== 'version')) return refused('bad-version');
    if (d.advertised(sender) !== version) return refused('version-mismatch');
    const installed = d.installed();
    if (!isExactRelease(installed) || installed === '0.0.0') return refused('installed-version-unknown');
    if (installed === version) {
      d.audit({ sender, version, result: 'unchanged' });
      return { ok: true as const, version, unchanged: true };
    }
    const parts = installed.split('.').map(Number);
    const difference = version.split('.').map((x, i) => Number(x) - parts[i]).find(n => n !== 0);
    if (!difference || difference < 0) return refused('older-version');
    const hold = d.blocked();
    if (hold) return refused(hold);
    const result = await d.apply(version);
    if (!result.ok) return refused(result.reason);
    d.audit({ sender, version, result: result.restartRequested ? 'restart-requested' : 'installed' });
    return { ok: true as const, version, restartRequested: result.restartRequested };
  };
}
