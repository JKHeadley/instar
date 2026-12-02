---
title: "Async injection submit — no synchronous sleep on the server thread when delivering a message into a session"
slug: "async-injection-submit"
author: "echo"
parent-principle: "Structure beats Willpower"
parent-principle-fit: "The one-writer-per-pane guarantee used to hold only because a synchronous sleep froze the whole server between paste and Enter. This change makes the guarantee structural (a per-pane sequencer plus a lease held across the awaited submit) instead of an accidental side effect of blocking the thread."
commitment: CMT-2537
eli16-overview: async-injection-submit.eli16.md
review-convergence: "2026-11-30T19:54:57.435Z"
review-iterations: 6
review-completed-at: "2026-11-30T19:54:57.435Z"
review-report: "docs/specs/reports/async-injection-submit-convergence.md"
related-work-review-sha256: 83174ad0f740ebe0089758f1c1f09bd321d48d9fa522e32e5e90e8a9c4b892dd
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 5
cheap-to-change-tags: 0
contested-then-cleared: 0
approved: true
approved-by: "echo (agent self-approval per 2.0 Rule 82): converged over 6 rounds with a Codex GPT-tier external pass every round plus a verification pass; amends neither the constitution nor a CODEOWNERS path and changes no Stage-B certified file; brief from the Jev integration review, CMT-2537, topic 95267"
---

# Async injection submit (CMT-2537)

## Problem

`SessionManager.performTmuxInjectionEffect` types or pastes a message into a session's tmux pane
and then submits it. The submit needs a short wait so the TUI has committed the paste before
Enter arrives: 0.5 s for Claude Code, 1.5 s for Codex, and Codex gets a second Enter 0.3 s after
the first. Those waits were `execFileSync('/bin/sleep', …)` on the server's only thread. The last
rung of the stuck-input recovery ladder (`performStuckInputKeyEffect`, attempt 3+) also slept
0.15 s synchronously between two Enters.

Measured on Echo (Studio), 2026-11-30, from `logs/sync-calls.jsonl` over 24 h: 522 synchronous
`/bin/sleep` calls held the event loop for 516 s in total, every one from these two methods.
Over the same window `/health` reported eventLoop p99 2,181 ms and 1,102 starved windows, while
the machine CPU was 78% idle. The sleeps are a measured, direct block of the thread. That they are
the main cause of the high p99, and of the in-process LLM checks timing out at their caps (Jev
circles 14%, correction 24%, commitment-detect 25% error rates), is a **hypothesis** this change
tests. The verification below compares those numbers before and after.

## What the synchronous sleep was silently providing

Because the thread was frozen from the paste until the last Enter, **nothing in the process could
write to any pane** during that time: no second message, no peer message, no key press (operator
Escape, dashboard keystroke, auto-approver key), no monitor paste-retry Enter. Any async fix must
keep that guarantee explicitly for the pane being submitted, or two writes merge into one turn.

There is a second constraint. Tracked (Stage B, Codex) deliveries acquire the physical-effect lease
with `PhysicalEffectLock.acquireSync`, which blocks the thread with `Atomics.wait` until the flock
helper grants it or the 8–15 s deadline passes. A synchronous acquire on a scope whose lease this
same thread holds across an await would freeze the server until the deadline. The design must
make that impossible.

Third, `InboundDeliveryStore.reconcileInterruptedEffects()` (run when a lease comes back unclean)
marks every `dispatch-started` / `attempt-started` row in every conversation `effect-unknown`.
That was safe only while no other effect could be in flight in this process.

## Design

1. **`InjectionSequencer` (new, `src/core/InjectionSequencer.ts`)**: a per-pane (tmux name) FIFO.
   `run(key, step, onDeferredError, onDeferredValue?)`:
   - **Idle pane**: the key is marked busy first (so a head that writes to its own pane queues
     behind itself), then the step's synchronous head runs **now**. A thrown error propagates to
     the caller and frees the pane, so a failed paste still makes `injectMessage`/`sendInput`
     return `false` synchronously. If the step returns a `tail` (the awaited submit), the pane
     stays busy until it settles.
   - **Busy pane**: the step waits its turn (`{ mode: 'queued' }`). When it runs, it is told it
     ran from the queue so it can re-check its pane. Errors go to `onDeferredError`, the head's value to
     `onDeferredValue`. A reporter that throws is caught and logged and never breaks the chain;
     links chain on both outcomes.
   - **Full pane queue** (`DEFAULT_PANE_QUEUE_DEPTH` = 8 waiting steps): `{ mode: 'refused',
     reason: 'pane-queue-full' }`, and the caller returns `false` (its existing custody path).
   - `isBusy`, `busyKeys`, `depth`, `drain`, and `drainAll(timeoutMs)` for shutdown.
2. **`performTmuxInjectionEffect`** keeps its name. The typing/paste stays synchronous. The submit
   becomes `await injectionDelay(…)` (a `setTimeout` promise) and the Enter(s), returned as a
   promise. A `beforeDelayedKey` callback runs immediately before every key pressed after an
   await. Tracked callers pass `lease.assertHeld`, so a lease lost during the wait stops every
   further key and the tail ends `effect-unknown`. When the submit has a delayed key, the head reads
   tmux's own session id (`$N`, unique per created session) and the delayed Enter(s) target that
   id. If the session was replaced under the same name during the wait, the key fails and is
   reported instead of landing in the new session. A single-line Claude Code message needs no
   wait and is byte-identical to before. The key sequence and the 500 / 1500 / 300 ms delays are
   unchanged.
3. **`performStuckInputKeyEffect`** attempt 3+: Enter, `await injectionDelay(150)`, the lease
   check, then Enter.
4. **`TrackedPhysicalEffectDispatcher` sync lanes** accept an effect that returns a promise:
   - They return `{ ok: true, status: 'submitting', leaseEpoch, settled }` right after the
     durable `*-started` write and the synchronous head.
   - **The lease is held** until the promise settles. The dispatcher then writes the terminal
     state (`dispatched` / `attempted`, or `effect-unknown`) and releases the lease. `settled`
     never rejects.
   - A sync acquire for a scope this dispatcher holds across an await (a sync-lane tail **or**
     the async lane) is refused `scope-busy` without calling `acquireSync`. This is a backstop;
     the sequencer means SessionManager never reaches it.
5. **Every SessionManager pane writer goes through the sequencer**:
   - `rawInject` (all message delivery: `injectMessage`, `sendInput`, `injectInternalMessage`,
     the bootstrap);
   - `injectInternalControlCommand` (`/compact`, `/clear`);
   - `sendKey`, via the new public `runPaneWrite(tmuxSession, label, write)`. This covers
     AutoApprover, the operator Escape/pause/interrupt routes, dashboard and mobile terminal keys,
     Triage, and the confined startup driver. A key arriving mid-submit waits a fraction of a
     second for the Enter, exactly as it used to wait out the frozen thread;
   - the MessageDelivery tmux operations' Claude path (peer/A2A messages), via `runPaneWrite`.
     Codex already used `sendInput`.

   These writers **skip a pane that is mid-submit** instead of queueing, and retry on their own
   next tick:
   - the prepared-FIFO drain;
   - the monitor's `[Pasted text #N]` paste-retry (the marker is shown by design during the wait,
     and the one-shot retry is not spent). When it does fire, it reserves the pane for the whole
     async send;
   - consent auto-accept;
   - `fireStuckInputRecovery`, which returns `refused / injection-in-flight`.

   `StuckInputSentinel` spends no refusal budget and writes no event for `injection-in-flight`.
   `verifyInjection` re-runs the same rung 500 ms later instead of spending it, bounded by the
   ladder length, and files no "NOT delivered" degradation for it.

   - the operator `/interrupt` Escape in `server.ts`, via `runPaneWrite` (an Escape between a
     paste and its Enter would wipe the pasted message from the input box).

   **Writers deliberately outside the sequencer**: none of them writes to a pane SessionManager
   delivers messages into.
   - `src/providers/adapters/**` (interactive-pool, headless and Codex adapter control): they
     drive their own provider-owned tmux sessions with their own sequencing.
   - `codexHookArm`: pre-ready Codex launch keys, before any message can be delivered.
   - `server.ts` login-session Enter: a separate login tmux session.
   - The `C-c` to the server's own tmux session in `cli.ts`, `ServerSupervisor` and `server.ts`
     stop: the server process, not an agent session.

6. **Queued writes re-check their pane.** A write accepted while its pane is busy records the
   pane's tmux session id. When its turn comes, it re-checks the pane and is dropped and reported
   (`SessionManager.injectMessage` degradation) in any of these cases:
   - the id changed, meaning the session was replaced under the same name;
   - the session no longer exists;
   - its native session id rotated.

   It is never typed into a different session. A tracked row dropped this way is moved to
   `dispatch-failed`, so the drain can't deliver it later either. Its pending-inject record is not
   cleared and stays the single recovery path. If the tmux id can't be read, only the existence and
   native-id checks apply. A respawn whose native id is not yet bound is then undetectable, and the
   delayed-Enter targeting in point 2 still prevents its Enter landing in the new session.
7. **Tracked Codex delivery keeps conversation order and durable custody.** If the pane is busy,
   or an older row of the same conversation is still `prepared` and still drainable (same pane,
   open eligibility, same owner machine and epoch: exactly what the drain will still dispatch, read
   from the store's `dispatchablePrepared`), the
   new row is left `prepared`
   and `rawInject` returns `true` before binding a rollout baseline. Older rows can be waiting on
   the drain after a busy-pane divert, and dispatching the new row now would overtake them. The
   existing prepared-FIFO drain dispatches rows in order once the pane is free, binding the
   baseline at dispatch time. (A first-message bootstrap with no rollout yet takes the normal
   path.)
8. **Reconcile scope.** The store's `reconcileInterruptedEffects()` is unchanged: it marks every
   `*-started` row unknown. While this process still has an effect running across an await
   (`TrackedPhysicalEffectDispatcher.liveEffects()` is non-empty), the four in-flight reconcile
   closures do not call it at all. They return "not reconciled", so the acquire is refused and
   retried once the submit settles (well under 2 s). This only happens on the rare unclean-lease
   path. A delivery counts as live only once its effect runs, after its own reconcile and fence.
   The boot-time reconcile stays global. `InboundDeliveryStore` is part of the Stage-B certified
   set (fingerprinted against canary evidence), so this policy and the ordering check in point 7
   (`hasEarlierDrainablePrepared`, `src/core/preparedDeliveryOrder.ts`, reading the store's
   existing `dispatchablePrepared`) live outside it, and the certified code is unchanged.
9. **Post-submit bookkeeping moves after the submit.**
   - When the tail succeeds, `rawInject` runs `recordStrandedDraftMarker` (Codex) and
     `verifyInjection`, whose 500 ms…9 s schedule is still measured from the Enter.
   - The prepared-FIFO drain now does the same for rows it delivers (`afterDrainedSubmit`).
   - A new `injectMessage` option, `onHandedOff`, fires when the message is submitted, or when it
     is durably handed to the delivery journal (the FIFO and busy-pane paths of point 7). The
     bootstrap uses it to clear its durable pending-inject record. A restart inside the wait still
     finds the record and re-delivers it, and a journal-held message is not replayed twice.
10. **Shutdown closes, then drains.** `drainPaneWrites(3000)` first **closes** the queue. From
    then on every new pane write is refused (`shutting-down`) and its caller keeps the message,
    because a paste accepted now would have its Enter timer killed at process exit and leave an
    unsubmitted draft for the next message to merge with. A write queued before the close may still
    start only while one full submit (about 2 s) fits before the drain deadline. A later one is not
    started, and is reported instead, so nothing is pasted that exit would leave unsubmitted. The
    sentinel and the verifier treat `shutting-down` as transient. It then drains what was already
    accepted (it
    re-checks the busy panes until none remain or the deadline passes, so a pane that starts a
    write while another drains still gets the remaining time) after
    Telegram stops and before the monitor stops. Anything still queued at the deadline is named in
    the log and reported once.

## Contract changes (all deliberate)

- `injectMessage` / `sendInput` / `injectInternalControlCommand` / `sendKey` still return
  synchronously. A failure in the synchronous part still returns `false`: the paste, a lease
  refusal, a fence, or a full pane queue.
- `true` now means **accepted**. Either the paste happened and the submit is under way, or the
  write is queued in memory behind the pane's in-flight submit, in arrival order. A later failure
  cannot be returned, because the caller already has `true`:
  - an Enter that fails after the wait;
  - a queued write whose session ended or respawned;
  - a queued write refused when its turn came.

  Each of these is logged and reported to `DegradationReporter`: `SessionManager.injectMessage`
  for messages, and `SessionManager.paneWrite` for keys, peer writes, control commands and drained
  rows. Bookkeeping after a dispatch (the lifecycle projection refresh) is guarded, so it can never
  free a pane while its submit is still scheduled. On the tracked path the row ends
  `effect-unknown`, the same durable verdict a thrown effect produced before.
- **Durability of a queued untracked write:** in memory only. On a graceful shutdown the queue is
  closed first, so nothing new is accepted, and writes already accepted get up to 3 s to finish.
  What remains at risk is an abrupt kill (crash, SIGKILL) within about 2 s of acceptance, or a
  backlog longer than the 3 s drain. Before this change the same message could not even be accepted while the thread was
  frozen, so it stayed with its caller. Tracked Codex deliveries stay durable (point 7).
- `TrackedEffectResult` gains `status: 'submitting'` (ok) and refusal `scope-busy`. All callers
  are in `SessionManager`.
- One synchronous wait remains under the lease: the sync lease's `release()` waits up to 2 s
  (`Atomics.wait`) for the flock helper's acknowledgement. This existed before, and it now runs
  at the end of the tail instead of inside the effect. It is short in practice, and it is not a
  sleep.
- The crash window in which a Codex delivery is `dispatch-started` widens from milliseconds to up
  to about 1.8 s. The outcome after a crash is unchanged: the boot reconcile marks it
  `effect-unknown`.

## Non-goals

- The tmux `send-keys` calls themselves stay synchronous (`withSyncOp`). They are short, and
  moving them off the thread is the separate tmux-event-loop-resilience work.
- No change to the delay values, the key sequences, the verify-ladder schedule, or Stage B's
  journal states. Readiness-guided submit timing (sending Enter when the TUI shows the paste is
  committed, instead of after a fixed wait) is a separate improvement and is not attempted here.

## Decision points touched

| Decision | Classification | Notes |
|---|---|---|
| Per-pane sequencing: run an effect now or queue it behind an in-flight submit | invariant; basis: irreversible-consequence; evidence: two pastes before one Enter submit both messages as one turn in the TUI, which cannot be undone once submitted | Mutual exclusion on one pane, not a judgment among signals; the previous build had the same rule enforced by the frozen thread. |
| Stuck-input recovery refuses while a submit is in flight (`injection-in-flight`) | invariant; basis: irreversible-consequence; evidence: a recovery Enter landing between a paste and its own Enter submits a partial or merged message | Same exclusion as above; callers already treat refusal as transient. |
| Dispatcher refuses a same-scope synchronous acquire while its own tail holds the lease (`scope-busy`) | invariant; basis: irreversible-consequence; evidence: acquireSync blocks the only thread with Atomics.wait, so waiting on a lease this thread holds freezes the server until the deadline | Backstop; unreachable through SessionManager. |
| Busy pane: queue (message, key, control, peer write) vs skip (drain, paste-retry, consent, recovery) | invariant; basis: enumerable-domain; evidence: the writers are enumerated in Design §5; queueing is for writes a caller expects to land (the frozen thread used to make them wait), skipping is for writers that already retry on their own next tick | Fixed per writer, not a runtime judgment. |
| Per-pane queue depth 8, then refuse (`pane-queue-full`) | judgment-candidate; floor: beyond the depth the write is refused and the caller keeps custody through its existing `false` path, so nothing is lost silently; arbiter: the caller's existing retry or respawn logic decides what to do with the refusal | The number bounds memory and how long recovery can be held off (about 15 s); it is not a delivery decision. |
| Transient `injection-in-flight` refusal spends no sentinel budget and re-runs the verifier rung (bounded by the ladder length) | invariant; basis: irreversible-consequence; evidence: spending the budget on a busy pane could escalate a message as undeliverable while its own Enter is about to land | |
| Submit wait lengths (500 ms Claude paste, 1500 ms Codex paste, 300 ms between Codex Enters, 150 ms recovery gap) | invariant; basis: external-constraint; evidence: values unchanged from the shipped build; the Codex 1.5 s was set after an observed early-Enter drop (rawInject comment), the 500 / 300 / 150 ms values are inherited and not re-measured here | Not new limits: this change moves the existing waits off the thread without changing them. |

## Frontloaded Decisions

1. **Keep synchronous return values** of `injectMessage` / `sendInput` / `injectInternalControlCommand` rather than making the ~45 call sites async. A synchronous paste failure still returns `false`. Only a failure of the post-wait Enter becomes a reported (logged + DegradationReporter, and `effect-unknown` on tracked rows) rather than returned failure. Reason: an async signature change across server.ts, AgentServer, appInboundDispatch and TriageOrchestrator is a far larger, riskier change for a failure window that is in practice limited to the session dying inside 0.5–1.8 s.
2. **A queued write returns `true`** (accepted, in arrival order), not `false`. Many callers treat `false` as "the session is broken" (respawn, loss notice) or ignore the result; a sub-second busy pane is neither. Failures that surface after the call returned are reported, the queue is bounded, and shutdown drains it.
3. **The drain skips a busy pane** instead of queueing (the row stays `prepared`; the existing monitor tick retries), and a tracked Codex inject into a busy pane is left `prepared` for that drain.
5. **Operator keys queue rather than bypass.** An Escape pressed mid-submit lands a fraction of a second later, after the Enter, as it did when the thread was frozen. Letting it bypass would split a message being submitted.
4. **tmux `send-keys` stays synchronous**: out of scope, owned by tmux-event-loop-resilience.

## Open questions

*(none)*

## Maturation plan

- **test-agent-live:** the focused unit lane on the M5 (sequencer, dispatcher, SessionManager ordering, codex submit, sentinel, store), then CI's full unit, integration and e2e suites on the PR head, including the Stage B Codex e2e that drives a real tmux pane through the timed submit.
- **dev-agent-live:** Echo after deploy, for at least 2 hours of normal traffic: zero SessionManager sleep rows in sync-calls.jsonl, SessionManager send-keys rows present, at least one multi-line message into a Claude session and one into a Codex session, eventLoop p99 well below 1 s, and no rise in verifyInjection.unsubmitted or injectMessage degradations.
- **fleet:** ships on in the next release with no switch (a revert undoes it); the same health readings are watched on the next fleet update.
- **graduation criterion:** the Echo window above holds, and no operator-found defect in message delivery order or submission in the 7 days after release.
- **dark-window:** none, it ships live; there is nothing to graduate out of dark.
- **ladder:** not applicable: no staged switch of its own, it rides the release train and a revert undoes it

## Left behind

Accepted at this point, one line each:
- **A failed Enter can leave a paste in the composer**, and the next queued message could then
  join it. This is not new: before, the same failure returned `false` and the next message was
  typed into the same composer. A failed Enter in practice means the session is dying.
- **The shutdown drain is 3 s**, so a full 8-deep Codex backlog (about 15 s) can lose its tail at
  shutdown. This is reported once. A progress-aware drain with a durable handoff is a separate
  durability project.
- **Fixed waits (500 / 1500 / 300 / 150 ms) and the depth of 8 are not measured optima.**
  Readiness-guided submit timing is a separate improvement.
- **The hold registry is per dispatcher instance.** Two SessionManagers in one process sharing a
  lock directory (only in a test harness) are not covered.
- **An untracked Claude write has no machine-ownership fence when its queued turn comes**, and it had none
  before either. Tracked Codex writes re-run their ownership fence at dispatch.
- **A crash in the 0.3 s between Codex's two Enters can replay a bootstrap** whose first Enter
  already submitted it, because the pending record is cleared after the second Enter. A graceful
  shutdown drains first, so only an abrupt kill in that window is affected. Keying the pending
  record to its journal delivery id is a separate durability change.
- **Instar sessions have one pane.** The delayed-key target is the session (`$N`), not a pane id
  (`%N`).
- **A key list of more than 8 sent while a pane is busy** (the confined startup driver) would be
  cut short at the queue depth. This only happens before a session's first message, when nothing
  submits.
- **A journal-held bootstrap whose session dies before the drain dispatches it** has no pending
  record left to report from. This loss mode predates this change (the existing FIFO hand-off path).
- **A confinement refusal inside the effect returns normally**, so a tracked row is recorded
  `dispatched` without a key. This is pre-existing: main behaves the same. Confinement is fixed at
  spawn, and `rawInject` refuses a confined session before anything is queued.
- **Sustained writes to one pane keep it busy**, so the drain and recovery skip it while they
  continue. On a Codex pane, messages divert to the durable drain instead of queueing, so only keys,
  control commands and peer writes queue, and a sustained stream of those is not a real workload.
  On a Claude pane, every queued message ends with its own Enter, so recovery isn't needed.
- **The tmux session id is read right after the paste**, in the same synchronous step, so nothing
  in this process can replace the session between them. If it can't be read, the Enter falls back
  to the name.
- **A queued write whose tmux id could not be read when it was accepted, into a session whose
  native id is not yet bound**, cannot tell a same-name replacement from the original. A failed id
  read means the session was already gone, which makes this a narrow double failure.
- **A burst of Codex messages to one pane goes out one per monitor tick** after the first, because
  later ones divert to the durable drain while the pane is busy. Order is kept and nothing is lost.
  Having the drain re-trigger when a tail settles is a possible later optimisation.
- **The reconcile exclusion covers every attempt row of a live delivery**, so an older crashed
  attempt of that same delivery waits for a later reconcile (or the boot reconcile). New mutation
  is still refused meanwhile (`hasUnreconciledEffects`).
- **If a terminal journal write throws**, the result is `effect-unknown` with no durable repair,
  and the row stays `dispatch-started` until the next reconcile. This is the same outcome as main,
  where the throw propagated out of the synchronous lane.
- **A Stage B integration test of A, B, C ordering through the drain** waits for the integration
  test line to reopen. <!-- tracked: CMT-2539 --> Unit coverage of `hasEarlierDrainablePrepared` is in this
  change.
- **Event-loop impact is a hypothesis** until the live comparison in Verification.

> **Carrier (frozen excerpt — the work the tracked marker in Left behind points at):** <!-- tracked: CMT-2539 -->
> **CMT-2539** — "Add a tests/integration Stage B test: message A dispatching on a Codex pane, B arrives while the pane is busy (left prepared), C arrives before the drain runs; drive monitor ticks and assert physical delivery and journal order A, B, C. Blocked only on the integration test line reopening (closed by the Chief on 2026-11-30). Unit coverage of hasEarlierPrepared exists in tests/unit/InboundDeliverySto"
> (Regenerate `docs/specs/carriers/async-injection-submit.json` with `node scripts/refresh-carrier-ledger.mjs async-injection-submit CMT-2539`. The excerpt names the earlier store method; the test now covers `hasEarlierDrainablePrepared`.)

## Related work

```related-work-json
{
  "observedAt": "2026-11-30T18:45:00Z",
  "paths": [
    "src/core/SessionManager.ts",
    "src/core/TrackedPhysicalEffectDispatcher.ts"
  ],
  "keywords": [
    "sleep",
    "injection",
    "performTmuxInjectionEffect",
    "event-loop"
  ],
  "semanticScope": "synchronous sleeps in tmux message injection and the physical-effect lease",
  "mergedLookbackHours": 48,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on Echo: 2 projects, none about event-loop blocking, injection or sleeps",
      "locator": "evidence:echo-projects-api-2026-11-30",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "instar dev:claim-check keyword scan of docs/specs; the closest match is tmux-event-loop-resilience (moves tmux polling off the loop), which does not touch the injection sleeps",
      "locator": "repo:docs/specs/tmux-event-loop-resilience.md",
      "matchCount": 2,
      "matches": [
        {
          "ref": "repo:docs/specs/tmux-event-loop-resilience.md",
          "decision": "set-aside",
          "reason": "Covers slow tmux polling calls; explicitly leaves send-keys and the injection sleeps alone. No overlap with the submit delays."
        },
        {
          "ref": "repo:docs/specs/stuck-input-sentinel.md",
          "decision": "extend",
          "reason": "Its recovery ladder's last rung used a synchronous 0.15 s sleep; this change makes that wait awaited and adds a transient injection-in-flight refusal the sentinel already budgets."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "instar dev:claim-check on both paths: 5 open PRs touch SessionManager.ts; none changes the injection sleeps",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 2,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4122",
          "decision": "set-aside",
          "reason": "Records which synchronous calls overlap a freeze; diagnosis only, does not remove the sleeps. Complementary."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4167",
          "decision": "set-aside",
          "reason": "Keeps prompt text out of logs; one test stubs performTmuxInjectionEffect, whose name and arguments this change keeps."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "claim-check merged PRs in the lookback touching SessionManager.ts: 4062 and 4061, both job launch flags",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matchCount": 1,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4062",
          "decision": "set-aside",
          "reason": "Per-job Code Mode launch flag; unrelated to injection."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "Commitment CMT-2537 (Jev integration review, topic 95267) is the only registered item for this defect",
      "locator": "evidence:commitment-CMT-2537",
      "matchCount": 0,
      "matches": []
    }
  }
}
```

## Multi-machine posture

machine-local-justification: hardware-bound-resource — a tmux pane is a process on one machine's tmux server; the sequencer and the lease guard that pane on that machine and have nothing to replicate. The queue is in-process memory: it neither follows a conversation transfer nor survives process exit (see Contract changes on durability).

Machine-local by design. A tmux pane exists on exactly one machine, and the sequencer and the
lease are per pane on that machine. Nothing replicates, nothing new is persisted, and no
user-facing notice is added.

## Rollback

Revert the commit. There is no persisted state, config key or migration. The previous build's
behaviour (synchronous sleeps) returns with the revert.

## Verification

- **Unit, sequencer:**
  - idle runs now and a busy pane queues in order;
  - a head error reaches the caller and frees the pane;
  - a head writing to its own pane queues behind itself;
  - the depth limit refuses;
  - errors and refusals from queued steps are reported, and a throwing reporter does not break the chain;
  - a queued step is told it ran from the queue;
  - `drainAll` reports panes still busy at the deadline.
- **Unit, SessionManager:**
  - two concurrent injects into one Claude pane and into one Codex pane stay ordered (paste,
    Enter[, Enter], paste, Enter[, Enter]);
  - independent panes don't wait on each other;
  - other timers run during the wait;
  - no `/bin/sleep` runs on any injection path, and the source contains none;
  - a recovery keypress is refused while a submit is in flight;
  - a failed paste returns `false` and frees the pane;
  - the Claude single-line sequence is byte-identical;
  - a queued paste failure is reported;
  - `sendKey` and a MessageDelivery peer write wait for the Enter;
  - a queued write for a killed session is dropped and reported;
  - the paste-retry skips a busy pane.
- **Unit, dispatcher:**
  - the lease is held across the awaited submit, with the terminal write after it;
  - a same-scope sync acquire is refused `scope-busy` for both a sync-lane tail and an async-lane
    holder, without calling `acquireSync`;
  - a rejected submit ends `effect-unknown` and releases;
  - a lease lost during the wait stops the next key and ends `effect-unknown`;
  - key attempts journal `attempted` after the tail.
- **Unit, store:** reconcile leaves a live in-process pane's started row, and still marks a crashed
  one `effect-unknown`.
- **Live, after deploy on Echo**, over a window of at least 2 hours, compared with the 24 h
  before:
  - `logs/sync-calls.jsonl` shows **no `/bin/sleep` rows from SessionManager**, and **does** show
    SessionManager tmux `send-keys` rows in the same window. The second proves injections actually
    happened, so the first is not passing vacuously.
  - At least one multi-line message delivered into a Claude session and one into a Codex session
    in the window, read from the message store and topic history.
  - `/health` eventLoop p99 well below 1 s (target < 500 ms).
  - No rise in `SessionManager.verifyInjection.unsubmitted` or `SessionManager.injectMessage`
    degradations.
  - The Jev in-process check error rates (circles, correction, commitment-detect) reported next to
    their pre-change values, as evidence for or against the attribution hypothesis.
