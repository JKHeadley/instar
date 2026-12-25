# The record of blocking calls names who asks three shared helpers

## What Changed

The record of calls that hold the server now says who asks for the machine identity, a path check and the list of sessions.

## What to Tell Your User

Nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026 from 09:01 to 10:32 Pacific: 597,000 reads of the machine identity, 13.2 seconds, and 1,499,400 path checks, 7.7 seconds, all without an asker. Short calls are scaled up from samples. The function itself takes about 1.5 microseconds for such a name, before 2.1, measured alone on written call paths. Four new cases on written call paths: the direct asker is named for each of the three helpers; a helper asked by another of the three is named with the first caller outside them; longer names and the names for the terminal program stay as they are; without an asker the name stays as it was. The first two fail without the change.
