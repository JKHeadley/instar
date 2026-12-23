# Side-Effects Review — Group: a repeated shared-conversations warning is written once per cause in 15 minutes

**Version / slug:** `group-graph-report-throttle`

**Change class:** correction — corrects: observed: on 2026-12-23 the server wrote the warning owned-custody-member-pin-pending 1212 times in 98 minutes, and 99 of the 100 entries in its fault list were from this feature — surface: the server's list of recent faults

1. **Harm:** the fault list keeps 100 entries. One warning filled it, so it reached back 8 minutes. Of the 12 other warnings in the same 98 minutes, one was still in it.
2. **Smallest change:** `report()` in `src/server/ConversationGraphDefault.ts` asks the limiter that already exists in the file, with reason and detail as the key.
3. **Left out:** why the member does not take the pin; the machine and cause in that entry (they are not in it today, and the log names a changed cause); a general limit in the reporter for every feature.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Every warning of shared conversations is written once per cause and detail in 15 minutes | group-graph-report-throttle.md | upgrades/side-effects/graph-report-throttle.eli16.md |

This group has one member. It names its reviewer and records its decision points and rollback.

## Summary

Tier 1: five lines in one source file and one end-to-end test file. A revert undoes it; nothing is saved.

## Decision points

- **Base:** 003fec91. The source file is identical on main 19830a7a.
- **Which setting removes it?** None. The limiter's window is a constant.
- **Key: reason and detail.** On the reason alone, a second machine or a change from unconfirmed to refused would stay hidden for up to 15 minutes. Asked for by the reviewer, and tested.
- **The discovery warning passes two limiters,** its own per machine and this one. If a repeat fell due within microseconds of the window's end, this one could drop it and the next would come 15 minutes later. Accepted: a first warning is never affected.

- **No count is kept** of how often a warning was left out. It is no longer visible how often the same fault came within 15 minutes.
- **Constitution check:** one run on the draft, 111 standards, 3 advisory notes, no code change; the answers are in the pull request text.

## Side-effects questions

1. **Over-block:** the same warning about a second machine is left out where the entry names no machine. Such entries were identical before.
2. **Under-block:** other features can still flood the list.
3. **Level of abstraction:** the feature limits its own warnings, as it already did for one of them.
4. **Signal vs authority:** a record only; no decision reads the count.
5. **Interactions:** the health check counts faults of the last 30 minutes, so a lasting fault still shows. A fault that comes back within 15 minutes is not written again, so if it then stops, the health check can drop it up to 15 minutes sooner than today.
6. **External surfaces:** fewer lines in the server log and the fault list. No message to a person changes.
7. **Multi-machine posture:** machine-local by design. Each machine limits its own list.
8. **Rollback cost:** revert the commit.

## Self-action

unbounded-self-action: closure n/a. Nothing new repeats; an existing repeat writes less.

## Seen before

- **Searched:** the warning's name in pull requests, the history of the source file, open changes on the same file (2026-12-23).
- **Found:** #4104 (29 November) added the limiter for the discovery warning after the same harm and left the other warnings as they were.
- **Differs:** the same limiter, now for all warnings of the feature.

## Tests

`tests/e2e/conversation-graph-report-throttle-alive.test.ts`, 3 tests, run on the Studio: 3 pass with the change, 2 fail without it. They use the real object, the real reporter and the real list on disk. They call the object's report step directly; no second machine is paired.

## Second-pass review

**Reviewer:** Echo's session for real asks to the owner, not the author. Before the build it confirmed the harm in the log and asked for reason and detail as the key and for tests through `report()` itself. Its verdict on the frozen package is given with the hand-in.
