/**
 * Server-side enforcement of the machine-local pairing policy
 * (docs/specs/threadline-machine-local-pairing-policy.md, enforcement items 1, 5 and 6, the
 * policy tick, "What the agent loses" and the readback).
 *
 * The reader itself (`MachineLocalPairingPolicy.ts`) decides; this module carries that decision to
 * the server's effect points:
 *   - `checkPairingPolicy` / `pairingPolicyRefusalBody`: the route-side refusal (403
 *     `machine-pairing-policy-refuses`), read through `enforcePairingPolicy` with the server's
 *     degradation reporter attached;
 *   - `buildPairingPolicyReadback`: `GET /threadline/pairing/policy`, through the PURE
 *     `peekPairingPolicy` (never writes);
 *   - `createPairingPolicyDowngradeGuard` / `createPairingPolicyBeforeDowngrade`: the version guard
 *     registered with `UpdateChecker.addDowngradeGuard` / `addBeforeDowngrade` (never a `set*`);
 *   - `PairingPolicyTick`: the 5 s tick that commits pending transitions, feeds degradations into
 *     the DegradationReporter, raises and clears `Threadline.machinePolicy.relayWithheld`, cancels
 *     in-memory handshake sessions on the first refusing read, and tells its owner when the relay
 *     decision changes.
 *
 * Only the server process imports this module. The listener daemon and the CLI read through
 * `peekPairingPolicy` directly and never import `enforcePairingPolicy` (source test).
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  enforcePairingPolicy,
  peekPairingPolicy,
  isHostRestricted,
  assertPairingAllowed,
  MachinePairingPolicyRefusal,
  isMachinePairingPolicyRefusal,
  MACHINE_PAIRING_POLICY_REFUSES,
  POLICY_MIN_VERSION,
  POLICY_TICK_MS,
  type PairingPolicyResult,
  type PolicyDegradation,
  type PolicyDegradationReporter,
} from './MachineLocalPairingPolicy.js';
import type { DowngradeGuard, BeforeDowngradeHook, DowngradeGuardVerdict } from '../core/UpdateChecker.js';
import { versionAtLeast } from '../core/poolSignedReads.js';

// ── The server's reporter (one per process) ───────────────────────────

/** The minimal DegradationReporter surface this module needs (so tests can pass a fake). */
export interface PolicyDegradationSink {
  report(event: { feature: string; primary: string; fallback: string; reason: string; impact: string }): void;
  resolveFeature?(feature: string, reasonPrefix?: string): number;
}

/**
 * Adapt a DegradationReporter-shaped sink to the policy module's reporter interface. A raise is
 * one `report`; a clear resolves exactly that condition (its feature + full reason).
 */
export function policyReporterFor(sink: PolicyDegradationSink): PolicyDegradationReporter {
  return {
    raise(d: PolicyDegradation) {
      sink.report({ feature: d.feature, primary: d.primary, fallback: d.fallback, reason: d.reason, impact: d.impact });
    },
    clear(d: PolicyDegradation) {
      sink.resolveFeature?.(d.feature, d.reason);
    },
  };
}

let serverReporter: PolicyDegradationReporter | undefined;

/**
 * Attach the server's reporter. Every server-side enforcement read goes through this module so a
 * condition first seen by a route (not the tick) is still reported: the engine raises a condition
 * once per state change, so a read without the reporter would swallow it.
 */
export function setPairingPolicyServerReporter(reporter: PolicyDegradationReporter | undefined): void {
  serverReporter = reporter;
}

/** Enforcement read with the server's reporter attached. Server process only. */
export function enforceForServer(stateDir: string): PairingPolicyResult {
  return enforcePairingPolicy(stateDir, serverReporter ? { reporter: serverReporter } : {});
}

/** Throws MachinePairingPolicyRefusal when this machine refuses pairing authority (server-side). */
export function assertPairingAllowedForServer(stateDir: string, action: string): void {
  assertPairingAllowed(stateDir, action, serverReporter ? { reporter: serverReporter } : {});
}

// ── Route-side refusal ────────────────────────────────────────────────

export interface PairingPolicyRefusalBody {
  error: typeof MACHINE_PAIRING_POLICY_REFUSES;
  action: string;
  source: string;
  message: string;
}

/** The 403 body for a refusal. Never carries file contents, only the source enum. */
export function pairingPolicyRefusalBody(refusal: MachinePairingPolicyRefusal | { action: string; source: string }): PairingPolicyRefusalBody {
  return {
    error: MACHINE_PAIRING_POLICY_REFUSES,
    action: refusal.action,
    source: String(refusal.source),
    message: 'This machine\'s pairing policy refuses this action. It is set on the machine itself by the '
      + 'host steward and cannot be changed through the API; this refusal is by design.',
  };
}

/**
 * The route-side check: null when this machine allows pairing authority, otherwise the refusal.
 * A read that throws refuses (fail closed): an unmeasurable policy never grants authority.
 */
export function checkPairingPolicy(stateDir: string, action: string, opts: { relayToo?: boolean } = {}): MachinePairingPolicyRefusal | null {
  try {
    const r = enforceForServer(stateDir);
    const refused = r.pairing !== 'allow' || (opts.relayToo === true && r.relay !== 'allow');
    return refused ? new MachinePairingPolicyRefusal(action, r.source) : null;
  } catch (err) {
    // @silent-fallback-ok (fail-closed): an unreadable policy refuses; the cause goes in the message.
    return new MachinePairingPolicyRefusal(action, 'unreadable', `pairing policy unreadable: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/**
 * Express helper: send the 403 and return true when refused. `res` is typed loosely so this module
 * does not depend on express types.
 */
export function refuseIfPairingPolicyRefuses(
  stateDir: string,
  action: string,
  res: { status(code: number): { json(body: unknown): unknown } },
  opts: { relayToo?: boolean } = {},
): boolean {
  const refusal = checkPairingPolicy(stateDir, action, opts);
  if (!refusal) return false;
  res.status(refusal.httpStatus).json(pairingPolicyRefusalBody(refusal));
  return true;
}

/** Map a thrown error to the refusal body, or null when it is not a policy refusal. */
export function policyRefusalBodyFromError(err: unknown): PairingPolicyRefusalBody | null {
  if (!isMachinePairingPolicyRefusal(err)) return null;
  const e = err as { action?: unknown; source?: unknown };
  return pairingPolicyRefusalBody({ action: String(e.action ?? 'unknown'), source: String(e.source ?? 'unknown') });
}

// ── Readback (pure, no writes) ────────────────────────────────────────

export type DaemonReported = 'absent' | 'idle-withheld' | 'connected';

/** How long a listener health file stays "recent" (the same 5 minutes the boot decision uses). */
const DAEMON_HEALTH_FRESH_MS = 5 * 60_000;

/**
 * What the listener daemon last reported in `listener-health.json` (not fenced, so REPORTED, not
 * verified: the daemon's own predicate is the authority). Read-only.
 */
export function readDaemonReported(stateDir: string, now: number = Date.now()): DaemonReported {
  const file = path.join(stateDir, 'listener-health.json');
  try {
    const st = fs.statSync(file);
    if (!st.isFile() || now - st.mtimeMs > DAEMON_HEALTH_FRESH_MS) return 'absent';
    const h = JSON.parse(fs.readFileSync(file, 'utf-8')) as { state?: unknown; policy?: unknown };
    if (h.state === 'stopped') return 'absent';
    const policy = h.policy;
    const withheld = policy === 'never-acquire'
      || (!!policy && typeof policy === 'object' && (policy as { relay?: unknown }).relay === 'never-acquire');
    if (h.state === 'connected' || h.state === 'authenticating' || h.state === 'connecting') return withheld ? 'idle-withheld' : 'connected';
    return withheld ? 'idle-withheld' : 'absent';
  } catch {
    // @silent-fallback-ok — no file (or an unreadable one) reads as no daemon reported.
    return 'absent';
  }
}

export interface PairingPolicyReadback {
  machineId: string;
  requiredMode: boolean;
  generation: string | null;
  enrolledAt: string | null;
  enrolledByText: string | null;
  pairing: string | null;
  relay: string | null;
  source: string;
  problem: string | null;
  observation: { mode: string; generation: string | null; since: string } | null;
  pendingTransition: string | null;
  relayHeld: boolean;
  holdsLease: boolean;
  daemonReported: DaemonReported;
  lastUnenrollment: { at: string; byText: string | null; goId: string | null; generation: string | null } | null;
  catchUp: {
    replicationCatchUpRequired: boolean;
    replicationMissingRange: { fromSeq: number; toSeq: number } | null;
  };
  readAt: string;
}

export interface ReadbackDeps {
  machineId: string;
  relayHeld: () => boolean;
  holdsLease: () => boolean;
  now?: () => number;
}

/**
 * The readback body. Pure: `peekPairingPolicy` never writes, the daemon read is read-only, and the
 * live relay/lease facts are passed in. For `invalid`/`unreadable` the schema fields are null and
 * `source` + `problem` name the file and the cause.
 */
export function buildPairingPolicyReadback(stateDir: string, deps: ReadbackDeps): PairingPolicyReadback {
  const now = deps.now ?? (() => Date.now());
  let r: PairingPolicyResult | null = null;
  let problem: string | null = null;
  try {
    r = peekPairingPolicy(stateDir);
  } catch (err) {
    // @silent-fallback-ok — reported as unreadable in the body, never as allow.
    problem = `policy read failed: ${err instanceof Error ? err.message : String(err)}`;
  }
  const safe = <T>(f: () => T, fallback: T): T => { try { return f(); } catch { return fallback; } };
  const abnormal = !r || r.source === 'invalid' || r.source === 'unreadable';
  return {
    machineId: deps.machineId,
    requiredMode: r ? r.requiredMode : false,
    generation: abnormal ? null : (r?.generation ?? r?.marker?.generation ?? null),
    enrolledAt: abnormal ? null : (r?.marker?.enrolledAt ?? null),
    enrolledByText: abnormal ? null : (r?.marker?.byText ?? null),
    pairing: abnormal && !r ? 'refuse' : (r?.pairing ?? null),
    relay: abnormal && !r ? 'never-acquire' : (r?.relay ?? null),
    source: r ? r.source : 'unreadable',
    problem: r ? r.problem : problem,
    observation: !abnormal && r?.observation
      ? { mode: r.observation.mode, generation: r.observation.generation, since: r.observation.since }
      : null,
    pendingTransition: r?.pendingTransition ?? null,
    relayHeld: safe(deps.relayHeld, false),
    holdsLease: safe(deps.holdsLease, false),
    daemonReported: readDaemonReported(stateDir, now()),
    lastUnenrollment: r?.lastUnenrollment ?? null,
    catchUp: {
      replicationCatchUpRequired: r?.catchUp.replicationCatchUpRequired ?? false,
      replicationMissingRange: r?.catchUp.replicationMissingRange ?? null,
    },
    readAt: new Date(now()).toISOString(),
  };
}

// ── Version guard (enforcement item 6) ────────────────────────────────

const VERSION_REFUSAL_MESSAGE = (target: string) =>
  `this machine's Threadline pairing policy is in force and v${target} is older than v${POLICY_MIN_VERSION}, `
  + 'the first build that carries it, so it would ignore that policy. End the enrollment first, with a build '
  + 'that carries the policy running, then install the older build.';

/**
 * The downgrade guard: on a restricted host, refuse any target below POLICY_MIN_VERSION with the
 * typed refusal (403 `machine-pairing-policy-refuses`). Register with `addDowngradeGuard` only.
 * The capability check on the exact build happens inside UpdateChecker on every activation path.
 */
export function createPairingPolicyDowngradeGuard(stateDir: string, restricted: (dir: string) => boolean = isHostRestricted): DowngradeGuard {
  return (targetVersion: string): DowngradeGuardVerdict => {
    if (versionAtLeast(targetVersion, POLICY_MIN_VERSION)) return null;
    let isRestricted = true;
    try { isRestricted = restricted(stateDir); } catch { isRestricted = true; } // @silent-fallback-ok (fail-closed)
    if (!isRestricted) return null;
    return { message: VERSION_REFUSAL_MESSAGE(targetVersion), refusal: { code: MACHINE_PAIRING_POLICY_REFUSES, httpStatus: 403 } };
  };
}

/**
 * The before-downgrade hook (defense in depth, consulted before every downgrade): throws on a
 * restricted host for a target below POLICY_MIN_VERSION. Register with `addBeforeDowngrade` only.
 */
export function createPairingPolicyBeforeDowngrade(stateDir: string, restricted: (dir: string) => boolean = isHostRestricted): BeforeDowngradeHook {
  return (targetVersion: string): void => {
    if (versionAtLeast(targetVersion, POLICY_MIN_VERSION)) return;
    let isRestricted = true;
    try { isRestricted = restricted(stateDir); } catch { isRestricted = true; } // @silent-fallback-ok (fail-closed)
    if (isRestricted) throw new MachinePairingPolicyRefusal('downgrade', 'file', VERSION_REFUSAL_MESSAGE(targetVersion));
  };
}

// ── Config fence helper (enforcement items 1 and 6) ───────────────────

/** Whether the policy currently refuses on this machine (route/config fence read). Fail-closed. */
export function pairingPolicyFenceState(stateDir: string): { refusing: boolean; catchUpRequired: boolean } {
  try {
    const r = enforceForServer(stateDir);
    return { refusing: r.pairing !== 'allow' || r.relay !== 'allow', catchUpRequired: r.catchUp.replicationCatchUpRequired };
  } catch {
    // @silent-fallback-ok (fail-closed): an unreadable policy fences widening writes.
    return { refusing: true, catchUpRequired: true };
  }
}

// ── The relayWithheld degradation text ────────────────────────────────

export const RELAY_WITHHELD_FEATURE = 'Threadline.machinePolicy.relayWithheld';

/**
 * The plain words of `relayWithheld`, from the config agent name and the preferred machine's name
 * (never hard-coded). The catch-up variant names the replication catch-up as the reason.
 */
export function relayWithheldDegradation(args: {
  agentName: string;
  preferredMachineName: string | null;
  machineId: string;
  byCatchUp: boolean;
  deferralReason?: string | null;
}): { feature: string; primary: string; fallback: string; reason: string; impact: string; dedupeKey: string } {
  const agent = args.agentName?.trim() || 'this agent';
  const preferred = args.preferredMachineName?.trim() || 'the preferred machine';
  const lead = `Other agents cannot reach ${agent} right now.`;
  const why = args.byCatchUp
    ? ' The machine currently in charge skipped pairing records it was not allowed to take, so it is keeping the agent-to-agent relay closed on purpose until a full pairing resync has run.'
    : ' The machine currently in charge does not hold the pairing keys, so it is keeping the agent-to-agent relay closed on purpose.';
  const back = ` It reopens by itself when ${preferred} is back in charge.`;
  const inbound = ' Messages from other agents are not arriving while it is closed.';
  const deferral = args.deferralReason ? ` The hand-back to ${preferred} is waiting: ${args.deferralReason}.` : '';
  return {
    feature: RELAY_WITHHELD_FEATURE,
    primary: 'agent-to-agent messaging over the shared relay',
    fallback: 'the relay is closed on this machine on purpose while it is in charge',
    reason: `machinePolicy:relayWithheld:${args.machineId}${args.byCatchUp ? ' (replication catch-up required)' : ''}`,
    impact: lead + why + (args.byCatchUp ? '' : back) + inbound + deferral,
    dedupeKey: `machinePolicy:relayWithheld:${args.machineId}`,
  };
}

// ── The policy tick ───────────────────────────────────────────────────

export interface PairingPolicyTickDeps {
  stateDir: string;
  /** This machine's id (dedupe key of relayWithheld). */
  machineId: () => string;
  /** The agent's name from config. */
  agentName: () => string;
  /** The preferred lease holder's name (multiMachine.leaseSelfHeal.preferredAwakeMachineId → nickname). */
  preferredMachineName: () => string | null;
  /** True while this machine holds the serving lease (single-machine agents: true). */
  holdsLease: () => boolean;
  /** True when the relay is configured on for this machine (config or env). */
  relayWanted: () => boolean;
  /** The sink for degradations (the server's DegradationReporter). */
  sink: PolicyDegradationSink;
  /** Called when the effective relay decision changes (the relay owner closes or resumes the socket). */
  onRelayDecisionChange?: (relay: 'allow' | 'never-acquire', result: PairingPolicyResult) => void;
  /** Called once per episode on the first refusing read: cancel in-memory handshake sessions. */
  onFirstRefusal?: (result: PairingPolicyResult) => void;
  /** Called once when the decision turns from refuse to allow (the server re-runs its daemon decision). */
  onRelax?: (result: PairingPolicyResult) => void;
  /** The lease hand-back reconciler's current deferral reason, when known. */
  handbackDeferral?: () => string | null;
  /** The live socket state, for the socket-mismatch check. */
  relayHeld?: () => boolean;
  /** Close the socket on a mismatch (policy never-acquire, socket open). */
  closeRelay?: () => void;
  intervalMs?: number;
  log?: (line: string) => void;
}

/**
 * The 5 s policy tick. Runs whenever the server runs (relay on or off): with the relay off it only
 * commits pending transitions and keeps the readback current. `stop()` is synchronous and must run
 * before `server.close()`.
 */
export class PairingPolicyTick {
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastRelay: 'allow' | 'never-acquire' | null = null;
  private lastPairing: 'allow' | 'refuse' | null = null;
  private withheldRaised: string | null = null;
  private mismatchRaised = false;
  private lastResult: PairingPolicyResult | null = null;
  private readonly reporter: PolicyDegradationReporter;

  constructor(private readonly deps: PairingPolicyTickDeps) {
    this.reporter = policyReporterFor(deps.sink);
    // Attach at construction too, so reads before start() are reported rather than latched silently.
    setPairingPolicyServerReporter(this.reporter);
  }

  /** The last enforcement result (a cheap in-memory read for outbound send gating). */
  last(): PairingPolicyResult | null {
    return this.lastResult;
  }

  start(): void {
    if (this.timer) return;
    setPairingPolicyServerReporter(this.reporter);
    this.tick();
    this.timer = setInterval(() => this.tick(), this.deps.intervalMs ?? POLICY_TICK_MS);
    this.timer.unref?.();
  }

  /** Synchronous. Call before server.close(). */
  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** One tick (exported for tests and for the first read at boot). Never throws. */
  tick(): PairingPolicyResult | null {
    let r: PairingPolicyResult;
    try {
      r = enforcePairingPolicy(this.deps.stateDir, { reporter: this.reporter });
    } catch (err) {
      // @silent-fallback-ok (fail-closed): an unreadable read is treated as never-acquire below.
      this.deps.log?.(`pairing policy tick read failed: ${err instanceof Error ? err.message : String(err)}`);
      this.lastResult = null; // the cheap send-side read falls back to a fresh peek, never a stale allow
      this.applyRelay('never-acquire', null);
      return null;
    }
    this.lastResult = r;

    // Pairing: the first refusing read of an episode cancels in-memory handshake sessions.
    if (r.pairing !== 'allow' && this.lastPairing !== 'refuse') {
      try { this.deps.onFirstRefusal?.(r); } catch (err) { this.deps.log?.(`pairing policy: cancelling handshake sessions failed: ${err instanceof Error ? err.message : String(err)}`); }
    }
    const relaxed = this.lastPairing === 'refuse' && r.pairing === 'allow' && r.relay === 'allow';
    this.lastPairing = r.pairing;

    this.applyRelay(r.relay, r);
    if (relaxed) {
      try { this.deps.onRelax?.(r); } catch (err) { this.deps.log?.(`pairing policy: relax hook failed: ${err instanceof Error ? err.message : String(err)}`); }
    }
    this.updateRelayWithheld(r);
    this.checkSocketMismatch(r);
    return r;
  }

  private applyRelay(relay: 'allow' | 'never-acquire', r: PairingPolicyResult | null): void {
    if (relay === this.lastRelay) return;
    this.lastRelay = relay;
    // The first allow is passed on too: the boot-time read may have refused (an uncommitted
    // transition that this tick has just committed). The resume path does nothing when the client
    // is already connected, connecting or retrying, so no second socket is opened.
    if (r) {
      try { this.deps.onRelayDecisionChange?.(relay, r); } catch (err) { this.deps.log?.(`pairing policy: relay decision hook failed: ${err instanceof Error ? err.message : String(err)}`); }
    } else if (relay === 'never-acquire') {
      try { this.deps.closeRelay?.(); } catch { /* @silent-fallback-ok — best-effort close on an unreadable read */ }
    }
  }

  /** Raised on the first tick on which this host both holds the lease and withholds the relay. */
  private updateRelayWithheld(r: PairingPolicyResult): void {
    let holds = false;
    let wanted = false;
    try { holds = this.deps.holdsLease(); } catch { holds = false; }
    try { wanted = this.deps.relayWanted(); } catch { wanted = false; }
    const withheld = r.relay === 'never-acquire' && holds && wanted;
    if (withheld) {
      const d = relayWithheldDegradation({
        agentName: this.safe(this.deps.agentName, ''),
        preferredMachineName: this.safe(this.deps.preferredMachineName, null),
        machineId: this.safe(this.deps.machineId, 'this-machine'),
        byCatchUp: r.relayWithheldByCatchUp,
        deferralReason: this.deps.handbackDeferral ? this.safe(this.deps.handbackDeferral, null) : null,
      });
      if (this.withheldRaised !== d.dedupeKey) {
        if (this.withheldRaised) this.resolveWithheld();
        this.withheldRaised = d.dedupeKey;
        try {
          this.deps.sink.report({ feature: d.feature, primary: d.primary, fallback: d.fallback, reason: d.reason, impact: d.impact });
        } catch { /* @silent-fallback-ok — reporting never blocks enforcement */ }
      }
    } else if (this.withheldRaised) {
      this.resolveWithheld();
    }
  }

  private resolveWithheld(): void {
    const key = this.withheldRaised;
    this.withheldRaised = null;
    if (!key) return;
    try { this.deps.sink.resolveFeature?.(RELAY_WITHHELD_FEATURE, key); } catch { /* @silent-fallback-ok */ }
  }

  private checkSocketMismatch(r: PairingPolicyResult): void {
    if (!this.deps.relayHeld) return;
    let held = false;
    try { held = this.deps.relayHeld(); } catch { held = false; }
    const mismatch = r.relay === 'never-acquire' && held;
    if (mismatch) {
      if (!this.mismatchRaised) {
        this.mismatchRaised = true;
        try {
          this.deps.sink.report({
            feature: 'Threadline.machinePolicy',
            primary: 'Machine-local pairing policy read and enforced',
            fallback: 'the relay socket is being closed',
            reason: 'machinePolicy:socket-mismatch: the policy says never-acquire but the relay socket was open',
            impact: 'The relay socket was open on a machine whose pairing policy keeps it closed. It is being closed now.',
          });
        } catch { /* @silent-fallback-ok */ }
      }
      try { this.deps.closeRelay?.(); } catch { /* @silent-fallback-ok — logged by the relay owner */ }
    } else if (this.mismatchRaised) {
      this.mismatchRaised = false;
      try { this.deps.sink.resolveFeature?.('Threadline.machinePolicy', 'machinePolicy:socket-mismatch'); } catch { /* @silent-fallback-ok */ }
    }
  }

  private safe<T>(f: () => T, fallback: T): T {
    try { return f(); } catch { return fallback; }
  }
}
