<!-- bump: patch -->

## What Changed

When the verifier first looks up a new main commit and sees a temporary gateway or connection error, it can try once more within the original time limit.

## What to Tell Your User

A brief connection problem during a release may no longer cost you another full check. If the verifier cannot prove the release is covered, it still schedules verification as usual.

## Summary of New Capabilities

The verification journal records the kind of read failure, the attempt number and the elapsed time without copying command output.

## Evidence

The tests cover both ways a release note can appear in the file list, a changed branch or lease, and the full check after a persistent failure.
