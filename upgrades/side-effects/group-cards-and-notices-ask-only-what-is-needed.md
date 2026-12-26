# Side-Effects Review — Group: cards and notices ask only for what can and must be done

**Version / slug:** `group-cards-and-notices-ask-only-what-is-needed`

**Change class:** correction — corrects: observed: on 26 December 2026 a project card told the owner to use "Confirm done", a button that is not on the card, shown in Chrome with made-up cards; a reading of the program on 26 December 2026 showed that the notice about processes outside the agent invites a reply that ends all of them, also those in use; a reading of the program on 26 December 2026 showed that the reminder of a promised date asks the person whether the work is still wanted, 18 such reminders since November; a release guide of 25 December 2026 promised that an optional log would stay until at least January 2, 2027, and version 1.3.2660 took it out earlier without saying so — surface: the opened card of a project that waits for the owner, on the Work page and the notice about agent tools that run outside the agent and the reminder that a promised date has come and the next release guide

1. **Harm, one per member:** (1) A project card that waits for the word of the owner told them to use "Confirm done on the Chief of Staff". The card has no such button. Its other sentence sent them to check items on the page of the project, which a computer does not offer. Seen on 26 December 2026 in Chrome with made-up cards. (2) When command line tools for agents run outside the agent for long or use much memory, a notice offered: answer two words, and the memory is freed. That answer ends every one of these processes at once, also the one a person is working in. Found by an audit of the places where Instar asks a person, 26 December 2026; not seen in use. (3) When the date of a promise comes, a reminder goes out. It ended by asking the person to say whether the work was still wanted, as if the promise lapsed without an answer. The promise stays open. 18 such reminders were sent since November. Found by an audit of the places where Instar asks a person, 26 December 2026. (4) A release guide of 25 December 2026 promised that an optional log would stay until at least January 2, 2027. Version 1.3.2660 took it out before that date, and its guide did not say so.
2. **Smallest change:** (1) New sentences in the server, a link under them, a clear note inside the buttons, and on a card with one yes-or-no question Yes as the first and main button. (2) The offer is taken out of this one text, which ends with: No action needed. (3) The last sentence of the reminder now says: This is still open on my list. No reply is needed. (4) One release note names the removed setting, the version and the earlier promise.
3. **Left out:** (1) Who may close a project, what each button does, how items are checked, and the titles and questions of the cards. (2) What the notice counts, its setting, the pause of 24 hours between two notices, and the typed command with its line in the help list. (3) When a reminder goes out, the quoted promise and its date, and the sentence that says it is no report about the work. The promise stays open. (4) The log is not built in again, and published guides stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The card says to write "Close it" in the project conversation and links to it; on a yes-or-no card Yes comes first and says that the project stays open | group-cards-and-notices-ask-only-what-is-needed.md | upgrades/side-effects/cards-and-notices-ask-only-what-is-needed.eli16.md |
| The offer to reply with two words is taken out; the number, the tools and the memory stay | group-cards-and-notices-ask-only-what-is-needed.md | upgrades/side-effects/cards-and-notices-ask-only-what-is-needed.eli16.md |
| The last sentence says that the promise is still open and that no reply is needed | group-cards-and-notices-ask-only-what-is-needed.md | upgrades/side-effects/cards-and-notices-ask-only-what-is-needed.eli16.md |
| One release note names the removed setting, the version and the earlier promise | group-cards-and-notices-ask-only-what-is-needed.md | upgrades/side-effects/cards-and-notices-ask-only-what-is-needed.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one sentence that was wrong, or asked a person for something they need not do, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** Yes or Done on the card still only answers the question; it does not close the project, and now it says so. The question leads to the checklist of the project, not to the thing to be judged. A person who would have liked to free the memory is no longer told how in this message. The command stays in the help list. Whether such a reminder should be sent at all is not decided here. Whether somebody outside used the log is not known yet.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The new sentence relies on the written word of the owner closing a project, which has been on main since #5287; a test case holds the two together. The typed command and its help line do not read this text. The reminder of a late promised message has its own text and is unchanged. No program reads the note.
6. **External surfaces:** the words, links and buttons of an opened project card; the notice about processes outside the agent, shorter by its offer; the reminder that a promised date has come; one note in the next release guide.
7. **Multi-machine posture:** the card is a copied record, written by the machine that runs the Chief of Staff; the page knows the old and the new sentences, so a card reads correctly while one machine is still on the old version. Each machine sends its own notices about its own programs, machine-local by design.
8. **Rollback cost:** revert the commit, or one member's files. No migration; a card gets the old sentence back at its next check.

## Framework generality

The server writes these sentences in the same way whatever engine a session runs on (claude-code, codex-cli, gemini-cli); the notice about other programs names each tool by its own name.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Seven of the 93 cases of its two test files fail without the change. The cases hold the exact sentence for each kind of card, and give the words "Close it" to the shipped reader of written orders, which reads them as closing the project. The page was also used in Chrome with made-up cards at 390 by 844 and 1280 by 728.
- One of the 13 cases of its test file fails without the change, the one that reads the notice. The other two new cases show that nothing is sent when the notice is switched off and that ending the processes on request still works.
- One of the 28 cases of its test file fails without the change. It builds the real text with a promise that itself holds a question: the quoted promise stays word for word, and outside it there is no request.
- There is no run without this change: it is words only. The three test files that check release notes and guides run on the joined head.

## 6b. Operator-surface quality

No new button. New are two sentences, two links and the words inside two buttons of a project card; the notices lose words.

## 6c. Delight the user

The card of a project names the words to write, links to the place and says what each button leaves open; a notice no longer asks for something the reader need not do.

Before: upgrades/side-effects/shots/project-card-names-the-way/before-items-open-390.png
After: upgrades/side-effects/shots/project-card-names-the-way/after-items-open-390.png
Before: upgrades/side-effects/shots/project-card-names-the-way/before-items-open-1280.png
After: upgrades/side-effects/shots/project-card-names-the-way/after-items-open-1280.png
Before: upgrades/side-effects/shots/project-card-names-the-way/before-final-ok-390.png
After: upgrades/side-effects/shots/project-card-names-the-way/after-final-ok-390.png
Before: upgrades/side-effects/shots/project-card-names-the-way/before-final-ok-1280.png
After: upgrades/side-effects/shots/project-card-names-the-way/after-final-ok-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The notices keep their rhythm.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the project card, 113 standards, three possible points, answered in the record, one run for the notice about other programs, 113 standards, two possible points, answered in the record, one run for the reminder, 113 standards, two possible points, answered in the record, one run for the release note, 113 standards, one finding, a claim without a source, repaired.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built neither the card nor the page, all ten opened):** upgrades/side-effects/shots/project-card-names-the-way/before-items-open-390.png, upgrades/side-effects/shots/project-card-names-the-way/before-items-open-1280.png, upgrades/side-effects/shots/project-card-names-the-way/before-final-ok-390.png, upgrades/side-effects/shots/project-card-names-the-way/before-final-ok-1280.png name a button or a page that the card does not offer; upgrades/side-effects/shots/project-card-names-the-way/after-items-open-390.png, upgrades/side-effects/shots/project-card-names-the-way/after-items-open-1280.png, upgrades/side-effects/shots/project-card-names-the-way/after-final-ok-390.png, upgrades/side-effects/shots/project-card-names-the-way/after-final-ok-1280.png show the words to write, the link and what each button leaves open; upgrades/side-effects/shots/project-card-names-the-way/after-item-390.png and upgrades/side-effects/shots/project-card-names-the-way/after-item-1280.png show the project with its item after a tap on the question. Only made-up projects are in them.

## Member: A project card names a way to answer that is really there

- **Harm:** a project card that waits for the owner's word told them to use "Confirm done on the Chief of Staff". The card has no such button. Its other sentence sent them to check items on the project's page, which a computer does not offer. Seen on 26 December 2026 in Chrome with made-up cards.
- **Smallest change:** new sentences in the server, a link under them, a clear note inside the buttons, and on a card with one yes-or-no question Yes as the first and main button.
- **Left out on purpose:** who may close a project, what each button does, how items are checked, and the titles and questions of the cards. Cards that still carry one of the two old sentences are shown correctly.

### Summary of the change

ChiefOfStaffWaitCards.ts writes two new sentences: one to close or to say what is missing, one that asks for a reply while the project cannot be finished yet. work-model.js recognises the new one beside the two old ones and puts Yes first on a card with one yes-or-no question. work.js shows the links and the words in the buttons, console.css gives them a readable look. Tier 1, the lightest of the review levels: words, links and the order of two buttons, undone by a revert.

### Decision-point inventory

None. The card tells the owner where to answer; the owner decides, and the rules for closing are untouched.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

Yes or Done on the card still only answers the question. It does not close the project, and now it says so.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that writes the sentence, and the one place that shows it.

### Framework generality

No difference: the server writes the sentence and the page shows it, whichever framework the agent runs on, claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The sentence relies on the owner's written word closing a project, which has been on main since #5287. A test case holds the two together. The question links to the project on the Work page, not to the thing itself: a card holds no address for that, and nothing on the server writes one. The checklist was judged enough for this change on 26 December 2026.

### 6. External surfaces

The text of a project card on the Work board, the opened card and the check sheet of an answer. No route, request format or stored field changes; the field that holds the sentence stays the same.

### 6b. Operator-surface quality

The sentence names the words to write, the link leads to the place, and the button says what it leaves open. No id and no command is shown. At 390 pixels everything stands on the first screen and nothing runs off the side.

### 6c. Delight the user

Nobody has to look for a button that is not there.

1. Clear visual hierarchy: the question first, then how to answer where the buttons do not say it, then the link, then the buttons.
2. One obvious next action: on a yes-or-no card Yes is the only filled button; on the others the link to the conversation is the only coloured line.
3. Calm spacing and type: the words in the button use the quiet type that "Asks again in 14 days" already has.
4. No internal ids or raw formatting: plain sentences only.
5. Polish matched across surfaces: phone and computer show the same card.

The pictures show made-up projects.

Items are still open. Phone

- Before: upgrades/side-effects/shots/project-card-names-the-way/before-items-open-390.png

![Before: Items are still open. Phone](shots/project-card-names-the-way/before-items-open-390.png)

- After: upgrades/side-effects/shots/project-card-names-the-way/after-items-open-390.png

![After: Items are still open. Phone](shots/project-card-names-the-way/after-items-open-390.png)

Items are still open. Computer

- Before: upgrades/side-effects/shots/project-card-names-the-way/before-items-open-1280.png

![Before: Items are still open. Computer](shots/project-card-names-the-way/before-items-open-1280.png)

- After: upgrades/side-effects/shots/project-card-names-the-way/after-items-open-1280.png

![After: Items are still open. Computer](shots/project-card-names-the-way/after-items-open-1280.png)

Only the last word is missing. Phone

- Before: upgrades/side-effects/shots/project-card-names-the-way/before-final-ok-390.png

![Before: Only the last word is missing. Phone](shots/project-card-names-the-way/before-final-ok-390.png)

- After: upgrades/side-effects/shots/project-card-names-the-way/after-final-ok-390.png

![After: Only the last word is missing. Phone](shots/project-card-names-the-way/after-final-ok-390.png)

Only the last word is missing. Computer

- Before: upgrades/side-effects/shots/project-card-names-the-way/before-final-ok-1280.png

![Before: Only the last word is missing. Computer](shots/project-card-names-the-way/before-final-ok-1280.png)

- After: upgrades/side-effects/shots/project-card-names-the-way/after-final-ok-1280.png

![After: Only the last word is missing. Computer](shots/project-card-names-the-way/after-final-ok-1280.png)

- After a tap on the question. Phone: upgrades/side-effects/shots/project-card-names-the-way/after-item-390.png

![After a tap on the question. Phone](shots/project-card-names-the-way/after-item-390.png)

- After a tap on the question. Computer: upgrades/side-effects/shots/project-card-names-the-way/after-item-1280.png

![After a tap on the question. Computer](shots/project-card-names-the-way/after-item-1280.png)

### 7. Multi-machine posture

The card is a copied record and its writer stays the machine that runs the Chief of Staff. During an update one machine may still write an old sentence; the page knows the old and the new ones, so a card reads correctly either way. A card gets the new sentence when the Chief of Staff next checks it. Both links need the project of the card, which the server sends to the owner only; another member sees plain text and no link.

### 8. Rollback cost

Revert the commit. Cards get the old sentence back at their next check. Until then the page shows the new sentence as a recommendation, which is still true.

### Conclusion

The card names a way that is there. Both versions of the page in Chrome on 26 December 2026, with made-up cards and projects, at 390 by 844 and at 1280 by 728. Before, the card names a button that is not among its buttons. After, it names the conversation and links to it. On the yes-or-no card a tap on the question closes the card, opens the project and shows the item, at both sizes. Nothing runs off the side.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/chief-of-staff-wait-cards.test.ts, tests/unit/console-work-brief.test.ts. Both versions of the page in Chrome on 26 December 2026, with made-up cards and projects, at 390 by 844 and at 1280 by 728. Before, the card names a button that is not among its buttons. After, it names the conversation and links to it. On the yes-or-no card a tap on the question closes the card, opens the project and shows the item, at both sizes. Nothing runs off the side.

### Seen before

- **Searched:** every place that writes or reads the two sentences, in the server, the page, the tests and the specs, and open pull requests on both files.
- **Found:** one writer, one reader on the page, one line in a spec and two test files.
- **Not a repeat:** #5287 made the owner's written word enough to close a project. The card did not name that way yet.

### Constitution check

One completed run, 113 standards, three possible points, all answered. Two sentences were added to the paper; no code changed.

- **Did a real owner follow the new way?** Not yet, and the paper does not claim it. The pictures and the taps on the links are from Chrome with made-up projects, because only the owner may answer a real card. The way itself is not new: the owner's written word has closed projects since #5287, and a test case gives the words of the card to the shipped reader. After the installation one real card is opened and read, with nothing pressed.
- **The link ends at the project's checklist, not at the thing to be judged. Is that put off?** No. It was put to the project that keeps the order of work, which decided on 26 December 2026 that the checklist is enough here: nothing on the server records where a thing is to be judged, and a link must not be guessed from free text. The hint on the question says that it opens the checklist, and the checklist holds the item.
- **An agent serves a team: who may follow the links?** The owner. The server sends the project of a card only to the owner and the agent, and leaves it out for every other member; an existing case in work-board-routes.test.ts holds this. Without it the page shows no link and plain text. Closing by a written word stays the owner's alone.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code of the draft on 26 December 2026. Needs You and Design Standards, two sessions that did not write it either, read the words and looked at the pictures on the same day.

**Verdict:** PASS on the code, without a condition; PASS on the words; sign-off on the look

1. With an item left for the owner beside items that agents measure, the wait is always of the kind "answer". So the second new sentence can never stand on a card that the page treats as a question without a recommendation.
2. "Close it" is read as a plain order to close by the shipped reader. A test case proves it with the words taken from the sentence itself.
3. The order and the main colour of the buttons come from one place. What each button sends is unchanged, and Yes still goes through the confirmation and the PIN. The list shows only "Open card" for these cards, so Yes cannot become a button there.
4. The link to the conversation stands only on a card that the server owns and that waits for the owner. The two old sentences stay recognised.
5. Operations found one line in the spec that still named the missing button. It is corrected.
6. Design Standards had preferred buttons of equal weight, so that no answer is suggested, and signed off the filled Yes because the button says in full what it does and the two other answers stay easy to see.
7. Needs You notes that the question leads to the project's checklist and not to the thing itself. A card holds no address for that. The checklist was judged enough for this change.

**Pictures reviewed (Design Standards):** before-items-open-390.png, after-items-open-390.png, after-item-390.png, before-final-ok-390.png, after-final-ok-390.png, before-items-open-1280.png, after-items-open-1280.png, after-item-1280.png, before-final-ok-1280.png and after-final-ok-1280.png.

Tier 1. Runtime file: src/core/ChiefOfStaffWaitCards.ts, dashboard/console/work-model.js, dashboard/console/work.js, dashboard/console/console.css, docs/specs/work-board-cards-appear.md, docs/specs/work-board-cards-appear.eli16.md. Test file: tests/unit/chief-of-staff-wait-cards.test.ts, tests/unit/console-work-brief.test.ts.

- **Harm removed.** A project card that waits for the owner's word told them to use "Confirm done on the Chief of Staff". The card has no such button. Its other sentence sent them to check items on the project's page, which a computer does not offer. Seen on 26 December 2026 in Chrome with made-up cards.
- **Smallest change.** New sentences in the server, a link under them, a clear note inside the buttons, and on a card with one yes-or-no question Yes as the first and main button.
- **Left out on purpose.** Who may close a project, what each button does, how items are checked, and the titles and questions of the cards. Cards that still carry one of the two old sentences are shown correctly.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: the button Yes or Done still only answers the question; it does not close the project, and now it says so.
- **Failure.** A card without a project shows no link, and its question is plain text. A sentence the page does not know is shown as a recommendation, as before.
- **Does the server wait?** No. The sentence is written in the same step as before, and the links need no read.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The card is a copied record and its writer stays the machine that runs the Chief of Staff. During an update one machine may still write an old sentence; the page knows the old and the new ones, so a card reads correctly either way. A card gets the new sentence when the Chief of Staff next checks it. Both links need the project of the card, which the server sends to the owner only; another member sees plain text and no link.
- **External surfaces.** The text of a project card on the Work board, the opened card and the check sheet of an answer. No route, request format or stored field changes; the field that holds the sentence stays the same.
- **Rollback.** Revert the commit. Cards get the old sentence back at their next check. Until then the page shows the new sentence as a recommendation, which is still true.

### Seen before

- **Searched:** every place that writes or reads the two sentences, in the server, the page, the tests and the specs, and open pull requests on both files.
- **Found:** one writer, one reader on the page, one line in a spec and two test files.
- **Not a repeat:** #5287 made the owner's written word enough to close a project. The card did not name that way yet.

### Constitution check

One completed run, 113 standards, three possible points, all answered. Two sentences were added to the paper; no code changed.

- **Did a real owner follow the new way?** Not yet, and the paper does not claim it. The pictures and the taps on the links are from Chrome with made-up projects, because only the owner may answer a real card. The way itself is not new: the owner's written word has closed projects since #5287, and a test case gives the words of the card to the shipped reader. After the installation one real card is opened and read, with nothing pressed.
- **The link ends at the project's checklist, not at the thing to be judged. Is that put off?** No. It was put to the project that keeps the order of work, which decided on 26 December 2026 that the checklist is enough here: nothing on the server records where a thing is to be judged, and a link must not be guessed from free text. The hint on the question says that it opens the checklist, and the checklist holds the item.
- **An agent serves a team: who may follow the links?** The owner. The server sends the project of a card only to the owner and the agent, and leaves it out for every other member; an existing case in work-board-routes.test.ts holds this. Without it the page shows no link and plain text. Closing by a written word stays the owner's alone.

### Framework generality

No difference: the server writes the sentence and the page shows it, whichever framework the agent runs on, claude-code, codex-cli or gemini-cli.

## Member: The notice about other running programs no longer offers to end them

- **Harm:** when command line tools for agents run outside the agent for a long time or use much memory, the agent sends a notice. It ended with an offer: answer two words, and the memory is freed. That answer ends every one of these processes at once, also the one a person is working in at that moment. The notice cannot tell which of them are in use. Found by an audit of the places where Instar asks a person, 26 December 2026; not seen in use.
- **Smallest change:** the offer is taken out of this one text. It now ends with: No action needed.
- **Left out on purpose:** the number of processes, the tools by name and their memory in the notice, the setting that switches the notice off, the pause of 24 hours between two notices, the typed command and its line in the help list, and the clean-up of sessions the agent left behind itself.

### Summary of the change

The text of the external process notice in OrphanProcessReaper ends with "No action needed." The conditional clause and the invitation to reply are removed. The conditions for sending it, the process handling and the typed command are unchanged. Tier 1.

### Decision-point inventory

None. No decision changes.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

A person who would have liked to free the memory is no longer told how in this message. The command stays in the help list.

### 3. Level-of-abstraction fit

Simplest sound route: the one text that made the offer.

### Framework generality

The notice names each tool by its own name, as before. No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The handler of the typed command and its help line do not read this text. They are unchanged.

### 6. External surfaces

One message to the person, shorter by its offer. No page, no route and no setting changes.

### 7. Multi-machine posture

Each machine looks at its own processes and sends its own notice, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The notice informs and offers nothing. Read in the program on 26 December 2026. No time was measured and no use was counted.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is started, sent or stored.

### Evidence pointers

tests/unit/orphan-reaper-pane-identity.test.ts. Read in the program on 26 December 2026. No time was measured and no use was counted.

### Seen before

- **Searched:** the source of the notice, everything that names it, the dashboard, the skills, the tests, what has landed on the file, and open changes.
- **Found:** the same two words stand in the handler of the typed command and in its help list. Both stay. No other notice offers it.
- **Differs:** a help list answers a person who asks what can be typed; the notice came unasked.

### Constitution check

One completed run, 113 standards, two possible points, both answered here; the code stays.

- **Should a notice that needs nothing be sent at all?** The point is fair, and this change does not settle it. The notice existed before. It is not sent as an alert of its own: it goes into the collected system notices, which are sent every two hours, at most once in 24 hours, and one setting switches it off. This change makes it ask less, it does not make it come more often. Whether it belongs on a page the person opens instead is a question of its own.
- **Is the pause of 24 hours well founded?** It is older than this change and stays as it was. The program gives its reason in words, that such processes are usually normal and constant notices are noise, but no measurement for exactly 24 hours. This notice is not the warning about memory running out; a separate part of the program watches the memory of the machine.

### Second-pass review

**Reviewer:** Ladder Operations, which did not build the change. One Decision Card read the meaning of the new text on its own. Both PASS.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. One sentence in one place changes. The notice still names the number, the memory and the tools.
2. The typed command and its line in the help list stay, and one case shows that it still works on request.
3. No other text in the program, the dashboard, the specifications or the tests makes this offer.
4. A comment at the top of the file still says that these processes are reported for the user to decide. It changes nothing in the program and was left as it is, because the tests had already been queued on this exact version.

Tier 1. Runtime file: src/monitoring/OrphanProcessReaper.ts. Test file: tests/unit/orphan-reaper-pane-identity.test.ts.

- **Harm removed.** When command line tools for agents run outside the agent for a long time or use much memory, the agent sends a notice. It ended with an offer: answer two words, and the memory is freed. That answer ends every one of these processes at once, also the one a person is working in at that moment. The notice cannot tell which of them are in use. Found by an audit of the places where Instar asks a person, 26 December 2026; not seen in use.
- **Smallest change.** The offer is taken out of this one text. It now ends with: No action needed.
- **Left out on purpose.** The number of processes, the tools by name and their memory in the notice, the setting that switches the notice off, the pause of 24 hours between two notices, the typed command and its line in the help list, and the clean-up of sessions the agent left behind itself.
- **Over-block and under-block.** None. Nothing is refused.
- **Failure.** If the message cannot be sent, the program notes it and goes on, as before.
- **Does the server wait?** No. One fixed text is shorter.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine looks at its own processes and sends its own notice, as before.
- **External surfaces.** One message to the person, shorter by its offer. No page, no route and no setting changes.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the source of the notice, everything that names it, the dashboard, the skills, the tests, what has landed on the file, and open changes.
- **Found:** the same two words stand in the handler of the typed command and in its help list. Both stay. No other notice offers it.
- **Differs:** a help list answers a person who asks what can be typed; the notice came unasked.

### Constitution check

One completed run, 113 standards, two possible points, both answered here; the code stays.

- **Should a notice that needs nothing be sent at all?** The point is fair, and this change does not settle it. The notice existed before. It is not sent as an alert of its own: it goes into the collected system notices, which are sent every two hours, at most once in 24 hours, and one setting switches it off. This change makes it ask less, it does not make it come more often. Whether it belongs on a page the person opens instead is a question of its own.
- **Is the pause of 24 hours well founded?** It is older than this change and stays as it was. The program gives its reason in words, that such processes are usually normal and constant notices are noise, but no measurement for exactly 24 hours. This notice is not the warning about memory running out; a separate part of the program watches the memory of the machine.

### Framework generality

The notice names each tool by its own name, as before. No difference between claude-code, codex-cli and gemini-cli.

## Member: A dated reminder no longer asks for permission again

- **Harm:** when the day of a promised check-in arrives, the agent sends a reminder. It ended with: Tell me if it is still wanted and I will pick it up. So a promise of the agent became a question to the person, and it read as if the promise lapses without an answer. That is not so: the promise stays open. 18 such reminders were sent since November. Found by an audit of the places where Instar asks a person, 26 December 2026.
- **Smallest change:** the last sentence of this one text. It now reads: This is still open on my list. No reply is needed.
- **Left out on purpose:** the promised text and its date, the sentence that nothing here says the work happened, when and how often a reminder is sent, retries, the overdue text for promised updates, and who takes the work up. Starting the work by itself was looked at and left out: an old text cannot show whether a person wanted to be reminded or wanted the agent to act.

### Summary of the change

buildCheckInReminderText ends with "This is still open on my list. No reply is needed." instead of asking whether the promise is still wanted. The conditions for sending, the record of what was sent and the retries are unchanged. Tier 1.

### Decision-point inventory

None. No decision changes.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

A promise that nobody wants any more stays on the list until somebody says so or it is closed another way, as before. The message no longer asks for it.

### 3. Level-of-abstraction fit

Simplest sound route: the one text that asked.

### Framework generality

The text is the same for claude-code, codex-cli and gemini-cli, because the server builds and sends it.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The manual route and the timer send this text. Neither reads its wording. The reminders for promised updates use another text.

### 6. External surfaces

One message to the person with another last sentence. No page, no route and no setting changes.

### 7. Multi-machine posture

The machine that keeps the promise sends the reminder once, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The reminder informs and asks for nothing. Read in the program and in the records on 26 December 2026. No time was measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is started, sent or stored.

### Evidence pointers

tests/unit/check-in-reminder-core.test.ts. Read in the program and in the records on 26 December 2026. No time was measured.

### Seen before

- **Searched:** the text and everything that names it, both paths that send it, the tests, what has landed on the file, and open changes.
- **Found:** one function builds the text. The manual route and the timer both use it. The overdue text for promised updates is a second function and stays.
- **Differs:** the overdue text speaks of work that is late; this one only of a day that has come.

### Constitution check

One completed run, 113 standards, two possible points, answered here; the code stays.

- **Quiet notifications:** the change sends no message that was not sent before. The reminder is the answer to a promise with a date that the agent made in this conversation, and it is sent once. The change takes a request to the person out of it. Whether such a reminder should be sent at all is a question of its own; it was not decided here.
- **Serving a team:** the reminder goes to the conversation in which the promise was made, to the same people as before. Who may see it, who may act on the promise and what is shared stay unchanged.

### Second-pass review

**Reviewer:** Ladder Operations, which did not build the change. One Decision Card read the meaning of the new text on its own. Both PASS.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. One sentence in one function changes. The promised text, the date and the sentence about the work stay.
2. The new sentence is true whenever it is sent: the check before it lets only open promises through.
3. The manual route and the timer use the same function, so both send the same text.
4. The overdue text for promised updates is another function and is not touched.

Tier 1. Runtime file: src/monitoring/checkInReminderCore.ts. Test file: tests/unit/check-in-reminder-core.test.ts.

- **Harm removed.** When the day of a promised check-in arrives, the agent sends a reminder. It ended with: Tell me if it is still wanted and I will pick it up. So a promise of the agent became a question to the person, and it read as if the promise lapses without an answer. That is not so: the promise stays open. 18 such reminders were sent since November. Found by an audit of the places where Instar asks a person, 26 December 2026.
- **Smallest change.** The last sentence of this one text. It now reads: This is still open on my list. No reply is needed.
- **Left out on purpose.** The promised text and its date, the sentence that nothing here says the work happened, when and how often a reminder is sent, retries, the overdue text for promised updates, and who takes the work up. Starting the work by itself was looked at and left out: an old text cannot show whether a person wanted to be reminded or wanted the agent to act.
- **Over-block and under-block.** None. Nothing is refused.
- **Failure.** If the message cannot be sent, it is tried again as before.
- **Does the server wait?** No. One sentence is replaced.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that keeps the promise sends the reminder once, as before.
- **External surfaces.** One message to the person with another last sentence. No page, no route and no setting changes.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the text and everything that names it, both paths that send it, the tests, what has landed on the file, and open changes.
- **Found:** one function builds the text. The manual route and the timer both use it. The overdue text for promised updates is a second function and stays.
- **Differs:** the overdue text speaks of work that is late; this one only of a day that has come.

### Constitution check

One completed run, 113 standards, two possible points, answered here; the code stays.

- **Quiet notifications:** the change sends no message that was not sent before. The reminder is the answer to a promise with a date that the agent made in this conversation, and it is sent once. The change takes a request to the person out of it. Whether such a reminder should be sent at all is a question of its own; it was not decided here.
- **Serving a team:** the reminder goes to the conversation in which the promise was made, to the same people as before. Who may see it, who may act on the promise and what is shared stay unchanged.

### Framework generality

The text is the same for claude-code, codex-cli and gemini-cli, because the server builds and sends it.

## Member: A release guide says that a promised setting went early

**1. Harm removed.** A notice promised an optional log until at least January 2, 2027; it was taken out before that, and no guide said so. Whoever read the notice would look for a log that is no longer written.
**2. Smallest change.** One release note. No program, setting or test changes.
**3. Left out.** The log is not built in again unless a use of it turns up; whether somebody outside read it is being searched separately and is not known yet. The published guides stay as they are.

- **Over-block / under-block:** none, no decision is touched. **Level:** the release guide is where the promise was made. **Signal and authority:** none.
- **Interactions, other surfaces:** the text appears in the next guide; an existing log file and a leftover setting are harmless.
- **Several machines:** the same text everywhere. **Way back:** remove the note.

### Constitution check

One completed run on 26 December 2026, 113 standards. One finding, a claim without a source, was repaired: the text now says that the use is not known yet.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
