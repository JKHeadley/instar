# Side-Effects Review — Group: review days and what you asked for stand where you look for them

**Version / slug:** `group-review-days-and-your-requests-in-view`

**Change class:** capability — ladder: not applicable: the view of the requests reads records the server already has, for their owner only, decides nothing, calls no model and starts nothing, and the other member is a correction

1. **Harm, one per member:** (1) Reviewers could not see in one place when a decision was due. (2) A request made in another conversation was easy to miss, and nobody could see in the project what had become of it.
2. **Smallest change:** (1) The existing reading of the record also collects the first open observation of each kind, and the list shows the due day. (2) An opened project shows its owner how many requests are open, stuck or finished by our records. A tap shows the requests, each with a link to its conversation where one is available.
3. **Left out:** (1) The counters and notices of the limits stay with their owner. The list cannot switch a limit on or off. It stays off by default, except on development agents. (2) Only requests linked to the project appear, in every project that has a row on the page. A conversation alone is no link. Finished by our records means marked done, not confirmed by the person.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Review dates for rules under observation | group-review-days-and-your-requests-in-view.md | upgrades/side-effects/review-days-and-your-requests-in-view.eli16.md |
| See what you asked for in a project | group-review-days-and-your-requests-in-view.md | upgrades/side-effects/review-days-and-your-requests-in-view.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both show something the agent already had on record, at the place where a person looks for it, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** One optional value holds later review days. Without it each open observation is due from its first day. No setting is added.

## Side-effects questions

1. **Over-block:** The list delays and blocks no action. A request without a link to a project is missing there, even if it was written in the conversation of that project.
2. **Under-block:** A flood that ends does not close the decision. A later review day brings the row back even if the old record is gone. Who is on a request can change after the list was read. A fresh reading that finds a move or a merge drops the shown numbers.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No new right. A changed limit still needs the decision it needed before. No new right. The server checks the reader of the list and of each request, and the page checks again before it shows words. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A change of the mode clears the wait. Repeated notes give one row for each kind of action. The routes on the server and their check of the reader stay as they are. For a member who is not the owner the whole part is missing.
6. **External surfaces:** The opened card says that a decision is due and names the day in UTC; The Work Board reads the existing list of requests of its server.
7. **Multi-machine posture:** Each computer shows the review days and the record it holds. The page shows the requests of the computer that serves it. It starts no new search on other computers.
8. **Rollback cost:** revert the commit, or one member's files. For a due decision: revert. Nothing stored has to be repaired. For the requests of a project: revert and reload the page. No data has to be converted.

## Framework generality

The server reads the same record whichever program runs the sessions. The browser reads the same list whichever program runs the sessions.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the repair exactly five of the 85 cases in its four test files fail. With it all 20284 cases of the 164 named files pass, none skipped.
- Without the change exactly fifteen of the 38 cases in its three test files fail. With it all 26158 cases of the 458 named files pass.

## 6b. Operator-surface quality

The feature list can show a row with a due day. An opened project shows its owner a bar with three numbers and, after a tap, the requests.

## 6c. Delight the user

You open a project and see what became of your wishes.

The pictures come from a real browser with invented content.

An opened card of the feature list with a due decision, 390 and 1280 points wide, the same invented row in both:

- Before: upgrades/side-effects/shots/governor-review-day/before-390.png
- After: upgrades/side-effects/shots/governor-review-day/after-390.png

- Before: upgrades/side-effects/shots/governor-review-day/before-1280.png
- After: upgrades/side-effects/shots/governor-review-day/after-1280.png

An opened project on the Work Board with its requests closed and opened, dark and light, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/what-you-asked-for/before-closed-dark-390.png
- After: upgrades/side-effects/shots/what-you-asked-for/after-closed-dark-390.png

- Before: upgrades/side-effects/shots/what-you-asked-for/before-closed-dark-1280.png
- After: upgrades/side-effects/shots/what-you-asked-for/after-closed-dark-1280.png

- Before: upgrades/side-effects/shots/what-you-asked-for/before-closed-light-390.png
- After: upgrades/side-effects/shots/what-you-asked-for/after-closed-light-390.png

- Before: upgrades/side-effects/shots/what-you-asked-for/before-closed-light-1280.png
- After: upgrades/side-effects/shots/what-you-asked-for/after-closed-light-1280.png

- Before: upgrades/side-effects/shots/what-you-asked-for/before-open-dark-390.png
- After: upgrades/side-effects/shots/what-you-asked-for/after-open-dark-390.png

- Before: upgrades/side-effects/shots/what-you-asked-for/before-open-dark-1280.png
- After: upgrades/side-effects/shots/what-you-asked-for/after-open-dark-1280.png

- Before: upgrades/side-effects/shots/what-you-asked-for/before-open-light-390.png
- After: upgrades/side-effects/shots/what-you-asked-for/after-open-light-390.png

- Before: upgrades/side-effects/shots/what-you-asked-for/before-open-light-1280.png
- After: upgrades/side-effects/shots/what-you-asked-for/after-open-light-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The existing reading of the record is used. No job, timer or retry is added. A list is read when a project is opened. At most twenty single requests are read at a time, and closing the list stops them. No job or timer is added.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Review dates for rules under observation: 2026-12-30 #5720 "Compare the first plan for a feature with its completion date".
  - See what you asked for in a project: 2026-12-26 #5383 "Open the project or conversation that needs a reply"; 2026-12-31 #5773 "The Work page shows the next project step and its last review"; 2026-12-28 #5544 "A project that went on inside another one is one row".
- **Differs:** The list already carried a reason for each state. The due decision now has its own state with a date. The list of requests existed on the server, but no page of the dashboard read it.

## Constitution check

Checked for each change by 1 January 2027 (one check for the due decision; one check for the requests of a project), every run completed; every point is answered in the member's record: One completed check for the due decision with three possible points, all answered in the record, One completed check for the requests of a project with two possible points, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/governor-review-day/before-390.png, upgrades/side-effects/shots/governor-review-day/after-390.png, upgrades/side-effects/shots/governor-review-day/before-1280.png, upgrades/side-effects/shots/governor-review-day/after-1280.png, upgrades/side-effects/shots/what-you-asked-for/before-closed-dark-390.png, upgrades/side-effects/shots/what-you-asked-for/after-closed-dark-390.png, upgrades/side-effects/shots/what-you-asked-for/before-closed-dark-1280.png, upgrades/side-effects/shots/what-you-asked-for/after-closed-dark-1280.png, upgrades/side-effects/shots/what-you-asked-for/before-closed-light-390.png, upgrades/side-effects/shots/what-you-asked-for/after-closed-light-390.png, upgrades/side-effects/shots/what-you-asked-for/before-closed-light-1280.png, upgrades/side-effects/shots/what-you-asked-for/after-closed-light-1280.png, upgrades/side-effects/shots/what-you-asked-for/before-open-dark-390.png, upgrades/side-effects/shots/what-you-asked-for/after-open-dark-390.png, upgrades/side-effects/shots/what-you-asked-for/before-open-dark-1280.png, upgrades/side-effects/shots/what-you-asked-for/after-open-dark-1280.png, upgrades/side-effects/shots/what-you-asked-for/before-open-light-390.png, upgrades/side-effects/shots/what-you-asked-for/after-open-light-390.png, upgrades/side-effects/shots/what-you-asked-for/before-open-light-1280.png, upgrades/side-effects/shots/what-you-asked-for/after-open-light-1280.png. Before, the card shows an internal name of the state. After, it says that a decision is due and names the day. The row in the pictures is made up. Before, the opened project shows only its state and its cards. After, a bar with three numbers leads, and the requests with their conversation, day and state stand behind a tap. All records in the pictures are made up.

## Member: Review dates for rules under observation

- **Harm:** Repeated audit notes for the same action group gave reviewers no single place to see when its decision was due.
- **Smallest change:** Collect the first open observation for each group during the existing read and show the due day in the feature list.
- **Left out on purpose:** The governor still owns its counters and messages. The list cannot switch enforcement on or off.

### Summary of the change

A dated item joins the existing list only when a decision is due.

### Decision-point inventory

Reading the audit adds a display row. Writing a later day postpones the review without changing enforcement.

### 1. Over-block

The list cannot delay or block an action.

### 2. Under-block

The existing governor still evaluates each request under the current policy.

### 3. Level-of-abstraction fit

Simplest sound route: A reviewer decides whether to continue observing. The list presents evidence and a date.

### Framework generality

The server reads the same audit for all session frameworks. Neither a model call nor an additional job is needed.

### 4. Signal and authority

The entry offers no automatic move. Any change in enforcement still requires its existing authorization. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

There is no new automatic decision. An authorized reviewer evaluates the evidence.

### 5. Interactions

The current audit scan also reads mode changes. The board uses the reason already supplied by the ladder.

### 6. External surfaces

The expanded feature card shows the day a decision is due. It makes no claim that a measurement failed.

### 6b. Operator-surface quality

Who sees it: people who open a feature under review. First contact is the expanded card on the feature board. It shows a decision and its UTC date. There is no new action button.

### 6c. Delight the user

The comparison uses the same invented row in both versions of the board. The earlier server did not supply this row. With that sample, the old display shows an internal state name. The revised display gives the review day in plain language. The pictures show the card at two window widths.

At 390 pixels wide

- Before: upgrades/side-effects/shots/governor-review-day/before-390.png

![Before at 390 pixels](upgrades/side-effects/shots/governor-review-day/before-390.png)

- After: upgrades/side-effects/shots/governor-review-day/after-390.png

![After at 390 pixels](upgrades/side-effects/shots/governor-review-day/after-390.png)

At 1280 pixels wide

- Before: upgrades/side-effects/shots/governor-review-day/before-1280.png

![Before at 1280 pixels](upgrades/side-effects/shots/governor-review-day/before-1280.png)

- After: upgrades/side-effects/shots/governor-review-day/after-1280.png

![After at 1280 pixels](upgrades/side-effects/shots/governor-review-day/after-1280.png)

### 7. Multi-machine posture

Each machine reads its local review dates and audit. A machine with the ladder disabled displays no decision.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The review remains visible until a decision or a later day is recorded. The cases check repeated observations, a mode change, spelling variants, a new UTC day, postponement, an invalid date, the route and the text on the board.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing ladder reads the observation record on its normal schedule. This change adds no job, timer or retry. Reverting it removes the review display and leaves the audit intact.

### Evidence pointers

tests/unit/console-maturation-board.test.ts, tests/unit/MaturationLadderService.test.ts, tests/integration/maturation-ladder-route.test.ts and tests/e2e/maturation-ladder-alive.test.ts. The cases check repeated observations, a mode change, spelling variants, a new UTC day, postponement, an invalid date, the route and the text on the board.

### Seen before

- **Searched:** The existing ladder, feature board and governor audit.
- **Found:** The board already carries the reason for each state.
- **Differs:** The decision now has its own dated state and appears once per group.

### Constitution check

The January 1 conformance run checked 113 standards. It raised three questions about the design.

1. Machine scope. Each machine counts requests against its own limits and records its own observations. A reviewer who postpones a decision on one machine has examined that machine’s evidence. Copying the postponement to another machine could hide an independent burst there. The ladder therefore returns its machine with its review dates. The combined board keeps each source machine in the owner facts. Its short summary can show just one machine’s date. For a decision covering several machines, read each affected machine’s ladder and record the decision on each one. There is no automatic synchronization of review dates.

2. Team access. People who can already read the feature board see the action group and date. The board displays no individual request or transcript. Reading a card confers no permission to change a date. The reviewer records the decision through the existing settings owner for that machine. The feature adds no write route, and only the existing enforcement authority can change how requests are handled.

3. simplestRobustRoute. The existing evidence scan and board already reach the reviewers. An observation starts the wait. A later mode change clears that observation. A saved review day can outlast the original log and brings the item back at midnight UTC. Reviewers should remove that date when closing the decision. A burst ending alone leaves the decision open. Repeats share one row per class. The scan uses the existing file size limit and retains the last successful observation set on a failed read. There is no new worker, retry, time limit on the agent or automatic change of mode.

### Second-pass review

**Reviewer:** Small Failures reviewed the code independently. Simplify Instar wrote the change.

**Verdict:** PASS on the code. The reviewer checked how the first outstanding observation is dated, how repeated names collapse into one row and why no action can change enforcement. A second reading covered the new review state, the date on the page and the instructions for recording the next review.

Small Failures opened before-390.png, after-390.png, before-1280.png and after-1280.png on January 1 and approved the comparison. Both versions of the page received the same sample row.
The feature list uses the existing observation records. The source and tests are exactly those reviewed and tested on this release.

Tier 1. Runtime file: src/core/types.ts, src/monitoring/LadderEvidenceReader.ts, src/monitoring/MaturationLadder.ts, src/monitoring/MaturationLadderService.ts and dashboard/console/maturation-board-model.js. Test file: tests/unit/console-maturation-board.test.ts, tests/unit/MaturationLadderService.test.ts, tests/integration/maturation-ladder-route.test.ts and tests/e2e/maturation-ladder-alive.test.ts.

- **Harm removed.** Repeated audit notes for the same action group gave reviewers no single place to see when its decision was due.
- **Smallest change.** Collect the first open observation for each group during the existing read and show the due day in the feature list.
- **Left out on purpose.** The governor still owns its counters and messages. The list cannot switch enforcement on or off.
- **Over-block and under-block.** An invalid date brings the review forward so it remains visible. A past burst can leave a decision open until someone reviews it.
- **Failure.** An unreadable audit leaves the previous successful observations in memory. A saved review date can still surface after the original entry is gone. Without a saved date, lost history cannot be reconstructed on restart.
- **Does the server wait?** The checklist uses UTC days and expires its display cache at midnight. Refresh still uses the existing schedule.
- **Layer and authority.** The entry offers no automatic move. Any change in enforcement still requires its existing authorization. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads its local review dates and audit. A machine with the ladder disabled displays no decision.
- **External surfaces.** The expanded feature card shows the day a decision is due. It makes no claim that a measurement failed.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: with the installation where the ladder is enabled

### Seen before

- **Searched:** The existing ladder, feature board and governor audit.
- **Found:** The board already carries the reason for each state.
- **Differs:** The decision now has its own dated state and appears once per group.

### Constitution check

The January 1 conformance run checked 113 standards. It raised three questions about the design.

1. Machine scope. Each machine counts requests against its own limits and records its own observations. A reviewer who postpones a decision on one machine has examined that machine’s evidence. Copying the postponement to another machine could hide an independent burst there. The ladder therefore returns its machine with its review dates. The combined board keeps each source machine in the owner facts. Its short summary can show just one machine’s date. For a decision covering several machines, read each affected machine’s ladder and record the decision on each one. There is no automatic synchronization of review dates.

2. Team access. People who can already read the feature board see the action group and date. The board displays no individual request or transcript. Reading a card confers no permission to change a date. The reviewer records the decision through the existing settings owner for that machine. The feature adds no write route, and only the existing enforcement authority can change how requests are handled.

3. simplestRobustRoute. The existing evidence scan and board already reach the reviewers. An observation starts the wait. A later mode change clears that observation. A saved review day can outlast the original log and brings the item back at midnight UTC. Reviewers should remove that date when closing the decision. A burst ending alone leaves the decision open. Repeats share one row per class. The scan uses the existing file size limit and retains the last successful observation set on a failed read. There is no new worker, retry, time limit on the agent or automatic change of mode.

### Framework generality

The server reads the same audit for all session frameworks. Neither a model call nor an additional job is needed.

## Member: See what you asked for in a project

- **Harm:** The project page showed work and decisions, but it had no list of the requests behind them. A request made in another conversation was easy to miss.
- **Smallest change:** An owner can expand a project to see how many requests are open, stuck or finished by our records. Opening the summary reveals the requests and links back to their conversations.
- **Left out on purpose:** The summary is available for every project that has a row on the page. Only requests linked to that project appear. A conversation alone does not establish that link. Finished by our records means the request is marked done. It does not mean you have confirmed the result.

### Summary of the change

The browser matches the current project link against registry and Work keys, follows joined records, counts canonical requests once and checks the original source before displaying its first quote.

### Decision-point inventory

Only done counts as finished. Stalled requests and open requests without anyone assigned after review count once as stuck. Withdrawn requests, standing rules and ended requests stay outside the bar.

### 1. Over-block

If a project link is missing, the reader can still find the request in its conversation.

### 2. Under-block

An assignment may change after a list loads. A fresh detail read that identifies a move or merge invalidates the displayed count.

### 3. Level-of-abstraction fit

Simplest sound route: The browser controls presentation. The existing server routes control access and supply the records.

### Framework generality

The same owner check and project link apply whether a request began here or in another conversation.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Selecting an available conversation link leaves the project. Closing the list clears its excerpts. The cards and their controls stay separate.

### 6. External surfaces

The existing Projects section of the web Work Board gains an owner-only disclosure before the cards.

### 6b. Operator-surface quality

On the Work Board, open a project and choose Show requests under What you asked for. Select a request to return to its conversation when a link is available.

### 6c. Delight the user

The summary uses numbers, words and distinct shapes so each category can be read without relying on colour. The first sentence and conversation appear only when you ask to see the list.

The browser used invented records and the project section in isolation. At phone width the disclosure action occupies its own line. The long conversation name wraps. The excerpt ends after two lines. The matching pictures before the change show the same project because there was no request disclosure.

- Before: upgrades/side-effects/shots/what-you-asked-for/before-closed-dark-1280.png

- After: upgrades/side-effects/shots/what-you-asked-for/after-closed-dark-1280.png

- Before: upgrades/side-effects/shots/what-you-asked-for/before-closed-dark-390.png

- After: upgrades/side-effects/shots/what-you-asked-for/after-closed-dark-390.png

- Before: upgrades/side-effects/shots/what-you-asked-for/before-closed-light-1280.png

- After: upgrades/side-effects/shots/what-you-asked-for/after-closed-light-1280.png

- Before: upgrades/side-effects/shots/what-you-asked-for/before-closed-light-390.png

- After: upgrades/side-effects/shots/what-you-asked-for/after-closed-light-390.png

- Before: upgrades/side-effects/shots/what-you-asked-for/before-open-dark-1280.png

- After: upgrades/side-effects/shots/what-you-asked-for/after-open-dark-1280.png

- Before: upgrades/side-effects/shots/what-you-asked-for/before-open-dark-390.png

- After: upgrades/side-effects/shots/what-you-asked-for/after-open-dark-390.png

- Before: upgrades/side-effects/shots/what-you-asked-for/before-open-light-1280.png

- After: upgrades/side-effects/shots/what-you-asked-for/after-open-light-1280.png

- Before: upgrades/side-effects/shots/what-you-asked-for/before-open-light-390.png

- After: upgrades/side-effects/shots/what-you-asked-for/after-open-light-390.png

### 7. Multi-machine posture

The page uses the project registry and request ledger of the serving computer. It does not start a new cross-computer search.

### 8. Rollback cost

Revert the dashboard, design entry and offline file list and reload the page. No data conversion is needed.

### Conclusion

The owner can check progress and find the original question without turning a recorded outcome into a claim of acceptance. Compare the summary with the linked records. Open a request made elsewhere and check that its link returns to the original conversation. Repeat with a member account and check that the section is absent.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Opening and closing the list does not close, approve or modify any request.

### Evidence pointers

tests/e2e/dashboard-console-default-lifecycle.test.ts, tests/integration/console-project-list-first-screen.test.ts, tests/unit/console-project-requests.test.ts. Compare the summary with the linked records. Open a request made elsewhere and check that its link returns to the original conversation. Repeat with a member account and check that the section is absent.

### Seen before

On the Work Board, open a project and choose Show requests under What you asked for. Select a request to return to its conversation when a link is available.

### Constitution check

One run on January 1, 2027 at 09:56 Pacific checked 113 standards and raised two questions.

1. Maturation. The original wording suggested a general exemption for read-only features. I removed that implication. The owner opens an existing record in another web view. The change introduces no automated decision to promote through observation, advice and enforcement. The existing request service continues to decide access and record progress.

2. Team access. A shared project can link to requests from other conversations. Membership in the project alone does not grant access to the original words in those conversations. This section describes the owner’s requests. The server checks the reader for both the list and the individual record. The page checks the current owner again before displaying them. Existing project and conversation access for team members stays unchanged. A separate member view would need to respect each request’s audience.

### Second-pass review

**Reviewer:** Design Standards compared the isolated project section with the drawing on January 1, 2027 and renewed its visual review for 60f8d706. The offline file list gained the project script in 9cc9af98. Revision 60f8d706 adds one assertion about the script in the worker test. The dashboard files remain identical.

**Verdict:** YES for the isolated project section in light and dark at 390 and 1280 pixels. Counts and labels match the drawing. Long conversation names wrap and the original request excerpt stays within two lines. The loading state is visible. This review covers invented examples. It does not establish live permissions, navigation or offline operation.

The comparison covered these pictures.

- after-closed-dark-1280.png
- after-closed-dark-390.png
- after-closed-light-1280.png
- after-closed-light-390.png
- after-open-dark-1280.png
- after-open-dark-390.png
- after-open-light-1280.png
- after-open-light-390.png
- before-closed-dark-1280.png
- before-closed-dark-390.png
- before-closed-light-1280.png
- before-closed-light-390.png
- before-open-dark-1280.png
- before-open-dark-390.png
- before-open-light-1280.png
- before-open-light-390.png

Tier 1. Runtime file: dashboard/console/console.css, dashboard/console/project-requests.js, dashboard/console/projects.js, docs/design/screens.json, src/server/dashboardEntry.ts. Test file: tests/e2e/dashboard-console-default-lifecycle.test.ts, tests/integration/console-project-list-first-screen.test.ts, tests/unit/console-project-requests.test.ts.

- **Harm removed.** The project page showed work and decisions, but it had no list of the requests behind them. A request made in another conversation was easy to miss.
- **Smallest change.** An owner can expand a project to see how many requests are open, stuck or finished by our records. Opening the summary reveals the requests and links back to their conversations.
- **Left out on purpose.** The summary is available for every project that has a row on the page. Only requests linked to that project appear. A conversation alone does not establish that link. Finished by our records means the request is marked done. It does not mean you have confirmed the result.
- **Over-block and under-block.** An unlinked request is absent even when the conversation belongs to this project.
- **Failure.** A failed or incomplete list shows a short explanation. Missing words leave the conversation and date in place. A change of access removes the section.
- **Does the server wait?** The page checks owner access before showing totals, rows and excerpts. While checking, it says “Checking requests…”. Only visible rows can request their words after expansion, with at most twenty detail reads active at once.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page uses the project registry and request ledger of the serving computer. It does not start a new cross-computer search.
- **External surfaces.** The existing Projects section of the web Work Board gains an owner-only disclosure before the cards.
- **Rollback.** Revert the dashboard, design entry and offline file list and reload the page. No data conversion is needed.
- LIVE: To be looked at after the installation: check the summary against linked records and follow a conversation link. Confirm the owner-only view is absent for a member.

### Seen before

On the Work Board, open a project and choose Show requests under What you asked for. Select a request to return to its conversation when a link is available.

### Constitution check

One run on January 1, 2027 at 09:56 Pacific checked 113 standards and raised two questions.

1. Maturation. The original wording suggested a general exemption for read-only features. I removed that implication. The owner opens an existing record in another web view. The change introduces no automated decision to promote through observation, advice and enforcement. The existing request service continues to decide access and record progress.

2. Team access. A shared project can link to requests from other conversations. Membership in the project alone does not grant access to the original words in those conversations. This section describes the owner’s requests. The server checks the reader for both the list and the individual record. The page checks the current owner again before displaying them. Existing project and conversation access for team members stays unchanged. A separate member view would need to respect each request’s audience.

### Framework generality

The same owner check and project link apply whether a request began here or in another conversation.
