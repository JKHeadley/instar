# Side-Effects Review — Group: sooner to the code to scan, chats that do not wait, and a record of handed-over work

**Version / slug:** `group-code-first-chats-and-handed-over-work`

**Change class:** capability — ladder: not applicable: it reads records that the agent already keeps, shortens two waits and switches nothing on

1. **Harm, one per member:** (1) A person who opens the dashboard on a new computer waits for more than a hundred files of the whole dashboard, although none of them is needed for the code to scan. Measured on 27 December 2026 on a line of 1.6 Mbit: 7.48 seconds to the usable code. (2) An agent that hands work to another conversation names a date. Until now nothing showed how earlier dates had turned out, so the next date was a guess again. (3) When one machine answered late, every opening of a chat stood still for two seconds, although its last messages were already there. The late answer then counted as in time, so the next opening waited again.
2. **Smallest change:** (1) The start page first decides whether this computer has a sign-in. Without one it goes to the page with the code at once and does not load the dashboard for it. LIVE: on with the installation. (2) One calculation over the orders of the last seven days joins the summary that exists, and one closed line, “Handed-over work”, shows it among the internal cards. LIVE: on with the installation. (3) The newest page of a chat waits half a second, like the lists of chats. A late answer is taken in but no longer counts as in time. LIVE: on with the installation.
3. **Left out:** (1) The time a signed-in browser needs stays as it is, and the files of the dashboard are still loaded fresh each time. (2) How an order is given, moved, closed or taken back, the reminders, and which conversation may do what. (3) Scrolling back still waits for every machine; what is kept and for how long stays the same.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The code to scan comes first | group-code-first-chats-and-handed-over-work.md | upgrades/side-effects/code-first-chats-and-handed-over-work.eli16.md |
| How handed-over work was delivered | group-code-first-chats-and-handed-over-work.md | upgrades/side-effects/code-first-chats-and-handed-over-work.eli16.md |
| A chat opens without waiting two seconds for a late machine | group-code-first-chats-and-handed-over-work.md | upgrades/side-effects/code-first-chats-and-handed-over-work.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** two shorten a wait of the person who opens the dashboard or a chat, and one shows on the Work board how handed-over work was delivered, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the start page a revert does. For the line a revert does. For the opening of a chat a revert does.

## Side-effects questions

1. **Over-block:** Orders with unusable dates are left out and counted in the open. A message that lies only on a machine that needs more than half a second comes with the next read.
2. **Under-block:** A computer with a saved sign-in that is no longer valid still loads the dashboard first. An order that was closed as delivered too early counts as delivered; the page says that the records do not prove more. The first two reads of a chat that was never open still wait the full two seconds.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The start page sends no sign-in, asks no phone and uses up no ticket. The summary of the orders needs the same sign-in as before. Who may read a chat is decided before any machine is asked, as before. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. At every doubt, a refused address, an unreadable answer or a decision that takes longer than three seconds, the dashboard opens as before. The digest for the one who gave the orders uses the same rule for dates out of letters, with the same result as before. If the asking machine itself stands still for two seconds, every other machine counts as late once; one answer in time repairs that.
6. **External surfaces:** On a computer without a sign-in the page with the code comes sooner; its words stay the same; The summary of the orders gets one field with counts and times, an order in the list gets its first date, and the Work board gets one closed line; A machine that has not answered yet is named as still answering and no longer as asleep.
7. **Multi-machine posture:** The page decides in the browser; every machine that serves the dashboard serves the same page. The summary joins the orders of all linked machines; if one cannot be read, the page says so first. Only the machine that is asked for the chat changes how long it waits.
8. **Rollback cost:** revert the commit, or one member's files. The old order of loading comes back; nothing is stored. The line disappears; no stored record changes. Opening a chat waits two seconds for a late machine again.

## Framework generality

The start page is the same for every framework. The summary of the orders is the same for every framework. The opening of a chat is the same for every engine.

## Self-action

unbounded-self-action: no job is added; the start page waits once, at most three seconds, and then opens the dashboard.

## Tests

- The code first: without the change but with the new tests, joined with main, 14 of 21 cases of the test file pass and exactly the seven planned ones fail. With it, on 27 December 2026, all 19,855 cases of the 202 named files pass (19,532 unit, 248 integration, 75 end to end); 8 more are switched off in main itself.
- Handed-over work, joined with main, on 27 December 2026: without the change but with the new tests 66 of 72 cases of the four test files pass and exactly the six planned ones fail. With it all 19,520 cases of the 164 named files pass (19,254 unit, 220 integration, 46 end to end); 3 more are switched off in main itself.
- The opening of a chat, joined with main, on 27 December 2026: without the repair but with the new tests 19 of 21 cases of the two test files pass and exactly two fail. With it all 2537 cases of the 171 named files pass over four runs, none skipped. One line of a new case was corrected after the first two runs; the program was not.

## 6b. Operator-surface quality

The page with the code looks as before and comes sooner. The new line is closed and has the same heading, arrow and gaps as its neighbours. No new words for the opening of a chat.

## 6c. Delight the user

Whoever opens the dashboard on a new computer can scan at once, and a chat opens although one computer is slow.

The pictures come from a real browser with invented content.

The same moment on a slow line, two and a half seconds after opening. Computer:

Before: upgrades/side-effects/shots/scan-code-first/before-open-1280.png
After: upgrades/side-effects/shots/scan-code-first/after-open-1280.png

The same moment on a slow line, two and a half seconds after opening. Narrow window:

Before: upgrades/side-effects/shots/scan-code-first/before-open-390.png
After: upgrades/side-effects/shots/scan-code-first/after-open-390.png

Handed-over work, closed. Phone:

Before: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-closed-390.png
After: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-closed-390.png

Handed-over work, closed. Computer:

Before: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-closed-1280.png
After: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-closed-1280.png

Handed-over work, opened. Phone:

Before: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-open-390.png
After: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-open-390.png

Handed-over work, opened. Computer:

Before: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-open-1280.png
After: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-open-1280.png

Handed-over work, opened, one machine could not be read. Phone:

Before: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-partial-390.png
After: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-partial-390.png

Handed-over work, opened, one machine could not be read. Computer:

Before: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-partial-1280.png
After: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-partial-1280.png

Handed-over work, scrolled to its last lines. Phone:

Before: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-end-390.png
After: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-end-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop or retry is added; the start page has one timer that opens the dashboard after three seconds if the decision is still open. The start page waits at most three seconds, once, for its decision. The line reads the summary only when it is opened. The opening of a chat asks nothing more often than before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The page with the code existed, but the whole dashboard was loaded before it. The summary of the orders only counted open and closed ones. The lists of chats already waited half a second; only the page of a chat kept the long wait.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the start page; one run for the line on the Work board; one run for the opening of a chat), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, 113 standards, one possible point, answered in the record of the change, One completed run, 113 standards, three possible points, all answered in the record of the change, One completed run on 27 December 2026, three possible points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/scan-code-first/before-open-1280.png, upgrades/side-effects/shots/scan-code-first/after-open-1280.png, upgrades/side-effects/shots/scan-code-first/before-open-390.png, upgrades/side-effects/shots/scan-code-first/after-open-390.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-closed-390.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-closed-390.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-open-390.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-open-390.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-partial-390.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-partial-390.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-closed-1280.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-closed-1280.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-open-1280.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-open-1280.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-partial-1280.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-partial-1280.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-end-390.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-end-390.png. Start page before: only “Opening your dashboard…” on a dark page. After, at the same moment: “Open the dashboard with your phone” with the code to scan, the check code, “Waiting for your phone…” and “Use your PIN instead”. Nothing is cut off or overlaps at either width. Work board before: Waiting on others, Done, Archived. After: the closed line “Handed-over work” between Done and Archived; opened, “1 of 4 orders originally due in the last seven days had a recorded delivery” with what the records do not prove, then the times; with a machine that could not be read, “Partial results. Some machines could not be read.” stands first in yellow. All orders are invented. Nothing is cut off or overlaps at either width.

## Member: The code to scan comes before the whole dashboard is loaded

- **Harm:** a person who opens the dashboard on a new computer waits for more than a hundred files of the whole dashboard, although none of them is needed for the code to scan. Measured on 27 December 2026 through the public address, on a line of 1.6 Mbit with 150 ms: 5.79 seconds to the first text, 7.48 seconds to the usable code.
- **Smallest change:** a few lines in the start page and one function beside the linking code that exists. No new address, no new file, no change of the server.
- **Left out on purpose:** the time a signed-in browser needs stays as it is. Files of the dashboard are still loaded fresh each time, because an old copy after an update would break the page.

### Summary of the change

index.html looks for a saved sign-in. With one it starts the dashboard at once. Without one it asks goToCodeFirst in linked-dashboard.js, for three seconds at most. That function asks the two public questions the sign-in page asks anyway, reads the store of keys, looks at everything once more and then goes to the page with the code.

### Decision-point inventory

Straight to the code, or the dashboard as before. Every doubt is decided for the dashboard.

### 1. Over-block

A browser that holds an old link or a note of this tab loads the whole dashboard first, although it may end at the code as well. That is as slow as before and never wrong.

### 2. Under-block

Whoever clears the memory of the browser is treated like a new computer and gets the code. That is what the dashboard did before too, only later.

### 3. Level-of-abstraction fit

Simplest sound route: in the start page, before anything is loaded; the rule itself stands beside the rules of the sign-in page and uses the same functions.

### Framework generality

A computer that nobody is signed in on opens the dashboard and gets a code to scan with the phone. For that page only a few files are needed.

### 4. Signal and authority

None. A visitor without a sign-in sees what they saw before, only sooner. No sign-in is sent, no phone is asked and no ticket is used up. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The way back to the page that was opened is made by the function that exists, which leaves sign-ins out of the address. Reading the store of keys now tells an empty store from an unreadable one; the callers from before still get an empty list for both.

### 6. External surfaces

The first screen of the dashboard on a computer that is not signed in.

### 6b. Operator-surface quality

The first screen has one task: let the owner in. For a computer that is not linked that means the code to scan, with the PIN one tap away. No number of a record and no name of a setting is on it. Agent proposes, operator approves: the page opens nothing by itself, the owner confirms on the phone as before.

### 6c. Delight the user

The wait is what changes. The pictures come from a real browser on a slowed line, with an invented agent and address, each two and a half seconds after opening.

1. Clear visual hierarchy: the code leads, the steps stand beside it, as before.
2. One obvious next action: scan the code.
3. Calm spacing and type: no part of the page moves.
4. No internal ids or raw formatting: the page is the one that exists.
5. In a narrow window the code comes first and the steps follow.

The same moment on a slow line, two and a half seconds after opening the dashboard: before, “Opening your dashboard…” still stands; after, the code is there

- Before: upgrades/side-effects/shots/scan-code-first/before-open-1280.png

![Before: The same moment on a slow line, two and a half seconds after opening the dashboard: before, “Opening your dashboard…” still stands; after, the code is there](shots/scan-code-first/before-open-1280.png)

- After: upgrades/side-effects/shots/scan-code-first/after-open-1280.png

![After: The same moment on a slow line, two and a half seconds after opening the dashboard: before, “Opening your dashboard…” still stands; after, the code is there](shots/scan-code-first/after-open-1280.png)

The same moment in a narrow window

- Before: upgrades/side-effects/shots/scan-code-first/before-open-390.png

![Before: The same moment in a narrow window](shots/scan-code-first/before-open-390.png)

- After: upgrades/side-effects/shots/scan-code-first/after-open-390.png

![After: The same moment in a narrow window](shots/scan-code-first/after-open-390.png)

### 7. Multi-machine posture

The page decides in the browser. Every machine that serves the dashboard serves the same page, and each answers the two public questions for itself.

### 8. Rollback cost

Reverting the commit brings back the old order. Nothing is stored that has to be repaired.

### Conclusion

What the person needs first is loaded first. To be looked at after the installation: the same measurement through the public address, with the same speed of the line. The aim is a usable code in under five seconds.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The waiting line of the change before this one stays and is seen for a shorter time.

### Evidence pointers

tests/unit/linked-dashboard-page.test.ts. To be looked at after the installation: the same measurement through the public address, with the same speed of the line. The aim is a usable code in under five seconds.

### Seen before

- **A computer without a sign-in** gets the code to scan at once. In a trial with a real browser and a server of its own, on a line of 1.6 Mbit with 150 ms, the code was usable after 2.1 seconds instead of 6.9.
- **What is loaded for it:** three script files instead of 107, and no style file of the dashboard.
- **A browser with a saved sign-in** starts the dashboard in the same moment as before, without a question first.
- **At every doubt the dashboard opens as before:** a sign-in, a ticket of the phone or a link is there; the tab was at the code already; it is a phone or a preview; the address would refuse the PIN; an answer or the store of keys cannot be read.
- **Three seconds at most:** if the decision takes longer, the dashboard opens as before, and a late answer cannot lead away from it.
- **“Use your PIN instead”** stays chosen in this tab, also after a reload.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named one point; it is answered here.

- **Judgment Within Floors, the limit of three seconds.** The limit is no judgment about a person or a message; it only says when the old, complete way is taken. On the slow line of the measurement the decision was made after about half a second, so three seconds leave room for a line several times slower. Whoever is over the limit gets exactly what they had before this change, and still reaches the code from there. A longer or adaptive wait would delay the PIN box and the chats saved on this computer when the server does not answer at all.

### Second-pass review

**Reviewer:** echo-identity-and-security-levels and echo-ladder-operations, not the author
**Verdict:** CODE PASS on 27 December 2026, read on 455a0e523e7d5ff7169e52ce989ddc49a61f6dba by both

- The first plan had a file of its own for the decision. It was left out: a few lines in the start page do the same, so a signed-in browser waits for nothing.
- Asked for before the code and built in: an unreadable store of keys is told from an empty one, one time limit for everything, one more look at the sign-in, the ticket and the choice of the PIN right before the page moves.
- **Pictures reviewed (echo-instar-dashboard-makeover):** before-open-1280.png, before-open-390.png, after-open-1280.png, after-open-390.png; opened by the reviewer, echo-instar-dashboard-makeover, not the author.
- **Carried:** to 4591fe822f662d1f223d508f3469e3315b4d7b4c (red e087c600361bf27362c9ddfa53af7a220b6d2bb1, base fc6e3a0059bcc1c4089fd412056e52657d8ec756) by echo-ladder-operations: 218 and 139 own lines identical, the same files
- **Carried:** to 85d34a4486c9ee348ad6d84e718fd8ad7060ca59 (red 2bd2761a096b770c062e7a0c1302d00b7429433c, base 254e566950db2aafc4d0fcc3b0d462d65dd86aa8) by echo-ladder-operations on 27 December 2026: the same own lines
- **Carried:** to 16bffb97d68fd55d46fecb704ce8cc6de93b8e66 (red 730b9586754ad0a80c44e9e7fa4c4a0d8a2b5c21, release 1.3.2850) by echo-ladder-operations on 27 December 2026: the same own lines

Tier 1. Runtime file: dashboard/console/index.html, dashboard/console/linked-dashboard.js. Test file: tests/unit/linked-dashboard-page.test.ts.

- **Harm removed.** A person who opens the dashboard on a new computer waits for more than a hundred files of the whole dashboard, although none of them is needed for the code to scan. Measured on 27 December 2026 through the public address, on a line of 1.6 Mbit with 150 ms: 5.79 seconds to the first text, 7.48 seconds to the usable code.
- **Smallest change.** A few lines in the start page and one function beside the linking code that exists. No new address, no new file, no change of the server.
- **Left out on purpose.** The time a signed-in browser needs stays as it is. Files of the dashboard are still loaded fresh each time, because an old copy after an update would break the page.
- **Over-block and under-block.** Over-block and under-block: who is sent to the code first.
- **Failure.** A failed or missing answer opens the dashboard as before. If the small file itself cannot be loaded, the dashboard is opened too. The words “Opening your dashboard…” and the later hint stand in the page and need no script.
- **Does the server wait?** Nobody waits. The change makes a wait shorter.
- **Layer and authority.** None. A visitor without a sign-in sees what they saw before, only sooner. No sign-in is sent, no phone is asked and no ticket is used up. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page decides in the browser. Every machine that serves the dashboard serves the same page, and each answers the two public questions for itself.
- **External surfaces.** The first screen of the dashboard on a computer that is not signed in.
- **Rollback.** Reverting the commit brings back the old order. Nothing is stored that has to be repaired.
- LIVE: on with the installation

### Seen before

- **A computer without a sign-in** gets the code to scan at once. In a trial with a real browser and a server of its own, on a line of 1.6 Mbit with 150 ms, the code was usable after 2.1 seconds instead of 6.9.
- **What is loaded for it:** three script files instead of 107, and no style file of the dashboard.
- **A browser with a saved sign-in** starts the dashboard in the same moment as before, without a question first.
- **At every doubt the dashboard opens as before:** a sign-in, a ticket of the phone or a link is there; the tab was at the code already; it is a phone or a preview; the address would refuse the PIN; an answer or the store of keys cannot be read.
- **Three seconds at most:** if the decision takes longer, the dashboard opens as before, and a late answer cannot lead away from it.
- **“Use your PIN instead”** stays chosen in this tab, also after a reload.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named one point; it is answered here.

- **Judgment Within Floors, the limit of three seconds.** The limit is no judgment about a person or a message; it only says when the old, complete way is taken. On the slow line of the measurement the decision was made after about half a second, so three seconds leave room for a line several times slower. Whoever is over the limit gets exactly what they had before this change, and still reaches the code from there. A longer or adaptive wait would delay the PIN box and the chats saved on this computer when the server does not answer at all.

### Framework generality

A computer that nobody is signed in on opens the dashboard and gets a code to scan with the phone. For that page only a few files are needed.

## Member: The Work board shows how handed-over work was delivered against its first date

- **Harm:** an agent that hands work to another conversation names a date. Until now nothing showed how earlier dates had turned out, so the next date was a guess again.
- **Smallest change:** one calculation over the orders of the last seven days, added to the existing summary, and one closed line on the page that already lists the work.
- **Left out on purpose:** how an order is given, moved, closed or taken back; the reminders; and which conversation may do what.

### Summary of the change

orderModel.ts gets handedOverWork and the shared rule neverGivenAsOrder. orderRoutes.ts returns the result with the summary. work.js draws the section and checks the numbers before showing them.

### Decision-point inventory

The rule for dates that were never given as orders is now one function, used by the digest and by the new calculation. No decision about an order changes.

### 1. Over-block

Nothing is held back by this change. Orders with unusable dates are left out and counted in the open.

### 2. Under-block

An order that was closed as delivered too early counts as delivered. The page says that the records do not prove more.

### 3. Level-of-abstraction fit

Simplest sound route: the model of the orders for the calculation, the page for the words.

### Framework generality

the same on all frameworks. The agent reads it from the same summary.

### 4. Signal and authority

None. The summary needs the same sign-in as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. Every step is decided by code.

### 5. Interactions

The digest for the one who gave the orders uses the same rule for dates out of letters, with the same result as before.

### 6. External surfaces

The summary GET /follow-through/summary gets the field handedOverWork, and an order in the list gets its first date as originalDueAt. The Work board gets one closed line. No stored record changes.

### 6b. Operator-surface quality

One closed line, “Handed-over work”, is added to the Work board, and only when the agent's internal cards are chosen. Nothing is read and no number is shown until somebody opens it. Opened, it leads with a warning in its own color if a machine could not be read, then the share with a recorded delivery in larger type, then what the records do not prove, and only then the times.

### 6c. Delight the user

Somebody who wonders how long handed-over work takes gets an answer in plain sentences, with its limits beside it.

1. Clear visual hierarchy: how much the numbers cover comes before the numbers.
2. One obvious next action: open the line. There is nothing to set.
3. Calm spacing and type: the same heading, arrow and gaps as “Done” and “Archived” beside it.
4. No internal ids or raw formatting: times are written as minutes, hours or days.
5. Polish matched across surfaces: phone and computer show the same sentences.

The pictures use made-up orders in Chrome on 27 December 2026. They do not show a live dashboard or a physical phone.

Work board, internal cards, the new line closed. Phone

- Before: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-closed-390.png

![Before: Work board, internal cards, the new line closed. Phone](shots/handed-over-work-shows-recorded-delivery/before-closed-390.png)

- After: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-closed-390.png

![After: Work board, internal cards, the new line closed. Phone](shots/handed-over-work-shows-recorded-delivery/after-closed-390.png)

Work board, internal cards, the new line closed. Computer

- Before: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-closed-1280.png

![Before: Work board, internal cards, the new line closed. Computer](shots/handed-over-work-shows-recorded-delivery/before-closed-1280.png)

- After: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-closed-1280.png

![After: Work board, internal cards, the new line closed. Computer](shots/handed-over-work-shows-recorded-delivery/after-closed-1280.png)

Handed-over work opened. Phone

- Before: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-open-390.png

![Before: Handed-over work opened. Phone](shots/handed-over-work-shows-recorded-delivery/before-open-390.png)

- After: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-open-390.png

![After: Handed-over work opened. Phone](shots/handed-over-work-shows-recorded-delivery/after-open-390.png)

Handed-over work opened. Computer

- Before: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-open-1280.png

![Before: Handed-over work opened. Computer](shots/handed-over-work-shows-recorded-delivery/before-open-1280.png)

- After: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-open-1280.png

![After: Handed-over work opened. Computer](shots/handed-over-work-shows-recorded-delivery/after-open-1280.png)

Handed-over work opened, one machine could not be read. Phone

- Before: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-partial-390.png

![Before: Handed-over work opened, one machine could not be read. Phone](shots/handed-over-work-shows-recorded-delivery/before-partial-390.png)

- After: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-partial-390.png

![After: Handed-over work opened, one machine could not be read. Phone](shots/handed-over-work-shows-recorded-delivery/after-partial-390.png)

Handed-over work opened, one machine could not be read. Computer

- Before: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-partial-1280.png

![Before: Handed-over work opened, one machine could not be read. Computer](shots/handed-over-work-shows-recorded-delivery/before-partial-1280.png)

- After: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-partial-1280.png

![After: Handed-over work opened, one machine could not be read. Computer](shots/handed-over-work-shows-recorded-delivery/after-partial-1280.png)

Handed-over work opened, scrolled to its last lines. Phone

- Before: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-end-390.png

![Before: Handed-over work opened, scrolled to its last lines. Phone](shots/handed-over-work-shows-recorded-delivery/before-end-390.png)

- After: upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-end-390.png

![After: Handed-over work opened, scrolled to its last lines. Phone](shots/handed-over-work-shows-recorded-delivery/after-end-390.png)

### 7. Multi-machine posture

The summary already joins the orders of all linked machines. If one cannot be read, the page says so first.

### 8. Rollback cost

Revert the commit and install. Nothing stored has changed.

### Conclusion

A date can now be compared with what became of earlier dates, with the limits of the records beside it. Nothing was measured for this record. The page itself measures from the stored orders.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer.

### Evidence pointers

tests/unit/orders-model.test.ts, tests/unit/console-work-my-board.test.ts, tests/integration/orders-routes.test.ts, tests/e2e/orders-come-back-alive.test.ts. Nothing was measured for this record. The page itself measures from the stored orders.

### Seen before

- **Searched:** the orders, their summary, the digest for the one who gave them, and the Work board.
- **Found:** each order keeps its first date, its moves and its closing. The summary only counted open and closed ones.
- **Differs:** the first date is compared with the recorded delivery. A date that was only read out of a letter is left out by the same rule as in the digest, now written once for both.

### Constitution check

One completed run, 113 standards, three possible points, all answered here. None changed the code.

- **Is a path to being switched on missing?** There is no switch. The section is closed, reads nothing until it is opened, and changes no record. Nothing acts on the numbers. It is on with the installation, and going back is one revert.
- **Who may see the delivery records?** Nobody new. The summary already needed the sign-in of the page and already joined the orders of the linked machines. The new field holds counts and times only: no text of an order and no name of a conversation or machine. Rules for single members of a team are decided at the sign-in as before; this change adds none.
- **Can the reader see whether dates get better over time?** No, and the page does not say so. It shows the last seven days. A development over weeks would need stored earlier results. That is a possible next step, not part of this change.

### Second-pass review

**Reviewer:** No Security Stalls. They did not build the change.

**Verdict:** PASS on the code, on 27 December 2026.

1. The first date of an order counts, also after it was moved. Dates that were only read out of a letter are left out by the same rule as in the digest.
2. Only a recorded delivery counts. The page says beside the number that the records do not prove who delivered.
3. The page asks for the records only when the section is opened, and checks that the numbers fit together before it shows them.
4. Correction from the review of the pictures: the section has the same heading, arrow and gaps as its neighbors, the warning stands first, and the share is larger than the lines below it.

**Pictures reviewed (Dashboard Makeover, 27 December 2026):** upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-closed-390.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-closed-390.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-closed-1280.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-closed-1280.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-open-390.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-open-390.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-open-1280.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-open-1280.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-partial-390.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-partial-390.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-partial-1280.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-partial-1280.png, upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/before-end-390.png and upgrades/side-effects/shots/handed-over-work-shows-recorded-delivery/after-end-390.png. All After pictures were opened by the reviewer. The Before pictures show the same place without the section.

- **Carried:** the same own lines stand on main 254e566950db2aafc4d0fcc3b0d462d65dd86aa8 as 35e54892b89bbc2e7194a1cf8f48294cf0cf6172; compared by the reviewer on 27 December 2026.
- **Carried:** the same own lines stand on release 1.3.2850 as 9febe32f843d528df702afeaabe0f441377ba0aa; compared by the reviewer on 27 December 2026.

Tier 1. Runtime file: src/orders/orderModel.ts, src/server/orderRoutes.ts, src/data/awareness/orders-come-back.md, dashboard/console/work.js, dashboard/console/console.css. Test file: tests/unit/orders-model.test.ts, tests/unit/console-work-my-board.test.ts, tests/integration/orders-routes.test.ts, tests/e2e/orders-come-back-alive.test.ts.

- **Harm removed.** An agent that hands work to another conversation names a date. Until now nothing showed how earlier dates had turned out, so the next date was a guess again.
- **Smallest change.** One calculation over the orders of the last seven days, added to the existing summary, and one closed line on the page that already lists the work.
- **Left out on purpose.** How an order is given, moved, closed or taken back; the reminders; and which conversation may do what.
- **Over-block and under-block.** The times come only from orders with a recorded delivery. If few have one, the middle says little; that is why the share stands above it.
- **Failure.** If the summary cannot be read or its numbers do not fit together, the page says that the records are unavailable and offers to try again by closing and opening. It shows no old numbers.
- **Does the server wait?** No. The page asks only when the line is opened. The calculation goes once over the orders that the summary has already read.
- **Layer and authority.** None. The summary needs the same sign-in as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The summary already joins the orders of all linked machines. If one cannot be read, the page says so first.
- **External surfaces.** The summary GET /follow-through/summary gets the field handedOverWork, and an order in the list gets its first date as originalDueAt. The Work board gets one closed line. No stored record changes.
- **Rollback.** Revert the commit and install. Nothing stored has changed.
- LIVE: on with the installation

### Seen before

- **Searched:** the orders, their summary, the digest for the one who gave them, and the Work board.
- **Found:** each order keeps its first date, its moves and its closing. The summary only counted open and closed ones.
- **Differs:** the first date is compared with the recorded delivery. A date that was only read out of a letter is left out by the same rule as in the digest, now written once for both.

### Constitution check

One completed run, 113 standards, three possible points, all answered here. None changed the code.

- **Is a path to being switched on missing?** There is no switch. The section is closed, reads nothing until it is opened, and changes no record. Nothing acts on the numbers. It is on with the installation, and going back is one revert.
- **Who may see the delivery records?** Nobody new. The summary already needed the sign-in of the page and already joined the orders of the linked machines. The new field holds counts and times only: no text of an order and no name of a conversation or machine. Rules for single members of a team are decided at the sign-in as before; this change adds none.
- **Can the reader see whether dates get better over time?** No, and the page does not say so. It shows the last seven days. A development over weeks would need stored earlier results. That is a possible next step, not part of this change.

### Framework generality

the same on all frameworks. The agent reads it from the same summary.

## Member: Opening a chat no longer waits two seconds for a machine that answers late

- **Harm:** An agent can run on several machines. When one of them answers late, every opening of a chat stood still for the full two seconds, although the messages it gave last were already there. The answer that came late then counted as in time, so the next opening waited again.
- **Smallest change:** the newest page of a chat waits as long as the lists do, half a second. An answer that came after the normal wait is taken in, but no longer counts as in time.
- **Left out on purpose:** scrolling back, which still waits for every machine; the pause between questions to a silent machine; what is kept and for how long; approvals and every other read.

### Summary of the change

routes.ts: the memory for chat pages no longer sets a wait of its own and takes the one of the lists. A machine is named asleep only when its request ended without an answer. conversationPeerPages.ts: when a request ends, the full normal waits it took are counted, also when it brought an answer. An answer in time sets the count to zero. An older request that ends later than a newer one changes nothing.

### Decision-point inventory

One, by a fixed rule: did the answer come within the normal wait? No model is asked.

### 1. Over-block

A message that lies only on a machine slower than half a second comes one read later. An app that asks with waiting=1 is told to ask again after one second.

### 2. Under-block

A machine is known as late only after it was late. After a restart of the server the count begins again.

### 3. Level-of-abstraction fit

Simplest sound route: the memory of the last pages, because the lists of chats and topics use the same count and get the same repair.

### Framework generality

No framework difference. The server reads Telegram messages for the apps; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

### 4. Signal and authority

None is added. Who may read a chat is decided before any machine is asked, and again for every row, as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

The lists of chats and topics count late answers the same way now, so a machine that is always late no longer costs them half a second per read. The search over all machines has its own, longer wait in a change that lands before this one; the count follows that wait by itself. The setting for a wait of its own is unused after this change and is taken out once both have landed.

### 6. External surfaces

GET /telegram/topics/N/messages with scope=pool: the same fields. A machine that has not answered yet stands in pool.failed and, for waiting=1, in pool.waiting as answering. It is no longer in pool.asleepOrUnreachable before its request has really ended without an answer.

### 7. Multi-machine posture

Only the machine that is asked for the page changes how long it waits. The other machines need no new version.

### 8. Rollback cost

Revert the commit. There is no file, no setting and no stored state to clean up.

### Conclusion

A chat opens without standing still for a machine that is late, and that machine is named as still answering. What it says late is shown at the next read. No new work. Nothing is asked more often than before.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The count is set back by the first answer in time. Nothing has to be done by a person.

### Evidence pointers

tests/unit/conversation-peer-pages.test.ts, tests/integration/telegram-reads-silent-machine.test.ts. No new work. Nothing is asked more often than before.

### Seen before

- **Searched:** every place that sets the wait for another machine, who counts silent machines, and all tests with a late machine.
- **Found:** the lists of chats and topics already wait half a second. The page of a chat kept two seconds on purpose, so that a new message does not come one read late. The count of silences was set back by every answer, however late.
- **Not a repeat:** the lists became fast with the change before this one. This is the rest of it, seen when chats were opened one after the other as a person does.
- **Honest limit:** tested with small servers that hold their answer back, not with a slow real machine. To be looked at after the installation: a chat opened again and a chat opened for the first time, while one machine answers late.

### Constitution check

One completed run on the final record on 27 December 2026 at 19:18 Pacific, 113 standards, three possible points:

- **A fixed half second (Judgment Within Floors):** the wait is a limit for how long a page stands still, not a judgment about the message. Nothing is lost by it: the request goes on for up to ten seconds, its answer is kept, and the next read shows it. The lists of chats and topics have used the same half second since the change before this one. A machine that needs 400 milliseconds is still waited for, with a case of its own. The price stands in the record.
- **A machine that is still answering stands in pool.failed (Verify the State, Not Its Symbol):** that field is unchanged and is needed for apps that know no better one, because they take an empty list as "every machine is in this answer". The true state stands beside it: pool.waiting says "answering", and the reason is "deadline". This change removes the one place that said more than was known: such a machine is no longer called asleep.
- **The look afterwards (No Deferrals):** it is entered in the list of looks owed after an installation, with an owner: a chat opened again and a chat opened for the first time while one machine answers late.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code on 27 December 2026.

**Verdict:** PASS

1. An answer in time sets the count to zero. A late answer keeps its rows and counts. An older request that ends later leaves the count alone.
2. The pause between two questions hangs on requests that ended without an answer. A late answer still sets it back, so a slow machine is asked at every read.
3. "Asleep" now needs a request that really ended without an answer.
4. Limit: if the asking machine itself stands still for two seconds, every machine counts as late once, and the next read waits for none of them. One answer in time repairs it.
5. Price: a message that lies only on a machine slower than half a second comes one read later.
6. To be looked at after the installation: a chat opened again and a chat opened for the first time, while one machine answers late.

Tier 1. Runtime file: src/server/conversationPeerPages.ts, src/server/routes.ts. Test file: tests/unit/conversation-peer-pages.test.ts, tests/integration/telegram-reads-silent-machine.test.ts.

- **Harm removed.** An agent can run on several machines. When one of them answers late, every opening of a chat stood still for the full two seconds, although the messages it gave last were already there. The answer that came late then counted as in time, so the next opening waited again.
- **Smallest change.** The newest page of a chat waits as long as the lists do, half a second. An answer that came after the normal wait is taken in, but no longer counts as in time.
- **Left out on purpose.** Scrolling back, which still waits for every machine; the pause between questions to a silent machine; what is kept and for how long; approvals and every other read.
- **Over-block and under-block.** Over-block: a machine that needs between half a second and two seconds is no longer waited for, so a message that lies only there comes with the next read. Under-block: the first two reads of a chat that was never open still wait the full two seconds.
- **Failure.** If the asking machine itself stands still for two seconds, every machine counts as late once, and the next read does not wait for any of them. One answer in time repairs that by itself.
- **Does the server wait?** It gets shorter: from two seconds to half a second, and to none for a machine that was late last time and whose last page is there.
- **Layer and authority.** None is added. Who may read a chat is decided before any machine is asked, and again for every row, as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that is asked for the page changes how long it waits. The other machines need no new version.
- **External surfaces.** GET /telegram/topics/N/messages with scope=pool: the same fields. A machine that has not answered yet stands in pool.failed and, for waiting=1, in pool.waiting as answering. It is no longer in pool.asleepOrUnreachable before its request has really ended without an answer.
- **Rollback.** Revert the commit. There is no file, no setting and no stored state to clean up.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that sets the wait for another machine, who counts silent machines, and all tests with a late machine.
- **Found:** the lists of chats and topics already wait half a second. The page of a chat kept two seconds on purpose, so that a new message does not come one read late. The count of silences was set back by every answer, however late.
- **Not a repeat:** the lists became fast with the change before this one. This is the rest of it, seen when chats were opened one after the other as a person does.
- **Honest limit:** tested with small servers that hold their answer back, not with a slow real machine. To be looked at after the installation: a chat opened again and a chat opened for the first time, while one machine answers late.

### Constitution check

One completed run on the final record on 27 December 2026 at 19:18 Pacific, 113 standards, three possible points:

- **A fixed half second (Judgment Within Floors):** the wait is a limit for how long a page stands still, not a judgment about the message. Nothing is lost by it: the request goes on for up to ten seconds, its answer is kept, and the next read shows it. The lists of chats and topics have used the same half second since the change before this one. A machine that needs 400 milliseconds is still waited for, with a case of its own. The price stands in the record.
- **A machine that is still answering stands in pool.failed (Verify the State, Not Its Symbol):** that field is unchanged and is needed for apps that know no better one, because they take an empty list as "every machine is in this answer". The true state stands beside it: pool.waiting says "answering", and the reason is "deadline". This change removes the one place that said more than was known: such a machine is no longer called asleep.
- **The look afterwards (No Deferrals):** it is entered in the list of looks owed after an installation, with an owner: a chat opened again and a chat opened for the first time while one machine answers late.

### Framework generality

No framework difference. The server reads Telegram messages for the apps; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.
