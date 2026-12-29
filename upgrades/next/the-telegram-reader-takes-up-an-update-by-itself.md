# The Telegram reader takes up an update by itself

## What Changed

After an update the Telegram reader starts itself anew in a quiet minute, so repairs of the reader take effect on every machine.

## What to Tell Your User

When Instar has been updated, the part that reads your Telegram messages now follows by itself within some minutes. You notice nothing of it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: for one day, on two machines, one new reader for each installation, no message taken twice, and the server process the same before and after. The cases run the real code of the reader: once after five quiet minutes; anew when the server restarts or is asked to; never while a message is taken, waits or was just handed on, or when the owner has switched it off; nothing when it is up to date; a message after the decision is left for the next reader; no fault report and no used-up restart. Tried on a throwaway agent with the real reader and server: an update was laid down, the new reader ran six minutes later, the server process stayed the same, both messages were taken in once, no second start followed and nothing was written to the chat about it.
