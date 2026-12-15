# Side-Effects Review — Group: the held copy names every folder it keeps, and five tests stop waiting on the real clock or a fixed port or recounting their source

**Version / slug:** `group-held-copy-names-and-test-clocks`

**Change class:** correction — corrects: observed: in the held-copy reviews of 14 Dec 2026, a stat error other than not-found read as missing and a kept folder could go unnamed in the pass result, and four unit and end-to-end tests waited on the real clock or a fixed port, and on 14 Dec 2026 a console chats test counted fake-clock steps while waiting on real work and failed a full run under load — surface: the GET /updates/held-copy result names every folder the pass keeps and why, and test runtime only

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| When retirement keeps an older held copy, the pass result names the reason before and after the move; a stat error other than not-found reads as stat-failed instead of missing, and an unrecorded staging folder that cannot be read is kept and named; nothing kept before is removed now | held-in-service-copy-followup.md | the six members in one union screen on the Mini, composed on the group 61 head |
| The updater last-applied-version test advances its existing fake clock through two manual updates instead of waiting on the real clock | last-applied-version-clock.md | the six members in one union screen on the Mini, composed on the group 61 head |
| The framework name test reuses its independent source counts within one suite instead of recounting for each case | framework-count-reuse.md | the six members in one union screen on the Mini, composed on the group 61 head |
| The throwaway agent lifecycle test uses an assigned loopback port and checks that same port after exit, instead of a fixed port | throwaway-test-port.md | the six members in one union screen on the Mini, composed on the group 61 head |
| TriageOrchestrator and HealthChecker tests advance fake timers through their startup wait, pause and interval and check both sides of each boundary; the HealthChecker fixed-wait baseline entry is removed (total 334 to 332) | unit-fake-clock-triage-health.md | the six members in one union screen on the Mini, composed on the group 61 head |
| The console chats page and spawn resume tests wait for their real results with a real time limit, still moving the fake clock on each try, instead of counting a fixed number of fake-clock steps | fake-clock-waits-bounded-by-real-time.md | the six members in one union screen on the Mini, composed on the group 61 head |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** stacked on group 61 (pull request to come), which is stacked on main after group 60 landed; every member was built on the main before group 60 and shares no file with group 60 or group 61.
- **Before READY:** the six members in one union screen on the Mini, composed on the group 61 head
- **Sixth member:** the fake-clock waits fix joins this group because the same console chats wait failed the group 61 full run under load and this group runs that test on the next full run

## Self-action
unbounded-self-action: none; none added: the held-copy pass runs on the same schedule and removes nothing it kept before; the five test changes alter only how tests wait or count, and decide nothing in the product.

## Signal vs authority
No authority added: the held-copy result only names folders and reasons; the test changes decide nothing in the product.

## Multi-machine posture
Each machine gets the held-copy change with its next update and reports only its own folders; the test changes run wherever the tests run; nothing is shared between machines.

## Rollback cost
Revert the commit: the held-copy result goes back to its earlier wording and kept folders stay where they are; the tests go back to their earlier waits, the console chats and spawn resume waits go back to counted fake-clock steps and the fixed-wait baseline goes back to 334. Merging and installing need no restart beyond the normal one on install.

## Seen before

- **Searched:** the held-copy history on main and the fixed-wait ratchet baseline history
- **Found:** 14 Dec 2026, the held in-service copy first landed with a pass result that named removals only, and the fixed-wait ratchet baseline counted real waits in these test files, and a console chats test whose fake-clock loop ended before a real device signature finished
- **Differs:** the pass result now names every kept folder and why, and these tests advance fake timers, use an assigned port, or reuse one source count per suite instead of waiting or recounting, and the console chats and spawn resume waits are bounded by real time while each try still moves the fake clock

## Second-pass review

**Reviewer:** Gap Fixes (Echo), independent non-author: read the group 62 record, spec, body, commit message and the three overrides against members 58836a27, 20f8bf85, 8e28c399, 2606fa8d, 7857998e and 60453952; the group lines say what the six members do and no more; the overrides change only date words; CONCUR.
