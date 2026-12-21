# Account choice skips accounts the operator set aside

## What Changed

Every automatic choice of a subscription account now reads the operator's exclusion record and skips the accounts it lists: new and restarted sessions, account moves, quota balancing, Antigravity placement, internal calls and login moves between slots. An agent with no record behaves as before.

## What to Tell Your User

If you ask me to keep new work off one of your subscription accounts for a while, I now skip it everywhere I choose an account automatically, until the end date you gave. If no other account can take the work, urgent work can still start on this machine's default login, even if that is the account you set aside.

## Summary of New Capabilities

The account list marks each account that automatic choice skips, and the server log says what is set aside at start and whenever it changes.

## Evidence

Unit tests cover the record reader and the main choosers, and an integration test drives the account list over HTTP with a real pool. Some wiring is covered by source checks only, and there has been no live run.
