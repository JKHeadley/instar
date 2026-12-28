# Sessions and search keep moving when a machine stops answering

## What Changed

After two missed deadlines, the next request waits only briefly for that machine and lists it among the missing machines. A successful response brings it back.

## What to Tell Your User

Sessions and search keep moving when a machine stops answering. Suppose you are looking for a conversation from another room. One computer has gone to sleep. You can still see matches from the computers that answered, and you can tell where the search could not look.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The verification plan has 4 named failures on the old code, 306 files in list-G2.txt and 125 additional files in joined-owed.txt. The regression cases cover both search modes, repeated missed deadlines, an empty result from the absent machine and its return.
