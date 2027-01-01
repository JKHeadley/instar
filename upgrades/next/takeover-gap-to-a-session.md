# A warning that no other computer could take over reaches a session first

## What Changed

Where the guard for a second computer is on and practice mode is off, a warning that no other computer could take over goes first to the session named in monitoring.singleMachineFailoverGap.reader. The owner hears only if the gap is still there an hour later. Ordinary agents do not have the guard on.

## What to Tell Your User

If your agent runs on several computers and none could take over, a session of the agent can now be told first and has an hour to repair it. You hear of it only if it is still wrong after that. This counts only where the guard is switched on, practice mode is off and a session has been named. Ordinary agents do not have it on yet, so nothing changes for you now.

## Summary of New Capabilities

The optional setting `monitoring.singleMachineFailoverGap.reader` names a session and its computer; where the guard is on and practice mode is off, that session hears first when no other computer could take over. `GET /pool/failover-gap` also shows `reader`, `letterAt`, `ownerDueAt`, `ownerAt`, `ownerUnavailable` and `repeatedAt`.

## Evidence

To be looked at after the installation: Machine Stewardship enters the reader, reads it back and has practice mode switched off on 7 January 2027, and one real or provoked gap is looked at on a test agent by 8 January 18:00. Until then it stays in practice mode and changes nothing for anybody. GET /pool/failover-gap shows whether a reader is set, when the letter was taken and when the owner would be told. The cases run the real guard and its wiring with an invented clock and an invented message path: the letter after fifteen minutes and the silence towards the owner; the one notice at the hour; a repair within the hour and a new gap after it; a refused, a thrown and an expired letter; a missing message path; a restart shortly before the hour; a repair while the server was off; no way to the owner; a change of the leading computer; a damaged note; an answer that comes after the gap has ended; and practice mode. One case reads the new fields from a running server. Not run: a letter between two real computers. That belongs to the look after the installation.
