# A saved web message is not lost from view

<!-- bump: patch -->

## What Changed

Reading one saved message in the web chat starts again when the message was updated during the read. Before, the page was told that the message was gone.

## What to Tell Your User

If a message you wrote offline is waiting in the web chat, Resume and Remove now also work at the moment its state changes.

## Summary of New Capabilities

None.

## Evidence

A whole run of main 2ff29bd5 on a rented Linux machine, 2026-12-20: web-chat-durable-outbox-alive.test.ts stopped waiting after less than two seconds. It took the message as sent while it was still saved and its send had just begun. That fits this fault; the exact order of events in that run is not proven.
