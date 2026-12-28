# Side-Effects Review — Group: a work card opens from its chat, stalled projects are tried again within four hours

**Version / slug:** `group-card-opens-from-chat-stalled-projects-retry`

**Change class:** correction — corrects: observed: a reader who had followed a work card into its conversation had to look for the card again; a project with a ready step could wait a day between attempts, and in the end its owner was asked to restart it although no decision was needed; existing routes and exported components had no entry in the reference — surface: the head of a conversation and the card on the work board and the timing of attempts for a project that stands still and two reference pages, for the server and for the components

1. **Harm, one per member:** (1) After following a work card into its conversation, a reader had to find the card again. A short project list could leave it out entirely. (2) A project with a ready step could wait a day between attempts and in the end ask its owner to restart it, even when no decision was needed. (3) A reader who looked for a missing attachment or a late job had to search the source to learn which records to read.
2. **Smallest change:** (1) The work board looks up the card by its own conversation, and the page of the conversation shows one link to it. LIVE: on with the installation, wherever the work board is on. (2) After a delivered wake the next attempt comes after half an hour, then after one hour, two hours and then every four hours, until progress is verified. LIVE: on with the installation, for projects whose progress is checked. (3) Short descriptions and links to the source on the two reference pages that exist. LIVE: on with the publication of the pages.
3. **Left out:** (1) The message a card came from keeps its own link. Project groups, permissions, messages and notifications stay unchanged. (2) One internal notice goes to the Chief at the third wake, at most once; a crash or a change of the leading machine just before can cost that notice. Other projects keep their ordinary limits. (3) The server, the limits of the documentation check, the tests and the rights stay unchanged.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One tap leads from the conversation back to its card | group-card-opens-from-chat-stalled-projects-retry.md | upgrades/side-effects/card-opens-from-chat-stalled-projects-retry.eli16.md |
| A ready step no longer waits a day for the next attempt | group-card-opens-from-chat-stalled-projects-retry.md | upgrades/side-effects/card-opens-from-chat-stalled-projects-retry.eli16.md |
| Two reference pages say where to look when something seems lost | group-card-opens-from-chat-stalled-projects-retry.md | upgrades/side-effects/card-opens-from-chat-stalled-projects-retry.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one leads from a conversation back to its work card, one tries a project that stands still again within four hours, and one says in the reference where to look when a job or a conversation seems lost, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the link between card and conversation a revert does. For the timing of attempts a revert does. For the reference pages a revert does.

## Side-effects questions

1. **Over-block:** Where the board has no copy of the card yet, the link is missing until the conversation is read again. An open question to the owner, a named wait or a pause still stops the attempts of a project. The reference pages refuse nothing.
2. **Under-block:** A link that was checked once stays through a short outage; a refusal takes it away. A project that stays eligible and never moves is asked every four hours without an end; the lease and the quota still limit who asks and how often. The reference pages describe the records; they do not find a lost report by themselves.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The link gives no new right; each page checks its reader as before. The attempts get no new right; pauses, waits and quotas still apply. The reference pages give no access. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The link uses the address that opens one card today, and the board checks the reader as before. The attempts are counted from the journal that all machines share; a correction moves the next time and does not count as a wake. The documentation check reads the reference pages; no program does.
6. **External surfaces:** One link, "Open card", under the title of a conversation that belongs to a card, and one question the page puts to the work board; The times at which a project that stands still is woken, and one internal notice to the Chief; New entries on two reference pages.
7. **Multi-machine posture:** The board of the machine that serves the page answers; a saved copy or the summary of another machine makes no link. Only the machine that leads wakes a project; a machine that takes over reads the same journal. The reference pages say which records are kept on one machine and which are shared.
8. **Rollback cost:** revert the commit, or one member's files. The link between card and conversation is gone; no data needs a change. A project that stands still waits up to a day again. The new entries of the reference are gone.

## Framework generality

The board knows the conversation of a card, whichever engine works on it. The timing of attempts reads recorded results and is the same for every engine. The reference pages name what is special to one engine where it matters.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The way between card and conversation, joined with main, on the Mac mini on 28 December 2026: without the repair but with the new tests 232 of 237 cases of the five test files pass and exactly the five planned ones fail. With it all 2409 cases of the 88 named files pass, none skipped.
- The timing of attempts, joined with main, on 27 and 28 December 2026: without the repair but with the new tests 249 of 266 cases of the seven test files pass and exactly the seventeen planned ones fail. With it all 7166 cases of the 391 named files pass; 10 more are switched off in main itself.
- The reference pages, joined with main, on 28 December 2026: the documentation check passes without the pages too, close to its minimum, so no failing test is expected. With them all 8 cases of its test file pass, none skipped.

## 6b. Operator-surface quality

The link stands under the title and uses the quiet button that exists. No page changes with the timing of attempts. No page of the dashboard changes with the reference.

## 6c. Delight the user

The way back is one tap.

The pictures come from a real browser with invented content.

A conversation that belongs to a work card. Phone:

- Before: upgrades/side-effects/shots/card-conversation-links/before-chat-390.png
- After: upgrades/side-effects/shots/card-conversation-links/chat-390.png

The same after the change, and the card on both screens:

- The conversation on the computer: upgrades/side-effects/shots/card-conversation-links/chat-1280.png
- The card on the phone: upgrades/side-effects/shots/card-conversation-links/card-390.png
- The card on the computer: upgrades/side-effects/shots/card-conversation-links/card-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The link between card and conversation starts nothing. The attempts use the loop that exists; no timer is added, and the interval never falls below half an hour. They stop with verified progress, a named wait or a pause, not after a number of attempts. The reference pages start nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** Card and conversation existed; only one direction had a link. The loop existed; it waited a day and then parked a project that only stood still. The pages existed; these records were missing there.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the way between card and conversation; one run for the timing of attempts; one run for the reference pages), every run completed; every point is answered in the member's record: One completed run on 28 December 2026 for the way between card and conversation, two points, both answered in the record of the change, One completed run for the timing of attempts, six points, all answered in the record of the change, One completed run for the reference pages, one point, answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/card-conversation-links/before-chat-390.png, upgrades/side-effects/shots/card-conversation-links/chat-390.png, upgrades/side-effects/shots/card-conversation-links/chat-1280.png, upgrades/side-effects/shots/card-conversation-links/card-390.png, upgrades/side-effects/shots/card-conversation-links/card-1280.png. Before, the head of the conversation holds only the title and three buttons. After, "Open card" stands on its own line under the title. On the card "Open full conversation" stands beside the heading. The data is invented. Nothing overlaps on the phone or on the computer; a long title is shortened beside the three buttons, before and after.

## Member: A work card opens from its conversation

- **Harm:** After following a work card into its conversation, a reader had to find the card again. A short project list could omit it entirely.
- **Smallest change:** Look up the card by its own conversation on the existing board read. Reuse the link that opens one card directly.
- **Left out on purpose:** The original source message keeps its own link. Project groups, permissions, messages and notification settings stay unchanged.

### Summary of the change

The reader can move between a card and its own chat.

### Decision-point inventory

The lookup returns only the two identifiers needed to verify and open the card. A source message does not identify the card’s own chat.

### 1. Over-block

The board may have no local copy yet. A later history read can restore the link.

### 2. Under-block

The board checks the caller and excludes removed, archived and internal cards. A mismatched history cannot supply a link.

### 3. Level-of-abstraction fit

Simplest sound route: The board resolves the relationship using its own records. The dashboard only renders a verified match.

### Framework generality

The board identifies a conversation independently of which assistant works on the card.

### 4. Signal and authority

The link grants no new right to read or write. Each destination applies its existing access checks. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The lookup is separate from conversation grouping, project status labels and message delivery.

### 6. External surfaces

The new action says Open card. The card still offers Open full conversation.

### 6b. Operator-surface quality

The card details stay behind a tap. The return link does not display any card title or message preview. The phone layout leaves room for the existing attachment, rename and delete controls. On a long card, scroll to the conversation. Agent proposes, operator approves. Opening either page makes no decision.

### 6c. Delight the user

1. Clear visual hierarchy. The link sits below the chat title.
2. One obvious next action. Open card returns to the task.
3. Calm spacing and type. The link uses the same button style as other quiet actions.
4. No internal ids or raw formatting. The link has a short label.
5. Polish matched across surfaces. Both links fit at phone and desktop widths.

The browser pictures use invented data.

![Card on a phone](shots/card-conversation-links/card-390.png)
![Conversation on a phone](shots/card-conversation-links/chat-390.png)
![Card on a computer](shots/card-conversation-links/card-1280.png)
![Conversation on a computer](shots/card-conversation-links/chat-1280.png)

- Before: upgrades/side-effects/shots/card-conversation-links/before-chat-390.png

![The conversation without a link to its work card](shots/card-conversation-links/before-chat-390.png)

- After: upgrades/side-effects/shots/card-conversation-links/chat-390.png

![The conversation with Open card in its header](shots/card-conversation-links/chat-390.png)

### 7. Multi-machine posture

The local board checks its own card and conversation. A saved chat or a peer summary cannot create the link.

### 8. Rollback cost

Revert this change to remove the return link. No stored data needs conversion.

### Conclusion

The browser preview confirmed both directions with invented data. A live check remains due after installation. On the next available work card after installation, open its conversation and return to the same card. Check that both directions still require access.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Link navigation changes no stored record.

### Evidence pointers

tests/unit/console-chats-page.test.ts, tests/unit/console-work-brief.test.ts, tests/unit/console-work-model.test.ts, tests/integration/work-board-routes.test.ts and tests/e2e/work-board-alive.test.ts. On the next available work card after installation, open its conversation and return to the same card. Check that both directions still require access.

### Seen before

- **Searched:** the work board, card store, conversation history and project summary.
- **Who calls it:** the dashboard when a reader opens an app conversation.
- **Reused:** the board visibility check, the exact conversation lookup and the existing card address.
- **Not used:** the project summary can omit older cards and a source message can belong to another conversation.

### Constitution check

The conformance service checked all 113 standards in one run on 28 December 2026 and reported two findings.

- **Maturation path.** This change introduces no switch or independently configurable rollout. The board handler uses the current work board gate. A disabled board cannot supply the return link. The existing rollout stays in control. The no-flag case is covered by tests/unit/feature-ladders-coverage.test.ts.
- **Live verification.** The builder recorded the check in cardlinks/owed-after-install.txt on 28 December. On the first available card after installation, the builder will open the conversation and return, compare the card identity and record the result. The preview used invented data and cannot establish the installed result.

### Second-pass review

**Reviewer:** No Security Stalls read the first version and the changes that followed.
**Verdict:** PASS on the code on 28 December 2026.

The reviewer checked the board lookup, both directions of access and the phone pictures. The first version hid a working link during a short outage. The revised version keeps it during temporary failures and removes it on refusal. The board returns an empty object for unavailable, undiscoverable and unrelated conversations. No source message or project summary can supply a substitute link.

**Pictures opened by the reviewer (No Security Stalls):** card-390.png and chat-390.png. The builder also compared before-chat-390.png with chat-390.png.
The reviewer also opened before-chat-390.png and chat-390.png on the release and confirmed that Open card appears below the title.

Tier 1. Runtime file: src/server/workBoardRoutes.ts, dashboard/console/work.js and dashboard/console/chats.js. Test file: tests/unit/console-chats-page.test.ts, tests/unit/console-work-brief.test.ts, tests/unit/console-work-model.test.ts, tests/integration/work-board-routes.test.ts and tests/e2e/work-board-alive.test.ts.

- **Harm removed.** After following a work card into its conversation, a reader had to find the card again. A short project list could omit it entirely.
- **Smallest change.** Look up the card by its own conversation on the existing board read. Reuse the link that opens one card directly.
- **Left out on purpose.** The original source message keeps its own link. Project groups, permissions, messages and notification settings stay unchanged.
- **Over-block and under-block.** A card that has not reached this computer may be missing from the chat.
- **Failure.** If access is refused, the link disappears. When the service is briefly unavailable, a previously verified link remains available and the destination checks access again.
- **Does the server wait?** The lookup runs after the conversation read. It does not hold up the messages.
- **Layer and authority.** The link grants no new right to read or write. Each destination applies its existing access checks. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The local board checks its own card and conversation. A saved chat or a peer summary cannot create the link.
- **External surfaces.** The new action says Open card. The card still offers Open full conversation.
- **Rollback.** Revert this change to remove the return link. No stored data needs conversion.
- LIVE: Available after the server update and a dashboard refresh. The next natural card visit is the live check.

### Seen before

- **Searched:** the work board, card store, conversation history and project summary.
- **Who calls it:** the dashboard when a reader opens an app conversation.
- **Reused:** the board visibility check, the exact conversation lookup and the existing card address.
- **Not used:** the project summary can omit older cards and a source message can belong to another conversation.

### Constitution check

The conformance service checked all 113 standards in one run on 28 December 2026 and reported two findings.

- **Maturation path.** This change introduces no switch or independently configurable rollout. The board handler uses the current work board gate. A disabled board cannot supply the return link. The existing rollout stays in control. The no-flag case is covered by tests/unit/feature-ladders-coverage.test.ts.
- **Live verification.** The builder recorded the check in cardlinks/owed-after-install.txt on 28 December. On the first available card after installation, the builder will open the conversation and return, compare the card identity and record the result. The preview used invented data and cannot establish the installed result.

### Framework generality

The board identifies a conversation independently of which assistant works on the card.

## Member: A project that stands still is asked again within four hours

- **Harm:** A project with a ready step could wait a day between attempts and eventually ask the owner to restart it even when no decision was needed.
- **Smallest change:** For eligible projects in Momentum, a delivered wake starts a half-hour wait. Further wakes without verified progress extend the wait to one hour, two hours and then four hours. The interval stays at four hours while the work remains stalled and eligible. Verified progress starts the sequence over.
- **Left out on purpose:** The loop reserves one internal notice at the third wake and submits it at most once. A crash or a change of leader before submission, or a refusal, can cost the Chief that notice. The loop logs refusals and waits at most five seconds for confirmation. The project keeps its own schedule.

### Summary of the change

For eligible projects in Momentum, a delivered wake starts a half-hour wait. Further wakes without verified progress extend the wait to one hour, two hours and then four hours. The interval stays at four hours while the work remains stalled and eligible. Verified progress starts the sequence over. A delivered correction moves the next deadline and repeated corrections slow down. A correction does not count as a wake. An inconclusive check cannot on its own park a project in this sequence.

### Decision-point inventory

- For eligible projects in Momentum, a delivered wake starts a half-hour wait. Further wakes without verified progress extend the wait to one hour, two hours and then four hours. The interval stays at four hours while the work remains stalled and eligible. Verified progress starts the sequence over.
- A delivered correction moves the next deadline and repeated corrections slow down. A correction does not count as a wake. An inconclusive check cannot on its own park a project in this sequence.

### 1. Over-block

A delivered correction moves the next deadline and repeated corrections slow down. A correction does not count as a wake. An inconclusive check cannot on its own park a project in this sequence.

### 2. Under-block

The regression cases cover delivery evidence, time boundaries, real waits, progress, correction spacing, takeover and the internal notice. The integration check follows a real claim. The lifecycle check compares the schedule across machines. The replay fixture changes only its explanation of the ordinary schedule.

### 3. Level-of-abstraction fit

Simplest sound route: The existing loop reads delivered wakes from its replicated journal. Computing the next due time there avoids another scheduler. A reservation in the same journal prevents a second leader from submitting the same notice.

### Framework generality

The owner of the work checks its current records. A failed delivery does not advance the count. Other projects keep the ordinary attempt limits. The behavior follows the data available to each installation.

### 4. Signal and authority

The existing lease, project permissions, pauses, waits and quotas still apply. The reservation uses the replicated journal. The ordinary message router stays unchanged. During eligible stalled retries, neither maxRestartsWithoutProgress nor breakerRestartsPerWeek parks the project, even with custom values. Both settings retain their effect outside those retries. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The existing review determines progress. The schedule uses recorded outcomes and introduces no new model call.

### 5. Interactions

The existing project page continues to show progress and waits. The internal notice goes only to the Chief. No new owner action is required. The loop reserves one internal notice at the third wake and submits it at most once. A crash or a change of leader before submission, or a refusal, can cost the Chief that notice. The loop logs refusals and waits at most five seconds for confirmation. The project keeps its own schedule.

### 6. External surfaces

The existing project page continues to show progress and waits. The internal notice goes only to the Chief. No new owner action is required.

### 7. Multi-machine posture

The owner of the work checks its current records. A failed delivery does not advance the count. Other projects keep the ordinary attempt limits.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Stalled projects get another chance within four hours. The checks cover stalled retries, waits, progress and the single internal notice. Every pacing decision uses the same configuration helper.

### Class-Closure Declaration

`unbounded-self-action`: closure gap. A stalled project that stays eligible is asked again every four hours. No cumulative attempt count stops it. The lease, quotas, named waits and explicit pauses still apply.

### Evidence pointers

tests/e2e/chief-of-staff-store-lifecycle.test.ts, tests/integration/chief-of-staff-loop.test.ts, tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/ChiefOfStaffStore.test.ts, tests/unit/MomentumCaptureService.test.ts, tests/unit/chief-of-staff-loop-wiring.test.ts, tests/unit/project-momentum-wiring.test.ts. The checks cover stalled retries, waits, progress and the single internal notice. Every pacing decision uses the same configuration helper.

### Seen before

The earlier behavior at 0762dabf5b51 was checked against the callers in the change record. A project with a ready step could wait a day between attempts and eventually ask the owner to restart it even when no decision was needed.

### Constitution check

The review checked 113 standards and raised six questions. Two concern the lifetime of retries. An eligible project that stays stalled receives another attempt every four hours indefinitely. There is no cumulative stop. The lease and quotas limit who can act and how often. They cannot guarantee progress. The retry sequence stops applying when the project becomes ineligible. An explicit pause or a named wait takes precedence. Verified progress resets the sequence.

The next two questions concern the schedule and notice. The requested intervals of thirty minutes, one hour, two hours and then four hours separate retries from the daily check. These are product choices. Only delivered wakes count toward the single notice to the Chief at three. Reserving it before delivery avoids duplicate notices after a restart but can lose a notice after a crash or refusal.

The fifth question concerns the five seconds allowed for confirmation. This bounds how long the loop waits for the message service. It gives no guarantee of delivery and does not create another send. The final question concerns simplicity. Reading the existing replicated journal keeps the decision consistent after a change of leader without adding another timer, service or delivery path.

### Second-pass review

**Reviewer:** Operations, independent of the author, reviewed the code and tests.

**Verdict:** PASS

The loop counts delivered wakes only. A correction moves the deadline without increasing the wake count. The internal notice uses ordinary messaging. Project Momentum independently confirmed the scope and the stated risk of a missed notice.

Tier 1. Runtime file: docs/specs/chief-of-staff-topic.eli16.md, docs/specs/chief-of-staff-topic.md, src/commands/server.ts, src/core/ChiefOfStaffLoop.ts, src/core/ChiefOfStaffStore.ts, src/core/MomentumCaptureService.ts, src/server/projectMomentumRuntime.ts, tests/replay/momentum/world.ts. Test file: tests/e2e/chief-of-staff-store-lifecycle.test.ts, tests/integration/chief-of-staff-loop.test.ts, tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/ChiefOfStaffStore.test.ts, tests/unit/MomentumCaptureService.test.ts, tests/unit/chief-of-staff-loop-wiring.test.ts, tests/unit/project-momentum-wiring.test.ts.

- **Harm removed.** A project with a ready step could wait a day between attempts and eventually ask the owner to restart it even when no decision was needed.
- **Smallest change.** For eligible projects in Momentum, a delivered wake starts a half-hour wait. Further wakes without verified progress extend the wait to one hour, two hours and then four hours. The interval stays at four hours while the work remains stalled and eligible. Verified progress starts the sequence over.
- **Left out on purpose.** The loop reserves one internal notice at the third wake and submits it at most once. A crash or a change of leader before submission, or a refusal, can cost the Chief that notice. The loop logs refusals and waits at most five seconds for confirmation. The project keeps its own schedule.
- **Over-block and under-block.** A delivered correction moves the next deadline and repeated corrections slow down. A correction does not count as a wake. An inconclusive check cannot on its own park a project in this sequence.
- **Failure.** A delivered correction moves the next deadline and repeated corrections slow down. A correction does not count as a wake. An inconclusive check cannot on its own park a project in this sequence.
- **Does the server wait?** The owner of the work checks its current records. A failed delivery does not advance the count. Other projects keep the ordinary attempt limits.
- **Layer and authority.** The existing lease, project permissions, pauses, waits and quotas still apply. The reservation uses the replicated journal. The ordinary message router stays unchanged. During eligible stalled retries, neither maxRestartsWithoutProgress nor breakerRestartsPerWeek parks the project, even with custom values. Both settings retain their effect outside those retries. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The owner of the work checks its current records. A failed delivery does not advance the count. Other projects keep the ordinary attempt limits.
- **External surfaces.** The existing project page continues to show progress and waits. The internal notice goes only to the Chief. No new owner action is required.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

The earlier behavior at 0762dabf5b51 was checked against the callers in the change record. A project with a ready step could wait a day between attempts and eventually ask the owner to restart it even when no decision was needed.

### Constitution check

The review checked 113 standards and raised six questions. Two concern the lifetime of retries. An eligible project that stays stalled receives another attempt every four hours indefinitely. There is no cumulative stop. The lease and quotas limit who can act and how often. They cannot guarantee progress. The retry sequence stops applying when the project becomes ineligible. An explicit pause or a named wait takes precedence. Verified progress resets the sequence.

The next two questions concern the schedule and notice. The requested intervals of thirty minutes, one hour, two hours and then four hours separate retries from the daily check. These are product choices. Only delivered wakes count toward the single notice to the Chief at three. Reserving it before delivery avoids duplicate notices after a restart but can lose a notice after a crash or refusal.

The fifth question concerns the five seconds allowed for confirmation. This bounds how long the loop waits for the message service. It gives no guarantee of delivery and does not create another send. The final question concerns simplicity. Reading the existing replicated journal keeps the decision consistent after a change of leader without adding another timer, service or delivery path.

### Framework generality

The owner of the work checks its current records. A failed delivery does not advance the count. Other projects keep the ordinary attempt limits. The behavior follows the data available to each installation.

## Member: The reference names the records behind a missing report

- **Harm:** A reader investigating a missing attachment or a delayed job had to search the source to learn which records to inspect.
- **Smallest change:** Add short descriptions and source links to the two existing reference pages.
- **Left out on purpose:** The server, coverage thresholds, tests and access requirements stay unchanged.

### Summary of the change

The two references explain how to investigate common problems.

### Decision-point inventory

Each source link names a specific component. Each request description follows its existing handler.

### 1. Over-block

There is no new check or refusal.

### 2. Under-block

No permission changes. The handlers continue to check each request.

### 3. Level-of-abstraction fit

Simplest sound route: The gap was in the reference pages. The source and the coverage calculation stay unchanged.

### Framework generality

The reference describes existing components and identifies provider-specific behavior where it matters.

### 4. Signal and authority

Documentation grants no access. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The pages are read by the documentation coverage check.

### 6. External surfaces

Readers can search the existing reference by symptom.

### 7. Multi-machine posture

The guide distinguishes local records from records shared between paired computers.

### 8. Rollback cost

Revert the two reference edits.

### Conclusion

The reference describes the existing behavior. It does not enable optional components. Run the existing documentation check before and after the change and again on main two days after the release.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. There is no new automatic action.

### Evidence pointers

tests/unit/scripts/docs-coverage.test.ts. Run the existing documentation check before and after the change and again on main two days after the release.

### Seen before

- **Searched:** the route handlers and the source of each component listed in the new sections.
- **Who calls it:** readers using the reference and the documentation coverage check.
- **Reused:** the existing tables, source links and check.

### Constitution check

The conformance service checked all 113 standards in one run on 28 December 2026 and reported one finding.

**No Deferrals.** The reference changes and the coverage measurement are complete. The two-day observation starts when the change lands. The builder recorded the owner, trigger, measurement, expected result and reporting destination in the release follow-up record on 28 December. The observation measures later changes to the repository.

### Second-pass review

**Reviewer:** No Security Stalls
**Verdict:** PASS on the code on 28 December 2026.

The reviewer compared each route with its handler and the component entries with source comments, checked the linked files, and verified the two corrections on the release. The server does not start the deferral monitor. The guide now covers unavailable and wrong-machine responses for the rebalance request. Only the two reference pages change.

Tier 1. Runtime file: site/src/content/docs/reference/api.md and site/src/content/docs/reference/session-monitoring-secrets-components.md. Test file: tests/unit/scripts/docs-coverage.test.ts.

- **Harm removed.** A reader investigating a missing attachment or a delayed job had to search the source to learn which records to inspect.
- **Smallest change.** Add short descriptions and source links to the two existing reference pages.
- **Left out on purpose.** The server, coverage thresholds, tests and access requirements stay unchanged.
- **Over-block and under-block.** The guide cannot prevent an operation.
- **Failure.** Source links point to the current implementation, which can differ from an older installation.
- **Does the server wait?** The reference does not run during an operation.
- **Layer and authority.** Documentation grants no access. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The guide distinguishes local records from records shared between paired computers.
- **External surfaces.** Readers can search the existing reference by symptom.
- **Rollback.** Revert the two reference edits.
- LIVE: on with the installation. Readers see the reference pages when the documentation site publishes them.

### Seen before

- **Searched:** the route handlers and the source of each component listed in the new sections.
- **Who calls it:** readers using the reference and the documentation coverage check.
- **Reused:** the existing tables, source links and check.

### Constitution check

The conformance service checked all 113 standards in one run on 28 December 2026 and reported one finding.

**No Deferrals.** The reference changes and the coverage measurement are complete. The two-day observation starts when the change lands. The builder recorded the owner, trigger, measurement, expected result and reporting destination in the release follow-up record on 28 December. The observation measures later changes to the repository.

### Framework generality

The reference describes existing components and identifies provider-specific behavior where it matters.
