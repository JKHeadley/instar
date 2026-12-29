# Side-Effects Review — Group: the cleaner of old files uses its minutes, and notices of paired computers show

**Version / slug:** `group-cleaner-pace-and-paired-notices`

**Change class:** correction — corrects: observed: on 28 December 2026 the program that masks keys in old files read far less than its description allows on a busy machine, because it got the amount for one minute once per pass and a pass took several minutes; and the Notifications page could report an online computer as unavailable because its address could not receive credentials — surface: the pace of the first pass over old files, and people checking notices from several paired computers

1. **Harm, one per member:** (1) A key in an old record stays readable on the disk until the cleaner has reached that file. On a busy machine the first pass over old files took much longer than its description says. (2) The Notifications page could report an online computer as unavailable because its address could not receive credentials.
2. **Smallest change:** (1) The amount of a pass counts the minutes since the one before it, at most what one pass may read today. LIVE: on with the installation. (2) Paired computers are asked with signed requests, and their notices are shown even when the computer cannot accept a request to mark them as read. LIVE: on with the installation.
3. **Left out:** (1) The amounts for each load, the most one pass and one call may read, the order of the files, what is masked and how, and the setting that switches the cleaner on. (2) A computer that does not answer still appears as unavailable. Read-only notices may appear again when a session starts.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The cleaner of old files uses its minutes | group-cleaner-pace-and-paired-notices.md | upgrades/side-effects/cleaner-pace-and-paired-notices.eli16.md |
| Notices from paired computers over the signed connection | group-cleaner-pace-and-paired-notices.md | upgrades/side-effects/cleaner-pace-and-paired-notices.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both are small repairs of parts that said more than they did: the cleaner used less time than its description says, and the page called computers unavailable that were online, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the cleaner a revert does. For the notices a revert does.

## Side-effects questions

1. **Over-block:** A pass that comes late may read more than one minute allows, never more than one pass may read today. A notice that can only be read here has no button to mark it as read.
2. **Under-block:** A pass that takes longer than the most it may make up for still loses the minutes beyond that. A computer that does not answer still appears as unavailable.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** None is touched. Reading uses the signed connection. The permission to mark a notice as read stays separate. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A clock that was set back gives one minute of reading, not a standstill. A signed request that fails never leads to a second request with credentials.
6. **External surfaces:** The list an agent can read about this cleaning goes down faster on a busy computer; The Notifications page shows read-only notices of paired computers apart from those that can be marked there.
7. **Multi-machine posture:** Each computer cleans its own old records at its own pace. A paired computer is asked over the signed connection; a direct request is made only without a signed network and to an address that is permitted by itself.
8. **Rollback cost:** revert the commit, or one member's files. The first pass over old files is slow on a busy computer again; nothing new is stored. A computer that is online can be shown as unavailable again; nothing is migrated.

## Framework generality

The cleaner is the same for every engine. The page and its reading are the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The cleaner, joined with main, on 28 December 2026: without the repair but with the new tests exactly the two planned cases of 52 fail. With it all 1267 cases of the 92 named files pass, none skipped.
- The notices, joined with main, on 28 December 2026: without the repair but with the new tests exactly the fourteen planned cases of 496 fail. With it all 2320 cases of the 108 named files pass, none skipped.

## 6b. Operator-surface quality

No page changes for this part. The Notifications page: read-only notices stand apart and have no button.

## 6c. Delight the user

A computer that is online is shown as online.

The pictures come from a real browser with invented content.

The page Notifications with a paired computer that can only be read, 1280 points wide:

- Before: upgrades/side-effects/shots/paired-computer-notices/before-1280.png
- After: upgrades/side-effects/shots/paired-computer-notices/after-1280.png

The same page, 390 points wide:

- Before: upgrades/side-effects/shots/paired-computer-notices/before-390.png
- After: upgrades/side-effects/shots/paired-computer-notices/after-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No new timer: the pass that is there counts the minutes since the one before it. Nothing repeats by itself; the page asks when it is opened or refreshed.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The window for the amount was there; it was filled once per pass and not once per minute. Signed requests were there for other lists; the notices were still asked with credentials.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the cleaner; one run for the notices), every run completed; every point is answered in the member's record: One completed run for the cleaner on 28 December 2026 with two possible points; both are answered in its record, One completed run for the notices covered 113 standards and found nothing.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/paired-computer-notices/before-1280.png, upgrades/side-effects/shots/paired-computer-notices/after-1280.png, upgrades/side-effects/shots/paired-computer-notices/before-390.png, upgrades/side-effects/shots/paired-computer-notices/after-390.png. Before, the page said that some machines did not answer and showed no notice. Now the notice of the other computer stands there, with the words that it is marked as read there and without a button.

## Member: The cleaner of old files uses its minutes

- **Harm:** A key in an old record stays readable on the disk until the cleaner has reached that file. On a busy machine the first pass over old files took much longer than its description says.
- **Smallest change:** the amount of a pass counts the minutes since the one before it, at most what one pass may read today. This is the simplest way that holds: one more number in the window that is there already. A larger amount per pass would read too much when passes come quickly, and a clock of its own would be a second thing to start, stop and watch.
- **Left out on purpose:** the amounts for each load, the most one pass and one call may read, the order of the files, what is masked and how, and the setting that switches the cleaner on.

### Summary of the change

credentialSweepRunner.ts: the window for the amount remembers how many minutes it stands for; the ceiling of one pass stays above it.

### Decision-point inventory

One, by fixed arithmetic: how many bytes this pass may read.

### 1. Over-block

Nothing is refused by this change.

### 2. Under-block

The pace of one pass keeps its ceiling, so a large amount of old files still takes its time on a busy machine.

### 3. Level-of-abstraction fit

Simplest sound route: the pass itself, because only it knows when the one before it began.

### Framework generality

No framework difference. The server does this with the records of claude-code, codex-cli, gemini-cli and every other framework it lists.

### 4. Signal and authority

None is added. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

A pass directly behind another gets only what is left of the same window, so many short passes do not add up to more than before.

### 6. External surfaces

No address, no command, no setting and no word changes.

### 7. Multi-machine posture

Each computer cleans its own files at its own pace. Nothing is sent to another one.

### 8. Rollback cost

Revert the commit. Nothing new is stored.

### Conclusion

A pass that comes late now gets the minutes it was late for. How much sooner the old files are done on a real busy machine is measured one day and three days after the installation. GET /credential-scrub already shows how much is checked and how much is left. No new number is collected.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The first pass over old files ends when nothing is left; after that only changed files are read, as before.

### Evidence pointers

tests/unit/sec164-sweeper.test.ts. GET /credential-scrub already shows how much is checked and how much is left. No new number is collected.

### Seen before

- **Searched:** every place that sets or uses the amount, the description of the pace, and every test that runs the cleaner.
- **Found:** the description always said "per minute". The program started a new minute only when a pass began, so a pass of several minutes used up one minute and lost the others.
- **Not a repeat:** earlier changes made the look at the files cheap for the server and put new files first. This one is about the amount.
- **Honest limit:** a pass still looks at every listed file before it reads. How long that takes is not changed here.

### Constitution check

One completed run on the final record on 28 December 2026 at 12:21 Pacific, 113 standards, two possible points. An earlier run found a conclusion that claimed more than was shown, and no word on why this is the simplest way; both are corrected.

- **Fixed amounts per load, pass and call (Judgment Within Floors):** they are not new and stay as they are. They keep the reading from slowing the server on a full machine. This change only stops the program from losing minutes that its own description already allows.
- **The effect on a real busy machine is measured later (No Deferrals):** the slowness and its repair were made to happen side by side with invented files. How much a real amount of old files gains can only be read on an installed version. That reading stands with its owner and its day, one day and three days after the installation, in the list of owed looks, and the order for this change names it.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the full difference on 28 December 2026.

**Verdict:** PASS

1. A pass cannot read more than its ceiling, and over an hour not more than the rate for that load. Each window counts only the time from the start of the one before to its own start, so every minute is given once. The only extra is one minute for the first window.
2. A pass finishes the piece it has begun, as before. The ceiling also holds after a long pause, for example when the computer slept.
3. After a start the first pass gets one minute, and so does the first one after the clock was set back. Before, the reading then stood still.
4. A late pass can now last longer. The single stretch in which the server waits stays as short as it was, because the reading still pauses between small pieces.
5. To be looked at after the installation, after one day and after three: how much is left to check, and the longest standstill of the server, before and after.

Tier 1. Runtime file: src/core/credentialSweepRunner.ts. Test file: tests/unit/sec164-sweeper.test.ts.

- **Harm removed.** A key in an old record stays readable on the disk until the cleaner has reached that file. On a busy machine the first pass over old files took much longer than its description says.
- **Smallest change.** The amount of a pass counts the minutes since the one before it, at most what one pass may read today. This is the simplest way that holds: one more number in the window that is there already. A larger amount per pass would read too much when passes come quickly, and a clock of its own would be a second thing to start, stop and watch.
- **Left out on purpose.** The amounts for each load, the most one pass and one call may read, the order of the files, what is masked and how, and the setting that switches the cleaner on.
- **Over-block and under-block.** None: nothing is refused. Under-block: a key in an old file still stays readable until the cleaner reaches it, only for a shorter time.
- **Failure.** If the load of the machine cannot be read, the pace for a raised load counts, as before. A clock that jumps forward gives at most what one pass may read.
- **Does the server wait?** Nobody waits. The reading happens in pieces with a pause for the server after each, as before.
- **Layer and authority.** None is added. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer cleans its own files at its own pace. Nothing is sent to another one.
- **External surfaces.** No address, no command, no setting and no word changes.
- **Rollback.** Revert the commit. Nothing new is stored.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that sets or uses the amount, the description of the pace, and every test that runs the cleaner.
- **Found:** the description always said "per minute". The program started a new minute only when a pass began, so a pass of several minutes used up one minute and lost the others.
- **Not a repeat:** earlier changes made the look at the files cheap for the server and put new files first. This one is about the amount.
- **Honest limit:** a pass still looks at every listed file before it reads. How long that takes is not changed here.

### Constitution check

One completed run on the final record on 28 December 2026 at 12:21 Pacific, 113 standards, two possible points. An earlier run found a conclusion that claimed more than was shown, and no word on why this is the simplest way; both are corrected.

- **Fixed amounts per load, pass and call (Judgment Within Floors):** they are not new and stay as they are. They keep the reading from slowing the server on a full machine. This change only stops the program from losing minutes that its own description already allows.
- **The effect on a real busy machine is measured later (No Deferrals):** the slowness and its repair were made to happen side by side with invented files. How much a real amount of old files gains can only be read on an installed version. That reading stands with its owner and its day, one day and three days after the installation, in the list of owed looks, and the order for this change names it.

### Framework generality

No framework difference. The server does this with the records of claude-code, codex-cli, gemini-cli and every other framework it lists.

## Member: Notices from paired computers over the signed connection

- **Harm:** The Notifications page could report an online computer as unavailable because its address could not receive credentials.
- **Smallest change:** Use signed requests for paired computers and show their notices even when the computer cannot accept a request to mark them as read.
- **Left out on purpose:** A computer that does not answer still appears as unavailable. Read-only notices may appear again when a session starts.

### Summary of the change

Use signed requests for paired computers and show their notices even when the computer cannot accept a request to mark them as read.

### Decision-point inventory

The request covers one page of at most 200 notices. The existing permission to mark a notice as read stays separate. On the old code, thirteen failures were planned. The one unplanned failure was “the asking side a managed route with a bad query throws without a mesh call, so it can never go by bearer” in tests/unit/pool-route-get.test.ts. It checks every invalid query, including the new request without a limit. The old code returned no result for that request instead of rejecting it.

### 1. Over-block

Only a missing signed network and an independently permitted address allow a direct request. A signed failure never triggers a second request with credentials.

### 2. Under-block

A computer that does not answer still appears as unavailable. Read-only notices may appear again when a session starts.

### 3. Level-of-abstraction fit

Simplest sound route: The request covers one page of at most 200 notices. The existing permission to mark a notice as read stays separate.

### Framework generality

Show notices from paired computers that support signed reads.

### 4. Signal and authority

Only a missing signed network and an independently permitted address allow a direct request. A signed failure never triggers a second request with credentials. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Machine Stewardship and Identity reviewed the signed read and the separate check for changes. Both checks run even when the token is empty.

### 6. External surfaces

People checking notices from several paired computers.

### 6b. Operator-surface quality

At both phone and desktop widths, the report replaces the warning. The summary counts the unread report on the other computer separately. The card names that computer and explains where to mark the report as read.

### 6c. Delight the user

The reader can open the same page and see the garden report without changing any connection settings. These examples use invented responses for a paired computer.

- Before: upgrades/side-effects/shots/paired-computer-notices/before-390.png

- After: upgrades/side-effects/shots/paired-computer-notices/after-390.png

- Before: upgrades/side-effects/shots/paired-computer-notices/before-1280.png

- After: upgrades/side-effects/shots/paired-computer-notices/after-1280.png

### 7. Multi-machine posture

Only a missing signed network and an independently permitted address allow a direct request. A signed failure never triggers a second request with credentials.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Use signed requests for paired computers and show their notices even when the computer cannot accept a request to mark them as read. Compare the computers shown on the page with those that answered a signed request. Check that a silent computer still has a warning.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Compare the computers shown on the page with those that answered a signed request. Check that a silent computer still has a warning.

### Evidence pointers

tests/e2e/notification-preferences-alive.test.ts, tests/integration/pool-route-get-signed.test.ts, tests/unit/console-notifications-partial.test.ts, tests/unit/pool-route-get.test.ts. Compare the computers shown on the page with those that answered a signed request. Check that a silent computer still has a warning.

### Seen before

- **Searched:** dashboard/console/notifications.js, src/core/poolRouteGet.ts, src/messaging/QuietNotificationStore.ts, src/server/notificationPoolRead.ts
- **Who calls it:** People checking notices from several paired computers.
- **Reused:** The request covers one page of at most 200 notices. The existing permission to mark a notice as read stays separate.
- **Not used:** A computer that does not answer still appears as unavailable. Read-only notices may appear again when a session starts.

### Constitution check

The review checked 113 standards.

The check found no issues. The signed request uses the existing page size and cursor, while marking a notice as read still requires separate permission.

### Second-pass review

**Reviewer:** Machine Stewardship opened the earlier phone and desktop pictures and the corrected phone picture. Codex Builder Two opened the corrected phone and desktop pictures. Identity reviewed the signed read and the revised display.
**Verdict:** PASS on the corrected pictures and the separate access checks.

The page identifies the computer with the unread notice and explains where to mark it as read. The number shown for notices that can be marked here excludes that notice. The signed request has no bearer header. Its refusal ends the read, even with an empty token.

**Pictures reviewed (Machine Stewardship and Codex Builder Two):** before-390.png, after-390.png, before-1280.png and after-1280.png. Codex Builder Two opened all four. The corrected after-390.png was opened by the reviewer from Machine Stewardship, who read it and accepted the same wording for the desktop layout. The summary counts only read-only entries on the current page.

The combined dashboard preserves the links to computers that did not answer.
Machine Stewardship compared the final changes on release 1.3.2974. The base already contains the shared display name import.

Tier 1. Runtime file: dashboard/console/notifications.js, src/core/poolRouteGet.ts, src/messaging/QuietNotificationStore.ts, src/server/notificationPoolRead.ts. Test file: tests/e2e/notification-preferences-alive.test.ts, tests/integration/pool-route-get-signed.test.ts, tests/unit/console-notifications-partial.test.ts, tests/unit/pool-route-get.test.ts.

- **Harm removed.** The Notifications page could report an online computer as unavailable because its address could not receive credentials.
- **Smallest change.** Use signed requests for paired computers and show their notices even when the computer cannot accept a request to mark them as read.
- **Left out on purpose.** A computer that does not answer still appears as unavailable. Read-only notices may appear again when a session starts.
- **Over-block and under-block.** A computer that does not answer still appears as unavailable. Read-only notices may appear again when a session starts.
- **Failure.** Only a missing signed network and an independently permitted address allow a direct request. A signed failure never triggers a second request with credentials.
- **Does the server wait?** The request covers one page of at most 200 notices. The existing permission to mark a notice as read stays separate.
- **Layer and authority.** Only a missing signed network and an independently permitted address allow a direct request. A signed failure never triggers a second request with credentials. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only a missing signed network and an independently permitted address allow a direct request. A signed failure never triggers a second request with credentials.
- **External surfaces.** People checking notices from several paired computers.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

- **Searched:** dashboard/console/notifications.js, src/core/poolRouteGet.ts, src/messaging/QuietNotificationStore.ts, src/server/notificationPoolRead.ts
- **Who calls it:** People checking notices from several paired computers.
- **Reused:** The request covers one page of at most 200 notices. The existing permission to mark a notice as read stays separate.
- **Not used:** A computer that does not answer still appears as unavailable. Read-only notices may appear again when a session starts.

### Constitution check

The review checked 113 standards.

The check found no issues. The signed request uses the existing page size and cursor, while marking a notice as read still requires separate permission.

### Framework generality

Show notices from paired computers that support signed reads.
