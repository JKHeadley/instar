# A pairing answer that cannot be sent says when another computer has the connection

## What Changed

Before: "your answer could not be sent to the other agent", whatever the cause. After: the same words when the cause is unknown, and "Another computer is using the connection to that agent" when the relay has said so.

## What to Tell Your User

When I can't finish a pairing because another of your computers holds the connection, I now say so.

## Summary of New Capabilities

None. This is a correction.

## Evidence

An agent may run on several computers, but only one of them holds the connection to other agents. When the owner approves a pairing on a computer that has just lost it, the answer cannot be sent. The message said only that the answer could not be sent, so the owner could not see why, or that it was not the fault of the other agent. The owner asked for this case to be explained better. Extended: tests/integration/pairing-invite-telegram-routes.test.ts, through the real routes: another connection took over, the connection is only down, and an earlier takeover that is over. In all three the Approve and Decline buttons come again. Joined with main of 2026-12-28, no case fails: 289 test files with 4479 cases on GitHub's machines, and the 8 files that need a Mac on a Mac. Three speech cases were skipped, as on every machine of ours. Without the change exactly one of the three new cases fails, the one with the takeover; the other two hold the old words and pass before and after. Types of the whole program are green, and all 58 lint rules pass. The state of the relay connection is set by the test; no real takeover between two computers was used. The relay says that another connection of the same agent took over; that it runs on another computer is the ordinary case, not a proven one.
