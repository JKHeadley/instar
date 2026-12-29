# An unknown word in the lists of promises and orders is refused

## What Changed

The list of promises can be asked for each status, and both lists, promises and orders, say so when a word is unknown.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Nothing new is counted. The refusal itself is the sign. Five new unit cases, one new line in the case for the list of orders, and two new lines in the case that walks through the running server. With two invented promises, one open and one closed, each status gives only its own row, on this machine and over all machines. "open", "Active", an empty word and two words with a comma are refused with the list of words. Before the change all of them gave both promises. The list of orders refuses "pending" and names its four words.
