# Side-Effects Review — Group: a refused peer message is never silent, pool reads use the signed mesh, a standby re-checks a commitment once a minute, a dd read to /dev/null under a wrapper is allowed, feedback processing switched off on purpose is no longer reported as a failure, and started sessions never inherit the paid API key

**Version / slug:** `group-refused-peer-notice-pool-signed-reads-beacon-recheck-dd-null-read-drain-posture-paid-key`

**Change class:** correction — corrects: observed: six separate faults seen on 14 and 15 Dec 2026, each named with its evidence in its own record — surface: the peer refusal notice, pool route reads, the PromiseBeacon standby check, the dangerous-command guard, the feedback drain posture and the spawn environment

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| A peer message refused by memory privacy is never silent: the refusal reaches a notice instead of staying unseen in the message store | refused-peer-notice.md | the six members in one union screen on the Mini on the group D head, with the standing static test list, every test that names the dangerous-command guard or a hook template, every test that fakes child_process, and the update-path test set |
| Pool reads of another machine's own routes go over the signed mesh, so they stop being refused with 403 between machines that hold different API tokens | pool-route-get-signed-reads.md | the six members in one union screen on the Mini on the group D head, with the standing static test list, every test that names the dangerous-command guard or a hook template, every test that fakes child_process, and the update-path test set |
| A machine that is not the speaker re-checks a commitment once a minute instead of every second, so its log stops growing by about 100 MB an hour | beacon-standby-recheck.md | the six members in one union screen on the Mini on the group D head, with the standing static test list, every test that names the dangerous-command guard or a hook template, every test that fakes child_process, and the update-path test set |
| A dd read into /dev/null under a known pass-through wrapper is no longer refused by the command guard as catastrophic | dd-guard-null-read-under-wrapper.md | the six members in one union screen on the Mini on the group D head, with the standing static test list, every test that names the dangerous-command guard or a hook template, every test that fakes child_process, and the update-path test set |
| Feedback processing switched off on purpose leaves the feedback drain dark instead of raising a failure | feedback-drain-processing-deliberately-off.md | the six members in one union screen on the Mini on the group D head, with the standing static test list, every test that names the dangerous-command guard or a hook template, every test that fakes child_process, and the update-path test set |
| The server and the Claude sessions instar starts never inherit the paid API key from the tmux environment | metered-key-blanked-at-spawn.md | the six members in one union screen on the Mini on the group D head, with the standing static test list, every test that names the dangerous-command guard or a hook template, every test that fakes child_process, and the update-path test set |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** stacked on the published group D head, by the Chief of Staff ranking; the refused-peer notice leads, the API-key change sits after pool-get because it was built on it, and the dd guard change was rebased onto group D because it meets group D guard changes in the same files
- **Before READY:** the six members in one union screen on the Mini on the group D head, with the standing static test list, every test that names the dangerous-command guard or a hook template, every test that fakes child_process, and the update-path test set

## Self-action
unbounded-self-action: none; none added: the refused-peer notice reports once per refused message, the pool read only changes which channel carries an existing read, the beacon only waits longer between existing checks, the guard only allows one more read-only shape, the drain posture only reports an off-state as dark, and the key blanking only removes a variable from a child environment.

## Signal vs authority
No authority added: a refused peer message stays refused and is only reported, pool reads keep their existing permission and gain signing, the beacon keeps its speaker rule, the guard keeps its authority and classifies one shape correctly, the drain posture change only relabels a chosen off-state, and the key blanking narrows what a child process can use.

## Multi-machine posture
Each machine gets the changes with its next update. The pool read is between machines and uses the existing signed mesh; the beacon change applies to every machine that is not the speaker; the guard template is rewritten on update as built-in hooks always are; the drain posture and the key blanking act only on this machine.

## Rollback cost
Revert the commit: a refused peer message is again silent, pool reads of another machine again get 403, a standby again re-checks every second and grows its log, the guard again refuses the dd read under a wrapper, feedback processing switched off on purpose again raises a drain failure, and started sessions can again inherit the paid key from the tmux environment. Landing needs no restart; installing needs the normal restart.

## Seen before

- **Searched:** each member record, the threadline refusal path, the pool route reads, the PromiseBeacon speaker check, both dangerous-command guard copies, the feedback drain posture and the server and session spawn environment, and the main history of the touched files
- **Found:** 14 and 15 Dec 2026: two refused peer replies left unseen, every pool route read refused with 403 between machines, a standby log growing by about 1,600 decisions every 2 minutes, a Disk Steward probe refused as catastrophic, a deliberate feedback off-state reported as a drain failure, and the paid key in one machine tmux environment
- **Differs:** each member closes the one gap its record names, and no member changes another member's behaviour

## Second-pass review

**Reviewer:** Identity (non-author of all six, drain posture included), 15 Dec 2026: CONCUR on the six-member composition on 50dd5afa, union tree 49346ec7; the six diffs account for every changed line, the drain and signed pool edits touch separate sections of both shared files, the group D guard changes remain intact, and ServerSupervisor clears the inherited paid key before launching the shell
