<!-- bump: patch -->
## What Changed

With the Needs-you owner-admission gate switched on (`needsYou.ownerAdmission.enabled`, off by default), an `in-place-v2` client now keeps a source's rows when that source's read fails after a good read, for the same two-minute grace period the older list format already used. Those rows come back as legacy rows with their existing links: they are never admitted in place, never hidden, and never used as evidence about another row, and the source is still named under "could not check". After the grace period the rows drop and the source stays named. Previously a real ask could vanish from the in-place list for as long as its source was unreachable.

## What to Tell Your User

Nothing changes unless the Needs-you cleanup is switched on. When it is, a short outage in one of the places Needs-you checks no longer makes a real request disappear from your list; it stays, with its usual link, and the list says that place could not be checked.

## Summary of New Capabilities

- In-place Needs-you lists keep a briefly unreachable source's requests, with their links, instead of dropping them.

## Evidence

`tests/unit/needs-v2-grace.test.ts` (22 tests) through the real console models and composer: a source that fails after a good read keeps its rows as legacy rows with their links and is named; a grace row is never admitted, never hidden, never another row's context and never suppresses a current Chief of Staff row; past the grace period the rows drop and the source stays named; a recovered source is admitted again from its fresh read; schema 1 is unchanged and keeps its own grace copy. Three tests fail on the base commit (row absent) and pass with the fix. `needs-owner-source-adapters.test.ts` and `needs-read.test.ts` pass unchanged.
