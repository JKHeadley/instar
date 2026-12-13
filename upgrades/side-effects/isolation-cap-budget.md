# Side-Effects Review — per-lane isolation retry cap equals the whole-verify budget

**Version / slug:** `isolation-cap-budget`

**Change class:** correction — corrects: observed: on the Studio main check of a53ed93f (12 Dec 2026 11:50 PT) five integration files failed from one shared load cause and the log shows isolation-rerun-skipped too-many-failures, so none was retried, while the same head passed on the second machine — surface: LOCAL_VERIFY_LIMITS.isolationRerunMaxFiles

## Summary of the change

- `src/localVerify/policy.ts`: `isolationRerunMaxFiles` goes from 3 to 6, the value of `isolationRerunBudget`. The comment says why.
- Three unit tests that hit the cap with exactly four failed files now use the cap plus one (seven), so they still check the refusal: firstPartFlow 'more failures in a first part than the per-lane cap', firstPartFlow '2 in the first part and the rest over the cap', and orchestrator 'more failed files than the per-lane cap'. In the second, the rest's failed files now exceed three, so the record names none; a record names at most three files, which this change leaves alone.
- `laneReport.test.ts` passes its own `maxFiles: 3` to the decision function, so it keeps testing the rule itself.

Harm prevented: a main check going red, holding every merge, when several files fail from one passing cause such as a loaded machine, with none of them retried.

## Decision points
- **Why 6:** the whole-verify budget is already 6. A per-lane cap below it only refuses retries the budget could pay for. A cap above it adds nothing, because the budget stops it.
- **Real breaks:** a file clears only by passing alone. Four to six files that really break fail their solo runs and the verify still fails, at a cost of at most six solo runs.
- **Named files:** a record still names at most three failed files. A lane with four to six real failures records none by name, as it already did for any lane over three.

## Self-action
unbounded-self-action: closed. Retries stay bounded by isolationRerunBudget (6 per verify).

## Signal vs authority
No change: a retry can only clear a file by passing alone.

## Multi-machine posture
The same policy applies on every verify machine.

## Rollback cost
Revert the commit. No state or schema change.

## Seen before

Searched: isolationRerunMaxFiles | too-many-failures | isolationRerunBudget raised to 6 (policy.ts history and comments, this week's red main checks)
Found: the budget raise from 3 to 6 (main adc2966c, 10 Dec 2026, Chief 53556791), which noted one unit file spent the shared budget so three integration timing failures got no retry
Differs: that change raised the whole-verify budget and left the per-lane cap at 3. This one raises the per-lane cap to match, so one lane with four to six failed files from a shared cause gets its retries.

## Push check (12 Dec 2026, 14:37 PT)

The publisher's push check refused the committed tree on a fourth test that assumed a cap of 3: firstPartFlow 'a first part that failed finally only changes the order' (fail-fast off) expected no solo re-runs for three flaky files in the rest, but at a cap of 6 they get their re-runs. It now builds the case from the cap: one final failure plus as many fail-then-pass files in the rest as the cap, so the lane is one over the cap and the rest gets no re-run, as before. Test-only; the policy change is unchanged. tsc exits 0.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput), an independent session that wrote none of this change, 12 Dec 2026 12:08 PT: CONCUR on exact tree 18c8669d.

> The two first-part files pass alone and the five remaining failed files cannot populate record.failedFiles because isBoundedFailedFileSet allows at most three. The three-file registry probe still exhausts the six-file global budget over two lanes and proves the same total and per-target bounds. The first-part parity fixture also covers four same-lane failures succeeding after isolation. The cap changes the verifier fingerprint and belongs in the next verifier batch. Diff check passed; I did not run tests.
