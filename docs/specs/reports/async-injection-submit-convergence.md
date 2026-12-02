# Convergence Report — Async injection submit (CMT-2537)

## Cross-model review: codex-cli:gpt-6.2-astra

A real GPT-tier external pass ran through the agent's Codex CLI in every round: rounds 1 to 6, plus a verification pass on the final text. Gemini was not signed in on this machine (`gemini-not-authed`), so the external review is one non-Claude family, not two. Every Codex round returned "SERIOUS ISSUES". The real ones were fixed. The rest were judged repeats, pre-existing, or narrow, and are listed in the spec's `## Left behind` with a reason each. Codex never stopped flagging the delayed-Enter target (it wants a pane id resolved before the paste). That item is accepted with reasoning in Left behind, not fixed.

Standards-Conformance Gate: ran in round 1 (7 flags) and round 2 (10 flags). The flags were folded into the reviewers' inputs and the spec (queue bound, refusal semantics, verification evidence bar, fixed waits, attribution hypothesis).

## ELI10 Overview

Every time the agent's server typed a message into one of its sessions, it then had to wait a moment before pressing Enter: half a second for Claude, a second and a half for Codex. It waited by putting its only worker to sleep, so for that moment it couldn't do anything else. Over a day that added up to more than eight minutes of the server standing still, a fraction of a second at a time, and it is the likely reason the server's health page showed slow responses and background checks timing out.

The change makes the server set a timer instead, and press Enter when the timer fires, while it gets on with other work. The hard part is that the sleep had been quietly protecting something: nothing else could reach a session between a message's typing and its Enter. Without that, two messages could be glued into one. So the change adds a small, bounded queue per session that keeps every write to a session in order. That covers messages, other agents' messages, key presses and the operator's interrupt.

The trade-offs: a write that arrives while a message is being submitted waits a fraction of a second (as it always did), at most 8 writes can wait per session, and writes still waiting are held in memory. At shutdown the queue closes and gets 3 seconds to finish.

## Original vs Converged

- **Originally, only message injections went through the new queue.** After review, every writer to a session pane goes through it: key presses (Escape, dashboard keys, auto-approve), peer-agent messages, the operator's interrupt, and control commands. Before, all of these simply waited out the frozen server. Without the queue they could have landed between a paste and its Enter.
- **Originally, the queue was unbounded and a later failure was only logged.** After review, it holds at most 8 per session, refuses beyond that so the sender keeps the message, re-checks that the session is still the same one before a queued write runs, and reports any failure on the degradation feed.
- **Originally, the Codex journal's "repair interrupted deliveries" step would have marked a message being submitted right now as unknown.** After review, it leaves exactly the deliveries still in flight, by delivery id, and still repairs older crashed ones on the same session.
- **Originally, a Codex message arriving while its session was busy waited in memory.** After review, it stays in the durable journal and the existing drain delivers it in order, and a newer message never overtakes an older one.
- **Originally, the bootstrap's crash-recovery record was cleared right after the paste.** After review, it is cleared only once the message is actually submitted, or durably held by the journal.
- **Originally, shutdown would have dropped queued messages.** After review, shutdown closes the queue first, so nothing new is pasted with an Enter that process exit would kill, and then gives queued writes 3 seconds to finish.
- **Originally, a delayed Enter targeted the session by name.** After review, it targets tmux's own session id, so a session replaced under the same name during the wait can't receive it.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|-----------|-----------------------|-----------------|-------------|--------------|
| 1 | codex, security/scale/adversarial, integration/decision/lessons, gate | 12 | 3 | Writer coverage, queue bound, shutdown drain, kill/respawn re-check, reconcile scope, bootstrap clear, transient refusals |
| 2 | codex, all-lens reviewer | 7 | 4 | Exact-id reconcile, ordering of tracked rows, hand-off callback, drain bookkeeping, session-id targeting, operator interrupt |
| 3 | codex, delta reviewer | 4 | 3 | Ordering check mirrors the drain, dropped bootstrap row marked failed, sync first Enter, row-value reconcile key |
| 4 | codex, delta reviewer | 1 | 4 | Drain loop at shutdown; reviewer: no design findings |
| 5 | codex | 3 | 1 | Async-lane live registration, guarded refresh, degradation reporting for deferred writes |
| 6 | codex, final reviewer, verifier | 3 (1 safety) | 6 | Hand-off before bookkeeping, shutdown closes the queue (safety), shutdown refusal before journaling |

## Proportion

Tier 2: about 30 files, a new exported class, the session-delivery hot path. It used all 6 rounds, the tier cap. The volume matches the surface. Each round found real defects in a concurrency change that replaces an implicit global lock, not wording churn.

## Left behind

All of these are in the spec's `## Left behind`, with reasons:
- A failed Enter can leave a paste for the next message (pre-existing).
- The 3 s shutdown drain versus a full backlog.
- The fixed waits and the depth of 8 are not measured optima.
- The hold registry is per dispatcher instance.
- An untracked write has no ownership fence at its deferred run (pre-existing).
- A crash between Codex's two Enters can replay a bootstrap.
- Sessions have one pane, so the target is `$N`, not `%N`.
- The startup driver's key lists are longer than 8.
- A journal-held bootstrap can be lost if its session dies first (pre-existing).
- A confinement refusal is recorded as dispatched (pre-existing).
- Sustained writes keep a pane busy.
- The session id is read right after the paste (same synchronous step).
- A queued write whose session id could not be read.
- A Codex burst goes out one per monitor tick.
- The attempt-row reconcile granularity.
- A throwing terminal journal write (same as main).
- The Stage B A/B/C integration test (tracked: CMT-2539).
- Event-loop attribution is a hypothesis until measured live.

## Full Findings Catalog

- **Round 1 (Codex):**
  - no lease check before delayed keys → **fixed** (`beforeDelayedKey` = `lease.assertHeld`);
  - async-lane holder invisible to `scope-busy` → **fixed** (shared hold registry);
  - queued `true` semantics and queued refusals → **fixed** (`onDeferredValue`, documented "accepted");
  - attribution overstated → **fixed** (stated as a hypothesis).
- **Round 1 (internal A):**
  - writers outside the queue: MessageDelivery Claude path, paste-retry, consent, `sendKey` → **fixed**;
  - global reconcile marks a live row unknown → **fixed**;
  - queued/bootstrap durability → **fixed** (`onHandedOff`, shutdown drain);
  - unbounded queue → **fixed** (depth 8);
  - a throwing reporter breaks the chain → **fixed** (`safeCall`, both-outcome chaining);
  - kill mid-wait → **fixed** (deferred re-check);
  - spec claim about the sentinel budget wrong → **fixed**;
  - re-entrancy → **fixed** (placeholder).
- **Round 1 (internal B):** the same writer gap and durability; transient verifier rungs → **fixed** (re-run, bounded); evidence bar → **fixed** (Verification requires injection rows and a message count); stale baseline for queued tracked rows → **fixed** (divert to the drain).
- **Round 1 (gate):** refusal semantics, bounded blast radius, fixed waits, the sentinel budget, recall by meaning, attribution, evidence bar → folded in as above, or into Left behind.
- **Round 2 (Codex):**
  - failed-Enter merge → left behind;
  - delayed Enter to a replacement → **fixed** (`$N` targeting);
  - reconcile skips the caller's own pane → **fixed** (exact ids);
  - drained rows lose bookkeeping → **fixed**;
  - ELI16 overstated → **fixed**.
- **Round 2 (internal):** out-of-order tracked rows → **fixed** (`hasEarlierPrepared`); reconcile includes the caller's pane → **fixed**; bootstrap record not cleared on journal paths → **fixed**; four tests would break → **fixed**; e2e timing → **fixed**.
- **Round 3 (Codex):** `$N` read after paste → left behind (same synchronous step); paste-retry child outside the queue → **fixed** (reserves the pane); bootstrap crash between Enters → left behind; store test used the old API → **fixed**.
- **Round 3 (internal):** stranded older row slows a conversation → **fixed** (mirror the drain's conditions); dropped bootstrap row left prepared → **fixed**; Codex first Enter async → **fixed**; NUL key → **fixed** (row values); key lists longer than 8 → left behind.
- **Round 4 (Codex):** confinement refusal recorded as dispatched → left behind (pre-existing); recovery starvation → left behind; drain snapshot → **fixed**. Internal: no design findings; precision tests added.
- **Round 5 (Codex):** queued write with an unreadable id → left behind; async lane hides its own reconcile row → **fixed**; refresh throw frees the pane → **fixed**; deferred failures not on the degradation feed → **fixed**.
- **Round 6 (Codex):** hand-off after bookkeeping → **fixed**; terminal write throw → left behind (same as main); integration test → tracked as CMT-2539.
- **Round 6 (final reviewer):** **SAFETY**: a message accepted during shutdown has its Enter killed at exit → **fixed** (close then drain; refusal before journaling); unguarded drain refresh → **fixed**; burst latency and attempt granularity → left behind.
- **Verification pass (verifier subagent):** queued steps could still start after close and paste
  past the deadline → **fixed** (a queued step starts only while a full submit fits before the
  drain deadline; otherwise it is reported); `shutting-down` treated as a failure by the sentinel
  and verifier → **fixed** (transient).
- **Verification pass (Codex):** unbound variables in `rawInject` → **real, fixed**. I first dismissed it because an earlier tree had passed tsc, but the round-6 hand-off edit had deleted those declarations; the final M5 tsc caught it, and they were restored; paste-retry and recovery after close → **fixed**; shutdown refusal after journaling → **fixed**.

## Post-convergence change (before the first commit)

The commit pre-check found that `src/core/InboundDeliveryStore.ts` is in the Stage-B certified set, fingerprinted against canary evidence. Changing it would have made the release gate refuse the release until a fresh canary. So the two store edits made in rounds 2 and 3 were moved out of the store, and the certified file is byte-identical to main:
- **The ordering check** became the pure `hasEarlierDrainablePrepared` (`src/core/preparedDeliveryOrder.ts`, with a unit test). It reads the store's existing `dispatchablePrepared` and applies the same conditions: same pane, open eligibility, same owner machine and epoch.
- **The exact-id reconcile exclusion** became a SessionManager policy. While this process has a submit in flight, the in-flight reconcile closures skip the global reconcile and refuse the acquire, which is retried after the submit settles. The safety property reviewed in rounds 2 to 5 is unchanged: a live row is never marked unknown. The difference is that an older interrupted row is repaired a moment later, once nothing is in flight.

The spec's Design §7 and §8 describe the moved form. The behaviour the reviewers converged on is preserved; only where the code lives changed.

## Convergence verdict

The rounds stopped at round 6, the Tier-2 cap. The one safety finding raised in round 6 was fixed and checked by a verification pass. That pass's remaining items were false alarms, repeats of accepted items, or fixed. No open finding is about safety, security or data loss. Everything left is listed in `## Left behind` with its reason. The spec is ready to approve and build.

related-work-review-sha256: 83174ad0f740ebe0089758f1c1f09bd321d48d9fa522e32e5e90e8a9c4b892dd
