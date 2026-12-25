<!-- bump: patch -->
## What Changed

A bulk import used to log only how many memories it had added. Recovery could then lose the imported facts and their relationships. Imports now record the facts and links themselves. On the first opening of an existing store, the server checks for missing records and adds them to its recovery journal.

POST /semantic/rebuild with no body now fills gaps by default. A caller can request a full check with `{"full":true}`. If the journal is missing a current fact or link, the check stops and explains why. It leaves the existing memory alone.

## What to Tell Your User

Imported facts and links now have recovery records. Automatic recovery still skips journals larger than 50 MiB. A larger journal still needs a manual recovery after damage. Evidence added later with addEvidence is still outside replay. If your recovery file is incomplete, you keep the memories already on this machine.

## Summary of New Capabilities

This corrects the existing import and recovery paths. No new setting is needed.

## Evidence

On 25 December 2026 a disposable database held two facts. Only one survived a full rebuild. The same thing happened after damage to the database. The original damaged file was preserved in that trial.

Fixes report fb-d7a0454f-a53
