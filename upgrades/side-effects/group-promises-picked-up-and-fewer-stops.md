# Side-Effects Review — Group: Promises from the app and Slack are picked up, and reading a guide needs no yes

**Version / slug:** `group-promises-picked-up-and-fewer-stops`

**Change class:** correction — corrects: observed: On 1 January 2027 an open promise with a day came from a conversation in the app, and the start for promises that are nearly due could not reach it because it only knew Telegram.; Consulting the built-in page guide could require an approval. — surface: the reminder pass for promises that are nearly due and the approval of a tool on the server and in the hook

1. **Harm, one per member:** (1) A promise made in the app or in Slack had nobody to work on it when its day came near, and no letter said so. (2) An agent preparing a page could be stopped for approval just to consult the writing instructions.
2. **Smallest change:** (1) The same step also knows conversations in the app and in Slack and starts one session there in silence, with the same limits and checks as in Telegram. (2) The page guide joins the existing list of tools that only read. The server and the generated hook use the same list.
3. **Left out:** (1) The start in Telegram, the limit of three starts in 24 hours and every notice to a person keep their times and words. WhatsApp and iMessage are not covered. (2) Publishing, deleting and copying a page still follow their approval rules. Reading the guide gives no permission to act on its instructions.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A promise from the app or Slack that is nearly due gets a session again | group-promises-picked-up-and-fewer-stops.md | upgrades/side-effects/promises-picked-up-and-fewer-stops.eli16.md |
| Your agent can read the built-in page guide without asking you | group-promises-picked-up-and-fewer-stops.md | upgrades/side-effects/promises-picked-up-and-fewer-stops.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each of them ends a stop that helped nobody: a promise waited without a session, and a read of a guide waited for a yes, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the promises no setting is added. They follow the switch of the existing reminders. For the page guide no setting is added.

## Side-effects questions

1. **Over-block:** A promise whose origin is not proven, or that somebody other than the owner asked for, gets no session. The internal letter names it with its number and time. A guide with another name gets no benefit from this entry.
2. **Under-block:** A stop that arrives in the seconds while a session is starting is recorded, but it does not end that session. A promise that needs more than a day of work is picked up too late by this alone. The entry relies on the guide continuing to return instructions only. An action that also publishes is not on the list.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No right to write to a person is added and no stop is lifted. One read needs no approval any more. Reading gives no permission to publish. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. It builds on the start for Telegram and keeps its marks and its limit, which all conversations share. An overdue work order from the app or Slack can now start its conversation too. The update process already builds the hook from the list of the server. Saved approvals stay as they are.
6. **External surfaces:** The internal letter to the conversation of the Chief of Staff, for a promise whose conversation may not be started or named; The approval request for consulting this guide goes away.
7. **Multi-machine posture:** Only the computer that keeps the promise acts, and the right to the conversation is asked for first. Each installation gets the list through its updated server and hook.
8. **Rollback cost:** revert the commit, or one member's files. For the promises: revert, or set their reminders back to practice. No record changes its form. For the page guide: revert. Nothing is stored.

## Framework generality

The server starts the session in the program that the conversation uses anyway. The rule looks at the full name of the tool, whichever program calls it.

## Self-action

unbounded-self-action: no new timer is added.

## Tests

- Without the repair exactly 21 of the 228 cases in its eleven test files fail. With it all 18888 cases of the 113 named files pass, none skipped.
- Without the repair exactly two of the 190 cases in its two test files fail. With it all 19834 cases of the 124 named files pass, none skipped.

## 6b. Operator-surface quality

No page changes for the promises. No page changes for the page guide.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new timer is added. The existing reminder pass can start a session for a promise from the app or Slack, at most one for a promise and a day and three in 24 hours. Each promise leads to at most one start for one day, and all of them together to at most three in 24 hours on each computer. The lookup ends with the call and starts nothing.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A promise from the app or Slack that is nearly due gets a session again: 2027-01-01 #5840 "A promise that is nearly due gets a session again"; 2026-12-26 #5331 "Group: a promise made before a stop does not start the conversation again"; 2026-12-31 #5797 "Open promises are handed on when a conversation ends".
  - Your agent can read the built-in page guide without asking you: Earlier landed changes: none near. Words searched: guide, instructions, preparing, asking, consult, your, you, consulting.
- **Differs:** The start existed for Telegram only. The app and Slack each had a start of their own that was not connected with promises. The list already held lookups of workflow jobs. The page guide was missing in it.

## Constitution check

Checked for each change by 1 January 2027 (one check for the promises; one check for the page guide), every run completed; every point is answered in the member's record: One completed check for the promises against 113 standards with ten possible points, all answered in the record, One completed check for the page guide against 113 standards with no finding.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A promise from the app or Slack that is nearly due gets a session again

- **Harm:** an agent had promised something in the app. The step that starts a session a day before a promise is due only knew conversations in Telegram. So a promise made in the app or in Slack had nobody to work on it when its day came near, and no letter said so. This was seen on 1 January 2027.
- **Smallest change:** the same step now also knows conversations in the app and in Slack. It starts one session there in silence, with the same limits and the same checks as in Telegram. Where a conversation may not be started or named, the Chief of Staff's conversation gets one line with the number of the promise and its time, and nothing else.
- **Left out on purpose:** The start in Telegram, the limit of three starts in 24 hours, the reminder to a running session and every notice to a person keep their times and words. A promise without a day, and one that belongs to no conversation, are still not picked up. WhatsApp and iMessage are not covered.

### Summary of the change

orderBridge.ts opens the one silent start to the app and Slack. server.ts gives it what it has to know about such a conversation and lets a Slack message wait for a running start. appInboundDispatch.ts starts an app session with an internal text only. CheckInReminderReconciler.ts and lateNoticeCore.ts find the conversation of a promise and write the line without a name. wakeForMessage.ts and ScopeVerifier.ts refuse a damaged record. ownershipFollowsLiveWork.ts asks for the right under the name that messages use. routes.ts marks a close by hand for the app and Slack too.

### Decision-point inventory

Is the promise due within a day? Is its conversation proven, visible and the owner's? Does a session run? Did a person stop, close or pause it? Is a start allowed now? All of it is read from records. Whether the work is still wanted is judged by the session.

### 1. Over-block

A promise whose origin is not proven, or that a person other than the owner asked for, gets no session. It is named with its number and time in the internal letter, so somebody can look at it.

### 2. Under-block

A promise that needs more than a day of work is picked up too late by this alone, so an earlier day for its next step has to be named. Promises to other members of a team are not started by this; they get the line with number and time. A stop that arrives in the seconds while a session is starting is recorded, but it does not end that session; the repair for all silent starts is ordered as the next piece of work. A message from the person in the same Slack thread can wait up to thirty seconds while the silent start runs. The first pass after the installation can bring several lines at once, because it also looks at promises whose time passed up to seven days ago. WhatsApp and iMessage are not covered. An agent without a Chief of Staff's conversation gets the start but no letter.

### 3. Level-of-abstraction fit

Simplest sound route: The step sits in the pass that already reminds about these promises. The app and Slack are connected with the one start that Telegram uses, so there are not three ways with three sets of rules.

### Framework generality

The server starts the session in the program that the conversation uses anyway, so it is the same for claude-code, codex-cli, gemini-cli and pi-cli.

### 4. Signal and authority

The server uses the starts that the app and Slack already have. It gives no right to send a message to a person and lifts no stop. Only a later message of the person in the same conversation lifts one, and the text for the session says that nothing is to be written there because of it. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The code decides from facts: the time, where the promise was made, whether that is proven, a running session, a stop, a pause, the limits. Whether the promise is still wanted is a question of meaning, and it is left to the session that is started.

### 5. Interactions

It builds on the start for Telegram and keeps its marks and its limit, which all conversations share. Work orders use the same start, so an overdue order from the app or Slack can now start its conversation as well. The ordinary reminders and notices to a person leave these promises out, so nobody is written to twice. Without Telegram, only this internal step runs.

### 6. External surfaces

No page changes. The session gets the words of the promise, which was made in the same conversation. The letter to the Chief of Staff's conversation holds the number, the conversation, the time and the reason. For a conversation that is hidden, gone, not proven or somebody else's it holds only the number and the time.

### 7. Multi-machine posture

Only the computer that keeps the promise acts. For the app, this computer has to serve the conversation. For Slack, it has to be connected, and a conversation that was only copied from another computer is not started. The right to the conversation is asked for first under the name that its messages use. If another computer holds it, or nobody can say, nothing is started and the letter says so. The number of three starts counts on each computer by itself.

### 8. Rollback cost

Revert the commit, or set the reminders for promises back to practice, which also turns off the starts for promises. No record changes its form, so nothing has to be repaired.

### Conclusion

A promise with a day is treated the same, whether it was made in Telegram, in the app or in Slack. After the installation, the session that wrote these papers looks at the first promise from the app or Slack that comes due without a session: one start the day before, no message to the person, and no second start. If none comes due within a week, it says so. That look is recorded as a promise with a day.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each promise leads to at most one start for one day, and all of them together to at most three in 24 hours on each computer. The start is noted before it happens, in the record, so a restart of the server does not reset it. A session that was started and ended again is not started a second time for that day. Seven days after the time nothing more happens. New promises with new days can lead to new starts, but never to more than three a day, and every start belongs to a promise that somebody made.

### Evidence pointers

tests/unit/ScopeVerifier.test.ts, tests/unit/app-dispatch-engine.test.ts, tests/unit/check-in-reminder-reconciler.test.ts, tests/unit/orders-pass.test.ts, tests/unit/orders-wiring.test.ts, tests/integration/overdue-promise-follow-through-routes.test.ts, tests/e2e/overdue-promise-follow-through-alive.test.ts, tests/e2e/ownership-follows-live-work-lifecycle.test.ts, tests/e2e/saved-stop-after-restart.test.ts, tests/e2e/slack-short-answer-keeps-its-question.test.ts, tests/unit/reaper-open-work-revival-agent-text.test.ts. After the installation, the session that wrote these papers looks at the first promise from the app or Slack that comes due without a session: one start the day before, no message to the person, and no second start. If none comes due within a week, it says so. That look is recorded as a promise with a day.

### Seen before

- **Searched:** the silent start for Telegram, the way the app and Slack start a session for a message, the records of stopped, hidden and paused conversations, and the records of who a promise was made to.
- **Found:** the app already had a start without a message, used when a conversation changes its engine. Slack had one for a session that is renewed. Neither was connected with promises or with work orders.
- **Used again:** both of these starts, the checks and limits of the step for Telegram, the one internal letter, and the marks on the promise.
- **Not a repeat:** twenty-one cases fail without the change and pass with it. The change before this one brought the start for Telegram and named the app and Slack as its next piece.

### Constitution check

One completed run on 1 January 2027 at 08:25 Pacific, 113 standards, ten possible points, all answered. None of them changes the code here. One led to an order for the next piece of work, and two led to clearer words in this record.

- **Does an exact stop lose its effect while a session is starting (Structure Decides Alone Only on an Exact Match)?** For some seconds, yes. The stop is recorded and prevents every further start, but the session that was just being started goes on. It writes nothing to the person by itself. The same has been true for every silent start in Telegram. The repair belongs to all of them at one place: look at the stop once more right after the start and end the session. It is ordered as the next piece of work.
- **Why at most three starts in 24 hours (Judgment Within Floors)?** Kept as it is in Telegram, for a harm that was seen: an older reminder for promises wanted to start sessions again and again for the same few promises. A fourth promise is not refused in silence. The letter names it a day ahead, and the Chief of Staff's conversation can start it.
- **Why only one start for a promise and a day (Judgment Within Floors)?** For the same reason. If that session ends without keeping the promise, a letter goes out when the time has passed.
- **Is one day ahead too short for a large promise (Judgment Within Floors)?** It can be. This step is the last net under a promise and not its plan. Whoever promises something large names an earlier day for the next step, and that day counts first. The record now says this.
- **Is a promise given up after seven days (Close the Loop)?** No. Only this step ends. The promise stays open and in the regular review of promises.
- **Does any later message lift a stop (A Directive Holds Until Superseded or Done)?** Yes, in the same conversation, and this is the rule that saved stops already follow. The person is talking with the agent there again, so the conversation is running anyway. The session that is started is told to check first whether the promise is still wanted.
- **Does the line about a hidden conversation tell too much (Least revelation)?** It holds the number of the promise and its time. It names no conversation, no person and no words. Whoever wants to know more must be allowed to open the record. Without this line the promise would pass its day and nobody would know.
- **Are promises to other members of a team refused (An Instar Agent Always Serves a Team)?** They are not started by this step yet, and they were not before. They are not passed over either: each one gets the line, so that somebody reads the case. No such promise was open when this was written. The record now says it openly as a limit.
- **What about WhatsApp and iMessage (Channel Parity)?** A gap that remains. Neither has a silent start that could be connected here. It is named in the order for the next piece of work.
- **What does an agent without a Chief of Staff's conversation get (The Agent Carries the Loop)?** The start, and no letter. The promise stays open and in the regular review of promises, as before.

### Second-pass review

**Reviewer:** echo-small-failures-big-delays, a session that did not write the change, on 31 December 2026.

**Verdict:** PASS on the code. The lines of the program are the same on the change that this one stands on.

1. The reviewer read the second and the third version, and the places where a message and a silent start meet in Slack.
2. The second version was sent back. A silent start in Slack that took longer than thirty seconds could have taken the place of the session that a message had started in the meantime. Now the late session is ended if the other one serves the conversation, and three cases cover it.
3. The real check of a conversation, as the server uses it, now runs in the cases: hidden, somebody else's, not reachable, held by another computer, and one that may start.
4. If a start in the app or Slack fails, one line in the log gives the kind of error, without names and without words.
5. Two limits belong into the record, and they stand there: the first pass after the installation can bring several lines, and a stop in the seconds of a start does not end that session.
6. A second session, echo-nothing-falls-through, which wrote these papers and not the code, read the meaning. It asked that no promise leaves the list in silence: where no start is allowed and the conversation may not be named, one line with the number and the time goes out. This is in and has its own cases. It read the final source again for this record.
7. After this reading two older test files were adapted to the new lines, one line in the first and two checks in the second. The source is the same. The reader of the package is asked to look at both.
8. The reviewers ran no tests. The test runs, the type check and the code rules are listed apart.

Tier 1. Runtime file: src/commands/server.ts, src/core/ScopeVerifier.ts, src/core/appInboundDispatch.ts, src/core/ownershipFollowsLiveWork.ts, src/messaging/wakeForMessage.ts, src/monitoring/CheckInReminderReconciler.ts, src/monitoring/lateNoticeCore.ts, src/orders/orderBridge.ts, src/server/routes.ts, src/data/awareness/overdue-promise-follow-through.md. Test file: tests/unit/ScopeVerifier.test.ts, tests/unit/app-dispatch-engine.test.ts, tests/unit/check-in-reminder-reconciler.test.ts, tests/unit/orders-pass.test.ts, tests/unit/orders-wiring.test.ts, tests/integration/overdue-promise-follow-through-routes.test.ts, tests/e2e/overdue-promise-follow-through-alive.test.ts, tests/e2e/ownership-follows-live-work-lifecycle.test.ts, tests/e2e/saved-stop-after-restart.test.ts, tests/e2e/slack-short-answer-keeps-its-question.test.ts, tests/unit/reaper-open-work-revival-agent-text.test.ts.

- **Harm removed.** An agent had promised something in the app. The step that starts a session a day before a promise is due only knew conversations in Telegram. So a promise made in the app or in Slack had nobody to work on it when its day came near, and no letter said so. This was seen on 1 January 2027.
- **Smallest change.** The same step now also knows conversations in the app and in Slack. It starts one session there in silence, with the same limits and the same checks as in Telegram. Where a conversation may not be started or named, the Chief of Staff's conversation gets one line with the number of the promise and its time, and nothing else.
- **Left out on purpose.** The start in Telegram, the limit of three starts in 24 hours, the reminder to a running session and every notice to a person keep their times and words. A promise without a day, and one that belongs to no conversation, are still not picked up. WhatsApp and iMessage are not covered.
- **Over-block and under-block.** Over: a session can be started for a promise that is no longer wanted. It is told to check that first and to do nothing if so. In Slack only the messages that this computer still remembers count, so a stop can hold although the person has written there since. Then no session is started and the letter tells it. Under: a start that takes longer than thirty seconds no longer holds back a message, and for a moment two sessions can exist. The late one is ended if the other one serves the conversation.
- **Failure.** Every doubt means no start: an unreadable record of stops, of projects or of sessions, a hidden conversation, one that is not reachable, or one whose owner is not known. The letter then gives the reason, or only the number and the time where the conversation may not be named. If a start fails, one line in the log gives the kind of error, without names and without words of the conversation.
- **Does the server wait?** A message in the same Slack conversation waits for a silent start that is already running, for thirty seconds at most. Other threads and other channels do not wait. In the app, a message and a start already took turns before this change.
- **Layer and authority.** The server uses the starts that the app and Slack already have. It gives no right to send a message to a person and lifts no stop. Only a later message of the person in the same conversation lifts one, and the text for the session says that nothing is to be written there because of it. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the computer that keeps the promise acts. For the app, this computer has to serve the conversation. For Slack, it has to be connected, and a conversation that was only copied from another computer is not started. The right to the conversation is asked for first under the name that its messages use. If another computer holds it, or nobody can say, nothing is started and the letter says so. The number of three starts counts on each computer by itself.
- **External surfaces.** No page changes. The session gets the words of the promise, which was made in the same conversation. The letter to the Chief of Staff's conversation holds the number, the conversation, the time and the reason. For a conversation that is hidden, gone, not proven or somebody else's it holds only the number and the time.
- **Rollback.** Revert the commit, or set the reminders for promises back to practice, which also turns off the starts for promises. No record changes its form, so nothing has to be repaired.
- LIVE: on with the installation where the reminders for promises are set to act. Where they only practise, as they do in a new installation, this part does nothing either. Seen in the settings of the agent that reported the fault: they act there.

### Seen before

- **Searched:** the silent start for Telegram, the way the app and Slack start a session for a message, the records of stopped, hidden and paused conversations, and the records of who a promise was made to.
- **Found:** the app already had a start without a message, used when a conversation changes its engine. Slack had one for a session that is renewed. Neither was connected with promises or with work orders.
- **Used again:** both of these starts, the checks and limits of the step for Telegram, the one internal letter, and the marks on the promise.
- **Not a repeat:** twenty-one cases fail without the change and pass with it. The change before this one brought the start for Telegram and named the app and Slack as its next piece.

### Constitution check

One completed run on 1 January 2027 at 08:25 Pacific, 113 standards, ten possible points, all answered. None of them changes the code here. One led to an order for the next piece of work, and two led to clearer words in this record.

- **Does an exact stop lose its effect while a session is starting (Structure Decides Alone Only on an Exact Match)?** For some seconds, yes. The stop is recorded and prevents every further start, but the session that was just being started goes on. It writes nothing to the person by itself. The same has been true for every silent start in Telegram. The repair belongs to all of them at one place: look at the stop once more right after the start and end the session. It is ordered as the next piece of work.
- **Why at most three starts in 24 hours (Judgment Within Floors)?** Kept as it is in Telegram, for a harm that was seen: an older reminder for promises wanted to start sessions again and again for the same few promises. A fourth promise is not refused in silence. The letter names it a day ahead, and the Chief of Staff's conversation can start it.
- **Why only one start for a promise and a day (Judgment Within Floors)?** For the same reason. If that session ends without keeping the promise, a letter goes out when the time has passed.
- **Is one day ahead too short for a large promise (Judgment Within Floors)?** It can be. This step is the last net under a promise and not its plan. Whoever promises something large names an earlier day for the next step, and that day counts first. The record now says this.
- **Is a promise given up after seven days (Close the Loop)?** No. Only this step ends. The promise stays open and in the regular review of promises.
- **Does any later message lift a stop (A Directive Holds Until Superseded or Done)?** Yes, in the same conversation, and this is the rule that saved stops already follow. The person is talking with the agent there again, so the conversation is running anyway. The session that is started is told to check first whether the promise is still wanted.
- **Does the line about a hidden conversation tell too much (Least revelation)?** It holds the number of the promise and its time. It names no conversation, no person and no words. Whoever wants to know more must be allowed to open the record. Without this line the promise would pass its day and nobody would know.
- **Are promises to other members of a team refused (An Instar Agent Always Serves a Team)?** They are not started by this step yet, and they were not before. They are not passed over either: each one gets the line, so that somebody reads the case. No such promise was open when this was written. The record now says it openly as a limit.
- **What about WhatsApp and iMessage (Channel Parity)?** A gap that remains. Neither has a silent start that could be connected here. It is named in the order for the next piece of work.
- **What does an agent without a Chief of Staff's conversation get (The Agent Carries the Loop)?** The start, and no letter. The promise stays open and in the regular review of promises, as before.

### Framework generality

The server starts the session in the program that the conversation uses anyway, so it is the same for claude-code, codex-cli, gemini-cli and pi-cli.

## Member: Your agent can read the built-in page guide without asking you

- **Harm:** An agent preparing a page could be stopped for approval just to consult the writing instructions.
- **Smallest change:** Add the built-in page guide to the existing list of tools that only read. The server and the generated hook use the same list.
- **Left out on purpose:** Publishing, deleting and copying still follow their existing approval rules. Reading the guide gives no permission to act on its instructions.

### Summary of the change

The server and the hook both recognize mcp__claude-artifacts__guide as a read by its full name.

### Decision-point inventory

The full tool name determines whether this entry applies. The word guide alone has no special meaning.

### 1. Over-block

A differently named guide gets no benefit from this entry.

### 2. Under-block

The classification relies on the guide continuing to return instructions only. The entry does not include a combined guide and publish action.

### 3. Level-of-abstraction fit

Simplest sound route: The existing shared list keeps the server and hook in agreement without a second rule.

### Framework generality

The rule applies to callers that use the registered tool name. It does not depend on the calling framework.

### 4. Signal and authority

Reading the guide creates no grant. The usual checks still decide whether the agent can publish. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The update process already builds the hook from the server list. Saved approvals stay as they are.

### 6. External surfaces

The approval request for consulting this guide goes away. No new control appears.

### 6b. Operator-surface quality

The person can skip the request to approve reading a guide. No page, form or button changes.

### 6c. Delight the user

The agent can consult the instructions while preparing a page without interrupting the person who asked for it.

- Screenshots: no visible change — one approval question less; no page, card or button is drawn or altered.

### 7. Multi-machine posture

Each installation gets the list through the updated server and generated hook.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The agent can read the instructions without acquiring permission to change a page. Without the change, the server misses the guide when checking for a read that needs no grant. The list used to generate the hook also lacks the expected guide entry.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The lookup ends with the current call. It schedules no further action.

### Evidence pointers

tests/unit/connector-read-effects.test.ts and tests/unit/connector-read-hook-migration.test.ts. Without the change, the server misses the guide when checking for a read that needs no grant. The list used to generate the hook also lacks the expected guide entry.

### Seen before

- **Searched:** The shared read list and the hook generator.
- **Found:** The list already covers workflow job lookups.
- **Difference:** The page guide has its own full name in that list.

### Constitution check

One run on 1 January 2027 at 13:49 Pacific on the text of this record: 113 standards, no finding.

### Second-pass review

**Reviewer:** Identity and Security Levels

**Verdict:** PASS on the code. The reader did not write the change.

The change adds one exact tool name to the list of tools that only read. The guide returns fixed writing instructions and takes no content. Publishing, deleting and copying on the same server still ask, and so does a guide on another server.

The change was then carried onto a later release. Its own lines are the same as in the head that was read.

Check finding on stopping, slowing or asking: none, as read by No Security Stalls, who wrote these papers. The change removes an approval question and adds no check.

Tier 1. Runtime file: src/data/effect-kinds.ts. Test file: tests/unit/connector-read-effects.test.ts and tests/unit/connector-read-hook-migration.test.ts.

- **Harm removed.** An agent preparing a page could be stopped for approval just to consult the writing instructions.
- **Smallest change.** Add the built-in page guide to the existing list of tools that only read. The server and the generated hook use the same list.
- **Left out on purpose.** Publishing, deleting and copying still follow their existing approval rules. Reading the guide gives no permission to act on its instructions.
- **Over-block and under-block.** A different service offering a guide keeps its own approval rules.
- **Failure.** The existing rules for an unreachable server still apply. A read can still require contact with the server.
- **Does the server wait?** The guide needs no wait for a person to approve it.
- **Layer and authority.** Reading the guide creates no grant. The usual checks still decide whether the agent can publish. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each installation gets the list through the updated server and generated hook.
- **External surfaces.** The approval request for consulting this guide goes away. No new control appears.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

- **Searched:** The shared read list and the hook generator.
- **Found:** The list already covers workflow job lookups.
- **Difference:** The page guide has its own full name in that list.

### Constitution check

One run on 1 January 2027 at 13:49 Pacific on the text of this record: 113 standards, no finding.

### Framework generality

The rule applies to callers that use the registered tool name. It does not depend on the calling framework.
