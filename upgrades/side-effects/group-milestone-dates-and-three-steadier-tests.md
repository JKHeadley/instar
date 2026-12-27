# Side-Effects Review — Group: an opened project shows target and forecast of its milestones, and three tests no longer fail by chance

**Version / slug:** `group-milestone-dates-and-three-steadier-tests`

**Change class:** capability — ladder: not applicable: an opened project shows the target and the forecast of its milestones, reading only, no rollout switch

1. **Harm, one per member:** (1) Every milestone of a project has a target and a forecast, and no page showed them. The owner had to ask in the conversation whether a project is late. After typing the PIN the owner still got the view of the agent, without forecasts. Read in the code on 26 December 2026. (2) A test run of a change was red although that change had no part in it. Seen once, on 27 December 2026. The test approved a made-up phone and asked at once; in the same millisecond the phone does not count as approved before. (3) A run was red although the change in it had no part in it. One case failed three times on hosted machines on 27 December 2026, twice in the run of main itself, and a red run of main starts the whole hosted run again. The other failed once on a busy machine.
2. **Smallest change:** (1) Two dates side by side under the name of each open milestone, and the PIN proof that the page already holds is accepted for this one read. LIVE: on with the installation. (2) The test uses the helper that the other tests of this kind use already, and one expectation prints the answer it got. (3) One wait for the list of conversations before the test sends, and a date that stands still in the other case.
3. **Left out:** (1) Writing of any kind, milestones that are done or dropped, a page of its own, and working out a date from words such as "in three days". (2) A change of the program. Only a phone approved in the very millisecond in which that version first started would be left out, and it gets its right back with the code the owner receives in the private chat. (3) A change of the pages. Tried with a list that comes two seconds late: a message to a conversation of the same machine is sent once and accepted.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The forecasts are shown only after the PIN of the owner | group-milestone-dates-and-three-steadier-tests.md | upgrades/side-effects/milestone-dates-and-three-steadier-tests.eli16.md |
| A phone in a test is entered as an approver by name | group-milestone-dates-and-three-steadier-tests.md | upgrades/side-effects/milestone-dates-and-three-steadier-tests.eli16.md |
| A test waits for the list and sets its own date | group-milestone-dates-and-three-steadier-tests.md | upgrades/side-effects/milestone-dates-and-three-steadier-tests.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** the first shows two dates that are recorded already, and each of the other two makes tests steady that failed by chance, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** An unusual spelling of a date gives "No date recorded", although a person would read one; the sentence is one tap away.
2. **Under-block:** A date that means something else is shown when it is the only one in the sentence and stands there plainly. The approval test no longer passes through the rule about the date; the tests of that rule do, with times they set themselves. A page that lost an early message would not be seen by the test of the conversations page. That was tried by hand for a conversation of the same machine, and nothing was lost.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. The PIN proof the page already holds opens one more read for the owner; it grants no write, and the key of the agent alone does not open it. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The read uses the PIN proof of the project apps. The view of the agent and every writing route are unchanged. Each case of the approval test builds its own service in its own folder. Each case of the page tests builds its own page and gives the date back.
6. **External surfaces:** An opened project on the Work page has a short list, or one line with a button while the PIN was not typed.
7. **Multi-machine posture:** the dates come from the record that the machines of an agent share already. When not every machine could be read, the page says so. The proof of the PIN counts only on the machine that gave it. The tests store nothing.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored; the dates leave the page and stay in the record.

## Framework generality

The dates of a project are the same for claude-code, codex-cli and gemini-cli: the page shows what is recorded, whichever program runs a session. The rest is test code.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The dates in an opened project: without the change, with the new tests, 17 of 30 cases of the three test files pass and exactly thirteen fail; with it, joined with main, all 2918 cases of the 145 named files pass (1955 unit, 755 integration, 208 end to end). 12 more did not run, because main itself switches them off; they are named in the text of the member.
- The approval test: with a clock that stands still, 5 cases fail without the repair and pass with it; joined with main, the 10 named files with 215 cases pass (157 unit, 56 integration, 2 end to end), none skipped.
- The two tests of dashboard pages: with a late list and one millisecond to spare, exactly the two named cases fail without the repair and pass with it; joined with main, the 11 named files with 304 cases pass (252 unit, 50 integration, 2 end to end), none skipped.

## 6b. Operator-surface quality

An opened project shows the name of each open milestone and two dates in plain words. The whole forecast stands behind one tap. No record number, route or name of a setting is on the page. Agent proposes, operator approves: the page proposes nothing and asks for no decision; the PIN is asked for only after a tap.

## 6c. Delight the user

A person sees at one look whether a project is late, and by how much, without asking.

The pictures come from a real browser with invented projects.

An opened project. Phone:

Before: upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/before-opened-390.png
After: upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/after-dates-390.png

An opened project. Computer:

Before: upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/before-opened-1280.png
After: upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/after-dates-1280.png

Also new, each on phone and computer: the project before the PIN is typed (upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/after-locked-390.png, upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/after-locked-1280.png), the sheet for the PIN (upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/after-pin-390.png, upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/after-pin-1280.png) and the sentence behind a forecast (upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/after-sentence-390.png, upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/after-sentence-1280.png).

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. An opened project asks once more for its milestones, only while it is open.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** the dates stand in the project that is opened, and each test repair in its own test file.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one completed run for the dates in an opened project, two for each of the other changes), every run completed; every point is answered in the member's record: four points for the dates in an opened project, all answered in the record, no point for the approval test, in two completed runs, no point for the tests of dashboard pages in the last of two runs; the point of the earlier one is answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/before-opened-390.png, upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/before-opened-1280.png, upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/after-locked-390.png, upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/after-locked-1280.png, upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/after-pin-390.png, upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/after-pin-1280.png, upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/after-dates-390.png, upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/after-dates-1280.png, upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/after-sentence-390.png, upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/after-sentence-1280.png. Before: the opened project shows its goal, the time of the last check and its list, and no date of a milestone. After, without the PIN: one line, “3 open milestones. Next target Dec 29.”, and the button “Forecast: unlock to see”. The sheet says why it asks for the PIN. With the PIN: each milestone shows its target beside its forecast, a forecast without a date says “No date recorded”, and a tap opens the whole sentence. On the phone the opened sentence stands under its dates. Nothing is cut off or overlaps at either width.

## Member: An opened project shows target and forecast of its milestones

- **Harm:** every milestone of a project has a target and a forecast, and no page shows them. The owner has to ask in the conversation whether a project is late. The route that serves them also gave the owner’s view only with the short-lived dashboard sign-in, which is off by default, so after typing the PIN the owner still got the agent’s view without forecasts. Both were read in the code on 26 December 2026.
- **Smallest change:** two dates side by side under the name of each open milestone, and the PIN proof that the page already holds is accepted for this one read.
- **Left out on purpose:** writing of any kind, the agent’s own view of the milestones, milestones that are done or dropped, a page of its own, and working out a date from words such as "in three days".

### Summary of the change

projectMomentumRoutes.ts accepts the PIN proof beside the ordinary sign-in as the owner’s screen, for this one read. routes.ts passes the check in. projects-model.js reads a date from a forecast and orders the milestones. projects.js reads them when a project is opened and draws them.

### Decision-point inventory

Which view the reader gets: the short-lived sign-in or the PIN proof gives the owner’s, the ordinary sign-in alone the agent’s. Which date is shown: only one that stands in the text.

### 1. Over-block

An unusual spelling of a date gives "No date recorded", although a person would read one. The sentence is one tap away.

### 2. Under-block

A date in the sentence that means something else, for example the day of a meeting, is shown when it is the only one and stands there plainly.

### 3. Level-of-abstraction fit

Simplest sound route: the route that already tells the owner’s view from the agent’s, and the existing opened project.

### Framework generality

The dates exist in the project’s record and no page showed them. This puts them where the project is opened.

### 4. Signal and authority

Agent proposes, operator approves: nothing is proposed or approved here. The PIN of the person opens the owner’s view; the agent’s own key does not. The PIN proof together with the ordinary dashboard sign-in opens the full read of a project’s momentum, including owner details when they are switched on; it grants no write. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It uses the PIN proof of the project apps and the same question for the PIN. The agent’s view and every writing route are unchanged.

### 6. External surfaces

A short list in an opened project on the Work page, or one line with a button when the PIN was not typed.

### 6b. Operator-surface quality

The opened project shows the name of each open milestone and two dates in plain words. No number of a record, no route and no setting is on the page. The whole forecast stands behind one tap. Agent proposes, operator approves: the page proposes nothing and asks for no decision; the PIN is asked for only after a tap.

### 6c. Delight the user

A person sees at one look whether a project is late, and by how much, without asking.

1. Clear visual hierarchy: the milestone’s name, then target and forecast side by side in the quiet style of the page.
2. One obvious next action: a tap on the forecast shows the sentence behind it; without the PIN there is one button.
3. Calm spacing and type: the list, the button and the fold that the opened project already uses; two lines of style keep the dates on one line where there is room.
4. No internal ids or raw formatting: dates such as "Dec 30", "See forecast" where the text is not plain, and "No date recorded" where none stands in it.
5. On a phone the two dates wrap under the name and never run out of the page.

An opened project. Phone

- Before: upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/before-opened-390.png

![Before: An opened project. Phone](shots/an-opened-project-shows-target-and-forecast/before-opened-390.png)

- After: upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/after-dates-390.png

![After: An opened project. Phone](shots/an-opened-project-shows-target-and-forecast/after-dates-390.png)

An opened project. Computer

- Before: upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/before-opened-1280.png

![Before: An opened project. Computer](shots/an-opened-project-shows-target-and-forecast/before-opened-1280.png)

- After: upgrades/side-effects/shots/an-opened-project-shows-target-and-forecast/after-dates-1280.png

![After: An opened project. Computer](shots/an-opened-project-shows-target-and-forecast/after-dates-1280.png)

![New version: The opened project before the sign-in. Phone](shots/an-opened-project-shows-target-and-forecast/after-locked-390.png)

![New version: The opened project before the sign-in. Computer](shots/an-opened-project-shows-target-and-forecast/after-locked-1280.png)

![New version: The sentence behind a forecast. Phone](shots/an-opened-project-shows-target-and-forecast/after-sentence-390.png)

![New version: The sentence behind a forecast. Computer](shots/an-opened-project-shows-target-and-forecast/after-sentence-1280.png)

![New version: The PIN sheet. Phone](shots/an-opened-project-shows-target-and-forecast/after-pin-390.png)

![New version: The PIN sheet. Computer](shots/an-opened-project-shows-target-and-forecast/after-pin-1280.png)

### 7. Multi-machine posture

The record is shared between the machines of an agent. When not every machine could be read, the page says so. The PIN proof counts only on the machine that gave it.

### 8. Rollback cost

Reverting the commit removes the dates from the page; the record stays as it is.

### Conclusion

The owner sees whether a project is late without asking. After the installation the owner’s own page is opened once with the PIN: one project with milestones shows both dates.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is left open: nothing is stored, and the dates leave the page with it.

### Evidence pointers

tests/unit/console-project-milestones.test.ts, tests/integration/project-momentum-routes.test.ts, tests/e2e/project-momentum-alive.test.ts. After the installation the owner’s own page is opened once with the PIN: one project with milestones shows both dates.

### Seen before

- **Tried by hand before the tests:** the date reader with 46 invented forecasts, and the page in a real browser: unlock, close and open again, lock.
- **Limit:** a forecast is a free sentence of the agent. The date in it is shown as it stands there; whether it is honest nobody checks here. The sentence itself is one tap away.
- **Limit:** only one plain date or one plain range is shown. With words such as "not before", "from" or "moved", with a day that does not exist, or with dates that are no range the row says "See forecast", and the sentence is one tap away.
- **Limit:** a forecast that was on the page when the PIN unlock ends disappears at once; the row then reads again and shows the number of open milestones and the next target.
- **Limit:** a forecast in another language than English shows "No date recorded" unless it holds a date in digits.
- **Limit:** without the PIN the page names only the number of open milestones and the next target, because the agent’s view holds no names.
- **Limit:** the PIN proof ends after some minutes. Then the offer to unlock stands there again.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named four points; all are answered here.

- **A date that means something else can be shown.** True when it is the only date and stands there plainly. In every other wording the row says "See forecast", and the whole sentence is one tap behind it.
- **Only English month names are read.** Digits are read in every language. Another language shows "No date recorded" and the sentence behind the tap; a wrong guess would be worse than none. More languages can be added when an owner writes in one.
- **A PIN instead of a face or finger.** The dashboard in a browser opens every protected page with the PIN today. On the owner's paired phone the forecasts are read without it, as before.
- **Team members do not see forecasts.** The existing read already divides between the owner's view and the agent's; this change adds no person to either. Sharing with a team is a decision of its own.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 26 December 2026, read on 651b466b644cbd27015576676ebc969d8c9ce39e and carried to head f3ea73785f1d4128bbc07d875508102a6b0442cf; echo-identity-and-security-levels CODE PASS on the same head

- All of the changed source, page and test files were read; the old code and the repaired code carry the same tests.
- The owner's view opens only with the ordinary sign-in together with a valid PIN proof, and only on this read.
- **Pictures reviewed (c1-forecast):** before-opened-390.png, before-opened-1280.png, after-locked-390.png, after-locked-1280.png, after-dates-390.png, after-dates-1280.png, after-sentence-390.png, after-sentence-1280.png, after-pin-390.png, after-pin-1280.png; opened by echo-ladder-operations, not the author, by 27 December 2026: nothing is cut off, only invented data
- Repaired before the runs because of the reading: a lock, the end of the unlock and a closed row take the forecasts off the page and out of its memory, a late answer is thrown away, and only one plain date or range is shown.
- Known and left: a time stamp of a day that does not exist is shown as the day after; no program and no person writes one.
- Not beside another change of the two page files or of projectMomentumRoutes.ts.

Tier 1. Runtime file: src/server/projectMomentumRoutes.ts, src/server/routes.ts, dashboard/console/projects.js, dashboard/console/projects-model.js, dashboard/console/console.css. Test file: tests/unit/console-project-milestones.test.ts, tests/integration/project-momentum-routes.test.ts, tests/e2e/project-momentum-alive.test.ts.

- **Harm removed.** Every milestone of a project has a target and a forecast, and no page shows them. The owner has to ask in the conversation whether a project is late. The route that serves them also gave the owner’s view only with the short-lived dashboard sign-in, which is off by default, so after typing the PIN the owner still got the agent’s view without forecasts. Both were read in the code on 26 December 2026.
- **Smallest change.** Two dates side by side under the name of each open milestone, and the PIN proof that the page already holds is accepted for this one read.
- **Left out on purpose.** Writing of any kind, the agent’s own view of the milestones, milestones that are done or dropped, a page of its own, and working out a date from words such as "in three days".
- **Over-block and under-block.** Over-block and under-block: when a forecast is shown.
- **Failure.** If the dates cannot be read, the opened project looks as before. If reading fails after an unlock, the page says so.
- **Does the server wait?** No wait is added. The dates are read once when a project is opened.
- **Layer and authority.** Agent proposes, operator approves: nothing is proposed or approved here. The PIN of the person opens the owner’s view; the agent’s own key does not. The PIN proof together with the ordinary dashboard sign-in opens the full read of a project’s momentum, including owner details when they are switched on; it grants no write. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The record is shared between the machines of an agent. When not every machine could be read, the page says so. The PIN proof counts only on the machine that gave it.
- **External surfaces.** A short list in an opened project on the Work page, or one line with a button when the PIN was not typed.
- **Rollback.** Reverting the commit removes the dates from the page; the record stays as it is.
- LIVE: on with the installation

### Seen before

- **Tried by hand before the tests:** the date reader with 46 invented forecasts, and the page in a real browser: unlock, close and open again, lock.
- **Limit:** a forecast is a free sentence of the agent. The date in it is shown as it stands there; whether it is honest nobody checks here. The sentence itself is one tap away.
- **Limit:** only one plain date or one plain range is shown. With words such as "not before", "from" or "moved", with a day that does not exist, or with dates that are no range the row says "See forecast", and the sentence is one tap away.
- **Limit:** a forecast that was on the page when the PIN unlock ends disappears at once; the row then reads again and shows the number of open milestones and the next target.
- **Limit:** a forecast in another language than English shows "No date recorded" unless it holds a date in digits.
- **Limit:** without the PIN the page names only the number of open milestones and the next target, because the agent’s view holds no names.
- **Limit:** the PIN proof ends after some minutes. Then the offer to unlock stands there again.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named four points; all are answered here.

- **A date that means something else can be shown.** True when it is the only date and stands there plainly. In every other wording the row says "See forecast", and the whole sentence is one tap behind it.
- **Only English month names are read.** Digits are read in every language. Another language shows "No date recorded" and the sentence behind the tap; a wrong guess would be worse than none. More languages can be added when an owner writes in one.
- **A PIN instead of a face or finger.** The dashboard in a browser opens every protected page with the PIN today. On the owner's paired phone the forecasts are read without it, as before.
- **Team members do not see forecasts.** The existing read already divides between the owner's view and the agent's; this change adds no person to either. Sharing with a team is a decision of its own.

### Framework generality

The dates exist in the project’s record and no page showed them. This puts them where the project is opened.

## Member: The approval test keeps its phone by name, not by date

### Three questions

1. **Harm removed, and how often:** a test run of a change was red although that change had no part in it. Seen once, on 27 December 2026 at 05:12; three people read it and the case had to run again.
2. **Smallest change:** the test uses the helper that the other tests of the approver use already, and one expectation prints the answer it got.
3. **Left out on purpose:** a change of the program. The date is taken once, at the first start with that version. Only a phone approved in that very millisecond would be left out. Tried with the real code: such a phone gets the right back with the code that the owner receives in the private chat.

### What is known and what is inferred

- Known: measured with a clock set by hand on the installed version: asked one millisecond after the approval, the expected answer comes; asked in the same millisecond, 403 approver-required.
- Known: the program keeps a phone as an approver when it was approved before the first request.
- Inferred: that the two fell into the same millisecond in the red run. That run did not print the answer; the expectation prints it from now on.

### What changes

- `tests/integration/github-approval-routes.test.ts`: the phone of the test is entered as an approver through `markApproverForTest`. The case about an agent without this ability prints the answer when it fails.

### 1. Over-block

None.

### 2. Under-block

This file no longer passes through the rule about the date. The tests of that rule do, with times they set themselves.

### 3. Level-of-abstraction fit

In the test file itself. The program is not changed.

### 4. Signal vs authority compliance

No permission is touched. The helper is for tests only and exists already.

### 4b. Judgment-point check

None.

### 5. Interactions

None: each case builds its own service in its own folder.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: a case fails only when the program is at fault. A pause of a millisecond before the first request is out: it keeps the clock as the judge. Failure prevented: a red run for a change that is not the cause. Guard: with a clock that stands still the file fails without the repair and passes with it.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every test that gives a phone its approval key
- **Found:** the others use the helper; one more file checks the rule about the date and sets its times on purpose
- **Differs:** this file was the only one that let the running clock decide.

### Constitution check

one run on this text, completed (113 standards, 27 December 2026): no point. An earlier run, before the way back for a left-out phone was tried and written down, had none either.

### Second-pass review

**Reviewer:** Ladder Operations (non-author, 27 December 2026): PASS on the code. The phone is kept by name; nothing in the program changes.

## Member: Two tests of dashboard pages no longer depend on the speed of the machine

### Three questions

1. **Harm removed, and how often:** a run was red although the change in it had no part in it. The first case failed three times on hosted machines on 27 December 2026, twice in the run of main itself; a red run of main makes the next landing start the whole hosted run again. The second case failed once on a busy machine on the same day.
2. **Smallest change:** one wait for the list of conversations before the test sends, and a date that stands still in the other case.
3. **Left out on purpose:** a change of the page. We tried it with a list that comes two seconds late: the message to a conversation of this machine is sent once and accepted. The case of the test itself cannot come from the real list, which holds no Slack conversation of another machine.

### What is known and what is inferred

- Known: only the list says which machine holds a Slack conversation. The test sent before the list was there, and the page named its own machine.
- Known: with the real page and a late list, a message to a conversation of this machine is sent once and accepted. 
- Known: a Slack conversation that this machine does not know can only be opened by an old link. The page then names its own machine, early or late, and the server answers that it does not know the conversation. The message stays saved, and the person reads that it was refused and should check the conversation.
- Known: the second case had 30 seconds to spare until its words changed from 11 to 10 minutes.
- Inferred: that the list came late in the three hosted runs. The runs keep no order of answers; the same text appears when the list is made late on purpose.

### What changes

- `tests/unit/console-chats-page.test.ts`: the case about a conversation held elsewhere waits for the row of that conversation before it sends.
- `tests/unit/console-secrets.test.ts`: the date stands still in the case that reads the time left. The timers stay real.

### 1. Over-block

None.

### 2. Under-block

A page that lost an early message would not be seen by this case. We tried that by hand for a conversation of this machine, and nothing was lost.

### 3. Level-of-abstraction fit

In the two cases themselves. The pages are not changed.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

None: each case builds its own page. The date is given back after each case.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: a case fails only when the page is at fault. A longer time limit is out: the first case did not run out of time, it asked too early. Failure prevented: a red run for a change that is not the cause. Guard: with the late list, and with almost no time to spare, both cases fail without the repair and pass with it.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the cases of the same file that open a Slack conversation, the code of the page that names the machine, the server's list and its answer to a wrong machine
- **Found:** the neighbour case already waits for the row; the server's list holds only its own conversations
- **Differs:** this case opened the conversation by its address and did not wait.

### Constitution check

one run on this text, completed (113 standards, 27 December 2026): no point. An earlier run, before the facts about the real server were corrected, had one: the wait accepts any row of the list as proof (Rule 20). The list in this case holds exactly one conversation, the one that the test writes into, so its row can be no other.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), 27 December 2026: CODE PASS. Both test files read, with the planned red and the counter check beside them. The wait is for the row that names the machine, exactly what the page needs; in the other case only the date stands still, the timers stay real, and it is given back after the case. No waiting time was added and no expectation became weaker.
