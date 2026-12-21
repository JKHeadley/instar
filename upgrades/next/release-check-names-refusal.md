<!-- bump: patch -->

## What Changed

When a pass meets a release on main and the release check refuses it before comparing trees, the verifier's log now names the condition that failed (for example `shortRun` or `verifierVersion`) instead of the single reason `seams-or-record`. Which passes are refused is unchanged.

## What to Tell Your User

Nothing changes for you.

## Summary of New Capabilities

No new capability. One log line says more precisely why a pass was not carried across a release.

## Evidence

On 2026-12-20 a short run (#4885) passed 100 seconds after main moved by a release only. The verify log recorded `merge-handoff-release-refused` with stage `precondition` and reason `seams-or-record`, and the pass was first read as a lost full pass. The cause was the short-run rule, found by reading the code. Since 19 December the same check passed 29 times and refused at this stage once, this case.
