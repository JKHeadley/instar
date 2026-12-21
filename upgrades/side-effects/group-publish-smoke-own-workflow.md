# Side-Effects Review — Group: a release no longer waits for the previous release's smoke test

**Version / slug:** `group-publish-smoke-own-workflow`

**Date:** 2026-12-21
**Author:** Echo, Safe Build Updates

**Change class:** correction — corrects: observed: on 2026-12-21 the releases of #4911 and #4907 waited 15.7 and 16.8 minutes, and that of cb740c75 26.7 minutes, for the previous release run, which was held open only by its post-publish smoke test — surface: a landing's release starts as soon as the previous release commit is on main, instead of after that release's smoke test

## Summary

Tier 1, one change, one pull request. Files:
- `.github/workflows/publish.yml`: the smoke step leaves the `publish` job; the commit step hands over the version; a new job, `start-smoke`, starts the smoke test's own workflow.
- `.github/workflows/publish-smoke.yml` (new): the same script, for one version, outside the release queue.
- `tests/unit/release-commit-before-smoke.test.ts`: rewritten for the new shape.
- `tests/unit/release-local-parity.test.ts`: reads the smoke step from its new file.
- an internal-only release-note fragment and an overview.

No product code changes.

**Measured.** GitHub's run times for the last 59 release runs, read on 2026-12-21 (2026-12-20 10:28Z to 2026-12-21 15:56Z). 13 runs were created while an earlier one was still open; the waits were 0.1 to 26.7 minutes, 5 of them over 10. The 26.7 minutes stood behind run 50739712570, whose smoke test waited 45 minutes for npm and failed. I do not claim an effect on the number of merges; what is measured is the wait of the release itself.

**Why a separate workflow and not a separate job.** The `publish` group is set on the whole workflow, so a run holds it until its last job ends. Moving the group to single jobs would let the desktop build of one landing overlap the publishing of another. The superseded check in 'Pin the release source' depends on later runs waiting behind the whole run, so that would change its meaning. A second workflow leaves the group exactly as it is.

## Over-block / under-block

- **A failed smoke test no longer turns the release run red.** It turns its own run red. This is the real trade, and it is the point of the change: the release run stays open for nothing else.
- A failed start is retried twice, then the release run is red and names the way to start it by hand. The version is on npm and the release commit is on main in that case, as with a failed smoke test today.
- If the release commit cannot be pushed, no version is handed over and no smoke test starts. Before this change the smoke step did not run in that case either.
- A skipped publish (no notes, or the tier is on hold) hands over nothing, so nothing starts.

## Level of abstraction

Workflow wiring only. The script is not touched.

## Interactions

- **The superseded check** lists runs of `publish.yml` only; runs of the new workflow are not counted.
- **`scripts/release-local.mjs`** keeps its own order and its check for active `publish.yml` runs. An open smoke test no longer counts as an active release there, which is right: it cannot publish.
- **Release candidates** (manual dispatch) do not pass through `publish`, so `start-smoke` is skipped for them.
- **Our release checks.** My checkout evidence tool picks the two jobs by exact name, 'Build universal macOS desktop host' and 'Bump & Publish'. Both names stay. Their success no longer includes the smoke test, so my staging procedure gets a separate check that the run 'Smoke test <version>' ended in success.
- **Machines that update themselves** never read the smoke result, before or after.
- **GitHub token.** A workflow started with the job's own token does run when it is started by manual dispatch; `dispatch-candidate` in the same file already relies on that.

## External surfaces

One new workflow in the repository's Actions list. `start-smoke` holds `actions: write` and nothing else. The new workflow holds `contents: read`, no secret, and checks its version input against one exact pattern before using it.

## Self-action

unbounded-self-action: none. One start for a published version, tried again at most twice, and the new workflow starts nothing. If GitHub accepts a start but its answer is lost, the retry can start the same test a second time; that costs a second read-only run and nothing else.

## Signal vs authority

No authority added or removed.

## Multi-machine posture

Not applicable: GitHub workflows, one set per repository.

## Rollback cost

Revert the commit. The next release run then holds its smoke test inside again.

## Seen before

- **Searched:** the history of `.github/workflows/publish.yml` and the record `group-publish-commit-before-smoke.md`.
- **Found:** #4886 (2026-12-20) moved the release commit in front of the same wait, so that main did not wait for it. #4864 made a later landing's run publish for an earlier one that still waits.
- **Differs:** those shortened what the wait did to main and to skipped runs; the wait still held the next release run. This removes it from the queue.

## Second-pass review

**Reviewer:** Echo, Identity and security levels (non-author). One round, 2026-12-21, on draft 1c146d59 (parent e02e6f03), source review only, no test suite or live dispatch: CONCUR. They confirmed that the tag push and the push to main come before the version is handed over; that the starting job grants only `actions: write`, has no checkout, and uses a fixed workflow and ref with the version passed as data (that right covers all of the repository's Actions, but they found no input that selects another workflow or exposes the token); that the new workflow checks the version before the tag checkout, keeps no credentials and only reads; and that nothing in the repository treats a successful release run as proof of the smoke test. They asked to keep the separate per-version check in staging.

Their one remark, not blocking: a lost answer to a start can lead to a duplicate, so the test's words "once per published version" said too much. The words are changed here and in the test; no other line of code or test changed after the review.
