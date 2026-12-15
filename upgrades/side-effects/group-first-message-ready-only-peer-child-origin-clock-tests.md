# Side-Effects Review — Group: the first message of a session is typed only on the ready prompt, a running local verify can take one dependent on the preferred peer, and three tests stop waiting or writing the real home

**Version / slug:** `group-first-message-ready-only-peer-child-origin-clock-tests`

**Change class:** capability — ladder: not applicable: one change ships off behind monitoring.localVerify.routineMainDispatch.allowPeerStackOnLocal, grouped with two corrections and one test-only change each named in its own record

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The first message of a starting session is typed only when one capture of the pane reads as the ready prompt, and Enter is pressed only on positive evidence that the input holds the message, so an unrecognised screen is refused, nothing is typed, and the pending message is kept | first-message-ready-only.md | the four members in one union screen on the Mini on the group A head, with the standing static test list and every test that names a hook template |
| With allowPeerStackOnLocal on, a running local verify attempt can admit one dependent on the preferred peer, so a booked gap no longer leaves that peer idle | local-parent-peer-child.md | the four members in one union screen on the Mini on the group A head, with the standing static test list and every test that names a hook template |
| The Telegram origin stage deadline tests simulate slow recording stages on a fake clock instead of waiting in real time; the fixed-wait baseline goes from 332 to 331 | origin-stage-clock.md | the four members in one union screen on the Mini on the group A head, with the standing static test list and every test that names a hook template |
| The drop pickup and single-store tests use the existing per-file private home instead of writing into the real home | two-run-test-collisions.md | the four members in one union screen on the Mini on the group A head, with the standing static test list and every test that names a hook template |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** stacked on the published group A head after it landed, by readiness; the first-message check joins from the session-stall fix; the session hooks change and the refused-peer notice move to later groups, the first for a hook output fault and the second for a store contract revision
- **Before READY:** the four members in one union screen on the Mini on the group A head, with the standing static test list and every test that names a hook template

## Self-action
unbounded-self-action: none; none added: the first-message check only ever moves toward not typing and adds no key press, and the peer child adds no retry, timer or persistent action.

## Signal vs authority
No authority added: the first-message check only reads the pane and refuses, the peer child grants no merge credit and signed results still need the independent promotion proof, and the tests change only test runtime.

## Multi-machine posture
Each machine gets the changes with its next update; only the preferred configured peer may take the one child, under the existing health, lease, version, reservation and gap checks.

## Rollback cost
Revert the commit, or set only allowPeerStackOnLocal to false to stop new peer children; a starting session again types its first message after the settle wait or a readiness timeout, and the tests go back to their earlier waits and homes, with the fixed-wait baseline back at 332. Merging needs no restart; installing needs the normal restart. No migration.

## Seen before

- **Searched:** each member record, the first-message write paths in the session manager and the coordinator events for pull request 4719
- **Found:** 14 Dec 2026: a resumed session quit many times on an account-owner screen that got the first message and its Enter, a booked gap left the preferred machine idle after release, a deadline test spent about 25 seconds of real time, and two tests wrote into the real home
- **Differs:** each member closes the one gap its record names, and no member changes another member's behaviour

## Second-pass review

**Reviewer:** Gap Fixes (non-author of the group record and of all four members), CONCUR on the composition of first-message-ready-only (safeguard 1, tree d58d4c5e), local-parent-peer-child (161e34d6), origin-stage-clock (6ca66116) and two-run-test-collisions (6e3afff5).
