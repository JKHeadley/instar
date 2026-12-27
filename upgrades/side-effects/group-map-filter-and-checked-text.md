# Side-Effects Review — Group: the feature map obeys its filter, and the message check knows which text was checked

**Version / slug:** `group-map-filter-and-checked-text`

**Change class:** correction — corrects: observed: on 27 December 2026 the Maturation page in Chrome, 390 wide, showed the switch for features without a planned fix below the feature map and outside the first screen, and the map kept every square after a tap on it; on 27 December 2026 a request for an approval was held three times although its constitution check had run — surface: the order of the parts and the map on the Maturation page and the message check and the card check, when a request asks to approve a design

1. **Harm, one per member:** (1) On the Maturation page the switch "Only no fix planned" stood under the coloured map. On a phone a person had to scroll to find it, and the map did not change after the tap. (2) On 27 December 2026 a request for an approval was held three times although its constitution check had run. The model that reads the message saw only a short sum of the checked text, could not compare it, and took the record for a check of another text.
2. **Smallest change:** (1) The search box, the switch and the sort choice are drawn before the map, and the map draws the features that the search and the switch leave over. LIVE: on with the installation. (2) The program compares the sums and tells the model in words that this check read exactly the text under review. White space at the end does not count, a text without a heading is named by its first line, and the newest run counts. LIVE: on with the installation.
3. **Left out:** (1) The colours, the legend with the numbers of all features, the panel about measurement coverage and the groups of the list. (2) Two messages that begin with the same first line share one record, as all messages without a heading did until now. The design text of this check keeps its December wording. A step in a working guide for agents still asks for every run; it refuses nothing.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The switch stands on the first screen and changes the map | group-map-filter-and-checked-text.md | upgrades/side-effects/map-filter-and-checked-text.eli16.md |
| A request for an approval is no longer held because its text was checked with a line break at the end | group-map-filter-and-checked-text.md | upgrades/side-effects/map-filter-and-checked-text.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one puts the filter of the Maturation page before the map, and one tells the message check which text a constitution check read, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the filter a revert does. For the message check a revert does.

## Side-effects questions

1. **Over-block:** Less is held than before: a line that names what the newest run found is enough.
2. **Under-block:** A very long answer sentence could still push the switch out of the first screen of a small phone. Whoever repeats the check until a run comes out clean may report that run. The model still sees the counts of all runs.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Nobody sees more or less on the Maturation page than before. The message check gets no new power. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The numbers on the colour buttons of the feature map stay those of all features while the map shows fewer. The message check and the board cards use the same rule and the same records.
6. **External surfaces:** The parts of the Maturation page stand in another order, and its map follows the filter; A request for the approval of a design is held less often.
7. **Multi-machine posture:** The Maturation page asks for the features of all linked machines, as before. The records of all machines are merged as before, by name and sum.
8. **Rollback cost:** revert the commit, or one member's files. The filter stands under the map again. The model sees only the short sums again.

## Framework generality

The Maturation page is the same on all frameworks. The message check is the same on all frameworks.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the repair but with the new tests, joined with main, on a Linux machine on 27 December 2026: 28 of 30 cases of the test file pass and exactly two fail. With the repair, joined with main, on the Mac mini: all 246 cases of the 10 named files pass (229 unit, 10 integration, 7 end to end), none skipped.
- Without the repair but with the new tests, on 27 December 2026: exactly three of 40 cases of the test file fail. With it, joined with main: all 40 pass, and altogether 1,845 cases of 122 test files; 25 cases of one file for a Mac were skipped on Linux and are owed to the full list.

Tone-check trial: 13 cases read twice with the old and twice with the new wording by the model that does the live check, 26 of 26 as expected with the new and 26 of 26 with the old wording; the evidence is in the package folder of the change. The trial shows that nothing gets worse; that the comparison no longer depends on a guess follows from the code.


## 6b. Operator-surface quality

The choice comes before the map it acts on; no button is added. The message check has no screen.

## 6c. Delight the user

The choice comes before the map it acts on, and a request for an approval arrives at the first try.

The pictures come from a real browser with invented content.

The Maturation page. Phone:

Before: upgrades/side-effects/shots/filter-stands-above-the-feature-map/before-map-390.png
After: upgrades/side-effects/shots/filter-stands-above-the-feature-map/after-map-390.png

The same page after a tap on "Only no fix planned":

Before: upgrades/side-effects/shots/filter-stands-above-the-feature-map/before-tapped-390.png
After: upgrades/side-effects/shots/filter-stands-above-the-feature-map/after-tapped-390.png

The Maturation page. Computer:

Before: upgrades/side-effects/shots/filter-stands-above-the-feature-map/before-map-1280.png
After: upgrades/side-effects/shots/filter-stands-above-the-feature-map/after-map-1280.png

The same page after a tap on "Only no fix planned":

Before: upgrades/side-effects/shots/filter-stands-above-the-feature-map/before-tapped-1280.png
After: upgrades/side-effects/shots/filter-stands-above-the-feature-map/after-tapped-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The filter starts nothing. The comparison starts and repeats nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The filter existed and worked on the list; the map did not use it. The records and the rule existed; nothing compared the sums, and the model was left to guess.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the Maturation page; one run for the message check), every run completed; every point is answered in the member's record: One completed run on 27 December 2026 at 09:02 Pacific, 113 standards, two possible points, both answered in the record of the change., One completed run on 27 December 2026, five possible points, all answered in the record of the change; no code changed..

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/filter-stands-above-the-feature-map/before-map-390.png, upgrades/side-effects/shots/filter-stands-above-the-feature-map/after-map-390.png, upgrades/side-effects/shots/filter-stands-above-the-feature-map/before-tapped-390.png, upgrades/side-effects/shots/filter-stands-above-the-feature-map/after-tapped-390.png, upgrades/side-effects/shots/filter-stands-above-the-feature-map/before-map-1280.png, upgrades/side-effects/shots/filter-stands-above-the-feature-map/after-map-1280.png, upgrades/side-effects/shots/filter-stands-above-the-feature-map/before-tapped-1280.png, upgrades/side-effects/shots/filter-stands-above-the-feature-map/after-tapped-1280.png. Maturation page before: the search box and the switch stand under the coloured map, on a phone outside the first screen. A tap on the switch leaves every square on the map. After: they stand above the map; after a tap on the switch the map shows only the squares with a white dot. The panel about measurement coverage says in every picture that it cannot be read, because the made-up server gives no answer.

## Member: The filter stands above the feature map, and the map follows it

- **Harm:** on the Maturation page the switch “Only no fix planned” stood below the coloured map. On a phone a person had to scroll to find it, and the map did not change after the tap.
- **Smallest change:** the search box, the switch and the sort choice are drawn before the map, and the map draws the features that the search and the switch leave over.
- **Left out on purpose:** the colours, the legend with the numbers of all features and the explanation of the map, the panel about measurement coverage, and the groups below.

### Summary of the change

In maturation-board.js the tools are placed before the glance section, and the squares and their description come from filterRows with the search and the switch. Two comments lose their numbers, which would no longer be in order.

### Decision-point inventory

None is added. The map uses the filter of the groups, and that follows the same choice as before.

### 1. Over-block

Nothing is held back by this change.

### 2. Under-block

A very long answer sentence could still push the switch below the first screen of a small phone.

### 3. Level-of-abstraction fit

Simplest sound route: the page that draws the board.

### Framework generality

the same on all frameworks. Only the dashboard changes.

### 4. Signal and authority

None. Nobody sees more or less than before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. Every step is decided by code.

### 5. Interactions

The panel about measurement coverage stays above the filter, as it was above the map.

### 6. External surfaces

The order of the parts and the squares on the Maturation page. No route, message or stored record changes.

### 6b. Operator-surface quality

The page opens with its answer in one sentence. The search box, the switch “Only no fix planned” and the sort choice now come before the coloured map. Nothing is added to the page. After a tap on the switch the map shows the matching features only.

### 6c. Delight the user

Somebody who wants to know which features nobody works on finds the switch without scrolling past the map.

1. Clear visual hierarchy: first the answer, then the choices, then the map they act on.
2. One obvious next action: the switch stands on the first screen of a phone.
3. Calm spacing and type: unchanged; the same parts in another order.
4. No internal ids or raw formatting: unchanged.
5. Polish matched across surfaces: phone and computer have the same order.

The pictures show both versions with made-up features in Chrome on 27 December 2026. They do not show a live dashboard or a physical phone. The made-up server gives no answer about measurement coverage, before and after alike.

Maturation page. Phone

- Before: upgrades/side-effects/shots/filter-stands-above-the-feature-map/before-map-390.png

![Before: Maturation page. Phone](shots/filter-stands-above-the-feature-map/before-map-390.png)

- After: upgrades/side-effects/shots/filter-stands-above-the-feature-map/after-map-390.png

![After: Maturation page. Phone](shots/filter-stands-above-the-feature-map/after-map-390.png)

Maturation page. Computer

- Before: upgrades/side-effects/shots/filter-stands-above-the-feature-map/before-map-1280.png

![Before: Maturation page. Computer](shots/filter-stands-above-the-feature-map/before-map-1280.png)

- After: upgrades/side-effects/shots/filter-stands-above-the-feature-map/after-map-1280.png

![After: Maturation page. Computer](shots/filter-stands-above-the-feature-map/after-map-1280.png)

Maturation page after a tap on Only no fix planned. Phone

- Before: upgrades/side-effects/shots/filter-stands-above-the-feature-map/before-tapped-390.png

![Before: Maturation page after a tap on Only no fix planned. Phone](shots/filter-stands-above-the-feature-map/before-tapped-390.png)

- After: upgrades/side-effects/shots/filter-stands-above-the-feature-map/after-tapped-390.png

![After: Maturation page after a tap on Only no fix planned. Phone](shots/filter-stands-above-the-feature-map/after-tapped-390.png)

Maturation page after a tap on Only no fix planned. Computer

- Before: upgrades/side-effects/shots/filter-stands-above-the-feature-map/before-tapped-1280.png

![Before: Maturation page after a tap on Only no fix planned. Computer](shots/filter-stands-above-the-feature-map/before-tapped-1280.png)

- After: upgrades/side-effects/shots/filter-stands-above-the-feature-map/after-tapped-1280.png

![After: Maturation page after a tap on Only no fix planned. Computer](shots/filter-stands-above-the-feature-map/after-tapped-1280.png)

### 7. Multi-machine posture

The page asks for the features of all linked machines, as before.

### 8. Rollback cost

Revert the commit and install. Nothing stored has changed.

### Conclusion

The choice comes before the thing it acts on. Nothing was measured for this record.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer.

### Evidence pointers

tests/unit/console-maturation-board.test.ts. Nothing was measured for this record.

### Seen before

- **Searched:** the page that draws the Maturation board, and the earlier changes to it.
- **Found:** the filter exists and already works on the groups below. The map did not use it.
- **Differs:** no new filter is written; the existing one moves up and the map uses it too.

### Constitution check

One completed run of the constitution check, 113 standards, two possible points, both answered here. Neither changed the code.

- **Could the switch still fall below the first screen?** Yes, with a very long answer sentence on a small phone. In the pictures with made-up features it stands on the first screen at 390 by 844 and at 1280 by 728. Before the change it was outside the first screen on the phone. The change makes this better and does not claim that it holds for every length.
- **Should the picture lead and not the words?** The answer sentence and the coverage panel stood there before and are not part of this change. The map starts one row of controls lower and is still on the first screen at both sizes. In return a tap on the switch now changes the map itself, so the picture shows the choice.

### Second-pass review

**Reviewer:** No Security Stalls. They did not build the change.

**Verdict:** PASS on the code, on 27 December 2026, after one correction.

1. The order is now the answer, the coverage panel, the search box with the switch and the sort choice, then the map.
2. The reader asked for one correction: on a phone the list is out of sight, so a tap on the switch seemed to do nothing, because the map kept every square. The squares and their spoken description now follow the search and the switch together.
3. The headline and the legend keep the numbers of all features. If nothing matches, the description says "No matching features".

**Pictures reviewed (No Security Stalls, 27 December 2026):** upgrades/side-effects/shots/filter-stands-above-the-feature-map/before-map-390.png, upgrades/side-effects/shots/filter-stands-above-the-feature-map/after-map-390.png, upgrades/side-effects/shots/filter-stands-above-the-feature-map/before-map-1280.png, upgrades/side-effects/shots/filter-stands-above-the-feature-map/after-map-1280.png, upgrades/side-effects/shots/filter-stands-above-the-feature-map/after-tapped-390.png, upgrades/side-effects/shots/filter-stands-above-the-feature-map/before-tapped-390.png, upgrades/side-effects/shots/filter-stands-above-the-feature-map/before-tapped-1280.png and upgrades/side-effects/shots/filter-stands-above-the-feature-map/after-tapped-1280.png. All eight were opened by the reviewer. Nothing is cut off or covered. Before the change a tap filtered only the list below, and the map kept every square. After the tap the map shows 13 squares, all with a white dot, on the first screen at both sizes. The legend keeps the numbers of all features.

Tier 1. Runtime file: dashboard/console/maturation-board.js. Test file: tests/unit/console-maturation-board.test.ts.

- **Harm removed.** On the Maturation page the switch “Only no fix planned” stood below the coloured map. On a phone a person had to scroll to find it, and the map did not change after the tap.
- **Smallest change.** The search box, the switch and the sort choice are drawn before the map, and the map draws the features that the search and the switch leave over.
- **Left out on purpose.** The colours, the legend with the numbers of all features and the explanation of the map, the panel about measurement coverage, and the groups below.
- **Over-block and under-block.** The map starts a little lower on the page than before. The numbers on the colour buttons stay those of all features while the map shows fewer.
- **Failure.** If the features cannot be read, the page shows the same message as before.
- **Does the server wait?** No. No request is added.
- **Layer and authority.** None. Nobody sees more or less than before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page asks for the features of all linked machines, as before.
- **External surfaces.** The order of the parts and the squares on the Maturation page. No route, message or stored record changes.
- **Rollback.** Revert the commit and install. Nothing stored has changed.
- LIVE: on with the installation

### Seen before

- **Searched:** the page that draws the Maturation board, and the earlier changes to it.
- **Found:** the filter exists and already works on the groups below. The map did not use it.
- **Differs:** no new filter is written; the existing one moves up and the map uses it too.

### Constitution check

One completed run of the constitution check, 113 standards, two possible points, both answered here. Neither changed the code.

- **Could the switch still fall below the first screen?** Yes, with a very long answer sentence on a small phone. In the pictures with made-up features it stands on the first screen at 390 by 844 and at 1280 by 728. Before the change it was outside the first screen on the phone. The change makes this better and does not claim that it holds for every length.
- **Should the picture lead and not the words?** The answer sentence and the coverage panel stood there before and are not part of this change. The map starts one row of controls lower and is still on the first screen at both sizes. In return a tap on the switch now changes the map itself, so the picture shows the choice.

### Framework generality

the same on all frameworks. Only the dashboard changes.

## Member: The message check knows which text the constitution check read

- **Harm:** on 2026-12-27 a request for an approval was held three times although its constitution check had run. The record of a check carries a short sum of the checked text. The model that reads the message saw the sum, could not compare it, and took the record for a check of another text. A line break at the end of the file was enough to make it a new text. A message without a heading had no name in the records at all, and the rule asked for every run ever made of the text.
- **Smallest change:** the program compares and tells the model in words "exactly the text under review". White space at the end no longer counts. A text without a heading is named by its first line. The newest run counts. No new store, no setting, no further model call.
- **Left out on purpose:** two messages that begin with the same first line share one record, as all messages without a heading did until now. A step in a working guide for agents still asks for every run; it refuses nothing. The design document of this check keeps its December text, which still asks for every run: its stamp vouches for the text that was reviewed then.

### Summary of the change

A request for an approval was held although its constitution check had run: a line break at the end made it another text, and the model compared sums. The program compares now and says it in words, and the newest run counts. Tier 1.

### Decision-point inventory

`is this record a check of exactly this text` — invariant; basis: enumerable-domain; evidence: two sums of the same function are equal or not.
`does the request say what the check found` — judgment-candidate; floor: the newest record of the text is shown with its count and its standards; arbiter: the model of the message check, by meaning, as before; when unsure it does not hold the message.

### What happens to a request whose check was run on its file

Before: the file ended with a line break, the message did not, and the message was held as a text without a check. After: both are one text, and the message goes out. The same holds when the line with the result was added after the check.

### 1. Over-block

Less than before: a line that names what the newest run found is enough, also when earlier runs found something else.

### 2. Under-block

One thing becomes weaker, on purpose: whoever runs the check again until a run comes out clean may now report that run. The model still sees the counts of all runs. A check that did not run, a claim without any record, and an earlier, cleaner run are held as before.

### 3. Level-of-abstraction fit

The sum is compared in the one place that makes and shows the records, so messages and board cards get the same answer.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The rule is shared by the message check and the board cards. The records of all machines are merged as before. The sum of a text that ended with a line break changes once, so its count of runs starts anew.

### 6. External surfaces

An agent that asks for an approval. Its request is held less often. The words of the refusal come from the model as before.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; a request for an approval is held less often

### 7. Multi-machine posture

The records of all machines are merged as before, by name and sum. While machines run different versions, a text with a line break at its end can stand there under two sums; that is how it is today.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One completed run on these records, five possible violations, all answered here. No code changed.

- **Verify the State, Not Its Symbol** (another design could begin with the same first line). Right as a limit. The name only shows the model which record may belong to the message; the words "exactly the text under review" come only from equal sums. A text with a heading has always been found by its heading in the same way.
- **Each Gate Has Its Own Bar** and **Frontier Models Design and Review** (earlier findings can be left out of the request). This is the weakening named above, and it is wanted. The check gives slightly different answers for one unchanged text, so reporting every run made honest requests fail. The model of the message check still sees the counts of all runs and the standards they named.
- **Judgment Within Floors** (somebody may want to report an earlier clean run and explain why the newest one is wrong). Such a request can name what the newest run found and then say why it does not apply. That is allowed.
- **Nothing that mattered is silently lost** (the count of runs starts anew for some texts). Only for a text that ended with white space, and only once. The older entry stays in the record as a run of another text. A text checked after the update has one sum everywhere.

### Conclusion

The model no longer has to guess what a program can compare.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change compares two sums inside checks that already run. It starts and repeats nothing. No registered class names this fault.

### Evidence pointers

tests/unit/spec-approval-constitution-check.test.ts.

### Seen before

- **Searched:** who writes and reads the records of the constitution check, the rule for approvals in the message check, its design text, and the open pull requests.
- **Found:** the rule and the records from November and December 2026. The wish to report every run of a text was our own, not a wish of an owner.
- **Differs:** nothing compared the sums before; the model was left to guess.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading, no run of its own (2026-12-27). The first version came back for one line: a message without a heading had no name in the records, so the ordinary way, first check and then add the line with the result, would still have been refused. The second version was read against the first: only the wanted lines changed, the first-line name has one caller, and both guides say the same as the rule. A second reader, for the rules of outgoing messages, asked for one clearer sentence, which is in. After this reading the author took two edits of the December design document out again, because its stamp vouches for the text that was reviewed then; the code is unchanged.

Tier 1. Runtime files: src/core/specConstitutionCheckLedger.ts and src/core/MessagingToneGate.ts. Test file: tests/unit/spec-approval-constitution-check.test.ts.

- **Harm removed.** On 2026-12-27 a request for an approval was held three times although its constitution check had run. The record of a check carries a short sum of the checked text. The model that reads the message saw the sum, could not compare it, and took the record for a check of another text. A line break at the end of the file was enough to make it a new text. A message without a heading had no name in the records at all, and the rule asked for every run ever made of the text.
- **Smallest change.** The program compares and tells the model in words "exactly the text under review". White space at the end no longer counts. A text without a heading is named by its first line. The newest run counts. No new store, no setting, no further model call.
- **Left out on purpose.** Two messages that begin with the same first line share one record, as all messages without a heading did until now. A step in a working guide for agents still asks for every run; it refuses nothing.
- **In both cases.** Before: the file ended with a line break, the message did not, and the message was held as a text without a check. After: both are one text, and the message goes out. The same holds when the line with the result was added after the check.
- **Over-block.** Less than before: a line that names what the newest run found is enough, also when earlier runs found something else.
- **Under-block.** One thing becomes weaker, on purpose: whoever runs the check again until a run comes out clean may now report that run. The model still sees the counts of all runs. A check that did not run, a claim without any record, and an earlier, cleaner run are held as before.
- **Layer and authority.** The sum is compared in the one place that makes and shows the records, so messages and board cards get the same answer. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The rule is shared by the message check and the board cards. The records of all machines are merged as before. The sum of a text that ended with a line break changes once, so its count of runs starts anew.
- **Multi-machine posture.** The records of all machines are merged as before, by name and sum. While machines run different versions, a text with a line break at its end can stand there under two sums; that is how it is today.
- **External surfaces.** An agent that asks for an approval. Its request is held less often. The words of the refusal come from the model as before.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One completed run on these records, five possible violations, all answered here. No code changed.

- **Verify the State, Not Its Symbol** (another design could begin with the same first line). Right as a limit. The name only shows the model which record may belong to the message; the words "exactly the text under review" come only from equal sums. A text with a heading has always been found by its heading in the same way.
- **Each Gate Has Its Own Bar** and **Frontier Models Design and Review** (earlier findings can be left out of the request). This is the weakening named above, and it is wanted. The check gives slightly different answers for one unchanged text, so reporting every run made honest requests fail. The model of the message check still sees the counts of all runs and the standards they named.
- **Judgment Within Floors** (somebody may want to report an earlier clean run and explain why the newest one is wrong). Such a request can name what the newest run found and then say why it does not apply. That is allowed.
- **Nothing that mattered is silently lost** (the count of runs starts anew for some texts). Only for a text that ended with white space, and only once. The older entry stays in the record as a run of another text. A text checked after the update has one sum everywhere.

### Seen before

- **Searched:** who writes and reads the records of the constitution check, the rule for approvals in the message check, its design text, and the open pull requests.
- **Found:** the rule and the records from November and December 2026. The wish to report every run of a text was our own, not a wish of an owner.
- **Differs:** nothing compared the sums before; the model was left to guess.
