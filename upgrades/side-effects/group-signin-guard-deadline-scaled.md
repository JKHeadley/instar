# Side-Effects Review — Group: sign-in guard test child deadlines scale with load

**Version / slug:** `group-signin-guard-deadline-scaled`

**Change class:** correction — corrects: observed: main's full run on 7b7cc6c4 at 20:52 on 19 Dec failed in tests/unit/signin-profile-guard.test.ts on a loaded Studio, and the same file passed 28 of 28 in six lone runs on the Mini, three on 7b7cc6c4 and three on dc108dfd — surface: tests/unit/signin-profile-guard.test.ts and its advisory deadline baseline only

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The sign-in profile guard test runs its hook child with the shared load-scaled deadline | upgrades/side-effects/signin-guard-deadline-scaled.md | pending |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review (Ladder Operations), then a focused screen.

## Self-action
unbounded-self-action: none; test only.

## Signal vs authority
No gate.

## Multi-machine posture
None: test only.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the fixed-deadline baseline and the side-effects records that use waitDeadlineMs.
- **Found:** this file's own main failures in the Local Verify flaky history, 2026-12-15 and 2026-12-19 ("expected null to be 2", consistent with a timeout); and 2026-12-15, claim-hook-deadline-scaled, the same class in the claim-intercept hook test.
- **Differs:** first fix for this file.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 19 Dec 2026: PASS, static. Verified the bundle, parent and tree, the exact three waitDeadlineMs substitutions and the import, no assertion change or retry, and the baseline sum of 826. Concurs under the Chief's ruling that moving fixed limits onto the existing load-scaled helper is the class fix.
