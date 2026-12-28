# Side-Effects Review — Group: a failed tap has a name, a wait has an age, and only agreed reports are read

**Version / slug:** `group-a-name-an-age-and-a-yes`

**Change class:** correction — corrects: observed: the duplicate check hid a second failed tap, an opened project left out a recorded delay, and the sorting of reports gave a model words without asking the senders — surface: Telegram answer buttons, the Work page and the sorting of feedback reports

1. **Harm, one per member:** (1) When two attempts to answer with a button failed, the person could receive only the first notice and assume that the retry worked. (2) The owner could open a project and still have to ask how long it had been waiting. (3) The sorting gives a model the words of any report, also of people who never agreed that an AI may read them.
2. **Smallest change:** (1) The existing notice names the button and the time of the tap. LIVE: on with the installation. (2) The recorded wait is read when the project opens, and the oldest open one is shown with its reason if that is known. LIVE: on with the installation. (3) Both steps take their words from one view that is built only from texts whose senders agreed, and a group has a neutral name for the model. LIVE: the sorting stays off after the installation.
3. **Left out:** (1) Two failed taps on buttons with the same words, in the same conversation and the same second, can still bring one notice. (2) The age is that of the moment of opening. Opening the project again brings the new age. (3) Old copies on disk are neither read nor removed. The step that repairs reported problems does not ask for the permission yet.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Delayed answer notices now identify the button you tapped and when you tapped it | group-a-name-an-age-and-a-yes.md | upgrades/side-effects/a-name-an-age-and-a-yes.eli16.md |
| Open a project to see how long it has been waiting and why, when the reason is known | group-a-name-an-age-and-a-yes.md | upgrades/side-effects/a-name-an-age-and-a-yes.eli16.md |
| An AI reads a feedback report for sorting only if its sender agreed that it may | group-a-name-an-age-and-a-yes.md | upgrades/side-effects/a-name-an-age-and-a-yes.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one names the button and the time of a tap that failed, one shows how long a project has been waiting, and one reads reports only with a yes, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the failed taps a revert does. For the waiting projects a revert does. For the agreed reports a revert does.

## Side-effects questions

1. **Over-block:** An answer can still arrive after the notice that says it is not certain yet. The age is rounded down to whole minutes, and after a day to whole hours. A group in which nobody agreed waits without an end, and that is intended.
2. **Under-block:** If delivery fails after five minutes, no second notice comes for that tap. A wait without a recorded reason shows its age only. If two senders used one report number, neither text is read.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** A tap that was seen does not confirm an instruction and changes no setting. Only the unlocked owner sees the line. Members and guests see what they saw before. No decision changes; the permission of the sender is asked before a text is read. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The check that keeps repeated messages out still compares whole messages. The request that the opened project already makes brings the wait along. The store of approved texts is only read.
6. **External surfaces:** The notice about a tapped answer that did not arrive; One line in an opened project on the Work page; A new reason in the status of the sorting: report-cap-reached.
7. **Multi-machine posture:** The machine that receives the tap uses its own clock and does not compare clocks. The server that answers the page gives its own recorded reading; the browser adds nothing from other machines. Only the machine that owns the feedback work sorts, and the approved texts lie there.
8. **Rollback cost:** revert the commit, or one member's files. The notice names neither the button nor the time again. The line in the opened project goes away again. The sorting reads every report again, if it is switched on.

## Framework generality

The notice comes from the server and is the same for every engine. The page is the same for every engine. The view is built before a model is chosen, so it is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The failed taps, on 28 December 2026: a throwaway agent with a simulated Telegram service. Two failed attempts on one question brought two notices, and another question brought its own. The trial cannot show that the Telegram app accepts the buttons.
- The waiting projects, on 28 December 2026: waits with and without a reason, several waits, a paused project, a failed reading and a refused request, all as expected.
- The agreed reports, on 28 December 2026: a mixed group, a permission taken back, a text changed after its approval, an unreadable store and the daily limit across a restart. On the code before the change the new cases fail.

## 6b. Operator-surface quality

No page changes for the failed taps; only the text of a Telegram message. The Work page shows one more line in an opened project, at both widths. No page changes for the agreed reports.

## 6c. Delight the user

A person knows which answer was lost and how long a project has been waiting, and words are read only with permission.

The pictures come from a real browser with invented content.

An opened project with a recorded wait. Phone:

- Before: upgrades/side-effects/shots/opened-project-wait/before-390.png
- After: upgrades/side-effects/shots/opened-project-wait/after-390.png

The same. Computer:

- Before: upgrades/side-effects/shots/opened-project-wait/before-1280.png
- After: upgrades/side-effects/shots/opened-project-wait/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No further try starts by itself. No timer and no second request is added. The sorting reads at most 50 reports a day, also across a restart.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The notice existed, but two of them had the same words. The wait was recorded, but the page did not show it. An older rule cleaned the words before a model saw them. Cleaning is not permission.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the failed taps; one run for the waiting projects; one run for the agreed reports), every run completed; every point is answered in the member's record: One completed run for the failed taps, three points, all answered in the record of the change, One completed run for the waiting projects, three points, all answered in the record of the change, One completed run for the agreed reports, three points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/opened-project-wait/before-390.png, upgrades/side-effects/shots/opened-project-wait/after-390.png, upgrades/side-effects/shots/opened-project-wait/before-1280.png, upgrades/side-effects/shots/opened-project-wait/after-1280.png. 

## Member: Identify which tapped answer failed

- **Harm:** When two attempts failed, the person could receive only the first notice and assume the retry worked.
- **Smallest change:** Name the button and the time of the original tap in the existing delayed notice.
- **Left out on purpose:** Two failed taps with the same button label in the same conversation and the same second can still produce one notice.
If delivery fails after the five-minute uncertainty message, there is no second notice for that tap.
The local conversation history shows the escaped forms of &, < and > in these notices. Telegram displays the original characters.

### Summary of the change

Use the button label and the original time to distinguish delayed notices.

### Decision-point inventory

The notice carries the time of the tap even when the failure occurs much later.

### 1. Over-block

The same label tapped twice in the same second can yield one notice.

### 2. Under-block

The button text appears in the conversation where it was offered. Diagnostic messages omit it.

### 3. Level-of-abstraction fit

Simplest sound route: Existing owner and question checks still apply.

### Framework generality

A person needs to know which attempt a failure message describes.

### 4. Signal and authority

Observing a tap does not confirm an owner instruction or change any notification settings. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing message loss rule and the duplicate check both run as before.

### 6. External surfaces

The existing Telegram conversation receives the notice. A failure leaves the question and buttons intact.

### 7. Multi-machine posture

The adapter records the time of the tap and looks up the matching button before sending. The notice uses the configured time zone when valid and the local clock otherwise. The final check still compares complete messages. The receiving adapter uses its own clock for the tap, including when delivery goes to another machine. It does not compare clocks across machines.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The simulated service received a separate notice for each of two failed attempts twenty seconds apart. To be looked at after the installation: compare the number of separate delayed failures with their delivery receipts in the same conversation. Report if none occurred.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The timer changes the notice only. Late success still updates the original question.

### Evidence pointers

tests/e2e/answer-buttons-alive.test.ts, tests/e2e/telegram-origin-runtime-lifecycle.test.ts, tests/unit/answer-buttons.test.ts. To be looked at after the installation: compare the number of separate delayed failures with their delivery receipts in the same conversation. Report if none occurred.

### Seen before

- **Searched:** The adapter constructors, answer formatting, notification gate and final duplicate check.
- **Who calls it:** Both paths for receiving a tap use the same delayed notice.
- **Reused:** The existing time zone resolver, button history and HTML escaping.
- **Not used:** A new exception to duplicate filtering.

### Constitution check

The review checked 113 standards and raised three points.

- Rule 26. The verified inbound number identifies each attempt. The text only helps the reader distinguish attempts. The final duplicate check can suppress one of two identical notices in the same second. Neither suppression nor a sent notice confirms delivery of an answer.
- Rule 42. An unresolved tap remains claimed. The existing five-minute notice warns that delivery is unknown and explains how to respond. A later refusal releases the question for retry without creating an answer or sending a second alert. Only confirmed delivery warrants the answered line. Changing the one-notice policy is outside this wording change.
- Rule 116. simplestRobustRoute: Reuse the label and tap time already available. Seconds distinguish the observed retries without weakening duplicate protection, exposing an internal number or keeping another store. The same-second limit remains documented.

### Second-pass review

**Reviewer:** No Security Stalls
**Verdict:** PASS on the code.

The reviewer checked how the two adapter constructors receive the configured time zone and how empty or invalid settings fall back to local time. The notice escapes button text for Telegram. The final duplicate check stays unchanged. Two delayed refusals on the same question and on different questions went through the real duplicate check.

The test gate now follows the clock that the tap uses. The reviewer checked the change in both versions. All 26 cases in that file passed and the two planned wording checks failed on the version without the repair. The other tests and the program stayed the same.
The trial used release 1.3.2905 with the three changed source files and a simulated Telegram service. The reviewer read the messages that reached the service. Two failed attempts on the same question, twenty seconds apart, produced two notices with sound enabled. Each named the button and the time of that tap. A failed attempt on a different question showed the correct label, including the special characters. After the session became available again, each retry delivered exactly one answer. No rejected answer arrived on its own.

The trial did not exercise a delay beyond five minutes, a configured time zone or a question whose buttons had left recent history. Those cases have automated tests. The trial cannot establish whether a particular phone plays a sound or whether the Telegram app accepts the buttons.
Two failed taps with the same button label in the same conversation and the same second can still produce one notice.
If delivery fails after the five-minute uncertainty message, there is no second notice for that tap.
The local conversation history shows the escaped forms of &, < and > in these notices. Telegram displays the original characters.

Tier 1. Runtime file: src/commands/server.ts, src/messaging/TelegramAdapter.ts, src/messaging/answerButtons.ts. Test file: tests/e2e/answer-buttons-alive.test.ts, tests/e2e/telegram-origin-runtime-lifecycle.test.ts, tests/unit/answer-buttons.test.ts.

- **Harm removed.** When two attempts failed, the person could receive only the first notice and assume the retry worked.
- **Smallest change.** Name the button and the time of the original tap in the existing delayed notice.
- **Left out on purpose.** Two failed taps with the same button label in the same conversation and the same second can still produce one notice.
If delivery fails after the five-minute uncertainty message, there is no second notice for that tap.
The local conversation history shows the escaped forms of &, < and > in these notices. Telegram displays the original characters.
- **Over-block and under-block.** An answer can still arrive after five minutes. The uncertainty message advises waiting for a reply.
- **Failure.** A failed send or a notice recorded without delivery leaves a diagnostic. No additional delivery attempt starts.
- **Does the server wait?** A slow tap gets a pop-up after five seconds. A definite refusal then triggers the failure message. An unresolved attempt gets one uncertainty message after five minutes.
- **Layer and authority.** Observing a tap does not confirm an owner instruction or change any notification settings. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The adapter records the time of the tap and looks up the matching button before sending. The notice uses the configured time zone when valid and the local clock otherwise. The final check still compares complete messages. The receiving adapter uses its own clock for the tap, including when delivery goes to another machine. It does not compare clocks across machines.
- **External surfaces.** The existing Telegram conversation receives the notice. A failure leaves the question and buttons intact.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

### Seen before

- **Searched:** The adapter constructors, answer formatting, notification gate and final duplicate check.
- **Who calls it:** Both paths for receiving a tap use the same delayed notice.
- **Reused:** The existing time zone resolver, button history and HTML escaping.
- **Not used:** A new exception to duplicate filtering.

### Constitution check

The review checked 113 standards and raised three points.

- Rule 26. The verified inbound number identifies each attempt. The text only helps the reader distinguish attempts. The final duplicate check can suppress one of two identical notices in the same second. Neither suppression nor a sent notice confirms delivery of an answer.
- Rule 42. An unresolved tap remains claimed. The existing five-minute notice warns that delivery is unknown and explains how to respond. A later refusal releases the question for retry without creating an answer or sending a second alert. Only confirmed delivery warrants the answered line. Changing the one-notice policy is outside this wording change.
- Rule 116. simplestRobustRoute: Reuse the label and tap time already available. Seconds distinguish the observed retries without weakening duplicate protection, exposing an internal number or keeping another store. The same-second limit remains documented.

### Framework generality

A person needs to know which attempt a failure message describes.

## Member: See how long a project has been waiting

- **Harm:** The owner could open a project and still have to ask how long it had been waiting.
- **Smallest change:** Read the recorded wait when the project opens. Show the oldest open delay and its reason if known.
- **Left out on purpose:** The age reflects the moment the project opens. Reopen the project to refresh it.

### Summary of the change

Explain the oldest recorded wait on an opened project.

### Decision-point inventory

Inactive tracking leaves the field absent. A failed check has a separate unknown state.

### 1. Over-block

A partial reading cannot supply a reliable current age.

### 2. Under-block

A response for a different project cannot supply the wait. Raw reasons are never displayed.

### 3. Level-of-abstraction fit

Simplest sound route: The existing owner check still controls the detailed view.

### Framework generality

Someone checking a delay needs to know how long it has lasted and whether anyone recorded a reason.

### 4. Signal and authority

The change adds no action or permission. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Closing the row clears the delay. A pause keeps its own explanation.

### 6. External surfaces

The line appears inside the opened row on the Work page.

### 6b. Operator-surface quality

The project owner sees the recorded wait below the goal when the project opens. The sentence wraps at phone width without moving the project controls off screen.

### 6c. Delight the user

A reader can see the wait and its reason together before reading the milestones. These pictures show the same invented project in both versions.

- Before: upgrades/side-effects/shots/opened-project-wait/before-390.png

- After: upgrades/side-effects/shots/opened-project-wait/after-390.png

- Before: upgrades/side-effects/shots/opened-project-wait/before-1280.png

- After: upgrades/side-effects/shots/opened-project-wait/after-1280.png

### 7. Multi-machine posture

The existing read distinguishes a failed measurement from inactive tracking. Only a complete reading for the matching project supplies the age. The page maps known reasons to sentences and drops the line when the row closes. The server answering the request supplies the measurement. The browser does not combine readings from different machines. Members and guests receive no additional details about private messages.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

No new endpoint or background check is needed. To be looked at after the installation: compare an open wait with the age shown when the project opens. Check that a pause is still shown once.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Reopening the project refreshes the age.

### Evidence pointers

tests/unit/console-project-milestones.test.ts and tests/e2e/project-momentum-s10-alive.test.ts. To be looked at after the installation: compare an open wait with the age shown when the project opens. Check that a pause is still shown once.

### Seen before

- **Searched:** The project list, expanded row, project detail response and native clients.
- **Who calls it:** The Work page requests details after the owner opens a project.
- **Reused:** The existing detail request and the recorded age and reason.
- **Not used:** A second request, polling, inferred causes or new project identifiers.

### Constitution check

The review checked 113 standards and raised three points.

- Rule 78. Opening a project already requests its current details. The wait is measured automatically on that read. Advancing a timer without checking whether the wait ended would claim a continuing delay without evidence. No manual refresh is required for the initial reading.
- Rule 113. The server answering the project request supplies its recorded reading. The browser does not combine machine clocks or poll peers. An unreadable measurement yields an unknown state.
- Rule 123. A wait reason can reveal the delivery state of a private continuation. The existing detailed project view is restricted to the unlocked owner. Members and guests retain their existing views without additional context or a hint on access denial.

### Second-pass review

**Reviewer:** No Security Stalls read the code and opened all four pictures.
**Verdict:** PASS on the code and pictures.

The reviewer checked that an inactive measurement is omitted and an unreadable measurement is marked unknown. The page offers no hint for a denied request. A late response cannot add a line after the row closes. It shows the age at opening, without a timer. The longest open delay supplies both the age and the explanation.

The page uses whole days and hours after the first day. It keeps the existing pause message. It never displays a raw hold reason, a conversation key or a measurement from a different project. The dashboard reads the same route it used before. The native clients checked do not consume this field.

**Pictures reviewed (No Security Stalls, who did not write the change):** before-390.png, after-390.png, before-1280.png and after-1280.png. The wait and reason fit below the goal at both widths and wrap on the phone.

Tier 1. Runtime file: dashboard/console/projects-model.js, dashboard/console/projects.js and src/server/projectMomentumRoutes.ts. Test file: tests/unit/console-project-milestones.test.ts and tests/e2e/project-momentum-s10-alive.test.ts.

- **Harm removed.** The owner could open a project and still have to ask how long it had been waiting.
- **Smallest change.** Read the recorded wait when the project opens. Show the oldest open delay and its reason if known.
- **Left out on purpose.** The age reflects the moment the project opens. Reopen the project to refresh it.
- **Over-block and under-block.** The age is rounded down to whole minutes or, after a day, whole hours.
- **Failure.** A failed measurement returns an unknown state. An unreadable check displays a short explanation. A denied request gives no hint.
- **Does the server wait?** The existing project request supplies the reading when the row opens.
- **Layer and authority.** The change adds no action or permission. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The existing read distinguishes a failed measurement from inactive tracking. Only a complete reading for the matching project supplies the age. The page maps known reasons to sentences and drops the line when the row closes. The server answering the request supplies the measurement. The browser does not combine readings from different machines. Members and guests receive no additional details about private messages.
- **External surfaces.** The line appears inside the opened row on the Work page.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

- **Searched:** The project list, expanded row, project detail response and native clients.
- **Who calls it:** The Work page requests details after the owner opens a project.
- **Reused:** The existing detail request and the recorded age and reason.
- **Not used:** A second request, polling, inferred causes or new project identifiers.

### Constitution check

The review checked 113 standards and raised three points.

- Rule 78. Opening a project already requests its current details. The wait is measured automatically on that read. Advancing a timer without checking whether the wait ended would claim a continuing delay without evidence. No manual refresh is required for the initial reading.
- Rule 113. The server answering the project request supplies its recorded reading. The browser does not combine machine clocks or poll peers. An unreadable measurement yields an unknown state.
- Rule 123. A wait reason can reveal the delivery state of a private continuation. The existing detailed project view is restricted to the unlocked owner. Members and guests retain their existing views without additional context or a hint on access denial.

### Framework generality

Someone checking a delay needs to know how long it has lasted and whether anyone recorded a reason.

## Member: The sorting of reports reads only what their senders agreed to

- **Harm:** the sorting gives a model the heading and the words of any report, also of people who never agreed that an AI may read them. The number of a group carries words of its first heading too. A copy of what the model read is kept on disk.
- **Smallest change:** both steps take their words from one view, built only from texts whose senders agreed. A group without such a text keeps its state. The model sees a neutral name for each group. No copy is written any more.
- **Left out on purpose:** clearing a summary that the model wrote before a permission was taken back: no step of the sorting gives it to a model again. The step that repairs reported problems does not ask for the permission yet; its start from reports is refused in a change of its own. Old copies on disk are neither read nor removed.

### Summary of the change

agreedReports.ts reads the kept texts with permission and builds a view of clusters and reports in those words alone. FeedbackTriageService uses it for candidates, neighbours, packets, the weekly sample and the return of held groups; FeedbackDrainService uses it for readiness. Group numbers are replaced by a hash name where a prompt is written and mapped back for shown groups only. A daily subcap counts reports. Packet copies are no longer written, read or removed. Tier 1.

### Decision-point inventory

The permission of the sender decides what a model may read; no model decides it. The answers of the model pass the same checks as before.

### 1. Over-block

A report whose sender agreed under a number that a second sender also used is left out.

### 2. Under-block

A summary the model wrote earlier stays in the database after a permission is taken back. No step of the sorting gives it to a model again.

### 3. Level-of-abstraction fit

Simplest sound route: the one place where the words for a model are collected, before any of the three texts is written.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The view is built before any model is chosen, and the second opinion gets the same words.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The daily limit of model calls, the pause for a used-up quota, the second opinion and the return of held groups work as before. A held group without permission is not brought back.

### 6. External surfaces

The status of the sorting, which the agent reads. A new reason there: report-cap-reached. No screen, no message.

### 7. Multi-machine posture

Only the machine that owns the feedback work sorts. The approved texts lie on that machine and are not copied by this change.

### 8. Rollback cost

Revert the commit. The daily count of reports stays in the database and is not read by the older code. No text is stored in a new form.

### Conclusion

No word without permission reaches a model from the sorting or the readiness review. Whether agreed reports arrive is a matter of the senders and of the switch that receives them. On the code before this change, the new cases find invented words without permission in what the model is given.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A group without permission stays in its state, and the status counts it. The database keeps one number a day for the limit.

### Evidence pointers

tests/unit/feedback-factory/agreed-reports.test.ts and triage-agreed-only.test.ts are new; one new case each in drain-readiness-chunking.test.ts and readiness-arbiter.test.ts; older cases now say that their invented reports are agreed. On the code before this change, the new cases find invented words without permission in what the model is given.

### Seen before

- **Searched:** every place that writes a text for a model in the sorting, the second opinion, the weekly check and the readiness review; the store of approved texts; open changes and designs on the same files.
- **Found:** the store of approved texts from #5391 keeps the exact text, the permission and its withdrawal. Nothing in the sorting read it.
- **Differs:** an older rule cleaned the words of a report before a model saw them. Cleaning is not permission.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named three points.

- **Two limits can hold back an urgent report.** The limit of model calls is older than this change and is not touched. The limit of 50 reports a day is new and was asked for with this change: it is the first time that this step reads words of people outside, and a mistake in the selection would then touch few of them. It is one number in one place. What waits is read on the next day, in the order of the queue, and the status says that the limit was reached.
- **An agreed report is left out when two senders used its number.** The approved text carries the sender, but a received report does not carry a proven one. So with two senders nobody can say which of them the received report belongs to. Guessing could show the words of the other one. Reports made by this program have numbers that do not meet by chance.
- **Approved texts stay on one machine.** That is the promise under which they are sent: they lie in one folder that no copy, backup or exchange between machines may take. A withdrawal could not be kept if copies lay elsewhere. A machine that takes over later gets new texts from their senders and sorts nothing without them.

### Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** PASS on the code

- First reading came back with one real point: the number of a group is made from its first heading and still reached the model. It now sees a neutral name in all three texts.
- Words come only from the store of approved texts and are read anew at each run. A number used by two senders gives no words. A store that cannot be read ends the run before any model is asked.
- An answer is turned back only for groups that were shown. Evidence of another group stays refused.
- Copies that older versions kept are neither read nor removed.
- echo-identity-and-security-levels read whose words may be read: PASS, with no other point on this change.

Tier 1. Runtime file: src/feedback-factory/agreedReports.ts, triage/FeedbackTriageService.ts, triage/FeedbackTriageArbiter.ts, triage/triageFloors.ts, triage/FeedbackTriageAuditLog.ts, triage/buildFeedbackTriage.ts, drain/FeedbackDrainService.ts, drain/FeedbackReadinessArbiter.ts, src/server/AgentServer.ts, and a comment in src/threadline/ReportTextInbox.ts. Test file: tests/unit/feedback-factory/agreed-reports.test.ts and triage-agreed-only.test.ts are new; one new case each in drain-readiness-chunking.test.ts and readiness-arbiter.test.ts; older cases now say that their invented reports are agreed.

- **Harm removed.** The sorting gives a model the heading and the words of any report, also of people who never agreed that an AI may read them. The number of a group carries words of its first heading too. A copy of what the model read is kept on disk.
- **Smallest change.** Both steps take their words from one view, built only from texts whose senders agreed. A group without such a text keeps its state. The model sees a neutral name for each group. No copy is written any more.
- **Left out on purpose.** Clearing a summary that the model wrote before a permission was taken back: no step of the sorting gives it to a model again. The step that repairs reported problems does not ask for the permission yet; its start from reports is refused in a change of its own. Old copies on disk are neither read nor removed.
- **Over-block and under-block.** A group in which nobody agreed waits without an end. That is intended: it can be read as soon as one sender agrees. If two senders used one report number, neither text is read.
- **Failure.** If the store cannot be read, the run stops before any model is asked and says so in its status. A single broken record gives no words.
- **Does the server wait?** No. The store is read once at the start of a run on the machine that sorts.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that owns the feedback work sorts. The approved texts lie on that machine and are not copied by this change.
- **External surfaces.** The status of the sorting, which the agent reads. A new reason there: report-cap-reached. No screen, no message.
- **Rollback.** Revert the commit. The daily count of reports stays in the database and is not read by the older code. No text is stored in a new form.
- LIVE: the sorting stays off after the installation; it is switched on by its own step when agreed reports can arrive.

### Seen before

- **Searched:** every place that writes a text for a model in the sorting, the second opinion, the weekly check and the readiness review; the store of approved texts; open changes and designs on the same files.
- **Found:** the store of approved texts from #5391 keeps the exact text, the permission and its withdrawal. Nothing in the sorting read it.
- **Differs:** an older rule cleaned the words of a report before a model saw them. Cleaning is not permission.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named three points.

- **Two limits can hold back an urgent report.** The limit of model calls is older than this change and is not touched. The limit of 50 reports a day is new and was asked for with this change: it is the first time that this step reads words of people outside, and a mistake in the selection would then touch few of them. It is one number in one place. What waits is read on the next day, in the order of the queue, and the status says that the limit was reached.
- **An agreed report is left out when two senders used its number.** The approved text carries the sender, but a received report does not carry a proven one. So with two senders nobody can say which of them the received report belongs to. Guessing could show the words of the other one. Reports made by this program have numbers that do not meet by chance.
- **Approved texts stay on one machine.** That is the promise under which they are sent: they lie in one folder that no copy, backup or exchange between machines may take. A withdrawal could not be kept if copies lay elsewhere. A machine that takes over later gets new texts from their senders and sorts nothing without them.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The view is built before any model is chosen, and the second opinion gets the same words.
