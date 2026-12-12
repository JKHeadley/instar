# Side-Effects Review — Keep a proved main credit across a compatible restart

**Version / slug:** `local-verify-restart-credit`
**Date:** `2026-12-12`
**Author:** `Echo`
**Second-pass reviewer:** Small Failures (non-author), 12 Dec 2026 03:23 PT, CONCUR on fa97db37 (delta from b5c678e6). Checked receipt creation, voiding/coverage and recheck after awaits. On delete failure in-memory evidence is disabled and saveTrust is retried. Static read.
**Change class:** correction — corrects: observed: a main head that had already received equal-tree credit was refused and queued for a full check after each of four service restarts (#4585, head 9aef491e, December 11) — surface: Local Verify startup baseline scheduling

## Summary of the change

When Local Verify credits a landed main head from exact evidence, it now writes a small receipt into its existing peer-trust state. After a restart or a same-holder lease acquisition, the startup observation of that same head checks the receipt against live evidence and, when every check passes, keeps the credit instead of queueing a full check of the head. The receipt stores no baseline time. The baseline is read again from the evidence: the finish time of the full local main a signed-import credit rested on, or the finish time of the local run of the exact tree. The credit count is restored as recorded. Any failed check queues the same full local check as before.

Files: `src/localVerify/peerTrust.ts` (receipt type and shape check), `src/localVerify/LocalVerifyService.ts` (write at credit, proof at startup, deletion on invalidation), `tests/unit/localVerify/LocalVerifyService.test.ts`, the squash-credit spec and its plain-language companion.

## Decision-point inventory

- Startup observation of the last-green head — modify — a head credited rather than run may keep its credit when its receipt is proved again; otherwise the existing full check is queued.
- Equal-tree credit commit — modify — a clean credit under a recorded lease holding also writes the receipt; a retried credit or one whose baseline cannot be read back from the anchor writes none and removes any older one.
- Repeat-retry refusal, failed retry-history write, first holding creation, holding reset — modify — each deletes the receipt together with the full-evidence mark.
- Equal-tree credit commit with a deliberate full check of the same head queued, starting or running — modify — the credit stands, no receipt is written.
- Queueing a main check (`enqueueMain`) — modify — when the entry that covers the request is must-run and its head is the credited head, the receipt is deleted: on the request itself, when a rerun for an older head is covered by the pending head, and when a must-run mark is carried to a replacement entry.
- Restart proof, last check after its GitHub reads — modify — a receipt deleted meanwhile by a must-run check that already covers the head ends the proof with reason `must-run-check-owed` and queues no second run; any other deletion keeps the existing `state-changed-during-proof` refusal and its rerun.
- Failed receipt deletion — modify — handed to the existing retry-history persistence failure path (`failEqualTreeRetryHistoryPersistence`), which clears the baseline, the budget, the full-evidence mark and the receipt in memory and queues a full check. No new guard or file.
- Credit budget, 24-hour baseline bound, 2.5-hour receipt bound, second clock, corroboration trigger — preserve — unchanged.

## 1. Over-block

A receipt is refused, and a full check runs, in cases where the credit was in fact sound: the full-evidence anchor is older than 2.5 hours, the service restarted twice without a tick in between (the lease epoch then jumps by two), the credit's evidence had a retried file, GitHub could not be read during the proof, or the journal no longer retains the evidence record. Each costs one full main check, which is what every restart costs today.

The must-run guard adds one more: after a deliberate full check of the credited head was asked for, a restart before that check finishes runs the head in full, even if the suspicion was unfounded. A failed deletion write also drops the baseline for the running process, so the next landings get full checks until one completes.

## 2. Under-block

The receipt is a plain local file with no signature. A writer with access to the state directory could already edit the anchor or the journal; this change adds no stronger defence and no weaker one. The shape check and the comparison with the journal record, the signed-import proof, the anchor, the lease holding and GitHub bound what an edited receipt can do: it cannot name a baseline time, it cannot lower a signed-import credit count below one, and it cannot point at evidence that is not retained and complete. It could lower a count from, say, four to one, which would allow up to three extra credits before the next full check.

The restored baseline for a signed-import credit is the anchor's finish time, which can be older than the baseline the credit used in the first process (for example when a fresh parent green or a local-run credit set a later baseline). That is the conservative direction: the 24-hour point arrives sooner, never later.

The must-run guard closes a window the receipt had opened: a local queued main check is not saved across a restart, and before this change the restart itself queued a full check of a credited head. With a receipt and no guard, a deliberate full check (rerun, shared-failure check, corroboration) owed for the credited head was lost at a restart.

**Named residual: stale receipt after repeated write failure.** When the deletion cannot be written to disk, the running process stops trusting the receipt in memory and tries the write again. If the write keeps failing and the service restarts before the owed full check has run, the old receipt is still in the file. A restart that then finds the file readable and every other check passing would restore the credit, and the owed full check of that head would not run. Closing that needs a second durable marker, which was ruled out here (no parallel authority); the write failure is audited as `peer-trust-write-failed`.

This change does not touch the second clock. In the #4585 sequence the local corroboration trigger had fired at 11:06, one second after the credit, because main had gone 2 hours 8 minutes without a local check. With this change each of those four restarts would have kept the credit, and the corroboration run would still have been queued again after each restart. The full run that finished at 12:21 was owed by that clock and is not removed by this change.

## 3. Level-of-abstraction fit

The credit, the startup receipt check, the lease holding and the baseline already meet in `LocalVerifyService`, and the peer-trust state already holds the anchor those checks use and is already dropped as a whole when the holding breaks. The receipt lives there so that one write keeps the anchor and the receipt consistent and a broken holding removes both. No new file, route or setting.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — the decision is the existing deterministic evidence gate for main checks, with exact equality checks on identifiers and bounded age checks. It adds no judgment over free text and no new blocking authority; a failed proof falls back to the existing full check.

## 4b. Judgment-point check (Judgment Within Floors standard)

No competing signals are weighed. Every condition is an exact comparison or an existing numeric bound, and the only two outcomes are "keep the proved credit" and "run the full check".

## 5. Interactions

- **Startup receipt (#4598):** tried first and unchanged. The credit receipt is read only when the head has no matching full-run receipt. The cleanliness rule for the saved main was moved into one helper used by both paths, with the same conditions.
- **Retry history (#4602):** unchanged. A credit with a retried file writes no receipt, so the retry-history rules are not involved in a restored credit. The signed-import baseline uses the same clean-or-known-history rule for the anchor as #4598.
- **Budget:** boot and lease acquisition still reset the budget first. A successful proof then sets the baseline time and the count from evidence and the receipt. The count is set, not added to, so repeated restarts cannot count the head twice. A head credited at the cap restarts at the cap, and the next landing gets a full check.
- **Proof window:** the proof reads GitHub twice. Until it settles the baseline reads as missing, so a repeated observation of the same head is kept from queueing the run the proof may make unnecessary. A changed head, a stop or a lease change during the proof leaves scheduling to the newer observation.
- **Must-run checks (retry-narrowing):** the parent tree keeps a must-run entry when the parent-green sweep would have removed it. That entry now also keeps the receipt from being written, and a must-run request made later deletes it. A proof refused at startup queues its check as a rerun, which deletes the receipt it refused.
- **Second clock and corroboration:** unchanged in timing; a corroboration run queued for the credited head is a must-run check and so deletes the receipt.
- **Shadowing:** the existing startup gates (foreign holder, unhealthy main, changed installed verifier, unknown lease epoch) run before the receipt is read and keep their audit reasons.

## 6. External surfaces

`peer-trust.json` gains an optional `mainCredit` object with commit ids, a PR number, an attempt id, a count, a time, and the machine, verifier, policy and Node identifiers already stored for the anchor. No credentials or user content. Three new audit events appear in the Local Verify log: `main-startup-credit-restored`, `main-startup-credit-rejected` with a reason (including `must-run-check-owed`), and `main-credit-receipt-voided`. The existing `equal-tree-retry-history-disabled` event can now carry the reason `main-credit-receipt-delete-failed`. No route, dashboard surface, setting or notification changes. `mainHealth().localBaseline` reports the restored time and count through its existing fields. Older state without the field is valid and behaves as before.

## 7. Multi-machine posture (Cross-Machine Coherence)

The receipt belongs to one machine and one unbroken lease holding. It is stored in the machine-local peer-trust state, which is reset when another machine takes the lease or the epoch jumps. A receipt naming another machine is refused. Peer-only services never read it. No status surface changes.

## 8. Rollback cost

Reverting the commit restores a full check of a credited head after every restart. Older code ignores the extra field. No migration and no state cleanup.

## Conclusion

A restart no longer discards a credit that the saved evidence still proves, and it cannot make the baseline newer or the budget larger. Everything uncertain falls back to the full check. The change was written without running any test, type check or lint on the Studio; the screen list is in the evidence pointers.

## Seen before

Searched: Studio main-credit refusals after restart, Git history for startup receipts and retry history, and the Friday main-head records.
Found: 2026-12-11, #4598 enabled compatible clean local main receipts at startup and #4602 retained retry history. Earlier that day, #4585's credited head was refused again after four restarts.
Differs: Re-proves an already credited landing after a compatible restart and retains the original independent baseline age and credit consumption. A due independent check still runs, and a deliberate full check that is owed removes the receipt.

## Second-pass review

**Reviewer:** Small Failures (non-author), 12 Dec 2026 03:23 PT, CONCUR on fa97db37 (delta from b5c678e6). Checked receipt creation, voiding/coverage and recheck after awaits. On delete failure in-memory evidence is disabled and saveTrust is retried. Static read.

This concur covers the must-run guard. The source and tests of the tree it names are unchanged in the final tree; only this record and its trace were edited afterwards.

Earlier concur, on the change without the must-run guard, kept word for word: Echo (echo-small-failures-big-delays), who did not write this change, 12 Dec 2026 01:19 PT, read tree 91498487 on bbf895b2. Proof: the receipt is shape-checked, then every identity field, an unbroken holding (holdingDecision keep) and the exact retained evidence (signed import by attempt id, or the local run) are compared live; it carries no baseline time, the baseline is read back from the evidence (or the full-evidence anchor) and must be no newer than the credit and inside independentBaselineMs, and credits are restored as recorded, so a restart neither refreshes the baseline, returns budget, nor counts the head twice. Races: after the two GitHub awaits (gh calls carry a 30 s timeout, so the proof window is bounded) it re-checks stillCurrent, protected main, health, verifier, the receipt's creditedAt and the anchor; a broken holding resets trust to empty (resetHoldingState), a repeat retry and a retry-history failure delete the receipt, so any of those during the proof rejects it, and every reject queues a rerun. Suppression: startupCreditProofHead blocks only the head-changed enqueue of that head while the proof runs; the restored baseline keeps its real age, so the independent corroboration run (the #4585 case) still comes due on schedule. Receipts are written only for clean credits (no retried files) with a holding. CONCUR.

Note from the retarget author (echo-fb-thr-restart-rt, not the reviewer), 12 Dec 2026: this change was carried onto the cumulative tree (main-retarget-credit, then retry-narrowing, on ce8ef4f9). The added and removed lines in the two source files, the test file and both specs are identical to the reviewed change. Two conflicts were resolved by keeping both sides: the new startup-proof methods sit above `resetMainCreditBudget`, which keeps the parent's `cause` argument, and the new test suite follows the parent's "stacked start service" suite. Three interactions are new on this tree and are for the reviewer to confirm: a refused proof queues its full check as a must-run entry, so a later retarget cannot credit it away; a credit made on the retarget route or after a parent with a known first retry can now also leave a receipt, under the same write conditions; and a restored credit leaves the "what cleared the baseline" diagnostic naming the restart, which is read only when the baseline is missing.

Second note from a retarget author (echo-fb-thr-restart-rt3, not the reviewer), 12 Dec 2026: the retry-narrowing tree under this change was replaced (it now keeps a must-run full check when the parent-green credit sweep would have removed it), and this change was carried onto the replacement with no conflict. The added and removed lines in the two source files, the test file and both specs are still identical to the reviewed change. One more interaction is new on this tree and is for the reviewer to confirm: a credit made while a must-run full check of the same head is queued still leaves a receipt, and a local queued main check is not saved across a restart. So after a restart in that window the receipt can restore the credit, and the kept must-run check is then not run again; before this change the restart itself queued a full check of that head. The same holds for a must-run check requested after any credit. Not changed here; a two-line guard (no receipt while a must-run check of that head is queued or running, and a must-run request for the credited head deletes the receipt) is written up in the handoff record for the reviewer to rule on.

Third note from a retarget author (echo-fb-thr-final-rt4, not the reviewer), 12 Dec 2026: the retry-narrowing tree under this change gained its reviewer line and a fresh trace and nothing else (its source and tests are unchanged), and this change was carried onto that final tree with no conflict. The added and removed lines in the two source files, the test file and both specs are still identical to the reviewed change. The interaction in the second note is unchanged and still open for the reviewer.

Fourth note from the must-run guard author (echo-fb-thr-mustrun-rt5, not the reviewer), 12 Dec 2026: the guard proposed in the second note is now in the tree, reviewed and extended. Beyond the proposal: the deletion also happens when the must-run mark reaches the credited head through a covered rerun or a replaced entry; an entry between the queue and the run slot counts as owed; a restart proof whose receipt was deleted by a check that already covers the head ends without queueing a second run; a deletion that cannot be written goes to the existing retry-history persistence failure path. The retry-narrowing source and tests are untouched. Written edit-only; nothing was compiled or run.

Parent note (Echo, session echo-fb-thr-chain-rt7, 12 Dec 2026 03:48 PT; written by a records author, not by the reviewer above): this change now sits on the retry-narrowing tree 2de3df52, itself on the main-retarget-credit tree be7df0bc, over ce8ef4f9. Those parents differ from the earlier ones (8cf30ea7 on 9f91444c) in source by two guarded call sites only (the retarget proof is called and awaited only when `retargetCreditEligible` holds), covered by the main-retarget-credit record's own reviewer line. The delta of this change (source, tests, specs, fragment) was applied by a clean three-way apply with no conflict and is line for line the reviewed delta 8cf30ea7 to 7bcf88a9; it adds no call to the retarget proof, so the guard needed no further carry here. The named residual above is unchanged. Not run on the build machine by instruction.

Type-fix note (Echo, session echo-fb-thr-tsfix-rt8, 12 Dec 2026 04:12 PT; written by a fix author, not by the reviewer above): Small Failures (non-author), 12 Dec 2026 04:13 PT, CONCUR on 45970ed8. The captured tree is the same value validated by the existing gate and now retains the narrowed type at receipt creation. Static read. The build machine reported a type error (TS2345) at receipt creation: `info.tree` is optional and its narrowing from the `isValidSha` check is lost inside the async credit closure. The fix binds `const landingTree = info.tree;` at that existing check, validates the binding instead, and writes `landingTree` as the receipt's `tree`. No type assertion, no fallback, no other behavior change, no test change. Written edit-only; nothing was compiled or run on the build machine.

Fixture-fix note (Echo, session echo-fb-thr-fixfix-rt9, 12 Dec 2026 04:41 PT; written by a fix author, not by the reviewer above): Increasing Throughput (non-author), 12 Dec 2026 04:42 PT, CONCUR on fixture delta a1017baa. It preserves the original end time and all assertions, and the copied start is now one real run length before that end. Signed-import fixtures and production code are identical. Static read. The build machine (Mini run-691) reported three new local-run restart tests failing before any credit was made: in `creditThenStop` the retained local run copied the fixture record's `startedAt` (6 Dec 06:20:30Z) and replaced only `finishedAt` (21 Oct 11:50Z, or 20 Oct 12:10Z), so record validation refused it (`finishedAt<startedAt`) and `retainedLocalRun` found nothing. The fixture now sets `startedAt` to `localFinishedAt` minus the fixture record's own run length, so each case keeps a valid record that ends where the case says. Test file only; the signed-import fixture, production code, specs and fragment are unchanged. The baseline age reads `finishedAt` only, so the cases still test the same bounds. Written edit-only; nothing was compiled or run on the build machine.

Two startup reads explicitly identify their existing fail-closed fallback: missing commit information or an unreadable protected main rejects the receipt, records the reason and queues a full check when the observation still owns scheduling. These annotations do not change execution or the tests.

## Evidence pointers

- Incident: `.instar/logs/local-verify.jsonl`, 2026-12-11T19:06:33Z credit of 9aef491e, then `main-equal-tree-credit-declined` at 19:22:56Z, 19:39:40Z, 19:42:21Z and 19:49:10Z, each two to five seconds after a `lease-acquired` line with the next epoch (23932 to 23935), and the full `main-record` at 20:21:04Z.
- Screen test files: `tests/unit/localVerify/LocalVerifyService.test.ts`, `tests/unit/localVerify/peerWorksThroughRestart.test.ts`, `tests/unit/localVerify/peerVerifier.test.ts`.
- Must-run guard tests: suite "a credited main head across restarts", nested suite "a must-run check of the credited head" in `tests/unit/localVerify/LocalVerifyService.test.ts`.
