# Messages to Codex sessions are confirmed the older way again

<!-- bump: patch -->

## What Changed

On Codex, a part of my server checked whether each message had really been taken up. Codex has changed its notes since that part was tested, and it gave up on nearly every message. It is off until it has been repaired and tested again, and I use the older way in the meantime. Messages that were still waiting in its queue are closed when I start, and their senders are told.

## What to Tell Your User

If you use me with Codex, you may see one line after this update that asks you to send an earlier message again. It means that this message never reached me. If you no longer need it, you can ignore the line.

## Summary of New Capabilities

- None.

## Evidence

On one server the reader gave up on 16,584 of 16,667 messages between 21 November and 5 December, and 69 more were still waiting in its queue on 25 December. New cases check that the old trial no longer switches it on, that a newer one does, and that each waiting message is closed once and reported to its sender.
