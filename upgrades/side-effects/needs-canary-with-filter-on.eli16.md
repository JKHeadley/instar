# The Self-Check of the Needs-You List Also Runs With the Filter On

**Change class:** correction — corrects: observed: with the owner-admission filter on, the hourly Needs-you canary was never scheduled and GET /needs/canary answered 503, so a broken list would have raised no notice — surface: the canary runs with the filter on or off, and with it on checks both list formats

## What this is

The Needs-you list shows everything that waits on the owner. Once an hour the server tests it: it slips in one made-up item, reads the list the normal way and looks for that item. If it is missing twice in a row, the server raises one notice. Nobody ever sees the made-up item.

## What went wrong

The list has a filter that hides work the agent does itself. When that filter was on, the server did not start the hourly test at all. A broken list would have gone unnoticed exactly when the filter decides what is shown.

## What changes

The test now runs with the filter on or off. With the filter on there are two versions of the list, one for the console and one for older apps, so the test checks both. If one of them loses the item, that counts as a miss.

## How to undo it

Revert the change. No setting and no stored data changes.

## Seen before

- **Searched:** the history of the self-check and changes that name it
- **Found:** #3192 added the self-check; #3866 added the filter and left the self-check out while it is on, because it could not read the newer format
- **Differs:** this change teaches it that format

## What to decide

No action is needed from the owner.
