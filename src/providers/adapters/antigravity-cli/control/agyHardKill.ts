/**
 * HardKill for antigravity-cli.
 *
 * SIGTERM → SIGKILL escalation on a process pid, the framework-agnostic
 * process-level kill (mirrors grok-build/control/grokHardKill.ts). The handle
 * encodes the pid as `antigravity-cli/pid-<n>` (observability/sessionId.pidHandle).
 *
 * Probed agy 1.5.21: a session is ONE process (`…/antigravity`, the wrapper
 * `exec`s it; the language server runs in-process), so killing the pid ends
 * the session with nothing left behind. A tmux topic session is normally
 * ended by its tmux kill (SessionManager); this primitive is for a handle that
 * names a process.
 *
 * A handle that is not a pid handle (e.g. a synthetic conversation handle)
 * is an honest no-op: there is no process to kill.
 */

import type { SessionHandle } from '../../../types.js';
import type { HardKill, HardKillOptions } from '../../../primitives/control/hardKill.js';
import { CapabilityFlag } from '../../../capabilities.js';
import { ANTIGRAVITY_CLI_ID } from '../config.js';

const PID_PREFIX = `${ANTIGRAVITY_CLI_ID}/pid-`;

/** Extract the pid from an `antigravity-cli/pid-<n>` handle, or null. */
export function pidFromHandle(session: SessionHandle): number | null {
  const s = String(session);
  if (!s.startsWith(PID_PREFIX)) return null;
  const raw = s.slice(PID_PREFIX.length);
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 1 ? n : null;
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

class AntigravityCliHardKill implements HardKill {
  readonly capability = CapabilityFlag.HardKill;

  async kill(session: SessionHandle, options?: HardKillOptions): Promise<void> {
    const pid = pidFromHandle(session);
    if (pid === null) return;
    const graceMs = options?.graceMs ?? 5000;
    if (!isAlive(pid)) return;
    try {
      process.kill(pid, 'SIGTERM');
    } catch {
      return; // exited between the check and the signal
    }
    const deadline = Date.now() + graceMs;
    while (Date.now() < deadline && isAlive(pid)) {
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, Math.min(100, Math.max(1, deadline - Date.now())));
        t.unref?.();
      });
    }
    if (isAlive(pid)) {
      try {
        process.kill(pid, 'SIGKILL');
      } catch {
        // raced to death — fine
      }
    }
  }
}

export function createHardKill(): HardKill {
  return new AntigravityCliHardKill();
}
