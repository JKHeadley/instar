# Side-Effects Review — Group: four pages no longer say what is not so

**Version / slug:** `group-four-pages-no-longer-say-what-is-not-so`

**Change class:** correction — corrects: observed: on 25 December 2026, in a trial with made-up notices, a tap on the tile for unread notices opened "Nothing here right now." above the unread notice; the page said "Nothing is waiting on you." right above "+1 older, still waiting on you"; after the last of "Your jobs" was gone, that filter stayed on without a button and the list said "No job matches."; on 25 December 2026, in trials with made-up sessions, the line still said "Sending…" after the message was confirmed, and lost the reason of an unsent message when the connection came back — surface: the two tiles at the top of the page "Notifications" and the section "Needs you" of the page "Plans" and the section "Everything else" of the page "Schedule" and the line above the text box on the Sessions page

1. **Harm, one per member:** (1) A tap on the tile that counts one unread notice opened "Nothing here right now." while the notice stood right under it; the tile "Review Push choices" said the same above the list of choices. Found in a trial on 25 December 2026; nobody has reported it. (2) If a plan untouched for two weeks waited on the person, the page Plans said "0 need you" and "Nothing is waiting on you.", and right under it "+1 older, still waiting on you". With a filter chosen, that line opened a list that said there was nothing. Reproduced on 25 December 2026 with made-up plans; no person has reported it. (3) On the page Schedule a person can show only "Your jobs". When the last one was gone, its button went but the choice stayed: the list said "No job matches." and the other jobs were hidden, after every refresh too. Reproduced on 25 December 2026 with made-up jobs; no person has reported it. (4) After a message was confirmed the line still said "Sending…", so a delivered message looked as if it hung. The reason why a message could not go out was wiped as soon as the connection broke or came back. Both were found in trials on 25 December 2026; nobody has reported them.
2. **Smallest change:** (1) Each tile opens one true line about what it leads to, and says so if a machine did not answer. (2) The two numbers name the older plans beside the new ones, the sentence says "Nothing newer is waiting on you.", and the line about the older plans opens a list that has them. A list that a filter has emptied says so. (3) When the page could be built and the chosen kind has no button any more, the choice goes with it, before the page is drawn. (4) A state such as "Sending…" goes when it is over. A reason such as "Not sent" stays until the next try.
3. **Left out:** (1) The tiles and their numbers, the move to the section, a second tap that closes, the switches, and the shared part that writes the sentence for a list that is really empty. (2) The headline, what counts as older, the tone of the page, and the list of what needs the person on Home. (3) A choice whose button is there, the typed search, the order of the list, and every choice while the job list can not be read. (4) What is sent and when, the text and the files in the box, the fixed sentences of the machine, and how the page connects again.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The two tiles in Notifications open a true line in place of the words that nothing is there | group-four-pages-no-longer-say-what-is-not-so.md | upgrades/side-effects/four-pages-no-longer-say-what-is-not-so.eli16.md |
| The page Plans no longer says that nothing waits on you above a line about an older plan that does | group-four-pages-no-longer-say-what-is-not-so.md | upgrades/side-effects/four-pages-no-longer-say-what-is-not-so.eli16.md |
| When the last job of a filtered kind is gone, the page Schedule shows the other jobs again | group-four-pages-no-longer-say-what-is-not-so.md | upgrades/side-effects/four-pages-no-longer-say-what-is-not-so.eli16.md |
| The line on the Sessions page drops a state that is over and keeps the reason of an unsent message | group-four-pages-no-longer-say-what-is-not-so.md | upgrades/side-effects/four-pages-no-longer-say-what-is-not-so.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A look at the installed page stays owed. A look at the installed page stays owed. A look at the installed page stays owed. A look at the installed page stays owed.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. No number and no switch changes. A tap on the line about the older plans clears a chosen filter, so that the plan is seen. The choice does not come back by itself when a job of that kind is there again. What is sent, and when, does not change.
6. **External surfaces:** Three short texts on one page.; Four short texts on one page.; One condition on one page.; One line says "were paused" instead of "are paused"..
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

Four pages of the dashboard change; no part looks at which program runs a session, so claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The tiles: without the repair exactly the eight planned of the 21 cases of the two test files fail; with it, joined with main, all 467 cases of the 8 named files pass (441 unit, 5 integration, 21 end to end), none skipped.
- The older plans: without the repair exactly the five planned of the 19 cases of the two test files fail; with it, joined with main, all 84 cases of the 7 named files pass (58 unit, 5 integration, 21 end to end), none skipped.
- The Schedule filter: without the repair exactly the six planned of the 17 cases of the two test files fail; with it, joined with main, all 497 cases of the 9 named files pass (471 unit, 5 integration, 21 end to end), none skipped.
- The session line: without the repair exactly the six planned of the 18 cases of the two test files fail; with it, joined with main, all 232 cases of the 10 named files pass (194 unit, 13 integration, 25 end to end), none skipped.

## 6b. Operator-surface quality

A few short sentences on four pages. No new button.

## 6c. Delight the user

A sentence or a filter that is over no longer stands on the page. The pictures show the pages with made-up data at 390 pixels width.

Before: upgrades/side-effects/shots/a-tile-says-something-true/before-both-notices-390.png
After: upgrades/side-effects/shots/a-tile-says-something-true/after-both-notices-390.png
Before: upgrades/side-effects/shots/a-tile-says-something-true/before-both-preferences-390.png
After: upgrades/side-effects/shots/a-tile-says-something-true/after-both-preferences-390.png
Before: upgrades/side-effects/shots/plans-older/before-390.png
After: upgrades/side-effects/shots/plans-older/after-390.png
Before: upgrades/side-effects/shots/schedule-origin/before-390.png
After: upgrades/side-effects/shots/schedule-origin/after-390.png
Before: upgrades/side-effects/shots/the-line-says-what-is-true/before-away-390.png
After: upgrades/side-effects/shots/the-line-says-what-is-true/after-away-390.png
Before: upgrades/side-effects/shots/the-line-says-what-is-true/before-confirmed-390.png
After: upgrades/side-effects/shots/the-line-says-what-is-true/after-confirmed-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Each page is drawn when it was drawn before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all four runs completed; every point is answered in the member's record: one for the tiles, 112 standards, one possible point that is answered in its text, one for the older plans, 112 standards, two possible points that are answered in its record, one for the Schedule filter, 112 standards, one possible point that is answered in its record, one for the session line, 112 standards, one possible point that is answered in its text.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built none of these changes):** upgrades/side-effects/shots/a-tile-says-something-true/before-both-notices-390.png shows "Nothing here right now." above an unread notice, upgrades/side-effects/shots/a-tile-says-something-true/after-both-notices-390.png shows "1 unread notice across the machines that answered."; upgrades/side-effects/shots/a-tile-says-something-true/before-both-preferences-390.png shows the same wrong words under "Push choices", upgrades/side-effects/shots/a-tile-says-something-true/after-both-preferences-390.png shows the sentence about the switches; upgrades/side-effects/shots/plans-older/before-390.png shows "0 need you" and "Nothing is waiting on you." above the line about an older plan, upgrades/side-effects/shots/plans-older/after-390.png shows "0 need you, 1 older" and "Nothing newer is waiting on you."; upgrades/side-effects/shots/schedule-origin/before-390.png shows "No job matches." beside two other jobs in the count, upgrades/side-effects/shots/schedule-origin/after-390.png shows the two jobs; upgrades/side-effects/shots/the-line-says-what-is-true/before-away-390.png shows no line at all after a message could not go out, upgrades/side-effects/shots/the-line-says-what-is-true/after-away-390.png shows "Not sent: live updates were paused. Your text is still here."; upgrades/side-effects/shots/the-line-says-what-is-true/before-confirmed-390.png still shows "Sending…" after the message was confirmed, upgrades/side-effects/shots/the-line-says-what-is-true/after-confirmed-390.png shows no line.

## Member: A tile in Notifications says what it leads to

- **Harm:** a tap on the tile that counts one unread notice opens the sentence "Nothing here right now." while the notice stands right under it. The tile "Review Push choices" says the same above the list of choices. Found in Chrome on 25 December 2026. Nobody has reported it.
- **Smallest change:** each tile opens one true line about what it leads to.
- **Left out on purpose:** the tiles and their numbers, the move to the section, "Back", a second tap that closes, the switches, and the shared part that writes the sentence for a list that is really empty.

### Summary of the change

notifications.js hands each of its two tiles one line for the part that opens. Tier 1, the lightest of the review levels: words on one page, undone by a revert.

### Decision-point inventory

None. The line tells; it decides nothing about a notice.

### 1. Over-block

None. Nothing is hidden or refused.

### 2. Under-block

The line does not name single notices; the list under it does.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that builds the two tiles.

### Framework generality

No difference: the page is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The change to the two halves of the page (1122) lies under this one. The look of the tiles (1152) works only in the style file. Every order of the two works.

### 6. External surfaces

The part that opens under the two tiles on the page Notifications in the dashboard. No route, request format or stored data changes.

### 6b. Operator-surface quality

No control is moved or added. "Back" and the second tap work as before. The line stands where the false sentence stood. No raw values or ids are added. At 390 pixels nothing runs off the side.

### 6c. Delight the user

What you tap answers you.

1. Clear visual hierarchy: the number, then the line, then the list.
2. One obvious next action: read the notices, or change a switch.
3. Calm spacing and type: the style of the opened part.
4. No internal ids or raw formatting: plain words.
5. Polish matched across surfaces: phone and computer show the same line.

The pictures show both versions with made-up entries, at 390 by 844 and 1280 by 728 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone.

The tile for unread notices. Phone

- Before: upgrades/side-effects/shots/a-tile-says-something-true/before-both-notices-390.png

![Before: The tile for unread notices. Phone](shots/a-tile-says-something-true/before-both-notices-390.png)

- After: upgrades/side-effects/shots/a-tile-says-something-true/after-both-notices-390.png

![After: The tile for unread notices. Phone](shots/a-tile-says-something-true/after-both-notices-390.png)

The tile for unread notices. Computer

- Before: upgrades/side-effects/shots/a-tile-says-something-true/before-both-notices-1280.png

![Before: The tile for unread notices. Computer](shots/a-tile-says-something-true/before-both-notices-1280.png)

- After: upgrades/side-effects/shots/a-tile-says-something-true/after-both-notices-1280.png

![After: The tile for unread notices. Computer](shots/a-tile-says-something-true/after-both-notices-1280.png)

The tile for Push choices. Phone

- Before: upgrades/side-effects/shots/a-tile-says-something-true/before-both-preferences-390.png

![Before: The tile for Push choices. Phone](shots/a-tile-says-something-true/before-both-preferences-390.png)

- After: upgrades/side-effects/shots/a-tile-says-something-true/after-both-preferences-390.png

![After: The tile for Push choices. Phone](shots/a-tile-says-something-true/after-both-preferences-390.png)

The tile for Push choices. Computer

- Before: upgrades/side-effects/shots/a-tile-says-something-true/before-both-preferences-1280.png

![Before: The tile for Push choices. Computer](shots/a-tile-says-something-true/before-both-preferences-1280.png)

- After: upgrades/side-effects/shots/a-tile-says-something-true/after-both-preferences-1280.png

![After: The tile for Push choices. Computer](shots/a-tile-says-something-true/after-both-preferences-1280.png)

### 7. Multi-machine posture

No state. The numbers are those that the page has already read.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A tile that counts something no longer says that nothing is there. The shipped page of both versions in Chrome on 25 December 2026, made-up notices. One unread notice, tap on the tile: before "Nothing here right now."; after, a line with the number of unread notices. Tap on "Review Push choices": before the same false sentence; after, a line that leads to the switches. No further request is made by a tap.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/console-notifications-tiles.test.ts. The shipped page of both versions in Chrome on 25 December 2026, made-up notices. One unread notice, tap on the tile: before "Nothing here right now."; after, a line with the number of unread notices. Tap on "Review Push choices": before the same false sentence; after, a line that leads to the switches. No further request is made by a tap.

### Seen before

- **Searched:** the page, the shared part that opens a tile, the tests, open pull requests and waiting changes.
- **Found:** both tiles only moved the page and left the opened part empty, so the shared part wrote its sentence for an empty list.
- **Differs:** the change to the two halves of the page (1122) lies under this one; the look of the tiles is a change of its own (1152).

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is it called done without a look at a live dashboard?** No. The record says that the pictures show made-up notices in Chrome, and not a live dashboard. Both tiles of the shipped page were tapped in both versions, at both sizes. A look at the installed page stays owed, and is written down as such.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of 7ee55661 on 25 December 2026, with the eight pictures opened. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. The number comes from what was really read. "Across the machines that answered" is true, and a machine that did not answer is named in both tiles.
2. A switch that is changed but not saved: nothing is claimed about it, and it has its own case.
3. Only one file of the program changes, and the red head differs from the fix in that file alone.
4. The planned red run was accepted: exactly eight of nine.
5. Seen, and left alone here: the heading of the list says "1 unread notices". It was there before.

**Pictures reviewed (Ladder Operations):** before-both-notices-390.png, after-both-notices-390.png, before-both-notices-1280.png, after-both-notices-1280.png, before-both-preferences-390.png, after-both-preferences-390.png, before-both-preferences-1280.png and after-both-preferences-1280.png. All eight were opened by the reviewer.

Tier 1. Runtime file: dashboard/console/notifications.js. Test file: tests/unit/console-notifications-tiles.test.ts.

- **Harm removed.** A tap on the tile that counts one unread notice opens the sentence "Nothing here right now." while the notice stands right under it. The tile "Review Push choices" says the same above the list of choices. Found in Chrome on 25 December 2026. Nobody has reported it.
- **Smallest change.** Each tile opens one true line about what it leads to.
- **Left out on purpose.** The tiles and their numbers, the move to the section, "Back", a second tap that closes, the switches, and the shared part that writes the sentence for a list that is really empty.
- **Over-block and under-block.** Over-block: none, nothing is hidden or refused. Under-block: the line does not say which notices are unread; the list under it does.
- **Failure.** If one half of the page cannot be read, its tile is not there, as before; the other one speaks for itself.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. The numbers are those that the page has already read.
- **External surfaces.** The part that opens under the two tiles on the page Notifications in the dashboard. No route, request format or stored data changes.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the page, the shared part that opens a tile, the tests, open pull requests and waiting changes.
- **Found:** both tiles only moved the page and left the opened part empty, so the shared part wrote its sentence for an empty list.
- **Differs:** the change to the two halves of the page (1122) lies under this one; the look of the tiles is a change of its own (1152).

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is it called done without a look at a live dashboard?** No. The record says that the pictures show made-up notices in Chrome, and not a live dashboard. Both tiles of the shipped page were tapped in both versions, at both sizes. A look at the installed page stays owed, and is written down as such.

### Framework generality

No difference: the page is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.

## Member: Plans says that an older plan is still waiting

- **Harm:** a plan untouched for two weeks is no longer counted among the new ones. If such a plan waits on the person, the page "Plans" says "0 need you" and "Nothing is waiting on you.", and right under it "+1 older, still waiting on you". Whoever reads the first sentence stops there. With a filter chosen, that line opened a list that said there was nothing. Reproduced on 25 December 2026 in Chrome on the shipped page with made-up plans; no person has reported it.
- **Smallest change:** the two numbers name the older plans beside the new ones, the sentence says "Nothing newer is waiting on you.", and the line about the older plans opens a list that has them. A list that a filter has emptied says so.
- **Left out on purpose:** the headline, what counts as older, the tone of the page, the list of what needs the person on Home, and every page without a filter and without an older waiting plan, word for word.

### Summary of the change

buildPlansPage of dashboard/console/plans-model.js adds the older waiting plans to the label of the first number. paint() of dashboard/console/plans.js adds them to the count of "Needs you", changes the sentence for an empty section, clears a chosen state when the line about older plans is tapped, and names a chosen state in the empty lists "Idle" and "Older", as "In flight" does. Tier 1.

### Decision-point inventory

None. What waits on the person and what counts as older is decided as before.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

Once that line was used, a second tap in the same visit does not open a list the person has folded; this is the rule of all pages, once per arrival.

### 3. Level-of-abstraction fit

Simplest sound route: the page and the model of the page, where the words are made.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page lists plans, whichever framework works on them.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The list on Home reads the same model and takes only the new plans, as before. A chosen state still goes when its button goes.

### 6. External surfaces

A few more words in one number and one section when an older plan waits. No new button, no new route and no new stored data.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** "Needs you" still leads, and it now says so when only an older plan waits.
2. **Zero raw internals as primary content?** Yes. Plain words.
3. **Destructive actions de-emphasized?** There are none on this part of the page.
4. **Plain language and phone width?** Whole sentences. At phone width the number takes a little more room and nothing is cut off.

### 6c. Delight the user (Delight the User standard)

One glance is enough: the number, the sentence and the line say the same. The pictures show the shipped page code with made-up plans in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone.

Phone width, 390 by 844.

Before: upgrades/side-effects/shots/plans-older/before-390.png

![Before](shots/plans-older/before-390.png)

After: upgrades/side-effects/shots/plans-older/after-390.png

![After](shots/plans-older/after-390.png)

Wide, 1280 by 800.

Before: upgrades/side-effects/shots/plans-older/before-1280.png

![Before, wide](shots/plans-older/before-1280.png)

After: upgrades/side-effects/shots/plans-older/after-1280.png

![After, wide](shots/plans-older/after-1280.png)

### 7. Multi-machine posture

No new state. The page shows the plans of this machine, as it did, and the choice lives in the open page only.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The page says the same thing in every place. In Chrome on 25 December 2026, on the shipped page with one made-up plan of 21 days that waits on the person, the page said "0 need you" and "Nothing is waiting on you." at 390 and at 1280 pixels. With the filter "Halted" chosen, the line about the older plan opened a list that said "Nothing untouched for two weeks."

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. The change adds nothing that repeats and nothing that is sent by itself.

### Evidence pointers

tests/unit/console-plans-older.test.ts. In Chrome on 25 December 2026, on the shipped page with one made-up plan of 21 days that waits on the person, the page said "0 need you" and "Nothing is waiting on you." at 390 and at 1280 pixels. With the filter "Halted" chosen, the line about the older plan opened a list that said "Nothing untouched for two weeks."

### Seen before

- **Searched:** the page, its model, its tests, the written rule for older items, open changes and changes not yet landed in the same files.
- **Found:** the rule wants older items "shown with their count, not counted in the headline". That stays. The page showed the count and denied it one line earlier.
- **Differs:** the change to the filters of the same page, which this one stands on, clears a choice whose button is gone. Here the button is there, and the line about older plans clears the choice because the list would hide what it promises.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, two possible points, answered here; the code stays.

- **Dashboard UX Standard.** The limit is real, it is older than this change, and it stays. The line about older plans opens their list once per arrival. A person who then folds that list by hand and taps the same line again in the same visit does not see it open by itself; the list still stands on the page under its own heading, with its count, and one tap on the heading opens it. The rule is shared by several pages, so that a refresh does not open again what somebody has folded. This change repairs the case in which the line led to an empty list; it does not change the shared rule.
- **Simplest Robust Route.** The record gives the place and the size of the change, but not this field by its name, so here it is. Route: the model of the page already counts the older waiting plans; the page now says that number where it said nobody was waiting, and the line clears the filter that would hide the plans. Start: a person opens the page or taps the line. End state: number, sentence and list agree. Limit: nothing is stored, sent or repeated, so there is no loop that needs a guard. Counting older plans in the headline was looked at and is against the written rule for older items.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code and opened all four pictures.

**Verdict:** pass on the code and the pictures, by reading, at the head of the repair. The rule stays: older plans are not in the headline. Number, sentence and line now agree, and without an older waiting plan every word is as before. The line about older plans clears the chosen state, and the page paints by itself only when the address is already that one, so nothing is painted twice. The two sentences for the empty lists are built like the one of "In flight" and use the same word for the state. A section folded by hand stays folded, as before.

**Pictures:** No Security Stalls opened upgrades/side-effects/shots/plans-older/before-390.png, upgrades/side-effects/shots/plans-older/after-390.png, upgrades/side-effects/shots/plans-older/before-1280.png and upgrades/side-effects/shots/plans-older/after-1280.png. Before, "Nothing is waiting on you." right above "+1 older, still waiting on you"; after, "0 need you, 1 older" and "Nothing newer is waiting on you." It fits at 390 and at 1280 pixels.

Tier 1. Runtime file: dashboard/console/plans.js, dashboard/console/plans-model.js. Test file: tests/unit/console-plans-older.test.ts.

- **Harm removed.** A plan untouched for two weeks is no longer counted among the new ones. If such a plan waits on the person, the page "Plans" says "0 need you" and "Nothing is waiting on you.", and right under it "+1 older, still waiting on you". Whoever reads the first sentence stops there. With a filter chosen, that line opened a list that said there was nothing. Reproduced on 25 December 2026 in Chrome on the shipped page with made-up plans; no person has reported it.
- **Smallest change.** The two numbers name the older plans beside the new ones, the sentence says "Nothing newer is waiting on you.", and the line about the older plans opens a list that has them. A list that a filter has emptied says so.
- **Left out on purpose.** The headline, what counts as older, the tone of the page, the list of what needs the person on Home, and every page without a filter and without an older waiting plan, word for word.
- **Over-block and under-block.** A tap on the line about older plans clears a chosen filter. The person asked for exactly those plans, and the filter can be chosen again with one tap.
- **Failure.** If the plan list can’t be read, the page says so, as it did.
- **Does the server wait?** None. The page asks and waits as it did.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No new state. The page shows the plans of this machine, as it did, and the choice lives in the open page only.
- **External surfaces.** A few more words in one number and one section when an older plan waits. No new button, no new route and no new stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the page, its model, its tests, the written rule for older items, open changes and changes not yet landed in the same files.
- **Found:** the rule wants older items "shown with their count, not counted in the headline". That stays. The page showed the count and denied it one line earlier.
- **Differs:** the change to the filters of the same page, which this one stands on, clears a choice whose button is gone. Here the button is there, and the line about older plans clears the choice because the list would hide what it promises.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, two possible points, answered here; the code stays.

- **Dashboard UX Standard.** The limit is real, it is older than this change, and it stays. The line about older plans opens their list once per arrival. A person who then folds that list by hand and taps the same line again in the same visit does not see it open by itself; the list still stands on the page under its own heading, with its count, and one tap on the heading opens it. The rule is shared by several pages, so that a refresh does not open again what somebody has folded. This change repairs the case in which the line led to an empty list; it does not change the shared rule.
- **Simplest Robust Route.** The record gives the place and the size of the change, but not this field by its name, so here it is. Route: the model of the page already counts the older waiting plans; the page now says that number where it said nobody was waiting, and the line clears the filter that would hide the plans. Start: a person opens the page or taps the line. End state: number, sentence and list agree. Limit: nothing is stored, sent or repeated, so there is no loop that needs a guard. Counting older plans in the headline was looked at and is against the written rule for older items.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page lists plans, whichever framework works on them.

## Member: A Schedule filter goes when its button goes

- **Harm:** on the page "Schedule" a person can show only "Your jobs" or only "Instar defaults". The button is there only while such a job is in the list. When the last one goes, the button goes but the choice stays: the list says "No job matches." and the other jobs are hidden, after every refresh too. Only a tap on the other filter button, if there is one, shows them again. Reproduced on 25 December 2026 in Chrome on the shipped page with made-up jobs; no person has reported it.
- **Smallest change:** when the page could be built and the chosen origin has no button any more, the choice goes with it, before the page is drawn.
- **Left out on purpose:** a choice whose button is there, the typed search, the order of the list, every choice while the job list can not be read, the numbers and the words.

### Summary of the change

paint() of dashboard/console/schedule.js builds the page as before. If it could be built and the chosen origin has no pressed button, the choice is cleared and the page is built once more, then drawn once. Tier 1.

### Decision-point inventory

None. The page changes only what it shows.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

The page does not say that the choice was cleared, and "Everything else" is folded again, as it is without a filter; its count shows the jobs.

### 3. Level-of-abstraction fit

Simplest sound route: the page, where the choice is kept.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page lists jobs, whichever framework runs them.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A live update of a job draws the page the same way, so the choice is checked there too. The history of a job, changed shortly before in the same file, is not touched.

### 6. External surfaces

No new words, no new button, no new route and no new stored data.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Jobs that need a look still lead.
2. **Zero raw internals as primary content?** Yes. Plain words.
3. **Destructive actions de-emphasized?** The buttons that switch a job stay in its own sheet, as before.
4. **Plain language and phone width?** No new words, and nothing is cut off at phone width.

### 6c. Delight the user (Delight the User standard)

Nobody has to find out why a list is empty. The pictures show the shipped page code with made-up jobs; the section is opened with a tap in the later pictures, because it is folded without a filter, in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone.

Phone width, 390 by 844.

Before: upgrades/side-effects/shots/schedule-origin/before-390.png

![Before](shots/schedule-origin/before-390.png)

After: upgrades/side-effects/shots/schedule-origin/after-390.png

![After](shots/schedule-origin/after-390.png)

Wide, 1280 by 800.

Before: upgrades/side-effects/shots/schedule-origin/before-1280.png

![Before, wide](shots/schedule-origin/before-1280.png)

After: upgrades/side-effects/shots/schedule-origin/after-1280.png

![After, wide](shots/schedule-origin/after-1280.png)

### 7. Multi-machine posture

No new state. The page shows the jobs of every machine it could read. If only the other machines can not be read and the chosen origin has no job left on this one, the choice goes too; otherwise a machine that is away for hours would hide the other jobs for hours.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A choice lives as long as its button. In Chrome on 25 December 2026, on the shipped page with made-up jobs and its own refresh, the list said "No job matches." after one refresh and still after the second, at 390 and at 1280 pixels, and the button "Your jobs", which clears the choice, was gone. The other button was still there and would have shown its two jobs.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. The change adds nothing that repeats and nothing that is sent by itself.

### Evidence pointers

tests/unit/console-schedule-filter.test.ts. In Chrome on 25 December 2026, on the shipped page with made-up jobs and its own refresh, the list said "No job matches." after one refresh and still after the second, at 390 and at 1280 pixels, and the button "Your jobs", which clears the choice, was gone. The other button was still there and would have shown its two jobs.

### Seen before

- **Searched:** the page, its model, its tests, open changes and changes not yet landed in the same file.
- **Found:** the page "Plans" had the same fault and has a change of its own; this one does the same on "Schedule". The four buttons for the order are always there, so the order has no such gap.
- **Differs:** a typed search stays, because its field is always there to clear it.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Dashboard UX Standard.** The point describes the behaviour rightly. If the only jobs of the chosen kind are on another machine and that machine can not be read, the choice is cleared, and the section folds as it does without a filter. The other way round is worse: the choice would stay on without a button, the page would say "No job matches." and hide the readable jobs for as long as the other machine is away; only a tap on the other filter button, if there is one, would show them. The note that another machine could not be read stands on the page, so the person is told why something is missing. A choice that still has its button is never touched, and neither is any choice while this machine's own list can not be read. The reader of the code looked at the same case and came to the same answer.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at the head of the repair and opened all four pictures.

**Verdict:** pass on the code and the pictures, by reading. The choice goes only when the page could be built and no pressed button is left; the buttons are counted before the search, so typing never clears a choice. This machine's own list counts as the good read: hiding the jobs for hours because another machine is away would be the worse harm, and the note about that machine is there. One second build, then the page is drawn once; search and order stay, and a failed read forgets nothing.

**Pictures:** Ladder Operations opened upgrades/side-effects/shots/schedule-origin/before-390.png, upgrades/side-effects/shots/schedule-origin/after-390.png, upgrades/side-effects/shots/schedule-origin/before-1280.png and upgrades/side-effects/shots/schedule-origin/after-1280.png. Before, "No job matches." although two other jobs were there; after, both are listed, at 390 and at 1280 pixels.

**Two comments corrected after the reading:** the comment in schedule.js and the head of the new test said that nobody could bring the jobs back. That was too much: the other filter button, if there is one, still shows them. Only these two comments changed (b994b75f to d0f8c91c); Ladder Operations let the verdict stand with the smaller harm. Both test runs were made again on the new heads.

Tier 1. Runtime file: dashboard/console/schedule.js. Test file: tests/unit/console-schedule-filter.test.ts.

- **Harm removed.** On the page "Schedule" a person can show only "Your jobs" or only "Instar defaults". The button is there only while such a job is in the list. When the last one goes, the button goes but the choice stays: the list says "No job matches." and the other jobs are hidden, after every refresh too. Only a tap on the other filter button, if there is one, shows them again. Reproduced on 25 December 2026 in Chrome on the shipped page with made-up jobs; no person has reported it.
- **Smallest change.** When the page could be built and the chosen origin has no button any more, the choice goes with it, before the page is drawn.
- **Left out on purpose.** A choice whose button is there, the typed search, the order of the list, every choice while the job list can not be read, the numbers and the words.
- **Over-block and under-block.** A choice goes only when nothing is listed under it, so no job disappears while somebody reads; the others come back. If a job of that kind is there again later, the person taps the button again.
- **Failure.** If the job list can’t be read, the page says so, as it did, and keeps the choice for the next good answer.
- **Does the server wait?** None. The page asks and waits as it did.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No new state. The page shows the jobs of every machine it could read. If only the other machines can not be read and the chosen origin has no job left on this one, the choice goes too; otherwise a machine that is away for hours would hide the other jobs for hours.
- **External surfaces.** No new words, no new button, no new route and no new stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the page, its model, its tests, open changes and changes not yet landed in the same file.
- **Found:** the page "Plans" had the same fault and has a change of its own; this one does the same on "Schedule". The four buttons for the order are always there, so the order has no such gap.
- **Differs:** a typed search stays, because its field is always there to clear it.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Dashboard UX Standard.** The point describes the behaviour rightly. If the only jobs of the chosen kind are on another machine and that machine can not be read, the choice is cleared, and the section folds as it does without a filter. The other way round is worse: the choice would stay on without a button, the page would say "No job matches." and hide the readable jobs for as long as the other machine is away; only a tap on the other filter button, if there is one, would show them. The note that another machine could not be read stands on the page, so the person is told why something is missing. A choice that still has its button is never touched, and neither is any choice while this machine's own list can not be read. The reader of the code looked at the same case and came to the same answer.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page lists jobs, whichever framework runs them.

## Member: The line under a session message says what is true

- **Harm:** after a message is confirmed the line still says "Sending…", so a delivered message looks as if it hangs. If a message cannot go out, the line says why; but as soon as the connection breaks or comes back the reason is gone, and the text stands in the box as if nobody had tried. Both found in trials on 25 December 2026. Nobody has reported them.
- **Smallest change:** a state such as "Sending…" goes when it is over. A reason such as "Not sent" stays until the next try.
- **Left out on purpose:** what is sent and when, the text and the files in the box, the fixed sentences of the machine, and how the page connects again.

### Summary of the change

sessions.js tells states from reasons in the one line above the text box. Tier 1, the lightest of the review levels: words on one page, undone by a revert.

### Decision-point inventory

None. The line tells; it decides nothing about a message.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A reason stays when the text is cleared by hand, until the next try.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that writes this line.

### Framework generality

No difference: the text box is the same for a session on any framework, claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The change to attachments (1093) lies under this one. The planned shared timer for closing forms works in other functions.

### 6. External surfaces

The line above the text box on the page Sessions in the dashboard. No route, request format or stored data changes.

### 6b. Operator-surface quality

No control is moved or added. "Send" stays the primary action. The line is the one that is there today. No raw values or ids are added. At 390 pixels nothing runs off the side.

### 6c. Delight the user

You never have to guess whether your message went out.

1. Clear visual hierarchy: one line, right at the text box.
2. One obvious next action: "Send", with your text still in the box.
3. Calm spacing and type: unchanged.
4. No internal ids or raw formatting: plain words.
5. Polish matched across surfaces: phone and computer show the same line.

The pictures show both versions with made-up entries, at 390 by 844 and 1280 by 728 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone.

The message is confirmed. Phone

- Before: upgrades/side-effects/shots/the-line-says-what-is-true/before-confirmed-390.png

![Before: The message is confirmed. Phone](shots/the-line-says-what-is-true/before-confirmed-390.png)

- After: upgrades/side-effects/shots/the-line-says-what-is-true/after-confirmed-390.png

![After: The message is confirmed. Phone](shots/the-line-says-what-is-true/after-confirmed-390.png)

The message is confirmed. Computer

- Before: upgrades/side-effects/shots/the-line-says-what-is-true/before-confirmed-1280.png

![Before: The message is confirmed. Computer](shots/the-line-says-what-is-true/before-confirmed-1280.png)

- After: upgrades/side-effects/shots/the-line-says-what-is-true/after-confirmed-1280.png

![After: The message is confirmed. Computer](shots/the-line-says-what-is-true/after-confirmed-1280.png)

A message that did not go, after the connection came back. Phone

- Before: upgrades/side-effects/shots/the-line-says-what-is-true/before-away-390.png

![Before: A message that did not go, after the connection came back. Phone](shots/the-line-says-what-is-true/before-away-390.png)

- After: upgrades/side-effects/shots/the-line-says-what-is-true/after-away-390.png

![After: A message that did not go, after the connection came back. Phone](shots/the-line-says-what-is-true/after-away-390.png)

A message that did not go, after the connection came back. Computer

- Before: upgrades/side-effects/shots/the-line-says-what-is-true/before-away-1280.png

![Before: A message that did not go, after the connection came back. Computer](shots/the-line-says-what-is-true/before-away-1280.png)

- After: upgrades/side-effects/shots/the-line-says-what-is-true/after-away-1280.png

![After: A message that did not go, after the connection came back. Computer](shots/the-line-says-what-is-true/after-away-1280.png)

### 7. Multi-machine posture

No state. Everything lives in the open page.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

What is over goes away; what you still need to know stays. The shipped page of both versions in Chrome on 25 December 2026, made-up sessions. Message confirmed: before, "Sending…" stays; after, the line is empty. Message refused, then the connection breaks and returns: before, the reason is gone; after, it still stands there. Ctrl + Enter while the connection is away: after, the reason is still there when it is back.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/console-session-status-line.test.ts. The shipped page of both versions in Chrome on 25 December 2026, made-up sessions. Message confirmed: before, "Sending…" stays; after, the line is empty. Message refused, then the connection breaks and returns: before, the reason is gone; after, it still stands there. Ctrl + Enter while the connection is away: after, the reason is still there when it is back.

### Seen before

- **Searched:** the page, the code of the text box, the tests, open pull requests and waiting changes.
- **Found:** nothing took "Sending…" away, and a new connection emptied the line whatever it said.
- **Differs:** the change to attachments (1093) lies under this one and works on the same page; its cases are in the run list. The line itself is not new.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is it called done without a look at a live dashboard?** No. The record says that the pictures show made-up sessions in Chrome, and not a live dashboard. The shipped page of both versions was driven from the click to the answer, at both sizes. A look at the installed page with a real session stays owed, and is written down as such.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of e37545bf on 25 December 2026, with the eight pictures opened. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. A state goes when it is over, a reason stays until the next try. Typing that is switched off is told apart, so a refused message keeps its reason after a break of the connection. The reader followed both ways through the code.
2. A key takes away only its own line. "This session has ended" and the line about older output behave as before.
3. "were paused" is right, because the line now outlives the pause.
4. The planned red run was accepted: exactly six of eight.

**Pictures reviewed (Ladder Operations):** before-confirmed-390.png, after-confirmed-390.png, before-confirmed-1280.png, after-confirmed-1280.png, before-away-390.png, after-away-390.png, before-away-1280.png and after-away-1280.png. All eight were opened by the reviewer.

Tier 1. Runtime file: dashboard/console/sessions.js. Test file: tests/unit/console-session-status-line.test.ts.

- **Harm removed.** After a message is confirmed the line still says "Sending…", so a delivered message looks as if it hangs. If a message cannot go out, the line says why; but as soon as the connection breaks or comes back the reason is gone, and the text stands in the box as if nobody had tried. Both found in trials on 25 December 2026. Nobody has reported them.
- **Smallest change.** A state such as "Sending…" goes when it is over. A reason such as "Not sent" stays until the next try.
- **Left out on purpose.** What is sent and when, the text and the files in the box, the fixed sentences of the machine, and how the page connects again.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a reason also stays when you clear the text by hand; the next try takes it away.
- **Failure.** If the connection does not come back, the line keeps saying that live output is paused, as before.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. Everything lives in the open page.
- **External surfaces.** The line above the text box on the page Sessions in the dashboard. No route, request format or stored data changes.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the page, the code of the text box, the tests, open pull requests and waiting changes.
- **Found:** nothing took "Sending…" away, and a new connection emptied the line whatever it said.
- **Differs:** the change to attachments (1093) lies under this one and works on the same page; its cases are in the run list. The line itself is not new.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is it called done without a look at a live dashboard?** No. The record says that the pictures show made-up sessions in Chrome, and not a live dashboard. The shipped page of both versions was driven from the click to the answer, at both sizes. A look at the installed page with a real session stays owed, and is written down as such.

### Framework generality

No difference: the text box is the same for a session on any framework, claude-code, codex-cli or gemini-cli.
