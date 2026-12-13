<!-- bump: patch -->
## What Changed
An owner's emergency stop (a Telegram stop, or a stop from the app) now ends only the conversation it was sent in: that conversation's session, its open yield obligation and its queued revivals. It no longer pauses the whole revival queue, so other conversations' interrupted work keeps coming back. A queue still holding one of the old queue-wide emergency pauses lifts it the next time it takes its lock, crediting each waiting entry for the time it actually spent paused. A deliberate `autonomous stop-all` still pauses the queue, as before.

The revival queue's lock now carries a hardware machine key on macOS (an HMAC of the machine's platform UUID, keyed by the agent name; the raw device id is never stored), plus a per-acquire token and the holder's start time. A renamed Mac is recognised as the same machine and heals its own lock; a lock copied from another machine never matches. Locks are published atomically, a reused process id is recognised at boot, and a lock is only removed by the process that wrote it.

A queue that cannot take its lock is no longer disabled for the life of the server. The drainer's tick retries it (one cheap check per tick; a full attempt when the lock changes to one it can take, or when a backoff of one tick doubling to 15 minutes expires), and the first successful acquire builds the rest of the queue block. While disabled, the queue never writes its state file, so a stop-all can no longer erase the waiting list; the cancel, requeue, resume and drain routes answer `409 queue-disabled`; the read route reports what is on disk; and every disabled reason is a plain sentence with no hostname, path or deletion instruction. A failed write is reported as failed (`503`, retryable) and retried, instead of being treated as done.

## What to Tell Your User
When you send an emergency stop in one conversation, it now stops only that conversation. Work that was interrupted in your other conversations still comes back on its own, which it did not always do before. If your Mac's name changes, the part of me that brings interrupted work back now heals itself instead of switching off until someone notices.

## Summary of New Capabilities
- An emergency stop ends only its own conversation; old queue-wide emergency pauses are lifted automatically.
- The revival queue retries its lock by itself and explains plainly when it cannot recover.
- The read of the revival queue shows `entriesUnloaded`, `onDiskEntryCount`, `onDiskPaused`, `onDiskPauseReason`, `refusedWhileDisabled`, `persistFailing` and `drainBlockedBy`.
- A stop-all answers `flagWritten`, and `pendingPause` when the pause was not applied or is held only in memory.

## Evidence
Not yet run: the unit, integration and end-to-end tests written for this change have not been executed on a booked machine slot.
