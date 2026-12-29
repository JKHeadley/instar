# Side-Effects Review — Group: a brief gap refuses no message, old buttons change nothing, and checks share a look

**Version / slug:** `group-brief-gap-old-button-shared-look`

**Change class:** correction — corrects: observed: progress checks started terminal commands repeatedly for the same sessions and delayed other work; and the receiving computer could refuse a message at once during a short gap in which no computer was leading; and on 28 December 2026 an old Done button on a test agent closed a project again that its owner had just reopened; and a gateway could answer with a general 404 while the agent could not be reached; the web chat took it for a final refusal and left the saved message waiting for a person — surface: the monitoring of sessions in the background, people who send a message from the paired app, the questions of the Chief of Staff in Telegram, and saved messages in Chats on the web dashboard

1. **Harm, one per member:** (1) Two monitors in the background each started a separate program, again and again, to ask about the same running conversations. That took time away from incoming messages. (2) When no computer was known to be leading for a moment, a message from the app was refused at once, although the receiving computer was about to take over. (3) A tap on an old Done button undid what the owner had decided after that message. On a test agent it closed a project that had just been reopened, and one that had just been paused. (4) While the agent could not be reached, a gateway in between could answer "not found". The web chat took that for a final no, and the saved message waited until somebody sent it again by hand.
2. **Smallest change:** (1) The two monitors share a recent list of the terminal windows and short views of their screens, for at most twenty sessions at a time. A look counts for one second. LIVE: the existing setting for asynchronous terminal calls controls it. (2) A signed request of the app may wait up to twenty seconds for this computer to take over. LIVE: on with the installation. (3) The Done button carries the mark of its message. It counts only under the newest such message, and only while the owner has not decided anything about the project since. LIVE: on with the installation. (4) The existing schedule for another try is used as long as the agent itself has not confirmed that the conversation is missing. LIVE: on with the installation.
3. **Left out:** (1) No time limit, no right to act and no rule for ending a session changes. Before typing, stopping, restarting or ending a session the direct check still runs. (2) Delivery through another computer, and keeping the draft after a refusal, need a change of the app. (3) The pair Done and Not yet on a project with a card, the dashboard and the phone close as before. (4) The number of tries, the place a message goes to, its mark, its attachments and the rules for signing out stay the same.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Routine checks of running conversations share one look | group-brief-gap-old-button-shared-look.md | upgrades/side-effects/brief-gap-old-button-shared-look.eli16.md |
| A message can wait briefly while a computer takes over | group-brief-gap-old-button-shared-look.md | upgrades/side-effects/brief-gap-old-button-shared-look.eli16.md |
| An old Done button changes nothing any more | group-brief-gap-old-button-shared-look.md | upgrades/side-effects/brief-gap-old-button-shared-look.eli16.md |
| A saved web message is tried again when the address was briefly gone | group-brief-gap-old-button-shared-look.md | upgrades/side-effects/brief-gap-old-button-shared-look.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** three of them concern what happens to something a person sends or taps: a message in a short gap, a saved message after an outage, and a button that is too old. The fourth takes work away from the server that carries these messages, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the shared look a revert does. For the short wait a revert does. For the old button a revert does. For the saved message a revert does.

## Side-effects questions

1. **Over-block:** A missing, unclear or expired look sends the monitor to the direct check, so a busy machine can still make many of them. If another computer leads or takes over during the wait, this one declines the message. A computer without the record of the message refuses a valid button too. The project stays open, and the owner can answer in words. A longer outage can still use up the automatic tries. The message then stays saved for a person.
2. **Under-block:** A look that was missed never says that a session has ended. The recent history can be missing on another computer, so a repeat there may still arrive twice. Buttons that were sent before this version carry no mark and are treated as old. The browser cannot know whether an address that was gone received the message; the mark of the message lets the agent recognise a repeat.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** A shared look cannot allow typing or ending a session; that still needs a fresh check. None is touched; the wait gives no right. Nothing is allowed that was refused before; an old button can do less. None is touched; the message was already allowed to go. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The age of a look is checked again when its result arrives, because a slow answer can come late. A lost connection can leave the result open. The app then says to look at the conversation before sending again. An exact stop never waits. The mark uses the record that a message already has; no new kind of record, setting or message. If the agent confirms that the conversation is gone, the text stays and nothing is sent.
6. **External surfaces:** None: there is no new prompt, page or setting; The answer to a message from the app can come up to twenty seconds later, or say that this machine is not receiving messages; The pop-up under an old button says `This is an old question.` and how the project stands, and the button goes away; A saved message in Chats is sent by itself after a short outage, where it waited for a person before.
7. **Multi-machine posture:** Each server looks at its own terminal windows; a look stays in memory and is gone after a restart. The receiving computer still checks the paired device, the signature, the topic and the rights; waiting moves no right to it. The computer that holds the record of the message decides; one without it refuses, which leaves the project open. Only the browser that is signed in goes on with its saved message.
8. **Rollback cost:** revert the commit, or one member's files. Each monitor asks by itself again; nothing is stored. Such a message is refused at once again; nothing is stored. Buttons that were sent meanwhile are refused then; no stored state needs a repair. Such a message waits for a person again; nothing is stored in a new way.

## Framework generality

The checks read the terminal, the same for every engine. The wait is the same for every engine. The button is handled by the server, the same for every engine. The page is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The shared look, joined with main, on 29 December 2026: without the repair but with the new tests exactly the nine planned cases of 64 fail. With it all 1678 cases of the 90 named files pass on a Mac, taken over two runs; 3 more are switched off in main itself.
- The short wait, joined with main, on 29 December 2026, on a Mac: without the repair but with the new tests exactly the sixteen planned cases of 60 fail. With it all 451 cases of the 35 named files pass, none skipped.
- The old button, joined with main, on 29 December 2026: without the change but with the new tests exactly the eight planned cases fail. With it the 58 named files are green, taken over two runs. Real Telegram has not been tried: the tests replace its network, and the look on a test agent after the installation is owed.
- The saved message, joined with main: on 28 December 2026, without the repair but with the new tests, exactly the two planned cases of 120 fail. With it, on 29 December 2026, all 469 cases of the 24 named files pass on a Mac, taken over two runs, none skipped.

## 6b. Operator-surface quality

No page changes for this part. No page changes for this part. No page changes for this part. The state beside a saved message is another one of the existing words; nothing new is drawn.

## 6c. Delight the user

A message that was sent in a bad moment arrives by itself.

The pictures come from a real browser with invented content.

A conversation of an invented agent, 390 points wide:

- Before: upgrades/side-effects/shots/saved-chat-temporary-address/before-390.png
- After: upgrades/side-effects/shots/saved-chat-temporary-address/after-390.png

The same conversation after a reload, 1280 points wide:

- Before: upgrades/side-effects/shots/saved-chat-temporary-address/before-reloaded.png
- After: upgrades/side-effects/shots/saved-chat-temporary-address/after-reloaded.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No new loop: the two existing checks ask less often. No loop: one wait for each request, with a fixed end after twenty seconds. No loop. The existing schedule with its fixed number of tries; no second timer.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** Both monitors existed; until now each asked by itself. The refusal existed already; only the short wait before it is new. The record of the message existed; the button did not name it. The schedule existed for other short faults; this answer was not among them.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the shared look; one check for the short wait; one run for the old button; one check for the saved message), every run completed; every point is answered in the member's record: One completed run for the shared look with three points; all are answered in its record, One completed check for the short wait against 113 standards; each finding is answered in its record, One completed run for the old button on 29 December 2026; all points are answered in its record, One completed check for the saved message against 113 standards with three findings; all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/saved-chat-temporary-address/before-390.png, upgrades/side-effects/shots/saved-chat-temporary-address/after-390.png, upgrades/side-effects/shots/saved-chat-temporary-address/before-reloaded.png, upgrades/side-effects/shots/saved-chat-temporary-address/after-reloaded.png. Before, the saved message carried a yellow line, "This saved operation was refused. Check the conversation." Now a message that met the same answer says "Saved here — waiting for acceptance" in small grey words beside its time. On the wide page the box of saved messages on the left says the same, "Saved here. It has not yet been accepted by the agent." The two pictures show two different example messages.

## Member: Routine checks of running conversations share one look

- **Harm:** Two background monitors repeatedly started a separate program to ask about the same running conversations. The repeated checks took time away from incoming messages.
- **Smallest change:** The monitors can share a recent list of terminal panes and short views of their screens while checking progress. Each group covers at most twenty sessions. The existing direct checks still run before typing, stopping, restarting or ending a session.
- **Left out on purpose:** This changes preliminary observations for the session reaper and the stalled session monitor. It changes no timeout, authority to act or rule for ending a session.

### Summary of the change

The monitors can share a recent list of terminal panes and short views of their screens while checking progress. Each group covers at most twenty sessions. The existing direct checks still run before typing, stopping, restarting or ending a session.

### Decision-point inventory

- This changes preliminary observations for the session reaper and the stalled session monitor. It changes no timeout, authority to act or rule for ending a session.
- The observation expires within one second of the start of its read. A slow request may still be in progress when another reader arrives. When the result finally arrives the reader checks its age again.

### 1. Over-block

A missing, ambiguous or expired observation sends the caller to the existing direct check. A missed observation never establishes that a session ended. Busy machines can still have to make many direct checks.

### 2. Under-block

The pane identifier and process number must agree. An inherited account folder requires a direct query. The reaper excludes every session already pending termination from its sample.

### 3. Level-of-abstraction fit

Simplest sound route: Share terminal observations at the existing session manager. Each monitor still applies its own rules.

### Framework generality

All terminal session engines use the same progress checks. The shared reader runs only when asynchronous terminal access is enabled.

### 4. Signal and authority

A sample cannot authorize typing or ending a session. The existing termination authority still makes a fresh check. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The process table remains scoped to the observation. A missing process table cannot advance the stall baseline. The process number is an optional third argument after the freshness flag.

### 6. External surfaces

When many conversations are open, your agent can check their progress with fewer repeated requests. You do not need to do anything.

### 7. Multi-machine posture

Each server reads its own terminal panes. The sample resides in memory and never travels to another machine. Restarting discards it.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The final check still asks directly. Shared observations start no action on their own. A comparison of an earlier draft on 58 quiet sessions counted 15,045 and 13,676 terminal program starts in two ten-minute periods. The reduction was 9.1 percent. All 58 decisions agreed. The new reader kept sessions on 40 observations without usable information. The exercise did not cover active work or termination. The combined release still needs a live comparison.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing monitors provide the only triggers. Each batch consumes at most twenty names. Expiry only discards the temporary sample.

### Evidence pointers

tests/e2e/session-reaper-lifecycle.test.ts, tests/integration/tmux-resilience-slow-stub.test.ts, tests/unit/session-manager-tmux-async-wrapper.test.ts, tests/unit/session-reaper-wiring.test.ts, tests/unit/window-run-liveness-config-home-wiring.test.ts. A comparison of an earlier draft on 58 quiet sessions counted 15,045 and 13,676 terminal program starts in two ten-minute periods. The reduction was 9.1 percent. All 58 decisions agreed. The new reader kept sessions on 40 observations without usable information. The exercise did not cover active work or termination. The combined release still needs a live comparison.

### Seen before

Two background monitors repeatedly started a separate program to ask about the same running conversations. The repeated checks took time away from incoming messages.

### Constitution check

The review checked 113 standards and raised three questions.

The group size follows the existing terminal reader. The buffer holds 8 MiB. The test sends twenty panes with 250 lines of 200 multibyte characters each, roughly 3 MB before headers. This checks a demanding example. A larger screen can still exhaust the buffer and require a direct read. The next group handles the twenty-first session.

The one-second limit is the specified maximum age for these preliminary checks. It runs from the start of the observation, including time waiting for the terminal. A monitor that receives a late result falls back to the original check. Direct checks before an action remain mandatory regardless of age.

A missed observation starts no new monitoring round. The loop advances through a fixed list and the fallback reads only the session being examined. Expiry drops a sample without calling the terminal. Sustained slowness can still leave the original workload plus the cost of a grouped attempt. The comparisons on quiet sessions used revision 2, before combining it with the process checks. Measure the installed version separately.

### Second-pass review

**Reviewer:** Small Failures and Claude Builder Two

**Verdict:** Both reviewed the changes on the process sampling repair.

The two monitors share observations only. A session that could be terminated this round gets its own direct check. The last operation before typing, ending, stopping or restarting still asks directly. The checks include a renamed session, a changed process, an inherited account folder and a failed terminal query.

Both readers checked the two revised expectations for the transcript folder. The tests require the observed session folder when available and the direct lookup otherwise. All other code and tests stayed the same.

Tier 1. Runtime file: src/commands/server.ts, src/core/SessionManager.ts, src/core/watchPanes.ts, src/monitoring/SessionReaper.ts and src/monitoring/StaleSessionBackstop.ts. Test file: tests/e2e/session-reaper-lifecycle.test.ts, tests/integration/tmux-resilience-slow-stub.test.ts, tests/unit/session-manager-tmux-async-wrapper.test.ts, tests/unit/session-reaper-wiring.test.ts, tests/unit/window-run-liveness-config-home-wiring.test.ts.

- **Harm removed.** Two background monitors repeatedly started a separate program to ask about the same running conversations. The repeated checks took time away from incoming messages.
- **Smallest change.** The monitors can share a recent list of terminal panes and short views of their screens while checking progress. Each group covers at most twenty sessions. The existing direct checks still run before typing, stopping, restarting or ending a session.
- **Left out on purpose.** This changes preliminary observations for the session reaper and the stalled session monitor. It changes no timeout, authority to act or rule for ending a session.
- **Over-block and under-block.** A missing, ambiguous or expired observation sends the caller to the existing direct check. A missed observation never establishes that a session ended. Busy machines can still have to make many direct checks.
- **Failure.** The observation expires within one second of the start of its read. A slow request may still be in progress when another reader arrives. When the result finally arrives the reader checks its age again.
- **Does the server wait?** The observation expires within one second of the start of its read. A slow request may still be in progress when another reader arrives. When the result finally arrives the reader checks its age again.
- **Layer and authority.** A sample cannot authorize typing or ending a session. The existing termination authority still makes a fresh check. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each server reads its own terminal panes. The sample resides in memory and never travels to another machine. Restarting discards it.
- **External surfaces.** When many conversations are open, your agent can check their progress with fewer repeated requests. You do not need to do anything.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: The existing asynchronous terminal setting controls whether observations can be shared.

### Seen before

Two background monitors repeatedly started a separate program to ask about the same running conversations. The repeated checks took time away from incoming messages.

### Constitution check

The review checked 113 standards and raised three questions.

The group size follows the existing terminal reader. The buffer holds 8 MiB. The test sends twenty panes with 250 lines of 200 multibyte characters each, roughly 3 MB before headers. This checks a demanding example. A larger screen can still exhaust the buffer and require a direct read. The next group handles the twenty-first session.

The one-second limit is the specified maximum age for these preliminary checks. It runs from the start of the observation, including time waiting for the terminal. A monitor that receives a late result falls back to the original check. Direct checks before an action remain mandatory regardless of age.

A missed observation starts no new monitoring round. The loop advances through a fixed list and the fallback reads only the session being examined. Expiry drops a sample without calling the terminal. Sustained slowness can still leave the original workload plus the cost of a grouped attempt. The comparisons on quiet sessions used revision 2, before combining it with the process checks. Measure the installed version separately.

### Framework generality

All terminal session engines use the same progress checks. The shared reader runs only when asynchronous terminal access is enabled.

## Member: A message can wait briefly while a computer takes over

- **Harm:** The receiving computer could refuse a message immediately during a short gap in leadership.
- **Smallest change:** Allow a signed app request to wait up to twenty seconds for this computer to take over.
- **Left out on purpose:** Delivery on another computer and keeping the draft after refusal need a companion app change.

### Summary of the change

Allow a signed app request to wait up to twenty seconds for this computer to take over.

### Decision-point inventory

The earlier mobile chat handover work at cde398ae6f informed the design. The existing MobileChatRequestStore handles request identifiers without a second queue.

### 1. Over-block

A different leader means this computer refuses the request.

### 2. Under-block

Recent history can be missing on another computer. A repeat there may still arrive twice.

### 3. Level-of-abstraction fit

Simplest sound route: The receiving computer still checks the paired device, signature, topic and permissions. The wait cannot transfer authority.

### Framework generality

Messages can wait briefly while a computer takes over.

### 4. Signal and authority

The receiving computer still checks the paired device, signature, topic and permissions. The wait cannot transfer authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Tests exercise cancellation, repeats, attachment handling, device scope and the server path during a change of leader.

### 6. External surfaces

People sending a message from the paired app.

### 7. Multi-machine posture

The receiving computer still checks the paired device, signature, topic and permissions. The wait cannot transfer authority.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Allow a signed app request to wait up to twenty seconds for this computer to take over. Check that a waiting message is cancelled by an exact stop and that a repeat with a known receipt returns its recorded result.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Check that a waiting message is cancelled by an exact stop and that a repeat with a known receipt returns its recorded result.

### Evidence pointers

tests/e2e/mobile-chat-serving-audit-alive.test.ts, tests/integration/mobile-media-to-platform.test.ts, tests/integration/mobile-operator-chat.test.ts, tests/unit/mobile-chat-requests.test.ts. Check that a waiting message is cancelled by an exact stop and that a repeat with a known receipt returns its recorded result.

### Seen before

- **Searched:** src/core/MobileChatRequests.ts, src/server/AgentServer.ts, src/server/mobilePairingRoutes.ts
- **Who calls it:** People sending a message from the paired app.
- **Reused:** The earlier mobile chat handover work at cde398ae6f informed the design. The existing MobileChatRequestStore handles request identifiers without a second queue.
- **Not used:** Delivery on another computer and keeping the draft after refusal need a companion app change.

### Constitution check

The review checked 113 standards and raised four questions.

- Judgment Within Floors. The released apps retry after thirty seconds without a reply. A twenty-second ceiling leaves ten seconds for transport and processing. A takeover after the ceiling can still lead to a refusal.
- Ownership. The signed request names the original host. A different computer cannot verify how it arrived through the original connection. Only the receiving computer may resume it after confirming leadership and checking the request again. The app needs its own paired connection to send to another computer.
- Rule 31. A local receipt or a verified event from another computer can settle a repeat. Missing shared history still allows duplicate delivery across computers. The server never retries an uncertain send automatically. Released apps can retry after silence.
- Preservation. A refusal happens before delivery. Only the companion app can preserve unsent text across a refusal and offer a retry. This server change alone cannot guarantee that the text survives.

### Second-pass review

**Reviewer:** Claude Builder Three and Identity and Security Levels
**Verdict:** PASS on the code.

Both readers reviewed cancellation of a waiting send by an exact stop. The signature stays bound to the receiving computer. The companion app owns draft retention.

The final test checks for a pending receipt before the stop. Both reviewers checked the difference. Two immediate refusals would fail that test.

Tier 1. Runtime file: src/core/MobileChatRequests.ts, src/server/AgentServer.ts, src/server/mobilePairingRoutes.ts. Test file: tests/e2e/mobile-chat-serving-audit-alive.test.ts, tests/integration/mobile-media-to-platform.test.ts, tests/integration/mobile-operator-chat.test.ts, tests/unit/mobile-chat-requests.test.ts.

- **Harm removed.** The receiving computer could refuse a message immediately during a short gap in leadership.
- **Smallest change.** Allow a signed app request to wait up to twenty seconds for this computer to take over.
- **Left out on purpose.** Delivery on another computer and keeping the draft after refusal need a companion app change.
- **Over-block and under-block.** A different leader means this computer refuses the request. Recent history can be missing on another computer. A repeat there may still arrive twice.
- **Failure.** A lost connection can leave the result uncertain. Check the conversation before sending again.
- **Does the server wait?** Only the affected request waits, for up to twenty seconds. An exact stop never waits.
- **Layer and authority.** The receiving computer still checks the paired device, signature, topic and permissions. The wait cannot transfer authority. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The receiving computer still checks the paired device, signature, topic and permissions. The wait cannot transfer authority.
- **External surfaces.** People sending a message from the paired app.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

### Seen before

- **Searched:** src/core/MobileChatRequests.ts, src/server/AgentServer.ts, src/server/mobilePairingRoutes.ts
- **Who calls it:** People sending a message from the paired app.
- **Reused:** The earlier mobile chat handover work at cde398ae6f informed the design. The existing MobileChatRequestStore handles request identifiers without a second queue.
- **Not used:** Delivery on another computer and keeping the draft after refusal need a companion app change.

### Constitution check

The review checked 113 standards and raised four questions.

- Judgment Within Floors. The released apps retry after thirty seconds without a reply. A twenty-second ceiling leaves ten seconds for transport and processing. A takeover after the ceiling can still lead to a refusal.
- Ownership. The signed request names the original host. A different computer cannot verify how it arrived through the original connection. Only the receiving computer may resume it after confirming leadership and checking the request again. The app needs its own paired connection to send to another computer.
- Rule 31. A local receipt or a verified event from another computer can settle a repeat. Missing shared history still allows duplicate delivery across computers. The server never retries an uncertain send automatically. Released apps can retry after silence.
- Preservation. A refusal happens before delivery. Only the companion app can preserve unsent text across a refusal and offer a retry. This server change alone cannot guarantee that the text survives.

### Framework generality

Messages can wait briefly while a computer takes over.

## Member: An old Done button changes nothing any more

- **Harm:** A tap on an old Done button undid what the owner had decided after that message. On a test agent on 28 December 2026 it closed a project that had just been reopened, and one that had just been paused.
- **Smallest change:** The Done button carries the mark of its message, which the existing record of that message already holds. It counts only under the newest such message, and only while the owner has not paused, resumed, closed or reopened the project, confirmed a new list for it or said "Not yet" since. No new kind of record, setting or message.
- **Left out on purpose:** The pair Done and Not yet on a project with a card is unchanged. The dashboard and the phone close as before. The approved design text of the pause is not edited.

### Summary of the change

`doneStands` in src/core/ChiefOfStaffLoop.ts decides whether a Done under a message still counts. It reads `newestNoteWith` and `ownerDecidedAfter` in src/core/ChiefOfStaffStore.ts. The button is still sent at most once a day, and only for a project without a usable card: no Work Board, no card because of the limit of open or daily cards, or a card with a Done that no longer counts because a check failed since.

### Decision-point inventory

Does this Done still count? Only under the newest question with Done alone, for an open project that the owner has not paused, resumed, closed, reopened, given a new list or answered with "Not yet" since.

### 1. Over-block

A question about another project the next day makes the older unanswered button old too. So does a later question that was recorded but did not reach the chat. The owner can answer in words or wait for the next question.

### 2. Under-block

A pause on another machine that has not arrived yet is not known where the tap is handled, as before. If the owner takes back a tick on one point after the message, the newest Done still closes; their Done is then the later word. A machine that has not yet received the record of the message calls a valid button old and takes it away; the project stays open.

### 3. Level-of-abstraction fit

The one function that every tap under a Chief of Staff message passes, and the shared re-check immediately before a close is written.

### Framework generality

The rule sits in the server, so it holds for every agent framework.

### 4. Signal and authority

The owner decides; the rule only refuses a tap that their later decision has overtaken. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. Records and times are compared. No model call is added.

### 5. Interactions

The comparison runs before the checks are read, after them, and once more immediately before the close is written, so a pause in between and the first of two quick taps win. The limit of one question a day reads the same records as before.

### 6. External surfaces

One new sentence in the existing pop-up, and an old button goes away. No new message.

### 7. Multi-machine posture

The record of the message is shared between machines as before. A machine on an earlier version does not know the longer button and refuses it.

### 8. Rollback cost

Revert the commit. Buttons sent meanwhile are then refused. No migration or state repair.

### Conclusion

An old button no longer overrules a later decision. To be looked at after the installation on a test agent: reopen a project, pause another, and tap their old Done buttons.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry.

### Evidence pointers

tests/integration/cos-measured-restore.test.ts, tests/unit/ChiefOfStaffLoop.test.ts.

### Seen before

- **Searched:** an old Done button that closes a reopened or paused project, and a stale button in Telegram. The search covered chat, memory, handoffs, merged and open changes and the failure log.
- **Found:** the test on 28 December 2026 that showed this fault, and the change that gave projects with a card the pair Done and Not yet.
- **Differs:** that change tied the pair to its question and left the single button as it was. This change ties the single button to its message.

### Constitution check

The one run checked the change and raised five points.

- A question about another project makes an unanswered Done old, even if nothing changed in its own project. That is true and intended: only the newest question can be closed with a tap. The rule holds back a tap and never an answer in words, and the project stays open.
- The limit of one question a day is not explained. This change does not touch that limit.
- The mark of the newest recorded message is compared without proof that the message was delivered. The button holds the project and the mark together, and both are made for the same message. A later question that was recorded but did not arrive makes the older button old, which is named above as over-block.
- A machine that has not yet received the record of the message calls a valid button old and takes it away. That is true. It can happen when another machine takes over right after the question was sent. The project stays open and the owner can answer in words. A machine that lacks a newer decision can still accept an old Done, as before this change.
- The look through real Telegram is still to come. That is true and stated in the evidence. It stands on the list of open looks for this change, and the change does not count as done before it.

After the run, the results, these answers and the sentence about a missing record under "Under-block" were added. Nothing else in the texts changed.

### Second-pass review

**Reviewer:** Claude Builder Three, a session that did not write the change.

**Verdict:** CODE PASS on 29 December 2026 on head f858194ce20434ad54000c6aea6d1d9b7a73868e.

Runtime files: src/core/ChiefOfStaffLoop.ts and src/core/ChiefOfStaffStore.ts.

- **Harm removed.** A tap on an old button undid a decision the owner had made after that message: a reopening or a pause.
- **When this button is still sent.** At most once a day, and only for a project without a usable card: no Work Board on this agent, no card because the limit of open or daily cards is reached, or a card with a Done that no longer counts because a check failed since. In every other case the message carries Done and Not yet, which belong to the question on the card.
- **Smallest change.** Each message already leaves a record before it is sent, with a random mark in its key. The Done button now carries that mark, and the record says that it was a question with Done alone. No new kind of record, setting or message.
- **What counts as newest.** The newest question with Done alone, over all projects. If the agent asks about another project the next day, the older unanswered button is old too. The owner can answer in words, or wait for the next question.
- **What counts as a change since.** A pause, resume, close or reopening by the owner that was recorded after the message, a new list the owner confirmed for the project, and a later Not yet on the card. The time of the record is compared, not the time a message was written, because written words are recorded a little later.
- **While the tap is carried out.** The same comparison runs again after the checks were read and once more immediately before the close is written. A pause that lands in between wins, and so does the first of two quick taps.
- **Buttons from earlier versions.** They carry no mark and never count. They answer politely and go away.
- **Unchanged.** The tap on the dashboard with the PIN names no message and means now, so it closes as before, also a paused project. Finish on the phone, and Done and Not yet on a project with a card, are not touched. One case shows that the pair closes nothing after a pause or a reopening.
- **Over-block.** A message whose record could not be written has a button that counts as old. So has the newest one if a later question was recorded but did not reach the chat.
- **Under-block.** A pause on another machine that has not arrived yet is not known where the tap is handled, as before. If the owner takes back a tick on one point after the message, the newest Done still closes; their Done is then the later word. A machine that has not yet received the record of the message calls a valid button old and takes it away; the project stays open.
- **Design text.** The approved design of the owner's pause says that confirm-done stays allowed on a paused project. That now holds for the dashboard only. The text itself is not changed here.
- **Signal and authority.** The rule only refuses a tap. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The record is shared between machines as before. A machine on an earlier version does not know the longer button and refuses it.
- **Rollback.** Revert the commit. Buttons sent meanwhile are then refused by the earlier version. No migration or state repair.

### UX Impact

What the user sees: a tap on an old button answers `This is an old question.` together with the name of the project and how it stands, and the button goes away. The message `This question is no longer open.` stands under it.

### Seen before

- **Searched:** an old Done button that closes a reopened or paused project, and a stale button in Telegram. The search covered chat, memory, handoffs, merged and open changes and the failure log.
- **Found:** the test on 28 December 2026 that showed this fault, and the change that gave projects with a card the pair Done and Not yet.
- **Differs:** that change tied the pair to its question and left the single button as it was. This change ties the single button to its message.

### Constitution check

The one run checked the change and raised five points.

- A question about another project makes an unanswered Done old, even if nothing changed in its own project. That is true and intended: only the newest question can be closed with a tap. The rule holds back a tap and never an answer in words, and the project stays open.
- The limit of one question a day is not explained. This change does not touch that limit.
- The mark of the newest recorded message is compared without proof that the message was delivered. The button holds the project and the mark together, and both are made for the same message. A later question that was recorded but did not arrive makes the older button old, which is named above as over-block.
- A machine that has not yet received the record of the message calls a valid button old and takes it away. That is true. It can happen when another machine takes over right after the question was sent. The project stays open and the owner can answer in words. A machine that lacks a newer decision can still accept an old Done, as before this change.
- The look through real Telegram is still to come. That is true and stated in the evidence. It stands on the list of open looks for this change, and the change does not count as done before it.

After the run, the results, these answers and the sentence about a missing record under "Under-block" were added. Nothing else in the texts changed.

### Framework generality

The rule sits in the server, so it holds for every agent framework.

## Member: A saved web message is tried again when the address was briefly gone

- **Harm:** A gateway could return a generic 404 while the agent was unreachable. The web chat treated it as a final refusal and left the saved message waiting for a manual retry.
- **Smallest change:** Use the existing retry schedule for a final message send when the agent has not confirmed that the conversation is missing.
- **Left out on purpose:** The retry budget, original destination, request identity, attachments, sign-out rules and refusal controls stay the same.

### Summary of the change

A gateway could return a generic 404 while the agent was unreachable. The web chat treated it as a final refusal and left the saved message waiting for a manual retry. Use the existing retry schedule for a final message send when the agent has not confirmed that the conversation is missing.

### Decision-point inventory

Use the existing retry schedule for a final message send when the agent has not confirmed that the conversation is missing. Only the signed-in browser can resume its saved entry. The existing request identifier lets the receiving agent recognize a repeat.

### 1. Over-block

A confirmed refusal keeps the saved copy for review. A prolonged outage can still exhaust automatic attempts.

### 2. Under-block

The retry budget, original destination, request identity, attachments, sign-out rules and refusal controls stay the same.

### 3. Level-of-abstraction fit

Simplest sound route: Reuse the existing final-send classifier and the durable retry schedule. Start only with a saved authorized send. Stop on a receipt, an explicit refusal or the seven-attempt bound. Never change the destination or request identity.

### Framework generality

All engines use the same dashboard code.

### 4. Signal and authority

No permission changes. The retry budget, original destination, request identity, attachments, sign-out rules and refusal controls stay the same. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The sender already chose the message and destination. Only the agent can confirm that the chat has gone. No language model decides to send or changes the text.

### 5. Interactions

Check the Chats model together with the saved message runner. A temporary address failure must not change the handling of uploads.

### 6. External surfaces

Saved messages in Chats on the web dashboard.

### 6b. Operator-surface quality

Web chat users see the saved message after sending. First contact is the saved message in the open conversation.

### 6c. Delight the user

I opened the four screenshots listed below. In the 390 by 844 conversation the message remains above the composer. The old yellow refusal wraps onto a second line. With the repair, the smaller status beside the time says the message is saved and waiting. At 1280 by 728 the saved copy stays in the left column and the conversation on the right shows the same state. The person can wait for automatic delivery without pressing Resume. The stacked controls remain separated. The sample shows no internal request identifier.

A headless browser used a disposable agent and simulated the first responses. After a reload the generic address failure retried automatically with identical bytes and destination. The server history contained one matching message and the test agent received one delivery. The named missing chat, permission refusal and size limit waited for an explicit retry. A temporary rate limit waited seven seconds. Seven consecutive address failures stopped automatically and the saved draft survived another reload. The incomplete checks banner comes from the isolated fixture. The test does not establish full list coverage.

Before: upgrades/side-effects/shots/saved-chat-temporary-address/before-390.png

After: upgrades/side-effects/shots/saved-chat-temporary-address/after-390.png

Before: upgrades/side-effects/shots/saved-chat-temporary-address/before-reloaded.png

After: upgrades/side-effects/shots/saved-chat-temporary-address/after-reloaded.png

The four pictures were opened by the reviewer, Codex Builder Two. The two example messages differ. The retry and single delivery were verified separately from the screenshots.

### 7. Multi-machine posture

Only the signed-in browser can resume its saved entry. The existing request identifier lets the receiving agent recognize a repeat.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Use the existing retry schedule for a final message send when the agent has not confirmed that the conversation is missing. A generic missing-address reply leaves the send eligible for a retry. An explicit missing conversation stops automatic attempts.

### Class-Closure Declaration

`unbounded-self-action`: bounded retry. The persistent store bounds each step to seven attempts, checks the same signed-in session and enforces the next eligible time. The runner stops on success, refusal or exhaustion. Only the author can resume a held refusal.

### Evidence pointers

tests/unit/console-chats-model.test.ts, tests/unit/console-outbox-runner.test.ts. A generic missing-address reply leaves the send eligible for a retry. An explicit missing conversation stops automatic attempts.

### Seen before

- **Searched:** dashboard/console/chats-model.js, dashboard/console/outbox-runner.js and the tests in tests/unit/console-chats-model.test.ts, tests/unit/console-outbox-runner.test.ts.
- **Found:** A gateway could return a generic 404 while the agent was unreachable. The web chat treated it as a final refusal and left the saved message waiting for a manual retry.
- **Reused:** Use the existing retry schedule for a final message send when the agent has not confirmed that the conversation is missing.

### Constitution check

The review checked 113 standards. Three findings concern the existing attempt limit, convergence and the simplest repair.

The browser retries an already authorized send. It cannot determine whether an unreachable address means the agent received the request. Keeping the same destination and request identifier preserves that decision for the receiving agent. The existing limit of seven attempts per step is a safety bound shared with other temporary failures. There is no claim that seven is optimal. Continuing indefinitely would keep posting an old message without a new decision from its author. Exhaustion leaves it saved with a review action.

The runner asks the persistent store for a claim before each request. Claims check the live session, order and next eligible time. A successful receipt removes the pending send. A named refusal or exhaustion holds it. A reload cannot reset the counter. The person can inspect the conversation before resuming. No second timer or retry loop is introduced.

The simplest robust route is to use the existing send outcome in the final send branch. An explicit unknown conversation stops automatic attempts. A bare address error follows the same bounded schedule as a temporary disconnect. Upload status rules stay independent.

### Second-pass review

**Reviewer:** Codex Builder Two

**Verdict:** PASS on the code.

The reviewer checked the retry decision and the saved-message tests. A generic gateway error and an explicit unknown conversation take different paths. The review covers the source and tests. Browser evidence is separate.

I opened the four screenshots listed below. In the 390 by 844 conversation the message remains above the composer. The old yellow refusal wraps onto a second line. With the repair, the smaller status beside the time says the message is saved and waiting. At 1280 by 728 the saved copy stays in the left column and the conversation on the right shows the same state. The person can wait for automatic delivery without pressing Resume. The stacked controls remain separated. The sample shows no internal request identifier.

A headless browser used a disposable agent and simulated the first responses. After a reload the generic address failure retried automatically with identical bytes and destination. The server history contained one matching message and the test agent received one delivery. The named missing chat, permission refusal and size limit waited for an explicit retry. A temporary rate limit waited seven seconds. Seven consecutive address failures stopped automatically and the saved draft survived another reload. The incomplete checks banner comes from the isolated fixture. The test does not establish full list coverage.

Before: upgrades/side-effects/shots/saved-chat-temporary-address/before-390.png

After: upgrades/side-effects/shots/saved-chat-temporary-address/after-390.png

Before: upgrades/side-effects/shots/saved-chat-temporary-address/before-reloaded.png

After: upgrades/side-effects/shots/saved-chat-temporary-address/after-reloaded.png

The four pictures were opened by the reviewer, Codex Builder Two. The two example messages differ. The retry and single delivery were verified separately from the screenshots.

Tier 1. Runtime file: dashboard/console/chats-model.js, dashboard/console/outbox-runner.js. Test file: tests/unit/console-chats-model.test.ts, tests/unit/console-outbox-runner.test.ts.

- **Harm removed.** A gateway could return a generic 404 while the agent was unreachable. The web chat treated it as a final refusal and left the saved message waiting for a manual retry.
- **Smallest change.** Use the existing retry schedule for a final message send when the agent has not confirmed that the conversation is missing.
- **Left out on purpose.** The retry budget, original destination, request identity, attachments, sign-out rules and refusal controls stay the same.
- **Over-block and under-block.** The retry budget, original destination, request identity, attachments, sign-out rules and refusal controls stay the same.
- **Failure.** A confirmed refusal keeps the saved copy for review. A prolonged outage can still exhaust automatic attempts.
- **Does the server wait?** The existing timing rules stay in effect.
- **Layer and authority.** No permission changes. The retry budget, original destination, request identity, attachments, sign-out rules and refusal controls stay the same. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the signed-in browser can resume its saved entry. The existing request identifier lets the receiving agent recognize a repeat.
- **External surfaces.** Saved messages in Chats on the web dashboard.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: In a disposable chat, interrupt one send with a gateway response and reload. Check that the same message arrives once. Repeat with a confirmed missing chat and check that the draft waits for a person.

### Seen before

- **Searched:** dashboard/console/chats-model.js, dashboard/console/outbox-runner.js and the tests in tests/unit/console-chats-model.test.ts, tests/unit/console-outbox-runner.test.ts.
- **Found:** A gateway could return a generic 404 while the agent was unreachable. The web chat treated it as a final refusal and left the saved message waiting for a manual retry.
- **Reused:** Use the existing retry schedule for a final message send when the agent has not confirmed that the conversation is missing.

### Constitution check

The review checked 113 standards. Three findings concern the existing attempt limit, convergence and the simplest repair.

The browser retries an already authorized send. It cannot determine whether an unreachable address means the agent received the request. Keeping the same destination and request identifier preserves that decision for the receiving agent. The existing limit of seven attempts per step is a safety bound shared with other temporary failures. There is no claim that seven is optimal. Continuing indefinitely would keep posting an old message without a new decision from its author. Exhaustion leaves it saved with a review action.

The runner asks the persistent store for a claim before each request. Claims check the live session, order and next eligible time. A successful receipt removes the pending send. A named refusal or exhaustion holds it. A reload cannot reset the counter. The person can inspect the conversation before resuming. No second timer or retry loop is introduced.

The simplest robust route is to use the existing send outcome in the final send branch. An explicit unknown conversation stops automatic attempts. A bare address error follows the same bounded schedule as a temporary disconnect. Upload status rules stay independent.

### Framework generality

All engines use the same dashboard code.
