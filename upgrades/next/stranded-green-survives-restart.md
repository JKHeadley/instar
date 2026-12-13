# A stranded green merge attempt survives a server restart

## What Changed

A green verification whose merge handoff was turned away because its posted status was not yet success is now written to a small state file beside the merge-hold marker. On boot, the verifier reads that file and puts back each entry that is still the pull request's latest successful record, so the green is offered again once main is healthy. Entries superseded by a newer record are dropped. Before this, the list lived only in memory and a restart between the refusal and main turning green lost the re-offer (pull request 4542 on 10 Dec 2026: stranded 12:48, restart 13:05, main green 13:51, never offered again).

## Evidence

Two focused cases were added to the stranded-green re-offer tests: a green stranded before a restart is re-offered by the new server once main is green, and an entry whose pull request has a newer record is not restored. They were not run by the author; the coordinator owns the test slot.

## What to Tell Your User

This internal repair keeps a passing change from being forgotten when the server restarts while it waits for main to recover. Once main is healthy again, the change is offered for merging as it would have been without the restart.

## Summary of New Capabilities

Stranded green merge attempts are kept on disk and restored at boot, so their re-offer after main turns green survives a restart.
