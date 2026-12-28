# After a restart, letters that were caught on the way go out at once

## What Changed

After a restart of the server, letters between sessions that were caught on the way are handed over at once instead of after a full read of the store.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: the time from the start of the server to the last caught letter handed over, as the new line in the log says it, and the number of letters opened by then; reading only. On an invented store of 50,000 letters the last caught letter was handed over between a quarter and half a second after the start instead of 5 to 18 seconds, with about 350 letters opened by then instead of all of them. The cases drive the real store and the real router: the caught letters go first and the oldest among them first, a letter that is too old is not opened, one that the list does not name is still found by the full look, a list that is missing or broken changes nothing against today, and a letter written after the start is sent once.
