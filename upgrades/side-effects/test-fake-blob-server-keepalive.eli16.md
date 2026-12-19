# A Fake Storage Server in Three Tests Keeps Its Connections Open

**Change class:** capability — ladder: not applicable: no config flag, the fake blob server used by three feedback e2e tests holds keep-alive sockets open like the other fixture servers

## What this is

Three tests start a pretend file-storage server and check that reports flow through it. On a busy test machine, the server's connection could close itself after 5 idle seconds just as the program was reusing it. The first fetch then failed, and the test gave up waiting. Another set of tests already had the same problem and a small helper that fixes it.

## What changes

The pretend server uses that same helper: its connections stay open during the test and are all closed at the end. The tests' checks are the same.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the existing helper.
- **Found:** it was added for other test servers on 12 Dec.
- **Differs:** this applies it to one more.

## What to decide

No action is needed from the owner.
