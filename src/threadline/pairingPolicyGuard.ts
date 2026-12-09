/**
 * Governed by: Signal vs. Authority; Verify the State, Not Its Symbol.
 *
 * Direction-aware guard proxies for the pairing stores handed to the threadline-core flow and the
 * handshake (docs/specs/threadline-machine-local-pairing-policy.md, enforcement item 2).
 *
 * threadline-core is an external package, so these proxies are where Instar owns the boundary.
 * A GRANT or RAISE (create an invite, approve an accept, record an acceptor, finish, pin a key) calls
 * the guard first, in the same synchronous call as the write, and the guard throws
 * MachinePairingPolicyRefusal when this machine refuses. Tightening (revoke, decline, not-them,
 * demote, full removal) and reads pass through untouched.
 *
 * A bare unpin (removing a peer's key while keeping the peer) is refused, because a missing pin lets
 * the older encryption rule apply. `forget` removes the peer entirely, pin included, and is allowed.
 */

import { peekPairingPolicy, MachinePairingPolicyRefusal } from './MachineLocalPairingPolicy.js';

/** Throws (MachinePairingPolicyRefusal) when the policy refuses `action`. */
export type PairingPolicyGuardFn = (action: string) => void;

/**
 * A guard over the PURE reader (never writes): for any process other than the server, and the
 * default when no guard is injected. A read that throws refuses (fail closed).
 */
export function peekPairingPolicyGuard(stateDir: string): PairingPolicyGuardFn {
  return (action: string) => {
    let pairing: 'allow' | 'refuse' = 'refuse';
    let source: ConstructorParameters<typeof MachinePairingPolicyRefusal>[1] = 'unreadable';
    try {
      const r = peekPairingPolicy(stateDir);
      pairing = r.pairing;
      source = r.source;
    } catch { /* @silent-fallback-ok (fail-closed): an unreadable policy refuses */ }
    if (pairing !== 'allow') throw new MachinePairingPolicyRefusal(action, source);
  };
}

/** PairingInviteStore methods that grant or raise. Everything else passes through. */
export const INVITE_STORE_RAISING_METHODS: ReadonlySet<string> = new Set([
  'add',                 // create an invite
  'recordApprovedAccept',// recipient's operator approved an accept
  'markUsed',            // an acceptor was recorded against our invite (accepted-invite trust)
  'markAcceptFinished',  // recipient side: the inviter's finish was taken
]);

/**
 * Wrap a PairingInviteStore. `markDecided(iid, 'finished')` is a raise; `markDecided(iid,
 * 'rejected')` (not-them) is a tightening and passes.
 */
export function guardPairingInviteStore<T extends object>(store: T, guard: PairingPolicyGuardFn): T {
  return new Proxy(store, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== 'function' || typeof prop !== 'string') return value;
      if (INVITE_STORE_RAISING_METHODS.has(prop)) {
        return function guarded(this: unknown, ...args: unknown[]) {
          guard(`invite-store.${prop}`);
          return (value as (...a: unknown[]) => unknown).apply(target, args);
        };
      }
      if (prop === 'markDecided') {
        return function guardedDecided(this: unknown, ...args: unknown[]) {
          if (args[1] === 'finished') guard('invite-store.markDecided:finished');
          return (value as (...a: unknown[]) => unknown).apply(target, args);
        };
      }
      return (value as (...a: unknown[]) => unknown).bind(target);
    },
  });
}

/** InviteTrust methods that grant or raise. `demoteInvitePairing` and `forget` are tightening. */
export const INVITE_TRUST_RAISING_METHODS: ReadonlySet<string> = new Set([
  'recordInviteAccepted',
  'markInviteVerified',
  // A bare unpin, if a trust store ever exposes one: refused (a missing pin weakens transport).
  'unpin',
]);

/**
 * Wrap the InviteTrust the flow and handshake use (normally the AgentTrustManager, whose own raising
 * methods are guarded too: this proxy is the boundary for any other InviteTrust implementation).
 */
export function guardInviteTrust<T extends object>(trust: T, guard: PairingPolicyGuardFn): T {
  return new Proxy(trust, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== 'function' || typeof prop !== 'string') return value;
      if (INVITE_TRUST_RAISING_METHODS.has(prop)) {
        return function guarded(this: unknown, ...args: unknown[]) {
          guard(`invite-trust.${prop}`);
          return (value as (...a: unknown[]) => unknown).apply(target, args);
        };
      }
      return (value as (...a: unknown[]) => unknown).bind(target);
    },
  });
}
