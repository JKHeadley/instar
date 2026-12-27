# A notice about a stalled session closes itself

## What Changed

A notice that a session might be stuck closes by itself when the session goes on or has ended. This also happens after a restart.

## What to Tell Your User

Old notices about stalled sessions disappear from the open list by themselves. No message is sent for that, and no session is stopped.

## Summary of New Capabilities

None. This corrects when an existing notice closes.

## Evidence

Open notices about ended sessions were seen on 27 December 2026. With the real store of the list and no real message sent: a stalled session keeps its notice until it makes progress, then the notice closes. A session that ended is found after a restart and its notice closes. While the state of a session is unclear, or the terminal service does not answer, the notice stays open.
