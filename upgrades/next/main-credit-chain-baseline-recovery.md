<!-- bump: patch -->

## What Changed

A complete local green main check can establish a baseline for a newer main head only after the existing signed pull request proof matches the landed parent and exact tree. If proof is missing or mismatched, the older parent does not refresh the current-main baseline, the full check stays queued, and the audit log records why credit was declined.

## What to Tell Your User

When a change lands while a full main check is running, Local Verify can reuse the completed parent check after it finishes, but only when the signed test result proves the exact tree that landed. If that proof is missing or changed, Local Verify keeps the full check and still treats the newer main version as needing its own check.

## Summary of New Capabilities

Local Verify records a complete local green as a fresh independent baseline even if main moved during that run. It can then credit a newer squash only through the existing signed proof for the exact landed tree. Refusals now say which condition failed.

## Evidence

The service test replays the observed #4560 sequence: a first full local parent check starts after restart, a signed child lands while it runs, and the child is credited only after the parent turns green. A missing-proof case verifies that the refusal is audited and the full check remains queued.
