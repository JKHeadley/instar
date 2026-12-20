# A Backup Request Waits for Its Backup

**Change class:** correction — corrects: observed: a request for a backup answered 408 after 30 seconds while the backup went on and succeeded — surface: how long POST /backups waits before it answers, with no change to the backup itself

## What this is

The agent can be asked to make a backup of its own files. The server answers when the backup is finished.

It gave every request 30 seconds. A backup on the Mac Studio takes up to 104 seconds. After 30 seconds the server answers "timed out", although the backup goes on and can succeed. A session could then start it again for no reason.

## What changes

The server now gives a backup request up to 15 minutes, like the request that installs an update. If an agent is set to a longer general limit, that one stays.

## What stays the same

The backup itself, and the limit for all other requests.

## How to undo it

Revert the change.


## Seen before

- **Searched:** the request time limits in middleware.ts and the history of POST /backups
- **Found:** the same fault in POST /updates/apply on 2026-11-21, corrected with its own entry in the same table
- **Differs:** this is the backup route; the general limit of 30 seconds stays for every route without an entry

## What to decide

No action is needed from the owner.
