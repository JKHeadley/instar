# Preserve pull requests that depend on a merging branch

**Change class:** correction — corrects: observed: a dependent pull request was closed by GitHub after the branch it targeted was deleted when its parent merged, recorded on the child PR timeline (PR #3924 evidence, 26 November 2026) — surface: scripts/safe-merge.mjs immediately before the head-pinned merge

Just before the merge command, safe-merge reads the pinned, open parent and enumerates its head branch's open dependent pull requests through GitHub pagination. It retargets same-repository dependents to main, confirms head, draft status and new base, and lists the old base again. GitHub records each change on the child's timeline. Safe merge also attempts an explanatory comment and prints a warning if it cannot confirm that comment. Unreadable state, an unconfirmed move or a cross-repository dependent stops the parent merge. The tool keeps draft state and does not carry over a verification verdict. Explicit CLI branch deletion is skipped when dependents moved. GitHub can still apply its own repository preference once no open dependents use the branch.

The API is the source of branch and PR state and the existing merge authorization remains the authority. Retargeting can trigger checks. If a later merge step fails, already moved children stay on main. The subsequent retry can proceed after GitHub confirms the remaining state. Revert this commit to remove the rule and leave any previously retargeted PRs intact.

## Seen before

- **Searched:** `scripts/safe-merge.mjs` and `tests/` on main 62c15b6d (13 December 2026) for retarget, dependent and stacked handling; the open PR list for #3924's title.
- **Found:** 2026-12-13 review of the earlier reports and main. the non-main-base refusal (on main by 13 December 2026) tells a person to retarget a child by hand after the parent merges; the stacked-tree handoff guard (#4588, #4597, December 2026) checks a stacked child's base against live main at merge time. Neither moves open dependents before the parent's branch can be deleted.
- **Differs:** this change acts on the parent merge: it moves open same-repository dependents to main and confirms the move before merging, and refuses the merge if it cannot confirm it.

## Rebuild on main of 13 December 2026

Rebuilt from PR #3924 head ffa10a1f on main 62c15b6d. Main's `mergeAndConfirm` is now async and adds a second change-class read and the stacked-tree merge guard. The dependent check runs after the second change-class read, so a merge that class refuses moves no child, and before the stacked-tree guard and the merge command. A stacked-tree guard refusal after the move leaves the moved children on main, the same as any later merge failure. The refusal also prints a plain stderr line. Two integration fakes (`safe-merge-no-checks-ran`, `safe-merge-change-class-second-read`) now return a full parent record and an empty dependent list, because both reach the merge. Two unit cases were added: a fork parent with dependents, and a dependent whose head moved; both must refuse with no write. Tests and type check of the full suite are the screening machine's to run; this rebuild ran only the type check.

## Revision r1 (13 December 2026): stacked proof before dependent writes

Review of 8f789a7a59 found that on the stacked path (`--expected-base-sha`) the dependent writes ran before the stacked-tree guard, so a stale expected base, an unreadable or red main, or a draft parent present at entry would refuse only after children had been retargeted and commented on. Now `runStackedMergeWithGuard` takes an optional `prepare` step: it runs the full stacked proof (PR state and hold, live main against the expected base, main health) first, runs the dependent retargeting only if that passes, then runs the same proof again, fresh, immediately before the merge. A main that moves during retargeting still refuses the merge; the moved children stay on main, as with any later merge failure. `stackedBranchProtection` also refuses a draft parent (REST `draft`) before any dependent write, on both paths. Without `--expected-base-sha` the order is unchanged: dependents, then merge. Composed-path unit tests (fakes only) cover a stale base, unreadable main, red or unreadable health and a draft parent (zero PATCH, POST and merge each), a base move during retargeting (no merge), and the happy-path order. Tests were written, not run; the type check passed.

**Side effects:** Previously moved children stay on main if the final guard refuses the parent merge.

## Second-pass review

**Reviewer:** Project Momentum (Codex), independent of the rebuild author.

CONCUR for screening c1e1964590, tree 7f55c55e on 62c15b6d. The guarded merge now checks the parent, expected base, live main and health before dependent changes. It repeats those reads immediately before merge. The REST parent check also rejects drafts. The composed fake tests cover zero writes on initial refusal and a second refusal when main changes during retargeting. Already moved children stay on main in that case. No live operation is authorized by this review. Screen with fake GitHub only.
