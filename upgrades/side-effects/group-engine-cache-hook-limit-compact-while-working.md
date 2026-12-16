# Side-Effects Review — Group: read a reused session name afresh, give e2e setup hooks 60 seconds, and never compact a busy session

**Version / slug:** `group-engine-cache-hook-limit-compact-while-working`

**Change class:** correction — corrects: observed: three faults seen on 15 and 16 Dec 2026, each named with its evidence in its own record: messages left unsent after a session changed engine, two merge checks stopped by the 10-second e2e setup-hook default, and /compact typed into busy sessions — surface: messages to a session that changed engine, the e2e setup-hook limit, and context-wall recovery of a busy session

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| A session name reused under another engine (Claude to Codex or back) is read afresh, so messages to it are submitted and its silence notice names the right engine | engine-cache-respawn.md | the three members as one union on the release on the Mini: one full end-to-end lane, plus unit and integration for every member test file and the files that use the changed modules, the e2e setup-hook fixture proof, the standing static test list and both ratchets |
| End-to-end setup and teardown hooks get a bounded 60-second limit instead of the 10-second default, so a slow but healthy setup no longer fails an unrelated merge check | e2e-setup-hook-limit.md | the three members as one union on the release on the Mini: one full end-to-end lane, plus unit and integration for every member test file and the files that use the changed modules, the e2e setup-hook fixture proof, the standing static test list and both ratchets |
| Context-wall recovery never types /compact into, or restarts, a session that is mid-turn or whose screen cannot be read, so messages are not trapped behind a refused command | compact-while-working.md | the three members as one union on the release on the Mini: one full end-to-end lane, plus unit and integration for every member test file and the files that use the changed modules, the e2e setup-hook fixture proof, the standing static test list and both ratchets |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** on the 1.3.2219 release, ahead of group E by the Chief of Staff ruling of 16 Dec 2026, because the e2e setup-hook limit removes a cause of unrelated merge-check failures for every group after it
- **Before READY:** the three members as one union on the release on the Mini, with one full end-to-end lane, the member tests and their importers, and the setup-hook fixture proof

## Self-action
unbounded-self-action: none; none added: the engine read drops one cached entry before an existing creation step, the hook limit only changes a test-runner setting, and recovery now does less to a busy session (it waits or skips), never more.

## Signal vs authority
No authority added: the engine cache keeps its existing callers and only stops serving a stale engine, the hook limit is a test hang guard, and recovery keeps its existing triggers and only declines to act on a session that is mid-turn or unreadable.

## Multi-machine posture
Each machine gets the session and recovery changes with its next update; both act only on sessions on that machine. The hook limit applies wherever the e2e lane runs, on every verifying machine, from this commit on.

## Rollback cost
Revert the commit: a session that changed engine may again keep unsent messages and a misleading silence notice, e2e setup hooks again stop at 10 seconds, and context-wall recovery again types /compact into busy sessions. Landing needs no restart; installing needs the normal restart.

## Seen before

- **Searched:** each member record, the session creation and engine cache paths, every vitest config and shared setup for a hook limit, the verify run logs for hook timeouts, and the context-wall recovery path with its ceiling
- **Found:** 15 and 16 Dec 2026: a session moved from Claude to Codex under the same name left injected messages unsent; two merge checks failed on a 10-second setup-hook kill in unrelated e2e files; recovery typed /compact into three busy sessions and one refused it with 12 messages queued behind it
- **Differs:** each member closes the one gap its record names, the members touch no common file, and no member changes another member's behaviour

## Second-pass review

**Reviewer:** Increasing Throughput (non-author of all three members), 16 Dec 2026: CONCUR on composition e87b869f (tree 6dd86642) over 528066cf. I matched all 21 changed files byte for byte to the three disjoint member changes. Session creation forgets the reused name’s cached engine, only the end-to-end hook default moves to 60 seconds, and recovery checks for a readable idle screen before compaction and restart. Each corrects its own observed fault without changing the other two fixes. The two history edits in draft eccd614d affect records only. The correction classification and single-commit rollback with normal restart on installation are accurate. Carried to ae6058d3 (tree 7027c4e0), same day: CONCUR carries after verifying all 21 member files and confirming that the only change from e87b869f formats and annotates the polling catch without changing its behavior.
