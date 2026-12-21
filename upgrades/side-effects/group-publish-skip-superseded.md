# Side-Effects Review — Group: a push release run superseded by a later landing publishes nothing

**Version / slug:** `group-publish-skip-superseded`

**Date:** 2026-12-20
**Author:** Echo, Safe Build Updates

**Change class:** correction — corrects: https://github.com/JKHeadley/instar/actions/runs/50629337259 — surface: a push release run no longer builds and publishes a later landing's code under an earlier landing's run

## Summary

Tier 1, one change, one pull request. Two files plus records:
- `.github/workflows/publish.yml`
- a new test, `tests/unit/release-skip-superseded.test.ts`
- an internal-only release-note fragment, `upgrades/next/publish-skip-superseded.md`

No product code changes. The fragment is required: `scripts/release-relevant-paths.mjs` counts `.github/workflows/` as release-relevant (Operations 5482fd57). My earlier local run of the fragment checker said exempt because it compared no base, which was wrong. This landing therefore publishes a release with an internal-only note.

| Member | Record | Screen |
|---|---|---|
| `.github/workflows/publish.yml` and `tests/unit/release-skip-superseded.test.ts` | this record | focused screen through Turns; receipt named in the pull request description |

**The defect.** On a push, `build-desktop-host` checks out ref `main`, and `publish` builds from that job's `source_sha`. Push runs share concurrency group `publish` with `cancel-in-progress: false`, so a run can wait behind the previous run while more landings reach main.

Tonight run 50629337259 was created at 13:09:29Z for ca043ce8. Its desktop job checked out at 13:21:12Z, after release commit 085b56fc had landed, and built 085b56fc. That run had no notes to publish. A run whose landing does carry notes would have published the later landing's code under its own run. Safe Build Updates has been holding the next landing after each fragment landing to prevent that (Chief 9095b9e5).

**The change.** The existing `Pin the release source` step (id `source`) acts for push events only, and only when the checkout differs from `GITHUB_SHA`. It then makes up to two read-only GitHub calls:

1. `repos/$GITHUB_REPOSITORY/compare/$GITHUB_SHA...$head` lists the commits in between whose message lacks `[skip ci]`, only when GitHub answers `status == ahead`.
2. Only if there is one, `repos/$GITHUB_REPOSITORY/actions/workflows/publish.yml/runs?event=push&branch=main&per_page=50` lists the head commits of this workflow's push runs that are still UNFINISHED: no conclusion yet, and status queued, waiting, pending, requested or in progress.

It sets `superseded=true` only when one of those later commits has such a run. The run that will publish both landings must exist at check time, not merely be expected. A finished run is never relied on (Identity bd9a83a3), because it may have failed or skipped its own publish. A successor queued behind this run in the `publish` group is unfinished by construction.

This is an observation at check time: the successor can still fail later. That is the same risk any landing's own run carries today, and a failed run is red and visible.

- The job gains `actions: read` for call 2.
- The desktop job exports `superseded`, and the `publish` job's `if:` adds `needs.build-desktop-host.outputs.superseded != 'true'`.
- The step prints one line, `release-source: landing=<sha> checkout=<sha> superseded=<bool>`, which the release check reads (see Interactions).

**Why the later run always comes.** The step marks a run superseded only on GitHub's record that a live push run exists for a later commit. That run is queued in the same concurrency group. It builds a main containing both landings, or a newer run that replaces it while queued does, and that newer run's head is also a later commit. The last landing in any burst has nothing after it, so it is never superseded and always publishes.

**Tested.**
- Two cases evaluate the workflow's ACTUAL `--jq` filters with real jq against GitHub-shaped JSON (Identity bd9a83a3). They are required in CI and skipped only where jq is absent outside CI.
  - **The runs filter** keeps queued, pending, waiting, requested and in-progress runs. It drops completed failure, success, cancelled and skipped runs, and an unknown status.
  - **The compare filter** lists only later commits without `[skip ci]`, and only when the status is `ahead`.
- The new unit test also runs the step's `run:` text under GitHub's bash options with fake `git` and `gh` (11 cases). The fakes answer what GitHub's own `--jq` filters print.
  - True when a later commit has a live run, including one of several.
  - False for:
    - a later commit with no run (a multi-commit push whose head skips ci);
    - a cancelled successor run;
    - a malformed answer;
    - release commits only, or a diverged main (runs are then not listed);
    - an equal checkout;
    - a manual dispatch.
  - A failed `gh` call fails the step.
  - The wiring: both call paths and filters, outputs, the `if:`, `GH_TOKEN`, and permissions exactly `contents: read` plus `actions: read`.
- The same step text, extracted from this file and run against real GitHub on 20 Dec, gave:
  - ca043ce8→085b56fc (release only): false;
  - 2ff29bd5→2f0b5a82: true at 07:03 with r2's filter. Its successor, #4848's run 50633431322, had finished at 06:04 with success. At 07:07, r3, which counts only unfinished runs, correctly gave false for the same pair. Tonight's finished runs cannot reproduce a live queued successor, so the true side of r3 is shown by the real-jq filter test;
  - equal checkout: false;
  - manual dispatch: false.
- `tests/unit/release-install-retry.test.ts`, the neighbouring workflow test, still passes.

**Proportion:** Tier 1, 2 files plus records. One design round: the Chief asked for a pinned checkout, and I declined it with the reason given under Level-of-abstraction fit. One review round with concerns, fixed in r2.

## 1. Over-block

- A superseded run publishes nothing. The skipped landing's fix reaches users in the next run's release, minutes later. That is intended, and it is what already happens to landings without notes.
- If a GitHub call fails, the step fails and the run publishes nothing, and the job is red. The next landing's run then publishes everything.

## 2. Under-block

- **The window between the GitHub calls and the publish job's checkout.** The publish job checks out `source_sha`, the commit pinned here, not main, so a landing after this step cannot reach the build. No window remains.
- **A multi-commit push** (Identity 997f5ac7). GitHub starts one run per push, for its head commit, and none when the head carries `[skip ci]`. A count of later commits would wrongly mark L superseded for such a push. So the step requires GitHub's record of a live run for a later commit. The commits before a push's head have no run, and a `[skip ci]` head has none, so neither supersedes L, and L publishes as today.
- **`status` other than `ahead`.** `diverged` or `behind` would mean main does not contain the landing: a force-push or rewritten history. That gives `false`, which is today's behaviour, and the release check then refuses the mismatch as it does now.
- **More than 50 newer runs.** The runs list holds the 50 newest push runs. A successor run that landed before this run's checkout is among the newest by construction.

## 3. Level-of-abstraction fit

This is the right layer: the decision sits in the step that already pins the build commit, and the publish job already depends on that step's outputs.

The Chief first asked for a pinned checkout: build from `GITHUB_SHA` itself. I declined, and the Chief accepted that (25d0080a). A landing's own tree predates the previous release commit, so its `package.json` and `package-lock.json` carry the old version. The release commit then changes the same version line from an older base. The rebase in the push loop would conflict and `exit 1` after the tag and the npm publish have already happened. That leaves a published version whose release commit never reaches main, which is worse than the race it removes.

## 4. Signal vs authority compliance

This is not a gate on agent behaviour. It is a deterministic skip in CI, decided by GitHub's own commit graph and run records. It cannot publish anything new; it can only cause this run to publish nothing.

## 5. Interactions

- **Safe Build Updates' release check** (`checkout-evidence`, outside this repository) today refuses any run whose `Bump & Publish` job is not a completed success. It ships with a new version, `checkout-evidence-stable2.py`. That version answers "superseded, published: false" (exit 3) only when all of these hold:
  - the skipped publish job is a completed job of this run, attempt and event commit;
  - the native job succeeded;
  - its checkout reports a commit other than the landing;
  - exactly one `release-source:` line, inside the `Pin the release source` step's section and time window, reads `landing=<source> checkout=<that commit> superseded=true`.

  Further conditions added after Identity's review (997f5ac7):
  - **Attempt 1 only.** A re-run cannot prove that an earlier attempt, which may have published and then failed at the push, published nothing.
  - **The pin header occurs once,** inside the step window and before the marker in full timestamp order.
  - **Exactly one `release-source:` line of any form** may appear in the log.

  Everything else keeps stable1's answer. 56 cases pass: the 31 stable1 cases unchanged, plus a refusal case for each of Identity's points. On three real runs tonight stable1 and stable2 gave identical results (rc 0, 1, 1). This checks log consistency; it does not independently prove who wrote a line.
- **`dispatch-candidate`, `prepare-candidate`, `publish-candidate`, `verify-candidate`.** They run only on `workflow_dispatch` and are untouched; the step never marks a dispatch run superseded.
- **Release-fragment folding.** Unchanged. A superseded run never folds, and the later run folds every fragment present, including the earlier landing's.
- **`tests/release/signed-candidate-release.test.mjs`.** Two of its nine cases fail on main without this change. It is a `node:test` file that no script or workflow runs: one case expects the concurrency group to be the literal `publish`, and one expects an older candidate publish command. Its owner, Small Failures, has been told; this change does not touch those lines.

## 6. External surfaces

- Up to two more read-only GitHub API calls per push run, made only when the checkout differs from the landing, with the job's existing `github.token`.
- The desktop job gains `actions: read`, the read-only permission to list this repository's workflow runs. No new secret and no write permission; `RELEASE_TOKEN` use is unchanged.
- Visible effect: on a superseded run, the `Bump & Publish` job shows as skipped.

## 7. Multi-machine posture

Not applicable: this is CI on GitHub. The release check runs on the Studio, where Safe Build Updates runs it today.

## 8. Rollback cost

Reverting the commit restores today's behaviour exactly. No state, data or release is touched. If it misfires, the worst case is a run that publishes nothing when it should have, and the next landing's run publishes it.

## Self-action

unbounded-self-action: none; no new controller, loop or timer. The step makes at most two read-only GitHub calls per push run.

## Seen before

- **Searched:** the history of `.github/workflows/publish.yml` (last changed by #4576, 2026-12-11) and the comments in its push loop.
- **Found:** none found with a date for this race. The push loop's comment ("the rebased main commit can include a later PR's code") names the same moving-main effect on the release commit, not on the build.
- **Differs:** that comment accepts the effect on main's release commit; this change stops the build itself from taking a later landing.

## Second-pass review

**Reviewer:** Echo, Identity and security levels

**Round 1 (997f5ac7), concerns, quoted in full:**

> I do not concur with the run-wide claim. Stable2 checks only the requested attempt. Attempt 1 can publish to npm and then fail during the release push. A full rerun after main advances can skip Bump & Publish and return exit 3 for attempt 2 under the same run ID. The skipped job rules out that job publishing in attempt 2. Scope the result explicitly to that attempt, or refuse exit 3 on reruns unless prior attempts are cleared.
>
> The pin log check is weaker than checkout_result. In the passing SUP fixture, change only the PIN header time to 10:30:23Z, after both the marker and the step end. It still passes by inspection. A duplicate PIN header also passes. Require exactly one pin header, check its window and full timestamp order through the marker, and reject extra malformed release-source lines alongside a valid one. Add refusal cases for each. This checks log consistency, not independent proof of who emitted a line.
>
> The compare count does not guarantee a successor run. A multi-commit push with an ordinary intermediate commit and a [skip ci] head yields ahead 1 while the only push head skips publication. Require evidence of an eligible successor push before relying on it, or explicitly constrain and enforce the allowed push pattern. The fake gh tests supply the count and miss this case.

**Fixed in r2:**
1. stable2 refuses exit 3 for any attempt but 1, and its output names its scope.
2. The pin header must occur exactly once, inside the step window, before the marker in full timestamp order. The log may hold only one `release-source:` line of any form. Each has a refusal case.
3. The step requires GitHub's record of a live push run for a later commit (the workflow runs call). There are test cases for the multi-commit push and for a cancelled successor.

**Round 2 (bd9a83a3), quoted in full:**

> I concur with stable2's attempt-1 scope and pin log checks. One workflow concern remains. The runs filter accepts every conclusion except cancelled. A matching push run with status completed and conclusion failure passes it, so the current run can skip publication even though that successor has already failed. A completed success also does not establish that its publish job ran. Require an unfinished eligible run with a null conclusion and an explicit active status, or verify publication separately for a completed run. Add a completed failure and a queued run to a test that evaluates the actual filter against JSON. The current fake gh supplies already filtered SHAs, so it misses this distinction. Describe the successor as observed at check time because it can still fail later. All three hashes matched. This was a read-only review.

**Fixed in r3:**
- The runs filter now requires `conclusion == null` and an explicit active status: queued, waiting, pending, requested or in progress.
- Two tests evaluate both actual filters with real jq against JSON, including a completed failure and a queued run.
- The record describes the successor as observed at check time.

**Round 3 (fc43577b), quoted in full:**

> CONCUR on r3. The successor filter now requires an unfinished status and a null conclusion. Completed runs cannot trigger the skip. The new tests exercise both workflow filters directly against JSON, including the lone failed successor. My concurrence on stable2 stands for attempt 1 only. The evidence establishes an unfinished successor at check time. Its eventual publication remains unverified. I confirmed all three hashes and reviewed the changes without rerunning tests or observing a live queued successor.

**Verdict:** CONCUR (r3, patch sha256 prefix 76a1a51bfe498bab; stable2 5bc417df3ccfdcd3, attempt 1 only).
