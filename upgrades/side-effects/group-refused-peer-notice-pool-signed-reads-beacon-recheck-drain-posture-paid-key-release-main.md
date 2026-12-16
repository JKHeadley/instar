# Side-Effects Review — Group: a refused peer message is never silent, pool reads use the signed mesh, a standby re-checks a commitment once a minute, feedback processing switched off on purpose is no longer reported as a failure, started sessions never inherit the paid API key, and a version-only release commit keeps local checks and main health

**Version / slug:** `group-refused-peer-notice-pool-signed-reads-beacon-recheck-drain-posture-paid-key-release-main`

**Change class:** correction — corrects: observed: six separate faults seen on 14, 15 and 16 Dec 2026, each named with its evidence in its own record — surface: the peer refusal notice, pool route reads, the PromiseBeacon standby check, the feedback drain posture, the spawn environment and the verification queue and main health across a release

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| A peer message refused by memory privacy is never silent: the refusal reaches a notice instead of staying unseen in the message store | refused-peer-notice.md | the six members in one union screen on the Mini on main, with the standing static test list, every test that names the dangerous-command guard or a hook template, every test that fakes child_process, the update-path test set, and every test that imports the local verification service, main health, release delta or service seams |
| Pool reads of another machine's own routes go over the signed mesh, so they stop being refused with 403 between machines that hold different API tokens | pool-route-get-signed-reads.md | the six members in one union screen on the Mini on main, with the standing static test list, every test that names the dangerous-command guard or a hook template, every test that fakes child_process, the update-path test set, and every test that imports the local verification service, main health, release delta or service seams |
| A machine that is not the speaker re-checks a commitment once a minute instead of every second, so its log stops growing by about 100 MB a day | beacon-standby-recheck.md | the six members in one union screen on the Mini on main, with the standing static test list, every test that names the dangerous-command guard or a hook template, every test that fakes child_process, the update-path test set, and every test that imports the local verification service, main health, release delta or service seams |
| Feedback processing switched off on purpose leaves the feedback drain dark instead of raising a failure | feedback-drain-processing-deliberately-off.md | the six members in one union screen on the Mini on main, with the standing static test list, every test that names the dangerous-command guard or a hook template, every test that fakes child_process, the update-path test set, and every test that imports the local verification service, main health, release delta or service seams |
| The server and the Claude sessions instar starts never inherit the paid API key from the tmux environment | metered-key-blanked-at-spawn.md | the six members in one union screen on the Mini on main, with the standing static test list, every test that names the dangerous-command guard or a hook template, every test that fakes child_process, the update-path test set, and every test that imports the local verification service, main health, release delta or service seams |
| A version-only commit after a stable release no longer retires a running change or queues another full main check, and keeps main health; any other change, an unverified parent or a stale baseline still gets the full check | release-main.md | the six members in one union screen on the Mini on main, with the standing static test list, every test that names the dangerous-command guard or a hook template, every test that fakes child_process, the update-path test set, and every test that imports the local verification service, main health, release delta or service seams |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** on main after group D landed; the refused-peer notice leads, the API-key change sits after pool-get because it was built on it; the release-check fix moved here from the following group so it ships one release earlier, and the dd guard change moved to that group (Chief decision, 16 Dec 2026)
- **Before READY:** the six members in one union screen on the Mini on main, with the standing static test list, every test that names the dangerous-command guard or a hook template, every test that fakes child_process, the update-path test set, and every test that imports the local verification service, main health, release delta or service seams

## Self-action
unbounded-self-action: none; none added: the refused-peer notice reports once per refused message, never for a probe, and at most 3 per sender and 20 overall per hour, the pool read only changes which channel carries an existing read, the beacon only waits longer between existing checks, the drain posture only reports an off-state as dark, the key blanking only removes a variable from a child environment, and the release check runs once per new main head and only skips a full check it would otherwise queue.

## Signal vs authority
No authority added: a refused peer message stays refused and is only reported, pool reads keep their existing permission and gain signing, the beacon keeps its speaker rule, the drain posture change only relabels a chosen off-state, the key blanking narrows what a child process can use, and the release check only selects an evidence check: it cannot override a changed base, an expired baseline, an unhealthy parent or any merge policy.

## Multi-machine posture
Each machine gets the changes with its next update. The pool read is between machines and uses the existing signed mesh; the beacon change applies to every machine that is not the speaker; the drain posture, the key blanking and the release check act only on this machine.

## Rollback cost
Revert the commit: a refused peer message is again silent, pool reads of another machine again get 403, a standby again re-checks every second and grows its log, feedback processing switched off on purpose again raises a drain failure, started sessions can again inherit the paid key from the tmux environment, and a version-only release commit again retires a running change and queues a full main check. Landing needs no restart; installing needs the normal restart.

## Seen before

- **Searched:** each member record, the threadline refusal path, the pool route reads, the PromiseBeacon speaker check, the feedback drain posture, the server and session spawn environment, the verification queue and main health release path, and the main history of the touched files
- **Found:** 14 to 16 Dec 2026: two refused peer replies left unseen, every pool route read refused with 403 between machines, a standby log growing by about 1,600 decisions every 2 minutes, a deliberate feedback off-state reported as a drain failure, the paid key in one machine tmux environment, and a stable release version commit that retired a running change and queued another full main check
- **Differs:** each member closes the one gap its record names, and no member changes another member's behaviour

## Second-pass review

**Reviewer:** Identity and Security Levels (independent, non-author of all six), 15 Dec 2026: CONCUR on the r2 composition on c27c669a, union tree 2441327a; replaying the six member diffs reproduced every intermediate tree and the union tree exactly, accounting for every changed line; the server keeps both probe checks, the signed pool wiring and the paid key handling; the pool and feedback edits occupy separate sections of AgentServer.ts and routes.ts. Carried to the revised composition 0b61d414 (tree 38dc973d) over 528066cf, 16 Dec 2026, non-author of the release member: CONCUR after verifying the exact 20-path swap (the dd guard member out, the release-check member in) and all 398 changed lines of the release member; no interaction with the spawn or pool changes; the runtime path through localVerifyWiring and serviceSeams is intact; all seven releaseDelta cases passed in a standalone assertion run, refusing any extra script, dependency, code, mode or truncated evidence; credit still requires the exact healthy green parent, a current lease, no baseline due and a live head recheck.
