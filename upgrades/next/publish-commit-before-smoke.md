# Upgrade Guide — vNEXT

<!-- bump: patch -->
<!-- internal-only -->

## What Changed

The stable publish job now pushes the release commit and its version tag to main before the post-publish smoke test, instead of after it. The smoke test waits for npm to show the new version, a median of about ten minutes, so main gets its release commit about ten minutes sooner. The smoke test is still the job's last step and still turns the run red when it fails. It runs from the published cut (the version tag), not from a rebased main. A smoke failure no longer leaves a version npm has accepted without a release commit on main.

## Evidence

GitHub's step times for the last 10 push runs that published, read on 2026-12-20: the smoke step took a median 592 s of the job's 846 s. Over 15 releases since 2026-12-19, the release commit reached main a median 14.1 minutes after its landing. A unit test pins the new order (publish, consumed tag, release commit, smoke last), the shared condition, and the return to the published cut. Two of its four cases fail on the old order.
