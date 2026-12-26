# A tunnel switched off in the settings no longer counts as a failure

## What Changed

If you have switched the tunnel off, the job that renews the dashboard link no longer shows a failure on every run.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A made-up Telegram and a made-up tunnel; one case runs the real script of the job against the real route. Nothing was sent. Eight new cases, three of which fail without the change: switched off without a tunnel, switched off with a tunnel that has no address, and the real script of the job, which ends well for a switched-off tunnel and still fails for a missing one. Five hold before and after: a tunnel that is on, or not named in the settings, is still a failure if it is absent or has no address; and a link that is still up until the restart is renewed as before.
