# Two New Reference Pages for the Safety and Session Parts of Instar

**Change class:** capability — ladder: not applicable: documentation pages only, no code, test or config change

## What this is

Instar's documentation has an automatic check that counts how many of the program's parts the docs describe. On main it had slipped just under its minimum for one kind of part, so that check was failing for every change.

## What changes

Two new reference pages describe 59 parts: the ones that guard risky git and file operations, keep audit records, watch sessions, review outgoing messages and store secrets. Each description comes from the part's own source comments. The count is now back above the minimum, with some room. The minimum itself is unchanged.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the existing reference pages.
- **Found:** two pages already describe parts this way.
- **Differs:** these cover different parts.

## What to decide

No action is needed from the owner.
