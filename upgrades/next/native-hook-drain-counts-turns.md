<!-- bump: patch -->
## What Changed

The native hook events integration test no longer waits a fixed 15 seconds for its backlog of up to 1,000 events to drain. It keeps its drain worker frozen and runs each parked drain turn through the worker's own scheduler, one at a time, until no turn is parked. Progress is read from the pending count, not assumed per turn, and a run of turns that make no progress is capped. Then it requires the queue to be empty and every admitted event to be accounted for. Test files only; the server and its drain limits are unchanged.

## What to Tell Your User

Nothing. This is an internal test fix.

## Summary of New Capabilities

None.

## Evidence

Not reproducible in dev: it shows only when the drain is not finished 15 seconds after it is unfrozen, which has happened once, on the shared verifier; what caused that is not proven. Observed once, on main 64311b97 in Local Verify run e3144a79 (17 Dec 2026 UTC), lane integration-3, which ran 48 minutes. The criterion 5b test failed at its 15-second wait with 18 events still pending ("expected 18 to be +0"), then passed twice when re-run alone. Whether the drain was still progressing when the wait expired, and what slowed it, are not proven. The 15 seconds is not a product limit: the product limits each drain turn to 50 events or 10 ms, and the test chose the 15 seconds. The ingest has no public signal for "drained"; in this test the parked list is that signal, because the test owns the scheduler. A new unit test covers the drain loop: one empty turn followed by 1,000 one-item turns completes; a lost wake-up returns with events still pending, which the integration test then fails on; a worker that keeps re-parking without progress fails after 100 idle turns in a row (the cap counts consecutive idle turns only); and an error thrown by a turn reaches the test.
