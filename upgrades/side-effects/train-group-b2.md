# Side effects: train-group-b2 (train group carrier)

This change adds no code. It is the carrier record for a stacked train group: several already-reviewed pull requests, each merged unchanged onto main and landed together so the line runs one full check instead of one per change.

## Members

- #4479, Specs: Related work sections (spec-related-work-paperwork).
- #4482, Tests: read source to its closing brace (source-block-helper).
- #4483, Messaging: a message typed into an ended session bounces to the sender (unread-when-session-gone).
- #4492, Topic profile: a Codex session at its empty prompt reads idle (codex-idle-reader).
Left out: #4493 (fetch loopback guard), which returns as its own car.

## What changes for users

Nothing beyond what each member already describes in its own side-effects file.

## Interaction between members

Checked by a reviewer who wrote none of the members: each stacked commit equals its pull request's own change, differing only where main moved underneath; shared files were read for interactions.

## Second-pass review

**Reviewer:** independent non-author reviewer (subagent of the carrier session), on main 9c73cc01 + the four group B members (36c89371..5ba82ec5, guard car fafc8c61 left out): no member depends on the guard; merge into main reverts nothing: VERDICT: CONCUR.

## Class-Closure Declaration

No new class: this record adds no code; each member carries its own declarations.
