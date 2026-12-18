# Side-Effects Review — Group: a tested change keeps its credit when a release commit lands under it

**Version / slug:** `group-release-local-proof-credit`

**Change class:** correction — corrects: https://github.com/JKHeadley/instar/pull/4750 — surface: a PR whose tested base is overtaken only by a release commit lands, and main is credited, from its tested run instead of a second full run

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The local verifier proves locally, from the exact commits, that a PR's merge on live main differs from its tested merge by exactly the certified release change, and uses that proof for the merge hand-off and for main credit after the landing (release-carried, re-proved at restart); anything unproven is a full check | release-local-proof-credit.md | rp05r on 18425494: unit 3843/3843 (135 files), integration 85/85 (11 files), end-to-end 71/71 (17 files), type check rc 0 |

The member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** screened on main 18425494 (#4755); issued on current main by a clean merge, with the screen's freshness checked against that main first.
- **Before READY:** the Mini focused route ran the code commit 5e3ea494 (tree 9c3a6e06) once, with no retry: GREEN-FOCUSED, nothing deferred to the full run, no real Chrome. These records are added on top of that commit and change no code or test file.

## Self-action
unbounded-self-action: none; none added: the proof reads git objects in its own scratch folder, removes it afterwards, and runs one at a time.

## Signal vs authority
No authority added: the credit rule already existed; this supplies its evidence locally from the exact commits.

## Multi-machine posture
Machine-local: each verifier proves from its own clone.

## Rollback cost
Revert the commit. A stored credit receipt may keep an extra field that older code ignores.

## Seen before

- **Searched:** the local-verify stale-preview, release-delta and merge hand-off records
- **Found:** 2026-12-13 (#4665), the stale-preview proof for stacked runs; 2026-12-16 (group commit a0e317f7), the certified release delta read from GitHub's preview
- **Differs:** this computes the release delta locally, because GitHub's preview can stay stale through every read after a release commit, and it carries the credit to main

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author), 18 Dec 2026. CONCUR on the code after holds r1 and r2 were fixed, and on the split that ships the local release proof alone. Ladder Operations read the screen inputs, freshness and operational readiness.
