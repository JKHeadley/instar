# Side effects: train-group-d-20261209 (train group carrier)

This change adds no code. It is the carrier record for a stacked train group: several already-reviewed pull requests, each merged unchanged onto main and landed together so the line runs one full check instead of one per change.

## Members

- #4507 (ff994f87): a bounced message names the machine that holds the session (rung 6, Echo Bugs; Gap Fixes CONCUR).
- #4509 (CMT-3530, stacked as ed154ebd): instar worktree provision works from a fresh folder, with the repo's Node, outside the agent home (Version Compatibility).

## What changes for users

Nothing beyond what each member already describes in its own side-effects file.

## Interaction between members

Checked by a reviewer who wrote none of the members: each stacked commit equals its pull request's own change, differing only where main moved underneath; shared files were read for interactions.

## Second-pass review

**Reviewer:** independent non-author reviewer (subagent of the carrier session), VERDICT: CONCUR. The stacked CMT-3530 diff is byte-identical to #4509's own (patch-id d9f13747); the two members share no file; member 1 is the server sender-notice path, member 2 the CLI worktree-provision path; neither uses what the other changes.

## Class-Closure Declaration

No new class: this record adds no code; each member carries its own declarations.
