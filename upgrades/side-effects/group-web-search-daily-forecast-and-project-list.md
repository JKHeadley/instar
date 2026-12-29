# Side-Effects Review — Group: search all conversations on the web, a daily look at allowances, a faster project list

**Version / slug:** `group-web-search-daily-forecast-and-project-list`

**Change class:** capability — ladder: not applicable: the page uses a search the server already offers and adds no switch, the daily forecast was asked for on every installation and can be switched off on its own, and the list of projects only answers sooner

1. **Harm, one per member:** (1) The server can search all conversations, but no page of the dashboard asked for it. Whoever looked for an old message on the web page had to open one conversation after the other. (2) An allowance can expire unused or run out early when nobody opens the forecast. (3) Whoever opened the list of projects or the page with their numbers held up the whole server for about half a second, measured on 29 December 2026, and every other answer waited that long. The journal grows every day, and so did the wait.
2. **Smallest change:** (1) One search field on the Conversations page that asks the existing search, in a small file of its own; the page itself changes by four lines. No new route. LIVE: on with the installation. (2) A morning job records the weekly forecast for agents with several accounts and creates a planning entry if one is missing. LIVE: on with the installation for every agent, as decided; an explicit choice to switch the job off survives updates. (3) One answer about all projects reads the journal once and hands that reading to every project. LIVE: with the installation; no setting is needed.
3. **Left out:** (1) What the search finds does not change. There is no search while typing, no saved list of earlier searches, and a Slack conversation on another machine is not opened from here. (2) The job leaves the choice of accounts, the sign-in and existing plans alone, and it sends no chat message. (3) The rounds the server makes by itself over all projects still read once per project and get their own change; the question about one single project still reads the journal itself.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Search all conversations on the web page | group-web-search-daily-forecast-and-project-list.md | upgrades/side-effects/web-search-daily-forecast-and-project-list.eli16.md |
| A daily forecast of account allowances | group-web-search-daily-forecast-and-project-list.md | upgrades/side-effects/web-search-daily-forecast-and-project-list.eli16.md |
| The list of all projects reads the progress journal once | group-web-search-daily-forecast-and-project-list.md | upgrades/side-effects/web-search-daily-forecast-and-project-list.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all three are finished and touch no common file, so one run tests them together, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the search a revert does; the field disappears. The owner can switch the daily review off. For the list of projects a revert does.

## Side-effects questions

1. **Over-block:** The search starts only by the button or the Enter key, because each search asks every machine. Without a forecast, or with fewer than two accounts, the job does nothing. The list of projects says the same in every row as before.
2. **Under-block:** A team member's search looks only at the machine it reaches; that is the server's rule, and its answer does not say so. Only the account whose week ends first can get the notice about an unused allowance; if its reading is old, no other account takes its place. Projects of one answer now all see the journal at the same moment; before, a record written during the answer could show in the later rows only.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** What a reader may see is decided by the server, as in the list. The job only reads the accounts; it chooses none and spends nothing. Who may see the list of projects does not change. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The search field uses the existing search, the signed reading of the page and its way to open a conversation at one message. The job uses the existing forecast and the existing schedule; each request has a limit of ten seconds, and the next morning tries again. The page with the numbers already read the milestones once for itself; the list inside it now takes one reading of its own. If reading ends in an error, each project asks again as before, and the answer is unknown for each.
6. **External surfaces:** A search field with the button "Search" on the Conversations page; after the first search two choices stand below it, by words and by meaning; A local history entry for the next planning review; no message to a person; The list of projects and the page with their numbers answer sooner; no new route, button or message.
7. **Multi-machine posture:** One search asks every machine through the existing route and names those that did not answer. Each machine writes its own history; the forecast can include readings of other machines, and spare credits need a fresh reading of its own. Each machine reads its own copy of the journal; nothing is sent.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored for the search. Switch the daily job off before a revert; the recorded history and a planning entry stay. The single reading stores nothing.

## Framework generality

The search is the same for every engine. The forecast is the same for every engine; it covers the accounts the agent has. The list of projects is read in the same way for every framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The search: without the repair but with the new tests, joined with main, on the MacBook Pro on 29 December 2026: 29 of 35 cases of the test file pass and exactly six fail. With the repair, joined with main, on the MacBook Pro on 29 December 2026: all 1442 cases of the 54 named files pass (1410 unit, 14 integration, 18 end to end), none skipped.
- The forecast: without the repair but with the new tests, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52589497692) on 29 December 2026: 8 of 13 cases of the three test files pass and exactly five fail. With the repair, joined with main, on the MacBook Pro on 29 December 2026: all 219 cases of the 10 named files pass (213 unit, 5 integration, 1 end to end), none skipped.
- The list of projects: on 29 December 2026, joined with that day's main branch: without the change exactly the one planned case fails, on its assertion: the list read the journal 20 times where one reading is enough. With it the change's own list is green, 193 files with 3,147 cases as part of one run of the whole test suite on a Mac: 3,134 passed, none failed, and 13 are skipped there, ten because they need a script that is not part of this repository and three because they need a voice tool.

## 6b. Operator-surface quality

The Conversations page of the dashboard: the search field and the found messages. The forecast has no screen of its own. The list of projects and the page with their numbers look the same.

## 6c. Delight the user

An old message is found from the page where the conversations stand, and the list of projects opens sooner.

The pictures come from a real browser with invented content.

The Conversations page before and after a search, 390 points wide:

- Before: upgrades/side-effects/shots/web-page-searches-conversations/before-390.png
- After: upgrades/side-effects/shots/web-page-searches-conversations/after-390.png

The same page, 1280 points wide:

- Before: upgrades/side-effects/shots/web-page-searches-conversations/before-1280.png
- After: upgrades/side-effects/shots/web-page-searches-conversations/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The search adds no loop or timer; it starts only when a person asks. The job runs once each morning on the existing schedule and has no retry loop. The single reading adds no loop or timer; it starts only when somebody asks.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The server had the search already; now a page asks for it. The forecast existed already, but only for somebody who opened it. The part that reads once existed already for the numbers and the apps of a project; the list still asked past it.

## Constitution check

Checked for each change by 29 December 2026 (one check for the search field; one check for the forecast; one check for the list of projects), every run completed; every point is answered in the member's record: One completed check for the search field against 113 standards with five possible points, all answered in its record, One completed check for the forecast against 113 standards with seven points, each answered in its record, One completed check for the list of projects against 113 standards with three remarks, all answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/web-page-searches-conversations/before-390.png, upgrades/side-effects/shots/web-page-searches-conversations/after-390.png, upgrades/side-effects/shots/web-page-searches-conversations/before-1280.png, upgrades/side-effects/shots/web-page-searches-conversations/after-1280.png. Before, the page has no way to look for a message. Now the word gate brings two messages with the word marked, and the page says that one laptop could not be searched, at both widths.

## Member: Search all conversations on the web page

- **Harm:** the server can search all conversations, but no page of the dashboard asked for it. Whoever looked for an old message on the web page had to open one conversation after the other.
- **Smallest change:** one search field on the Conversations page that asks the existing search. It gets a small file of its own; the page itself changes by four lines. No new route.
- **Left out on purpose:** any change of what the search finds, a search while typing, a saved list of earlier searches, and opening a Slack conversation that is on another machine.

### Summary of the change

chat-search.js holds the field, the choices, the answer and its gaps in one object that is made with the page and ends with it. It reads the existing route with a signed request, checks each match with the rules of the list, and marks found words as text, never as markup. chats.js makes this object, places it above the list and ends it with the page.

### Decision-point inventory

Which conversation a match belongs to, whether it may be opened from here, and whether something could not be searched. The server alone decides what a reader may see.

### 1. Over-block

A Slack conversation of another machine is shown without a link, because its number would mean another conversation here. The page says on which machine it is.

### 2. Under-block

The page shows at most 30 matches and says so. A team member's search looks at one machine only, and the page cannot tell, because the answer does not say so. When only the newest messages were searched, the page says that.

### 3. Level-of-abstraction fit

Simplest sound route: the server already searches and already knows who may see what, so only the page was missing.

### Framework generality

No framework difference. The page asks the server for messages, whichever program answers in a conversation.

### 4. Signal and authority

No new authority. What a reader may see is decided by the server, as in the list. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made by the page. The order of the matches comes from the server's existing search. No model call is added by the page itself.

### 5. Interactions

The list, the unsent messages and the open conversation are unchanged. Signing out, locking the page or leaving it ends the search and removes words and matches; an answer that comes later is dropped.

### 6. External surfaces

A search field with the button "Search" on the Conversations page of the dashboard. After the first search two choices stand below it: by words and by meaning.

### 6b. Operator-surface quality

The Conversations page gets one search field above the list, with one button. While an answer is shown it stands in place of the list, and an empty field brings the list back. Nothing is decided there. Agent proposes, operator approves: this change asks for no approval and touches none.

### 6c. Delight the user

A person who remembers a word finds the message and is one tap away from it.

1. Clear visual hierarchy: the field first, then how many messages were found, then the messages with the found words marked.
2. One obvious next action: tap a message, and the conversation opens at that message.
3. Calm spacing and type: the matches look like the rows of the list below.
4. No internal ids or raw formatting: machines are shown by their names, and a message is shown as plain text.
5. On a phone the field and its button stay on one line, and long messages wrap inside their row.

The pictures show invented conversations.

The Conversations page. Phone

- Before: upgrades/side-effects/shots/web-page-searches-conversations/before-390.png

![Before: The Conversations page. Phone](shots/web-page-searches-conversations/before-390.png)

- After: upgrades/side-effects/shots/web-page-searches-conversations/after-390.png

![After: The Conversations page. Phone](shots/web-page-searches-conversations/after-390.png)

The Conversations page. Computer

- Before: upgrades/side-effects/shots/web-page-searches-conversations/before-1280.png

![Before: The Conversations page. Computer](shots/web-page-searches-conversations/before-1280.png)

- After: upgrades/side-effects/shots/web-page-searches-conversations/after-1280.png

![After: The Conversations page. Computer](shots/web-page-searches-conversations/after-1280.png)

### 7. Multi-machine posture

One search asks every machine through the existing route. A machine that did not answer is named on the page. A team member's search looks at the machine it reaches only; that is the server's rule, and the answer does not say so. A machine with an older version answers the same route as before.

### 8. Rollback cost

Revert the commit. The field disappears; nothing was stored.

### Conclusion

An existing search can now be used by a person, and it says what it could not look at. To be looked at after the installation: on a phone and on a computer, one word that stands in an old message brings that message, and a tap opens the conversation there.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One tap or one Enter starts one search. If the answer names a machine the page does not know, the page asks once for the names. Nothing repeats by itself.

### Evidence pointers

tests/unit/console-chat-list-states.test.ts. To be looked at after the installation: on a phone and on a computer, one word that stands in an old message brings that message, and a tap opens the conversation there.

### Seen before

- **Searched:** the pages of the dashboard for a caller of the conversation search, and the answers that search gives.
- **Found:** the search by words and by meaning exists in the server. No page called it.
- **Reused:** the server's search, the page's signed reading, the list's own rules for titles and links, and the page's existing way to open a conversation at one message.
- **Who calls it now:** the person, by the button or the Enter key.

### Constitution check

One completed run on 29 December 2026, 113 standards, five possible points, all answered.

- **Can the limit of 30 matches hide the thirty-first?** Yes, and the page says so: "The best 30 matches. Add a word to narrow them." One more word brings the others. A list that goes on is not part of this change.
- **Does a team member's search reach one machine only?** Yes. This is the existing rule of the server, which decides what a team member may see. This change neither widens nor narrows it.
- **Can an empty result mislead a team member?** Yes, this is a real limit. The server's answer does not say that only one machine was searched, so the page cannot say it either. It is named under "Under-block". The owner's own search asks every machine and names those that did not answer.
- **Why is there no ladder of steps?** The page shows the answer of a search the server already offers. There is no switch, nothing is stored, nothing is sent to a person, and no permission changes. Removing the field undoes everything.
- **Is the check after the installation left open?** No task is left without an owner. The project that owns the page opens it at both sizes after the installation. The page is shown at both sizes before the change lands, and the cases run its real code.

### Second-pass review

**Reviewer:** Codex Builder Two, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. The first reading found one fault: when the name of a machine arrived late, the whole list of matches was painted again, and a person who uses the keyboard lost the match they stood on. Now only the words that name machines are written again, and a case shows that the focus stays.
2. Everything else of the first reading passed: visibility stays with the server, message text is shown as text, and a late answer is not shown to the next reader.
3. After the pass only the test file changed: each case now first asserts that the search field is there. The program is the same.
4. This is a reading of the code. The test runs are listed apart.
5. The pictures have a reviewer of their own: Claude Builder Four, who did not write the change. All four were **opened by the reviewer**. Before, the page has no search. After, a person can search by words or by meaning, sees which words matched, and reads which computer could not be searched. Nothing is cut off at either width. All texts and names in them are invented.
- Before: upgrades/side-effects/shots/web-page-searches-conversations/before-390.png
- After: upgrades/side-effects/shots/web-page-searches-conversations/after-390.png
- Before: upgrades/side-effects/shots/web-page-searches-conversations/before-1280.png
- After: upgrades/side-effects/shots/web-page-searches-conversations/after-1280.png

Tier 1. Runtime file: dashboard/console/chat-search.js, dashboard/console/chats.js, dashboard/console/console.css, src/data/awareness/web-chat-search.md, docs/design/screens.json. Test file: tests/unit/console-chat-list-states.test.ts.

- **Harm removed.** The server can search all conversations, but no page of the dashboard asked for it. Whoever looked for an old message on the web page had to open one conversation after the other.
- **Smallest change.** One search field on the Conversations page that asks the existing search. It gets a small file of its own; the page itself changes by four lines. No new route.
- **Left out on purpose.** Any change of what the search finds, a search while typing, a saved list of earlier searches, and opening a Slack conversation that is on another machine.
- **Over-block and under-block.** The search starts only by the button or the Enter key, not while typing, because each search asks every machine.
- **Failure.** If the search does not finish, the page says so and offers to try again; the list of conversations is one step away. If searching by meaning is not available, the page says to search by words.
- **Does the server wait?** Nobody waits before the first search. A search takes as long as the slowest machine that answers, within the limits of the existing route.
- **Layer and authority.** No new authority. What a reader may see is decided by the server, as in the list. See docs/signal-vs-authority.md.
- **Multi-machine posture.** One search asks every machine through the existing route. A machine that did not answer is named on the page. A team member's search looks at the machine it reaches only; that is the server's rule, and the answer does not say so. A machine with an older version answers the same route as before.
- **External surfaces.** A search field with the button "Search" on the Conversations page of the dashboard. After the first search two choices stand below it: by words and by meaning.
- **Rollback.** Revert the commit. The field disappears; nothing was stored.
- LIVE: on with the installation

### Seen before

- **Searched:** the pages of the dashboard for a caller of the conversation search, and the answers that search gives.
- **Found:** the search by words and by meaning exists in the server. No page called it.
- **Reused:** the server's search, the page's signed reading, the list's own rules for titles and links, and the page's existing way to open a conversation at one message.
- **Who calls it now:** the person, by the button or the Enter key.

### Constitution check

One completed run on 29 December 2026, 113 standards, five possible points, all answered.

- **Can the limit of 30 matches hide the thirty-first?** Yes, and the page says so: "The best 30 matches. Add a word to narrow them." One more word brings the others. A list that goes on is not part of this change.
- **Does a team member's search reach one machine only?** Yes. This is the existing rule of the server, which decides what a team member may see. This change neither widens nor narrows it.
- **Can an empty result mislead a team member?** Yes, this is a real limit. The server's answer does not say that only one machine was searched, so the page cannot say it either. It is named under "Under-block". The owner's own search asks every machine and names those that did not answer.
- **Why is there no ladder of steps?** The page shows the answer of a search the server already offers. There is no switch, nothing is stored, nothing is sent to a person, and no permission changes. Removing the field undoes everything.
- **Is the check after the installation left open?** No task is left without an owner. The project that owns the page opens it at both sizes after the installation. The page is shown at both sizes before the change lands, and the cases run its real code.

### Framework generality

No framework difference. The page asks the server for messages, whichever program answers in a conversation.

## Member: A daily forecast of account allowances

- **Harm:** An allowance can expire unused or run out early when nobody opens the forecast.
- **Smallest change:** The morning job records weekly projections for agents with multiple accounts and creates a planning entry if one is missing.
- **Left out on purpose:** The job leaves account selection, sign-in and existing plans alone. It sends no chat message.

### Summary of the change

An allowance can expire unused or run out early when nobody opens the forecast. The morning job records weekly projections for agents with multiple accounts and creates a planning entry if one is missing.

### Decision-point inventory

- The morning job records weekly projections for agents with multiple accounts and creates a planning entry if one is missing.
- The job leaves account selection, sign-in and existing plans alone. It sends no chat message.

### 1. Over-block

The earliest upcoming weekly reset determines which account can receive an unused allowance notice. When its reading is stale, the next account cannot take its place. Other provider, credit and sign-in notices remain independent.

### 2. Under-block

Each request has a ten second limit. An unavailable forecast produces a skipped status. A failed request outside the expected missing data cases stops the job. The next scheduled run can try again.

### 3. Level-of-abstraction fit

Simplest sound route: A single daily script can record the existing forecast without a model session. The guide by itself cannot perform that observation. A separate service would repeat the scheduling, timeout and reporting that the job runner already supplies.

### Framework generality

The scheduled review writes a local history entry for the next planning review.

### 4. Signal and authority

The job leaves account selection, sign-in and existing plans alone. It sends no chat message. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Each request has a ten second limit. An unavailable forecast produces a skipped status. A failed request outside the expected missing data cases stops the job. The next scheduled run can try again.

### 6. External surfaces

The scheduled review writes a local history entry for the next planning review.

### 7. Multi-machine posture

The forecast can include peer readings. Reset credits require a fresh matching local measurement. Each machine writes its own history so a local snapshot cannot silently replace the history of a peer.

### 8. Rollback cost

Disable the daily job before reverting. Installing an older version leaves the recorded history and any initiative in place. Preserve any local changes to the initiative.

### Conclusion

The job leaves account selection, sign-in and existing plans alone. It sends no chat message. The script reads the forecast at 8:15 each morning by default. It skips unavailable forecasts and installations with fewer than two accounts. An installation keeps a custom schedule or an explicit choice to disable the job.

### Class-Closure Declaration

`unbounded-self-action`: The scheduled work has the following limits. Each run makes at most four requests with a ten second limit each. It never retries a request automatically. The next morning starts a separate observation.

### Evidence pointers

tests/e2e/daily-job-upgrade.test.ts, tests/integration/daily-check-scripts.test.ts, tests/unit/job-cost-runner/InstallBuiltinJobs-scripts.test.ts. The script reads the forecast at 8:15 each morning by default. It skips unavailable forecasts and installations with fewer than two accounts. An installation keeps a custom schedule or an explicit choice to disable the job.

### Seen before

An allowance can expire unused or run out early when nobody opens the forecast.

### Constitution check

On 29 December 2026 at 11:34 Pacific, one completed review checked 113 standards and identified seven points, each answered in the record.

The project calls for a daily review of several accounts. A single account has no alternative to compare. The existing forecast remains available for that account.

The scheduler allows one minute. Four sequential local requests can each take ten seconds, leaving time for file access and reporting. A slow request can fail that observation.

Only the account whose week ends first qualifies for a shortfall notice. Unknown readings on that account suppress the notice. Provider, credit and sign-in notices are evaluated separately.

The forecast can include readings from other machines. A local credit count must match the forecast measurement. Each installation keeps its own observation history.

The script has no retry loop. A failed attempt ends that observation. The next scheduled morning starts a new observation with a fresh forecast.

The rollout decision covers all agents at installation. The job reads the forecast, the account pool and the planning entry. It creates the entry only on absence. It uses no model, sends no chat message, changes no session, spends no reset and signs in nowhere. An owner can disable the job.

The scheduler already supplies the time limit and status reporting. A reference page cannot perform a daily observation and another service would duplicate those controls.

### Second-pass review

**Reviewer:** Codex Builder One

**Verdict:** PASS on the code

The reviewer checked that an earlier stale reset suppresses a later shortfall notice and that unknown readings remain unknown. The guidance moved into its own reference entry without changing the script or tests.

Tier 1. Runtime file: src/data/awareness/token-pacing.md, src/scaffold/templates/jobs/instar/scripts/token-pacing-daily.mjs, src/scaffold/templates/jobs/instar/token-pacing-daily.md. Test file: tests/e2e/daily-job-upgrade.test.ts, tests/integration/daily-check-scripts.test.ts, tests/unit/job-cost-runner/InstallBuiltinJobs-scripts.test.ts.

- **Harm removed.** An allowance can expire unused or run out early when nobody opens the forecast.
- **Smallest change.** The morning job records weekly projections for agents with multiple accounts and creates a planning entry if one is missing.
- **Left out on purpose.** The job leaves account selection, sign-in and existing plans alone. It sends no chat message.
- **Over-block and under-block.** The earliest upcoming weekly reset determines which account can receive an unused allowance notice. When its reading is stale, the next account cannot take its place. Other provider, credit and sign-in notices remain independent.
- **Failure.** Each request has a ten second limit. An unavailable forecast produces a skipped status. A failed request outside the expected missing data cases stops the job. The next scheduled run can try again.
- **Does the server wait?** Each request has a ten second limit. An unavailable forecast produces a skipped status. A failed request outside the expected missing data cases stops the job. The next scheduled run can try again.
- **Layer and authority.** The job leaves account selection, sign-in and existing plans alone. It sends no chat message. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The forecast can include peer readings. Reset credits require a fresh matching local measurement. Each machine writes its own history so a local snapshot cannot silently replace the history of a peer.
- **External surfaces.** The scheduled review writes a local history entry for the next planning review.
- **Rollback.** Disable the daily job before reverting. Installing an older version leaves the recorded history and any initiative in place. Preserve any local changes to the initiative.
- LIVE: Enabled on installation for every agent as decided. An explicit choice to disable the job survives upgrades. A missing forecast or fewer than two accounts skips the review.

### Seen before

An allowance can expire unused or run out early when nobody opens the forecast.

### Constitution check

On 29 December 2026 at 11:34 Pacific, one completed review checked 113 standards and identified seven points, each answered in the record.

The project calls for a daily review of several accounts. A single account has no alternative to compare. The existing forecast remains available for that account.

The scheduler allows one minute. Four sequential local requests can each take ten seconds, leaving time for file access and reporting. A slow request can fail that observation.

Only the account whose week ends first qualifies for a shortfall notice. Unknown readings on that account suppress the notice. Provider, credit and sign-in notices are evaluated separately.

The forecast can include readings from other machines. A local credit count must match the forecast measurement. Each installation keeps its own observation history.

The script has no retry loop. A failed attempt ends that observation. The next scheduled morning starts a new observation with a fresh forecast.

The rollout decision covers all agents at installation. The job reads the forecast, the account pool and the planning entry. It creates the entry only on absence. It uses no model, sends no chat message, changes no session, spends no reset and signs in nowhere. An owner can disable the job.

The scheduler already supplies the time limit and status reporting. A reference page cannot perform a daily observation and another service would duplicate those controls.

### Framework generality

The scheduled review writes a local history entry for the next planning review.

## Member: The project list reads the progress journal once

### Three questions

1. **Harm removed, and how often:** whoever opens the list of projects or the page with their numbers holds up the whole server for about half a second, and every other answer waits that long. Measured on 29 December 2026: the page with the numbers took 0.53 to 0.63 seconds in six calls of an idle server. 0.30 to 0.46 seconds of a list went into reading the same journal again for each project; one read takes 0.02 seconds. The journal grows every day, and so does the wait.
2. **Smallest change:** one answer about all projects reads the journal once and hands that reading to every project. The part that reads once already exists for the numbers and the apps of a project; it is used here as well.
3. **Left out on purpose:** the rounds the server makes by itself over all projects; they ask in the same way and get their own change. The question about one single project still reads the journal itself.

### What is known and what is inferred

- Known: if reading the journal fails with an error, instead of saying that it is incomplete, each project asks again, as before. The answer is "unknown" for each, as before.
- Known: the rounds the server makes by itself still read once per project.

### What changes

- `src/core/ChiefOfStaffLoop.ts`: the three answers about all projects take the pace of each project from one reading.
- `src/server/projectMomentumRuntime.ts`: the question about the pace takes that reading when there is one.
- `tests/e2e/momentum-absent-machine-rollback.test.ts`: the case that counts the readings now counts them for both lists too, with a readable and an unreadable journal, and compares every row with the answer about that project alone.

### 1. Over-block

None: every row says the same as before.

### 2. Under-block

Projects of one answer now all see the journal at the same moment. Before, a record written during the answer could show in the later rows only.

### 3. Level-of-abstraction fit

In the part that builds the list, which is the only one that knows where an answer begins and ends.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

The page with the numbers already reads the milestones once for itself. The list inside it now takes one reading of its own, no more.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

The list of projects and the page with their numbers answer sooner.

### Self-action
None: it only answers when it is asked.

### Simplest robust route
simplestRobustRoute: Required outcome: one answer about all projects reads the journal once. Failure prevented: a server that stands still longer with every project and every day. Ruled out: keeping the reading between two answers, because an answer could then be old. Guard: one case counts the readings of both lists.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine reads its own copy of the journal. Nothing is sent or shared.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the places that ask for the pace of a project, and the changes to the list of projects and its numbers this week
- **Found:** the part that reads the journal once for an answer, already used for the numbers and the apps of the projects
- **Differs:** the pace of the projects was still asked one by one, past that part

### Constitution check

The check was run once, on 29 December 2026 at 12:35, and it completed, with three remarks. None changed the program. The rounds the server makes by itself: they are recorded as an own promise with a date, 31 December 2026, and have their own change number and reader. The unreadable journal: the single reading is claimed, and tested, for a journal that answers "incomplete"; when reading ends in an error, each project asks again as before, and the paper says so under the known points. The team: this change adds no reader and no writer. The two pages stay with those who could open them before, the owner of the agent and the agent itself for the numbers, and nothing new is shared.

### Second-pass review

**Reviewer:** App Performance (non-author) read the code before the seal, on 29 December 2026: PASS on b020d269. Every answer that lists all projects takes one reading, and a list inside another list takes one of its own; no row differs, because the pace is worked out from the same records as before; an unreadable journal gives "unknown" for all projects with a single reading. The reader named three more places of the same kind in the rounds the server makes by itself. They get their own change.
