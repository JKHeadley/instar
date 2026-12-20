# Asking the Merger Again Instead of Waiting Ten Minutes

**Change class:** capability — ladder: not applicable: no config flag, Local Verify re-offers a green after 45 seconds when the merger answered that it was not ready, instead of leaving it to the merger's 10-minute tick

## What this is

When a change passes its tests on the test machine, the test machine hands it to the merger, the part that actually merges changes. Sometimes the merger answers "not now": it has just started, it is busy with another change, a hold is on, or a hold has only just cleared. Until now the test machine then let go of the change, and the merger only found it again on its own round, every ten minutes. In those minutes the next change's tests started, and when the first change finally merged, that next test run was thrown away because the code under it had changed.

## What changes

After a "not now" answer, the test machine asks the merger again, up to three times for the same change: after 45 seconds, after 4 more minutes, and after 6 more. The last try comes just after the merger's own ten-minute wait after a hold ends. Meanwhile it keeps testing the next change; nothing waits. The merger still makes every decision with all its usual checks. If it still says "not now" after three tries, the change waits for the merger's ten-minute round, as before. A real refusal is never asked again.

## How to undo it

Revert the change.

## Seen before

- **Searched:** other places the test machine asks the merger again.
- **Found:** one, for when GitHub could not be read.
- **Differs:** the same retry now also covers "not now".
