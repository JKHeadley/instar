# Removing a phone says so when the record of it could not be saved

## What Changed

When a phone is removed and the signed record of it cannot be saved, the answer is "Removed here. The record was not saved yet; Instar tries again." (HTTP 202) instead of success.

## What to Tell Your User

If you remove a phone and its record could not be saved, the page tells you so. The phone is out on this computer at once. Instar tries to save the record again when it next starts, or when the removal is asked for once more.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Nothing was counted. That a failed write still gave "removed" was read in the code of the route. Five new cases use invented phones. A failed write gives the new answer, and the phone is refused at once. A second request writes the missing record with the time of the first removal. A record that belongs to another pairing with the same key does not count. Two cases pass without the change as well and guard what must stay: an old entry without a key is still removed with success, and removing twice writes one record. An existing end-to-end case removes a phone over the same route on a running server and stays green.
