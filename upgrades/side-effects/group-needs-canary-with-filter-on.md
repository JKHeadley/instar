# Side-Effects Review — The Needs-you canary also runs with the filter on

**Version / slug:** `group-needs-canary-with-filter-on`

**Change class:** correction — corrects: observed: with the owner-admission filter on, the hourly Needs-you canary was never scheduled and GET /needs/canary answered 503, so a broken list would have raised no notice — surface: the canary runs with the filter on or off, and with it on checks both list formats

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| src/server/needsRoutes.ts, src/server/routes.ts and their tests | this record | one screen of this commit; receipt named in the description |

## Cause

`routes.ts` started the timer and passed the canary to the route only when no owner-admission provider was in use, and the route itself refused the synthetic row whenever the gate was on. The comment gave the reason: the canary could not ask for the newer list format. Schema 1 stayed in service with the gate on, so even that half went unchecked.

## Decision points

- **When it runs:** always. The timer, its hour and its first delay do not change.
- **What a run is:** with the gate on, one trip in schema 1 and then one in schema 2, each with its own single-use nonce. Both are tried on every run, and it is good only when the need came back in each.
- **With the gate on, each trip must be answered in its own format.** Schema 1 for both or schema 2 for both is a miss, so a gate that quietly stops serving either is noticed.
- **The count must match the rows,** with the filter on or off: a whole number equal to the rows, or larger only when the list was cut to one page. Before, any count of 1 or more passed.
- **The synthetic row in schema 2** is a plain link row marked `legacy`, like every row kept as today. It goes only to the one request that carries the live nonce.
- **Evidence:** the canary's schema 2 trip records no `negotiated-owner-read` sample. That metric counts clients reading their list.
- **Limit:** the row is added after the list is composed, as before. The canary proves the read, its sources and both formats answer. It does not prove that the filter keeps the right rows; the read-only replay does that.

## Self-action
unbounded-self-action: no new controller, loop or timer. The existing hourly check now also runs with the gate on. Per run it makes one or two reads of this server, one after the other, and it raises at most one notice until a good run clears it.

## Signal vs authority
No authority added. The canary never hides, holds or changes the list.

## Multi-machine posture
As before: each machine checks the list it serves itself.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the history of the canary in src/server/needsRoutes.ts and src/server/routes.ts, and pull requests that name it
- **Found:** #3192 added the canary; #3866 (2026-11-25) added the filter and left the canary out while it is on; #3913 only stopped a test from counting its requests
- **Differs:** this teaches the canary the newer format, so the reason #3866 gave no longer holds

## Second-pass review

**Reviewer:** Jobs and Projects (non-author), 2026-12-21. Round 1: did not concur. With the filter on, schema 2 answered to both trips passed, and so did two rows with a count of 1; a miss in the first trip also kept the second from running. All three are fixed, each with its own cases. Round 2: concurs. The reviewer ran the new canary in isolation: the right pair passed, both repeated formats failed, and all six count cases behaved correctly with the filter on and off. Two failed runs raised one notice naming both failures. The reviewer found no leak of the made-up row into ordinary reads, cached pages, digests or cursors, and did not run the end-to-end tests.
