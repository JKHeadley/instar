# Side-Effects Review — Group: restart refusal without a restart command, live session cap, one live session per topic, on main after group 48 landed (re-cut)

**Version / slug:** `group-restart-hint-live-cap-v4`

**Change class:** correction — corrects: observed: an in-session restart refusal handed out a restart command that cancelled a running main check, a session cap change needed a restart, and two starts gave one topic two sessions — surface: in-session restart refusal, PATCH /config, session start

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The in-session restart refusal names no restart command, a session cap change applies at once, and a topic gets one live session | restart-hint-live-cap.md | Laptop run on this code on main 30189f84: unit 64 of 64 (the ratchet test included), integration 13 of 13, none failed |

The member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **On main after group 48, re-cut:** committed directly on main 30189f84 (group 48 landed with its tested tree unchanged). The first cut (pull request 4704) failed the whole-source ratchet: the member's test listed two of its own temporary folders, and the ratchet counts a file that lists folders and names the src folder as a whole-source scan. Version 4 checks those folders by modification time instead, so the test lists no folder; the ratchet test itself was run on this composed tree before publish.
- **Screened on this group's own parent:** the member was committed and screened directly on main 30189f84, with the whole-source ratchet test in the screen, so the screened code is the code here.
- **One member alone:** it changes session start, the config route and the server command, so it rides apart from the verifier change.

## Self-action
unbounded-self-action: none; the change removes a printed restart command, applies a validated cap value at once, and refuses a second start for a topic that already has a live session. 

## Signal vs authority
The restart refusal makes the same decision as before with different text; the topic check refuses on a recorded fact (a live session with the same topic id), not a judgment.

## Multi-machine posture
Machine-local: the run-state read, the cap and the session records are each machine's own.

## Rollback cost
Revert the commit. No state, no migration, no config.

## Seen before

- **Searched:** the member's own Seen before section, main's history for SessionServerGuard, liveSessionForTopic and topic-has-session, and the earlier group records on main.
- **Found:** 2026-12-11, a session followed the printed restart command and cancelled a running main check; no earlier change removed that command, applied the cap live, or checked a topic for a live session under any name.
- **Differs:** this group removes the command, applies the cap at once, and refuses a second live session for one topic.

## Second-pass review

**Reviewer:** Small Failures (non-author), 14 Dec 05:04 PT, CONCUR on the v4 patch ea5212c5: the read-only proof checks the same two folders as before by modification time, read immediately before and after the call, which fails on any entry added or removed (create-then-delete included) on the lanes' macOS filesystems; parent-folder writes were uncovered before and remain so.
