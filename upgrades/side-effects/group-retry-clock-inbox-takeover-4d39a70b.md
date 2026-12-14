# Side-Effects Review — Group: Telegram retry deadline test clock, bounded inbox read, single takeover of a dead restore lock, three members, on 4d39a70b

**Version / slug:** `group-retry-clock-inbox-takeover-4d39a70b`

**Change class:** correction — corrects: observed: on 13 Dec 2026 GET /messages/inbox timed out at 30 s on the Studio because every call read and parsed every stored envelope before paging, and on 14 Dec the shadow-install restore test saw two restores install after racing for a dead run's lock — surface: a session's inbox read (src/messaging/MessageStore.ts) and the restore helper's lock takeover (src/templates/scripts/instar-shadow-restore.mjs); the third member changes only a test clock

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| A limited inbox read stops once its page is settled | inbox-bounded-read.md | Mini run on this code: unit 590 of 590, integration 325 of 325, end to end 125 of 126 with one case skipped on main by design, none failed |
| The restore helper lets only one contender at a time take over a dead lock | shadow-restore-single-takeover.md | Mini run on this code: unit 148 of 148, integration 3 of 3, none failed |
| The Telegram retry deadline test checks both sides of the deadline with a controlled clock | held-telegram-retry-clock.md | Mini run on this code: the changed test file, 2 of 2, none failed |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Joined as one group:** the three members share no path, each sits directly on main 4d39a70b, and each was screened alone on that base; together they compose without conflict.
- **Records only differ from the screened trees:** only the inbox and restore review records and the inbox trace differ from the screened members.
- **Left out:** the guard anchor test split and the last verified main fix ride the next group, so this one does not wait for their receipts.

## Self-action
unbounded-self-action: none; the inbox read only stops earlier, the restore helper's single restore per agent is unchanged, and the test clock change runs only in tests.

## Signal vs authority
No gate on a user, session, tool or message; the restore helper's exit 3 refuses only its own internal restore, as before.

## Multi-machine posture
Machine-local: each machine reads its own message store and guards its own shadow install.

## Rollback cost
Revert the commit; each member can also be reverted alone, since they share no path.

## Seen before

- **Searched:** each member's own Seen before section, main's history since November for inbox paging and restore lock takeover, and the earlier group records on main.
- **Found:** 2026-12-08, the original restore change (pull request 4428) recorded the takeover race as a residual; no earlier change bounded the inbox read; the retry deadline test was last changed with the Telegram held-message work.
- **Differs:** this group removes the recorded takeover race, bounds the inbox read, and makes the retry deadline test check both sides of the deadline; none of the three was addressed by an earlier change.

## Second-pass review

**Reviewer:** Independent throughput reviewer (non-author), CONCUR. I verified all three screen reports, the unchanged inbox skip, the combined tree against the screened files, and the trace covering all nine source, test and script paths. The members share no changed path.
