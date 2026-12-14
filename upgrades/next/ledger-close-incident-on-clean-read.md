<!-- bump: patch -->

## What Changed

A sign-in problem recorded for an account now clears once the account is read as signed in again, however it was signed back in. Before, the record cleared only when the agent's own usage check saw the account come back. An account signed in again from the dashboard, from another machine's browser, or by hand kept an open sign-in problem in its history indefinitely.

## What to Tell Your User

Nothing to do. The sign-in history no longer shows a problem as still open after the account has been signed in again.

## Summary of New Capabilities

None; a correction to sign-in history bookkeeping.

## Evidence

Seen on 13 Dec 2026 on a Mac Mini: an account's sign-in problem stayed open after it was signed in again and its usage read came back clean. Unit tests cover a clean read closing an open problem, a clean read with no problem opening nothing, and an unreadable credential leaving a problem open.
