# Side-Effects Review — Group: menus, details and reports show what is there, and a document can fill the screen

**Version / slug:** `group-pages-and-reports-show-what-is-there`

**Change class:** capability — ladder: not applicable: the one new button changes only the view in the reader own browser and stores nothing

1. **Harm, one per member:** (1) The job for the list of abilities compared the list with a copy it had just saved. An update also saves a new copy when the server starts. A reassuring result could hide a lost ability. (2) A document could not fill the screen. The page had no control for it, so a long text was read between the bars of the browser or in a small window. (3) The form for a new session offered sixteen Codex models on a machine that listed nine: five were gone and two were hidden. A session with a model that was gone did not start. (4) When the text of a dashboard page broke the reading rules, the page dropped all its numbers and offered "See details". Behind it stood only "Details are being prepared.", and nothing was being prepared. Seen on 26 December 2026 with a made-up text.
2. **Smallest change:** (1) The scheduled refresh stays, its reply is checked, and the second scan is removed. Both maintenance texts describe the result as it is. (2) One button "Full screen" in the header of the document. The same button, then called "Leave full screen", goes back; so does the Escape key. (3) The shared check of the Dashboard leaves out every Codex model that the chosen machine does not list. (4) "See details" opens what the page had to leave out: the whole headline and every number with its name. A line with an insider word is only counted.
3. **Left out:** (1) An installation that already treats the old maintenance text as its own copy keeps that wording. The schedule and the comparison by hand stay. (2) How a document looks, how comments are written and sent, and how a document is opened. (3) The shared names of models, the choice of an account, the pins of a conversation, the rules for a second choice, and sessions that already run. (4) The reading rules, the pages that keep to them, and the lists behind the numbers.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The job for the list of abilities says only whether the list was refreshed | group-pages-and-reports-show-what-is-there.md | upgrades/side-effects/pages-and-reports-show-what-is-there.eli16.md |
| A document has a button for full screen where the browser allows it | group-pages-and-reports-show-what-is-there.md | upgrades/side-effects/pages-and-reports-show-what-is-there.eli16.md |
| The form for a new session offers only Codex models the chosen machine has | group-pages-and-reports-show-what-is-there.md | upgrades/side-effects/pages-and-reports-show-what-is-there.eli16.md |
| The button "See details" opens what the page had to leave out | group-pages-and-reports-show-what-is-there.md | upgrades/side-effects/pages-and-reports-show-what-is-there.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** three of them correct a report, a menu or a page that did not show what is there, the fourth adds a button that was missing, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; for each of them a revert does.

## Side-effects questions

1. **Over-block:** Running the setup again on an existing agent can leave the old name of the job in place while the new script runs. A model that only another account can use is not offered; the choice of the account stays as it was. A line on the page whose word only looks like an insider word is counted and not shown.
2. **Under-block:** The job does not notice by itself when an ability disappears. The Mac app does not allow full screen to its pages yet, and an iPhone has none, so the button is missing there. When Codex cannot say which models it has, the built-in list is shown and named as such; a model from it can still fail to start. The opened lines of a page are plain text; the lists behind the numbers do not open from there.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The comparison by hand stays available. Names, schedules and switches a person has set survive the update. The whole page fills the screen, so the comment box, the bar for sending comments and the comparison of versions stay usable. An older answer of a machine cannot replace the list of the machine chosen now. A saved model that is gone stays visible as "no longer listed" and is never put into a new session. An opened list holds the page against a refresh, as before.
6. **External surfaces:** the scheduled report says whether the refresh completed, and a refresh that was not confirmed is a failed run; one new button in the header of a document, and one sentence when the browser refuses; the form for a new session shows the models of the chosen machine, or says that the machine did not answer; when a saved choice is gone, a session keeps its engine and starts with the default model, Telegram says so in one line, and in the app only the log holds it; the button "See details" on a dashboard page opens real lines, and one new sentence counts a line that cannot be shown.
7. **Multi-machine posture:** each installation refreshes its own list, and a choice for another machine is checked on that machine, where an older agent keeps its list until it is updated. Full screen and opened details concern only the browser that shows the page.
8. **Rollback cost:** revert the commit, or one member's files. The new text of the job reaches agents with their update; after a revert the text already installed may need an update of its own to go back.

## Framework generality

The list of Codex models belongs to codex-cli alone; the menus for claude-code and gemini-cli stay. The job is a script without a model, and the pages are the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added; one job makes one request less.

## Tests

- The refresh of the list: without the change exactly the eight planned cases of 43 fail. With it, joined with the main branch of 26 December, 2,560 unit, 296 integration and 210 end-to-end cases pass, none skipped.
- The button for full screen: without the change exactly the five planned cases of 6 fail. With it, joined with the main branch of 26 December, all 169 cases of the named files pass, none skipped.
- The list of models: without the change exactly the nine planned cases of 140 fail. With it, joined with the main branch, 1,976 unit, 288 integration and 138 end-to-end cases pass, none skipped.
- The details of a page: without the change exactly the six planned cases of 39 fail. With it, joined with the main branch of 26 December, all 265 cases pass, none skipped.

## 6b. Operator-surface quality

The form for a new session leads with the same choices as before: machine, engine, model, with friendly names; the engine line says when a machine did not answer or when the list is the built-in one. The button for full screen says what a tap does and is missing where it could not work. "See details" opens plain lines, and a line with an insider word is counted in one plain sentence. No code or id is shown, and at 390 pixels nothing runs off the side.

### Agent proposes, operator approves

The person chooses and presses Start session; a choice that is gone is refused before a session is created. Full screen and opened details change only what the reader sees.

## 6c. Delight the user

A person picks a model that starts, reads the numbers behind "See details", and gives a long text the whole screen.

1. Clear visual hierarchy: in a document the title stays on top and the button stands in the small row below it; in the form machine, engine and model stand in the order in which they are chosen; opened lines stand under their button.
2. One obvious next action: "Start session" in the form, "See details" on a page, "Full screen" and then "Leave full screen" in a document.
3. Calm spacing and type: the new button looks like "Compare" beside it; the form and the opened lines look as before.
4. No internal ids or raw formatting: plain labels, friendly model names, and numbers with their names.
5. Polish matched across surfaces: phone width and computer show the same; the document also in the dark theme.

The pictures show the real pages, the document and the numbers with made-up content, the form with the real list of one machine. All were taken on 26 December 2026.

The header of a document. Phone width:

Before: upgrades/side-effects/shots/document-fills-the-screen/before-390.png
After: upgrades/side-effects/shots/document-fills-the-screen/after-390.png

The header of a document. Computer:

Before: upgrades/side-effects/shots/document-fills-the-screen/before-1280.png
After: upgrades/side-effects/shots/document-fills-the-screen/after-1280.png

Full screen. Phone width:

Before: none — new screen: the document in full screen
After: upgrades/side-effects/shots/document-fills-the-screen/after-full-390.png

Full screen. Computer:

Before: none — new screen: the document in full screen
After: upgrades/side-effects/shots/document-fills-the-screen/after-full-1280.png

Full screen. Phone width:

Before: none — new screen: the document in full screen, dark and scrolled
After: upgrades/side-effects/shots/document-fills-the-screen/after-full-dark-scrolled-390.png

Full screen. Computer:

Before: none — new screen: the document in full screen, dark and scrolled
After: upgrades/side-effects/shots/document-fills-the-screen/after-full-dark-scrolled-1280.png

The form for a new session. Phone:

Before: upgrades/side-effects/shots/codex-session-choices/before-390.png
After: upgrades/side-effects/shots/codex-session-choices/after-390.png

The form for a new session. Computer:

Before: upgrades/side-effects/shots/codex-session-choices/before-1280.png
After: upgrades/side-effects/shots/codex-session-choices/after-1280.png

The form for a new session. Phone:

Before: none — new screen: the chosen machine did not answer
After: upgrades/side-effects/shots/codex-session-choices/offline-390.png

The form for a new session. Computer:

Before: none — new screen: the chosen machine did not answer
After: upgrades/side-effects/shots/codex-session-choices/offline-1280.png

The form for a new session. Phone:

Before: none — new screen: the engine line names the built-in list
After: upgrades/side-effects/shots/codex-session-choices/fallback-390.png

The form for a new session. Computer:

Before: none — new screen: the engine line names the built-in list
After: upgrades/side-effects/shots/codex-session-choices/fallback-1280.png

See details opened. Phone:

Before: upgrades/side-effects/shots/see-details-opens-the-numbers/before-390.png
After: upgrades/side-effects/shots/see-details-opens-the-numbers/after-390.png

See details opened. Computer:

Before: upgrades/side-effects/shots/see-details-opens-the-numbers/before-1280.png
After: upgrades/side-effects/shots/see-details-opens-the-numbers/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The job keeps its schedule and asks once instead of twice. The list of models is asked for when the form opens and when an explicit choice is sent, with a time limit.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the refresh of the list, 113 standards, four possible points, all answered in the record, one run for the button, 113 standards, two possible points, both answered in the record, the last run for the list of models, three limits, all answered in the record, one run for the details of a page, three possible points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the page), each one opened:** upgrades/side-effects/shots/document-fills-the-screen/before-390.png, upgrades/side-effects/shots/document-fills-the-screen/after-390.png, upgrades/side-effects/shots/document-fills-the-screen/before-1280.png, upgrades/side-effects/shots/document-fills-the-screen/after-1280.png, upgrades/side-effects/shots/document-fills-the-screen/after-full-390.png, upgrades/side-effects/shots/document-fills-the-screen/after-full-1280.png, upgrades/side-effects/shots/document-fills-the-screen/after-full-dark-scrolled-390.png, upgrades/side-effects/shots/document-fills-the-screen/after-full-dark-scrolled-1280.png, upgrades/side-effects/shots/codex-session-choices/before-390.png, upgrades/side-effects/shots/codex-session-choices/after-390.png, upgrades/side-effects/shots/codex-session-choices/before-1280.png, upgrades/side-effects/shots/codex-session-choices/after-1280.png, upgrades/side-effects/shots/codex-session-choices/offline-390.png, upgrades/side-effects/shots/codex-session-choices/offline-1280.png, upgrades/side-effects/shots/codex-session-choices/fallback-390.png, upgrades/side-effects/shots/codex-session-choices/fallback-1280.png, upgrades/side-effects/shots/see-details-opens-the-numbers/before-390.png, upgrades/side-effects/shots/see-details-opens-the-numbers/after-390.png, upgrades/side-effects/shots/see-details-opens-the-numbers/before-1280.png, upgrades/side-effects/shots/see-details-opens-the-numbers/after-1280.png. The words are as the record says, the background is whole, and nothing is cut at the side.

## Member: The capability map job reports only whether it refreshed the list

- **Harm:** The job compared the list of abilities with a copy it had just saved. An update also saves a new copy when the server starts. A reassuring result could hide a lost ability.
- **Smallest change:** Keep the scheduled refresh, check its reply and remove the second scan. Describe the result accurately in both maintenance prompts.
- **Left out on purpose:** An installation that already treats the old overseer-maintenance prompt as its own copy keeps that wording, even if nobody edited it. The schedule and manual comparison stay in place.

### Summary of the change

The script sends one refresh request and checks for a completed result.

### Decision-point inventory

Removing the whole job would leave the cached list stale. Comparing first would miss startup changes and could report false losses when a scanner fails.

### 1. Over-block

Running setup again on an existing agent can leave the old job name in place while the new script runs. The ordinary update replaces matching default labels.

### 2. Under-block

The job does not automatically notice when an ability disappears.

### 3. Level-of-abstraction fit

Simplest sound route: The job checks the response before reporting success.

### Framework generality

A completed refresh answers whether the list was renewed.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing manual comparison, including hook identifiers, remains available. Custom names, user schedules and disabled settings survive migration.

### 6. External surfaces

The scheduled report shows whether the refresh completed. Only a manual comparison shows how many abilities have an unknown origin.

### 7. Multi-machine posture

Each installation updates its own list. No peer request or model call is added.

### 8. Rollback cost

Reverting restores the previous default. Installed job text may need a separate update to restore the old command.

### Conclusion

A successful run means the refresh completed. Check the next scheduled run in recent outputs for a single refresh result. A failed request must leave a failed run.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The scheduler records the result in run history. No extra message is sent.

### Evidence pointers

tests/unit/job-script-reports.test.ts, tests/unit/refresh-jobs.test.ts. Check the next scheduled run in recent outputs for a single refresh result. A failed request must leave a failed run.

### Seen before

- **Searched:** baseline writers, script output, run history, category reports and upgrade paths.
- **Found:** the maintenance report omits script output. No automatic action on the old comparison was found.
- **Changed:** the job reports completion and the maintenance review checks that result only.

### Constitution check

The check on 26 December covered 113 standards and raised four possible concerns.

- **Purpose Rule 2 and Rule 78.** The previous job replaced the baseline before comparing. Startup also replaces it. No automatic consumer of the comparison was found. Removing the second scan loses the incidental listing of unmapped items and changes between scans in recent output. The manual comparison remains available, but nobody is assigned a recurring manual check. The job still cannot automatically detect a lost ability.
- **Migration parity.** The only production call to refreshHooksAndSettings in src is standalone initialization at init.ts line 1339, after it creates an empty job list at line 1244. That installation receives the new defaults. Existing installations use the checksum migration before job conversion. Running setup again on an existing agent can leave the old job name in place while the new script runs. An installation that treats the old overseer-maintenance prompt as its own copy keeps the old wording. The count of abilities with an unknown origin appears only in a manual comparison.
- **Rule 70.** The code review covers source only. Tests exercise the generated command itself, recording every request and its output under a substitute server. The earlier command makes a second call and claims a clean comparison. Deployment and a real scheduled run remain unverified.

### Second-pass review

**Reviewer:** No Security Stalls
**Verdict:** PASS on the code, confirmed on 093fa219. The source and public description agree. The reviewer verified the previous stock text and the response returned by the refresh route.

Simplify Instar confirmed the meaning on 6bf2e44a. The legacy migration preserves custom labels and commands, switches and schedules. The separate setup helper still updates built-in commands by identifier. Manual comparison remains available. Automatic loss detection remains uncovered.

Jobs and Projects confirmed the meaning on 6bf2e44a. The endpoint confirms completion only after the refresh finishes. A busy response counts as a failed attempt. Both previous checksums matched installed stock text. Jobs and Projects will check the first run after installation.

The second reading found that rewriting a previously copied prompt could cause the next migration step to roll back. No Security Stalls and Jobs and Projects approved the correction on 093fa219. The two new cases run the steps in order with and without an existing copy. An installation with a saved maintenance prompt keeps the older text, which lacks the new reminder about refresh status. The same guard protects a saved reflection prompt. The refresh script still updates.

Tier 1. Runtime file: site/src/content/docs/architecture/the-living-system.md, src/commands/init.ts, src/core/PostUpdateMigrator.ts, src/scaffold/templates/jobs/instar/overseer-maintenance.md. Test file: tests/unit/job-script-reports.test.ts, tests/unit/refresh-jobs.test.ts.

- **Harm removed.** The job compared the list of abilities with a copy it had just saved. An update also saves a new copy when the server starts. A reassuring result could hide a lost ability.
- **Smallest change.** Keep the scheduled refresh, check its reply and remove the second scan. Describe the result accurately in both maintenance prompts.
- **Left out on purpose.** An installation that already treats the old overseer-maintenance prompt as its own copy keeps that wording, even if nobody edited it. The schedule and manual comparison stay in place.
- **Over-block and under-block.** The legacy migration matches the exact shipped command or prompt and replaces only matching stock labels. The separate setup helper still replaces built-in commands by identifier.
- **Failure.** A refused request, an empty reply, invalid JSON or an unconfirmed refresh fails the job.
- **Does the server wait?** The job keeps its existing schedule. A failed run adds no extra attempt.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each installation updates its own list. No peer request or model call is added.
- **External surfaces.** The scheduled report shows whether the refresh completed. Only a manual comparison shows how many abilities have an unknown origin.
- **Rollback.** Reverting restores the previous default. Installed job text may need a separate update to restore the old command.
- LIVE: on with the installation

### Seen before

- **Searched:** baseline writers, script output, run history, category reports and upgrade paths.
- **Found:** the maintenance report omits script output. No automatic action on the old comparison was found.
- **Changed:** the job reports completion and the maintenance review checks that result only.

### Constitution check

The check on 26 December covered 113 standards and raised four possible concerns.

- **Purpose Rule 2 and Rule 78.** The previous job replaced the baseline before comparing. Startup also replaces it. No automatic consumer of the comparison was found. Removing the second scan loses the incidental listing of unmapped items and changes between scans in recent output. The manual comparison remains available, but nobody is assigned a recurring manual check. The job still cannot automatically detect a lost ability.
- **Migration parity.** The only production call to refreshHooksAndSettings in src is standalone initialization at init.ts line 1339, after it creates an empty job list at line 1244. That installation receives the new defaults. Existing installations use the checksum migration before job conversion. Running setup again on an existing agent can leave the old job name in place while the new script runs. An installation that treats the old overseer-maintenance prompt as its own copy keeps the old wording. The count of abilities with an unknown origin appears only in a manual comparison.
- **Rule 70.** The code review covers source only. Tests exercise the generated command itself, recording every request and its output under a substitute server. The earlier command makes a second call and claims a clean comparison. Deployment and a real scheduled run remain unverified.

### Framework generality

A completed refresh answers whether the list was renewed.

## Member: A document in the browser can fill the whole screen

- **Harm:** a document could not fill the screen. The page had no control for it, so a long text was read between the bars of the browser or in a small window.
- **Smallest change:** one button "Full screen" in the header of the document. The same button, then called "Leave full screen", goes back; so does the Escape key. It is there only where the browser allows full screen.
- **Left out on purpose:** how a document looks, how comments are written and sent, and how a document is opened.

### Summary of the change

One button asks the browser for a view it already offers. Tier 1, the lightest of the review levels: no route, no stored field, no authority; undone by a revert.

### Decision-point inventory

One: is the button shown? The browser answers that; the page decides nothing by itself.

### 1. Over-block

None: the button blocks nothing.

### 2. Under-block

The Mac app does not allow full screen to its pages yet, so the button is missing there.

### 3. Level-of-abstraction fit

Simplest sound route: the document page, so that every place that opens a document in a browser has it.

### Framework generality

The document page is the same for claude-code, codex-cli, gemini-cli and every other framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

An open comment box, the bar for sending comments and the comparison of versions stay usable, because the whole page fills the screen.

### 6. External surfaces

One new button in the header of the document page. One new sentence when the browser refuses.

### 6b. Operator-surface quality

The button says what a tap does, in plain words. No code or id is shown. Where it could not work it is not there.

### 6c. Delight the user

A long text can have the whole screen.

1. Clear visual hierarchy: the title stays on top, the button stands in the small row below it.
2. One obvious next action: "Full screen", and then "Leave full screen".
3. Calm spacing and type: the button is the same as "Compare" beside it.
4. No internal ids or raw formatting: two plain labels.
5. Polish matched across surfaces: phone width and computer, light and dark.

The pictures show the real page with an invented document.

Phone width

- Before: upgrades/side-effects/shots/document-fills-the-screen/before-390.png

![Before: the document. Phone width](shots/document-fills-the-screen/before-390.png)

- After: upgrades/side-effects/shots/document-fills-the-screen/after-390.png

![After: the document with the button. Phone width](shots/document-fills-the-screen/after-390.png)

Computer

- Before: upgrades/side-effects/shots/document-fills-the-screen/before-1280.png

![Before: the document. Computer](shots/document-fills-the-screen/before-1280.png)

- After: upgrades/side-effects/shots/document-fills-the-screen/after-1280.png

![After: the document with the button. Computer](shots/document-fills-the-screen/after-1280.png)

In full screen

- In full screen: upgrades/side-effects/shots/document-fills-the-screen/after-full-390.png

![In full screen: full screen. Phone width](shots/document-fills-the-screen/after-full-390.png)

- In full screen: upgrades/side-effects/shots/document-fills-the-screen/after-full-1280.png

![In full screen: full screen. Computer](shots/document-fills-the-screen/after-full-1280.png)

- In full screen: upgrades/side-effects/shots/document-fills-the-screen/after-full-dark-scrolled-390.png

![In full screen: full screen, dark and scrolled. Phone width](shots/document-fills-the-screen/after-full-dark-scrolled-390.png)

- In full screen: upgrades/side-effects/shots/document-fills-the-screen/after-full-dark-scrolled-1280.png

![In full screen: full screen, dark and scrolled. Computer](shots/document-fills-the-screen/after-full-dark-scrolled-1280.png)

### 7. Multi-machine posture

Only the browser that shows the document changes its view. Nothing is read, stored or sent.

### 8. Rollback cost

Revert the change. Nothing is stored.

### Conclusion

The document can have the whole screen in the browser. The Mac app follows with its own change. In Chrome at 390 and 1280 pixels, with the real page and its styles and an invented document: no button before; after, one tap fills the screen, the second goes back, and in the dark theme the scrolled page has its background everywhere.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or loop is added.

### Evidence pointers

tests/unit/doc-page-full-screen.test.ts. In Chrome at 390 and 1280 pixels, with the real page and its styles and an invented document: no button before; after, one tap fills the screen, the second goes back, and in the dark theme the scrolled page has its background everywhere.

### Seen before

- **Searched:** the document page, its styles, the pages that open it, its tests and the messages between the page and the apps.
- **Found:** no control for full screen anywhere. The browser already has the function; the page only has to ask for it.
- **Found beside it:** Escape ends full screen without telling the key handling of the page. The words on the button therefore follow the browser's own event.
- **Reused:** the button and the notice line the page has.

### Constitution check

One completed run, 113 standards, two possible points, answered here.

- **Is there a measure of how often it works?** No, on purpose. The button changes only the view in the reader's own browser. The reader sees at once whether it worked, and a refusal is said on the page. Counting it would mean sending a message about what a person does while reading.
- **Is the Mac app put off without a trace?** No. The app has to allow full screen itself, in its own program. The request stays open in the list it came from until the app does it; this change does not count as its answer.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole difference on 26 December 2026.

**Verdict:** PASS on the code, PASS on the pictures

1. The new lines, the drawing of the page, its handling of Escape and the six cases were read. The whole page fills the screen, so the comment box, the bar for sending and the comparison come along.
2. The reader saw that the sentence of a refusal stayed after a later tap had worked. It now goes away; the case for the refusal checks that. The reader read this difference and passed it.
3. Asked for and done: both limits, the Mac app and the iPhone, stand in the record, and one picture shows the dark page scrolled in real full screen.
4. The reader asked for two sentences in the release note: the new button is named there, and the note says that it is not on an iPhone and not yet in the Mac app. Both are in.

**Pictures reviewed (No Security Stalls):** all eight were opened: `before-390.png`, `before-1280.png`, `after-390.png`, `after-1280.png`, `after-full-390.png`, `after-full-1280.png`, `after-full-dark-scrolled-390.png`, `after-full-dark-scrolled-1280.png`. The background is whole and the words are right in each state.

Tier 1. Runtime file: dashboard/docs/doc-page.js. Test file: tests/unit/doc-page-full-screen.test.ts.

- **Harm removed.** A document could not fill the screen. The page had no control for it, so a long text was read between the bars of the browser or in a small window.
- **Smallest change.** One button "Full screen" in the header of the document. The same button, then called "Leave full screen", goes back; so does the Escape key. It is there only where the browser allows full screen.
- **Left out on purpose.** How a document looks, how comments are written and sent, and how a document is opened.
- **Over-block and under-block.** Over-block: none. Under-block: two limits stay: an iPhone gives web pages no full screen, so the button is not shown there; and in the Mac app a reader has no full screen until the app itself allows it.
- **Failure.** If the browser refuses, the page says so in one sentence and stays as it was.
- **Does the server wait?** None. The browser changes its own view.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the browser that shows the document changes its view. Nothing is read, stored or sent.
- **External surfaces.** One new button in the header of the document page. One new sentence when the browser refuses.
- **Rollback.** Revert the change. Nothing is stored.
- LIVE: on with the installation.

### Seen before

- **Searched:** the document page, its styles, the pages that open it, its tests and the messages between the page and the apps.
- **Found:** no control for full screen anywhere. The browser already has the function; the page only has to ask for it.
- **Found beside it:** Escape ends full screen without telling the key handling of the page. The words on the button therefore follow the browser's own event.
- **Reused:** the button and the notice line the page has.

### Constitution check

One completed run, 113 standards, two possible points, answered here.

- **Is there a measure of how often it works?** No, on purpose. The button changes only the view in the reader's own browser. The reader sees at once whether it worked, and a refusal is said on the page. Counting it would mean sending a message about what a person does while reading.
- **Is the Mac app put off without a trace?** No. The app has to allow full screen itself, in its own program. The request stays open in the list it came from until the app does it; this change does not count as its answer.

### Framework generality

The document page is the same for claude-code, codex-cli, gemini-cli and every other framework.

## Member: Offer the Codex models listed on the selected machine

- Harm and count: five models had disappeared and two were hidden. Another machine had already stopped a session on a retired model.
- Smallest change: filter the existing allowed choices in the shared Dashboard check, using the catalog on the target.
- Left out: the shared model identifiers, account selection, chat pins, routing, fallback rules and running sessions are unchanged.

### Decision points

Missing, malformed or empty data falls back to the built-in inventory. The engine label then says “Codex CLI (built-in list)”. A valid catalog containing only hidden models offers no named choice. A configured model outside the permitted set drops out of preselection. The account default remains available. An unavailable machine clears the previous list and shows a message. This answers what Codex lists on the machine. It does not predict entitlement for a different account assigned later. The picker uses the sign-in Codex itself uses on that machine. A choice offered only to another account is left out here and can still be requested in chat. The picker never reserves an account.

### Self-action

unbounded-self-action: none. A request runs the configured Codex catalog command with a 2.5 second deadline and a four MiB output bound. No model request or session starts.

### Agent proposes, operator approves

The operator chooses the machine and model and presses Start session. A stale explicit choice returns a refusal before creation. The machine confirmation questions are unchanged.

### Signal vs authority

The catalog only narrows the existing allowed set. It cannot authorize a model, unlock a provider or change account order.

### Interactions

The two web forms clear a prior machine’s choices during lookup. An older response cannot overwrite a different selected machine. The existing Dashboard default editor uses the same options and validator. The legacy page also replaces an example address with a fictional value of the same length. The example does not change how the field works. Each web editor retains a hidden model only for its own engine. After a stale pick, the forms keep the selected engine when that machine still offers it.

### External surfaces

The options response keeps its shape. The phone, Engine and model, and Session settings read the same shorter list. The two web editors keep a saved or running model selected with “no longer listed” if it has disappeared. A new session never gains that extra option. Rejected choices use the existing invalid-model response with a sentence asking the person to choose again. Both forms refresh choices automatically.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** The same form lets a person choose the machine and model.
2. **Zero raw internals as primary content?** The menu uses the existing friendly model names.
3. **Destructive actions de-emphasized?** No destructive control is added.
4. **Plain language and phone width?** An unanswered machine is explained beside the engine in the console. The phone and desktop views show the selection and hint without horizontal scrolling.

### 6c. Delight the user (Delight the User standard)

Chromium opened the console form with the built-in list and with that machine’s actual filtered choices. The first example shows the retired model. The second shows GPT-5.6 Luna. The third shows what happens if another machine does not answer. A separate read-only subscription check received a response from GPT-5.6 Luna.

- Before: upgrades/side-effects/shots/codex-session-choices/before-390.png
- After: upgrades/side-effects/shots/codex-session-choices/after-390.png
- Before: upgrades/side-effects/shots/codex-session-choices/before-1280.png
- After: upgrades/side-effects/shots/codex-session-choices/after-1280.png
- Before: none — new screen: the notice that the chosen machine did not answer
- After: upgrades/side-effects/shots/codex-session-choices/offline-390.png
- Before: none — new screen: the same notice on a computer
- After: upgrades/side-effects/shots/codex-session-choices/offline-1280.png
- Before: none — new screen: the engine line that names the built-in list
- After: upgrades/side-effects/shots/codex-session-choices/fallback-390.png
- Before: none — new screen: the same line on a computer
- After: upgrades/side-effects/shots/codex-session-choices/fallback-1280.png

### Simplest robust route

simplestRobustRoute: this is it. Ask the installed CLI when the menu opens and when an explicit Codex choice is submitted. No polling, account changes or new service.

### Team posture

The owner supplies Dashboard access through the existing unlock process. The server checks the same credentials for options and creation as before. A machine must already be known to the pool and answer the authenticated request. Writes still require the existing intent header for an engine choice. This change grants nobody access to a machine or account. No credentials or account details are added to the response. The response carries only the usual model choices.

### Multi-machine posture

A remote selection is checked on that machine. Older agents continue serving their existing lists until updated.

### Rollback cost

Revert the files and reload. No persistent record was migrated.

### Seen before

- **Searched:** both creation forms, options, remote validation, session creation, shared model identifiers and machine selection tests.
- **Found:** the target already checks choices before creation. The old check accepts retired identifiers because other callers still use them.
- **Differs:** the Dashboard consults the target catalog without deleting identifiers from the shared list.

### Constitution check

The first run flagged stale cache information, account scope, provider isolation and manual refresh. The revised code asks the target CLI through codexCapabilities, leaves placement untouched and refreshes the list automatically. The fallback to the built-in list when the command fails is intentional. It cannot certify eligibility. The second review asked about this fallback, team access and bounds. The fallback now visibly names the built-in list. Three direct reads on one machine took 155, 88 and 90 ms and produced 877832 bytes each. A 2.5 second limit leaves half of the existing five second peer deadline for transport and processing. Four MiB holds more than four times the measured response. Large or slow replies can still trigger the labeled fallback.

### Second-pass review

**Reviewer:** No Security Stalls for the code and all eight pictures, One Decision Card for the pictures and the text of the papers. Neither wrote the change.

The reviewer passed the code before packaging and opened all eight pictures. The original selection appears in before-390.png and before-1280.png. The updated selection appears in after-390.png and after-1280.png. The built-in list is marked in fallback-390.png and fallback-1280.png. In offline-390.png and offline-1280.png the engine and model controls are disabled and the message is readable. On the phone it wraps to two lines. The start button can be below the visible area on a phone and remains active when the selected machine does not answer.

The review caught a risk of switching a hidden model to the account default and three tests that could start the machine’s own Codex. Both are fixed. A regression test verifies that a hidden current selection stays selected. The shared test list includes the app creation path and the check for silent fallbacks.

A second reading caught a gap when a new session inherited a retired saved choice. The Telegram and app creation paths keep the saved Codex engine, check that it is enabled and available, and omit only the retired model. The account default applies for this start. The audit row records the omitted model and the stored setting stays untouched. Telegram explains the change in one line. In the app, only the audit log records which model was left out. Both paths have a regression case. A third case covers the legacy form receiving a late local reply after the remote lookup fails. Verification includes a catalog change after opening the form, a refused choice, a successful session in the lifecycle harness and an unreachable machine.

The final check covered 113 standards and identified three limits. The built-in list may include retired models, so a choice from it can still fail at launch. The time and size limits are estimates based on one machine. They can exclude a valid reply. The machine’s current Codex sign-in can also omit a model available to another account. The menu describes that sign-in alone. This change leaves account assignment and the requested built-in fallback in place.

Before the fix, exactly the nine expected tests failed. Of 140 tests, 131 passed. Five unit tests, three integration tests and one end-to-end test failed. None were skipped. After the fix, all 2,402 tests passed, including 1,976 unit tests, 288 integration tests and 138 end-to-end tests. None were skipped. The shared run covered all 69 requested files, including the framework identifier limit, silent fallbacks and the session lifecycle.

The type check found no errors in the changed source files or the 28 files that use them. The 58 lines of diagnostics concerned only five test files that import page scripts without type declarations. The project type check excludes those tests.

### Framework generality

The list belongs to the Codex engine alone (codex-cli). The menus for claude-code and gemini-cli stay as they are.

## Member: "See details" on the dashboard opens the numbers

- **Harm:** when the text of a dashboard page broke the reading rules, the page dropped all its numbers and offered "See details". Behind it stood only "Details are being prepared.", and nothing was being prepared. Seen on 26 December 2026 with a made-up text.
- **Smallest change:** "See details" opens what the page had to leave out: the whole headline and every number with its name.
- **Left out on purpose:** the reading rules, the pages that keep to them, and the lists behind the numbers.

### Summary of the change

One page part shows numbers it already has. Tier 1, the lightest of the review levels: no route, no stored field, no authority; undone by a revert.

### Decision-point inventory

One: may this line be shown? Decided by the existing check for insider words.

### 1. Over-block

A line whose word only looks like an insider word is counted and not shown. The rule is the one the page part has already.

### 2. Under-block

The opened lines are not checked for length or number, because this is the place for the whole text.

### 3. Level-of-abstraction fit

Simplest sound route: the shared page part, so that every page that uses it is repaired at once.

### Framework generality

The page part is the same for claude-code, codex-cli, gemini-cli and every other framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

An opened list holds the page against a refresh, as before.

### 6. External surfaces

One button on dashboard pages whose text breaks the reading rules opens real content. One new sentence: "1 more line can't be shown here."

### 6b. Operator-surface quality

A tap on "See details" opens plain lines: the headline and each number with its name. No code or id is shown; a line with an insider word is counted in one plain sentence.

### 6c. Delight the user

Nobody waits for details that never come.

1. Clear visual hierarchy: the headline stays on top, the opened lines stand below the button.
2. One obvious next action: "See details" is the only button, and "Back" closes it.
3. Calm spacing and type: the box, the lines and the colours are the ones other opened details use.
4. No internal ids or raw formatting: name and number, nothing else.
5. Polish matched across surfaces: phone and computer show the same lines.

The pictures show the page part alone, with made-up numbers.

Phone

- Before: upgrades/side-effects/shots/see-details-opens-the-numbers/before-390.png

![Before: See details opened. Phone](shots/see-details-opens-the-numbers/before-390.png)

- After: upgrades/side-effects/shots/see-details-opens-the-numbers/after-390.png

![After: See details opened. Phone](shots/see-details-opens-the-numbers/after-390.png)

Computer

- Before: upgrades/side-effects/shots/see-details-opens-the-numbers/before-1280.png

![Before: See details opened. Computer](shots/see-details-opens-the-numbers/before-1280.png)

- After: upgrades/side-effects/shots/see-details-opens-the-numbers/after-1280.png

![After: See details opened. Computer](shots/see-details-opens-the-numbers/after-1280.png)

### 7. Multi-machine posture

The page shows what it has already loaded. Nothing new is read or sent between machines.

### 8. Rollback cost

Revert the change. Nothing is stored.

### Conclusion

The numbers are there. The button now opens them. In Chrome at 390 and 1280 pixels, with the real page part, the dashboard styles and six made-up numbers: before, one empty sentence; after, the headline, five numbers and one counted line.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or loop is added.

### Evidence pointers

tests/unit/dashboard-glance-drilldown.test.ts. In Chrome at 390 and 1280 pixels, with the real page part, the dashboard styles and six made-up numbers: before, one empty sentence; after, the headline, five numbers and one counted line.

### Seen before

- **Searched:** the shared page part, every page that uses it, its rules, its tests, and open pull requests.
- **Found:** the state appears when a text is too long, has more than five numbers, or holds an insider word. The numbers are known at that moment and were thrown away.
- **Found beside it:** the step that cleans a text also cuts it at 240 characters. The whole headline is therefore cleaned in pieces.
- **Reused:** the same cleaning and the same check for insider words. No new rule.
- **Weighed:** to take the button away. That would have been smaller, but the numbers would still be missing.
- **Honest limit:** the opened lines are plain text; the lists behind the numbers do not open from here. While the details are open they do not refresh, as with every opened list on these pages.

### Constitution check

One completed run, 113 standards, three possible points, all answered.

- **Does the check for insider words decide alone that a line stays out?** The check is older than this change and is not touched; before, one such word made the page drop every line. Now the other lines are shown and the left-out ones are counted in a plain sentence, so nobody is told that nothing is missing. The number itself stands on the page that owns it
- **Do the opened numbers end in plain text?** Yes, and the record names it as a limit. The state that is repaired gave the reader no number at all. Every number that the page shows in its normal form opens its list as before
- **Is a picture with made-up numbers enough proof?** It is proof for the page part, and the record claims no more than that: the part that draws, the real styles, a phone and a computer width. The first look at the live dashboard belongs to the installation of this change

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole code and looked at the pictures on 26 December 2026.

**Verdict:** PASS on the code, PASS on the pictures

1. The whole drawing part, the check for insider words and the cleaning step were read. Text goes in as text only, and the pieces stay under the cut of the cleaning step.
2. The reader asked that a left-out line is not left out silently. The last line now counts such lines, and the button stays when that is the only line. The reader read this difference and passed it.
3. Asked for and done: the paper says that open details do not refresh.

**Pictures reviewed (No Security Stalls):** before-390.png, after-390.png, before-1280.png and after-1280.png. The two after-pictures were looked at again with the counted line.

Tier 1. Runtime file: dashboard/glance.js. Test file: tests/unit/dashboard-glance-drilldown.test.ts.

- **Harm removed.** When the text of a dashboard page broke the reading rules, the page dropped all its numbers and offered "See details". Behind it stood only "Details are being prepared.", and nothing was being prepared. Seen on 26 December 2026 with a made-up text.
- **Smallest change.** "See details" opens what the page had to leave out: the whole headline and every number with its name.
- **Left out on purpose.** The reading rules, the pages that keep to them, and the lists behind the numbers.
- **Over-block and under-block.** Over-block: a line with a harmless word that looks like an insider word is counted and not shown. Under-block: none known.
- **Failure.** If the text is missing altogether, the page says "Details available" as before, but without a button.
- **Does the server wait?** None. The numbers are already on the page.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page shows what it has already loaded. Nothing new is read or sent between machines.
- **External surfaces.** One button on dashboard pages whose text breaks the reading rules opens real content. One new sentence: "1 more line can't be shown here."
- **Rollback.** Revert the change. Nothing is stored.
- LIVE: on with the installation.

### Seen before

- **Searched:** the shared page part, every page that uses it, its rules, its tests, and open pull requests.
- **Found:** the state appears when a text is too long, has more than five numbers, or holds an insider word. The numbers are known at that moment and were thrown away.
- **Found beside it:** the step that cleans a text also cuts it at 240 characters. The whole headline is therefore cleaned in pieces.
- **Reused:** the same cleaning and the same check for insider words. No new rule.
- **Weighed:** to take the button away. That would have been smaller, but the numbers would still be missing.
- **Honest limit:** the opened lines are plain text; the lists behind the numbers do not open from here. While the details are open they do not refresh, as with every opened list on these pages.

### Constitution check

One completed run, 113 standards, three possible points, all answered.

- **Does the check for insider words decide alone that a line stays out?** The check is older than this change and is not touched; before, one such word made the page drop every line. Now the other lines are shown and the left-out ones are counted in a plain sentence, so nobody is told that nothing is missing. The number itself stands on the page that owns it
- **Do the opened numbers end in plain text?** Yes, and the record names it as a limit. The state that is repaired gave the reader no number at all. Every number that the page shows in its normal form opens its list as before
- **Is a picture with made-up numbers enough proof?** It is proof for the page part, and the record claims no more than that: the part that draws, the real styles, a phone and a computer width. The first look at the live dashboard belongs to the installation of this change

### Framework generality

The page part is the same for claude-code, codex-cli, gemini-cli and every other framework.
