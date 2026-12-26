/**
 * SessionDrainRunner — the OWNER-side bounded drain for an active-topic
 * transfer (WS1.2, MULTI-MACHINE-SEAMLESSNESS-SPEC).
 *
 * Executes the receiver half of the `drain` mesh verb: the router (transfer
 * planner) has ordered this machine — the topic's CURRENT owner — to hand the
 * topic to `target`. The runner:
 *
 *   1. Re-validates ownership + the sender's observed epoch, then CASes
 *      active → transferring(target). A stale/replayed drain dies HERE at the
 *      fence (reach ≠ authority — RBAC proved the sender may ask; the CAS
 *      proves the ask still matches reality).
 *   2. Suspends the topic's autonomous run for the move (the REMOTE arm of
 *      WS1.4 — the state file survives, rides the working-set carrier).
 *   3. Waits for the session's turn boundary, bounded by `drainBoundMs`,
 *      checking the emergency stop EVERY poll.
 *   4. On the boundary (or the bound): closes the local session — forced at
 *      the bound, marked `interrupted-mid-task` with ONE honest notice — and
 *      COMPLETES the transfer by landing the target's claim CAS (the FSM
 *      permits a non-target sender to land a claim NAMING the target — the
 *      established router-confirmClaim precedent), so the durable queue's
 *      barrier releases to the new owner exactly at drain completion.
 *      If the close is REFUSED (a keep-guard, the lease gate, an error), the
 *      transfer is aborted instead (`refused-close-failed`): ownership never
 *      moves away from a session that is still running.
 *   5. On emergency stop: CAS abort-transfer — the topic STAYS HERE, the
 *      sender marks the transfer failed-needs-retry, nothing is left split.
 *
 * The drain BARRIER needs no new machinery: while the record is
 * `transferring`, route() queues inbound (ownership-contention); the claim in
 * step 4 is the release point. The WS1.3 reconciler's transferring-to-me claim
 * is held back by `drainClaimGraceMs` so it backstops a dead-mid-drain owner
 * WITHOUT front-running a live one.
 *
 * Honest bound (named in the side-effects artifact): the spec's full "final
 * context flush durably replicated" release gate is the Track H ledger
 * machinery; today's release point is drain completion, with the target's
 * spawn-time history + working-set fetch carrying the context.
 *
 * All I/O is injected — the sequence is deterministic and unit-testable.
 * P19: one bounded poll loop (drainBoundMs / pollMs), no retries, no timers
 * that outlive run().
 */

import { isSlackConversationKey } from './SlackForwardBridge.js';
import type { OwnershipAction, SessionOwnershipRecord } from './SessionOwnership.js';
import { mergeDefaults } from './mergeDefaults.js';
import { topicRef } from '../messaging/shared/topicRef.js';

export interface DrainRequest {
  /** The topic key being transferred. */
  sessionKey: string;
  /** The machine the topic is moving to. */
  target: string;
  /** The ownership epoch the SENDER observed when planning the transfer. */
  senderObservedEpoch: number;
  /**
   * What to do with a session that is not quiet. `wait` (default) waits for the turn
   * boundary and closes at the bound. `abort` is for a move nobody asked for (overload
   * shed): it never waits and never closes a working session; the transfer is aborted
   * and the session keeps running here.
   */
  onNotQuiet?: 'wait' | 'abort';
}

export type DrainStatus =
  | 'drained'                 // clean: turn boundary reached, session closed, claim landed
  | 'drained-interrupted'     // forced at the bound: closed mid-task, claim landed, notice sent
  | 'aborted-emergency-stop'  // emergency stop: transfer aborted, topic stays here
  | 'aborted-not-quiet'       // onNotQuiet 'abort': the session was not idle, topic stays here
  | 'refused-ledger-transfer' // target did not durably accept encrypted delivery custody
  | 'refused-close-failed'    // the local session could not be closed — transfer aborted, topic stays here
  | 'refused-not-owner'       // this machine does not own the topic
  | 'refused-stale-epoch'     // the sender's observed epoch no longer matches (replay / raced transfer)
  | 'refused-cas-lost'        // could not enter (or exit) transferring — a peer raced us
  | 'refused-fenced'          // onNotQuiet 'abort': the record moved on before the close
  | 'refused-slack-stays';    // a Slack conversation stays with the machine holding its Slack connection

export interface DrainOutcome {
  status: DrainStatus;
  /** True only when this drain landed the target ownership claim. */
  claimLanded?: boolean;
  /** True when the topic's autonomous run was suspended for the move. */
  autonomousRunSuspended: boolean;
  /** Milliseconds spent waiting for the turn boundary. */
  drainedInMs?: number;
  detail?: string;
}

export interface SessionDrainRunnerDeps {
  selfMachineId: string;
  /** The session's real work state: true only for a positive `idle`. Needed by `onNotQuiet: 'abort'`. */
  sessionIdleNow?: (sessionKey: string) => Promise<boolean>;
  readOwnership: (sessionKey: string) => SessionOwnershipRecord | null;
  /** The registry CAS (epoch-fenced; legality enforced by the FSM). */
  cas: (
    action: OwnershipAction,
    ctx: { sessionKey: string; sender: string; nonce: string },
  ) => { ok: boolean; reason?: string };
  /** WS1.4 remote arm: suspend the topic's autonomous run, file survives. */
  suspendAutonomousRun: (topic: string, target: string) => { suspended: boolean };
  /** Turn-boundary signal: is the topic's local session quiet (no turn in flight)?
   *  `true` when there is no local session at all — nothing to drain. */
  sessionQuiet: (sessionKey: string) => boolean;
  /** The emergency-stop flag (checked EVERY poll — user safety preempts the move). */
  emergencyStopActive: (sessionKey: string) => boolean;
  /** Close the topic's local session. `force` at the bound (the session did not
   *  reach a boundary in time); implementations escalate to hard-kill if wedged. */
  terminateSession: (
    sessionKey: string,
    reason: string,
    opts: { force: boolean },
  ) => Promise<{ terminated: boolean; skipped?: string }>;
  /** Stamp the topic's suspended run file `interrupted_mid_task: true` (no-op without a run). */
  markInterrupted: (topic: string) => void;
  /** The forced-close hand-off, called AFTER the target's claim: ask the target to pick the
   *  cut-off step back up (src/core/InterruptedMoveResume.ts) and send ONE plain notice
   *  (userNotices). Must not block: implementations run the hand-off in the background.
   *  No reason text crosses this seam: the bound and timings stay in the audit row
   *  (Rule 8 — internal detail lives in logs, never in the user's message). `claimEpoch`
   *  is the epoch the move's claim lands at (the target acts only at or past it). */
  notifyInterrupted: (topic: string, target: string, handoff: { claimEpoch: number }) => void;
  /** Stage-B custody handoff. Absent means the feature is dark and legacy drain proceeds. */
  transferDeliveryLedger?: (input: {
    sessionKey: string; target: string; sourceEpoch: number; transferEpoch: number; activeEpoch: number;
  }) => Promise<{ ok: boolean; reason?: string }>;
  /** Restore source custody after the abort CAS advances ownership back to this machine. */
  restoreDeliveryLedger?: (input: {
    sessionKey: string; transferEpoch: number; activeEpoch: number;
  }) => void;
  audit?: (event: Record<string, unknown>) => void;
  /** The drain for this key ended, aborted or completed: a per-conversation emergency flag clears here. */
  onDrainEnded?: (sessionKey: string) => void;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  nonce: () => string;
}

export interface SessionDrainRunnerConfig {
  /** Hard bound on the turn-boundary wait (spec: a long reply must not block a transfer). */
  drainBoundMs: number;
  /** Poll cadence inside the bound. */
  pollMs: number;
}

export const DEFAULT_DRAIN_RUNNER_CONFIG: SessionDrainRunnerConfig = {
  drainBoundMs: 30_000,
  pollMs: 1_000,
};

/**
 * How long the WS1.3 reconciler must hold back its transferring-to-me claim so
 * it backstops a dead-mid-drain owner without front-running a live drain:
 * the drain bound plus slack for the close + claim CAS to land.
 */
export const DEFAULT_DRAIN_CLAIM_GRACE_MS = DEFAULT_DRAIN_RUNNER_CONFIG.drainBoundMs + 15_000;

export class SessionDrainRunner {
  private readonly deps: SessionDrainRunnerDeps;
  private readonly cfg: SessionDrainRunnerConfig;
  /** Drains running now, by key. Bounded by the runner's own bound. */
  private readonly running = new Map<string, number>();

  constructor(deps: SessionDrainRunnerDeps, cfg: Partial<SessionDrainRunnerConfig> = {}) {
    this.deps = deps;
    this.cfg = mergeDefaults(DEFAULT_DRAIN_RUNNER_CONFIG, cfg);
  }

  /** Is a drain for this key running on this machine right now? (The app reply window, §2.1.) */
  isRunning(sessionKey: string): boolean {
    return (this.running.get(sessionKey) ?? 0) > 0;
  }

  async run(req: DrainRequest): Promise<DrainOutcome> {
    this.running.set(req.sessionKey, (this.running.get(req.sessionKey) ?? 0) + 1);
    try {
      return await this.runInner(req);
    } finally {
      const n = (this.running.get(req.sessionKey) ?? 1) - 1;
      if (n > 0) this.running.set(req.sessionKey, n); else this.running.delete(req.sessionKey);
      try { this.deps.onDrainEnded?.(req.sessionKey); } catch { /* @silent-fallback-ok — bookkeeping; the drain's outcome stands */ }
    }
  }

  private async runInner(req: DrainRequest): Promise<DrainOutcome> {
    const d = this.deps;
    const audit = (event: string, detail: Record<string, unknown> = {}) =>
      d.audit?.({ event, sessionKey: req.sessionKey, target: req.target, ...detail });
    const abortTransfer = (
      autonomousRunSuspended: boolean,
      status: 'aborted-emergency-stop' | 'aborted-not-quiet' | 'refused-ledger-transfer' | 'refused-close-failed',
      detail?: string,
    ): DrainOutcome => {
      const ab = d.cas(
        { type: 'abort-transfer', machineId: d.selfMachineId },
        { sessionKey: req.sessionKey, sender: d.selfMachineId, nonce: d.nonce() },
      );
      const activeEpoch = d.readOwnership(req.sessionKey)?.ownershipEpoch;
      if (ab.ok && typeof activeEpoch === 'number') {
        try { d.restoreDeliveryLedger?.({ sessionKey: req.sessionKey, transferEpoch: activeEpoch - 1, activeEpoch }); }
        catch { /* fail closed: restored ownership without restored ledger leaves effects fenced */ }
      }
      audit(
        status === 'aborted-emergency-stop'
          ? 'drain-aborted-emergency-stop'
          : status === 'aborted-not-quiet'
            ? 'drain-aborted-not-quiet'
            : status === 'refused-close-failed'
              ? 'drain-aborted-close-failed'
              : 'drain-aborted-ledger-transfer',
        {
          abortLanded: ab.ok, casReason: ab.reason, detail,
        },
      );
      return {
        status,
        autonomousRunSuspended,
        detail: ab.ok ? (detail ?? 'transfer-aborted-topic-stays') : `abort-cas-${ab.reason ?? 'lost'}`,
      };
    };

    // A lost abort leaves two questions, and only the record answers them: if the target
    // now owns the topic, the local session must go (one owner, one session: the
    // 2026-10-23 rule). Anything else leaves it running and on the audit.
    const closeAfterTargetClaimed = async (): Promise<void> => {
      try {
        const res = await d.terminateSession(req.sessionKey, `${topicRef(req.sessionKey)} now owned by ${req.target} — closing the local copy`, { force: true });
        if (!res.terminated && !isNothingToClose(res.skipped ?? 'unknown')) audit('drain-lost-abort-close-refused', { skipped: res.skipped });
      } catch (err) { audit('drain-lost-abort-close-failed', { detail: err instanceof Error ? err.message : String(err) }); }
    };
    const abortNotQuiet = async (suspended: boolean): Promise<DrainOutcome> => {
      const outcome = abortTransfer(suspended, 'aborted-not-quiet');
      if ((outcome.detail ?? '').startsWith('abort-cas-')) {
        const r = d.readOwnership(req.sessionKey);
        if (r?.status === 'active' && r.ownerMachineId === req.target) await closeAfterTargetClaimed();
      }
      return outcome;
    };

    // ── 0. A Slack conversation never moves (slack-conversations-stay-with-connection §2.1) ──
    // Its replies need the Slack connection, which lives on one machine. Refused before any fence,
    // CAS, suspend, hand-off or close, so no mover (transfer, mesh drain, overload shed) can leave
    // two live sessions on it — the numeric-only seams would otherwise read it as nothing to close.
    if (isSlackConversationKey(req.sessionKey)) {
      audit('drain-refused', { reason: 'slack-stays-with-connection' });
      return { status: 'refused-slack-stays', autonomousRunSuspended: false };
    }

    // ── 1. Re-validate + fence ────────────────────────────────────────────
    const rec = d.readOwnership(req.sessionKey);
    const resumingOwnDrain =
      rec?.status === 'transferring' && rec.ownerMachineId === d.selfMachineId && rec.transferTo === req.target;
    if (!resumingOwnDrain) {
      if (!rec || rec.status !== 'active' || rec.ownerMachineId !== d.selfMachineId) {
        audit('drain-refused', { reason: 'not-owner', observedStatus: rec?.status ?? 'none' });
        return { status: 'refused-not-owner', autonomousRunSuspended: false };
      }
      if (rec.ownershipEpoch !== req.senderObservedEpoch) {
        // The transfer this drain belongs to no longer matches reality
        // (replayed drain, or ownership moved since the plan) — refuse.
        audit('drain-refused', { reason: 'stale-epoch', observed: rec.ownershipEpoch, sent: req.senderObservedEpoch });
        return { status: 'refused-stale-epoch', autonomousRunSuspended: false };
      }
      const t = d.cas(
        { type: 'transfer', to: req.target, drain: true },
        { sessionKey: req.sessionKey, sender: d.selfMachineId, nonce: d.nonce() },
      );
      if (!t.ok) {
        audit('drain-refused', { reason: 'cas-lost', casReason: t.reason });
        return { status: 'refused-cas-lost', autonomousRunSuspended: false, detail: t.reason };
      }
      audit('drain-started', { epoch: req.senderObservedEpoch });
    } else {
      // A re-delivered drain for the transfer we are ALREADY draining —
      // idempotent resume of the wait loop, no second CAS.
      audit('drain-resumed');
    }

    // The transferring CAS is the source fence. Before closing the source or
    // landing the target claim, the target must durably accept the encrypted
    // replay ledger. Ownership epoch after this CAS is transferEpoch; the claim
    // will advance it once more to activeEpoch.
    if (d.transferDeliveryLedger) {
      const transferEpoch = d.readOwnership(req.sessionKey)?.ownershipEpoch;
      if (typeof transferEpoch !== 'number' || transferEpoch <= req.senderObservedEpoch) {
        return abortTransfer(false, 'refused-ledger-transfer', 'transfer-epoch-unavailable');
      }
      let handedOff: { ok: boolean; reason?: string };
      try {
        handedOff = await d.transferDeliveryLedger({
          sessionKey: req.sessionKey,
          target: req.target,
          sourceEpoch: req.senderObservedEpoch,
          transferEpoch,
          activeEpoch: transferEpoch + 1,
        });
      } catch (err) {
        handedOff = { ok: false, reason: err instanceof Error ? err.message : String(err) };
      }
      if (!handedOff.ok) return abortTransfer(false, 'refused-ledger-transfer', handedOff.reason ?? 'target-refused-ledger');
      audit('delivery-ledger-transferred', { transferEpoch, activeEpoch: transferEpoch + 1 });
    }

    // An unrequested move never disturbs a working session. Read before the suspend
    // step, so nothing has been touched yet if the answer is no. Fails toward not moving.
    const abortIfNotQuiet = req.onNotQuiet === 'abort';
    if (abortIfNotQuiet) {
      let idle = false;
      try { idle = (await d.sessionIdleNow?.(req.sessionKey)) === true; }
      catch { idle = false; /* @silent-fallback-ok — an unreadable work state reads as not idle: the session is left running */ }
      if (!idle) return await abortNotQuiet(false);
    }

    // ── 2. WS1.4 remote arm: suspend the run for the move ────────────────
    let autonomousRunSuspended = false;
    try {
      autonomousRunSuspended = d.suspendAutonomousRun(req.sessionKey, req.target).suspended;
    } catch {
      // @silent-fallback-ok — reported via the outcome field (false); the run's
      // own stop hook keeps it honest on this machine either way.
    }

    // ── 3. Bounded wait for the turn boundary, emergency stop every poll ─
    const startedAt = d.now();
    let interrupted = false;
    for (;;) {
      if (d.emergencyStopActive(req.sessionKey)) {
        return abortTransfer(autonomousRunSuspended, 'aborted-emergency-stop');
      }
      if (d.sessionQuiet(req.sessionKey)) break;
      if (abortIfNotQuiet) return await abortNotQuiet(autonomousRunSuspended);
      if (d.now() - startedAt >= this.cfg.drainBoundMs) {
        interrupted = true;
        break;
      }
      await d.sleep(this.cfg.pollMs);
    }
    const drainedInMs = d.now() - startedAt;

    // ── 4. Close the local session, complete the transfer ────────────────
    // Fence a late runner: if the record moved on while this drain was held up (the
    // target's post-grace claim, an abort), closing now would act on a topic that is no
    // longer this transfer's. Today's operator-driven path keeps its behaviour.
    if (abortIfNotQuiet) {
      const r = d.readOwnership(req.sessionKey);
      if (r?.status === 'active' && r.ownerMachineId === req.target) {
        // The target's post-grace claim beat this drain, so the move did happen: only the
        // local copy is left. One owner, one session.
        await closeAfterTargetClaimed();
        audit('drain-claim-beat-runner');
        return { status: 'drained', claimLanded: false, autonomousRunSuspended };
      }
      if (!r || r.status !== 'transferring' || r.ownerMachineId !== d.selfMachineId || r.transferTo !== req.target) {
        audit('drain-fenced', { observedStatus: r?.status ?? 'none' });
        return { status: 'refused-fenced', autonomousRunSuspended };
      }
    }
    const reason = interrupted
      ? `${topicRef(req.sessionKey)} transferring to ${req.target} — drain bound reached, closing mid-task`
      : `${topicRef(req.sessionKey)} transferring to ${req.target} — turn boundary reached, clean close`;
    let closeSkipped: string | undefined;
    let closeRefused = false;
    try {
      const res = await d.terminateSession(req.sessionKey, reason, { force: interrupted });
      if (!res.terminated) {
        closeSkipped = res.skipped ?? 'unknown';
        closeRefused = !isNothingToClose(closeSkipped);
      }
    } catch (err) {
      closeSkipped = err instanceof Error ? err.message : String(err);
      closeRefused = true;
    }
    // A local session that is still alive must NEVER coexist with the target
    // owning the topic: that is two live sessions serving one conversation
    // (the 2026-10-23 incident — the close was refused, the claim landed
    // anyway, and both copies ran the same destructive job). If the close was
    // refused, abort the transfer so ownership stays with the session that is
    // still running. "Nothing to close" skips (no local session, already
    // ended) are not refusals — the claim may land.
    if (closeRefused) {
      return abortTransfer(autonomousRunSuspended, 'refused-close-failed', `close-refused:${closeSkipped}`);
    }
    // Termination is awaited and may take long enough for the operator's
    // emergency stop to arrive. Recheck at the final authority boundary,
    // immediately before the target claim CAS.
    if (d.emergencyStopActive(req.sessionKey)) {
      return abortTransfer(autonomousRunSuspended, 'aborted-emergency-stop');
    }
    if (interrupted) {
      try { d.markInterrupted(req.sessionKey); } catch { /* @silent-fallback-ok — marker is best-effort; the notice below is the user-facing record */ }
    }
    // The claim lands one epoch past the transferring record (or the reconciler's backstop
    // claim lands there later): the target's resume waits for exactly that. If a backstop
    // claim already landed while this drain was held up, that claim's epoch is the one.
    const beforeClaim = d.readOwnership(req.sessionKey);
    const handoffClaimEpoch = beforeClaim?.status === 'active' && beforeClaim.ownerMachineId === req.target
      ? beforeClaim.ownershipEpoch
      : typeof beforeClaim?.ownershipEpoch === 'number' ? beforeClaim.ownershipEpoch + 1 : req.senderObservedEpoch + 2;

    // Land the target's claim — the owner completing the handoff it was
    // ordered to perform (router-confirmClaim precedent: the FSM checks the
    // claim NAMES the transfer target, not who sent the CAS). This is the
    // barrier release point: the queue stops holding and forwards to the
    // new owner. If the CAS lost, the reconciler's post-grace claim is the
    // backstop — the transfer still completes, just later.
    const claim = d.cas(
      { type: 'claim', machineId: req.target },
      { sessionKey: req.sessionKey, sender: d.selfMachineId, nonce: d.nonce() },
    );
    // After the claim: the target can only resume a conversation it owns. A lost claim still
    // hands off — the target waits (bounded) for the reconciler's backstop claim.
    if (interrupted) {
      try {
        d.notifyInterrupted(req.sessionKey, req.target, { claimEpoch: handoffClaimEpoch });
      } catch { /* @silent-fallback-ok — hand-off failure must not strand the transfer; the audit row below is the durable record */ }
    }
    audit(interrupted ? 'drain-completed-interrupted' : 'drain-completed', {
      drainedInMs, claimLanded: claim.ok, ...(interrupted ? { drainBoundMs: this.cfg.drainBoundMs } : {}), ...(closeSkipped ? { closeSkipped } : {}),
    });
    return {
      status: interrupted ? 'drained-interrupted' : 'drained',
      claimLanded: claim.ok,
      autonomousRunSuspended,
      drainedInMs,
      ...(closeSkipped ? { detail: `close-skipped:${closeSkipped}` } : {}),
    };
  }
}

/** The number under which `self` owns the conversation; 0 when another machine is named, which can carry the same number. */
export function ownEpoch(rec: { ownerMachineId: string; ownershipEpoch: number } | null | undefined, self: string | null): number {
  return rec && rec.ownerMachineId === self ? rec.ownershipEpoch : 0;
}

/** A hand-over without a waiting message is not sent: a target that keeps no such list would refuse it, and with it the move. */
export function handOverOnlyWaiting<T extends { rowCount: number }>(
  send: (target: string, sessionKey: string, sourceEpoch: number, transferEpoch: number, transfer: T) => Promise<{ ok: boolean; reason?: string }>,
): typeof send {
  return (target, sessionKey, sourceEpoch, transferEpoch, transfer) => transfer.rowCount === 0
    ? Promise.resolve({ ok: true }) : send(target, sessionKey, sourceEpoch, transferEpoch, transfer);
}

/**
 * Terminate skips that mean there is no live local session left to retire, so
 * landing the target claim cannot create a second live copy. Every other skip
 * (protected, not-lease-holder, a KEEP guard, in-flight, unknown) leaves the
 * local session running and must abort the transfer.
 */
export function isNothingToClose(skipped: string): boolean {
  return skipped === 'no-local-session' || skipped === 'not-found' || skipped.startsWith('already-');
}
