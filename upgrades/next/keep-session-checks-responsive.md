# Keep the server responsive during routine session checks

## What Changed

Routine checks now wait for a shared process list in the background. The server can answer other requests while it waits.

## What to Tell Your User

You do not need to change anything. Routine checks can now wait for a slow computer while the server continues to answer you.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Slow process reads sometimes took more than nine seconds. Several parts of the server made those calls. The time saved by this change has not yet been measured. Compare time blocked by process reads during two days before and after installation. Verify that a failed observation leaves the session running and that a later check can still detect a stall.
