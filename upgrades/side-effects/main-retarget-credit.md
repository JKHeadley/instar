# Side-Effects Review — Equal-tree credit for a main check retargeted at start

**Version / slug:** `main-retarget-credit`
**Date:** `2026-12-11` (review-notes pass 22:57 PT; fix pass 3 23:30 PT; fix pass 4 23:41 PT; pass 5 on 12 Dec 00:25 PT: records refresh and restack onto ed8f7809, no source or test change; pass 6 on 12 Dec 02:45 PT: retarget onto ce8ef4f9 (#4610) by a clean three-way apply, changed source and test lines identical to pass 5, Seen before added; fix pass 7 on 12 Dec 03:38 PT: after Mini run-660 and run-666 red on three existing unit tests, the proof helper is called and awaited only for an eligible retarget, source only, two lines; records pass 8 on 12 Dec 03:43 PT: reviewer concur on be6136a1 recorded, no source or test change)
**Author:** `Echo (Increasing Throughput builder)`
**Second-pass reviewer:** `Echo (echo-increasing-throughput), concur 12 Dec 2026 00:21 PT (source review, no tests run)`
**Change class:** correction — corrects: observed: #4603 log 2026-12-11, a queued main check retargeted at start to a fresh landing ran a full main run without trying equal-tree credit (refreshMainThenStart → applyQueuedMainTarget never calls maybeCreditEqualTreeMain) — surface: Local Verify queued main start and peer main dispatch

## Summary of the change

`LocalVerifyService` gains `creditRetargetedMainBeforeStart(entry, fresh)` and `retargetCreditEligible(entry, fresh)`. Both the local start (`refreshMainThenStart`) and the peer dispatch of a main entry call it after the protected main read and before `applyQueuedMainTarget`. An eligible retarget (ordinary queued main entry, head differs from the fresh read, not an explicit rerun, not a pinned red-main second strike, no independent baseline due, service not peer-only, main healthy, commit info reader present) gets one try of the existing `maybeCreditEqualTreeMain`, bounded by `RETARGET_CREDIT_LIMITS.proofMs` (30 s). Credited: the entry is dropped and the observation marked handled. Declined or timed out: the run starts on the fresh head as before. Head, lease or entry moved during the proof: nothing starts on the old target; the caller re-pumps and the next start re-reads main. `enqueueMain` marks an entry that must run in full `explicitRerun` (in memory only): every `'rerun'`, and the two deliberate full checks queued as `'head-changed'` (`onSharedFailure`, `maybeEnqueueLocalCorroboration`), which now pass `mustRun = true`. The mark is carried when a request is merged into the pending entry and when a newer head replaces a marked entry.

**Harm prevented:** a full main-check run (tens of minutes of the only suite slot) spent on a landing whose exact tree already passed.

## Decision-point inventory

- Queued main start, local — modify — try existing exact-tree credit once before retargeting.
- Queued main dispatch to a peer — modify — same try before the head is fixed in the marker.
- Explicit rerun queue entries — add marker — never credited on retarget.
- Deliberate full checks queued as `head-changed` (shared failure, local corroboration) — add marker — before fix pass 4 they carried no marker, so an eligible landing could credit them away; the shared-failure counts reset on a new head, so that check came back only after two more changes failed the same file (Fable review, finding 2).
- Must-run intent across the queue — add carry — a must-run request merged into the pending entry marks it (a rerun for any head, a deliberate check for the pending head); a newer head that replaces a marked entry inherits the mark (Fable review, findings 3 and 4).
- Equal-tree credit rules — preserve — `maybeCreditEqualTreeMain` keeps every rule (tree, verifier, policy, node, complete green gating lanes, retry history, baseline, lease and head rechecks). It gains an optional `owner` predicate, passed only by the retarget path, read after its last await and inside the synchronous health-commit guard.
- Late proof after the caller gave up — add check — a proof whose caller timed out, or whose queue entry was replaced or moved during an inner read, declines `retarget-proof-not-owned` and never commits health (Throughput hold on 43784dc4).
- Eligibility that changes during the proof — add check — `enqueueMain(…, 'rerun')` can mark the same queued entry an explicit rerun while the proof awaits, and a baseline can come due. Live eligibility (not an explicit rerun, not a pinned second strike, no baseline due other than the cap this landing's own credit may reach) is part of the ownership check at the proof commit, and is read again before the entry is dropped, because a shared proof of the same head never reads the ownership check. Either way the entry runs in full (`main-retarget-credit-missed`, reason `not-eligible-after-proof`) (Throughput review 33518d21).
- Shared credit that answers after the head or lease moved — reorder check — the `stillCurrent()` guard (same queued entry and head, not peer-reserved, observed head still the landing, same lease epoch and holder) now runs first after the bounded proof returns, before any queue or observation change. A shared credit committed by another caller can answer true after the observed main moved or this coordinator lost its lease; the retarget then drops nothing, marks nothing handled, and returns `stale` (`main-retarget-credit-missed`, reason `moved-during-proof`). The landing itself stays green: that credit was committed under its own caller's guards (Throughput hold 00088ea9).

## 1. Over-block

A failed, slow or interrupted proof falls back to the full run exactly as before; the worst case is up to 30 s of delay before a main start that would have happened anyway, only when an eligible retarget's proof hangs. The must-run mark costs credit in three cases, all of which ran in full before this car: a shared-failure or corroboration check, a pending entry that absorbed a rerun for another head, and a newer landing that replaced a marked entry. Each costs at most one full main run per mark, and the mark ends with the entry.

## 2. Under-block

The proof is the same one the head-observation path already uses. A due independent baseline, explicit reruns and pinned second strikes are excluded before any proof, so they always run in full. After every await the helper rechecks that the entry is still queued with the same head, not reserved, that the observed head is still the landing, and that the lease holds with the same epoch and holder. Eligibility is rechecked at the proof commit and before the entry is dropped, so an entry marked an explicit rerun, or a baseline that came due, during the proof still runs in full. The credit cap alone is not rechecked there: while the entry is current only this landing can be credited, and its own credit may reach the cap. The drop itself now happens only after the caller re-proves it still holds the entry, the head and the lease, so a shared credit that answers late cannot remove a queued check that a newer head or a new coordinator still needs. Checks queued on suspicion of main (shared failure, corroboration) are excluded by the same marker as reruns.

## 3. Level-of-abstraction fit

Both retarget paths and the credit function already live in `LocalVerifyService`; the change wires the existing function into the existing retarget step. No new route, file or authority.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No new authority — the deterministic credit gate is reused unchanged; two new audit events (`main-retarget-credited`, `main-retarget-credit-missed`) are observability only.

## 5. Interactions

- **Head observation:** the helper records the fresh head with `noteMainHead(fresh, false)` (as the retarget already did) so the proof's head checks pass; on credit it marks the head handled, so the debounced observation does not queue it again.
- **Concurrent proof:** a proof already running for the same head from the observation path is shared through `equalTreeMainCreditPending`.
- **Start overlap:** `starting` (local) and `dispatching` (peer) stay set through the proof, so no other start or dispatch takes the entry meanwhile.
- **Timeout:** if the 30 s bound wins, the run starts. The proof keeps running in the background but no longer owns the start: its ownership check (timed out, past the deadline, entry gone or moved) is read after its last await and again in the synchronous health-commit guard, so it declines `retarget-proof-not-owned` and writes nothing. Only the full run records a result.
- **Queue replacement during the proof:** a newer queued main replacing the entry while an inner read is pending ends ownership the same way; the replacement is left queued, untouched.
- **Shared failure during the proof:** `onSharedFailure` asks for the observed head (the landing) while the entry still holds the old head, so the entry is replaced by a marked one; the proof ends as `stale` and the marked entry runs in full.
- **Corroboration:** it never fires while a main entry is queued, running or starting, so it only ever creates a new marked entry.
- **Marked entry replaced by a landing:** `noteMainHead` → `enqueueMain(newer, 'head-changed')` replaces a marked entry with a marked one, so a rerun cannot be lost by a landing that arrives before it starts.
- **Ordinary start timing (fix pass 7):** the proof helper is called and awaited only when `retargetCreditEligible` holds, at the local start and at the peer dispatch. Before this pass the helper was awaited on every main start, so a start that could never be credited (same head as the fresh read, a must-run entry, a due baseline, no commit info reader) began one turn later than before #4603. Nothing was skipped: the full run still started, one turn late. Three existing tests that pin the start-time read and look for the run directly after `settle()` saw no run yet (`rejects a repeat retry on a main run…`, `clears retry history only after a clean full local main…`, `restores a durable non-repeating retry set across a same-holder restart`). With the guard, an ineligible start takes exactly the steps it took before this car, with no added yield between the protected read and the start. The helper keeps its own eligibility check, so an eligible retarget is unchanged.
- **Rerun or baseline during the proof:** a rerun asked for the pending head upgrades the same entry in place; it and a baseline that came due end ownership at the commit, and a shared proof that credits the landing anyway leaves the entry queued, so the full run starts on the landing.

## 6. External surfaces

Two new audit rows in the local-verify log. The in-memory `explicitRerun` field appears in the queue snapshot for must-run entries (reruns, shared-failure and corroboration checks, and entries that inherited the mark). No persisted-state change: a persisted main entry is always peer-reserved and never retargeted.

## 7. Multi-machine posture

Only the lease holder credits (unchanged). A peer-only service never tries. The peer dispatch path tries before a marker exists, so a credited landing is never sent.

## 8. Rollback cost

Revert the commit. No state migration; the audit rows simply stop.

## ELI16

The verifier keeps one "check all of main" job waiting in line. When its turn comes, it looks at main again and switches to the newest change. Sometimes that newest change was already tested in full, exactly as it landed, a few minutes earlier. The verifier already knew how to say "this exact code already passed, mark it green" when it noticed a new change the normal way, but the switch-at-start path forgot to ask. Now it asks once, for at most 30 seconds. If the answer is yes, it skips a long duplicate run. If the answer is no, slow, or main moves while it asks, it runs the full check just as before. Runs the verifier asked for on purpose, and a due fresh baseline, are never skipped. If the 30 seconds run out, or the waiting check is replaced while it asks, a late "yes" is thrown away rather than marking anything green. If someone asks for a deliberate rerun, or a fresh baseline comes due, while it is asking, the full check still runs. A check the verifier queued because main looks broken, or because only other machines have checked main for a long time, always runs in full too, and it keeps that "must run" label even if a newer change takes its place in line. And if main moves again, or another machine takes over as coordinator, while it is asking, it leaves the waiting check alone and looks at main again.

## Conclusion

Closes a gap where an exact-tree proof existed but one retarget path never consulted it, without changing any proof rule.

## Seen before

Searched: Git history for retargeted main verification and equal-tree squash credit, plus the December 11 #4603 verification log.
Found: 2026-11-16, #3256 retargeted a pending main check to the head observed at start. 2026-12-11, #4567 let a Studio-run exact-tree green authorize a landing.
Differs: Tries the existing exact-tree proof at the start boundary, preserves mandatory checks, and revalidates the head, lease and queue entry before consuming a credit.

## Second-pass review

**Reviewer:** Increasing Throughput (non-author source read), 12 Dec 2026 03:42 PT, CONCUR on be6136a1: the two eligible-call guards skip the credit call and its await when ineligible, preserving ordinary path timing. Static read; no tests run.

Earlier pass, kept for the record: Echo (echo-increasing-throughput), 12 Dec 2026 00:21 PT: CONCUR by source review on tree 4011dade for hold 00088ea9 and preservation of must-run intent. After the proof await, stillCurrent checks queue identity, head, remote reservation and lease before any credited-path mutation. The run marker survives coalescing and replacement, and live eligibility is rechecked by the proof and before removing the entry. This is the M5 pass-4 tree on base 1a0e8b63. Records refresh, retarget to the agreed base, and the Mini screen still apply. I did not run tests in this read.
