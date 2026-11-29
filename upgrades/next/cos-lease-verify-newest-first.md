<!-- bump: patch -->

## What Changed

Reading the Chief of Staff's status no longer stalls the server. Every status read worked out the operator lease by verifying every lease renewal ever recorded: each check read a key file from disk and verified a signature, all on the server's main thread, and the list only grows. GET /capabilities triggers that read at every session start, and on the Mac Studio it held the server for about a second. The lease check now looks at renewals newest first and stops at the first one whose signature verifies. The answer is the same, because an older renewal can never outrank a newer valid one. The peer key is also cached for 30 seconds.

Taking a backup (POST /backups) also no longer freezes the server. The route copied the whole state directory on the server's main thread; on the Mac Studio's large state directory that held the server long enough for its supervisor to restart it (29 November, 11:28 PT). The copy now runs in the same worker thread the hourly feedback checkpoint already uses, and two backups requested together share one copy.

## What to Tell Your User

Starting a session no longer makes the agent's server pause while it re-checks the Chief of Staff's whole lease history. Taking a backup no longer freezes the server either. Together these were confirmed causes of the freezes and restarts seen on the Mac Studio.

## Summary of New Capabilities

None. A fix inside the existing Chief of Staff lease check.

## Evidence

On 2026-11-29, a CPU call-tree profile of the M5 server serving GET /capabilities showed 7.5% of samples in ChiefOfStaffLoop.status, then deriveLeaseExpiry, then verifyRenewal (a synchronous readFileSync and an Ed25519 verify per renewal). The endpoint took 1.1 to 2 s on the M5 and 0.9 s on the Studio, and held /health at about 0.5 s while it ran. A watched Studio session start the same day showed ed25519_verify among the busiest native frames during the stalls. New tests: a 500-renewal history now costs one signature check (it was 500); a newer invalid renewal is skipped and counted; the result matches the full scan for every input order; the key cache reads each machine key once per 30 s window. 46 of 46 tests in the file pass.


Backup: on 2026-11-29 the Studio server log's last line before a 90 s silence and a supervisor restart was BackupManager's own 'Skipping blocked file in directory copy' at 11:27:49 PT, from a manual POST /backups. New tests cover the worker hand-off with the manual trigger, single-flight sharing, failure cleanup, and that the route never calls the synchronous createSnapshot (27 of 27 with the staged-sources suite).
