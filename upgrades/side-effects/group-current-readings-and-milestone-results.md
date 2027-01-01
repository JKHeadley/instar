# Side-Effects Review — Group: Accounts counts only current readings, and a milestone shows its result

**Version / slug:** `group-current-readings-and-milestone-results`

**Change class:** correction — corrects: observed: The Accounts page counted expired readings and could call the only signed-in account the only account.; The unlocked project page showed a date and a forecast but left out the written result of a milestone. — surface: the totals and the usage windows on the Accounts page of the web dashboard and the unlocked project page

1. **Harm, one per member:** (1) The count of accounts with usage data included readings whose window had already been reset, and a notice could be read as if only one account existed. (2) Of two milestones only the one linked to a check said when it is done, so a reader saw a date without knowing what will be there on that day.
2. **Smallest change:** (1) Each account with a measured window that has not expired counts once. The signed-in count stands beside the total, and each percentage stands beside its own window. (2) The result that the project already wrote stands as plain text below the dates when the project is open. The approved check keeps its own line.
3. **Left out:** (1) The page can report only readings from computers that answered. A reading can stay current after signing out until its window resets. The page signs nobody in and does not change how readings are collected. (2) Server reads, access, milestones, forecasts, approval and completion stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The Accounts page counts only current readings | group-current-readings-and-milestone-results.md | upgrades/side-effects/current-readings-and-milestone-results.eli16.md |
| An open project shows what will finish each milestone | group-current-readings-and-milestone-results.md | upgrades/side-effects/current-readings-and-milestone-results.eli16.md |

In `console.css` S2610 changes the lines of the Accounts page, and S2559 adds three lines for the result of a milestone on the project page. The lines stand far apart and name different parts of the page, and the joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both let a page of the dashboard say what it already knows: which account readings are current, and what will finish a milestone, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** The two pages share the style file only, and no rule of one names an element of the other.
- **Which setting removes it?** For the account readings no setting is added. For the milestone result no setting is added.

## Side-effects questions

1. **Over-block:** An expired reading no longer counts, even if it is the only reading there is. A missing or blank result leaves no extra line.
2. **Under-block:** When a computer does not answer, the page keeps the incomplete result visible. The page keeps the wording of the project, also with its mistakes.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Only somebody who may already read the accounts sees their names and readings. Reading a result approves nothing. The locked view shows no result, as before. See docs/signal-vs-authority.md.
5. **Interactions:** The two pages share the style file only, and no rule of one names an element of the other. Setting up and repairing an account keep their own checks and ways. The line of the linked check stays separate, and only it can say that a check passed.
6. **External surfaces:** The summary, the notice, the usage windows and the sort control on the Accounts page. No route, notice or message; The opened project on the Work page. No route, notice or message.
7. **Multi-machine posture:** The newest measured reading for each account and window counts, across the computers that answered. A later answer without a number is ignored. The page uses the answer of the computer that serves it. The note about a computer that could not be read stays.
8. **Rollback cost:** revert the commit, or one member's files. For the account readings the page is reloaded after a revert. No stored data has to be converted. For the milestone result a revert is enough. No stored data has to be converted.

## Framework generality

Claude and Codex accounts use the same presentation, and the groups of other providers are kept. The page shows the same answer for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the eight planned cases of 55 fail. With it all 19682 cases of the 145 named files pass.
- Without the change exactly the six planned cases of 52 fail. With it all 19515 cases of the 133 named files pass.

## 6b. Operator-surface quality

Long names wrap at phone width. A long result is folded to two lines at both widths.

## 6c. Delight the user

Accounts tells you what is current, and a milestone tells you what you will get.

The pictures come from a real browser with invented content.

The Accounts page with three, four and eight accounts and with a long name, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/account-usage/before-three-390.png
- After: upgrades/side-effects/shots/account-usage/after-three-390.png

- Before: upgrades/side-effects/shots/account-usage/before-three-1280.png
- After: upgrades/side-effects/shots/account-usage/after-three-1280.png

- Before: upgrades/side-effects/shots/account-usage/before-four-390.png
- After: upgrades/side-effects/shots/account-usage/after-four-390.png

- Before: upgrades/side-effects/shots/account-usage/before-four-1280.png
- After: upgrades/side-effects/shots/account-usage/after-four-1280.png

- Before: upgrades/side-effects/shots/account-usage/before-eight-390.png
- After: upgrades/side-effects/shots/account-usage/after-eight-390.png

- Before: upgrades/side-effects/shots/account-usage/before-eight-1280.png
- After: upgrades/side-effects/shots/account-usage/after-eight-1280.png

- Before: upgrades/side-effects/shots/account-usage/before-long-390.png
- After: upgrades/side-effects/shots/account-usage/after-long-390.png

- Before: upgrades/side-effects/shots/account-usage/before-long-1280.png
- After: upgrades/side-effects/shots/account-usage/after-long-1280.png

An open project with two milestones, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/milestone-written-result/before-390.png
- After: upgrades/side-effects/shots/milestone-written-result/after-390.png

- Before: upgrades/side-effects/shots/milestone-written-result/before-1280.png
- After: upgrades/side-effects/shots/milestone-written-result/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The page uses answers it already gets. It starts no new reading and no sign-in. Opening a long result uses text that is already in the page.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - The Accounts page counts only current readings: 2026-11-24 #3701 "Accounts Single Weekly Reset List"; 2026-11-26 #3938 "Separate account usage from sign-in repair"; 2026-11-27 #? "keeping Accounts quota visible".
  - An open project shows what will finish each milestone: 2026-12-27 #5506 "An open milestone shows the condition it needs to meet"; 2026-12-27 #5432 "An opened project shows target and forecast of its milestones"; 2026-12-28 #5627 "Group: include shared milestones in project checks".
- **Differs:** The page already knew when a window was reset, but it still counted that account. The page already had the result in its answer, but it showed only dates and a linked check.

## Constitution check

Checked for each change by 1 January 2027 (one check for the account readings; one check for the milestone result), every run completed; every point is answered in the member's record: One completed check for the account readings, its question about access is answered in the record, One completed check for the milestone result, its question about access is answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/account-usage/before-three-390.png, upgrades/side-effects/shots/account-usage/after-three-390.png, upgrades/side-effects/shots/account-usage/before-three-1280.png, upgrades/side-effects/shots/account-usage/after-three-1280.png, upgrades/side-effects/shots/account-usage/before-four-390.png, upgrades/side-effects/shots/account-usage/after-four-390.png, upgrades/side-effects/shots/account-usage/before-four-1280.png, upgrades/side-effects/shots/account-usage/after-four-1280.png, upgrades/side-effects/shots/account-usage/before-eight-390.png, upgrades/side-effects/shots/account-usage/after-eight-390.png, upgrades/side-effects/shots/account-usage/before-eight-1280.png, upgrades/side-effects/shots/account-usage/after-eight-1280.png, upgrades/side-effects/shots/account-usage/before-long-390.png, upgrades/side-effects/shots/account-usage/after-long-390.png, upgrades/side-effects/shots/account-usage/before-long-1280.png, upgrades/side-effects/shots/account-usage/after-long-1280.png, upgrades/side-effects/shots/milestone-written-result/before-390.png, upgrades/side-effects/shots/milestone-written-result/after-390.png, upgrades/side-effects/shots/milestone-written-result/before-1280.png, upgrades/side-effects/shots/milestone-written-result/after-1280.png. Before, an account whose window was reset still counted, and accounts without a reading had an empty track. After, the count is one lower in each sample, a mark such as 3 of 4 signed in stands beside it, and a track appears only where something was measured. At 390 points a long name made the page wider than the screen before, and now it wraps. All names are made up. Before, a milestone shows its name, its target day and its forecast, and only the last one shows a passed check. After, each of the three also shows Done when with the written result. At 390 points the two longer texts are folded to two lines, at 1280 points only the longest. Check passed stands on its own line in both. The garden project is made up.

## Member: The Accounts page counts only current readings

- **Harm:** The account count included expired readings. A notice could describe the only signed-in account as the only account.
- **Smallest change:** Count each account with a measured, unexpired window once. Show the signed-in count alongside the total and put each percentage beside its own window.
- **Left out on purpose:** The page can only report readings from computers that answered. A reading can stay current after sign-out until its window resets. The page does not sign anyone in or change how quotas are collected.

### Summary of the change

Use the existing current-window calculation for the heading and the account rows. Reject absent numeric values before comparing readings from different computers.

### Decision-point inventory

A measured zero counts. A reset removes the percentage. A signed-out account can retain a dated reading. The total includes accounts that need sign-in.

### 1. Over-block

The signed-in count requires a confirmed good state. A future provider that reports a separate warming or rate-limited state may need its sign-in status mapped explicitly.

### 2. Under-block

A delayed measurement can remain visible until reset. The age of a retained reading is shown when the account is signed out everywhere.

### 3. Level-of-abstraction fit

Simplest sound route: The page already has the readings and sign-in states. A display correction needs no additional server request.

### Framework generality

Claude and Codex use the same presentation for measured windows. The existing provider groups and other account details are preserved.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing detail sheet, Set up action, grouping and saved order remain available. The change leaves repair policy alone.

### 6. External surfaces

The Accounts summary, notice, usage windows and sort control in the dashboard.

### 6b. Operator-surface quality

The most used account is named at the top. Each current window shows how much was used. A measured zero leaves its track empty. Missing and expired readings have no track.

### 6c. Delight the user

The dark theme comparisons use invented accounts in an isolated browser. Before the change the three samples counted one, two and six accounts with readings. Afterwards they count zero, one and five. A long unbroken name wraps at 390 pixels. The most used label stays visible. Equal tracks have the same width, including in a separate enlarged text check at 980 pixels. These captures show the web page only.

Three at 390 pixels

- Before: upgrades/side-effects/shots/account-usage/before-three-390.png

![Before: three at 390](shots/account-usage/before-three-390.png)

- After: upgrades/side-effects/shots/account-usage/after-three-390.png

![After: three at 390](shots/account-usage/after-three-390.png)

Four at 390 pixels

- Before: upgrades/side-effects/shots/account-usage/before-four-390.png

![Before: four at 390](shots/account-usage/before-four-390.png)

- After: upgrades/side-effects/shots/account-usage/after-four-390.png

![After: four at 390](shots/account-usage/after-four-390.png)

Eight at 390 pixels

- Before: upgrades/side-effects/shots/account-usage/before-eight-390.png

![Before: eight at 390](shots/account-usage/before-eight-390.png)

- After: upgrades/side-effects/shots/account-usage/after-eight-390.png

![After: eight at 390](shots/account-usage/after-eight-390.png)

Long at 390 pixels

- Before: upgrades/side-effects/shots/account-usage/before-long-390.png

![Before: long at 390](shots/account-usage/before-long-390.png)

- After: upgrades/side-effects/shots/account-usage/after-long-390.png

![After: long at 390](shots/account-usage/after-long-390.png)

Three at 1280 pixels

- Before: upgrades/side-effects/shots/account-usage/before-three-1280.png

![Before: three at 1280](shots/account-usage/before-three-1280.png)

- After: upgrades/side-effects/shots/account-usage/after-three-1280.png

![After: three at 1280](shots/account-usage/after-three-1280.png)

Four at 1280 pixels

- Before: upgrades/side-effects/shots/account-usage/before-four-1280.png

![Before: four at 1280](shots/account-usage/before-four-1280.png)

- After: upgrades/side-effects/shots/account-usage/after-four-1280.png

![After: four at 1280](shots/account-usage/after-four-1280.png)

Eight at 1280 pixels

- Before: upgrades/side-effects/shots/account-usage/before-eight-1280.png

![Before: eight at 1280](shots/account-usage/before-eight-1280.png)

- After: upgrades/side-effects/shots/account-usage/after-eight-1280.png

![After: eight at 1280](shots/account-usage/after-eight-1280.png)

Long at 1280 pixels

- Before: upgrades/side-effects/shots/account-usage/before-long-1280.png

![Before: long at 1280](shots/account-usage/before-long-1280.png)

- After: upgrades/side-effects/shots/account-usage/after-long-1280.png

![After: long at 1280](shots/account-usage/after-long-1280.png)

### 7. Multi-machine posture

The existing merge chooses the newest measured reading per account and window across responding computers. A later unknown measurement is ignored. The missing computer notice remains separate from sign-in status.

### 8. Rollback cost

Revert the dashboard changes and reload the page. There is no stored data to convert.

### Conclusion

Account availability and measured usage are separately visible. Compare the account count with the distinct accounts that have a current measurement. Check zero, an expired window, two windows on one account and a missing computer.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The page explains the available measurements without changing the account or the way the agent uses it.

### Evidence pointers

tests/unit/console-accounts-antigravity-groups.test.ts, tests/unit/console-accounts-antigravity-render.test.ts, tests/unit/console-accounts-order.test.ts. Compare the account count with the distinct accounts that have a current measurement. Check zero, an expired window, two windows on one account and a missing computer.

### Seen before

The most used account is named at the top. Each current window shows how much was used. A measured zero leaves its track empty. Missing and expired readings have no track.

### Constitution check

One run on January 1, 2027 checked 113 standards. It asked who sees account details and who can act on them.

Team access and privacy. Only a reader whose existing dashboard session can read the account pool sees the account names, sign-in states and measurements returned for that session. Sharing a project or chat grants no new account access. The page adds no sharing option, saved copy of the readings or transfer to another user. The summary and tracks are read-only. The existing setup and repair actions retain their separate permission checks. This change grants no one the ability to sign in or change another account.

### Second-pass review

**Reviewer:** Token Pacing, independent of the builder.

**Verdict:** PASS on d2b72ac2f751427d92ab0f99f4dc69e50452fba3 on January 1, 2027. The reviewer checked the code and the eight revised images against the earlier page. Current counts are zero, one and five. Measured zero stays visible, with no fill. Unknown and expired values have no track. Long names wrap on the phone and the weekly reset option fits at 160 percent text. The reviewer did not run the tests. The sign-in count includes confirmed good states only.

Comparison files include before-three-390.png, after-three-390.png, before-four-390.png, after-four-390.png, before-eight-390.png, after-eight-390.png, before-long-390.png, after-long-390.png, before-three-1280.png, after-three-1280.png, before-four-1280.png, after-four-1280.png, before-eight-1280.png, after-eight-1280.png, before-long-1280.png, after-long-1280.png.

Tier 1. Runtime file: dashboard/console/accounts-model.js, dashboard/console/accounts.js, dashboard/console/console.css. Test file: tests/unit/console-accounts-antigravity-groups.test.ts, tests/unit/console-accounts-antigravity-render.test.ts, tests/unit/console-accounts-order.test.ts.

- **Harm removed.** The account count included expired readings. A notice could describe the only signed-in account as the only account.
- **Smallest change.** Count each account with a measured, unexpired window once. Show the signed-in count alongside the total and put each percentage beside its own window.
- **Left out on purpose.** The page can only report readings from computers that answered. A reading can stay current after sign-out until its window resets. The page does not sign anyone in or change how quotas are collected.
- **Over-block and under-block.** An expired reading no longer contributes to the total even if it is the only reading available.
- **Failure.** When a computer does not answer, the page keeps the incomplete result visible. Without a measured window the page cannot report usage.
- **Does the server wait?** The page uses existing responses. It starts no new poll or sign-in flow.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The existing merge chooses the newest measured reading per account and window across responding computers. A later unknown measurement is ignored. The missing computer notice remains separate from sign-in status.
- **External surfaces.** The Accounts summary, notice, usage windows and sort control in the dashboard.
- **Rollback.** Revert the dashboard changes and reload the page. There is no stored data to convert.
- LIVE: To be looked at after the installation: compare the signed-in and current counts with the available windows. Check the sort choice and long names at phone and desktop widths without changing an account.

### Seen before

The most used account is named at the top. Each current window shows how much was used. A measured zero leaves its track empty. Missing and expired readings have no track.

### Constitution check

One run on January 1, 2027 checked 113 standards. It asked who sees account details and who can act on them.

Team access and privacy. Only a reader whose existing dashboard session can read the account pool sees the account names, sign-in states and measurements returned for that session. Sharing a project or chat grants no new account access. The page adds no sharing option, saved copy of the readings or transfer to another user. The summary and tracks are read-only. The existing setup and repair actions retain their separate permission checks. This change grants no one the ability to sign in or change another account.

### Framework generality

Claude and Codex use the same presentation for measured windows. The existing provider groups and other account details are preserved.

## Member: An open project shows what will finish each milestone

- **Harm:** The unlocked project page showed a date and forecast but omitted the written result. In an example with two milestones, only the one linked to a check showed any completion condition.
- **Smallest change:** Show the existing result as plain text below the dates in the full view. Keep the approved check on its own line.
- **Left out on purpose:** No changes to server reads, access, milestones, forecasts, approval or completion.

### Summary of the change

Show the existing result as plain text below the dates in the full view. Keep the approved check on its own line.

### Decision-point inventory

Only nonblank result strings in the full view qualify. A reader can expand a long result. This action changes no record. The browser measures the rendered lines after the fonts load and when the width changes. Without a resize observer it shows the whole text.

### 1. Over-block

The full view can show the result even when the milestone has no linked check.

### 2. Under-block

The count-only view omits the result. A PIN lock clears the unlocked content and invalidates outstanding reads for that session.

### 3. Level-of-abstraction fit

Simplest sound route: Show the existing result as plain text below the dates in the full view. Keep the approved check on its own line.

### Framework generality

The console renders the same response for every agent framework.

### 4. Signal and authority

Reading or expanding a result grants no approval. A project cannot certify its own success by writing a result. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The linked check still needs a complete response and a matching check. Only its own state can produce the passed label.

### 6. External surfaces

Open a project on the Work page. Short results fit beneath the dates. Longer ones expand in place.

### 6b. Operator-surface quality

The result follows its date. Its label identifies who supplied the words. Only long descriptions require a tap to read in full.

### 6c. Delight the user

The sample garden shows one short result and one long result beside a separate check. Other screens do not use the new milestone result class.

Before: upgrades/side-effects/shots/milestone-written-result/before-390.png

After: upgrades/side-effects/shots/milestone-written-result/after-390.png

Before: upgrades/side-effects/shots/milestone-written-result/before-1280.png

After: upgrades/side-effects/shots/milestone-written-result/after-1280.png

Claude Builder One **opened all four pictures** on January 1, 2027. The seedling result fits at both widths. The soil result folds only on the phone. The watering result folds at both widths, with the passed check below it.

### 7. Multi-machine posture

The page uses its existing response from the serving machine. No replication or membership change. The partial coverage notice remains visible when another machine cannot be read.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Open a project on the Work page to see what the project says will finish each milestone. You can expand a long description. A separate line shows whether a linked check passed. The page tests compare an unlinked result with a result beside a passed check, cover a delayed response after locking and measure wrapping at phone and desktop widths.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Opening a line is a local display action. It starts no work, retry or notification.

### Evidence pointers

tests/unit/console-project-milestones.test.ts and tests/integration/console-project-list-first-screen.test.ts. The page tests compare an unlinked result with a result beside a passed check, cover a delayed response after locking and measure wrapping at phone and desktop widths.

### Seen before

- **Searched:** the milestone forecast and linked condition in projects.js and milestonesView in projects-model.js.
- **Difference:** Show the existing result as plain text below the dates in the full view. Keep the approved check on its own line.

### Constitution check

One constitution check run on January 1, 2027 covered 113 standards and raised one question about team access.

**Rule 123.** The result is visible only in the existing full owner view. In src/server/projectMomentumRoutes.ts the server accepts the owner's paired session, a scoped dashboard session or a valid owner unlock alongside the bearer. A bearer alone receives the neutral view without result text. An unknown viewer, member or guest gets no access through team membership or a shared project. The route rejects non-owner roles before reading the journal. This change introduces no sharing grant. “Set by the project” is a fixed label and identifies no contributor. The route tests in tests/integration/project-momentum-routes.test.ts cover full and neutral responses. The display additionally discards results in a neutral response, including after a PIN lock. No authority change or waiver is needed.

### Second-pass review

**Reviewer:** Claude Builder One, independent of the author, January 1, 2027 at 03:50 Pacific.

**Verdict:** PASS for the code and pictures on a1409728. The review covered the change from the earlier draft and resolved the finding that short results looked like buttons. Only clipped text offers a control. Focus stays on the text when a wider screen removes that control. Locking, closing or redrawing the list stops measurement.

All four pictures were **opened by the reviewer**. The example is an invented garden project in dark mode.

Before: upgrades/side-effects/shots/milestone-written-result/before-390.png

The three milestones have dates and forecasts. Only the watering milestone has a visible linked check.

After: upgrades/side-effects/shots/milestone-written-result/after-390.png

The short result fits in two lines. The other two stop at an ellipsis. The linked check remains separate. Nothing runs over the edge.

Before: upgrades/side-effects/shots/milestone-written-result/before-1280.png

The same three results are missing at desktop width.

After: upgrades/side-effects/shots/milestone-written-result/after-1280.png

The first two results fit on one line each. The third folds after two lines. The passed check appears underneath.

The independent reader inspected the source and captures without running the tests.

Tier 1. Runtime file: dashboard/console/projects-model.js, dashboard/console/projects.js and dashboard/console/console.css. Test file: tests/unit/console-project-milestones.test.ts and tests/integration/console-project-list-first-screen.test.ts.

- **Harm removed.** The unlocked project page showed a date and forecast but omitted the written result. In an example with two milestones, only the one linked to a check showed any completion condition.
- **Smallest change.** Show the existing result as plain text below the dates in the full view. Keep the approved check on its own line.
- **Left out on purpose.** No changes to server reads, access, milestones, forecasts, approval or completion.
- **Over-block and under-block.** An absent or blank result leaves no extra line. The page preserves the project’s wording, including any errors or omissions.
- **Failure.** An absent or blank result leaves no extra line. The page preserves the project’s wording, including any errors or omissions.
- **Does the server wait?** The server has no additional work. Expansion uses the result already in the page.
- **Layer and authority.** Reading or expanding a result grants no approval. A project cannot certify its own success by writing a result. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page uses its existing response from the serving machine. No replication or membership change. The partial coverage notice remains visible when another machine cannot be read.
- **External surfaces.** Open a project on the Work page. Short results fit beneath the dates. Longer ones expand in place.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: To be looked at after the installation: compare an open result with its source and verify the locked view on a disposable project.

### Seen before

- **Searched:** the milestone forecast and linked condition in projects.js and milestonesView in projects-model.js.
- **Difference:** Show the existing result as plain text below the dates in the full view. Keep the approved check on its own line.

### Constitution check

One constitution check run on January 1, 2027 covered 113 standards and raised one question about team access.

**Rule 123.** The result is visible only in the existing full owner view. In src/server/projectMomentumRoutes.ts the server accepts the owner's paired session, a scoped dashboard session or a valid owner unlock alongside the bearer. A bearer alone receives the neutral view without result text. An unknown viewer, member or guest gets no access through team membership or a shared project. The route rejects non-owner roles before reading the journal. This change introduces no sharing grant. “Set by the project” is a fixed label and identifies no contributor. The route tests in tests/integration/project-momentum-routes.test.ts cover full and neutral responses. The display additionally discards results in a neutral response, including after a PIN lock. No authority change or waiver is needed.

### Framework generality

The console renders the same response for every agent framework.
