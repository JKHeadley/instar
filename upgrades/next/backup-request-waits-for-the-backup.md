# A backup request waits for its backup

<!-- bump: patch -->

## What Changed

`POST /backups` answers when the backup is finished, but the general limit for a request is 30 seconds. After that the server answered 408 while the backup went on. The route now has 15 minutes (`BACKUP_ROUTE_TIMEOUT_MS` in `src/server/middleware.ts`), like the request that installs an update. A longer configured `requestTimeoutMs` is kept. The backup itself and every other request limit are unchanged.

## What to Tell Your User

Nothing changes that you will see. When I make a backup, the server no longer stops waiting for it after 30 seconds.

## Summary of New Capabilities

None. The backup request waits long enough for its answer.

## Evidence

Mac Studio, 2026-12-20, six backups from the start time in their names to their finished manifests: 24, 31, 67, 74, 78 and 104 seconds. Five of the six were longer than the old limit.
