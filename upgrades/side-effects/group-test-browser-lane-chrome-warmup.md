# Side-Effects Review — Group: every real-Chrome file pays the cold first Chrome start in the lane

**Version / slug:** `group-test-browser-lane-chrome-warmup`

**Change class:** capability — ladder: not applicable: no config flag, the shared browser-lane test setup starts and closes one throwaway Chrome before a real-Chrome file's cases

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/setup/browserLane.ts, tests/unit/browser-lane.test.ts; from #4725, revised for a warm-up bounded by one deadline inside the unchanged hook budget, with an exit proof by the profile's processes (Ladder Operations 539e73e0, 7fcc6982) | test-browser-lane-chrome-warmup.md | the touched test files through Turns; receipts named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; none added: test only.

## Signal vs authority
No authority added.

## Multi-machine posture
Not a verifier change.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the history of the browser-lane setup, and earlier first-launch failures of the real-Chrome files
- **Found:** 2026-12-12 #4000 added a warm-up to one file; 2026-12-14 another file failed its first case at 32.7 s in GitHub's run 49192203639
- **Differs:** moves the warm-up into the shared setup so every real-Chrome file gets it

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Two revisions asked for and made on 2026-12-19; the code passed for focused checks that day. The answer on this commit is recorded in the pull request's description.
