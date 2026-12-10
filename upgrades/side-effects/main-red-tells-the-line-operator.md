# Side effects: a red main tells the session that operates the line

Ordered by the Chief (3115c51a, scope 5a4b5d83). On 9 Dec 2026 main was red from about 16:00 PT; Local Verify held the line correctly and updated the attention rows `local-verify:main-red` and `local-verify:main-red-hold` at 00:07Z, but those rows had stayed open since 20 Nov, carried no topic and no push, and sat among 2,268 open items. Nobody acted for an hour and both runners stood idle.

## Summary
A small pure class, `MainRedNotice`, returns one message once per red spell (a new red head while main is still red is not news) and one when main is green again, never a repeat in between. The service sends it through its existing operator notifier (the sender the lease-move notice already uses, read live from `monitoring.localVerify.operatorSession`). It is asked at two points: when a main verify leaves health red, and when the main-red hold is noted. On the move back to green the service also closes the `local-verify:main-red` attention row.

## Over-block
None. Nothing is held or refused.

## Under-block
With no operator session set, nothing is sent and the attention row stays the only alert, as before. After a server restart during one red state, the in-memory record is gone, so that red is announced once more.

## Fit
One new file of pure logic, four short call sites in the service, one test file.

## Signal and authority
Signal only: a message to an agent session. It does not push to a person (quiet by default stays) and changes no queue decision.

## Data and state
No new state on disk.

## Rollback
Revert this commit, or unset `monitoring.localVerify.operatorSession`.

## Screen

Mini focused screen mrednote2 run-422 (Turns, stacked on the repair): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none; real-Chrome 0.' tsc 0, lint 0.

## Second-pass review

**Reviewer:** Machine Stewardship (echo-machine-stewardship, a peer session, not the author's subagent). CONCUR, message 90231cc0, harm-only, one round: "CONCUR. The revised latch sends only once during a red episode and resets on green; the operator notice remains signal-only and does not change queue decisions. The documented restart caveat is acceptable."
