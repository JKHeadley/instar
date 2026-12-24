# A stored-message receipt says what the database did

## What Changed

When the message database keeps no row for a message, the row writer reports a counted refusal instead of "stored", and a log import no longer counts it as imported.

## What to Tell Your User

Nothing you need to do. If a message ever could not be stored in my memory, it is reported instead of going missing silently.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Two test cases that fail without the change.
