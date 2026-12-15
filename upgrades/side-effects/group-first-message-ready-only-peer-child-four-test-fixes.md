# Side-Effects Review — Group: the first message of a session is typed only on the ready prompt, a running local verify can take one dependent on the preferred peer, and five tests stop waiting, writing the real home or failing on load

**Version / slug:** `group-first-message-ready-only-peer-child-four-test-fixes`

**Change class:** capability — ladder: not applicable: one change ships off behind monitoring.localVerify.routineMainDispatch.allowPeerStackOnLocal, grouped with two corrections and three test-only changes each named in its own record

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The first message of a starting session is typed only when one capture of the pane reads as the ready prompt, and Enter is pressed only on positive evidence that the input holds the message, so an unrecognised screen is refused, nothing is typed, and the pending message is kept | first-message-ready-only.md | the six members in one union screen on the Mini on cdc9d4bd, with the standing static test list, every test that names a hook template, the claim-intercept set and every test that names the dangerous-command guard |
| With allowPeerStackOnLocal on, a running local verify attempt can admit one dependent on the preferred peer, so a booked gap no longer leaves that peer idle | local-parent-peer-child.md | the six members in one union screen on the Mini on cdc9d4bd, with the standing static test list, every test that names a hook template, the claim-intercept set and every test that names the dangerous-command guard |
| The Telegram origin stage deadline tests simulate slow recording stages on a fake clock instead of waiting in real time; the fixed-wait baseline goes from 332 to 331 | origin-stage-clock.md | the six members in one union screen on the Mini on cdc9d4bd, with the standing static test list, every test that names a hook template, the claim-intercept set and every test that names the dangerous-command guard |
| The drop pickup and single-store tests use the existing per-file private home instead of writing into the real home | two-run-test-collisions.md | the six members in one union screen on the Mini on cdc9d4bd, with the standing static test list, every test that names a hook template, the claim-intercept set and every test that names the dangerous-command guard |
| The claim-intercept hook tests scale every hook time limit with machine load, and a hook stopped by its limit fails naming the limit or signal instead of reading as exit 1 | claim-hook-deadline-scaled.md | the six members in one union screen on the Mini on cdc9d4bd, with the standing static test list, every test that names a hook template, the claim-intercept set and every test that names the dangerous-command guard |
| The guard's hung checks lookup test allows the engine limit plus a stated 1500 ms scheduling margin, and a new fixed case checks that the guard's own lookup deadline stays below the engine limit | guard-hung-lookup-timing-margin.md | the six members in one union screen on the Mini on cdc9d4bd, with the standing static test list, every test that names a hook template, the claim-intercept set and every test that names the dangerous-command guard |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** on main; the first-message check joins from the session-stall fix; the two test timing fixes joined this group after its full run failed twice on fixed test time limits under load, so one fresh run covers all six; the session hooks change and the refused-peer notice move to later groups, the first for a hook output fault and the second for a store contract revision
- **Before READY:** the six members in one union screen on the Mini on cdc9d4bd, with the standing static test list, every test that names a hook template, the claim-intercept set and every test that names the dangerous-command guard

## Self-action
unbounded-self-action: none; none added: the first-message check only ever moves toward not typing and adds no key press, and the peer child adds no retry, timer or persistent action.

## Signal vs authority
No authority added: the first-message check only reads the pane and refuses, the peer child grants no merge credit and signed results still need the independent promotion proof, and the tests change only test runtime and test bounds.

## Multi-machine posture
Each machine gets the changes with its next update; only the preferred configured peer may take the one child, under the existing health, lease, version, reservation and gap checks.

## Rollback cost
Revert the commit, or set only allowPeerStackOnLocal to false to stop new peer children; a starting session again types its first message after the settle wait or a readiness timeout, and the tests go back to their earlier waits, homes and fixed time limits, with the fixed-wait baseline back at 332. Merging needs no restart; installing needs the normal restart. No migration.

## Seen before

- **Searched:** each member record, the first-message write paths in the session manager and the coordinator events for pull request 4719
- **Found:** 14 and 15 Dec 2026: a resumed session quit many times on an account-owner screen that got the first message and its Enter, a booked gap left the preferred machine idle after release, a deadline test spent about 25 seconds of real time, two tests wrote into the real home, and two full runs of this group failed only on fixed test time limits under load (a hook test at 3 s, a guard test at 5 s)
- **Differs:** each member closes the one gap its record names, and no member changes another member's behaviour

## Second-pass review

**Reviewer:** Gap Fixes (non-author of the group record and of all six members), CONCUR on the composition of first-message-ready-only (6aa41546, tree d58d4c5e), local-parent-peer-child (161e34d6), origin-stage-clock (6ca66116), two-run-test-collisions (6e3afff5), claim-hook-deadline-scaled (2ac3d676) and guard-hung-lookup-timing-margin (53285598), on union 32b9d77b (tree 80b7a3dd): the two added members change only test files, and the guard test's wider wall-clock bound is paired with a new fixed check that the guard's own lookup deadline stays below the 5-second engine limit.
