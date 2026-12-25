# Side-Effects Review — Group: three pages show only the answer you asked for, and first replies are not held

**Version / slug:** `group-pages-show-the-answer-asked-for-and-first-replies-are-not-held`

**Change class:** correction — corrects: observed: on the Development page a late answer for another number of days stood under the chosen one, for example 14 merges under 7 days; a memory lookup made as "me" stayed on the page under "people in this topic", and an older lookup that ended late replaced the newer result; after "Show older corrections" had failed once, a good retry still showed the failure and none of the corrections it had loaded; a full test run failed on 25 December 2026 when the computer's clock was set back by 64 ms during the start wait of the Telegram sender — surface: the section "Pace" on the Development page and "Look up a memory’s sources" and "Look up an entry by its id" on the page "How I’m doing inside" and "Earlier corrections" on the page "What I’ve learned about you" and Telegram sending after a server start

1. **Harm, one per member:** (1) The Development page reads itself again every 30 seconds. If a person chooses another number of days while such a read is on its way, its late answer replaces the new figures but keeps the new label; two quick choices do the same. Reproduced on 25 December 2026 in Chrome on the shipped page; no person has reported it. (2) "See it as" is there to check what other people may see of a memory. After a lookup as "me", choosing "people in this topic" leaves the private result on the page, as if the topic could see it; an older lookup that ends late also replaces the newer result. Both reproduced on 25 December 2026 in Chrome on the shipped page. It is an error of display only: nobody else received anything, and no person has reported it. (3) When "Show older corrections" fails once and the person presses it again, the server answers well, but the page still says that it could not load them and shows none; on the last page the button is gone too. Only a new load of the console helps. Reproduced on 25 December 2026 in Chrome on the shipped page; no person has reported it. (4) After a start the sender waits 1.25 seconds before its first message. The wait ran on a timer, the check behind it read the wall clock. When the system set the clock back in between, the check still said "not ready". One full test run was lost to it on 25 December 2026; a real server start has the same gap, and no real message is known to have been held by it.
2. **Smallest change:** (1) An answer keeps the days it was asked for and is shown only under them, and an older read never replaces a newer one. (2) In both boxes a result belongs to one lookup; another id, kind or audience takes it away, and only the newest lookup may write. (3) When the button is pressed, an earlier failed answer leaves the list, and the new answer takes its place. (4) The start wait and the check behind it both read the clock that only moves forward.
3. **Left out:** (1) the requests, the calculations of the pace, the choice of person, chart and day, and the other sections of the page. (2) the requests, what the server allows each audience to see, the guess of what an id is, and the taps from one result to the next. (3) the pages that were read well, the requests, the words of a failure, and the order and the count of the corrections. (4) the permit's own quarter of a second and the rate window stay on the wall clock, because the permit's end time is handed to another process; other places were not searched.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| An answer keeps its days and is shown only under them | group-pages-show-the-answer-asked-for-and-first-replies-are-not-held.md | upgrades/side-effects/pages-show-the-answer-asked-for-and-first-replies-are-not-held.eli16.md |
| Another id, kind or audience takes the result away, and only the newest lookup writes | group-pages-show-the-answer-asked-for-and-first-replies-are-not-held.md | upgrades/side-effects/pages-show-the-answer-asked-for-and-first-replies-are-not-held.eli16.md |
| Pressing the button drops the failed answer, and the new one takes its place | group-pages-show-the-answer-asked-for-and-first-replies-are-not-held.md | upgrades/side-effects/pages-show-the-answer-asked-for-and-first-replies-are-not-held.eli16.md |
| The start wait and the check behind it both read the clock that only moves forward | group-pages-show-the-answer-asked-for-and-first-replies-are-not-held.md | upgrades/side-effects/pages-show-the-answer-asked-for-and-first-replies-are-not-held.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** If two refreshes of the whole Development page overlap, the first answer for the pace stays until the next refresh, at most 30 seconds. The memory lookup does not run again by itself when the audience changes; the person presses "Look up", as before. The page with the corrections does not try again by itself after a failure; the person presses the button. A wall clock that is set back while a permit is in use is handled as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The links in the section "Shipping" need the name of the repository from the same answer; the page takes it from the last good one, so they stay while other days are read. A tap on a source fills in its id and kind and starts the next lookup itself; that lookup is then the newest one. When the page with the corrections draws itself again for another reason, it uses the same list, so a failure stays visible until the next press. The start wait is as long as before, and the runtime and the check now read the same clock.
6. **External surfaces:** one new line under "Pace" while the figures are read; no new text for the memory lookup; the space for its result is empty until the next lookup; no new text for the older corrections; the loaded ones appear and the note about the failure goes; no new text for the start wait; the first message after a start is sent on time.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

Three pages of the dashboard and the start wait of the Telegram sender change; no part looks at which program runs a session, so claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The pace figures: without the change 3 of 11 cases of the test file pass and exactly the eight planned ones fail; with it all 235 cases of the 4 named files pass (230 unit, 5 integration), none skipped.
- The memory lookup: without the change 3 of 12 cases of the test file pass and exactly the nine planned ones fail; with it all 41 cases of the 3 named files pass (36 unit, 5 integration), none skipped.
- The older corrections: without the change 1 of 5 cases of the test file passes and exactly the four planned ones fail; with it all 260 cases of the 9 named files pass (255 unit, 5 integration), none skipped.
- The start wait: with the clock set back on purpose exactly the two planned cases fail on the old code, and the same proof passes with the change; the named files pass (unit, integration and end to end), and only three known speech cases are skipped, which need programs the test machine lacks.

## 6b. Operator-surface quality

One new line under "Pace" while the figures are read. No new button.

## 6c. Delight the user

A late or failed answer no longer stands in the place of the right one. The pictures show the pages with made-up data at 390 pixels width.

Before: upgrades/side-effects/shots/pace-window/before-390.png
After: upgrades/side-effects/shots/pace-window/after-390.png
Before: upgrades/side-effects/shots/pace-window/before-390.png
After: upgrades/side-effects/shots/pace-window/after-reading-390.png
Before: upgrades/side-effects/shots/lookup-audience/before-390.png
After: upgrades/side-effects/shots/lookup-audience/after-390.png
Before: upgrades/side-effects/shots/lookup-audience/before-late-answer-390.png
After: upgrades/side-effects/shots/lookup-audience/after-late-answer-390.png
Before: upgrades/side-effects/shots/corrections-retry/before-last-page-390.png
After: upgrades/side-effects/shots/corrections-retry/after-last-page-390.png
Before: upgrades/side-effects/shots/corrections-retry/before-more-pages-390.png
After: upgrades/side-effects/shots/corrections-retry/after-more-pages-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The start wait of the Telegram sender is as long as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all four runs completed; every point is answered in the member's record: three for the pace figures, one for the memory lookup, one for the older corrections, one for the start wait.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built none of these changes):** upgrades/side-effects/shots/pace-window/before-390.png shows 14 merges under the button for 7 days, upgrades/side-effects/shots/pace-window/after-390.png shows 7 merges under it; upgrades/side-effects/shots/pace-window/after-reading-390.png shows the line that stands while the figures are read; upgrades/side-effects/shots/lookup-audience/before-390.png shows a result looked up as "me" under "people in this topic", upgrades/side-effects/shots/lookup-audience/after-390.png shows an empty space until the next lookup; upgrades/side-effects/shots/lookup-audience/before-late-answer-390.png shows the older source under the second memory, upgrades/side-effects/shots/lookup-audience/after-late-answer-390.png shows the source of the second memory; upgrades/side-effects/shots/corrections-retry/before-last-page-390.png and upgrades/side-effects/shots/corrections-retry/before-more-pages-390.png show the note about the failure without the corrections that were loaded, upgrades/side-effects/shots/corrections-retry/after-last-page-390.png and upgrades/side-effects/shots/corrections-retry/after-more-pages-390.png show them in the list and no note.

## Member: Pace figures stand under the days they were read for

- **Harm:** the Development page reads itself again every 30 seconds. If a person chooses another number of days while such a read is on its way, its late answer replaces the new figures but keeps the new label. Two quick choices do the same. Reproduced on 25 December 2026 in Chrome on the shipped page; no person has reported it.
- **Smallest change:** an answer keeps the days it was asked for and is shown only under them, and an older read never replaces a newer one.
- **Left out on purpose:** the requests, the calculations in development-model.js, the choice of person, chart and day, and the other sections of the page.

### Summary of the change

In dashboard/console/development.js a pace answer keeps the number of days it was asked for. The page draws it only if that is the chosen number and says that it is reading otherwise. A running number moves with every choice and every newer answer, so an older read is dropped, also for the same days. A page that has been left is not drawn again. Tier 1.

### Decision-point inventory

None. Nothing is decided here; the page only shows figures.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

If two refreshes of the whole page overlap, the first answer for the pace stays until the next refresh, at most 30 seconds.

### 3. Level-of-abstraction fit

Simplest sound route: the page, because only it knows which choice is the newest.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The figures come from GitHub, not from a framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The links in the section "Shipping" need the name of the repository from the same answer. The page takes it from the last good answer, so the links stay while other days are read.

### 6. External surfaces

One new line while the figures are read. No new route and no new stored data.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Unchanged. The buttons keep their place.
2. **Zero raw internals as primary content?** Yes. One plain sentence.
3. **Destructive actions de-emphasized?** There are none.
4. **Plain language and phone width?** Yes. At 390 pixels the sentence fits in one row.

### 6c. Delight the user (Delight the User standard)

The chosen button is marked at once instead of after the answer. The pictures show the shipped page code with made-up figures, one merge a day, at 390 by 844 in Chrome on 25 December 2026. The preview answers only the pace, so the other sections say that they cannot tell. They do not show a live dashboard or a physical phone.

7 days chosen while a refresh for 14 days was on its way.

Before: upgrades/side-effects/shots/pace-window/before-390.png

![Before](shots/pace-window/before-390.png)

After: upgrades/side-effects/shots/pace-window/after-390.png

![After](shots/pace-window/after-390.png)

While the figures are read, after: upgrades/side-effects/shots/pace-window/after-reading-390.png

![After, reading](shots/pace-window/after-reading-390.png)

### 7. Multi-machine posture

No new state. The choice lives in the open page only, and every machine reads the same figures from GitHub, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Figures never stand under a number of days they were not read for. In Chrome on 25 December 2026, on the shipped page with made-up figures of one merge a day and answers given late, all four tried orders ended or passed through a wrong display: 14 merges under 7 days after a refresh, 7 merges under 30 days in two orders, and a failure in place of good figures. With the change none did.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. The change adds nothing that repeats and nothing that is sent by itself; the refresh of an open page every 30 seconds is unchanged.

### Evidence pointers

tests/unit/console-pace-window.test.ts (new). In Chrome on 25 December 2026, on the shipped page with made-up figures of one merge a day and answers given late, all four tried orders ended or passed through a wrong display: 14 merges under 7 days after a refresh, 7 merges under 30 days in two orders, and a failure in place of good figures. With the change none did.

### Seen before

- **Searched:** the page, its model, its tests, open changes and changes not yet landed in the same file.
- **Found:** the model writes the chosen number of days beside whatever figures it is given; the page did not check that they belong together.
- **Differs:** the shell already keeps two refreshes of its own from overlapping, but it does not know about a choice made meanwhile.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, three possible points, answered here; the code stays. An earlier completed run, before the count of failing cases was corrected from nine to eight, had one possible point, the first one here. A call that failed before it had judged anything is not counted.

- **No Unbounded Loops, the refresh every 30 seconds.** This is the console's existing timer for an open page; the change neither adds nor alters it. It has its own limits: it skips a turn while an earlier refresh is still running, while the page is not visible, while a sheet is open, and after the person has gone to another page, so at most one runs at a time and it ends with the visit. The change adds nothing that repeats. The sentence about it in this record now says so.
- **Judgment Within Floors, the 30 seconds and one refresh at a time.** Both belong to the console's existing timer. The change does not set, move or read them.
- **Live-User-Channel Proof Before Done, the refresh has no backoff.** The same existing timer; this change is about which answer is shown, not about how often the page asks.
- **Live-User-Channel Proof Before Done, made-up figures.** Right as a limit of the evidence: the pictures show the shipped page code with made-up figures, not a live dashboard, and the record says so. This change is not called done by this record. It gets one look at the real page after it is installed.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at the head of the repair and opened all three pictures.

**Verdict:** pass on the code and the pictures, by reading. An answer carries its own days and shows only under them; a choice moves the number at once, so an older choice, an older refresh and a late failure write nothing. A refresh that ends while a choice is open does not end the wait. Taking the repository's name from the answer itself is right, or the links would vanish while the days are read.

**Pictures:** Ladder Operations opened upgrades/side-effects/shots/pace-window/before-390.png, upgrades/side-effects/shots/pace-window/after-390.png and upgrades/side-effects/shots/pace-window/after-reading-390.png. Before, 14 merges stand under 7 days; after, 7 stand under 7; the third shows the line while the page is reading.

Tier 1. Runtime file: dashboard/console/development.js. Test file: tests/unit/console-pace-window.test.ts (new).

- **Harm removed.** The Development page reads itself again every 30 seconds. If a person chooses another number of days while such a read is on its way, its late answer replaces the new figures but keeps the new label. Two quick choices do the same. Reproduced on 25 December 2026 in Chrome on the shipped page; no person has reported it.
- **Smallest change.** An answer keeps the days it was asked for and is shown only under them, and an older read never replaces a newer one.
- **Left out on purpose.** The requests, the calculations in development-model.js, the choice of person, chart and day, and the other sections of the page.
- **Over-block and under-block.** None. All choices stay open while the page is reading.
- **Failure.** If the newest read fails, the page says so under the chosen days, as before. A late failure of an older read changes nothing.
- **Does the server wait?** The old figures are no longer shown while the new ones are read. The page says what it is reading instead.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No new state. The choice lives in the open page only, and every machine reads the same figures from GitHub, as before.
- **External surfaces.** One new line while the figures are read. No new route and no new stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the page, its model, its tests, open changes and changes not yet landed in the same file.
- **Found:** the model writes the chosen number of days beside whatever figures it is given; the page did not check that they belong together.
- **Differs:** the shell already keeps two refreshes of its own from overlapping, but it does not know about a choice made meanwhile.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, three possible points, answered here; the code stays. An earlier completed run, before the count of failing cases was corrected from nine to eight, had one possible point, the first one here. A call that failed before it had judged anything is not counted.

- **No Unbounded Loops, the refresh every 30 seconds.** This is the console's existing timer for an open page; the change neither adds nor alters it. It has its own limits: it skips a turn while an earlier refresh is still running, while the page is not visible, while a sheet is open, and after the person has gone to another page, so at most one runs at a time and it ends with the visit. The change adds nothing that repeats. The sentence about it in this record now says so.
- **Judgment Within Floors, the 30 seconds and one refresh at a time.** Both belong to the console's existing timer. The change does not set, move or read them.
- **Live-User-Channel Proof Before Done, the refresh has no backoff.** The same existing timer; this change is about which answer is shown, not about how often the page asks.
- **Live-User-Channel Proof Before Done, made-up figures.** Right as a limit of the evidence: the pictures show the shipped page code with made-up figures, not a live dashboard, and the record says so. This change is not called done by this record. It gets one look at the real page after it is installed.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The figures come from GitHub, not from a framework.

## Member: A memory lookup shows only what it was asked for

- **Harm:** "See it as" is there to check what other people may see of a memory. After a lookup as "me", choosing "people in this topic" leaves the private result on the page, as if the topic could see it. An older lookup that ends late also replaces the newer result, here and in the box "Look up an entry by its id" on the same page. Both reproduced on 25 December 2026 in Chrome on the shipped page. It is an error of display only: nobody else received anything, and no person has reported it.
- **Smallest change:** in both boxes a result belongs to one lookup; another id, kind or audience takes it away, and only the newest lookup may write.
- **Left out on purpose:** the requests, what the server allows each audience to see, the guess of what an id is, the taps from one result to the next, and the rest of the page.

### Summary of the change

In lookupBlock of dashboard/console/inside.js every lookup has a running number and keeps the audience it was asked for. Only the newest one may write its result. Typing another id or choosing another kind or audience empties the result and ends a lookup that is still running. The entry look-up in activityTechnical gets the same running number and is emptied by typing. Tier 1.

### Decision-point inventory

None. What each audience may see is decided by the server, as before.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

The page does not look up again by itself when the audience changes; the person presses "Look up", as before.

### 3. Level-of-abstraction fit

Simplest sound route: the page, because only it knows which lookup is the newest and what is chosen now.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The lookup reads the memory of this machine, not a framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A tap on a source fills in its id and kind and starts the next lookup itself; that lookup is then the newest one.

### 6. External surfaces

No new text. The space for the result is empty until the next lookup. No new route and no new stored data.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Yes. "Look up" is the last thing on screen after a choice was changed, and the next step.
2. **Zero raw internals as primary content?** Unchanged.
3. **Destructive actions de-emphasized?** There are none.
4. **Plain language and phone width?** Unchanged; no new text.

### 6c. Delight the user (Delight the User standard)

The page no longer gives a wrong answer to the question who can see something. The pictures show the shipped page code with made-up memories at 390 by 844 in Chrome on 25 December 2026. The preview answers only the lookup, so the other sections say that they cannot tell. They do not show a live dashboard or a physical phone.

Looked up as "me", then "people in this topic" chosen.

Before: upgrades/side-effects/shots/lookup-audience/before-390.png

![Before](shots/lookup-audience/before-390.png)

After: upgrades/side-effects/shots/lookup-audience/after-390.png

![After](shots/lookup-audience/after-390.png)

An older lookup ends after the newer one.

Before: upgrades/side-effects/shots/lookup-audience/before-late-answer-390.png

![Before, late answer](shots/lookup-audience/before-late-answer-390.png)

After: upgrades/side-effects/shots/lookup-audience/after-late-answer-390.png

![After, late answer](shots/lookup-audience/after-late-answer-390.png)

### 7. Multi-machine posture

No new state. The result lives in the open page only, and the lookup reads the memory of the machine that serves the page, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A result stands only beside the id, the kind and the audience it was asked for. In Chrome on 25 December 2026, on the shipped page with made-up memories and answers given late, a wrong result stood on the page in all five tried cases: an older lookup last, with a result and with a failure; the audience changed after and before the answer; and another id typed. With the change it stood there in none. In "Look up an entry by its id" the first entry replaced the second when it was answered last; with the change the second stays.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. Nothing repeats and nothing is sent by itself.

### Evidence pointers

tests/unit/console-lookup-order.test.ts (new). In Chrome on 25 December 2026, on the shipped page with made-up memories and answers given late, a wrong result stood on the page in all five tried cases: an older lookup last, with a result and with a failure; the audience changed after and before the answer; and another id typed. With the change it stood there in none. In "Look up an entry by its id" the first entry replaced the second when it was answered last; with the change the second stays.

### Seen before

- **Searched:** the page, its model, its tests, open changes and changes not yet landed in the same file.
- **Found:** the page read the chosen audience again after the answer had come, and kept no link between a lookup and its result.
- **Differs:** nothing else on this page handles an answer that comes late.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays. An earlier run judged the text before the second box was added.

- **Live-User-Channel Proof Before Done, made-up memories.** The proof uses the shipped page in a real browser and its own controls; only the server's answers are given by the preview, because the order in which two answers arrive has to be made on purpose, and a public record must not show anyone's real memories. This record does not call the change proven on a live dashboard or on a physical phone, and says so beside the pictures.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at the head of the repair and opened all four pictures.

**Verdict:** pass on the code and the pictures, by reading. Only the newest lookup writes; it reads the audience once and uses the same one for the question and the words; another id, kind or audience empties the result, also one still on its way. The entry look-up in the block beside it has its own running number: typing empties it, and a late answer or a late failure is dropped. The taps from a source to its memories set the fields by program, which raises no change event, so they do not empty themselves. It was an error of display; nobody received anything.

**Pictures:** Ladder Operations opened upgrades/side-effects/shots/lookup-audience/before-390.png, upgrades/side-effects/shots/lookup-audience/after-390.png, upgrades/side-effects/shots/lookup-audience/before-late-answer-390.png and upgrades/side-effects/shots/lookup-audience/after-late-answer-390.png. Before, a result looked up as "me" stands under "people in this topic", and the older source under the second memory; after, the space is empty until the next lookup, and the newer source stays.

Tier 1. Runtime file: dashboard/console/inside.js. Test file: tests/unit/console-lookup-order.test.ts (new).

- **Harm removed.** "See it as" is there to check what other people may see of a memory. After a lookup as "me", choosing "people in this topic" leaves the private result on the page, as if the topic could see it. An older lookup that ends late also replaces the newer result, here and in the box "Look up an entry by its id" on the same page. Both reproduced on 25 December 2026 in Chrome on the shipped page. It is an error of display only: nobody else received anything, and no person has reported it.
- **Smallest change.** In both boxes a result belongs to one lookup; another id, kind or audience takes it away, and only the newest lookup may write.
- **Left out on purpose.** The requests, what the server allows each audience to see, the guess of what an id is, the taps from one result to the next, and the rest of the page.
- **Over-block and under-block.** None. A person can change a choice at any time and look again.
- **Failure.** If the newest lookup fails, the page says so, as before. A late failure of an older one changes nothing.
- **Does the server wait?** None. Nothing waits longer than before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No new state. The result lives in the open page only, and the lookup reads the memory of the machine that serves the page, as before.
- **External surfaces.** No new text. The space for the result is empty until the next lookup. No new route and no new stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the page, its model, its tests, open changes and changes not yet landed in the same file.
- **Found:** the page read the chosen audience again after the answer had come, and kept no link between a lookup and its result.
- **Differs:** nothing else on this page handles an answer that comes late.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays. An earlier run judged the text before the second box was added.

- **Live-User-Channel Proof Before Done, made-up memories.** The proof uses the shipped page in a real browser and its own controls; only the server's answers are given by the preview, because the order in which two answers arrive has to be made on purpose, and a public record must not show anyone's real memories. This record does not call the change proven on a live dashboard or on a physical phone, and says so beside the pictures.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The lookup reads the memory of this machine, not a framework.

## Member: Older corrections show after a good retry

- **Harm:** when "Show older corrections" fails once and the person presses it again, the server answers well, but the page still says that it could not load them and shows none. On the last page the button is gone too. If more pages follow, those stay hidden as well. Only a new load of the console helps. Reproduced on 25 December 2026 in Chrome on the shipped page; no person has reported it.
- **Smallest change:** when the button is pressed, an earlier failed answer leaves the list, and the new answer takes its place.
- **Left out on purpose:** the pages that were read well, the requests, the words of a failure, the order and the count of the corrections, and learned-model.js.

### Summary of the change

In dashboard/console/learned.js the button "Show older corrections" drops failed answers from the list of loaded pages before it adds the new one. The model still stops at a failed page, which can now only be the newest. Tier 1.

### Decision-point inventory

None. The change decides nothing; it shows what the server answered.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

The page does not try again by itself after a failure; the person presses the button.

### 3. Level-of-abstraction fit

Simplest sound route: the page, because it alone keeps the list of loaded pages.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The list shows corrections stored on this machine, not a framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

When the page draws itself again for another reason, it uses the same list, so a failure stays visible until the next press.

### 6. External surfaces

No new text and no new control. The corrections appear and the note about the failure goes. No new route and no new stored data.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** The button for older corrections stays at the end of its list.
2. **Zero raw internals as primary content?** Yes. A failure is said in words.
3. **Destructive actions de-emphasized?** There are none.
4. **Plain language and phone width?** No new text; the pictures are at phone width.

### 6c. Delight the user (Delight the User standard)

A retry that works now looks like one. The pictures show the shipped page code with made-up corrections at 390 by 844 in Chrome on 25 December 2026. The preview answers only the corrections, so the other sections say that they cannot tell. They do not show a live dashboard or a physical phone.

A failure and then a good retry on the last page.

Before: upgrades/side-effects/shots/corrections-retry/before-last-page-390.png

![Before](shots/corrections-retry/before-last-page-390.png)

After: upgrades/side-effects/shots/corrections-retry/after-last-page-390.png

![After](shots/corrections-retry/after-last-page-390.png)

A failure and then two good presses.

Before: upgrades/side-effects/shots/corrections-retry/before-more-pages-390.png

![Before, more pages](shots/corrections-retry/before-more-pages-390.png)

After: upgrades/side-effects/shots/corrections-retry/after-more-pages-390.png

![After, more pages](shots/corrections-retry/after-more-pages-390.png)

### 7. Multi-machine posture

No new state. The loaded pages live in the open console only, and they come from the machine that serves the page.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A failed answer lasts until the next one, and hides nothing after it. In Chrome on 25 December 2026, on the shipped page with made-up corrections, a failure followed by a good retry showed none of the loaded corrections in all three tried orders: before the last page, before a page with another behind it, and after two failures. With the change they appear in all three, and the failure goes.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. Nothing repeats and nothing is sent by itself.

### Evidence pointers

tests/unit/console-corrections-retry.test.ts (new). In Chrome on 25 December 2026, on the shipped page with made-up corrections, a failure followed by a good retry showed none of the loaded corrections in all three tried orders: before the last page, before a page with another behind it, and after two failures. With the change they appear in all three, and the failure goes.

### Seen before

- **Searched:** the page, its model, its tests, open changes and changes not yet landed in the same file.
- **Found:** the model stops at the first page that failed, so that no gap is shown as a complete list. That is right and stays. The page kept the failed answer for good.
- **Differs:** nothing else handles a retry in this list.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Live-User-Channel Proof Before Done, made-up corrections.** The proof uses the shipped page in a real browser and presses its own button; only the server's answers are given by the preview, because a server failure followed by a good answer has to be made on purpose, and a public record must not show anyone's real corrections. This record does not call the change proven on a live dashboard or on a physical phone, and says so beside the pictures.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at the head of the repair and opened all four pictures.

**Verdict:** pass on the code and the pictures, by reading. A failed answer leaves the list when the next one is asked for; the pages read well stay; the place to go on from comes from the last good page, so the same page is asked for until it works and then the next one once. Only the button's handler changes.

**Pictures:** Ladder Operations opened upgrades/side-effects/shots/corrections-retry/before-last-page-390.png, upgrades/side-effects/shots/corrections-retry/after-last-page-390.png, upgrades/side-effects/shots/corrections-retry/before-more-pages-390.png and upgrades/side-effects/shots/corrections-retry/after-more-pages-390.png. Before, the note about the failure stays and the loaded corrections are missing; after, they stand in the list and the note is gone.

Tier 1. Runtime file: dashboard/console/learned.js. Test file: tests/unit/console-corrections-retry.test.ts (new).

- **Harm removed.** When "Show older corrections" fails once and the person presses it again, the server answers well, but the page still says that it could not load them and shows none. On the last page the button is gone too. If more pages follow, those stay hidden as well. Only a new load of the console helps. Reproduced on 25 December 2026 in Chrome on the shipped page; no person has reported it.
- **Smallest change.** When the button is pressed, an earlier failed answer leaves the list, and the new answer takes its place.
- **Left out on purpose.** The pages that were read well, the requests, the words of a failure, the order and the count of the corrections, and learned-model.js.
- **Over-block and under-block.** None. The person can press the button again at any time after a failure.
- **Failure.** A failure is said in the same words, and the button stays for another try. Corrections already loaded stay on the page.
- **Does the server wait?** None. Nothing waits longer than before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No new state. The loaded pages live in the open console only, and they come from the machine that serves the page.
- **External surfaces.** No new text and no new control. The corrections appear and the note about the failure goes. No new route and no new stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the page, its model, its tests, open changes and changes not yet landed in the same file.
- **Found:** the model stops at the first page that failed, so that no gap is shown as a complete list. That is right and stays. The page kept the failed answer for good.
- **Differs:** nothing else handles a retry in this list.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Live-User-Channel Proof Before Done, made-up corrections.** The proof uses the shipped page in a real browser and presses its own button; only the server's answers are given by the preview, because a server failure followed by a good answer has to be made on purpose, and a public record must not show anyone's real corrections. This record does not call the change proven on a live dashboard or on a physical phone, and says so beside the pictures.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The list shows corrections stored on this machine, not a framework.

## Member: A clock set back does not hold the first replies after a start

### Three questions

1. **Harm removed, and how often:** one full test run lost on 25 December 2026, 13:29. A real server start has the same gap: when macOS sets the clock back during the start wait, the first Telegram messages are held for as long as the step. No real message is known to have been held by it.
2. **Smallest change:** the start wait and the check behind it both read the clock that only moves forward. Two program files, one new case.
3. **Left out on purpose:** the permit's own quarter of a second and the rate window stay on the wall clock, because the permit's end time is handed to another process. Other places were not searched.

### What is known and what is inferred

- Known: the machine that ran the test had four clock steps between 07:00 and 13:40 on that day, three of them backwards, 64 to 88 ms.
- Known: a clock set forward was never a problem here; it ended the check early while the timer still waited.
- Inferred: the report of the failed run does not keep the word for why the reply was held. The step lies inside the failing case by the machine's own time log, and the same step reproduces the refusal.

### What changes

- `src/messaging/telegram-origin/OriginEgressCapacity.ts`: the quiet interval of a new owner is measured with performance.now().
- `src/messaging/telegram-origin/TelegramOriginRuntime.ts`: the wait before the runtime counts as ready uses the same clock, rounded up and one millisecond longer, because a timer may end a little early.
- `tests/unit/telegram-origin/egress-capacity.test.ts`: one new case: the wall clock is set back an hour while the interval runs, and the first permit still comes on time.

### 1. Over-block

None expected: the interval has the same length of 1.25 seconds as before.

### 2. Under-block

A clock step at another place of the sending path, for example inside the quarter of a second of a permit, is not covered; there the program already takes one fresh permit.

### 3. Level-of-abstraction fit

At the two places that hold the interval. The time a test passes in by itself still drives both.

### 4. Signal vs authority compliance

No new power. The interval keeps its length, and every other check before a send stays.

### 4b. Judgment-point check

No judgment by the program: a length of time has passed or it has not. The 1.25 seconds are not new: the one-second rate window plus the quarter of a second of a permit.

### 5. Interactions

The interval keeps a new owner from overlapping permits of the old one. It is the one-second rate window plus the quarter of a second for which an old permit can still be used, now measured in time that really passed.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

A person who writes right after a restart gets the answer at once, also when the computer has just corrected its clock.

### Self-action
none: nothing starts by itself; an existing wait ends when it should.

### Simplest robust route
simplestRobustRoute: Required outcome: a correction of the clock does not hold a message after a start. A longer wait was left out: it only moves the point where a step is too large. Asking again in the test was left out: it would hide the same gap in the program. Failure prevented: a held first reply. Guard: the new case, which fails on the old code.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine measures its own start wait, because the wait belongs to the process that has just started there.

### Team posture
Who may see: nothing new is shown. Who may act: who may send, and to which conversation, is decided by the same checks as before.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the history of both files, the kept records of all test runs since 30 November, the tests that name these parts
- **Found:** the interval has been there since the sending path was built; no earlier repair of this
- **Differs:** an earlier change of the same day let one test tolerate a clock step in its own data; this one repairs the program.

### Constitution check

Constitution check, one run on this text, 25 December 2026 13:35: completed, 112 standards, one remark. Rule 57 (Judgment Within Floors): the fixed 1.25 seconds are not shown to be necessary. Answer: the length is older than this change and is not touched by it. It is the one-second window of the rate limit plus the quarter of a second for which an old permit can still be used, so a new owner cannot exceed the limit together with the old one. After the run the paper was made exact on this point; the change is the same.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), verdict PASS on the code, 25 December 2026. The one point of the reading, a timer that may end a millisecond early, is taken in.
