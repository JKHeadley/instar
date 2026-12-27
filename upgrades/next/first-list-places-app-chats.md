# The first list after a server start shows app conversations in their place

## What Changed

After a server start, the first list for an owner that contains app conversations waits up to one second until the server knows their place.

## What to Tell Your User

After a restart, app conversations stand under the conversation they belong to from the first list on. If finding that out takes longer than a second, the list comes without the place, as before, and a later list has it.

## Summary of New Capabilities

None. The first list is corrected.

## Evidence

Nothing was measured on a live agent. How long the lookup takes with many conversations is not known; that is why the wait ends after one second. The unit case holds the lookup back: two readers wait briefly, get the list with the place still unknown, and the one shared lookup finishes afterwards and is used. The integration case reads the list once over the signed route: parent and child stand there at once. The end-to-end case starts the small test server for the phone app, which no longer prepares the answer in advance, and finds the parent in the first list.
