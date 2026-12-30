# Side-Effects Review — Group: A failed background check keeps its next round, and browser tests skip a needless download

**Version / slug:** `group-checks-go-on-tests-fetch-less`

**Change class:** correction — corrects: observed: an error in a scheduled task could escape its caller and stop later checks; an installed update could wait for a restart without end, and a report could stay in the outbox after a failed read; and fresh Chrome profiles of the tests fetched a model that no test needs, while the test shared the same line — surface: scheduled tasks of the server, and browser tests on test machines

1. **Harm, one per member:** (1) An error in a scheduled task could stop the later checks. An installed update could wait for its restart without end, and a report could stay in the outbox after a failed read. (2) A new Chrome profile could fetch a model during browser tests. The download competed with the test for the network.
2. **Smallest change:** (1) Eleven timers catch a thrown error or a rejected promise, note the first one and count the rest, and set the next round where a failure could lose it. LIVE: on with the installation. (2) The shared start of the test browser switches off traffic in the background and that one download, and the local verifier knows the new sum of this helper. LIVE: with the installation.
3. **Left out:** (1) Other timers stay as they are. There is no general list for repeats and no promise of exactly one delivery across a crash. (2) Chrome started outside the tests keeps its normal settings. The switches do not stop all traffic.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A failed background check keeps its next round | group-checks-go-on-tests-fetch-less.md | upgrades/side-effects/checks-go-on-tests-fetch-less.eli16.md |
| Browser tests skip a download that Chrome starts by itself | group-checks-go-on-tests-fetch-less.md | upgrades/side-effects/checks-go-on-tests-fetch-less.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each keeps work running that a small fault or a needless download could stop or slow, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the timers a revert does. For the test browser a revert does.

## Side-effects questions

1. **Over-block:** Reports with the same error apart from its digits share one count, so the log can hide a difference between two numbers. Some test profiles no longer load pages ahead; a test that needs that would need a setup of its own. Until the installed verifier knows the new sum, runs on two machines together are refused and a run on one machine goes on.
2. **Under-block:** The process keeps up to 200 groups of errors; after a restart a known one is noted anew. A version of Chrome may ignore a switch and still fetch the model.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** For the timers no permission changes. For the test browser no permission changes; the password store of the system is not touched. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The task itself still decides whether it sends, asks for a restart or takes a round as healthy; the helper only watches. Chrome takes the last list of features it gets, so the helper keeps the entries for passkeys in it.
6. **External surfaces:** The log of the server names the timer and the cleaned error on one line; nobody gets a new notice; Only the profiles of the tests get these switches.
7. **Multi-machine posture:** Counts and receipts in memory belong to one computer; the mail task looks at the lease before it sends. Each test machine sets the switches for itself.
8. **Rollback cost:** revert the commit, or one member's files. Revert and restart; saved receipts and lines in the log stay. Chrome fetches as before; no stored data changes.

## Framework generality

The timers belong to the server, whatever engine runs a conversation. Every engine uses the same test browser.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The timers: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 0 of 13 cases of the test file pass and exactly thirteen fail. With the repair, joined with main, on the MacBook Pro on 29 December 2026: all 30476 cases of the 613 named files pass (29163 unit, 897 integration, 416 end to end), 4 more are switched off in main itself, before this change.
- The test browser: without the repair but with the new test, joined with main, on the Mac mini on 29 December 2026: 3 of 4 cases of the test file pass and exactly one fails. With the repair, joined with main, on the Mac mini and the MacBook Pro on 29 December 2026: all 9045 cases of the 307 named files pass (8487 unit, 371 integration, 187 end to end), 5 more are switched off in main itself, before this change.

## 6b. Operator-surface quality

No page changes for the timers. No page changes for the test browser.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The timers keep their rounds; the mail task stops after a day of errors in a row. The test browser adds no loop or timer.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** Each timer had its own way with an error, or none; now eleven share one. The start of the test browser already had switches; now it has two more.

## Constitution check

Checked for each change by 29 December 2026 (one check for the timers; one check for the test browser), every run completed; every point is answered in the member's record: One completed check for the timers on 29 December 2026 against 113 standards with six questions, each answered in its record, One completed check for the test browser on 29 December 2026 against 113 standards with one point, answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A failed background check keeps its next round

- **Harm:** An error in a scheduled task could escape its caller and stop later checks. An installed update could wait indefinitely for a restart. A report could remain in the outbox after a failed read.
- **Smallest change:** Catch a thrown error or rejected promise at eleven timer callbacks. Record the first failure and count repetitions. Restore the next check where a failure could lose it.
- **Left out on purpose:** Other timers keep their existing behavior. There is no general retry queue or guarantee of exactly one delivery across a crash.

### Summary of the change

Catch a thrown error or rejected promise at eleven timer callbacks. Record the first failure and count repetitions. Restore the next check where a failure could lose it.

### Decision-point inventory

- The helper observes failure. The original task still decides whether it may send a report, request a restart or accept a healthy interval.
- The process retains up to 200 error groups. Eviction or restart can make a familiar error appear again. A broken log stream may lose the line. A failed memory sample restarts the healthy interval.

### 1. Over-block

Reports with the same error apart from digits share a counter. The log can hide a distinction between two numeric errors. The first occurrence and counts of ten, a hundred and later powers of ten remain visible.

### 2. Under-block

The process retains up to 200 error groups. Eviction or restart can make a familiar error appear again. A broken log stream may lose the line. A failed memory sample restarts the healthy interval.

### 3. Level-of-abstraction fit

Simplest sound route: Catch a thrown error or rejected promise at eleven timer callbacks. Record the first failure and count repetitions. Restore the next check where a failure could lose it.

### Framework generality

The helper handles synchronous errors and rejected promises in server timers regardless of the program running a conversation.

### 4. Signal and authority

The helper observes failure. The original task still decides whether it may send a report, request a restart or accept a healthy interval. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Counters and delivery receipts in memory are local to the process. The mail task checks the lease before delivery. A crash or lease transfer after acceptance but before durable storage can still result in a second copy.

### 6. External surfaces

The server log shows the timer name and a scrubbed error on one line. Existing report destinations stay the same. No new alert goes to a person.

### 7. Multi-machine posture

Counters and delivery receipts in memory are local to the process. The mail task checks the lease before delivery. A crash or lease transfer after acceptance but before durable storage can still result in a second copy.

### 8. Rollback cost

Revert the change and restart the server. Saved receipts and existing log entries remain. Local counters and unsaved delivery receipts disappear on restart.

### Conclusion

Other timers keep their existing behavior. There is no general retry queue or guarantee of exactly one delivery across a crash. Tests induce failures in scheduled work and check the following round, including a restart after a failed save and completion of an accepted report without resending it.

### Class-Closure Declaration

`unbounded-self-action`: closure guard. The breaker stops the mail timer after one day of consecutive exceptions. The test in tests/unit/runTimer.test.ts checks the last attempt, the following idle interval and resumption. A successful read can end the exception chain. Ordinary delivery uses the time on the row.

### Evidence pointers

tests/unit/runTimer.test.ts. Tests induce failures in scheduled work and check the following round, including a restart after a failed save and completion of an accepted report without resending it.

### Seen before

A failed save could leave a restart marked as requested before the request was published. A failed memory sample could break the chain of checks.

### Constitution check

On 29 December 2026 at 04:32 Pacific, one completed run checked 113 standards and raised six questions.

The durable outbox still records the need to deliver before sending. This change remembers acceptance while the process is alive. A provider that offers no durable way to recognize an earlier send cannot guarantee exactly one copy across a crash. The existing fallback policy favors delivery when the two guarantees conflict.

The limit of 200 groups bounds memory used for error summaries. It is an engineering choice. Eviction can cause an extra log entry. Counts at powers of ten keep log growth slow during a sustained failure. These summaries make no decision about whether the work should continue. They can hide a recurrence after recovery.

The review found a retry that could continue indefinitely on a failed outbox read. The revised callback carries the first failure time and applies the existing one-day breaker even without a readable row. The test covers the entire day, checks that the next timer is absent and then resumes. An independent reader checked the new condition. The restart path reuses the existing restart policy and keeps one outstanding retry. Shutdown stops the mail timers.

A single handler for unhandled rejections cannot tell which timer needs to resume. Wrapping each of the eleven known callbacks preserves its local recovery action without adding another scheduler.

### Second-pass review

**Reviewer:** Claude Builder Two

**Verdict:** PASS on the code.

The reviewed lines carry to this base unchanged. The checks include a failed restart request, a missing receipt after delivery, a retry during shutdown and a failed memory sample. There remains a window between acceptance and durable storage in which a crash or transfer to another computer can lead to a second copy.

The reader also reviewed the exception breaker in revision five and checked each caller. A sequence of failed reads ends after the attempt at the one-day boundary. The row remains available when processing resumes. An intervening successful read can start a new chain of exceptions later. The ordinary delivery path still uses the original time on the row.

Claude Builder Two checked revision 6 against the previous pair. The new updater prompt leaves the restart fields separate. The timer also catches a failure while asking about an update.

The package includes the changed test, the automatic selection and all 237 tests that directly reference the changed modules by path. The combined run covers the remaining files by name. Together the lists retain all 513 original files, including all 299 local verification checks, and add 101 files selected by the package tools. The two tests in tests/integration/localVerify-launchdSpawn.test.ts require actual execution on macOS.

The two launchd cases both passed on macOS in run 909bb225. The 613 files counted in the results exclude one file on the combined list. tests/e2e/desktop-helper-retention-lifecycle.test.ts: 3 cases left out on every machine by their own switch, because they can open a permission dialog; this change does not touch the desktop helper.

Tier 1. Runtime file: src/core/runTimer.ts, src/core/AutoDispatcher.ts, src/core/AutoUpdater.ts, src/core/OrgPackUpdater.ts, src/email/EmailService.ts, src/localVerify/LocalVerifyService.ts, src/monitoring/CommitmentTracker.ts, src/monitoring/GoalRealignment.ts and src/monitoring/SessionWatchdog.ts. Test file: tests/unit/runTimer.test.ts.

- **Harm removed.** An error in a scheduled task could escape its caller and stop later checks. An installed update could wait indefinitely for a restart. A report could remain in the outbox after a failed read.
- **Smallest change.** Catch a thrown error or rejected promise at eleven timer callbacks. Record the first failure and count repetitions. Restore the next check where a failure could lose it.
- **Left out on purpose.** Other timers keep their existing behavior. There is no general retry queue or guarantee of exactly one delivery across a crash.
- **Over-block and under-block.** Reports with the same error apart from digits share a counter. The log can hide a distinction between two numeric errors. The first occurrence and counts of ten, a hundred and later powers of ten remain visible.
- **Failure.** The process retains up to 200 error groups. Eviction or restart can make a familiar error appear again. A broken log stream may lose the line. A failed memory sample restarts the healthy interval.
- **Does the server wait?** Timer callbacks start work without waiting on the main request path. Failure reporting scrubs a bounded message and writes one line when due. A failed mail callback schedules a later attempt instead of spinning.
- **Layer and authority.** The helper observes failure. The original task still decides whether it may send a report, request a restart or accept a healthy interval. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Counters and delivery receipts in memory are local to the process. The mail task checks the lease before delivery. A crash or lease transfer after acceptance but before durable storage can still result in a second copy.
- **External surfaces.** The server log shows the timer name and a scrubbed error on one line. Existing report destinations stay the same. No new alert goes to a person.
- **Rollback.** Revert the change and restart the server. Saved receipts and existing log entries remain. Local counters and unsaved delivery receipts disappear on restart.
- LIVE: After installation inspect the first timer failure in the server log and verify that the next scheduled check occurs. If no failure occurs, recovery remains unobserved on that installation.

### Seen before

A failed save could leave a restart marked as requested before the request was published. A failed memory sample could break the chain of checks.

### Constitution check

On 29 December 2026 at 04:32 Pacific, one completed run checked 113 standards and raised six questions.

The durable outbox still records the need to deliver before sending. This change remembers acceptance while the process is alive. A provider that offers no durable way to recognize an earlier send cannot guarantee exactly one copy across a crash. The existing fallback policy favors delivery when the two guarantees conflict.

The limit of 200 groups bounds memory used for error summaries. It is an engineering choice. Eviction can cause an extra log entry. Counts at powers of ten keep log growth slow during a sustained failure. These summaries make no decision about whether the work should continue. They can hide a recurrence after recovery.

The review found a retry that could continue indefinitely on a failed outbox read. The revised callback carries the first failure time and applies the existing one-day breaker even without a readable row. The test covers the entire day, checks that the next timer is absent and then resumes. An independent reader checked the new condition. The restart path reuses the existing restart policy and keeps one outstanding retry. Shutdown stops the mail timers.

A single handler for unhandled rejections cannot tell which timer needs to resume. Wrapping each of the eleven known callbacks preserves its local recovery action without adding another scheduler.

### Framework generality

The helper handles synchronous errors and rejected promises in server timers regardless of the program running a conversation.

## Member: Browser tests skip a download that Chrome starts by itself

- **Harm:** A new Chrome profile could fetch an optimization model during browser tests. The transfer competed with the test for network capacity.
- **Smallest change:** The shared test launcher disables background networking and adds OptimizationHints to the features Chrome skips. The local verifier recognizes the revised browser helper by its new checksum.
- **Left out on purpose:** Chrome started outside the test suite keeps its normal settings. The switches do not prevent all network traffic.

### Summary of the change

A new Chrome profile could fetch an optimization model during browser tests. The transfer competed with the test for network capacity. The shared test launcher disables background networking and adds OptimizationHints to the features Chrome skips. The local verifier recognizes the revised browser helper by its new checksum.

### Decision-point inventory

- The shared test launcher disables background networking and adds OptimizationHints to the features Chrome skips. The local verifier recognizes the revised browser helper by its new checksum.
- Chrome started outside the test suite keeps its normal settings. The switches do not prevent all network traffic.

### 1. Over-block

Some test profiles now omit speculative navigation. Tests that need those features would need a separate fixture. Chrome may still fetch other resources. Paired runs require the installed verifier and the tested tree to agree on the browser helper checksum. During an update they can disagree in either direction. A single run remains available.

### 2. Under-block

A Chrome version may ignore a switch and still download the model.

### 3. Level-of-abstraction fit

Simplest sound route: Only temporary browser profiles used by the test suite receive these arguments.

### Framework generality

This change applies to all frameworks that use the shared browser test helper.

### 4. Signal and authority

The test helper has no effect on sign-in permissions or access to the system keychain. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Chrome uses the last feature list it receives. The test helper includes the exclusions for passkey sessions so that the last list keeps both earlier protections.

### 6. External surfaces

Only temporary browser profiles used by the test suite receive these arguments.

### 7. Multi-machine posture

Each test machine applies the flags locally. No profile, preference or credential moves between machines.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Chrome started outside the test suite keeps its normal settings. The switches do not prevent all network traffic. In separate 42-second observations with a fresh profile for each, Chrome received 42.8 MB without either switch, 0.58 MB with only the feature exclusion and 0.07 MB with both. The amount saved depends on the browser version and its cache.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, retry or recurring task is added.

### Evidence pointers

tests/unit/test-chrome-mock-keychain.test.ts. In separate 42-second observations with a fresh profile for each, Chrome received 42.8 MB without either switch, 0.58 MB with only the feature exclusion and 0.07 MB with both. The amount saved depends on the browser version and its cache.

### Seen before

In separate 42-second observations with a fresh profile for each, Chrome received 42.8 MB without either switch, 0.58 MB with only the feature exclusion and 0.07 MB with both. The amount saved depends on the browser version and its cache.

### Constitution check

On 29 December 2026 at 10:48 Pacific, one completed review checked 113 standards and identified one point, answered in the record.
The review asked why every temporary profile inherits the passkey exclusions. The measurements separate the effects of the two download settings. The feature exclusion alone stopped the model download. Disabling background networking alone still transferred 42.3 MB. The pair reduced the remaining background traffic from 12 requests to seven and from 0.58 MB to 0.07 MB per fresh profile in this comparison. We kept the second switch to reduce unrelated update traffic during browser tests. The passkey launcher already excludes speculative navigation. The final test list preserves those exclusions and applies them to other temporary test profiles as well. The comparison used one 42-second observation per configuration and did not record the Chrome version.

The additional exclusions preserve the existing passkey policy when Chrome uses only the last feature list. Those exclusions are unnecessary for the download itself. A test that depends on speculative navigation would need a separate fixture. The shared setting changes temporary profiles only. The verifier still checks the entire browser helper before pairing, including the unchanged lock and waiting code.

The full run on the MacBook Pro covered the indirect verifier tests. The joined run repeats them alongside the other changes. The record for the full run is wrow:S2374 on 909bb225.

### Second-pass review

**Reviewer:** Claude Builder Three

**Verdict:** PASS on the code

The reviewer traced the shared arguments through both launchers. The browser that uses a debugging pipe receives its own feature exclusions before the test arguments. The last list retains those two exclusions and adds the optimization hints setting. Neither launcher changes for ordinary use.

The unit test records the arguments sent to the launcher without starting a browser. The existing passkey exclusions also hold without the change. Only the new expectation for download settings fails on the old helper.

On 29 December the reviewer verified that the checksum in the local verifier matches the revised browser helper. The lock and all waiting behavior are byte for byte unchanged. The paired isolation test still checks the installed fixture.

Tier 1. Runtime file: tests/setup/browserLane.ts, src/localVerify/orchestrator.ts. Test file: tests/unit/test-chrome-mock-keychain.test.ts.

- **Harm removed.** A new Chrome profile could fetch an optimization model during browser tests. The transfer competed with the test for network capacity.
- **Smallest change.** The shared test launcher disables background networking and adds OptimizationHints to the features Chrome skips. The local verifier recognizes the revised browser helper by its new checksum.
- **Left out on purpose.** Chrome started outside the test suite keeps its normal settings. The switches do not prevent all network traffic.
- **Over-block and under-block.** Some test profiles now omit speculative navigation. Tests that need those features would need a separate fixture. Chrome may still fetch other resources. Paired runs require the installed verifier and the tested tree to agree on the browser helper checksum. During an update they can disagree in either direction. A single run remains available.
- **Failure.** Chrome uses the last feature list it receives. The test helper includes the exclusions for passkey sessions so that the last list keeps both earlier protections.
- **Does the server wait?** No server request starts or waits for this work.
- **Layer and authority.** The test helper has no effect on sign-in permissions or access to the system keychain. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each test machine applies the flags locally. No profile, preference or credential moves between machines.
- **External surfaces.** Only temporary browser profiles used by the test suite receive these arguments.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: during test launches and paired verification

### Seen before

In separate 42-second observations with a fresh profile for each, Chrome received 42.8 MB without either switch, 0.58 MB with only the feature exclusion and 0.07 MB with both. The amount saved depends on the browser version and its cache.

### Constitution check

On 29 December 2026 at 10:48 Pacific, one completed review checked 113 standards and identified one point, answered in the record.
The review asked why every temporary profile inherits the passkey exclusions. The measurements separate the effects of the two download settings. The feature exclusion alone stopped the model download. Disabling background networking alone still transferred 42.3 MB. The pair reduced the remaining background traffic from 12 requests to seven and from 0.58 MB to 0.07 MB per fresh profile in this comparison. We kept the second switch to reduce unrelated update traffic during browser tests. The passkey launcher already excludes speculative navigation. The final test list preserves those exclusions and applies them to other temporary test profiles as well. The comparison used one 42-second observation per configuration and did not record the Chrome version.

The additional exclusions preserve the existing passkey policy when Chrome uses only the last feature list. Those exclusions are unnecessary for the download itself. A test that depends on speculative navigation would need a separate fixture. The shared setting changes temporary profiles only. The verifier still checks the entire browser helper before pairing, including the unchanged lock and waiting code.

The full run on the MacBook Pro covered the indirect verifier tests. The joined run repeats them alongside the other changes. The record for the full run is wrow:S2374 on 909bb225.

### Framework generality

This change applies to all frameworks that use the shared browser test helper.
