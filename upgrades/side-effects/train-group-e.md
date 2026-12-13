# Side effects: train-group-e (train group carrier)

This change adds no code. It is the carrier record for a stacked train group: several already-reviewed pull requests, each merged unchanged onto main and landed together so the line runs one full check instead of one per change.

## Members

- #4514, stall car 14: release-tag listing and deps-cache reads no longer freeze the server (feedback executor).
- #4516, stall car 15: the job-run ledger keeps every row (scheduler).

## What changes for users

Nothing beyond what each member already describes in its own side-effects file.

## Interaction between members

Checked by a reviewer who wrote none of the members: each stacked commit equals its pull request's own change, differing only where main moved underneath; shared files were read for interactions.

## Second-pass review

**Reviewer:** independent non-author reviewer (subagent of the carrier session), on stacked trees 5e9cdcca and e994a8b7 (patch-ids equal to #4514 and #4516; no shared files; no interaction found): VERDICT: CONCUR.

## Class-Closure Declaration

No new class: this record adds no code; each member carries its own declarations.
