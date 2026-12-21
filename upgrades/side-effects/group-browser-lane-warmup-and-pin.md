# Side-Effects Review — Group: real-Chrome files warm up in the lane, and the paired fixture pin follows

**Version / slug:** `group-browser-lane-warmup-and-pin`

**Change class:** capability — ladder: not applicable: no config flag, the shared browser-lane test setup starts and closes one throwaway Chrome before a real-Chrome file's cases, and the verifier's pinned digest of that setup file is updated to match

## What this composition holds

| Part | Record | Screen |
|---|---|---|
| tests/setup/browserLane.ts, tests/unit/browser-lane.test.ts: the warm-up, unchanged from #4870 (cr3h) | test-browser-lane-chrome-warmup.md | browser-lane and the real-Chrome files, as cr3h |
| src/localVerify/orchestrator.ts: one line, the `PAIRED_FIXTURES` digest of tests/setup/browserLane.ts, bbe2bffe... to 5c6541bb... (the sha256 of the new file) | this record | tests/unit/local-verify-paired-isolation.test.ts added |

## Why the pin is in this change

#4870 changed tests/setup/browserLane.ts. `PAIRED_FIXTURES` in src/localVerify/orchestrator.ts pins that file's sha256, and tests/unit/local-verify-paired-isolation.test.ts ("paired run setup recognizes the installed shared browser lock and mock port assignments") reads the file by path and compares it. The group of four #4875 failed its full run on that test on 2026-12-20, and Ladder Operations removed #4870 from the group. The test reads the file by path, not by import, so the focused screen did not select it.

## Review of what the pin protects (done before updating it, as its comment requires)

The pin's comment: "The installed verifier must recognize the shared Chrome lock and the two independent mock listeners before pairing. Review any fixture change before updating its digest."
- **Shared Chrome lock:** unchanged. acquireBrowserLane and holdUntilTeardown are not edited. The one removed line moves the hook's time limit `BROWSER_LANE_WAIT_MS + 30_000` into the constant `hookMs`, same value.
- **The warm-up and the lock:** the warm-up runs only while the lane is held. If its Chrome cannot be confirmed closed, the file stops and keeps the lane until its process exits, so no second Chrome starts beside it.
- **Mock listeners and ports:** the warm-up Chrome uses a private temporary profile and passkey mode, which opens a pipe (`openPipe`), not a debugging port. It assigns and takes no port.
So paired runs keep the same lock and port behaviour; the digest is updated to the reviewed bytes.

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen that includes local-verify-paired-isolation.test.ts.

## Self-action
unbounded-self-action: none; none added: a test setup and one pinned digest.

## Signal vs authority
No authority added.

## Multi-machine posture
The digest is part of the verifier source, so the verifier version changes with this change, as with any verifier change; machines exchange paired runs once both run the same build. No setting or state is added.

## Rollback cost
Revert the commit: the setup file and its digest return together.

## Seen before

- **Searched:** the history of the browser-lane setup and of `PAIRED_FIXTURES`, and earlier first-launch failures of the real-Chrome files
- **Found:** 2026-12-12 #4000 added a warm-up to one file; 2026-12-14 another file failed its first case at 32.7 s in GitHub's run 49192203639; 2026-12-20 #4875 failed on the pinned digest of the setup file
- **Differs:** moves the warm-up into the shared setup and updates the pin in the same change, after a review of what the pin protects

## Second-pass review

**Reviewer:** Ladder Operations (non-author). The warm-up was reviewed on 2026-12-19; the pin update and its review are for Ladder Operations' read on this commit, recorded in the pull request's description.
