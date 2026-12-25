# The agent text about main's checks names the right hours

## What Changed

The text that tells an agent how the test of the main branch is shared with a helper machine named two old limits. The coordinator checks main itself after at most four hours, not two and a half, and main turns suspect after at most six hours, not three. The code has used the new limits for some time; only the text is changed.

## What to Tell Your User

Nothing changes in how you use me. If you ask why the main version has not had its own test yet, I name the right hours now.

## Summary of New Capabilities

None. This is a correction of a text.

## Evidence

`refreshAgeMs` in src/localVerify/peerTrust.ts says "capped at 4 h", and `unverifiedSuspectMs` in src/localVerify/mainHealth.ts is six hours, both read on 24 December 2026.
