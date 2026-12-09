/**
 * Governed by: Signal vs. Authority; Verify the State, Not Its Symbol.
 *
 * relayPolicyGate — the relay-acquisition guard the machine-local pairing policy supplies to every
 * relay socket owner (docs/specs/threadline-machine-local-pairing-policy.md, enforcement items 3–4).
 *
 * Two reads, deliberately different:
 *   - `acquireAllowed` is checked at `connect()`, before every automatic reconnect, and again when a
 *     socket opens (together with the dial epoch). It re-reads the files when a fresh reader is
 *     supplied, and it also refuses while the tick's last result refuses, so the tick stays in charge
 *     of handing a relaxed policy back to the owner logic.
 *   - `sendAllowed` is the cheap in-memory read for outbound sends: the tick's last result. Up to one
 *     tick (5 s) of staleness is accepted for a socket that is about to close.
 *
 * Inbound frames are never gated here: the relay counts a frame as delivered once written to the
 * socket (`RelayServer.handleAck` is informational and nothing is redelivered), so a gate would lose
 * messages. Authority is refused at the trust-manager boundary instead.
 *
 * Every failure fails closed: a reader that throws, or no result at all, refuses.
 *
 * This module imports only TYPES from the policy module, so it is safe for the listener daemon and
 * any other process. The policy reader itself is supplied by the caller.
 */

import type { PairingPolicyResult, PolicyDegradation } from '../MachineLocalPairingPolicy.js';

/** The guard a relay socket owner is built with. `acquireAllowed` is required by construction. */
export interface RelayAcquireGate {
  /** Fresh read: connect(), every automatic reconnect, and the open-socket epoch check. */
  acquireAllowed: () => boolean;
  /** Cheap read for outbound sends (the tick's last result). Absent → `acquireAllowed`. */
  sendAllowed?: () => boolean;
}

/** True only for a result that allows the relay outright (never-acquire and the catch-up flag refuse). */
export function relayAllowedBy(result: PairingPolicyResult | null | undefined): boolean {
  if (!result) return false;
  if (result.relay !== 'allow') return false;
  if (result.relayWithheldByCatchUp) return false;
  return true;
}

/** The health-file / readback word for a result: `allow` or `never-acquire`. A missing result is never-acquire. */
export function relayPolicyWord(result: PairingPolicyResult | null | undefined): 'allow' | 'never-acquire' {
  return relayAllowedBy(result) ? 'allow' : 'never-acquire';
}

/**
 * Build the policy-backed gate for a relay socket owner.
 *
 * @param getLastTickResult the last result of the server's 5 s policy tick (or the listener daemon's
 *   last peek). `null` before the first tick.
 * @param readNow an optional fresh reader (the server passes `() => peekPairingPolicy(stateDir)`, or
 *   its enforcement read). When given, `acquireAllowed` re-reads the files on every call, as the spec
 *   requires for `connect()` and the epoch check. Before the first tick, sends use it too.
 *
 * Without `readNow`, a null tick result refuses (fail closed).
 */
export function createPolicyRelayPredicate(
  getLastTickResult: () => PairingPolicyResult | null | undefined,
  readNow?: () => PairingPolicyResult | null | undefined,
): Required<RelayAcquireGate> {
  const lastTick = (): PairingPolicyResult | null => {
    try { return getLastTickResult() ?? null; } catch { return null; }
  };
  const fresh = (): boolean => {
    if (!readNow) return false;
    try { return relayAllowedBy(readNow()); } catch { return false; }
  };
  return {
    acquireAllowed: () => {
      const last = lastTick();
      // The tick's refusal stands until the tick itself sees allow (it hands control back to the owner logic).
      if (last && !relayAllowedBy(last)) return false;
      if (readNow) return fresh();
      return last !== null; // last is non-null and allows, or there is no evidence at all (refuse)
    },
    sendAllowed: () => {
      const last = lastTick();
      if (last) return relayAllowedBy(last);
      return fresh();
    },
  };
}

/**
 * Watches successive policy results and reports the two transitions that matter:
 *   - `onWithhold` on the first refusing result (including the very first observation), and on each
 *     later change from allow to refuse;
 *   - `onAllow` exactly once per change from refuse to allow. The first observation being allow is NOT
 *     a transition (nothing was withheld).
 *
 * The listener daemon uses it to close its socket and to re-run its start-up in process; the server's
 * policy tick uses it to re-run `decideDaemonHandlingRelay()` once on refuse → allow, so the server
 * never stays deferred to a daemon that is no longer there.
 *
 * A callback that throws does not stop the watcher; the transition is still recorded.
 */
export interface RelayPolicyWatcher {
  /** Feed one result (null = the read failed = refuse). Returns the decision it implies. */
  observe(result: PairingPolicyResult | null | undefined): 'allow' | 'never-acquire';
  /** The last decision observed, or null before the first observation. */
  readonly current: 'allow' | 'never-acquire' | null;
}

export function createRelayPolicyWatcher(handlers: {
  onWithhold?: (result: PairingPolicyResult | null) => void;
  onAllow?: (result: PairingPolicyResult) => void;
  onError?: (err: unknown) => void;
}): RelayPolicyWatcher {
  let current: 'allow' | 'never-acquire' | null = null;
  return {
    observe(result) {
      const word = relayPolicyWord(result ?? null);
      const prev = current;
      current = word;
      try {
        if (word === 'never-acquire' && prev !== 'never-acquire') handlers.onWithhold?.(result ?? null);
        else if (word === 'allow' && prev === 'never-acquire') handlers.onAllow?.(result as PairingPolicyResult);
      } catch (err) {
        try { handlers.onError?.(err); } catch { /* @silent-fallback-ok — an error handler that throws cannot stop the watcher */ }
      }
      return word;
    },
    get current() { return current; },
  };
}

/** Frozen code on a refused outbound send or connect. */
export const RELAY_WITHHELD_BY_POLICY = 'relay-withheld-by-policy';

/** Thrown by a refused connect() or outbound send while the machine policy withholds the relay. */
export class RelayWithheldByPolicyError extends Error {
  readonly code = RELAY_WITHHELD_BY_POLICY;
  constructor(what: string) {
    super(`This machine's pairing policy withholds the agent relay; ${what} was refused.`);
    this.name = 'RelayWithheldByPolicyError';
  }
}

export function isRelayWithheldByPolicyError(err: unknown): err is RelayWithheldByPolicyError {
  return err instanceof RelayWithheldByPolicyError
    || (!!err && typeof err === 'object' && (err as { code?: unknown }).code === RELAY_WITHHELD_BY_POLICY);
}

/**
 * The security-class degradation raised when the policy says never-acquire but a relay socket is
 * held (spec: "relayHeld reads the socket state, not the policy"). Shaped like the policy module's
 * conditions so the tick can pass it straight to its reporter.
 */
export function socketMismatchDegradation(machineId: string | null | undefined): PolicyDegradation {
  const id = machineId || 'this-machine';
  return {
    key: 'machinePolicy:socket-mismatch',
    dedupeKey: `machinePolicy:socket-mismatch|${id}`,
    severity: 'security',
    feature: 'Threadline.machinePolicy',
    primary: 'Machine-local pairing policy read and enforced',
    fallback: 'The relay socket that should not exist was closed',
    reason: 'socket-mismatch: the policy says never-acquire but a relay socket was held',
    impact: 'This machine held an agent relay connection its pairing policy forbids. The connection was closed at once; this can mean something opened it around the guard.',
  };
}
