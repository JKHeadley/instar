<!-- bump: patch -->
## What Changed

A new route, `GET /needs/owner-admission/replay`, answers what the Needs-you owner-admission gate (`needsYou.ownerAdmission.enabled`, off by default) would do with the agent's current Needs-you rows, without switching it on. For every row it reports where the row is today and where it would land under the schema 1 noise filter and under the in-place schema 2 list: shown, admitted, kept as today, hidden, diverted, held, covered by its Work Board card, merged, not in schema 1, could not check, or absent. It also gives the verdict and the stored facts behind each placement. The summary counts rows shown today that would vanish without a stated reason (`unexplainedAbsentV1`, `unexplainedAbsentV2`); both must be zero before the gate is switched on.

How it behaves:
- Only the agent's own bearer token can call it.
- It is read-only. It builds fresh composers over one set of source reads, so the live list, its cache and its grace copies are untouched.
- No caller request reaches the gate's provider, so no approval disclosure is ever opened.
- Request ids are digested and account addresses are removed from the output.

## What to Tell Your User

Nothing changes on your list. This is a checking tool your agent uses before the Needs-you cleanup is switched on: it shows, row by row, what the cleanup would hide and what it would keep, so a real request is never lost when it goes live.

## Summary of New Capabilities

- A read-only dry run of the Needs-you cleanup, per row and per app version, with a count of anything that would be lost without a reason.

## Evidence

`tests/unit/needs-owner-admission-replay.test.ts` (10 tests) runs through the real console models, composer and provider on the 29 Nov live shape. It covers:
- only the bearer may call the route, and it returns 503 without a provider;
- with the gate off, noise is hidden and real asks are kept on every contract;
- the route is read-only: one read per source path, and the live `/needs` answer is byte-identical before and after;
- no request id and no address appears in the output;
- nothing shown today is left unexplained;
- a duplicated id stays one row;
- a Chief of Staff wait shown through its card reads as covered;
- a null verdict and a provider failure are each handled without a miscount.

`tests/e2e/needs-read-alive.test.ts` boots the production wiring: an unauthenticated call gets 401, a bearer call gets 200 with `flagOn: false`, and the live list stays schema 1. On the replay-route checkout, the type check, 7 unit files (190 tests) and that e2e file all pass.
