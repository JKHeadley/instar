# Side-Effects Review — Async injection submit (no synchronous sleep on the server thread)

**Version / slug:** `async-injection-submit`
**Date:** `2026-11-30`
**Author:** `echo (echo-inject-async-sleep session, CMT-2537)`
**Second-pass reviewer:** `independent reviewer subagent (see the Second-pass review section)`

## Summary of the change

The server used to run a synchronous `/bin/sleep` on its only thread every time it delivered a message into a session: 0.5 s after a Claude paste, 1.5 s after a Codex paste, 0.3 s between Codex's two Enters, and 0.15 s in the last stuck-input recovery rung. On Echo that froze the thread for about 516 s a day. This change replaces every one of those sleeps with an awaited timer, and keeps the old one-writer-per-pane guarantee structurally instead of by accident.

The pieces:
- A per-pane FIFO, `InjectionSequencer` (new).
- Staged sync lanes in `TrackedPhysicalEffectDispatcher`. The lease is held across the awaited submit, and a same-scope sync acquire is refused `scope-busy` instead of blocking.
- An ordering helper (`hasEarlierDrainablePrepared`, new `src/core/preparedDeliveryOrder.ts`) over the store's existing `dispatchablePrepared`, and a reconcile policy in SessionManager: no reconcile while this process has a submit in flight. `InboundDeliveryStore` (Stage-B certified) is unchanged.
- Every SessionManager pane writer routed through the sequencer: `rawInject`, the control command, `sendKey` via the new `runPaneWrite`, the MessageDelivery Claude path, and the operator `/interrupt`.
- `StuckInputSentinel` and `verifyInjection` treat `injection-in-flight` as transient.
- A bounded shutdown drain in `server.ts`.

**Tier 2 (declared at the risk floor):** 22 files (+2,400 / -190 lines including tests and docs), including a new exported class. Spec `docs/specs/async-injection-submit.md`, converged over 6 rounds, the Tier-2 cap, with a Codex GPT-tier external review plus internal reviewers each round, then a verification pass.

**Proportion:** 6 review rounds (the cap) and 3 M5 test turns, two of them stopped early by a failure: a type error, then a stale test. The change touches the session-delivery hot path and replaces an implicit global lock, and every round found real defects: writers bypassing the queue, the reconcile scope, the ordering of tracked rows, bootstrap custody, and shutdown. The count matches the surface area, not wording churn.

## Decision-point inventory

- Per-pane write sequencing — **add**. The mutual exclusion that the frozen thread used to provide implicitly.
- Busy pane: queue vs skip, per writer — **add**. Message, key, control and peer writes queue. The drain, paste-retry, consent and recovery skip.
- Pane queue depth 8, then refuse — **add**. The caller keeps custody through its existing `false` path.
- `scope-busy` refusal in the dispatcher — **add** (backstop).
- Tracked Codex delivery: dispatch now vs leave `prepared` for the drain (busy pane, or an older drainable row) — **modify**. This extends the existing FIFO hand-off.
- Reconcile timing (skipped, and the acquire refused, while a submit is in flight in-process) — **modify**.
- StuckInputSentinel / verifyInjection handling of `injection-in-flight` — **modify**. No budget is spent and nothing is reported.

---

## 1. Over-block

- A write to a pane mid-submit waits up to about 1.8 s per queued item: a second message, a peer message, Escape, a dashboard key, or an auto-approve key. It is not refused. Before this change the same write waited for the frozen thread, which delayed every pane, so this is strictly no worse.
- A 9th write queued behind one busy pane is refused (`pane-queue-full`) and its caller gets `false`. A legitimate burst of 9+ writes to one session within about 15 s would see a refusal. Callers already handle `false` (retry, custody, or respawn). This is the bound on the new queue (Bounded Blast Radius).
- During graceful shutdown, every new pane write is refused (`shutting-down`) once the drain starts. This covers messages, keys and the operator `/interrupt`. The caller gets `false` and keeps the message. A write queued before the close starts only while a full submit still fits before the 3 s deadline. Later ones are dropped and reported on the degradation feed, never pasted with an Enter the exit would kill.
- The operator `/interrupt` now returns `false` when the pane's queue is full (8 waiting) or the server is shutting down. Before, it always sent Escape at once.
- A recovery keypress is refused (`injection-in-flight`) while a message is being submitted. That is correct, since a key there would split the message, and both callers re-ask.

## 2. Under-block

- An Enter that fails after a successful paste can leave the paste in the composer, and the next queued message could join it. This is not new: before, the same failure returned `false` and the next message went into the same composer. It is listed as left behind.
- Writers outside SessionManager (provider adapters' own panes, codexHookArm pre-ready keys, the login session, the server's own tmux session) are not sequenced. None of them writes to a pane SessionManager delivers messages into. They are listed in the spec.
- A crash in the 0.3 s between Codex's two Enters can replay a bootstrap whose first Enter already submitted. A graceful shutdown drains first. This is left behind.
- An untracked Claude write has no machine-ownership fence when its queued turn comes. It never had one; tracked Codex writes re-run their fence.

- A refused tracked dispatch returns `false` to its caller while its journal row stays `prepared` for the drain, so a caller retry could duplicate the message. This is existing refusal behaviour (fence and reconcile refusals did the same). The new "refuse instead of reconciling while a submit is in flight" reason only happens after an unclean lock owner, which is rare, and lasts under 2 s.

## 3. Level-of-abstraction fit

The guarantee lives where the pane writes happen: SessionManager is the single owner of session tmux writes, and the sequencer sits directly under it. The lease guard lives in the dispatcher, which owns the lease. The journal-scope fix lives in the store, which owns the rows. No new layer is added above these. The prepared-FIFO drain is reused for busy-pane Codex rows rather than a parallel retry path.

## 4. Signal vs authority compliance

No brittle detector gains blocking authority. The sequencer is mutual exclusion on a physical resource (an invariant with an irreversible consequence: two pastes before one Enter submit as one turn). The `scope-busy` refusal is a deadlock guard on the thread. The depth bound refuses into the caller's existing custody path. None of them judges message content or intent. Ref: `docs/signal-vs-authority.md`.

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. The sequencing and queue-vs-skip rules are invariants over an enumerated set of writers (spec, "Decision points touched"). The depth of 8 is a judgment-candidate with a declared floor (refuse, so the caller keeps custody) and arbiter (the caller's existing retry/respawn logic). The submit wait lengths are unchanged from the shipped build.

---

## 5. Interactions

- **verifyInjection** now starts after the submit, so its schedule is still measured from the Enter. It re-runs a rung on a transient refusal, bounded by the ladder length.
- **StuckInputSentinel**: `injection-in-flight` spends no refusal budget and writes no event.
- **Paste-retry monitor**: skips a busy pane (it shows `[Pasted text #N]` by design during the wait), and reserves the pane for its own async Enter.
- **Prepared-FIFO drain**: skips busy panes, dispatches diverted rows in order, and now runs the stranded-draft marker and the verifier for the rows it delivers.
- **Journal reconcile**: while this process has a submit in flight (dispatcher `liveEffects()` non-empty), the in-flight reconcile closures skip the global reconcile and refuse the acquire, which is retried after the submit settles. The live row is never mislabelled. Boot reconcile is unchanged. The Stage-B certified store is untouched, so the release gate's fingerprint still matches.
- **Bootstrap pending-inject record**: cleared via the new `onHandedOff`, after the Enter lands or when custody passes durably to the journal.
- **sync-calls recorder**: no more sleep rows. Each multi-line or Codex inject now adds one short `display-message` call (to read the tmux session id), and so does an accept while the pane is busy.

## 6. External surfaces

- Nothing user-visible changes, except that the server no longer freezes. No route, config key or message text is added.
- Timing: a key or message to a pane mid-submit lands up to about 1.8 s later than it was sent, as it did before, when the whole server waited.
- At shutdown, writes are refused once the drain starts, and queued writes that can't start in time are dropped and reported (see §1).
- `injectMessage`/`sendInput`/`sendKey` returning `true` now means "accepted". A later failure of a queued or tail step is reported to `DegradationReporter`, not returned.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

## 6c. Delight the user (Delight the User standard)

No screen a person sees — not applicable.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design (`machine-local-justification: hardware-bound-resource`). A tmux pane lives on one machine's tmux server, and the sequencer and lease guard that pane there. The queue is in-process memory. It neither follows a conversation transfer nor survives a process exit; the shutdown drain narrows the latter. Nothing is replicated, no user-facing notice is added, and no URL is generated.

## 8. Rollback cost

A plain revert. There is no persisted state, config key, schema change or migration, and no Stage-B certified file is changed. A revert restores the synchronous sleeps.

## Conclusion

The review moved the design a long way from the first draft: a sleep-to-timer swap guarded only for message injects became a complete per-pane writer discipline. Six review rounds and a verification pass each found real defects, all fixed:
- writers that bypassed the queue;
- an unbounded queue;
- a global reconcile that would have marked live rows unknown;
- stale-pane writes after a respawn;
- out-of-order Codex delivery;
- bootstrap custody;
- drained rows missing their bookkeeping.

The remaining items are pre-existing or narrow, and are listed in the spec's Left behind section. The change is clear to ship once the focused tests pass and the second-pass reviewer concurs. Post-deploy evidence (no sleep rows, eventLoop p99) is gathered on CMT-2537.

---

## Second-pass review (if required)

**Reviewer:** independent reviewer subagent (Claude Sonnet-class, a different model from the authoring Opus session), started 2026-11-30 11:51 PT with no author context. It was given only the exact staged tree 862391ab9c63290d191fce4046e0bf9a11485677 (verified with `git write-tree`), this artifact and the spec, and it read them statically. The only artifact changes after its read: this verdict, the §2 note it raised, and one rewording ("deferred turn" to "queued turn"). No code or test changed after its read.
**Independent read of the artifact:** concur

"Concur with the review." It confirmed the following:
- `src/core/InboundDeliveryStore.ts` is byte-identical to base.
- The moved ordering check still sees the older `prepared` row in the busy-pane case it exists for. When an active dispatch hides that row, `hasOtherActiveDispatch` has already handed the newer row to the drain.
- A refused acquire under the new reconcile policy only happens after unclean lock ownership. It lasts at most about 2 s, until `liveEffects()` empties, and cannot loop or starve. A refused tracked row stays `prepared` and the drain retries it.
- A live row is never relabelled. Every `rawInject` identifier is declared.

Its one note is recorded under §2: on a refused tracked dispatch the caller gets `false` while the row stays `prepared`. That is existing refusal behaviour, made slightly more likely by the new refusal reason. Its concurrence covers the latest change. The earlier reads covered the sequencer, shutdown and lease paths.

Earlier reads on trees e49dda2c, a89e88fb and 98e992fa concurred. Their factual corrections are applied. Since then, the two store edits were moved out of the Stage-B certified `InboundDeliveryStore.ts`: see the convergence report's post-convergence section.

---

## Evidence pointers

- Spec and convergence report: `docs/specs/async-injection-submit.md`, `docs/specs/reports/async-injection-submit-convergence.md`.
- Tests: see `upgrades/next/async-injection-submit.md`.
- Before: Echo `logs/sync-calls.jsonl` (522 `/bin/sleep` rows / 516 s in 24 h to 2026-11-30 18:40Z), `/health` eventLoop p99 2,181 ms.

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. This is a runtime code fix, not a prompt, hook, config, skill or standards-text defect, and it adds no self-triggered controller. The sequencer runs only when a caller writes.

### December 1 rebase review

Main changed the injection error path to keep user text out of logs and
degradation reports. The rebase applies that same fixed tmux failure kind
and exit metadata to the shared async failure reporter. The reporter still
records a failed delivery and preserves uncertainty after a partial effect.
This adds no admission decision, retry, persistent state, or network call.
The operator-visible difference is that a failed injection gives a
redacted reason. The same redaction applies on every machine running the
rebased server. Rollback should retain the main-branch redaction.

### December 1 bootstrap regression

The M5 lifecycle test read the fresh bootstrap while the async submit was
still in progress. The caller had requested that the spawn await the
initial injection. Waiting for the current pane writes restores that
contract for fresh, fallback and reused sessions. A journal custody handoff
can still finish immediately. A failed submit rejects the awaiting caller
and leaves the pending record available for the existing recovery path.

The check belongs to the bootstrap caller. It reads the established handoff
and adds no independent policy, network action, or shared state. Later
queued writes do not extend the wait. Callers that do not request waiting
still return without waiting for submit. The unchanged lifecycle test
checks that the fresh bootstrap row is dispatched before binding its
rollout at offset zero. Reverting this correction would restore the
early-return race and would require no stored-data repair.

### December 1 source-level test guards

The shared verifier found two assertions tied to the old source layout.
The paste test now checks the same timing in milliseconds. The bootstrap
test checks provenance on both direct injection sites and counts the three
callers of the shared bootstrap helper. These changes affect test coverage
only. They alter no runtime decision, external surface, machine state or
data layout. Reverting them restores the stale assertions.
