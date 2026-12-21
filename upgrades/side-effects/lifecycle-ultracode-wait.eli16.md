# The Lifecycle Test Checks Calmly and Says Where It Stopped

**Change class:** correction — corrects: observed: the lifecycle test's ultracode case timed out twice on 20 December (Studio main 27e1199a, M5 #4876), and its wait passed a label where the poll interval goes, so it polled about every millisecond — surface: one end-to-end test

## What this is

One end-to-end test starts a session with a special option and waits for a small stand-in program to record the words it was given. It timed out twice on 20 December, once on the busiest test machine and once on the other one, both times during the full run of all such tests, and passed when run alone.

## What changes

The test had put a description where its waiting step expects a number of milliseconds between checks, so it checked about a thousand times a second instead of ten. That is corrected. If the wait still runs out, the test now says how far the session got: whether the stand-in wrote anything, which of the two words arrived, and what the server recorded for the session. The time limit and the check stay the same.

## How to undo it

Revert the change.

## What is not known

Why the words were late. The fast checking was a mistake, but it is not shown to be the cause; the new message is meant to find the cause next time.

## Seen before

- **Searched:** every earlier run of this test kept on the busiest test machine since 20 November
- **Found:** two timeouts, both on 20 December
- **Differs:** this records where it stopped instead of waiting longer

## What to decide

No action is needed from the owner.
