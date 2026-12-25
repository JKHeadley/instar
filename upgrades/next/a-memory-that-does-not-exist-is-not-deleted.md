# A memory that does not exist is no longer reported as deleted

## What Changed

Asking the server to forget, verify, replace or connect a memory that does not exist was answered as done. It is now answered with "Entity not found".

## What to Tell Your User

If you ask your agent to forget something and it picks a wrong entry number, it now notices that nothing was deleted and can look for the right entry, instead of telling you it is done.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Reported by two agents. On an empty test database all four requests accepted an id that does not exist. A new test sends five such requests and checks the answer and that no memory and no link changed.
