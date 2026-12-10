---
title: Per-topic stops
---
An owner's emergency stop (a Telegram stop, or a stop from the app) now ends only the conversation it was sent in: its session, its open yield obligation and that topic's queued revivals. It no longer pauses the whole revival queue, so other conversations' interrupted work still comes back. A chat request to "stop everything" is caught the same way and ends only that conversation, so never promise a whole-agent halt from chat. A stop from a team member, another agent or a forwarded message ends only its own conversation; tell them so.

The revival queue is no longer disabled for the life of the server. When it cannot take its lock it retries by itself, about once a minute and backing off to 15 minutes, and its disabled reason (`curl -H "Authorization: Bearer $AUTH" http://localhost:{{port}}/sessions/resume-queue`) says plainly whether it is retrying, needs a restart, or will not recover by itself. On a Mac the lock carries a hardware machine key, so a renamed Mac heals its own lock.

- While disabled, the same read shows `entriesUnloaded`, `onDiskEntryCount`, `onDiskPaused` and `refusedWhileDisabled` (sessions closed mid-work that it could not keep), and the cancel, requeue, resume and drain levers answer `409 queue-disabled`.
- A stop-all sent while the queue is disabled answers `pendingPause: "not-applied"`: the queue is not paused when it comes back, and only the emergency-stop flag file holds the stopped topics' entries.
- Before anyone deletes the lock by hand, check that no other server process or machine is using this agent's state folder. Removing a lock another live process holds lets two writers share one list.
