# Side-Effects Review — the graph live fixture survives a file deleted during its copy

**Version / slug:** `graph-fixture-vanished-file`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: one full run failed because a file was deleted while the graph live fixture copied the built program — surface: the fixture retries its copy and names the file when a built file disappears after it was listed
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: tests only, undone by a revert.

Before it starts its server, the graph live fixture lists every file of the built program, reads each one's size and time, and copies them. Other tests create and delete temporary native helpers in `dist/native` meanwhile. If one disappeared between the listing and the read, the fixture stopped with ENOENT and no file name.

Now a file that disappears after it was listed counts as a build that changed during the copy, which the existing bounded retry covers and names. Which files are listed, copied or refused does not change.

**Observed:** one failed full run on 2026-12-20, ENOENT 0.4 s after the inventory began. The error did not name the file.

**Checked:** A small script deleted a file just before the helper read it. With the helper as it is on main the copy stopped with ENOENT, for a temporary helper and for any other file. With this change both cases finish.

## Decision-point inventory

None in the product.

## 1. Over-block

None.

## 2. Under-block

A required path (a declared root or a critical module) that stays missing is tried up to four times, so that failure comes about 12 seconds later. It still fails, and the message names the path. Any other built file that disappears and stays away is left out of the next copy, after a log line with its name.

## 3. Level-of-abstraction fit

The helper already retries a build that changes during the copy. This adds one more sign of such a change.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

- **The listing is untouched:** the same names are left out, folders are copied and links are refused.
- **A failed copy** names its source even when the destination is what is missing, so it is retried only if the source is confirmed gone.
- **A missing path outside the repository**, and every other error, passes through as it was.
- **One retry waits** about two seconds.
- **Not fixed, as before:** when a copy fails before the safe delete itself has been copied, its partial temporary folder can stay behind. A failed attempt at the copy step could already do that. A retried one can now leave it behind on a run that passes.
- **The time budget** of the retry is unchanged.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change. Every machine that runs the tests gets it from the checkout.

## Self-action

unbounded-self-action: none; the retry keeps its existing limits of four attempts and 60 seconds.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the history of conversation-graph-frozen-dist.mjs and the recorded full runs since 2026-12-01
- **Found:** 2026-11-10, temporary native helpers were left out of the copy; 2026-11-29, a build that changes during the copy is retried
- **Differs:** the first removed the names only after each file had been read, and the second did not cover a file that is gone, so a deletion after the listing still stopped the fixture

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
