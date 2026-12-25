# Side-Effects Review — Group: two pages are open about their long lists

**Version / slug:** `group-two-pages-open-about-long-lists`

**Change class:** correction — corrects: observed: on 25 December 2026 the sheet of a machine listed five sessions while that machine had more, and nothing on the page said so; on 25 December 2026 the server stood still twice, for 2.9 and 2.4 seconds, while it answered the list of idle conversations; the Costs page asks for that list each time it is drawn, every 30 seconds, although the list is folded; that a page caused those two is not proven — surface: the detail sheet of a machine on the Machines page and the section "Your conversations" on the Costs page

1. **Harm, one per member:** (1) The sheet of a machine lists at most five sessions under "What’s using it" and did not say that there are more. On 25 December 2026 this was so on a real machine. (2) An open Costs page asked the server every 30 seconds for the long list of idle conversations, although the list is folded and nobody sees it. On 25 December 2026 the server stood still twice while it wrote this answer, for 2.9 and 2.4 seconds. That a page caused those two is not proven; that the page asked each time is.
2. **Smallest change:** (1) If the list is shorter than the total the server names, one last row says so: "Showing 5 of 12 sessions". (2) The page no longer asks for the list by itself. Opening it asks once; while it stays open the page keeps the answer and says when it was read, and closing drops it.
3. **Left out:** (1) the processor and memory figures, full lists, the states for a machine that does not answer, how many sessions the server sends, and the routes. (2) the older token page, the model of the page, the server route and the database. A look at the installed dashboard stays owed.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One more row in one list, only when sessions are left out | group-two-pages-open-about-long-lists.md | upgrades/side-effects/two-pages-open-about-long-lists.eli16.md |
| One request for each opening, none with the page or its refresh | group-two-pages-open-about-long-lists.md | upgrades/side-effects/two-pages-open-about-long-lists.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** If the server names no total, the page still says nothing. An open idle list can be older than the rest of the page; the line with the time says so.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If the token summary cannot be read at a refresh, its message replaces the whole section, as before, and the idle list is closed afterwards.
6. **External surfaces:** one row on the Machines page; the folded list "Idle for 30 min or more" on the Costs page.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

Both changes are lists on dashboard pages. They treat sessions of claude-code, codex-cli and gemini-cli as before.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The list of sessions: without the repair 29 of 31 cases of the test file pass and exactly the two planned ones fail; with it all 125 cases of the 5 named files pass (99 unit, 5 integration, 21 end to end), none skipped.
- The idle list: without the change 1 of 10 cases of the test file passes and exactly the nine planned ones fail; with it all 365 cases of the 7 named files pass (339 unit, 5 integration, 21 end to end), none skipped.

## 6b. Operator-surface quality

One more line in one list, a line with the time in another, and a Retry button after a failure. No control is moved.

## 6c. Delight the user

A shortened list says how many there are, and a list that was read some time ago says when. The pictures show both pages with made-up entries at 390 by 844 pixels.

Before: upgrades/side-effects/shots/partial-session-list/before-390.png
After: upgrades/side-effects/shots/partial-session-list/after-390.png

Before: upgrades/side-effects/shots/the-costs-page-reads-the-idle-list-when-opened/before-390.png
After: upgrades/side-effects/shots/the-costs-page-reads-the-idle-list-when-opened/after-390.png

Before: upgrades/side-effects/shots/the-costs-page-reads-the-idle-list-when-opened/before-open-390.png
After: upgrades/side-effects/shots/the-costs-page-reads-the-idle-list-when-opened/after-open-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or timer. One request at every refresh is removed; Retry asks once, when a person presses it.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, two runs, both completed; every point is answered in the member's record: one for the list of sessions, one for the idle list.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built neither change):** upgrades/side-effects/shots/partial-session-list/before-390.png shows five sessions and no word about more, upgrades/side-effects/shots/partial-session-list/after-390.png names both numbers in a last line; upgrades/side-effects/shots/the-costs-page-reads-the-idle-list-when-opened/before-390.png shows a number beside the folded idle list, upgrades/side-effects/shots/the-costs-page-reads-the-idle-list-when-opened/after-390.png shows none, because the page has not asked; upgrades/side-effects/shots/the-costs-page-reads-the-idle-list-when-opened/before-open-390.png and upgrades/side-effects/shots/the-costs-page-reads-the-idle-list-when-opened/after-open-390.png show the same rows, now with the time they were read.

## Member: A shortened list of sessions says how many there are

- **Harm:** the sheet of a machine lists at most five sessions under "What’s using it" and does not say that there are more. On 25 December 2026 this was so on a real machine.
- **Smallest change:** if the list is shorter than the total the server names, one last row says so: "Showing 5 of 12 sessions".
- **Left out on purpose:** the processor and memory figures, full lists, the states for a machine that does not answer, how many sessions the server sends, and the routes.

### Summary of the change

poolUsageOf in dashboard/console/machines-model.js adds one last row "Showing N of M sessions" if the total is a number larger than the count of listed sessions. N is the length of the list, M is sessionsShownOf, or the full length where the page itself cuts the list of an older server. Tier 1.

### Decision-point inventory

None.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

The other sessions are not listed. The Sessions page shows them all. The last row carries the same dot as a session, because the row builder of the page has no form without one.

### 3. Level-of-abstraction fit

Simplest sound route: the model of the page, because it builds the rows and knows both numbers.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The list holds sessions of every framework in the same way.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The server keeps deciding how many sessions it sends. If it sends more one day, the line follows or disappears by itself.

### 6. External surfaces

One new row at the end of a shortened list on the Machines page. No request, route or stored data.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Unchanged. The sheet keeps its order.
2. **Zero raw internals as primary content?** Yes. One plain line with two numbers.
3. **Destructive actions de-emphasized?** Not concerned. The sheet has no such action.
4. **Plain language and phone width?** Yes. At 390 pixels the line fits in one row and nothing runs over the edge.

### 6c. Delight the user (Delight the User standard)

The person sees at once that the list is only a part, and how large the whole is. The pictures show the shipped page code with a made-up machine at 390 by 844 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone.

Before: upgrades/side-effects/shots/partial-session-list/before-390.png

![Before](shots/partial-session-list/before-390.png)

After: upgrades/side-effects/shots/partial-session-list/after-390.png

![After](shots/partial-session-list/after-390.png)

### 7. Multi-machine posture

Every machine has its own sheet with its own list and its own total. The two numbers always come from the same machine.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A shortened list says that it is shortened. On the real answer of 25 December 2026 one machine sent five sessions and a larger total; others sent none and the total 0.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change only reads. Nothing repeats by itself.

### Evidence pointers

tests/unit/console-machines.test.ts. On the real answer of 25 December 2026 one machine sent five sessions and a larger total; others sent none and the total 0.

### Seen before

- **Searched:** the Machines page and its model, the route that builds the answer, open changes and changes not yet landed in the same file.
- **Found:** the server already sends the total next to the list, in the field sessionsShownOf. The page did not read it.
- **Differs:** nothing else on this page shows that number.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Judgment within floors.** The limit of five sessions is not set by this change. The server sends the five busiest sessions of each machine, and the page cuts the answer of an older server at the same number; both were so before and stay so. This change removes the harm of that limit: the page no longer hides that there are more. The Sessions page lists them all.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change. It read the code on 25 December 2026 and opened both pictures, upgrades/side-effects/shots/partial-session-list/before-390.png and upgrades/side-effects/shots/partial-session-list/after-390.png.

**Verdict:** CODE PASS. The total is the server's own number, counted without the row of the server; a missing total adds nothing.

**Its small point, no condition:** the last row carries the same dot as a session. The row builder has no form without a dot, so it stays; it is named in this record.

**Second reader:** Increasing Throughput, which did not write the change either: it holds.

Tier 1. Runtime file: dashboard/console/machines-model.js. Test file: tests/unit/console-machines.test.ts.

- **Harm removed.** The sheet of a machine lists at most five sessions under "What’s using it" and does not say that there are more. On 25 December 2026 this was so on a real machine.
- **Smallest change.** If the list is shorter than the total the server names, one last row says so: "Showing 5 of 12 sessions".
- **Left out on purpose.** The processor and memory figures, full lists, the states for a machine that does not answer, how many sessions the server sends, and the routes.
- **Over-block and under-block.** None. Nothing is refused.
- **Failure.** Without a usable total the page says nothing about it, as before.
- **Does the server wait?** No. The number is already in the answer.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine has its own sheet with its own list and its own total. The two numbers always come from the same machine.
- **External surfaces.** One new row at the end of a shortened list on the Machines page. No request, route or stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the Machines page and its model, the route that builds the answer, open changes and changes not yet landed in the same file.
- **Found:** the server already sends the total next to the list, in the field sessionsShownOf. The page did not read it.
- **Differs:** nothing else on this page shows that number.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Judgment within floors.** The limit of five sessions is not set by this change. The server sends the five busiest sessions of each machine, and the page cuts the answer of an older server at the same number; both were so before and stay so. This change removes the harm of that limit: the page no longer hides that there are more. The Sessions page lists them all.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The list holds sessions of every framework in the same way.

## Member: The Costs page reads its idle list only when it is opened

- **Harm:** an open Costs page asks the server every 30 seconds for the list of idle conversations, which nobody sees, because it is folded. This answer is long, about 4.4 MB in the measured case, and on 25 December 2026 the server stood still twice while it wrote it, for 2.9 and 2.4 seconds. During such a pause nothing else is answered. It is not proven that a dashboard page caused those two; that the page asks each time is.
- **Smallest change:** the page no longer asks for the list by itself. Opening it asks once. While it stays open the page keeps the answer and says when it was read; closing drops it.
- **Left out on purpose:** the older token page, the model of the page, the server route and the database. The answer is as long as before; it is only asked for when somebody wants it.

### Summary of the change

renderCosts in costs.js no longer reads /tokens/orphans; idleSection reads it on opening and keeps the answer with its place on the page. Tier 1, the lightest of the review levels: one page, undone by a revert.

### Decision-point inventory

None. The page only decides when it asks.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

An open list can be older than the rest of the page; the line with the time says so.

### 3. Level-of-abstraction fit

Simplest sound route: the one page that asks for the list without being asked.

### Framework generality

The idle list counts Claude conversations, as before. No difference in how claude-code, codex-cli and gemini-cli sessions are handled.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The refresh of the page, the window buttons and the other lists work as before. If the token summary cannot be read at a refresh, the whole section is replaced by its message, as before, and the list is closed afterwards.

### 6. External surfaces

The Costs page of the dashboard, the folded list "Idle for 30 min or more". No route, request format or stored data changes. Who may see it does not change: everybody who may already open this dashboard.

### 6b. Operator-surface quality

No control is moved. The primary action of the page stays the same. The folded list keeps its place and its words and opens as before; a Retry button appears only after a failure. No raw values or ids are added, and nothing destructive is offered. At 390 pixels nothing runs off the side.

### 6c. Delight the user

The page says how old the open list is, and it does not change under the reader's eyes.

1. Clear visual hierarchy: unchanged; the time stands above the rows in the quiet style of other times.
2. One obvious next action: open the list, or Retry after a failure.
3. Calm spacing and type: the rows keep their shared look and margins.
4. No internal ids or raw formatting: the time is written as on a clock.
5. Polish matched across surfaces: one page serves phone and computer.

The pictures show the page code of both versions with made-up conversations, at 390 by 844 and 1280 by 728 in Chrome on 25 December 2026. The sections that say they are not tracked or not readable come from the stand-in for the server and are the same in both versions. They do not show a live dashboard or a physical phone.

The page just opened, the list folded: a number before, none after, because the page has not asked for the list.

Phone

- Before: upgrades/side-effects/shots/the-costs-page-reads-the-idle-list-when-opened/before-390.png

![Before: Phone](shots/the-costs-page-reads-the-idle-list-when-opened/before-390.png)

- After: upgrades/side-effects/shots/the-costs-page-reads-the-idle-list-when-opened/after-390.png

![After: Phone](shots/the-costs-page-reads-the-idle-list-when-opened/after-390.png)

Computer

- Before: upgrades/side-effects/shots/the-costs-page-reads-the-idle-list-when-opened/before-1280.png

![Before: Computer](shots/the-costs-page-reads-the-idle-list-when-opened/before-1280.png)

- After: upgrades/side-effects/shots/the-costs-page-reads-the-idle-list-when-opened/after-1280.png

![After: Computer](shots/the-costs-page-reads-the-idle-list-when-opened/after-1280.png)

The list opened: the same rows, now with the time they were read.

Phone

- Before: upgrades/side-effects/shots/the-costs-page-reads-the-idle-list-when-opened/before-open-390.png

![Before: Phone](shots/the-costs-page-reads-the-idle-list-when-opened/before-open-390.png)

- After: upgrades/side-effects/shots/the-costs-page-reads-the-idle-list-when-opened/after-open-390.png

![After: Phone](shots/the-costs-page-reads-the-idle-list-when-opened/after-open-390.png)

Computer

- Before: upgrades/side-effects/shots/the-costs-page-reads-the-idle-list-when-opened/before-open-1280.png

![Before: Computer](shots/the-costs-page-reads-the-idle-list-when-opened/before-open-1280.png)

- After: upgrades/side-effects/shots/the-costs-page-reads-the-idle-list-when-opened/after-open-1280.png

![After: Computer](shots/the-costs-page-reads-the-idle-list-when-opened/after-open-1280.png)

### 7. Multi-machine posture

No state on the server. The kept answer lives in the open page only and is gone when the page is left, closed or signed out.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The long list is read when somebody wants it. The shipped page of both versions in Chrome on 25 December 2026, moved by real clicks, its refresh by the clock of the browser, made-up data, requests counted. Before: one request when the page opened and one more at each refresh, with the list closed or open. After: none until the list is opened, then one for each opening, none at a refresh.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One request for each opening and each Retry. No loop and no timer is added; one request at every refresh is removed.

### Evidence pointers

tests/unit/console-costs-idle.test.ts. The shipped page of both versions in Chrome on 25 December 2026, moved by real clicks, its refresh by the clock of the browser, made-up data, requests counted. Before: one request when the page opened and one more at each refresh, with the list closed or open. After: none until the list is opened, then one for each opening, none at a refresh.

### Seen before

- **Searched:** the page, its model, the shared list and refresh code, all callers of the route, the tests, open pull requests and waiting changes.
- **Found:** the shared refresh opens every list again that was open, by a click. Loading at each opening alone would therefore still ask every 30 seconds.
- **Differs:** the answer is kept with the list on the page, so a refresh draws it again without asking. No second list or timer is added; the rows, "Show more" and the names come from the shared code.

### Constitution check

One completed run, 112 standards, one possible point, right and answered here; the code stays.

- **Is the change proven on the real surface?** Two proofs, each with its limit. With made-up data Chrome ran the shipped page of both versions through opening, refreshing, closing, failure, leaving and signing out, and every request was counted. With the real data of a running server, read only, Chrome opened the page of both versions: the old page asked for the idle list at once, the new one did not, also not when it drew itself again. The request itself was held back there, because this very answer can hold up the server. What is not proven is therefore the opened list on the installed dashboard. A look at it after the installation stays owed, and the record does not claim it.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of 05671e9b on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. The state is taken over after all reads and in the same step in which the page is swapped, so no answer falls between two drawings.
2. The fold is drawn from the state itself, so the shared refresh does not click it open again.
3. A late answer to a closed or replaced opening is dropped by its own mark.
4. The number beside the closed list is gone until it is opened. That is the price, and it is right.

**Pictures reviewed (Ladder Operations):** before-390.png, after-390.png, before-1280.png and after-1280.png for the closed list; before-open-390.png, after-open-390.png, before-open-1280.png and after-open-1280.png for the open list. All eight were opened by the reviewer. Closed, only the number beside the title is gone; open, only the line with the time is new.

Tier 1. Runtime file: dashboard/console/costs.js. Test file: tests/unit/console-costs-idle.test.ts.

- **Harm removed.** An open Costs page asks the server every 30 seconds for the list of idle conversations, which nobody sees, because it is folded. This answer is long, about 4.4 MB in the measured case, and on 25 December 2026 the server stood still twice while it wrote it, for 2.9 and 2.4 seconds. During such a pause nothing else is answered. It is not proven that a dashboard page caused those two; that the page asks each time is.
- **Smallest change.** The page no longer asks for the list by itself. Opening it asks once. While it stays open the page keeps the answer and says when it was read; closing drops it.
- **Left out on purpose.** The older token page, the model of the page, the server route and the database. The answer is as long as before; it is only asked for when somebody wants it.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: opening the list still costs the long answer once.
- **Failure.** If the reading fails, the list says so and offers Retry; the rest of the page is not touched. The shared reader of the dashboard tries a server error once more by itself, as for every page.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state on the server. The kept answer lives in the open page only and is gone when the page is left, closed or signed out.
- **External surfaces.** The Costs page of the dashboard, the folded list "Idle for 30 min or more". No route, request format or stored data changes. Who may see it does not change: everybody who may already open this dashboard.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the page, its model, the shared list and refresh code, all callers of the route, the tests, open pull requests and waiting changes.
- **Found:** the shared refresh opens every list again that was open, by a click. Loading at each opening alone would therefore still ask every 30 seconds.
- **Differs:** the answer is kept with the list on the page, so a refresh draws it again without asking. No second list or timer is added; the rows, "Show more" and the names come from the shared code.

### Constitution check

One completed run, 112 standards, one possible point, right and answered here; the code stays.

- **Is the change proven on the real surface?** Two proofs, each with its limit. With made-up data Chrome ran the shipped page of both versions through opening, refreshing, closing, failure, leaving and signing out, and every request was counted. With the real data of a running server, read only, Chrome opened the page of both versions: the old page asked for the idle list at once, the new one did not, also not when it drew itself again. The request itself was held back there, because this very answer can hold up the server. What is not proven is therefore the opened list on the installed dashboard. A look at it after the installation stays owed, and the record does not claim it.

### Framework generality

The idle list counts Claude conversations, as before. No difference in how claude-code, codex-cli and gemini-cli sessions are handled.
