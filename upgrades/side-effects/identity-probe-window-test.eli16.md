# Identity Request Limits

**Change class:** no-behaviour-change — only the test controls time and the local request fixture. The identity route is unchanged.

## What this is

The identity test checks that one caller can retry at the exact deadline while other callers keep their own limits.

## What changes

The test waited 1.1 seconds between two successful requests from one caller. That left the independence of different callers untested. The test sends real local requests through one handler and controls only the time it reads. It checks a refusal after 999 milliseconds and acceptance one millisecond later.

## Why it matters

Two other callers must still wait 200 and 300 milliseconds. A refused request must leave the original deadline intact.

## How to undo it

Revert the test change to restore the original waits.

## Seen before

- **Searched:** The history of tests/unit/whoami-route.test.ts for earlier changes to these waits.
- **Found:** 2026-11-18 was the earliest available revision of this test in the local history. No earlier matching change was visible.
- **Differs:** The test now separates the effects of agent identity, client address and expiry.

## What to decide

No user action is needed.
