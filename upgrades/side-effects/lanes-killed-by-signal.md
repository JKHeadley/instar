# Side-Effects Review — a run whose lanes the machine killed is an error to re-run, not a red

**Version / slug:** `lanes-killed-by-signal`
**Date:** `2026-12-11`
**Author:** `echo` (helpers 1 and 1b for echo-small-failures-big-delays)
**Second-pass reviewer:** echo-fb-sf-h12 (independent session)
**Change class:** correction — corrects: observed: Studio rebooted 2026-12-11 23:09 PT during main run 1a0e8b63; unit, integration and e2e each got SIGTERM in the same second and wrote no report; the run was recorded as outcome failure (lane-report-missing x3) and held main red (main-suspect) about 40 minutes with no failed test — surface: a verify whose lanes without a full report were all ended by a stop signal the runner did not send is recorded as error `lanes-killed-by-signal` and re-run, instead of failure

Tier 1, reversible code change. **Verifier code: this changes the verifier fingerprint. It takes effect only after an install on all four machines (Mini, Laptop, M5, Studio last).** Until a machine has it, that machine keeps recording such a run as a failure. Tests are authored but not run (helper rule: no tests on the Studio or the M5), and tsc and lint were not run either; the screen must run them.

This is version 2. Version 1 was built before Increasing Throughput's design matrix (`echo-fb-thr-reboot-red-matrix.md`, 43 rows) arrived; version 2 takes in its gaps G1 to G6 and decision D-1.

## Summary of the change

**The rule.** A gating lane is *killed by the machine* when it has no full report and:
- every process of the lane that wrote no report ended with no exit code on a **stop signal** (SIGTERM, SIGKILL, SIGHUP, SIGINT, SIGQUIT), and the runner did not send it (a deadline kill throws `deadline:…` before a part result exists; a fail-fast stop is `aborted`);
- every process of the lane that did write a report exited 0 with no failed test.

The run is recorded as `error`, `errorStep 'lanes-killed-by-signal'`, only when at least one lane is killed, the tree is clean, and the run has no reason other than killed lanes and lanes the runner stopped early. Everything else keeps today's outcome.

**Where.**
- `orchestrator.ts` `exec`: the `step` log row now carries `signal` when the process ended on one (G6). Harm prevented: on 11 Dec the signal survived only in one unit transcript; integration and e2e had to be guessed.
- `orchestrator.ts` `Part`: keeps the process's signal (G5).
- `orchestrator.ts` `STOP_SIGNALS` + `killedMark`: decides the rule above from the parts, not from the merged report. For a killed lane it returns the merged report of the processes that finished (D-1: `mergeParts` alone would drop them), so the lane result carries `killedBySignal` and that kept report. A lane that is not killed is returned exactly as before (report null).
- `laneReport.ts` `evaluateRun`: a killed gating lane gets `lane-killed-by-signal:<lane>:<signal>` instead of `lane-report-missing:<lane>`; its kept report is counted like any report (a failed file in it is a real reason); its other files add no `file-not-run` (G4); "zero passed" is not applied to a kept part-report. `killedBySignalOnly` is true when there is at least one killed lane and no real reason; `lane-stopped-early` lanes are allowed (G3), because with no other reason only the killed lane can have stopped them.
- `orchestrator.ts` after `evaluateRun`: killed-only and a clean tree logs one `lanes-killed-by-signal` row naming the lanes and throws `RunError('lanes-killed-by-signal')` into the existing error path.

Harm prevented overall: a machine reboot turning main red and stopping merges with no test failure (about 40 minutes on 2026-12-11).

## Decisions taken from the matrix

- **G1, stop signals only.** SIGSEGV, SIGABRT and every other signal stay a failure. Harm prevented: a crash caused by the change under test being retried as "the machine" and never shown red.
- **G2 / D-1, split shards.** A lane with some processes finished and the rest killed is killed only if every finished process reported zero failed tests and exited 0. Harm prevented both ways: a reboot after one shard had finished stays red (the 11 Dec run could as easily have had one shard done); a red inside a half-killed lane is hidden.
- **G3, fail-fast siblings.** On a pull request run the killed lane stops its siblings; those `lane-stopped-early` reasons no longer keep the run a failure. Version 1 left this case red.
- **G4**, **G5**, **G6** as above.

## An existing test changed on purpose

`tests/unit/localVerify/orchestrator.test.ts`, the test that was at line 1045, "a shard killed by a signal (no report) fails the run even though the other shard passed", asserted `failure` for e2e shard 1 killed by SIGKILL while the other shard finished clean. Under D-1 that exact case is now `error`, `lanes-killed-by-signal`. The test is renamed and asserts the error; a second test beside it keeps the old `failure` assertion for the same shape with a crash signal (SIGSEGV). The run is still never a pass and is re-run.

## Decision-point inventory

- `STOP_SIGNALS` — add — the five signals that count as the machine stopping a process.
- `killedMark` in `runLane` — add — the lane rule above; keeps finished processes' reports for a killed lane.
- `evaluateRun` killed-lane branch — add — own reason, kept report counted, no `file-not-run`, no "zero passed" for that lane.
- `evaluateRun` `killedBySignalOnly` — add — killed lanes and stopped lanes only.
- `runVerify` after `evaluateRun` — add — killed-only and clean tree gives error `lanes-killed-by-signal`.

## 1. Over-block

None. Nothing new is refused or held.

## 2. Under-block

The risk is a real red recorded as an error. It is bounded by these rules, each with a test on both sides:
- Crash signals, a missing signal, or an exit code on a process with no report keep `lane-report-missing`.
- A finished process with a failed test, or one that did not exit 0, makes its lane not killed. `evaluateRun` is a second guard: a failed file in a kept report is a real reason.
- Any reported failed file, zero-passed lane, non-zero exit, unparseable or duplicate report, or file that did not run in a lane that was not killed keeps the failure. So does a dirty tree.
- A deadline stays `deadline:…`: it throws before evaluation.
- An error is never a green: the head is not marked verified and is re-run.

Known limits, stated plainly:
- **G7.** A change that makes its own lanes end on a stop signal every time (a test that signals its process group, or the system killing a lane for memory with SIGKILL) ends as errors up to the existing retry limit (main: three per head) and an unverified head, never `main-red`. It can never go green, so nothing unsafe merges on it, but the red attribution is lost. The `lane-killed-by-signal` and `lanes-killed-by-signal` log rows and the record's `errorStep` make it visible.
- **G8.** On a pull request a reboot error spends the entry's one automatic re-run.
- **Strict side of D-1.** A shard that wrote its report and was then killed (no exit code) beside a shard killed without a report keeps the failure: "exit 0" is required of every finished process.
- A half-killed lane that is not classed as killed still loses its finished processes' reports (as today): its reason is `lane-report-missing`, not the failed file. Keeping those reports outside the killed class would change today's failure verdicts and was left alone.

## 3. Level-of-abstraction fit

The signal is captured where the process result is read, the lane rule sits beside `mergeParts` and `combineExit` (the two other per-part rules), the reason is decided in the one predicate that owns lane reasons, and the outcome uses the existing error path instead of a new outcome or a retry rule of its own. No reader of records needed a change (`record.ts` accepts any step; main health and the service treat every error alike).

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change adds no new authority over judgment; it is a structural rule on process exit facts (status, signal, who sent the stop, reported counts).

## 4b. Judgment-point check

No judgment: the rule reads exit status, signal name, the runner's own abort and deadline flags, and the reports.

## 5. Interactions

- Error retry: the existing backoff and limits apply; `lanes-killed-by-signal` matches none of the preflight or rule-tests bypass prefixes and not `^deadline:`, so deadline statistics are untouched.
- Main health: an error writes no main failure and does not mark the head verified, as for any error.
- Failure evidence: the unit lane's exit capture still runs for a killed unit process.
- Fail-fast: a lane with no full report still stops its siblings (`laneFailedFinally` unchanged); the verdict then allows the stopped lanes.
- Isolation re-run, borrowed lanes, timings: they still see the lane report as null for a killed lane (the kept report is attached only on the lane result), so none of them acts on a part-report.
- Records: a failure that includes a killed lane lists `lane-killed-by-signal:<lane>:<signal>` where it listed `lane-report-missing:<lane>` plus one `file-not-run` per file of that lane. The matrix rows A1 and D2 expected the old text to remain; the new text is kept from version 1 because it names the cause. `boundedFailedFiles` is unaffected.
- Step log: `signal` appears only on rows whose process ended on a signal (deadline kills and fail-fast stops included).

## 6. External surfaces

Run logs gain `signal` on `step` rows, `lane-killed-by-signal { lane, signal, killedParts, finishedParts }` and `lanes-killed-by-signal { lanes }`. Records can carry `errorStep: "lanes-killed-by-signal"` and the new reason text. No routes, config or user messages change.

## 7. Multi-machine posture

Machine-local decision at the end of each machine's own run. A peer on the old verifier still records a failure for the same event until it is installed; hence the install on all four machines. A peer that returns the new error counts one peer fault like any other peer error (G9, unchanged).

## 8. Rollback cost

Revert the code and ship the normal patch update. No state or migration.

## Matrix rows that became unit tests

In `tests/unit/localVerify/orchestrator.test.ts` (block "lanes killed by a signal the runner did not send"):

| Row | Case | Expected |
|---|---|---|
| A1, A8 | every lane SIGTERM, main; log rows | error; `signal` on each killed step row; one `lanes-killed-by-signal` row |
| A2, D3 | every lane SIGKILL, pull request with fail-fast | error |
| A3 | SIGTERM, SIGKILL, SIGHUP mixed; SIGINT; SIGQUIT | error |
| A4 | one lane killed, others green | error |
| A5 (PIN) | killed after writing a clean report | success |
| A6 | SIGSEGV, SIGABRT, SIGBUS on every lane | failure, `lane-report-missing` |
| A7 | no exit code and no signal | failure |
| B1 | reported failed file beside killed lanes | failure, real reason first |
| B2 | clean report, exit 1 (unhandled error) beside killed lanes | failure, `lane-exit-nonzero` |
| B3 | shard with a failed file, sibling shards killed | failure |
| B4 | shard clean but exit 1, sibling shards killed | failure |
| B5 | failed file whose re-run alone was killed | failure |
| B6 | every lane killed, dirty tree | failure, `dirty-tree` |
| C2 | deadline beside a killed lane | error `deadline:integration` |
| D1 | real red stops the others, one killed | failure, real reason first |
| D2 | killed lane stops its siblings (fail-fast) | error |
| D4 | first part killed | error |
| D6 | first part green, rest killed | error, first report kept |
| D7 | main with fail-fast in the input, all killed | error |
| E1 | MIXED: one killed, one missing with no signal | failure, `lane-report-missing` first |
| E2 | killed beside an unparseable report | failure |
| E4 | SIGTERM lane beside a SIGSEGV lane | failure |
| E6 | killed beside a zero-passed lane | failure |
| E7 | one shard killed, siblings clean (both directions); strict side | error; error; failure |

Also E7 in the changed test described above. In `tests/unit/localVerify/laneReport.test.ts`: the `evaluateRun` side of A1, A4, B1, B2, D2 (G3), E1, E7 (kept report), plus the second guard for B3 and "a killed lane is never a pass".

Not turned into tests here: C1, C3 and D1 as PINs already exist in the file (deadline and fail-fast blocks); C4, C5 (real process, `realExecAbort.test.ts`); D5 (existing first-part tests); E3, E5, E8 (covered by the general rule "any other reason keeps the failure", tested through E1, E2, E6); all of F (server consumers: no reader changed).

## Conclusion

A reboot or other machine-level stop of the test lanes becomes a re-run instead of a red, and only when nothing else in the run points at the tests.

## Screen

Not screened yet. The screen must run, on this exact tree: `tests/unit/localVerify/orchestrator.test.ts`, `tests/unit/localVerify/laneReport.test.ts`, `tests/unit/localVerify/firstPartFlow.test.ts`, `tests/unit/localVerify/realExecAbort.test.ts`, `tests/unit/localVerify/LocalVerifyService.test.ts`, `tests/unit/localVerify/mainHealth.test.ts`, `tests/unit/localVerify/record.test.ts` (safer: the whole `tests/unit/localVerify` folder), plus lint and tsc.

## Self-action

unbounded-self-action: n/a. A report of which lanes a signal killed; no timer, retry or self-triggered action is added.

## Seen before

Searched: lanes killed by signal lane-report-missing reboot | SIGTERM lanes main red main-suspect machine reboot (seen-before.mjs (chat, memory, handoffs, merged and open changes, failure log), then git log --grep and git log -S on origin/main and the small-failures ledger)
Found: 1 Dec 2026 release commit 9169a02329 (the oldest commit on main that carries the reason lane-report-missing, the red this car refines); 5 Dec 2026 commit a2d9ff7dde on main (a red run always says why and keeps its raw reports); 11 Dec 2026 small-failures ledger 23:22 PT (the Studio reboot that recorded main run 1a0e8b63 as a failure). No earlier fix for machine-killed lanes found (git log --grep lane-report-missing and "killed by signal" return only the commits of this car).
Differs: the earlier rule calls every missing lane report a red, which is what held main red after the reboot; this change records the run as an error to re-run only when every lane without a full report ended on a stop signal the runner did not send and no finished part failed, so main health is kept and a half-killed run with a real failure stays red.

## Second-pass review

**Reviewer:** echo-fb-sf-h12, an independent session that wrote none of this change, 11 Dec 2026 23:57 PT. Read tree 26609fc1 on origin/main 4729b502b3: no hidden red in the stop-signal class, finished-part check, mixed missing, fail-fast or deadline walks; the 23:09 reboot shape ends as error lanes-killed-by-signal; fingerprint, record schema and errorStep readers fine; fixed-wait counts unchanged. Not run; the first screen is the first compile. CONCUR.
