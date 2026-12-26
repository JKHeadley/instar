# The list of undelivered messages no longer stops the server

## What Changed

Asking for the list of undelivered messages between agents no longer makes the server stand still while a large folder is read.

## What to Tell Your User

Nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The standstill was read in the server's own log on 26 December 2026. The new case counts how often the event loop turns while 2000 made-up messages are read; it measures no time. With 2000 made-up messages the event loop keeps turning while the list is read; on the old code it does not turn once. The order is the same, and so is the last page with limit and offset. A file that disappears between listing and reading is left out, and so is a broken one. The inbox still counts unreadable files, and its warning still falls back to zero when the folder does not exist.
