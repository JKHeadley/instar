# Side-Effects Review — Group: keep a run its release was already proven not to touch, and credit an exact tested landing on its own evidence

**Version / slug:** `group-local-verify-stale-keep-parent-continuity`

**Change class:** correction — corrects: observed: on 18 Dec (#4751) a local PR run that a release commit had already been proven not to touch was retired as stale on a later read, and an exact tested landing was refused 'landing-parent-not-last-green' whenever its parent had not been credited itself, so the full main check ran again — surface: Local Verify (LocalVerifyService): stale-run retire keeps a release-only verdict already proven for the same attempt, and a landing is credited on its own exact evidence while its parent's own pending local result still decides first

**HASHED VERIFIER ROOT:** `src/localVerify/LocalVerifyService.ts` is part of the verifier fingerprint. This group is the next paired update: the M5 first, then the Studio, without a maintenance fence.

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Stale-run keep (#4751) and parent continuity, paired in one commit (Chief 34e28c95) | local-verify-stale-keep-parent-continuity.md | pc7 on 00cd9076: unit 3828/3828 (133 files), integration 85/85 (11 files), end-to-end 69/69 (16 files), type check rc 0; micro 544/544, type check rc 0 |

The member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** screened on main 00cd9076 (release v1.3.2235); issued on current main by a clean merge, with the screen's freshness checked against that main first. No file overlaps the landings since (#4758 changed 11 other files) and package-lock is unchanged.
- **Before READY:** the Mini focused route ran the code commit 21be939a (tree 29370cca) once, with no retry: GREEN-FOCUSED, nothing deferred to the full run, no real Chrome. These records are added on top of that commit and change no code or test file.
- **Test edits:** 292 lines added and 2 changed in LocalVerifyService.test.ts. The 2 are the carried() fixture's options type line and its setup() line, replaced to add an optional green field (default R, so existing callers behave as before); no assertion of an existing test changed.

## Self-action
unbounded-self-action: none; none added: the moved-head credit is one exact proof per late green parent, under the existing baseline and five-credit cap.

## Signal vs authority
No authority added: the credit and retire decisions keep their evidence rules; an uncredited parent alone no longer refuses credit unless its own result is pending.

## Multi-machine posture
Machine-local decisions; a hashed verifier root, so it ships as a paired update, the M5 first.

## Rollback cost
Revert the commit, as a paired update. Nothing is stored.

## Seen before

- **Searched:** the local-verify stale-run and main-credit records
- **Found:** 2026-12-12 (local-pr-stale-base-retire), a stale-base run is retired when main moves; 2026-12-12 (late-merge-parent-credit), a landing is rechecked after its clean parent finishes
- **Differs:** this keeps a run a release was proven not to touch, and credits an exact landing on its own evidence unless its parent's own result is pending

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author), 18 Dec 2026. CONCUR on pc7 (680113fc) after holds on pc1 (c6e92413) and pc2 (90cdc829) were fixed. Ladder Operations concurred on the screen inputs and readiness (eda4fa13).
