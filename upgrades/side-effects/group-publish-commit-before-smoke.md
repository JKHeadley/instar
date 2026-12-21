# Side-Effects Review — Group: the release commit reaches main before the post-publish smoke wait

**Version / slug:** `group-publish-commit-before-smoke`

**Date:** 2026-12-20
**Author:** Echo, Safe Build Updates

**Change class:** correction — corrects: observed: on 2026-12-20 the release commit reached main a median of 14.1 minutes after its landing (15 releases since 2026-12-19), because the stable publish job pushed it only after a smoke step that waits a median of 592 seconds for npm, so it usually landed inside the next change's full test run — surface: a release commit reaches main about ten minutes sooner, before the post-publish smoke test instead of after it

## Summary

Tier 1, one change, one pull request. Files:
- `.github/workflows/publish.yml`: the `Post-publish smoke test` step moves from before `Commit version bump & tag` to after it, and the commit step ends by checking out the published cut (the `v` tag).
- a new test, `tests/unit/release-commit-before-smoke.test.ts`
- an internal-only release-note fragment, `upgrades/next/publish-commit-before-smoke.md` (`.github/workflows/` is release-relevant)

No product code changes. Size: 16 changed workflow lines and a 70-line test. Effort: one build pass, one non-author review round, and one rebuild on the main that holds the superseded-skip change (#4864).

| Member | Record | Screen |
|---|---|---|
| `.github/workflows/publish.yml` and `tests/unit/release-commit-before-smoke.test.ts` | this record | focused screen through Turns; receipt named in the pull request description |

**Measured.** I read GitHub's own step times for the last 10 push runs that published (read-only), on 2026-12-20. Run start to the end of the publish job: median 846 s. The smoke step alone: median 592 s (range 581 to 1564 s), about 70 percent. Everything else is under 90 s per step. Over the 15 releases since 2026-12-19 04:39Z, main got its release commit a median of 14.1 minutes after the landing (range 11.3 to 31.0). A full test run takes about 19 minutes, so the release commit usually arrived during the next change's run. The verifier keeps a pass across a release commit in most cases (the Chief of Staff counted one dropped pass in 78 recorded since the last release fix, on 2026-12-20), so the cost falls mainly on publication: a release commit that moves main while a change waits to be published can void its wrapper and repeat its type check. This change is a small repair of that, not a claimed lever on the merge count.

**The change.** The publish job now runs: publish to npm, push the `published/` tag (unchanged), commit and tag the release and push the commit to main (unchanged text), check out the published cut, then the smoke test. The smoke test is the job's last step, so a smoke failure still turns the run red.

## What happens when the smoke test fails

**Today (smoke before the commit).** npm has accepted the version and the `published/vX` tag is pushed. The smoke step fails (the version did not appear within 45 minutes, or the clean install or `--version` check failed), so the job stops: no release commit, no `vX` tag, and main keeps its `upgrades/next/` fragments and its older `package.json` version. The next release run resolves the next number, as long as it can see that the version was used: through the `published/` tag (whose push is best-effort) or through npm. It then publishes the same fragments again, together with any new ones, under that next number. So today a smoke failure leaves main without the release commit for a version npm already has, and that version's notes come out a second time. `scripts/post-publish-smoke.mjs` names this risk in its own comment ("so a slow registry does not leave a good release uncommitted"), and `npmAheadOfMain` in `scripts/lib/release-local-steps.mjs` names a case of it (1.3.1362, 2026-10-20).

**After the change (commit before the smoke test).** The `vX` tag is pushed and the release commit has reached main before the smoke test runs. (The tag stays on the published cut. After a rebase that cut is not itself on main's history, so the tag is pushed but is not "on main".) If the smoke test then fails, the run is red as before, and main records the version npm accepted. While npm still holds that version as staged, main's `package.json` can be ahead of what `npm view` shows. npm accepting a version does not mean users can install it yet. The next release run starts from main's `package.json` (equal to npm's version or behind it if npm still holds it as staged; the `published/` tag covers that case as before) and takes the next number with only new fragments. The change removes that fault as well as the wait.

**What is not changed.** Users get a version when npm accepts it, before the smoke test in both orders, so nothing changes for users. The smoke test is not removed or weakened.

## Over-block / under-block

No new decision point: a reorder of existing steps.
- A version whose tarball fails the smoke test now has a release commit and a `vX` tag on main. That is correct, because npm has that version. The red run still marks it.
- If the release commit push fails (5 rebase retries exhausted or a conflict), or the detached checkout of the published cut fails, the smoke step no longer runs, because it comes later in a failed job. The run is red either way, and npm has the version in both orders.

## Interactions

- **Our release checks.** My checkout evidence tool (stable1, and stable2, in use since the superseded-skip change #4864 landed) exits 0 only when both jobs' first checkout evidence matches and both completed with success. On a run that publishes, success still requires the final smoke test to pass. Job success alone does not prove the smoke test ran when the guide or tier gate skipped publication, as before. stable2's exit 3 (superseded) is separate. The later shell checkout does not change that evidence. It never reads the release commit or a tag, so an early release commit cannot read as a finished release. The "checkout equal" line reads the desktop job's checkout, which this change does not touch. Checked on 2026-12-20, before this change lands.
- **Scripts after the rebase.** The commit step rebases onto main when main has moved, and the rebased tree can hold a later landing's scripts. The step now ends with `git checkout --quiet --detach "v<version>"`, so the smoke step runs the published cut's own `scripts/post-publish-smoke.mjs`.
- **Local release.** `scripts/release-local.mjs` keeps its order (smoke, then commit): it is the operator's manual path, not on the landing path. `tests/unit/release-local-parity.test.ts` compares the order of `node scripts/...` calls only, and still passes.
- **The superseded-skip change.** Both changes edit `publish.yml` in different steps. That one landed first (#4864, 2026-12-20). This one is rebuilt on the main that holds it and is screened on that base.

## Self-action

unbounded-self-action: none; no new controller, loop or timer.

## Signal vs authority

No authority added or removed.

## Multi-machine posture

Not applicable: a GitHub Actions workflow, one per repository.

## External surfaces

The order of the release job's steps on GitHub. No agent screen, message, setting or user-visible version timing changes.

## Rollback cost

Revert the commit; the next release run uses the old order.

## Seen before

- **Searched:** the history of `.github/workflows/publish.yml` and `scripts/post-publish-smoke.mjs`, and `scripts/lib/release-local-steps.mjs`.
- **Found:** 1.3.1362 (2026-10-20), a version on npm whose release commit never landed (the `npmAheadOfMain` comment), and the 45-minute smoke deadline raised after 1.3.1528 and 1.3.1529 (dated in that script's comment by version only).
- **Differs:** those fixes made the wait longer and taught the local path to notice a missing release commit; this one stops the release commit from waiting on the smoke test at all.

## Second-pass review

**Reviewer:** Echo, Identity and security levels (non-author). Round 1, 2026-12-20, on r1 (sha256 prefix de171671483dd664), read-only, tests not rerun: CONCUR on the change and on the correction class. "I found no dependency in the reviewed paths that treats the main commit as proof of smoke success." Their clarifications are written into this record above: the fragments stay available for reuse; advancing the number depends on seeing the consumed version through tags or npm, and the published tag push is best-effort; while staged, main may be ahead of npm view; acceptance is not installability; a failed detached checkout also prevents the smoke test; the tag is pushed but can sit outside main's history after a rebase; job success alone does not prove the smoke test ran when publication was skipped. The review covers r1, before the rebuild on the main that holds the superseded-skip change. The added and removed lines of the workflow and the release-note fragment are the same after the rebuild. After the review, the test was tightened on a finding of the commit hook's advisory check: it now fails if the tag command is missing (before, a missing command passed), and it no longer pins the number of push retries. This record's and the overview's wording also changed.
