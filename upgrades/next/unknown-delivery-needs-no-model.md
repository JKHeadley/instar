# An uncertain Telegram delivery is noted by code; no model is asked for a sentence

## What Changed

When Telegram may or may not have received a message, the note on it is now one sentence written by code, with the reason beside it. No model is asked any more. The delivery stays unknown and is not sent again. The entry telegram-origin-recovery is gone from the registers of model questions.

## What to Tell Your User

If your agent cannot tell whether a message arrived, it no longer spends a model call on a guess. You are told about it as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Counted in the call record between 26 November and 26 December 2026: 275 calls ran out of time and 13 failed in another way. What the model was given was read in the source: the id of the message and the reason code. After a connection breaks during a send, the note is closed with the sentence, the delivery stays unknown, nothing is waiting to be sent again, and the network was used once. The same holds when nothing at all writes a note: a missing supervisor does not allow a recovery.
