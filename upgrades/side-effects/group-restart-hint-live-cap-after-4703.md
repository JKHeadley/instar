# Side-Effects Review — Group: restart refusal without a restart command, live session cap, one live session per topic, on main once group 48 (pull request 4703) has landed

**Version / slug:** `group-restart-hint-live-cap-after-4703`

**Change class:** correction — corrects: observed: an in-session restart refusal handed out a restart command that cancelled a running main check, a session cap change needed a restart, and two starts gave one topic two sessions — surface: in-session restart refusal, PATCH /config, session start

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The in-session restart refusal names no restart command, a session cap change applies at once, and a topic gets one live session | restart-hint-live-cap.md | Mini run on this code: unit 59 of 59, integration 13 of 13, none failed |

The member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **On main after group 48:** this group is committed on main once pull request 4703 has landed with its tested tree unchanged; it shares no path with that group, and its trace covers every source, test and script path it adds to that main.
- **Screened alone on main:** the member was screened on main 4d39a70b; groups 47 and 48 share no path with it, so the screened code is unchanged here.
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

**Reviewer:** Version Compatibility (non-author of the member), 14 Dec 04:31 PT, CONCUR: the group tree is exactly the member on the tested group 48 tree plus the group trace and record; member files byte-equal; no path shared with groups 47 or 48; the member differs from its screened tree only in records.
