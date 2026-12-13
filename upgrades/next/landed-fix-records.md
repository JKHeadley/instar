<!-- bump: patch -->
## What Changed
Every fix that lands on main now leaves one resolved record in the failure log, written by itself from the fix's own shipped text: the problem in plain words, the cause, what fixed it, and the change that carried it (pull request number, commit, date), plus any earlier records the fix named. A CI failure record for a check that refused a pull request now closes itself when a later run of the same check on the same pull request passes; a failure on main is never closed this way.

## Why
A search of our own history before building a fix should find the last time the same problem was fixed. The failure log, the first place such a search reads, held only CI failure rows with no problem words and no cause, so nothing matched.

## What Stays the Same
Existing failure records are not deleted, and the only change to them is that refusals a later run passed are marked resolved. Capability and no-behaviour-change commits leave no record. The new records are marked resolved and are not counted when the system looks for failure patterns. The failure log itself is on only where it was on before.

## What to Tell Your User
When I fix something, the fix now leaves a short note in my failure log saying what was wrong, why, and what fixed it. Before I build a fix I can search those notes, so the same problem is less likely to be solved twice or solved the same wrong way again.

## Summary of New Capabilities
A landed-fix recorder writes one failure-log record per fix (source `bugfix-commit`, filed by `source:landed-fix`). Read them with `GET /failures?source=bugfix-commit`. Switch it off with `monitoring.failureLearning.sources.landedFix: false`.

## Evidence
Unit tests in tests/unit/LandedFixRecorder.test.ts run the recorder against a fixture git repository: one record with all four lines for a fix, none for a capability, no duplicate on a re-scan, private-looking text removed, nothing written for malformed text. Unit tests in tests/unit/CiFailurePoller.test.ts cover the self-closing: closed on a later pass of the same check and pull request, left open on another refusal, a different check or pull request, and any failure on main. Wiring tests in tests/unit/failure-learning-sources-wiring.test.ts and a real-source-tree pass in tests/integration/failure-learning-real-source-tree.test.ts cover the server side.
