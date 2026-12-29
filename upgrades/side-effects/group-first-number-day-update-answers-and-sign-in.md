# Side-Effects Review — Group: the day of a first number, honest update answers, and remembered sign-in repairs

**Version / slug:** `group-first-number-day-update-answers-and-sign-in`

**Change class:** correction — corrects: observed: in December 2026 the pages of several projects whose deciding number was missing named no day while another number led the page, and called a number with too few cases never measured; an update could be reported as refused while the installation continued, and a second attempt could reach the computer during the first installation; after a restart the list Needs you could ask a person to sign in although another computer had recently confirmed that it could repair the sign-in itself — surface: the page of one project in the dashboard and the reply to an update request for another computer and the list Needs you and its reminders

1. **Harm, one per member:** (1) A project page whose deciding number is not measured yet named no day when another number was already measured. The page was gray, and nobody could see when to look again. (2) An update of another computer could be reported as refused while its installation continued. Whoever read that could send the same order again, in the middle of the first installation. (3) After a restart, the list Needs you could ask the owner to sign in although another computer had recently confirmed that it could repair the sign-in itself.
2. **Smallest change:** (1) Two small functions in the word file of the page and their use at two places: one line with the day, and a reason behind the tap. LIVE: on with the installation; no setting is needed. (2) The reply says that the outcome is unknown when the answer has no usable reason, the gateway fails or the returned version does not confirm the requested update. LIVE: with the installation; no setting is needed. (3) The server saves the identifier of the computer and the time it last confirmed the automatic repair, and reads that again when the owner first opens the list or a reminder checks it. LIVE: with the installation; no setting is needed.
3. **Left out:** (1) What is measured, when a number counts, the colors and the overview of all projects do not change. (2) The outcome stays unknown even if a late answer would have confirmed success. The request, the receiving computer and the installation itself do not change, and nothing is sent twice. (3) A missing reply still cannot extend the original thirty minutes. No sign-in and no account information is saved.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A project page names the day of its first deciding number | group-first-number-day-update-answers-and-sign-in.md | upgrades/side-effects/first-number-day-update-answers-and-sign-in.eli16.md |
| A lost answer about an update is reported as uncertain, not as a refusal | group-first-number-day-update-answers-and-sign-in.md | upgrades/side-effects/first-number-day-update-answers-and-sign-in.eli16.md |
| Automatic sign-in repairs are remembered across a restart | group-first-number-day-update-answers-and-sign-in.md | upgrades/side-effects/first-number-day-update-answers-and-sign-in.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** they are finished and touch no common file, so one run tests them together, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the project page a revert does. For the update reply a revert does. For the remembered repairs a revert does.

## Side-effects questions

1. **Over-block:** A project that gave no day, or a day that does not exist in the calendar, gets no line; the page does not guess one. An explicit refusal of the other computer still gives its reason. A missing or unreadable record hides no request; a future time or a confirmation older than thirty minutes does not count.
2. **Under-block:** The day is the one the project named; if the project does not keep it, the page shows that day until the project changes it or the number is there. A computer with no usable address can also give an unknown outcome; the versions on that computer say what is true. If writing fails and the server stops before the next try, an older confirmation can still count until its original thirty minutes are over.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Who may open the project page is decided by the server, as before. The checks of version and permission stay in place. Only the view of the owner uses the record; it gives no access and signs in nowhere. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If the server sends no day or no note, the page looks as before. If the measuring machine does not answer, the page says that and shows no day. The existing deadline stays in place; the server does not wait again. The existing answer for an older receiver remains. A computer that says it needs help overrides an earlier confirmation, and the list shows the request at once.
6. **External surfaces:** One line on the page of a project, such as "First number on Jan 2", and the sentences behind the existing tap "How this is measured"; The reply to an update request for another computer, which now says "The update may still be running."; Fewer needless sign-in requests in the list Needs you and its reminders; one small local file holds an identifier and a time.
7. **Multi-machine posture:** The page shows the answer of the machine that measures; for a machine that does not answer no day is shown. The computer that asks sends one signed request; the receiving computer follows its existing rules for an installation. Each server keeps its own record of what other computers confirmed.
8. **Rollback cost:** revert the commit, or one member's files. The line with the day stores nothing. The update reply stores nothing. After a revert the small file of confirmations is ignored.

## Framework generality

The project page is the same for every engine. The update reply is the same for every framework. The remembered repairs are the same for every framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The project page: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 17 of 19 cases of the test file pass and exactly two fail. With the repair, joined with main, on the Mac mini on 29 December 2026: all 715 cases of the 21 named files pass (652 unit, 26 integration, 37 end to end), none skipped. The two cases that fail cannot run without the change, because both functions are new, so they are not called a proof of the fault.
- The update reply: without the repair but with the new test, joined with main, on the Mac mini on 29 December 2026: 8 of 9 cases of the test file pass and exactly one fails. With the repair, joined with main, on the Mac mini and the MacBook Pro on 29 December 2026, taken over two runs: all 8825 cases of the 823 named files pass (3107 unit, 4657 integration, 1061 end to end), none skipped.
- The remembered repairs: without the repair but with the new test, joined with main, on a Linux machine on 29 December 2026: 6 of 7 cases of the test file pass and exactly one fails. With the repair, joined with main, on the MacBook Pro on 29 December 2026: all 674 cases of the 18 named files pass (449 unit, 213 integration, 12 end to end), none skipped.

## 6b. Operator-surface quality

The page of one project: one line below its state and the details behind the tap. The update reply has no screen. The list Needs you, with fewer needless requests.

## 6c. Delight the user

A gray page says when to look again, and the agent asks for less that it can settle itself.

The pictures come from a real browser with invented content.

The page of a project without its deciding number, 390 points wide:

- Before: upgrades/side-effects/shots/project-page-names-first-number-day/before-390.png
- After: upgrades/side-effects/shots/project-page-names-first-number-day/after-390.png

The same page, 1280 points wide:

- Before: upgrades/side-effects/shots/project-page-names-first-number-day/before-1280.png
- After: upgrades/side-effects/shots/project-page-names-first-number-day/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The project page gets no loop or timer. The update reply adds no loop and no second attempt. The remembered repairs add no loop or timer.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The page knew the day already, but named it only while no number at all was there. The reply knew only done and refused; a lost answer was called refused. The list remembered the repairs already, but only until the next restart.

## Constitution check

Checked for each change by 29 December 2026 (one check for the project page; one check for the update reply; one check for the remembered repairs), every run completed; every point is answered in the member's record: One completed check for the project page against 113 standards with three points, all answered in its record, One completed check for the update reply against 113 standards with two points, both answered in its record, One completed check for the remembered repairs against 113 standards with three points, all answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/project-page-names-first-number-day/before-390.png, upgrades/side-effects/shots/project-page-names-first-number-day/after-390.png, upgrades/side-effects/shots/project-page-names-first-number-day/before-1280.png, upgrades/side-effects/shots/project-page-names-first-number-day/after-1280.png. Before, the page says "Healthy seedlings: not measured yet" and names no day. Now the line "First number on Jan 2" stands directly below it, at both widths, and nothing else moves except downwards.

## Member: A project page says when its first number comes

- **Harm:** a project page whose deciding number is not measured yet named no day when another number was already measured. The page was grey, and nobody could see when to look again. Behind the tap stood only "Never measured so far.", also when readings existed but were too few.
- **Smallest change:** two small functions in the page's own word file and their use at two places of the page. No server code, no style, no new route.
- **Left out on purpose:** any change of what is measured, of when a number counts, of the colours, and of the overview of all projects.

### Summary of the change

project-metrics-model.js gets soonText, which gives the sentence with the day when the deciding number is missing and another number leads, and missingText, which says why a number has no value and adds the note of the project. project-metrics.js paints the first under the state of the page and uses the second in the details.

### Decision-point inventory

Whether the line with the day is shown, and which of three reasons stands behind the tap. Both follow from fields the server sends.

### 1. Over-block

A project that gave no day, or a day that does not exist in the calendar, gets no line. The page does not guess one.

### 2. Under-block

The day is the one the project named. If the project does not keep it, the page still shows that day until the project changes it or the number is there.

### 3. Level-of-abstraction fit

Simplest sound route: the server already sends the day, the note and the number of cases, so only the page was missing.

### Framework generality

No framework difference. The page shows measured numbers, whichever program works on the project.

### 4. Signal and authority

No new authority. Who may open the page is decided by the server, as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made by the page. Whether there are enough cases is decided by the server. No model call is added.

### 5. Interactions

The colours, the leading number, the alerts and the overview of all projects are unchanged. A page without any number keeps the sentence it had.

### 6. External surfaces

One line on the page of a project, and the sentences behind the existing tap "How this is measured".

### 6b. Operator-surface quality

The page of one project gets one short line under its state: the day on which the number that decides is expected. The line is there only while that number is missing. Behind the tap, a missing number says why it is missing. Nothing is decided on this page. Agent proposes, operator approves: this change asks for no approval and touches none.

### 6c. Delight the user

A person who sees a grey page knows on which day to look again.

1. Clear visual hierarchy: the state first, then the day, then the number that is measured already.
2. One obvious next action: there is nothing to do; the detail stands behind the existing tap "How this is measured".
3. Calm spacing and type: the line uses the quiet style the page already has for such a day.
4. No internal ids or raw formatting: the day is written as a day, and the reasons are plain sentences.
5. On a phone the line stands alone in its row and wraps like the other text.

The pictures show an invented project.

One project page. Phone

- Before: upgrades/side-effects/shots/project-page-names-first-number-day/before-390.png

![Before: One project page. Phone](shots/project-page-names-first-number-day/before-390.png)

- After: upgrades/side-effects/shots/project-page-names-first-number-day/after-390.png

![After: One project page. Phone](shots/project-page-names-first-number-day/after-390.png)

One project page. Computer

- Before: upgrades/side-effects/shots/project-page-names-first-number-day/before-1280.png

![Before: One project page. Computer](shots/project-page-names-first-number-day/before-1280.png)

- After: upgrades/side-effects/shots/project-page-names-first-number-day/after-1280.png

![After: One project page. Computer](shots/project-page-names-first-number-day/after-1280.png)

### 7. Multi-machine posture

The page shows the answer of the machine that measures, as before. A machine that does not answer is still said in its own words, and no day is shown for it.

### 8. Rollback cost

Revert the commit. The line and the reasons disappear; nothing was stored.

### Conclusion

A page that is still grey now says when to look again and why a number is missing. To be looked at after the installation: the page of a project whose deciding number is missing while another one is measured shows the day; once the number is there, the line is gone. The project that keeps these pages has said that it looks at them at phone size after the installation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The line ends by itself: once the deciding number is measured, the page no longer shows it.

### Evidence pointers

tests/unit/project-metrics-model.test.ts. To be looked at after the installation: the page of a project whose deciding number is missing while another one is measured shows the day; once the number is there, the line is gone. The project that keeps these pages has said that it looks at them at phone size after the installation.

### Seen before

- **Searched:** the page of one project, its word file, and the fields the server sends for a number.
- **Found:** the server already sends the expected day, the note of the project and the number of cases. The page showed the day only when no number at all was measured.
- **Reused:** the page's own sentence "First number on ...", its rule for which number decides, and its quiet style.
- **Who calls it now:** the page itself, each time it is painted.

### Constitution check

One completed run on 29 December 2026, 113 standards, three possible points, all answered.

- **Is "First number on" with a day a sentence on the first screen?** It is a label of five words, in the quiet style the page already uses for the same day when no number is measured at all. The coloured picture and the state still lead. The sentences that explain why a number is missing stand behind the tap.
- **Was it right to call this a new ability?** No. It is a correction: the page kept silent about a day it had received, and said "never measured" about numbers with too few cases. The class line and the release text now say so.
- **Is the look at the installed page left open?** No. The project that keeps these pages asked for this change and has said that it looks at them at phone size after the installation. Before the change lands the page is shown at both sizes, and the cases run its real code.

### Second-pass review

**Reviewer:** Dashboard Makeover, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. The day belongs to the number that decides, while another number leads the page, and it disappears once that number is measured.
2. The details keep the note of the project and say when there are too few cases.
3. Both new cases were read, and the fields were compared with what the server sends.
4. The project that measures these numbers wrote the first form of this change. It was taken over unchanged by another session, and neither of the two gave this verdict.
5. This is a reading of the code. The test runs are listed apart.
6. The pictures have a reviewer of their own: Claude Builder Four, who did not write the change. All four were **opened by the reviewer**. Before, the heading says that the deciding number is not measured yet and gives no day. After, the line "First number on Jan 2" stands right under it, and everything else is as before. Nothing is cut off at either width. All names and numbers in them are invented.
- Before: upgrades/side-effects/shots/project-page-names-first-number-day/before-390.png
- After: upgrades/side-effects/shots/project-page-names-first-number-day/after-390.png
- Before: upgrades/side-effects/shots/project-page-names-first-number-day/before-1280.png
- After: upgrades/side-effects/shots/project-page-names-first-number-day/after-1280.png

Tier 1. Runtime file: dashboard/console/project-metrics-model.js, dashboard/console/project-metrics.js. Test file: tests/unit/project-metrics-model.test.ts.

- **Harm removed.** A project page whose deciding number is not measured yet named no day when another number was already measured. The page was grey, and nobody could see when to look again. Behind the tap stood only "Never measured so far.", also when readings existed but were too few.
- **Smallest change.** Two small functions in the page's own word file and their use at two places of the page. No server code, no style, no new route.
- **Left out on purpose.** Any change of what is measured, of when a number counts, of the colours, and of the overview of all projects.
- **Over-block and under-block.** The day is shown only for the number that decides, not for every number that is missing, so the page gets one line and not many.
- **Failure.** If the server sends no day or no note, the page looks as before. If the measuring machine does not answer, the page says that and shows no day.
- **Does the server wait?** Nobody waits. The day and the reason are in the answer the page already reads.
- **Layer and authority.** No new authority. Who may open the page is decided by the server, as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page shows the answer of the machine that measures, as before. A machine that does not answer is still said in its own words, and no day is shown for it.
- **External surfaces.** One line on the page of a project, and the sentences behind the existing tap "How this is measured".
- **Rollback.** Revert the commit. The line and the reasons disappear; nothing was stored.
- LIVE: on with the installation

### Seen before

- **Searched:** the page of one project, its word file, and the fields the server sends for a number.
- **Found:** the server already sends the expected day, the note of the project and the number of cases. The page showed the day only when no number at all was measured.
- **Reused:** the page's own sentence "First number on ...", its rule for which number decides, and its quiet style.
- **Who calls it now:** the page itself, each time it is painted.

### Constitution check

One completed run on 29 December 2026, 113 standards, three possible points, all answered.

- **Is "First number on" with a day a sentence on the first screen?** It is a label of five words, in the quiet style the page already uses for the same day when no number is measured at all. The coloured picture and the state still lead. The sentences that explain why a number is missing stand behind the tap.
- **Was it right to call this a new ability?** No. It is a correction: the page kept silent about a day it had received, and said "never measured" about numbers with too few cases. The class line and the release text now say so.
- **Is the look at the installed page left open?** No. The project that keeps these pages asked for this change and has said that it looks at them at phone size after the installation. Before the change lands the page is shown at both sizes, and the cases run its real code.

### Framework generality

No framework difference. The page shows measured numbers, whichever program works on the project.

## Member: A lost answer about an update is reported as uncertain

- **Harm:** An update could be reported as refused while installation continued. A second attempt could reach the computer during the first installation.
- **Smallest change:** Report an unknown outcome when the answer has no usable reason, the gateway fails or the returned version does not confirm the requested update.
- **Left out on purpose:** The result stays unknown even if a late answer would have confirmed success. A computer with no usable address can also give an unknown result.

### Summary of the change

Report an unknown outcome when the answer has no usable reason, the gateway fails or the returned version does not confirm the requested update.

### Decision-point inventory

- The version and permission checks stay in place. The change does not retry an update.
- An uncertain result cannot confirm installation. Check both versions on the receiving computer before deciding what to do.

### 1. Over-block

An explicit refusal still gives its reason. The existing response for an older receiver remains available.

### 2. Under-block

An uncertain result cannot confirm installation. Check both versions on the receiving computer before deciding what to do.

### 3. Level-of-abstraction fit

Simplest sound route: The existing signed update route already supplies the status and reason.

### Framework generality

Only the reply from the peer update route changes. The request, receiver and installation process stay the same.

### 4. Signal and authority

The version and permission checks stay in place. The change does not retry an update. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The requesting computer sends one signed request. The receiving computer follows its existing installation rules.

### 6. External surfaces

The local caller on the computer holding the lease sees the result in the reply.

### 7. Multi-machine posture

The requesting computer sends one signed request. The receiving computer follows its existing installation rules.

### 8. Rollback cost

Revert the reply handling in the peer update route. There is no stored state to migrate.

### Conclusion

The result stays unknown even if a late answer would have confirmed success. A computer with no usable address can also give an unknown result. The end to end test checks the reported result and counts requests for each simulated reply.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The test checks gateway errors, empty reasons, a genuine refusal and a single send for each order.

### Evidence pointers

tests/e2e/updates-apply-development-alive.test.ts. The end to end test checks the reported result and counts requests for each simulated reply.

### Seen before

An update could be reported as refused while installation continued. A second attempt could reach the computer during the first installation.

### Constitution check

On 29 December 2026 at 11:35 Pacific, one completed run checked 113 standards and raised two points about repeat attempts and access.

The server sends one order. It cannot infer from a missing answer whether installation started. The requesting agent already has instructions to check both versions. A separate retry remains possible because the route does not keep a record of outstanding attempts.

Only a local request on the current lease holder can reach the signed update call. The route returns the result to that caller and adds no permissions or new access to another computer.

### Second-pass review

**Reviewer:** Claude Builder Four

**Verdict:** The reviewer passed the initial code. Safe Build Updates confirmed the intended behavior.

The result can remain unknown after a late reply or when the other computer has no address. The version check remains necessary before another attempt.

The reviewer confirmed revision 2 by comparing both versions. Only the temporary identity and the coordinator responses changed in the test setup. All assertions and production lines remained the same.

Tier 1. Runtime file: src/server/routes.ts. Test file: tests/e2e/updates-apply-development-alive.test.ts.

- **Harm removed.** An update could be reported as refused while installation continued. A second attempt could reach the computer during the first installation.
- **Smallest change.** Report an unknown outcome when the answer has no usable reason, the gateway fails or the returned version does not confirm the requested update.
- **Left out on purpose.** The result stays unknown even if a late answer would have confirmed success. A computer with no usable address can also give an unknown result.
- **Over-block and under-block.** An explicit refusal still gives its reason. The existing response for an older receiver remains available.
- **Failure.** An uncertain result cannot confirm installation. Check both versions on the receiving computer before deciding what to do.
- **Does the server wait?** The existing deadline stays in place. The server does not wait again or send a second request.
- **Layer and authority.** The version and permission checks stay in place. The change does not retry an update. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The requesting computer sends one signed request. The receiving computer follows its existing installation rules.
- **External surfaces.** The local caller on the computer holding the lease sees the result in the reply.
- **Rollback.** Revert the reply handling in the peer update route. There is no stored state to migrate.
- LIVE: On the next slow update, compare the response with the running and installed versions on the receiving computer.

### Seen before

An update could be reported as refused while installation continued. A second attempt could reach the computer during the first installation.

### Constitution check

On 29 December 2026 at 11:35 Pacific, one completed run checked 113 standards and raised two points about repeat attempts and access.

The server sends one order. It cannot infer from a missing answer whether installation started. The requesting agent already has instructions to check both versions. A separate retry remains possible because the route does not keep a record of outstanding attempts.

Only a local request on the current lease holder can reach the signed update call. The route returns the result to that caller and adds no permissions or new access to another computer.

### Framework generality

Only the reply from the peer update route changes. The request, receiver and installation process stay the same.

## Member: Automatic sign-in repairs are remembered across a restart

- **Harm:** After a restart, the list could ask a person to sign in even though another computer had recently confirmed it could repair the sign-in itself.
- **Smallest change:** Save the computer identifier and the time it last confirmed automatic repair. Restore that evidence when the owner first opens the list or a reminder checks it.
- **Left out on purpose:** A missing reply still cannot extend the original thirty minutes. No sign-in or account information is saved in this file.

### Summary of the change

Save the computer identifier and the time it last confirmed automatic repair. Restore that evidence when the owner first opens the list or a reminder checks it.

### Decision-point inventory

- Only the owner view uses this record. The change grants no access and performs no sign-in.
- After a failed write the server keeps the current decision in memory and retries on the next qualifying read. If it stops first, an older confirmation can still count until its original thirty minutes expire.

### 1. Over-block

A missing or unreadable record cannot hide a request. A future time or a confirmation older than thirty minutes does not count.

### 2. Under-block

After a failed write the server keeps the current decision in memory and retries on the next qualifying read. If it stops first, an older confirmation can still count until its original thirty minutes expire.

### 3. Level-of-abstraction fit

Simplest sound route: This preserves the existing decision and time limit across a server restart.

### Framework generality

The existing list already remembers automatic repairs while the server runs. The record keeps the same time limit across restarts.

### 4. Signal and authority

Only the owner view uses this record. The change grants no access and performs no sign-in. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Each server keeps its own record of what other computers confirmed. A computer that says it needs help overrides an earlier confirmation.

### 6. External surfaces

The owner sees fewer unnecessary sign-in requests in Needs You and its reminders.

### 7. Multi-machine posture

Each server keeps its own record of what other computers confirmed. A computer that says it needs help overrides an earlier confirmation.

### 8. Rollback cost

Revert the route change. The older version ignores the saved file. No account settings change.

### Conclusion

A missing reply still cannot extend the original thirty minutes. No sign-in or account information is saved in this file. Compare the list after a restart with the latest confirmed repair status. The observation starts thirty seconds after startup and cannot establish what happened earlier.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The test checks a restart, silence, a contrary answer, expiration and malformed or future records with invented data.

### Evidence pointers

tests/e2e/needs-read-alive.test.ts. Compare the list after a restart with the latest confirmed repair status. The observation starts thirty seconds after startup and cannot establish what happened earlier.

### Seen before

After a restart, the list could ask a person to sign in even though another computer had recently confirmed it could repair the sign-in itself.

### Constitution check

On 29 December 2026 at 13:20 Pacific, one completed run checked 113 standards and raised three points.

- The thirty-minute limit is deliberate. A computer that previously handled sign-in may now need help. Silence provides no fresh evidence. The list shows the request once the original confirmation is older than thirty minutes.
- A failed write leaves the latest decision in memory for the next read to save. If the server exits first and the computer cannot be reached on restart, the old confirmation may hide a request until the original thirty minutes expire. A contrary answer removes it immediately from memory. This limit is recorded under failure.
- Each server uses its own last successful observation. The computers may disagree while one is unreachable. A fresh answer from the computer concerned takes precedence over remembered evidence on each server. No remembered answer can renew itself or alter the computer's actual sign-in policy.

### Second-pass review

**Reviewer:** Claude Builder Four

**Verdict:** PASS on the code

The reviewer passed the change on its first revision. Needs You confirmed that a recent confirmation continues to count after restart and that silence must never extend it.

Tier 1. Runtime file: src/server/needsRoutes.ts. Test file: tests/e2e/needs-read-alive.test.ts.

- **Harm removed.** After a restart, the list could ask a person to sign in even though another computer had recently confirmed it could repair the sign-in itself.
- **Smallest change.** Save the computer identifier and the time it last confirmed automatic repair. Restore that evidence when the owner first opens the list or a reminder checks it.
- **Left out on purpose.** A missing reply still cannot extend the original thirty minutes. No sign-in or account information is saved in this file.
- **Over-block and under-block.** A missing or unreadable record cannot hide a request. A future time or a confirmation older than thirty minutes does not count.
- **Failure.** After a failed write the server keeps the current decision in memory and retries on the next qualifying read. If it stops first, an older confirmation can still count until its original thirty minutes expire.
- **Does the server wait?** The first owner read loads one small local file. A changed record is written synchronously with an atomic replacement.
- **Layer and authority.** Only the owner view uses this record. The change grants no access and performs no sign-in. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each server keeps its own record of what other computers confirmed. A computer that says it needs help overrides an earlier confirmation.
- **External surfaces.** The owner sees fewer unnecessary sign-in requests in Needs You and its reminders.
- **Rollback.** Revert the route change. The older version ignores the saved file. No account settings change.
- LIVE: After installation, compare sign-in requests over a day with recent confirmations and the times the server restarted.

### Seen before

After a restart, the list could ask a person to sign in even though another computer had recently confirmed it could repair the sign-in itself.

### Constitution check

On 29 December 2026 at 13:20 Pacific, one completed run checked 113 standards and raised three points.

- The thirty-minute limit is deliberate. A computer that previously handled sign-in may now need help. Silence provides no fresh evidence. The list shows the request once the original confirmation is older than thirty minutes.
- A failed write leaves the latest decision in memory for the next read to save. If the server exits first and the computer cannot be reached on restart, the old confirmation may hide a request until the original thirty minutes expire. A contrary answer removes it immediately from memory. This limit is recorded under failure.
- Each server uses its own last successful observation. The computers may disagree while one is unreachable. A fresh answer from the computer concerned takes precedence over remembered evidence on each server. No remembered answer can renew itself or alter the computer's actual sign-in policy.

### Framework generality

The existing list already remembers automatic repairs while the server runs. The record keeps the same time limit across restarts.
