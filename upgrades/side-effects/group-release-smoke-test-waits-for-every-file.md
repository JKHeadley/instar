# Side-Effects Review — The release smoke test waits until npm can serve every file

**Version / slug:** `group-release-smoke-test-waits-for-every-file`

**Change class:** correction — corrects: observed: the smoke test of a good release ended red eight times in the 300 runs from 23 to 26 December 2026, six of them on 26 December — surface: the post-publish smoke test

## Three questions

1. **Harm removed, and how often:** the smoke test that installs every new release from npm ended red eight times in the 300 runs from 23 to 26 December 2026, six of them on 26 December. All eight releases were good: each passed when it was tried again by hand. Four times npm listed the version and still answered "not found" for one of its files; four times npm needed 54 to 55 minutes and the script stopped at 45.
2. **Smallest change:** one loop tries the install itself until npm has every file, and starts new tries for 75 minutes. It replaces the separate wait for the version number. The time limit of the job goes from 65 to 95 minutes.
3. **Left out on purpose:** publishing itself, npm's own delay, and a second attempt of the whole job. The wait of 45 minutes was already raised once, from 15; 75 is measured against the longest case seen, 55 minutes.

## What is known and what is inferred

- Known: a release whose file never reaches npm now turns red after 75 minutes, at worst 90, because the last try may run for 15; before, it did so at the first failed install or after 45. Landings and the next release do not wait for this test.
- Known: a longer limit only moves the point at which it gives up. If npm once needs more than 75 minutes, the test is red again and says what npm answered.
- Known: the smoke test uses the script from the release's own tag, so the repair works from the first release that contains it.
- Known: the release by hand runs the same script before its commit step, so a slow npm can hold that commit for 75 minutes, at worst 90. Before, it stopped after 45 with the commit still to do.
- Known: no real install has run with the changed script. Its first real proof is the first release after the landing, and that run is looked at.
- Known: a broken connection during the install is tried again, as it was during the old wait.

## What changes

- `scripts/post-publish-smoke.mjs`: `installWhenReady` replaces `waitForPropagation`. It tries the install every 20 seconds while npm answers that the version or a file is not there, or the connection fails. Any other npm error ends it at once.
- `.github/workflows/publish-smoke.yml`: the time limit of the job is 95 minutes.
- `tests/unit/post-publish-smoke.test.ts`: eight cases with a made clock.
- `tests/unit/release-commit-before-smoke.test.ts`: the time limit of the job must hold the script's own wait plus one install.

## 1. Over-block

An install that fails for a missing file is tried again for up to 75 minutes even when the file will never come.

## 2. Under-block

A release npm needs more than 75 minutes to serve still ends red.

## 3. Level-of-abstraction fit

In the script that asks npm, where the answer is read.

## 4. Signal vs authority compliance

Unchanged: the job only reads and holds no key.

## 4b. Judgment-point check

None: npm's error code decides.

## 5. Interactions

The release job starts this test after its commit and does not wait for it. Smoke tests of different versions may overlap, as before.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

No visible change.

## Self-action
none: one smoke test per release, as before; it starts no new try after 75 minutes.

## Simplest robust route
simplestRobustRoute: Required outcome: a red smoke test means that the release is broken or that npm did not deliver it in time, and its message says which. The wider way, letting the whole job start again by itself, is out: it would also repeat a real fault. Failure prevented: a red run for a good release, and a repeat by hand. Guard: the test cases with a late file and with 55 minutes.

## 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: the job runs on the code host.

## Team posture
Unchanged: who may see and who may act stay as they are.

## 8. Rollback cost
Revert the commit. Nothing is stored. A revert brings back the old wait.

## Seen before

- **Searched:** open changes, the history of the script, all 300 runs since 23 December, the logs of the eight failed first tries
- **Found:** the change of 31 October that raised the wait from 15 to 45 minutes for the same reason
- **Differs:** that change waited only for the version number; the files behind it come later.

## Constitution check

26 December 2026, 12:32 PT, one run on the draft, completed, 113 standards, FIVE POINTS. (1) The tries are always 20 seconds apart, also after a rate limit. ANSWER: right, and kept: the wait ends at a fixed time, one release makes at most about 225 tries, and the old wait asked every 10 seconds. (2) 75 minutes is a fixed limit that a good release could one day exceed. ANSWER: right, and the paper says so: some limit is needed, 75 stands 20 minutes above the longest case seen, and a red test holds neither a landing nor the next release. (3) A long outage of npm would turn the test red although the release is good. ANSWER: right; the paper now says what a red test means: the release is broken, or npm did not deliver it in time, and the message names which. (4) The tests use made error texts. ANSWER: checked after the run: in all four failed runs with a missing file, the install's own error has the form the test uses, and the script recognises each of the four. (5) The last try may begin just before the limit and itself run for 15 minutes. ANSWER: right, the paper was wrong and is corrected: new tries start for 75 minutes, so the end can come after 90 at worst; the job's limit of 95 holds that. The code stays as it was read.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), verdict PASS on the code of f716a686, by reading; it confirmed the verdict after the order of the steps in a release by hand was corrected. 2026-12-26.
