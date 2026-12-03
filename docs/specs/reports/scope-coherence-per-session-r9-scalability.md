# Round 9: scalability review of scope-coherence-per-session

**Verdict: CLEAN** (0 DESIGN, 2 PRECISION)

## Round-8 finding

- **R8-1 (stats not async): resolved.** §6 now says the listing and the per-file stats both use `fs.promises`.

## Changes since round 8, checked

- **Orphan checkpoint cleanup (§6):** sound. An interrupted sweep finishes on its next run, and an orphan is a few hundred bytes.
- **Sweep counts and removes only this machine's files, by `machineId` (§6, §7, Multi-machine posture):** this is the right ownership rule, and it adds nothing on a standard install, where `.instar/state/` isn't synced. Two scale costs follow from where the stamp lives, and both are below.

## Findings

1. **PRECISION: on an install that syncs `.instar/state/`, no machine ever removes a departed machine's files (Multi-machine posture, §6).** Every sweep skips files stamped with another machine's id "even when they look 48 hours old". A machine that leaves the pool, or is reimaged and gets a new `machineId`, therefore leaves up to about 1,000 sessions (about 4 MB) behind for good. Each sweep keeps listing and stat-ing them, and the unscoped GET has to filter past them. The growth is bounded per departed id but adds up over machine changes. **Fix:** add a long backstop. A peer-stamped session not modified for, say, 30 days can be removed by any machine, since no live session sits idle that long and its owner would have swept it within 48 hours. Or remove peer files whose `machineId` is no longer in the pool roster. State the choice.

2. **PRECISION: the stamp sits inside the file, so the sweep has to read every collector file, not just stat it (§6).** Ownership lives in the collector file's JSON. So the sweep reads every collector file on each run (about 1,000 at the target, more on a synced install) just to decide whose it is. A checkpoint file has no stamp of its own, so its owner can only be known through its collector file. That is also why orphan cleanup has to decide ownership without one. On a synced install, the orphan rule could remove a peer's checkpoint during the window when a peer's eviction has synced only one of the two deletions. That is harmless but stray. **Fix (cheaper and simpler):** put a short machine prefix in the file name, `<machineShort>-<key>.json` and `<machineShort>-<key>.checkpoint.json`. The sweep then decides ownership from the listing alone, with no reads, and both files carry it. Otherwise, the spec should at least say the content reads use `fs.promises` too, and that orphan removal applies only to this machine's checkpoint files.

The hot path is unchanged and cheap. Disk is about 4 MB per active machine at the target. Nothing blocks a request path.
