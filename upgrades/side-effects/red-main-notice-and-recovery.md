# Side effects: red-main-notice-and-recovery (train group carrier)

This change adds no code. It is the carrier record for a stacked train group: several already-reviewed pull requests, each merged unchanged onto main and landed together so the line runs one full check instead of one per change.

## Members

- #4508, Local Verify main-red notice car.
- Red-main recovery car: the main-red hold lifts on the landed repair (Chief b9a0d6c3).

## What changes for users

Nothing beyond what each member already describes in its own side-effects file.

## Interaction between members

Checked by a reviewer who wrote none of the members: each stacked commit equals its pull request's own change, differing only where main moved underneath; shared files were read for interactions.

## Second-pass review

**Reviewer:** independent non-author reviewer (subagent of the carrier session), on 2cbdf10d..c7c9c593 (#4508 notice car + red-main recovery car): they do not interact harmfully (a lift never touches main health; the green notice still fires only on a real green verify); merge into main 9c73cc01 is clean and reverts nothing; the new .catch reads all fail safe (no lift, or one extra re-run): VERDICT: CONCUR.

## Class-Closure Declaration

No new class: this record adds no code; each member carries its own declarations.
