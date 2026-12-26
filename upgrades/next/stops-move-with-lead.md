<!-- bump: patch -->
## What Changed

A stop of merging (`rollback`, `emergency-pause`) and held changes move with the lead of the test line through the existing `guard-latch` journal. The leader writes a `lead-view` row every two minutes with the number of stops and holds in force; the machine that takes the lead carries over the rows of the last leader. A machine without a source checkout lands nothing while it does not know them (`lead-state-unknown`).

## What to Tell Your User

If you stop merging or hold a change back, and another of your computers has to take over, it keeps to that. If it cannot tell, it merges nothing and sends you one message with a button.

## Summary of New Capabilities

No new setting and no new route. `GET /green-pr-automerge` shows in `gate` from which machine and from when the last known stops are (`lead`), and in `detail` why nothing lands. `POST /green-pr-automerge/enable` with the PIN also ends an unknown state.

## Evidence

Read on 26 December 2026, 14:20: the reserve machine had all 294 journal rows of the main machine on its disk, no stop was active, and the server gave the store an empty list of foreign rows. The new cases fail on the program before this change; with the rules taken out, the cases for them fail by name.
