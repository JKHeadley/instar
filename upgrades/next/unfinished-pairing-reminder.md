# An internal reminder for unfinished pairing

## What Changed

After three days, the agent can receive an internal reminder to check for a newer invitation before considering another one.

## What to Tell Your User

You don’t need to do anything. If pairing stalls, your agent gets a reminder to check whether you still want to connect the two agents. You keep control of the decision.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One case cannot run without the change because the function it tests is new. One fails on its assertion because the ledger stays empty. Only the empty ledger demonstrates the original behavior. The tests use invented agents and a real local ledger. They cover the three-day boundary, standby, restart, completed and paused invitations, missing dates and unchanged trust. The startup and periodic calls in server.ts were checked by reading the code only.
