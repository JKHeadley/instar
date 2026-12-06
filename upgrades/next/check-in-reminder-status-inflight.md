<!-- bump: patch -->

## What Changed

The check-in reminder's status (`GET /commitments/check-in-reminder`, field `tick`) now says when a pass is running. `tick.lastReport` carries `startedAt` and `finishedAt`, and `tick.inFlight` / `tick.inFlightSince` say whether a pass is running now and since when. Before, `tick.lastTickAt` was stamped when a pass started while `tick.lastReport` changed only when it finished, so a read during a pass paired the new time with the previous pass's result. On 5 December that made the first live pass after switching the reminder live look like a practice pass.

## What to Tell Your User

Nothing to do. If you ever look at the reminder's status while it is working, it now says it is running instead of showing the last result as if it were the current one.

## Summary of New Capabilities

`tick.lastReport.startedAt`, `tick.lastReport.finishedAt`, `tick.inFlight` and `tick.inFlightSince` on the check-in reminder status.

## Evidence

Traced on 5 December against the Studio pass ledger: the 15:07 pass was practice, the 15:12 pass was live (5 sent, 1 failed), and a read during the 15:12 pass showed the 15:07 result. Unit test `tests/unit/check-in-reminder-ticker.test.ts` replays that sequence with an injected clock: mid-pass the status says running since 15:12 and shows the 15:07 result with its own times; after, the 15:12 result with its times. The route integration test checks the new fields on the read route.
