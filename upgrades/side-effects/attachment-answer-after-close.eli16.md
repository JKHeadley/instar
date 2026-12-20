# An Attachment No Longer Blocks The Next One

**Change class:** correction — corrects: observed: the attachment route answered before it closed the file and freed the device's place, so an immediate second request was refused as busy — surface: an answer from the exact attachment route leaves after the file is closed, and a refusal also after the place is free

## What this is

In the app you can open photos and files from a conversation. The agent opens one per device at a time, so that a phone cannot tie up the machine.

## What went wrong

When the agent refused a file or finished sending one, it answered first and tidied up afterwards. If the phone asked again in that short moment, the agent said it was still busy.

## What changes

The agent now closes the file first and then finishes its answer. The limit of one file at a time stays.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the history of mobileAttachmentContentRoute.ts and our full-run journal since 1 December (499 finished runs)
- **Found:** 2026-12-01, #3807, which added the route; no earlier change to this file and no run whose final result names this test file
- **Differs:** this is the first correction of the order in which the route closes, frees and answers

## What to decide

No action is needed from the owner.
