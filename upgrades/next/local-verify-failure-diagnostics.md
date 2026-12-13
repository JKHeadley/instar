<!-- bump: patch -->
Change class: capability — ladder: not applicable: the change keeps masked process output in the local verifier's private failure file and masks credentials in a build or lint failure reason, and neither decides a verdict or a merge, so there is no switched-off behaviour to stage
Side effects: upgrades/side-effects/local-verify-failure-diagnostics.md

## What Changed
When a local verify run fails because the package install, a build or lint command, an integration or end-to-end process, or a re-run of one test file exited badly without a failing test to explain it, the last part of what that process printed is now kept in the private failure file of the kept checkout. Before, only the unit test process kept its output this way. Anything in that output, or in the command name, that looks like a key, token or password is replaced with a marker before it is saved, including a private key whose printout was cut short at either end, is very long, or began before the saved part of very long output, and the names and messages of failed tests always keep their place in the file ahead of this process output.

## Why
A red run that failed outside a named test left only "exit 1" or the command name, so finding the cause meant running the check again.

## What Stays the Same
The verdict, the reasons, the raw report copies and the unit transcripts are unchanged. The file stays private and within its size limit, and nothing reads it to decide a result. A failed build or lint reason reads the same as before unless its command held a credential, which is now masked.

## What to Tell Your User
Nothing changes for you. When a check fails for an infrastructure reason, I can now read why without running it again.

## Summary of New Capabilities
The local verify failure file keeps the output tail of every failed process, not only the unit lane.

## Evidence
Unit tests in tests/unit/localVerify/orchestrator.test.ts cover npm ci, lint (including masking of a synthetic token-shaped value), a non-unit lane exit with no failed file, and a re-run deadline. tests/unit/localVerify/failureEvidence.test.ts covers masking of labels, tails and messages with synthetic values, masking before every cut, private key blocks missing their end or start, overlong, several at once, and opened before the 32 KB window cut with no end, named failures first in both insertion orders, and a full budget.
