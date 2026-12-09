<!-- bump: patch -->
## What Changed
The instar commit check for "later work" wording in design documents now warns instead of refusing. If a staged spec says something like "deferred" or "follow-up" without a `<!-- tracked: <id> -->` marker, the commit goes ahead and the hook prints each mention. Before, it refused the commit.

## What to Tell Your User
Nothing for most people; this only affects people committing changes to instar itself. A wording slip in a design document no longer stops a commit.

## Summary of New Capabilities
None. An existing check is softened.

## Evidence
On 8 December the retry-judgement fix lost a precheck slot and needed a fresh trace over the phrase "follow-up-class risk". The Chief approved the warning the same day (message b743adc4) under the owner's keep-it-simple rule. Tests: `tests/unit/instar-dev-precommit-deferrals.test.ts` (each deferral phrase now passes with a WARN line naming it; tracked markers and inline-code values still produce no warning) and `tests/unit/instar-dev-precommit-sha-error.test.ts` (warn mode with no trace still scans every staged spec and warns).
