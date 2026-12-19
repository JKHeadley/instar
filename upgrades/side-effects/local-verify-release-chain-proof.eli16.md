# A Passing Run Keeps Its Credit Across Several Release Commits

**Change class:** capability — ladder: not applicable: no config flag, and the proof is used only where a pass across a moved main is already offered for credit (one certified release today), and every case it cannot prove falls back to the existing ordinary run

## What this is

After every change lands, an automatic release commit follows about 14 minutes later. It only bumps the version number and gathers the release notes. A test run that passed before such a commit used to keep its credit only if exactly one release commit came in between.

## What changes

A passing run now keeps its credit across any number of release commits, as long as every commit in between is a certified release and the change still lands exactly as tested plus those releases. The same holds for a change stacked on another change whose base has just landed and been released. Anything that cannot be proven this way gets an ordinary new run, as before.

## Why it matters

Running several test lines at once means passes routinely cross more than one release commit. Without this, each of those passes would be thrown away and run again, costing about 17 minutes each.

## How to undo it

Revert the change. The Studio updates first and the other test machines after it, so they agree on which results to accept.

## Seen before

- **Searched:** Earlier reviews of the release proof and of stacked starts.
- **Found:** 2026-12-18 (release-local-proof-credit, release-proof-full-listing) and 2026-12-11 (local-verify-stacked-start).
- **Differs:** Those handled one release commit. This handles any number, with the same rule.

## What to decide

No action is needed from the owner.
