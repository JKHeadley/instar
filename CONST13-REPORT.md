# CONST13: round 13, the last four integration failures (#4364, turn 3)

These are edits only: nothing was compiled, run or tested. Of the four failures, two were real code bugs (one fix covers failures 1 and 2, another covers failure 3). The fourth was my own wrong expectation from round 12.

The round 11 session binding is not involved. It is kept as it was, and failure 1 still expects the re-invocation to go to `sid:sess-test-caller`.

| Failure | Verdict | Cause and fix |
|---|---|---|
| (1) drained through dispatch: re-invoked `[]`, expected the approval | code | **Cause:** `keptTargets()` looped over `store.waitingRequests()`, which removes every closed request. It then kept only requests whose closure is `proposed`. Those two conditions contradict each other, so no kept request was ever re-invoked. Only handover-kept ones got through, because they carry no closure. **Fix:** a new `store.keptRequestRecords()` returns every original kept record, closed ones included, and `keptTargets()` uses it. The filters that follow are unchanged: the closure must be `proposed`, and the approval must be unused. |
| (2) unreachable session: unreached 0, expected 1 | code | Same cause and fix as (1). Once the pass sees the request: three not-delivered attempts at 3, 14 and 35 minutes, unreached at 120, and nothing more at 240. |
| (3) canary run record: `not-approved` | code | **Cause:** the scripted receipt's `messageId` was `canary-<runId>`. The account path first sends a threaded reply ("Recording your approval now") and refuses the approval if that reply cannot be sent. The Telegram port threads only to a numeric message id, so this refusal happened on every run, in production too. The gates you named (owner acceptance, lease holder, fixture check) all passed. **Fix:** `demoOwnerReceipt` now uses the card's message id as its `messageId`, since the receipt has no chat message of its own. A unit test pins this. |
| (4) breaker preflight | test (my round 12 error) | **What I got wrong:** card-step failures are write runs; only probe and write-access steps are read-only. So the 3 failures spend the day's 3 write runs and no probes. **Order of checks:** the open breaker is checked before the daily run cap. **Fix:** the test now expects `decision: 'probe'`, `reason: 'breaker-open'`, `writeRunsLeft: 0`, `probesLeft: 12`. |

None of this touches the spec, so no re-stamp is needed beyond round 12's.
