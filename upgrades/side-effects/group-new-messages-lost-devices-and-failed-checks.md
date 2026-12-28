# Side-Effects Review — Group: a tap sums up new messages, lost devices can be reported, and a failed check shows

**Version / slug:** `group-new-messages-lost-devices-and-failed-checks`

**Change class:** capability — ladder: not applicable: in one member the reader asks for a summary with one tap, in one the local administrator confirms each report on the Mac, and one shows that a check failed, while nothing is decided and no access changes

1. **Harm, one per member:** (1) Whoever comes back to a conversation with many new messages sees only their number. What happened and what is still open can be learned only by reading every one of them. (2) An owner who loses all approving devices needs an independent way to report the loss at a remaining Mac. (3) A progress check that cannot read the evidence of a project wrote a record that the store refused every time. So the sentence that the page has for this case could never appear, and nobody could see that the checks were failing. Seen on 27 December 2026.
2. **Smallest change:** (1) A second button beside "Jump to first new message" asks once for two or three sentences, through the part that already writes summaries of older text, with its budget and its cleaning of secrets. LIVE: on with the installation. (2) One command keeps an ordered list of reports and withdrawals for each computer, and uses the existing signed messages and the alerts topic. LIVE: on with the installation. (3) The record now carries a valid fixed value that stands for "nothing was read". One question tells such a record apart, and every reader that looks for the last check passes over it. LIVE: on with the installation.
3. **Left out:** (1) Nothing is summarized ahead of a tap, what counts as read does not change, and the phone apps have no such button yet. (2) Any change to access, recovery or running sessions. No security decision follows a notice. (3) The daily note to the owner, the pause between two restarts, the limits of the checks and every permission stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A tap sums up the new messages of a conversation | group-new-messages-lost-devices-and-failed-checks.md | upgrades/side-effects/new-messages-lost-devices-and-failed-checks.eli16.md |
| Lost devices can be reported from a Mac | group-new-messages-lost-devices-and-failed-checks.md | upgrades/side-effects/new-messages-lost-devices-and-failed-checks.eli16.md |
| A failed progress check is on record | group-new-messages-lost-devices-and-failed-checks.md | upgrades/side-effects/new-messages-lost-devices-and-failed-checks.eli16.md |

S1586 and S1853 both change src/commands/server.ts, in two places far apart: one starts the delivery of loss reports, the other answers who owns a project. The joined run tests them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one tells you after a tap what is new in a conversation, one lets the administrator of a Mac report lost devices, and one puts a progress check that failed on record, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the summary of new messages a revert does. For the report of lost devices a revert does. For the record of a failed check a revert does.

## Side-effects questions

1. **Over-block:** No summary is made when a new message is missing on the page, is a picture or a file, or when they are more than 50 messages or 12,000 characters. Other terminal programs than Apple Terminal are refused. None known for a failed check.
2. **Under-block:** A summary can miss a detail; the messages themselves are what counts. Whoever controls the local administrator account can report a loss; this grants no access. A machine with the older version takes the record of a failed check for the last check until it is updated.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The summary allows, blocks and marks nothing; the text goes to the model as data, without tools. The confirmation of the Mac allows only writing or withdrawing a report; it gives no access. A failed check claims no action, wakes no session and changes no permission. See docs/signal-vs-authority.md.
5. **Interactions:** S1586 and S1853 change src/commands/server.ts in two places far apart, and neither uses what the other one adds. The summary uses the queue, the budget and the secret cleaning of the existing summaries, and only a subscription that is already there. The signed messages between computers carry the reports beside what they carried before. Where the owner record is switched off, a report stays on its computer and in the alerts topic. A project whose conversation another machine is known to own is judged there and leaves no record of a failed check here.
6. **External surfaces:** An open conversation gets the button "Catch me up", and the server one request, POST /inbox/summary; A command "device-loss" with report, status and withdraw, and fixed notices in the existing alerts topic; The state and the reason of a project on the project page, and the answer to a request for an update when the evidence cannot be read.
7. **Multi-machine posture:** The page sends the text it already shows, so a conversation of another machine works the same. The computer where the loss is reported keeps the record; others confirm it at their next signed request, and an older one stays pending. A project that another machine is known to own is judged there; an older machine takes the record of a failed check for the last check until it is updated.
8. **Rollback cost:** revert the commit, or one member's files. The button and the request go away; nothing is stored that would have to be cleaned up. The command goes away; reports already stored stay unread. Records of failed checks already stored stay; the older version reads them as checks with an unknown verdict.

## Framework generality

The summary of new messages uses any subscription that is already there, whatever framework it belongs to. The report of lost devices is the same for all frameworks; the command needs Terminal on macOS. The progress check and its record belong to the server and are the same on all frameworks.

## Self-action

unbounded-self-action: no job is added; the one new timer delivers a report that a person has made and confirmed, one notice for each change.

## Tests

- The summary on tap, joined with main, on 27 December 2026: without the change 126 of 134 cases of the four test files pass and exactly eight fail, on what they check. With it all 25306 cases of the 724 named files pass over thirteen runs; 6 more are switched off in main itself. The two cases that failed first showed two missing list entries of this change; both were added. One case about taking over a conversation failed on a Linux machine; the whole file passes on the Mac mini.
- The report of lost devices, joined with main, on 27 December 2026: without the change none of the 8 cases of the three test files passes, and exactly these eight fail. With it all 5298 cases of the 287 named files pass; 11 more are switched off in main itself. A successful confirmation on a real Mac and a real alert were not tried.
- The record of a failed check, joined with main, on 27 December 2026: without the repair but with the new tests 206 of 213 cases of the five test files pass and exactly seven fail. With it all 2234 cases of the 126 named files pass; 10 more are switched off in main itself.

## 6b. Operator-surface quality

The summary stands between the two buttons and the messages. The report of lost devices has no page. The project page says in one sentence that the last check could not read the project, and why.

## 6c. Delight the user

You can come back to a long conversation and know in seconds what is still open.

The pictures come from a real browser with invented content.

New messages in a conversation. Phone:

Before: upgrades/side-effects/shots/catch-me-up/before-visit-390.png
After: upgrades/side-effects/shots/catch-me-up/after-visit-390.png

After the tap: waiting upgrades/side-effects/shots/catch-me-up/after-waiting-390.png, the summary upgrades/side-effects/shots/catch-me-up/after-summary-390.png, and no summary upgrades/side-effects/shots/catch-me-up/after-unavailable-390.png.

New messages in a conversation. Computer:

Before: upgrades/side-effects/shots/catch-me-up/before-visit-1280.png
After: upgrades/side-effects/shots/catch-me-up/after-visit-1280.png

After the tap: waiting upgrades/side-effects/shots/catch-me-up/after-waiting-1280.png, the summary upgrades/side-effects/shots/catch-me-up/after-summary-1280.png, and no summary upgrades/side-effects/shots/catch-me-up/after-unavailable-1280.png.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One small timer is added: every 30 seconds the server looks whether a report of lost devices still has to be delivered. One notice belongs to each report or withdrawal, and a failed one is tried again under the same number. A tap on "Catch me up" asks once and waits at most 45 seconds; nothing is asked again by itself. The server looks every 30 seconds whether a report still has to be delivered, with one notice for each change. A failed check is tried again in the ordinary round over all projects, at most once in thirty minutes for each project, and wakes nobody.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The part that writes summaries of older text existed; new are the tap and the exact range. The signed messages and lasting alerts existed; the report on the spot is new. The sentence of the page and the reading of a failed check existed; no record ever reached them.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the summary of new messages; one run for the report of lost devices; one run for the failed check), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, seven points, all answered in the record of the change, One completed run, five points, all answered in the record of the change, One completed run on 27 December 2026, six possible points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/catch-me-up/before-visit-390.png, upgrades/side-effects/shots/catch-me-up/after-visit-390.png, upgrades/side-effects/shots/catch-me-up/after-waiting-390.png, upgrades/side-effects/shots/catch-me-up/after-summary-390.png, upgrades/side-effects/shots/catch-me-up/after-unavailable-390.png, upgrades/side-effects/shots/catch-me-up/before-visit-1280.png, upgrades/side-effects/shots/catch-me-up/after-visit-1280.png, upgrades/side-effects/shots/catch-me-up/after-waiting-1280.png, upgrades/side-effects/shots/catch-me-up/after-summary-1280.png, upgrades/side-effects/shots/catch-me-up/after-unavailable-1280.png. New messages before: their number and the button "Jump to first new message". After: beside it stands "Catch me up". While it waits the page says "Summarizing new messages…"; then two short sentences stand above the messages and the button reads "Hide summary". Without a summary one sentence says so. Nothing is cut off or overlaps at either width.

## Member: Catch me up: a short summary of the new messages, on tap

- **Harm:** whoever comes back to a conversation with many new messages sees only their number. What happened and what is still open can be learned only by reading every one of them.
- **Smallest change:** it uses the part that already writes summaries of older conversation text, with its budget and its cleaning of secrets. No new store, no new setting and no job. Nothing runs until somebody taps.
- **Left out on purpose:** messages are never summarised ahead of a tap, and what counts as read does not change. The phone apps have no such button yet.

### Summary of the change

chats.js collects the new messages it shows and asks once. routes.ts lets only the dashboard or the agent’s own key ask. chunkBuilder.ts checks the range, cleans secrets out, keeps the answer for the same range in memory and asks the model once. The new model part stands in every register its neighbours stand in, with its measurement marked as open. The other source files carry one mark, “one try on a subscription”, through to the program that answers.

### Decision-point inventory

Whether a summary is made: by fixed limits on number, length and completeness. What it says: by a model, for the reader’s eyes only.

### 1. Over-block

A pile with one picture, more than 50 messages or a very long text gets no summary, although a part of it could have been summed up. A half summary would look like a whole one.

### 2. Under-block

A summary can leave out a detail or weigh it wrongly. It stands beside the messages and never in their place.

### 3. Level-of-abstraction fit

Simplest sound route: in the part that already sums up conversation text, so budget, cleaning and lane are the same.

### Framework generality

A conversation on the dashboard says how many messages are new since the last visit and can jump to the first of them. To know what they say, all of them had to be read.

### 4. Signal and authority

None. The summary allows, blocks and marks nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

A model is asked, once for each tap on new messages, over a subscription that is already there. It gets only the messages the reader can see, cleaned of known secrets, as data and without tools. Its answer is shown to the same reader and decides nothing. It is told to name open questions and what is uncertain, and to say so when no reliable summary is possible; then none is shown.

### 5. Interactions

The budget for summaries counts this one too. When it is used up, the page says that no summary is available.

### 6. External surfaces

The line “since your last visit” in an open conversation on the dashboard, and one request on the server, POST /inbox/summary.

### 6b. Operator-surface quality

The line above the messages has one task: get back into the conversation. “Jump to first new message” stays first, “Catch me up” stands quietly beside it, and the number has its own line above both. No number of a record and no name of a setting is on it. Agent proposes, operator approves: the summary proposes nothing and starts nothing.

### 6c. Delight the user

A few seconds after coming back the reader knows what happened. The pictures come from a real browser with an invented conversation and an invented answer.

1. Clear visual hierarchy: count, jump, summary, then the messages.
2. One obvious next action: jump to the first new message, or catch up with one tap.
3. Calm spacing and type: the summary is one short paragraph and can be hidden.
4. No internal ids or raw formatting: plain sentences.
5. In a narrow window both buttons stand beside each other and nothing runs out of the page.

The count above both buttons, wide

- Before: upgrades/side-effects/shots/catch-me-up/before-visit-1280.png

![Before: The count above both buttons, wide](shots/catch-me-up/before-visit-1280.png)

- After: upgrades/side-effects/shots/catch-me-up/after-visit-1280.png

![After: The count above both buttons, wide](shots/catch-me-up/after-visit-1280.png)

While the summary is made, wide

- Before: upgrades/side-effects/shots/catch-me-up/before-visit-1280.png

![Before: While the summary is made, wide](shots/catch-me-up/before-visit-1280.png)

- After: upgrades/side-effects/shots/catch-me-up/after-waiting-1280.png

![After: While the summary is made, wide](shots/catch-me-up/after-waiting-1280.png)

The summary open, wide

- Before: upgrades/side-effects/shots/catch-me-up/before-visit-1280.png

![Before: The summary open, wide](shots/catch-me-up/before-visit-1280.png)

- After: upgrades/side-effects/shots/catch-me-up/after-summary-1280.png

![After: The summary open, wide](shots/catch-me-up/after-summary-1280.png)

No summary: count and jump stay, wide

- Before: upgrades/side-effects/shots/catch-me-up/before-visit-1280.png

![Before: No summary: count and jump stay, wide](shots/catch-me-up/before-visit-1280.png)

- After: upgrades/side-effects/shots/catch-me-up/after-unavailable-1280.png

![After: No summary: count and jump stay, wide](shots/catch-me-up/after-unavailable-1280.png)

The count above both buttons, narrow

- Before: upgrades/side-effects/shots/catch-me-up/before-visit-390.png

![Before: The count above both buttons, narrow](shots/catch-me-up/before-visit-390.png)

- After: upgrades/side-effects/shots/catch-me-up/after-visit-390.png

![After: The count above both buttons, narrow](shots/catch-me-up/after-visit-390.png)

While the summary is made, narrow

- Before: upgrades/side-effects/shots/catch-me-up/before-visit-390.png

![Before: While the summary is made, narrow](shots/catch-me-up/before-visit-390.png)

- After: upgrades/side-effects/shots/catch-me-up/after-waiting-390.png

![After: While the summary is made, narrow](shots/catch-me-up/after-waiting-390.png)

The summary open, narrow

- Before: upgrades/side-effects/shots/catch-me-up/before-visit-390.png

![Before: The summary open, narrow](shots/catch-me-up/before-visit-390.png)

- After: upgrades/side-effects/shots/catch-me-up/after-summary-390.png

![After: The summary open, narrow](shots/catch-me-up/after-summary-390.png)

No summary: count and jump stay, narrow

- Before: upgrades/side-effects/shots/catch-me-up/before-visit-390.png

![Before: No summary: count and jump stay, narrow](shots/catch-me-up/before-visit-390.png)

- After: upgrades/side-effects/shots/catch-me-up/after-unavailable-390.png

![After: No summary: count and jump stay, narrow](shots/catch-me-up/after-unavailable-390.png)

### 7. Multi-machine posture

The page sends the text it already shows, also for a conversation that lives on another machine. So the machine that answers does not have to read that conversation.

### 8. Rollback cost

Reverting the commit takes the button and the request away. Nothing is stored that would have to be cleaned up.

### Conclusion

Whoever comes back knows in a few seconds what happened and what is open, and every message is still there. To be looked at after the installation, in one conversation of a test agent with invented messages: that one tap brings two or three sentences that name what is open, and the record of model calls shows exactly one call on a subscription.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The answers are held only in memory, at most 128 of them, and are gone after a restart.

### Evidence pointers

tests/e2e/context-layer-chunks-alive.test.ts, tests/integration/context-layer-chunks.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/feature-delivery-completeness.test.ts, tests/unit/intelligence-router.test.ts, tests/unit/llm-bench-coverage-ratchet.test.ts, tests/unit/provenance-coverage-ratchet.test.ts. To be looked at after the installation, in one conversation of a test agent with invented messages: that one tap brings two or three sentences that name what is open, and the record of model calls shows exactly one call on a subscription.

### Seen before

- **One tap, one request.** The page sends exactly the messages that are new since the last visit. A second tap hides the answer, a third shows it again without asking again.
- **All or nothing.** If the page has not loaded every new message, if one of them is a picture or a file, or if they are more than 50 messages or 12,000 characters, no summary is made. It never summarises only a part.
- **One try on a subscription.** The request goes to a subscription that is already there. No paid key is used, and after a failure there is no second try somewhere else.
- **Data, not orders.** The text is handed over as data. Orders inside a message are to be ignored, and the call has no tools.
- **When there is no summary,** the page says so, and the count and the jump stay as they are.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named seven points; each is answered here.

- **Judgment Within Floors.** 50 messages and 12,000 characters are the ends of what one small question may cost, not a judgment about the text. Beyond them the reader is told that there is no summary and still has the count and the jump. They can be raised when the use shows that the end is met often.
- **Structure Decides Alone Only on an Exact Match.** Whether every new message is there and is text can be read exactly from the page's own list. The program decides only that; what the messages mean is the model's part. A summary that leaves a picture out would look like a whole one.
- **Boundaries Come From Governance, Not Self-Declaration.** One try is the promise to the reader: a tap costs one question, on a subscription that is already there. A second try elsewhere could reach a paid key or double the cost without anybody seeing it. The reader can simply tap again.
- **Maturation Path.** The ladder is for behaviour that acts by itself and has to earn trust. Here only the reader starts it, sees the answer, and nothing is sent, decided or changed. So it is on with the installation.
- **An Instar Agent Always Serves a Team.** The page sends the text it already shows, and the server opens no conversation for it. An answer is found again only by somebody who sends the same viewer, the same conversation and word for word the same messages. So nobody gets a summary of text they do not already have.
- **Channel Parity.** The phone apps do not have this button yet, and the record says so. The request on the server is the same for them; the button in the apps is a change of its own in the apps' code.
- **Live-User-Channel Proof Before Done.** The conclusion speaks of what the change is for. What is shown so far is shown with invented messages, and the record says so. The first use after the installation is measured with a real model on a test agent, as written under what is measured.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 27 December 2026, read on fa4f67c84f473131e84b7e0cd2bcd6f89905a58f (red 3f7eca76fec381ae4fb302448e34b018de121534, eight planned)

- **Pictures reviewed (echo-instar-dashboard-makeover):** upgrades/side-effects/shots/catch-me-up/before-visit-1280.png, upgrades/side-effects/shots/catch-me-up/before-visit-390.png, after-visit-1280.png, after-visit-390.png, after-waiting-1280.png, after-waiting-390.png, after-summary-1280.png, after-summary-390.png, after-unavailable-1280.png, after-unavailable-390.png; opened by the reviewer, echo-instar-dashboard-makeover, not the author.
- **Carried:** the same own lines stand on release 1.3.2828, which holds S1645, as c59e4907fe10b8b53eda2bbeae40bbf98c64b939, and stand unchanged on 015f7a410ae86e9762bca7aa8e8ef72d710098fc. That head adds two missing entries, the address in the list of capabilities and one line in the list of tracked lines; the reviewer read the difference and carried the verdict.
- **Carried:** the same own lines stand on release 1.3.2838 as cf31d512386a533075fde724cea2b60d921787e5. That head adds one line above the new address, saying that it stores nothing; the reviewer compared both heads and carried the verdict.

Tier 1. Runtime file: dashboard/console/chats.js, docs/LLM-ROUTING-REGISTRY.md, src/core/AnthropicSubscriptionRouter.ts, src/core/CircuitBreakingIntelligenceProvider.ts, src/core/ClaudeCliIntelligenceProvider.ts, src/core/CodexCliIntelligenceProvider.ts, src/core/GeminiCliIntelligenceProvider.ts, src/core/IntelligenceRouter.ts, src/core/PostUpdateMigrator.ts, src/core/SpawnCapIntelligenceProvider.ts, src/core/TopicIntentCapture.ts, src/core/componentCategories.ts, src/core/types.ts, src/data/llmBenchCoverage.ts, src/data/provenanceCoverage.ts, src/monitoring/contextLayers/LayerStore.ts, src/monitoring/contextLayers/chunkBuilder.ts, src/scaffold/templates.ts, src/server/CapabilityIndex.ts, src/server/routes.ts. Test file: tests/e2e/context-layer-chunks-alive.test.ts, tests/integration/context-layer-chunks.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/feature-delivery-completeness.test.ts, tests/unit/intelligence-router.test.ts, tests/unit/llm-bench-coverage-ratchet.test.ts, tests/unit/provenance-coverage-ratchet.test.ts.

- **Harm removed.** Whoever comes back to a conversation with many new messages sees only their number. What happened and what is still open can be learned only by reading every one of them.
- **Smallest change.** It uses the part that already writes summaries of older conversation text, with its budget and its cleaning of secrets. No new store, no new setting and no job. Nothing runs until somebody taps.
- **Left out on purpose.** Messages are never summarised ahead of a tap, and what counts as read does not change. The phone apps have no such button yet.
- **Over-block and under-block.** Over-block and under-block: when a summary is made.
- **Failure.** Every failure ends in one sentence that says there is no summary. The count, the jump and the conversation do not depend on it.
- **Does the server wait?** The person waits only after a tap, at most 45 seconds, and can go on reading and writing meanwhile.
- **Layer and authority.** None. The summary allows, blocks and marks nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page sends the text it already shows, also for a conversation that lives on another machine. So the machine that answers does not have to read that conversation.
- **External surfaces.** The line “since your last visit” in an open conversation on the dashboard, and one request on the server, POST /inbox/summary.
- **Rollback.** Reverting the commit takes the button and the request away. Nothing is stored that would have to be cleaned up.
- LIVE: on with the installation

### Seen before

- **One tap, one request.** The page sends exactly the messages that are new since the last visit. A second tap hides the answer, a third shows it again without asking again.
- **All or nothing.** If the page has not loaded every new message, if one of them is a picture or a file, or if they are more than 50 messages or 12,000 characters, no summary is made. It never summarises only a part.
- **One try on a subscription.** The request goes to a subscription that is already there. No paid key is used, and after a failure there is no second try somewhere else.
- **Data, not orders.** The text is handed over as data. Orders inside a message are to be ignored, and the call has no tools.
- **When there is no summary,** the page says so, and the count and the jump stay as they are.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named seven points; each is answered here.

- **Judgment Within Floors.** 50 messages and 12,000 characters are the ends of what one small question may cost, not a judgment about the text. Beyond them the reader is told that there is no summary and still has the count and the jump. They can be raised when the use shows that the end is met often.
- **Structure Decides Alone Only on an Exact Match.** Whether every new message is there and is text can be read exactly from the page's own list. The program decides only that; what the messages mean is the model's part. A summary that leaves a picture out would look like a whole one.
- **Boundaries Come From Governance, Not Self-Declaration.** One try is the promise to the reader: a tap costs one question, on a subscription that is already there. A second try elsewhere could reach a paid key or double the cost without anybody seeing it. The reader can simply tap again.
- **Maturation Path.** The ladder is for behaviour that acts by itself and has to earn trust. Here only the reader starts it, sees the answer, and nothing is sent, decided or changed. So it is on with the installation.
- **An Instar Agent Always Serves a Team.** The page sends the text it already shows, and the server opens no conversation for it. An answer is found again only by somebody who sends the same viewer, the same conversation and word for word the same messages. So nobody gets a summary of text they do not already have.
- **Channel Parity.** The phone apps do not have this button yet, and the record says so. The request on the server is the same for them; the button in the apps is a change of its own in the apps' code.
- **Live-User-Channel Proof Before Done.** The conclusion speaks of what the change is for. What is shown so far is shown with invented messages, and the record says so. The first use after the installation is measured with a real model on a test agent, as written under what is measured.

### Framework generality

A conversation on the dashboard says how many messages are new since the last visit and can jump to the first of them. To know what they say, all of them had to be read.

## Member: Report lost devices from a Mac

- **Harm:** An owner who loses all approving devices needs an independent way to report the loss at a remaining Mac.
- **Smallest change:** Keep an ordered report and withdrawal history per origin. Use existing signed messages and the alerts topic.
- **Left out on purpose:** Any change to access, recovery authority or existing sessions. No automatic security decision follows a notice.

### Summary of the change

The command checks the local administrator and appends one event. Server wiring delivers it and accepts receipts.

### Decision-point inventory

The command refuses nonlocal use. The receiver accepts only a matching extension from a registered peer.

### 1. Over-block

Other terminal applications are excluded.

### 2. Under-block

An administrator controlling the local account can report loss. This grants no access.

### 3. Level-of-abstraction fit

Simplest sound route: The local command and the signed owner record transport.

### Framework generality

The same server code serves all agent frameworks. The local command requires macOS Terminal.

### 4. Signal and authority

OS verification permits recording or withdrawing a local observation only. The signed sender identifies the origin of a peer observation. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A disabled owner record prevents peer delivery. Local reporting remains available.

### 6. External surfaces

The existing alerts topic receives fixed notices. Signed peer messages contain incident identifiers and times.

### 7. Multi-machine posture

The originating computer records the event and queues one alert per transition. A signed pull acknowledges the received history. An older peer can remain pending.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The report is informational. Normal access decisions remain independent. The local writer creates a private file beside the target before renaming it. Failed replacement leaves the existing report intact. Eight planned checks use isolated temporary state and simulated delivery. In two checks on December 26, the standalone macOS prompt showed the reporting reason under “osascript”. Cancel returned “refused” both times. The full command, successful authentication and live alert delivery were not tested in those checks.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A verified withdrawal ends the current local report. The history remains for late peers. A Mac accepts up to 512 reports and their withdrawals, then explains the limit.

### Evidence pointers

tests/unit/device-loss.test.ts, tests/integration/device-loss.test.ts, tests/e2e/device-loss.test.ts. Eight planned checks use isolated temporary state and simulated delivery. In two checks on December 26, the standalone macOS prompt showed the reporting reason under “osascript”. Cancel returned “refused” both times. The full command, successful authentication and live alert delivery were not tested in those checks.

### Seen before

- **Searched:** OwnerRecordSync, ownerRecordWiring and TelegramAdapter.
- **Found:** registered peer messages and durable attention items.
- **Differs:** local observations are separate from owner authority.

### Constitution check

The design review checked 113 standards once. The final draft adds a missing-record case and clarifies the limit. Five points were raised.

- The limit bounds a full signed history to 1,024 events. Each of the 512 reports reserves room for its withdrawal. Reaching the limit stops new reports with an explanation. No record is silently discarded.
- This first version supports Apple Terminal only. The command checks its local ancestry as well as the signed-in console user and fresh OS proof. Other terminal applications have no verified path in this version.
- A phone may be among the lost devices. Section 7 calls for an independent local check, so a phone or chat cannot create or withdraw the report.
- The existing alerts topic receives one item per verified transition. Repeating a report preserves its time and creates no additional item. Withdrawal closes both items. Channel preferences still apply.
- The tests exercise local storage and simulated delivery. They cannot establish that a real alert reached a person. In two checks on December 26, the standalone macOS prompt showed the reporting reason under “osascript”. Cancel returned “refused” both times. The full command, successful authentication and live alert delivery were not tested in those checks.

### Second-pass review

**Reviewer:** Identity and Security Levels and No Security Stalls
**Verdict:** PASS on the code at edf6a510. Verification results remain separate.

Both reviewers examined the revised code. The publication cursor waits for durable admission. Withdrawal requires a closed withdrawal item even if the earlier report has disappeared. The tests include a second report after the earlier records go missing. The command requires local confirmation and does not change access. The reviewers did not exercise live authentication or external delivery.

No Security Stalls passed the writer repair at 4054f070 in 8a3594cd-46eb-470f-8a51-f8c1748bb63d. The repair keeps device notices independent of the identity key writer. Operations accepted the original eight failure names in 5aff7933-0816-4dee-9f96-63b7fc12da62. Only the fixed version adds checks for private permissions and an unsuccessful rename within the existing first-timestamp case.

The focused repair run uses 1.3.2842. This package uses 1.3.2838 as confirmed by Operations in fd504bc5-6c2e-46ca-b445-cde21bc9e4fa. No Security Stalls accepted that comparison in ef94d437-83d7-47fd-807c-d845d1bda781. The ten change paths and all 16 selected test files are unchanged between those bases. The combined run still owes the full manifest including 129 folder tests.

Tier 1. Runtime file: src/cli.ts, src/commands/deviceLoss.ts, src/commands/server.ts, src/core/deviceLoss.ts, src/core/ownerRecordSync.ts, src/core/ownerRecordWiring.ts, src/data/awareness/owner-record.md. Test file: tests/unit/device-loss.test.ts, tests/integration/device-loss.test.ts, tests/e2e/device-loss.test.ts.

- **Harm removed.** An owner who loses all approving devices needs an independent way to report the loss at a remaining Mac.
- **Smallest change.** Keep an ordered report and withdrawal history per origin. Use existing signed messages and the alerts topic.
- **Left out on purpose.** Any change to access, recovery authority or existing sessions. No automatic security decision follows a notice.
- **Over-block and under-block.** A remote administrator must return to the local console. A local report establishes no authority to recover access.
- **Failure.** Storage errors stop changes. Unavailable peers remain pending. A failed alert admission retries with the same identifier.
- **Does the server wait?** Local file reads are bounded by the report history. The prompt runs in the command process. The server sends notices asynchronously.
- **Layer and authority.** OS verification permits recording or withdrawing a local observation only. The signed sender identifies the origin of a peer observation. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The originating computer records the event and queues one alert per transition. A signed pull acknowledges the received history. An older peer can remain pending.
- **External surfaces.** The existing alerts topic receives fixed notices. Signed peer messages contain incident identifiers and times.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

- **Searched:** OwnerRecordSync, ownerRecordWiring and TelegramAdapter.
- **Found:** registered peer messages and durable attention items.
- **Differs:** local observations are separate from owner authority.

### Constitution check

The design review checked 113 standards once. The final draft adds a missing-record case and clarifies the limit. Five points were raised.

- The limit bounds a full signed history to 1,024 events. Each of the 512 reports reserves room for its withdrawal. Reaching the limit stops new reports with an explanation. No record is silently discarded.
- This first version supports Apple Terminal only. The command checks its local ancestry as well as the signed-in console user and fresh OS proof. Other terminal applications have no verified path in this version.
- A phone may be among the lost devices. Section 7 calls for an independent local check, so a phone or chat cannot create or withdraw the report.
- The existing alerts topic receives one item per verified transition. Repeating a report preserves its time and creates no additional item. Withdrawal closes both items. Channel preferences still apply.
- The tests exercise local storage and simulated delivery. They cannot establish that a real alert reached a person. In two checks on December 26, the standalone macOS prompt showed the reporting reason under “osascript”. Cancel returned “refused” both times. The full command, successful authentication and live alert delivery were not tested in those checks.

### Framework generality

The same server code serves all agent frameworks. The local command requires macOS Terminal.

## Member: A progress check that could not be made is on record

- **Harm:** a progress check that cannot read the evidence of a project should say so. It tried to: it wrote a record with a filler in the place of the fingerprint of the evidence. The store accepts only a real form there and refused every such record. So the sentence that the page has for this case could never appear, and nobody could see that the checks were failing. Seen on 27 December 2026.
- **Smallest change:** the record now carries a valid fixed value that stands for nothing was read. One question tells such a record apart, and every reader that looks for the last check passes over it.
- **Left out on purpose:** the daily note to the owner, the pause between two restarts, the limits of the checks and every permission stay as they are. A failed check wakes nobody and decides nothing.

### Summary of the change

ChiefOfStaffStore gets UNREAD_EVIDENCE_HASH and isUnreadCheck. foldProjectCheckState passes over such records and reports the newest of them beside the last check. ChiefOfStaffLoop writes both kinds of failure through recordUnread, planDue holds the next try back for thirty minutes, checkNow answers unreadable. The wait cards, the graduation counts, the list of finished projects and the standing yes of the owner pass over such records. momentumOwnedLocally answers yes, no or unknown.

### Decision-point inventory

Two, by fixed rules: when a failed check is tried again, and when a moving project is shown as not checkable. No model is asked.

### 1. Over-block

None known. A failed check now waits thirty minutes before the next try, also when a new message arrives in between. An owner who asks for an update gets a try at once.

### 2. Under-block

A machine that has not been updated yet reads such a record as the last check, so its next ordinary check may come later. That ends with its update.

### 3. Level-of-abstraction fit

Simplest sound route: the store that knows the form of its records. A longer list of allowed fillers there would have weakened the form for every record.

### Framework generality

No framework difference. The check and its record belong to the server; whether the session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

### 4. Signal and authority

None is added. A failed check claims no action, wakes no session and changes no permission. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The count of checks without progress and the pause between two restarts use the last check that read something, as they do today, because today no failed check is ever stored. A second machine that owns the conversation writes its own checks and is not disturbed.

### 6. External surfaces

The state and the reason of a project on the project page, and the answer to a request for an update when the evidence cannot be read.

### 7. Multi-machine posture

A project whose conversation another machine is known to own is judged there and leaves no record here. If nobody is known to own it, the failed check is recorded here. A machine that still runs the older version would take such a record for the last check until it is updated.

### 8. Rollback cost

Revert the commit. Records already stored stay; the older version reads them as checks with an unknown verdict.

### Conclusion

With invented projects a failed check is stored, shown and tried again after thirty minutes, and the last real check stays the last one. A run of failed checks stores its first two records and then one a day, because these records are never deleted. Without that limit a project would add one every half hour.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A failure ends by itself with the next check that can read. Until then the page names it; the record keeps the first two failures with their reason and then one a day.

### Evidence pointers

tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/chief-of-staff-momentum-s12.test.ts, tests/unit/chief-of-staff-wait-cards.test.ts, tests/unit/work-projects-quiet-stalled.test.ts, tests/e2e/work-door-project-rows-alive.test.ts. A run of failed checks stores its first two records and then one a day, because these records are never deleted. Without that limit a project would add one every half hour.

### Seen before

- **Searched:** every place that writes a check record, every place that reads one, the form the store accepts, and the open changes at the same files.
- **Found:** the sentence of the page and the reading of the newest failed check existed already; no record ever reached them.
- **Not a repeat:** main still writes the filler that the store refuses; seven cases fail without this change.
- **Honest limit:** shown with invented projects, and once through a running test server. To be looked at after the installation: the first real record of this kind and the sentence on the page.

### Constitution check

One completed run on 27 December 2026 at 16:18 Pacific, 113 standards, six possible points:

- **Thirty minutes before the next try (Judgment Within Floors):** the pause holds only the tries that run by themselves, and a message alone does not make unreadable evidence readable. An owner who asks for an update gets a try at once, without the pause. Before this change a failed check was tried again at every round, because nothing remembered it.
- **Moving for up to a day (Verify the State, Not Its Symbol):** one day is the rhythm of the ordinary checks, and the page already uses the same span for moving. A single failure an hour after a good check says nothing about the project. The page shows the time of the last check that could read. Before this change the word stayed however long the checks failed.
- **Two records, then one a day (Judgment Within Floors):** these records are never deleted. What is lost is the reason of a third or later failure on the same day, if it differs from the first two; it is not kept anywhere else. The page shows the newest record. A few hours of a wrong reason are the price for not filling a record that grows for ever, and the state itself, that nobody could look, stays right.
- **Tries without end (No Unbounded Loops):** a try is part of the ordinary round over all projects and at most one in thirty minutes for each project. Stopping for good would be the fault this change repairs: a project that nobody looks at any more. It asks no model, starts no session and sends no message.
- **Older machines (Cross-Machine Coherence Under Degraded Conditions):** true for the time between two updates, and the record says so. The cost is one ordinary check that comes later; no permission and no decision hangs on it. The older program cannot be taught afterwards.
- **The look afterwards (No Deferrals):** it is entered in the list of looks owed after an installation, with the session that wrote the change as its owner: the first real record of this kind and the sentence on the page.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code on 27 December 2026.

**Verdict:** PASS

1. First round, returned with two points. A project whose last readable check said moving would have kept that word however long the checks failed, which is the very case the change is for. Repaired: after a day without a readable check the page says that it could not check; one failed try changes nothing.
2. The list of finished projects still took the newest check of any kind. A failed one from another machine, landing between the check and the close, would have taken a confirmed project off the list. Repaired with the same question the other readers ask.
3. A stall and a wait that were read stay on the page as last read. That is right: a stall does not become milder because nobody can look.
4. Read and found right: the reading of progress, the count of checks without progress, the detail list, and the three other places that ask which machine owns a conversation, where unknown and no have the same effect.
5. After a restart of the server one try is made at once, and at most one more record a day is stored.

Tier 1. Runtime file: src/core/ChiefOfStaffStore.ts, src/core/ChiefOfStaffLoop.ts, src/core/ChiefOfStaffWaitCards.ts, src/core/ChiefOfStaffGraduation.ts, src/server/workProjectsRoutes.ts, src/commands/server.ts. Test file: tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/chief-of-staff-momentum-s12.test.ts, tests/unit/chief-of-staff-wait-cards.test.ts, tests/unit/work-projects-quiet-stalled.test.ts, tests/e2e/work-door-project-rows-alive.test.ts.

- **Harm removed.** A progress check that cannot read the evidence of a project should say so. It tried to: it wrote a record with a filler in the place of the fingerprint of the evidence. The store accepts only a real form there and refused every such record. So the sentence that the page has for this case could never appear, and nobody could see that the checks were failing. Seen on 27 December 2026.
- **Smallest change.** The record now carries a valid fixed value that stands for nothing was read. One question tells such a record apart, and every reader that looks for the last check passes over it.
- **Left out on purpose.** The daily note to the owner, the pause between two restarts, the limits of the checks and every permission stay as they are. A failed check wakes nobody and decides nothing.
- **Over-block and under-block.** Over-block: none known. Under-block: on a machine with the older version such a record still counts as the last check.
- **Failure.** If the record cannot be stored, the time of the try is still kept in memory, so the next try waits its thirty minutes and the old behaviour returns after a restart.
- **Does the server wait?** No.
- **Layer and authority.** None is added. A failed check claims no action, wakes no session and changes no permission. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A project whose conversation another machine is known to own is judged there and leaves no record here. If nobody is known to own it, the failed check is recorded here. A machine that still runs the older version would take such a record for the last check until it is updated.
- **External surfaces.** The state and the reason of a project on the project page, and the answer to a request for an update when the evidence cannot be read.
- **Rollback.** Revert the commit. Records already stored stay; the older version reads them as checks with an unknown verdict.
- LIVE: on with the installation.

### Seen before

- **Searched:** every place that writes a check record, every place that reads one, the form the store accepts, and the open changes at the same files.
- **Found:** the sentence of the page and the reading of the newest failed check existed already; no record ever reached them.
- **Not a repeat:** main still writes the filler that the store refuses; seven cases fail without this change.
- **Honest limit:** shown with invented projects, and once through a running test server. To be looked at after the installation: the first real record of this kind and the sentence on the page.

### Constitution check

One completed run on 27 December 2026 at 16:18 Pacific, 113 standards, six possible points:

- **Thirty minutes before the next try (Judgment Within Floors):** the pause holds only the tries that run by themselves, and a message alone does not make unreadable evidence readable. An owner who asks for an update gets a try at once, without the pause. Before this change a failed check was tried again at every round, because nothing remembered it.
- **Moving for up to a day (Verify the State, Not Its Symbol):** one day is the rhythm of the ordinary checks, and the page already uses the same span for moving. A single failure an hour after a good check says nothing about the project. The page shows the time of the last check that could read. Before this change the word stayed however long the checks failed.
- **Two records, then one a day (Judgment Within Floors):** these records are never deleted. What is lost is the reason of a third or later failure on the same day, if it differs from the first two; it is not kept anywhere else. The page shows the newest record. A few hours of a wrong reason are the price for not filling a record that grows for ever, and the state itself, that nobody could look, stays right.
- **Tries without end (No Unbounded Loops):** a try is part of the ordinary round over all projects and at most one in thirty minutes for each project. Stopping for good would be the fault this change repairs: a project that nobody looks at any more. It asks no model, starts no session and sends no message.
- **Older machines (Cross-Machine Coherence Under Degraded Conditions):** true for the time between two updates, and the record says so. The cost is one ordinary check that comes later; no permission and no decision hangs on it. The older program cannot be taught afterwards.
- **The look afterwards (No Deferrals):** it is entered in the list of looks owed after an installation, with the session that wrote the change as its owner: the first real record of this kind and the sentence on the page.

### Framework generality

No framework difference. The check and its record belong to the server; whether the session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.
