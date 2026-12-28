# Side-Effects Review — Group: the server tells a long run only when it has stopped, and a chat stands with its project

**Version / slug:** `group-one-word-for-a-stop-and-chats-in-place`

**Change class:** correction — corrects: observed: read in the conversations of running agents on 27 December 2026, the server wrote by itself into the conversation of a long autonomous run that it was alive, paused or back, several times for one run and without any news; on 27 December 2026 two conversations appeared outside their projects because each had the Chief of Staff as its parent — surface: the messages a person gets in the conversation of an autonomous run and the Projects view of the chats in the browser

1. **Harm, one per member:** (1) Beside the reports of the agent the server wrote that there had been activity, that the run was paused, that the session was back. The one thing a person must know, that the work has stopped, looked like all the others. (2) Two conversations appeared outside their projects because each had the Chief of Staff as its parent. The list showed every project but missed those conversations inside them.
2. **Smallest change:** (1) When the session of an open run ended and no restart brought it back, the server says so once: what happened, that nothing is being done, and that any word there starts the work again. Everything else it used to write is gone. When more than three runs stop together, one message names them all. LIVE: on with the installation. (2) When the Chief of Staff is the parent and a complete list of cards names one project, the list puts the conversation and its replies there. LIVE: on with the installation.
3. **Left out:** (1) The own reports of the agent and its answers stay. The part that starts a dead run again stays. An owner who switched these messages off keeps that. (2) If the cards name different projects, the conversation stays where it is.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One message for a real stop, none for being alive | group-one-word-for-a-stop-and-chats-in-place.md | upgrades/side-effects/one-word-for-a-stop-and-chats-in-place.eli16.md |
| The Projects view uses the project named on the cards | group-one-word-for-a-stop-and-chats-in-place.md | upgrades/side-effects/one-word-for-a-stop-and-chats-in-place.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one keeps the server silent in a long run until the work has stopped, and one puts a conversation into the project named on its cards, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the message of a stop a revert does; the owner can also switch it off with the setting that exists. For the place of a conversation a revert does.

## Side-effects questions

1. **Over-block:** A person who liked a sign of life from the server no longer gets it; the state of a run is one question to the agent away. A conversation whose cards name two projects keeps its place.
2. **Under-block:** A session that is alive but does nothing useful is not told by this message. If the list of cards was not read completely, the ordinary grouping applies until the next complete read.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The check for a stop only writes a message; it stops nothing and starts nothing. The place of a conversation gives no right to read it. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The notice for ended sessions and this check know of each other, so one stop is told once. The part that restarts a run has its turn first. The parent that exists stays, and a parent inside a project goes first.
6. **External surfaces:** Fewer messages in the conversation of a run, and one new sentence for a stop; The place of a conversation in the Projects view.
7. **Multi-machine posture:** Only the machine that owns the conversation tells a stop. The browser groups the conversations it already has; it asks no machine for more.
8. **Rollback cost:** revert the commit, or one member's files. The earlier lines of the server come back; the removed settings block is not needed for them. The conversations stand under "Other chats" again.

## Framework generality

The message for a stop asks whether the session of the run is alive, not which engine runs in it. The place of a conversation does not depend on an engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The one message for a stop, joined with main, on 27 December 2026: without the repair but with the new tests 372 of 415 cases of the ten test files pass and exactly the 43 planned ones fail. With it all 8730 cases of the 628 named files pass; 10 more are switched off in main itself.
- The place of a conversation, joined with main, on 27 December 2026: without the repair but with the new test 73 of 74 cases of the test file pass and exactly the planned one fails. With it all 18775 cases of the 142 named files pass, taken over five runs; 3 more are switched off in main itself.

## 6b. Operator-surface quality

No page changes for the message of a stop. The Projects view shows the conversation inside its project.

## 6c. Delight the user

Fewer messages, and the one that matters stands out.

The pictures come from a real browser with invented content.

The Projects view. Phone:

- Before: upgrades/side-effects/shots/chat-card-parent/before-390.png
- After: upgrades/side-effects/shots/chat-card-parent/after-390.png

The same. Computer:

- Before: upgrades/side-effects/shots/chat-card-parent/before-1280.png
- After: upgrades/side-effects/shots/chat-card-parent/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The check for a stop uses the minute timer that exists. The Projects view starts nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The check existed; it told that a run is alive as well as that it stopped. The walk through the parents existed; it stopped at the Chief of Staff and did not look at the cards.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the message of a stop; one run for the place of a conversation), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, six points, all answered in the record of the change, One completed run on 27 December 2026, two points, both answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/chat-card-parent/before-390.png, upgrades/side-effects/shots/chat-card-parent/after-390.png, upgrades/side-effects/shots/chat-card-parent/before-1280.png, upgrades/side-effects/shots/chat-card-parent/after-1280.png. Before, "Planting plans" stands under "Other chats" although it belongs to the garden. After, it stands inside "Garden" with the note "2 conversations", and "Book club" stays outside. Nothing is cut off or overlaps.

## Member: The server writes into a long run only when the work has stopped

- **Harm:** An agent can work for hours by itself in one conversation. Beside its own reports the server wrote there too: that there had been activity some minutes ago, that the run was paused, that it could not see the session, that the session was back. These lines came again and again, were the same for every run and said nothing a person could use. The one thing a person must know, that the work has stopped and nobody goes on with it, looked like all the others.
- **Smallest change:** The server's part that watched for silence now has one job. When the session of an open run ended and no restart brought it back, it says so once in the conversation: what happened, that nothing is being done right now, and that writing anything there starts the work again. Everything else it used to write is gone, and so are the two lines that only said that a restarted session is back. When more than three runs stop together, one message names them all.
- **Left out on purpose:** The agent's own reports in the conversation stay as they are, and so do answers to a message of the person. The part that starts a dead run again stays, without a word of its own. The one-voice rule, the check which machine owns the conversation, the lasting record for each run and the status route stay. An owner who switched these messages off, or lets them only be logged, keeps that.

### Summary of the change

A run without news brings no message, and a run that stopped brings exactly one.

### Decision-point inventory

Has the work stopped? Yes when the run is still open, its session is gone for ten minutes, or for forty while a restart is being tried, and nothing was written to the person for thirty minutes. Was it told before? Then not again until the run was alive in between. Is it more than three at once? Then one message for all.

### 1. Over-block

A person who liked to see a sign of life from the server no longer gets it. The status of a run is still one question to the agent away, and the agent's own reports stay.

### 2. Under-block

A session that is alive but does nothing useful is not reported here. Other checks look for that.

### 3. Level-of-abstraction fit

Simplest sound route: The decision is made in the one check that already knew the run, its session and its restarts, before anything is written.

### Framework generality

The same for every framework. It asks whether the session of the run is alive, not which program runs in it.

### 4. Signal and authority

The check only writes a message. It stops nothing, starts nothing and holds nothing back. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The notice for ended sessions and this check know of each other, so one stop is told once. The restart part has its turn first. A later change on the goal and the questions of a run stands on this one.

### 6. External surfaces

No page is changed. Fewer messages arrive in a conversation, and one new sentence says that the work has stopped.

### 7. Multi-machine posture

Only the machine that owns the conversation speaks. A run that another machine has taken over is not told here. A move that did not finish is told by its confirmed owner, once.

### 8. Rollback cost

Reverting brings the earlier lines back. The removed settings block is not needed for that. An owner can also switch the message off with the existing setting, without a restart.

### Conclusion

Being alive is not a message, and a real stop can no longer be overlooked. To be looked at after the installation: how many messages the server writes by itself into conversations of autonomous runs on a day, two days after the installation, next to the number before it. A run that really stopped must be there exactly once.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The note for each run goes when the run is over. The settings block that older versions wrote is removed once by the update.

### Evidence pointers

tests/unit/AutonomousProgressHeartbeat.test.ts, tests/unit/PostUpdateMigrator-runStoppedDefault.test.ts, tests/unit/AutonomousLivenessReconciler.test.ts, tests/unit/feature-delivery-completeness.test.ts, tests/integration/autonomous-heartbeat-routes.test.ts, tests/e2e/autonomous-heartbeat-alive.test.ts. To be looked at after the installation: how many messages the server writes by itself into conversations of autonomous runs on a day, two days after the installation, next to the number before it. A run that really stopped must be there exactly once.

### Seen before

- **Searched:** every place that writes into the conversation of an autonomous run by itself, the notice for ended sessions, the restart part, the texts agents read about it and the settings block that older versions wrote.
- **Who calls it:** the check every minute in the server. The notice for ended sessions uses the same list of conversations when several stop.
- **Reused:** the existing check, its lasting record, the notice for ended sessions with its one message for several, and the shared turn in a conversation. No new timer, store or route.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named six points; all are answered here.

- **Judgment within floors.** Kept. The times are floors and not a judgment. Ten minutes is what the part that starts a dead run again needs for its first tries, and forty is where it has given up. A message sent earlier would often be wrong a minute later. A stop right after a report is not left out: it is told as soon as that report is thirty minutes old.
- **Bounded notifications.** Kept. Two or three stops are told where the work was done, because the answer written there starts exactly that work. From four on, one message names them all. The notice for ended sessions already uses the same number, so both follow one rule.
- **An autonomous run must outlive its session.** Kept. The part that starts a dead run again is unchanged and has its turn first. This message is only for a run that it could not bring back.
- **The agent carries the loop.** Kept, for the same reason. The person is asked for something only after the restarts have failed, and then for as little as possible: any word in that conversation.
- **Least revelation.** Kept. The one message for several goes to the main conversation of the agent with its owner, as the existing message for ended sessions does. It holds the names of conversations and nothing of what was said in them.
- **The simplest robust route.** Kept, and written here: the existing check was cut down to one message, about half its code went, and no timer, store or route was added. Removing it wholly was considered. Then a run that could not be started again would end without a word.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole code and then the differences after two repairs on 27 December 2026.

**Verdict:** CODE PASS on 27 December 2026 on head 5aa081655fff70c8809b40718e5f39c50752b390. The code was read on a11323b4; since then only the plain overview of the design was added.

1. Several runs that stop at the same moment would have been one message each. More than three are now one message that names them all, and the notice for ended sessions and this check do not tell the same stop twice. Cases show both.
2. A message that was lost would have counted as told. It now counts only when it was put in line or sent, and is tried again otherwise. Two cases use the real notice part, for one run and for several.
3. The owner's setting is obeyed again, at every check. Confirmed.
4. The update removes exactly the block that older versions wrote themselves. A block left at those values cannot be told from a choice; the text says so. Accepted.
5. The two removed lines after a restart need no case of their own; the list of notices and the wiring test hold them. Accepted.

Tier 1. Runtime file: src/monitoring/AutonomousProgressHeartbeat.ts, src/monitoring/ReapNotifier.ts, src/monitoring/AutonomousLivenessReconciler.ts, src/monitoring/sentinelWiring.ts, src/monitoring/autonomousHeartbeatScrub.ts, src/commands/server.ts, src/config/ConfigDefaults.ts, src/core/PostUpdateMigrator.ts, src/core/devGatedFeatures.ts, src/core/durableSecretScrub.ts, src/core/types.ts, src/data/state-coherence-registry.json, src/messaging/userNotices.ts, src/scaffold/templates.ts, src/server/CapabilityIndex.ts, src/server/routes.ts, docs/specs/autonomous-progress-heartbeat.md, site/src/content/docs/reference/autonomous-liveness-backstops.md, site/src/content/docs/reference/window-run-liveness.md. Test file: tests/unit/AutonomousProgressHeartbeat.test.ts, tests/unit/PostUpdateMigrator-runStoppedDefault.test.ts, tests/unit/AutonomousLivenessReconciler.test.ts, tests/unit/feature-delivery-completeness.test.ts, tests/integration/autonomous-heartbeat-routes.test.ts, tests/e2e/autonomous-heartbeat-alive.test.ts.

- **Harm removed.** An agent can work for hours by itself in one conversation. Beside its own reports the server wrote there too: that there had been activity some minutes ago, that the run was paused, that it could not see the session, that the session was back. These lines came again and again, were the same for every run and said nothing a person could use. The one thing a person must know, that the work has stopped and nobody goes on with it, looked like all the others.
- **Smallest change.** The server's part that watched for silence now has one job. When the session of an open run ended and no restart brought it back, it says so once in the conversation: what happened, that nothing is being done right now, and that writing anything there starts the work again. Everything else it used to write is gone, and so are the two lines that only said that a restarted session is back. When more than three runs stop together, one message names them all.
- **Left out on purpose.** The agent's own reports in the conversation stay as they are, and so do answers to a message of the person. The part that starts a dead run again stays, without a word of its own. The one-voice rule, the check which machine owns the conversation, the lasting record for each run and the status route stay. An owner who switched these messages off, or lets them only be logged, keeps that.
- **Over-block and under-block.** A run that is paused because somebody asked for it is not reported. A run that goes on by itself after a restart is not reported either. If the notice for ended sessions has already told you about the same stop, there is no second one.
- **Failure.** If the look at a session fails, nothing is claimed about the run and the next look comes a minute later. If a message cannot be sent, it is tried again at the next look. If it cannot be noted that a message will be sent, it is not sent, so that a restart never repeats it.
- **Does the server wait?** No. The check runs every minute as before and reads less than before.
- **Layer and authority.** The check only writes a message. It stops nothing, starts nothing and holds nothing back. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that owns the conversation speaks. A run that another machine has taken over is not told here. A move that did not finish is told by its confirmed owner, once.
- **External surfaces.** No page is changed. Fewer messages arrive in a conversation, and one new sentence says that the work has stopped.
- **Rollback.** Reverting brings the earlier lines back. The removed settings block is not needed for that. An owner can also switch the message off with the existing setting, without a restart.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that writes into the conversation of an autonomous run by itself, the notice for ended sessions, the restart part, the texts agents read about it and the settings block that older versions wrote.
- **Who calls it:** the check every minute in the server. The notice for ended sessions uses the same list of conversations when several stop.
- **Reused:** the existing check, its lasting record, the notice for ended sessions with its one message for several, and the shared turn in a conversation. No new timer, store or route.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named six points; all are answered here.

- **Judgment within floors.** Kept. The times are floors and not a judgment. Ten minutes is what the part that starts a dead run again needs for its first tries, and forty is where it has given up. A message sent earlier would often be wrong a minute later. A stop right after a report is not left out: it is told as soon as that report is thirty minutes old.
- **Bounded notifications.** Kept. Two or three stops are told where the work was done, because the answer written there starts exactly that work. From four on, one message names them all. The notice for ended sessions already uses the same number, so both follow one rule.
- **An autonomous run must outlive its session.** Kept. The part that starts a dead run again is unchanged and has its turn first. This message is only for a run that it could not bring back.
- **The agent carries the loop.** Kept, for the same reason. The person is asked for something only after the restarts have failed, and then for as little as possible: any word in that conversation.
- **Least revelation.** Kept. The one message for several goes to the main conversation of the agent with its owner, as the existing message for ended sessions does. It holds the names of conversations and nothing of what was said in them.
- **The simplest robust route.** Kept, and written here: the existing check was cut down to one message, about half its code went, and no timer, store or route was added. Removing it wholly was considered. Then a run that could not be started again would end without a word.

### Framework generality

The same for every framework. It asks whether the session of the run is alive, not which program runs in it.

## Member: A conversation under the Chief of Staff stands with its project

- **Harm:** Two conversations appeared outside their projects because each had the Chief of Staff as its parent. The list showed every project but missed those conversations inside them.
- **Smallest change:** When the Chief of Staff is the parent and a complete list of cards identifies one project, the list places the conversation and its replies in that project. The original parent stays available for navigation.
- **Left out on purpose:** If cards name different projects, the conversation keeps its existing placement. A missing parent remains unknown. This change leaves deeper folding and ordering to the existing list.

### Summary of the change

Two conversations appeared outside their projects because each had the Chief of Staff as its parent. The list showed every project but missed those conversations inside them. When the Chief of Staff is the parent and a complete list of cards identifies one project, the list places the conversation and its replies in that project. The original parent stays available for navigation.

### Decision-point inventory

When the Chief of Staff is the parent and a complete list of cards identifies one project, the list places the conversation and its replies in that project. The original parent stays available for navigation. The browser groups conversations already returned together with the available projects. It does not request a private conversation or change a record on any machine.

### 1. Over-block

If cards name different projects, the conversation keeps its existing placement. A missing parent remains unknown. This change leaves deeper folding and ordering to the existing list.

### 2. Under-block

An incomplete list can lack a card. When the read is incomplete or no card identifies a project, the ordinary grouping rules still apply. A later complete read can supply the missing relationship.

### 3. Level-of-abstraction fit

Simplest sound route: A temporary map holds the unique card assignment while the list is built.

### Framework generality

The existing browser list uses the same project data for every agent framework.

### 4. Signal and authority

The grouping works on accessible conversations only. It gives no new access. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The Chief stays separate. Existing project parents have priority. Repeated cards for one project count once.

### 6. External surfaces

The Projects view in browser Chats groups each conversation using its own key. The existing links, owner questions and access checks stay in place.

### 6b. Operator-surface quality

A project opens with the same control as before. The chat keeps its own title and its own destination. No new action or permission is needed. The list leaves the Chief of Staff and unrelated conversations in place. A partial answer does not establish a unique project assignment.

### 6c. Delight the user

The comparison uses the same invented conversations at each width. Look for Planting plans in the Garden project and check that Book club stays outside it.

Before: upgrades/side-effects/shots/chat-card-parent/before-390.png

After: upgrades/side-effects/shots/chat-card-parent/after-390.png

Before: upgrades/side-effects/shots/chat-card-parent/before-1280.png

After: upgrades/side-effects/shots/chat-card-parent/after-1280.png

### 7. Multi-machine posture

The browser groups conversations already returned together with the available projects. It does not request a private conversation or change a record on any machine.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The stored conversation parent and access rules remain unchanged. The partial-read check failed on the first draft and passed on the revised model in isolation. The original test placed the conversation in a separate family. The revised test checks one placement, replies, repeated cards, two conflicting projects, a different parent, an unknown parent and the link to a question.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The list recomputes the grouping when the input changes.

### Evidence pointers

tests/unit/console-chats-model.test.ts. The partial-read check failed on the first draft and passed on the revised model in isolation. The original test placed the conversation in a separate family. The revised test checks one placement, replies, repeated cards, two conflicting projects, a different parent, an unknown parent and the link to a question.

### Seen before

- **Searched:** The browser conversation tree, project card links and the walk through conversation parents.
- **Found:** The walk stops at the Chief and previously ignored the card when a parent was present.
- **Reused:** The list already receives cards and project roots. The existing parent walk carries replies to the same group.

### Constitution check

The review checked 113 standards and raised two findings.

**Zero-Failure.** The phone-width test also failed on Linux without the grouping change. A separate repair compares against the available document width and checks a forced overflow. The full browser file passed on Mac. Operations approved the combined evidence and requires the affected tests to run again for the revised grouping rule.

**Verify the State, Not Its Symbol.** A missing card can conceal a conflicting project. The revised code requires a complete answer before assigning a Chief child by its cards. The regression test checks a partial response and confirms the child and its replies keep their original grouping.

### Second-pass review

**Reviewer:** Ladder Operations.

**Verdict:** PASS on the code at 9481afa1 with tests at b0744afc. The first review covered 1904afab with tests at 4aba022c. The reviewer confirmed the parent is preserved, replies follow the chat, and conflicting cards leave placement alone.

Operations accepted the combined evidence. A Linux browser assertion also failed on main, where it expected 390 pixels and received 375. The full file passed on Mac, along with the other two required browser files. The Mac also ran all 17 cases in the worktree file. The joined run checks the exact landing tree.

The first run used 1904afab and covered the 142 files in the submitted list. Operations approved carrying forward the other results because only the browser grouping model and its unit test changed. The repeat run on 9481afa1 covers these files.

- tests/e2e/web-chat-durable-outbox-alive.test.ts
- tests/e2e/work-projects-alive.test.ts
- tests/integration/console-chat-outbox-browser.test.ts
- tests/integration/console-project-list-first-screen.test.ts
- tests/integration/console-static-serving.test.ts
- tests/integration/work-door-project-actions.test.ts
- tests/unit/console-chat-list-states.test.ts
- tests/unit/console-chats-model.test.ts
- tests/unit/console-lifecycle.test.ts
- tests/unit/console-read-marks.test.ts
- tests/unit/project-label.test.ts

Dashboard Makeover opened before-390.png, after-390.png, before-1280.png and after-1280.png. At both widths the invented Planting plans chat moved from Other chats into Garden once, alongside the Garden conversation. Chief of Staff remained above Projects and Book club remained in Other chats. Neither width showed horizontal overflow. This isolated browser check used the default text size and dark theme. Verification on the installed list is still due.

Tier 1. Runtime file: dashboard/console/chats-model.js. Test file: tests/unit/console-chats-model.test.ts.

- **Harm removed.** Two conversations appeared outside their projects because each had the Chief of Staff as its parent. The list showed every project but missed those conversations inside them.
- **Smallest change.** When the Chief of Staff is the parent and a complete list of cards identifies one project, the list places the conversation and its replies in that project. The original parent stays available for navigation.
- **Left out on purpose.** If cards name different projects, the conversation keeps its existing placement. A missing parent remains unknown. This change leaves deeper folding and ordering to the existing list.
- **Over-block and under-block.** If cards name different projects, the conversation keeps its existing placement. A missing parent remains unknown. This change leaves deeper folding and ordering to the existing list.
- **Failure.** An incomplete list can lack a card. When the read is incomplete or no card identifies a project, the ordinary grouping rules still apply. A later complete read can supply the missing relationship.
- **Does the server wait?** The card lookup uses the existing pass over project cards. No additional wait or network request is needed.
- **Layer and authority.** The grouping works on accessible conversations only. It gives no new access. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The browser groups conversations already returned together with the available projects. It does not request a private conversation or change a record on any machine.
- **External surfaces.** The Projects view in browser Chats groups each conversation using its own key. The existing links, owner questions and access checks stay in place.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: After installation compare the two previously misplaced conversations with their assigned projects. Report counts only.

### Seen before

- **Searched:** The browser conversation tree, project card links and the walk through conversation parents.
- **Found:** The walk stops at the Chief and previously ignored the card when a parent was present.
- **Reused:** The list already receives cards and project roots. The existing parent walk carries replies to the same group.

### Constitution check

The review checked 113 standards and raised two findings.

**Zero-Failure.** The phone-width test also failed on Linux without the grouping change. A separate repair compares against the available document width and checks a forced overflow. The full browser file passed on Mac. Operations approved the combined evidence and requires the affected tests to run again for the revised grouping rule.

**Verify the State, Not Its Symbol.** A missing card can conceal a conflicting project. The revised code requires a complete answer before assigning a Chief child by its cards. The regression test checks a partial response and confirms the child and its replies keep their original grouping.

### Framework generality

The existing browser list uses the same project data for every agent framework.
