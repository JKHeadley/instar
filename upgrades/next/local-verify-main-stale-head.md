<!-- bump: patch -->
## What Changed
Local Verify now re-verifies main when a single change fails on a main head that has been unchanged for at least 2 hours. A head that new was verified when it merged; an older one may have gone red with time, as a fixed date running out did on 9 Dec. This verify raises no alert of its own: if main itself fails, main health's usual path does. Two changes failing the same file still raise the HIGH main-shared-failure alert.

## What to Tell Your User
If the shared code breaks on its own while only one change is waiting, your agent now re-checks it within a couple of hours instead of waiting for a second change.

## Summary of New Capabilities
- Local Verify starts a main verify when one change fails on a main head unchanged for 2 hours (once per head, no alert).

## Evidence
Replay over the verify journal (526 records, 27 Nov-9 Dec): 16 main verifies in 12 days; it fires on 9 Dec at 06:53Z, 54 minutes before the two-change rule.
