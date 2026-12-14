# Side-Effects Review — Group: a failed GitHub call says why in the merge watcher and local verifier journals; guidance on finding a peer reply; seven unit test files wait less

**Version / slug:** `group-journal-reasons-peer-reply-and-unit-clocks`

**Change class:** correction — corrects: observed: on 14 Dec 2026 a failed GitHub call on the merge path left no reason in the merge watcher and local verifier journals, two replies from another agent sat unread for eleven hours under memory privacy, and seven unit test files waited in real time or rebuilt inputs — surface: merge watcher and local verifier journal lines, one awareness entry, unit test time

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Four unit files coordinate real child processes by observed events instead of fixed waits and reuse recovery key fixtures; every case kept, real timeouts and real keys unchanged | real-process-unit-work.md | its four test files on the screen node and the Mini publisher's node |
| The Chats page test advances its clock and waits for signed reads instead of waiting in real time (weighted 42.2 s in Studio history) | console-chats-page-clock.md | its test file, three push-node runs; type check passed |
| The steward-restart test moves its fake clock past the 2 s restart pause (file 8.8 s in a unit-lane sample) | unit-time-steward-restart.md | its test file on the screen node and the Mini publisher's node; type check passed |
| One awareness entry explains how a session finds a peer agent's reply by thread, because under memory privacy a reply can be stored without being shown to any session | peer-reply-read-by-thread.md | the awareness and instructions tests on the screen node and the Mini publisher's node |
| The spawn resume-fallback test moves past the 3 s readiness delay on a bounded fake clock: file 9.55 s to 0.03 s | unit-time-spawn-resume-fallback.md | its test file, 5 of 5 on the push node and the Laptop; type check passed |
| A failed GitHub call or merge step writes why into the merge watcher and local verifier journals, and a later recovery is recorded too; record-only lines that nothing reads to decide | github-call-failure-journal.md | on the Mini publisher's node: all 792 cases across nine unit files passed, including the five changed files; the unchanged integration file passed all 21 cases |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Stacked on group 55:** composed on group 55's head (pull request 4712), on main after it lands; the journal member's parent, the re-offer change, is in group 55.
- **Shared files:** the six members share no file with each other; they merge onto group 55's head without conflict.
- **Before READY:** the Laptop will run the 31 ratchet tests and the Mini publisher's own node every changed test file, both on the composed tree; the record is final only when those receipts are in.

## Self-action
unbounded-self-action: none; none: no member adds an action that runs by itself; the journal member only writes lines when a call already failed; the rest are test files and one awareness sentence.

## Signal vs authority
The journal lines are a record for people and are read by nothing that decides; the awareness entry tells a session where to look and grants nothing. The test members change test files only.

## Multi-machine posture
Journal lines are written on whichever machine makes the call; nothing is shared or synced. The awareness entry ships to every agent through the normal instructions update. The test members are test files only.

## Rollback cost
Revert the commit. No state, no migration, no config; the journal lines are additive and read by nothing that decides.

## Seen before

- **Searched:** each member's own record and Studio test-time history
- **Found:** 14 Dec 2026, the merge watcher and local verifier journals recorded failed GitHub calls without their reason; 14 Dec 2026, two peer replies sat unread for eleven hours
- **Differs:** each member is new; none repeats an earlier change

## Second-pass review

**Reviewer:** Scaling, independent non-author, CONCUR on the six-member record. All 44 paths match. The journals record failures and recoveries without changing merge decisions, the guidance explains thread lookup and four members update seven unit files. Record review only.
