# Upgrade Guide — vNEXT

<!-- bump: patch -->
<!-- internal-only -->

## What Changed

On a retry only, the signed candidate's publish step treats npm's exact duplicate-version refusal for this version (`npm error code E403` with "You cannot publish over the previously published versions: <version>") as published by an earlier try. It exits 0, and verify-candidate checks that the registry bytes match this run's tarball. A refusal on the first try, any other E403, and any other error still fail.

## Evidence

The registry listed new candidate versions about 9 minutes after publish on 11 Dec, so the registry read before a retry can miss an upload that worked. Stub-npm tests cover the retry refusal (exit 0, 2 publishes), a first-try refusal, a permission E403, a 409 message, another version's refusal and the regressions.
