# "Needs you" shows only real questions to the owner, on every agent

## What Changed

"Needs you" now lists only what really needs you, on every agent. A sign-in is listed unless that machine repairs it by itself.

## What to Tell Your User

Nothing to do. If you want the old, fuller list back, ask your agent to switch the filter off; that takes a restart of its server.

## Summary of New Capabilities

None. A filter that had to be switched on is now on.

## Evidence

A read-only replay on one agent's real list on 26 December 2026: no row left out without a reason. That list held no question to the owner at that moment, so the cases in the tests are the proof that real ones stay. How many rows an ordinary agent loses was not counted. New cases cover an ordinary agent with nothing set: every real question of the full list is still there, in both list formats, among them a waiting approval, a sign-in and a card; a source that cannot be read is named and never counts as empty; a sign-in stays when the repair is off, only watches, asks first, was not reported, or works on another machine only; it is left out where that machine repairs by itself. One case starts the real server without the setting and reads the list over the network. An explicit "off" still gives the full list. Seven cases fail without the change. The general tests that read whole folders would take the list over its limit; they are not in the list of this change and run in the joined run before it is published.
