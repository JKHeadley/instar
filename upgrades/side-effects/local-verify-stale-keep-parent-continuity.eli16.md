# Tested work is kept, and one uncredited landing no longer forces a full recheck

**Change class:** correction — corrects: observed: on 18 Dec (#4751) a local PR run that a release commit had already been proven not to touch was retired as stale on a later read, and an exact tested landing was refused 'landing-parent-not-last-green' whenever its parent had not been credited itself, so the full main check ran again — surface: Local Verify (LocalVerifyService): stale-run retire keeps a release-only verdict already proven for the same attempt, and a landing is credited on its own exact evidence while its parent's own pending local result still decides first

## What this is

Our test machines check each change before it lands, then check main after it lands. Two things wasted that work.

First, when a release commit moved main while a change was being tested, the service had already worked out that the release did not touch the tested code, and kept the run. But if a later look at the same commits failed to read the release details, it changed its mind and threw the run away, even though nothing had changed.

Second, after a change landed, the service gave it credit only if the commit it landed on had been credited too. If one landing in a row had not been credited (a release, or one more landing than the credit limit allows), every later landing was refused, and the full main check had to run again.

## What changes

The service now remembers that it already proved a release harmless for that same run, and keeps the run when nothing has changed.

A landing now earns credit on its own exact proof: the tree that was tested must be exactly the tree that landed, with the usual limits. There is one exception. If the commit underneath is still being checked on this machine, or is queued for a required recheck, that result decides first, so nothing is credited past a parent that then fails.

## Why it matters

Less tested work thrown away, and fewer repeated full main checks after a single uncredited landing.

This file is part of the verifier's fingerprint, so the two test machines must be updated as a pair, the M5 first.

## How to undo it

Revert the change, again as a pair. Nothing stored needs repair.

## Seen before

- **Searched:** the local-verify stale-run and main-credit records.
- **Found:** 2026-12-12 (local-pr-stale-base-retire), a run on an old base is retired when main moves; 2026-12-12 (late-merge-parent-credit), a landing is rechecked after its clean parent finishes.
- **Differs:** those retire old runs and credit after a parent finishes; this keeps a run a release was proven not to touch, and credits an exact landing on its own proof unless its parent is still being checked.

## What to decide

Nothing for the owner.
