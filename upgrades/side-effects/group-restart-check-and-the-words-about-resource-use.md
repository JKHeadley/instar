# Side-Effects Review — Group: a part never there does not fail a restart, and a missing figure is not a silent machine

**Version / slug:** `group-restart-check-and-the-words-about-resource-use`

**Change class:** correction — corrects: observed: on 25 and 26 December 2026 the check after a restart ended as failed on a machine that had come back completely, only because three parts were missing that were not there before either; on 27 December 2026 the live Machines page said that all machines had answered, and under two of them "Using Not answering" — surface: the check after a machine restart and the words on the Machines page and in the phone app about how much a machine is using

1. **Harm, one per member:** (1) On 25 and 26 December 2026 one of our machines came back from a restart with everything it had before. The check still ended as failed, because no lifeline, no relay and no tunnel answered. That machine never had them. After a failed check a machine may not restart by itself. (2) The Machines page asks every machine whether it is there and how much it is using. When only the second answer was missing, the page wrote "Using Not answering" under a machine that was there. A person reads that the machine is gone.
2. **Smallest change:** (1) The record from before the restart now also says which of the three worked at any reading since the computer last started. A part that never worked in that time no longer counts against the restart, and its line in the result says so. LIVE: on with the installation. (2) One phrase of the server and one small rule on the page: "Using" stands before figures only, anything else begins with "Resource use:". LIVE: on with the installation.
3. **Left out:** (1) Without a record from before this restart, or with one that does not say, the check is as strict as before. What worked once and is missing after still fails. The server, the restart time and the other agents are judged as before. (2) The state of a machine, which is right, the summary above the list, and why a machine sends no figures.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A part counts as missing before only if the record from before the restart says so | group-restart-check-and-the-words-about-resource-use.md | upgrades/side-effects/restart-check-and-the-words-about-resource-use.eli16.md |
| The word Using stands only before real figures | group-restart-check-and-the-words-about-resource-use.md | upgrades/side-effects/restart-check-and-the-words-about-resource-use.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A restart right after the update, before the new record is written, can still fail once. A part that was switched off on purpose still counts as lost at the next restart. A computer that is gone also shows that its figures are unavailable, under the sentence that it is not answering. That is true and says nothing new.
2. **Under-block:** If one restart loses the tunnel, that check fails. After the next restart the tunnel was missing before too, so that check passes and only names it. The line does not say why the figures are missing, because the server does not pass the reason on.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. The check after a restart is one of several conditions for a restart without a person, and all the others stay as they were. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If the record cannot be read, it counts as no record, and the check is as strict as before. The field for the state keeps its values, so nothing that reads it changes.
6. **External surfaces:** The result of the check can say that a part was missing before the restart too; One phrase in the answer of the server about resource use is different.
7. **Multi-machine posture:** each computer writes and reads only its own record of a restart. The line about resource use is written by the machine that shows the list. Nothing new is copied between machines.
8. **Rollback cost:** revert the commit, or one member's files. No data is converted. The record from before a restart keeps one more line, which an older version ignores.

## Framework generality

The check after a restart and the words about resource use are the same for claude-code, codex-cli and gemini-cli: neither looks at which program runs a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The check after a restart: without the repair, with the new tests, 5 of 24 cases of the test file fail and none was skipped; with it, joined with main, the 146 named files pass: 17761 of 17764 unit cases, 173 integration and 56 end to end. The three left out are voice notes that need a program the test machine does not have.
- The words about resource use: without the repair, with the new tests, 102 of 105 cases of the three test files pass and exactly three fail; with it, joined with main, all 349 cases of the 24 named files pass (266 unit, 33 integration, 50 end to end), none skipped.

## 6b. Operator-surface quality

The line under a machine now fits the headline: a machine that answers is not called silent. It says what is missing, the figures. No record number, route or name of a setting is on the page.

## 6c. Delight the user

Nobody has to wonder whether a computer is gone because one figure is missing.

The pictures come from a real browser with invented machines.

The Machines page. Phone:

Before: upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/before-machines-390.png
After: upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/after-machines-390.png

The Machines page. Computer:

Before: upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/before-machines-1280.png
After: upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/after-machines-1280.png

The detail of a machine. Phone:

Before: upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/before-machine-sheet-390.png
After: upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/after-machine-sheet-390.png

The detail of a machine. Computer:

Before: upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/before-machine-sheet-1280.png
After: upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/after-machine-sheet-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The record is written when it was written before, and the page asks what it asked before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-27).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 27 December 2026 (one run each), every run completed; every point is answered in the member's record: three possible points for the check after a restart, two led to a change of the code and one to a change of the record, two possible points for the words about resource use, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/before-machines-390.png, upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/after-machines-390.png, upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/before-machines-1280.png, upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/after-machines-1280.png, upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/before-machine-sheet-390.png, upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/after-machine-sheet-390.png, upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/before-machine-sheet-1280.png, upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/after-machine-sheet-1280.png. Before: the headline says that all three machines are answering, and the line under one of them says “Using Not answering”; its detail says “Not answering.” After: the line says “Resource use: Figures unavailable”, and the detail says “Figures unavailable.” On the phone the line in sight belongs to another machine and changes from “Using Not recorded there” to “Resource use: Not recorded there”. The machine with figures still says “Using 30% CPU”. Nothing is cut off at either width.

## Member: A part that was missing before a restart does not fail the check after it

- **Harm removed.** On 25 and 26 December 2026 one of our machines came back from a restart with everything it had before. The check still ended as "failed", because no lifeline, no relay and no tunnel answered. That machine never had them. After a failed check a machine is not allowed to restart by itself, so this one could never have done it.
- **Smallest change.** The record from before the restart now also says which of the three worked at any reading since the computer last started. If one of them is missing after the restart and never worked in that time, it no longer counts against the restart. Its line in the result says so. The desktop and the sign-ins were already compared this way.
- **Left out on purpose.** Without a record from before this restart, or with one that does not say, the check is as strict as before. A reading that could not be taken changes nothing in the record; the first one after every start of the server is like that for relay and tunnel. What worked once and is missing after still fails, also if it was down at the last reading. The server itself, the restart time and the other agents are judged as before.

### Over-block and under-block

A record written by the older version does not say which parts worked. A restart right after the update, before the new record is written, can therefore still fail once. A part that worked and was then switched off on purpose still counts as lost at the next restart, as before. In the first half hour after the update the record can say of a lifeline that it never worked, only because it has not reported yet, and nothing yet of relay and tunnel; a restart that is to count waits 35 minutes. If one restart loses the tunnel, that check fails, as it should. After the next restart the tunnel was missing before too, so that check passes and only names it. The desktop is already compared in this way.

### Failure modes

If the record cannot be read, it counts as no record, and the check is as strict as before.

### Class-Closure Declaration

`claim-vs-evidence`: closure guard, a part counts as missing before only if the record from before this restart says that it never worked since the last start. tests/unit/machine-restart-proof.test.ts holds this for all three parts and keeps the strict result without a record.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

Each computer writes and reads only its own record. Nothing is sent to other computers.

### Team posture

There is no new permission. A computer may restart by itself only under all the conditions there were before; this check is one of them.

### Rollback cost

Revert the commit. The record from before a restart keeps one more line; an older version ignores it.

### Seen before

- **Searched:** the history of the file, the open changes on machine maintenance and the design.
- **Found:** the design, which compares the desktop with the time before the restart, and the head comment of the file, which promises it for every part.
- **Differs:** the promise is now kept for the three parts for which it was not.

### Constitutional review

One run on this record on 27 December 2026, completed, three possible findings.

- **Verify the State, Not Its Symbol, a short outage read as "never there".** Right. The first version looked only at the last reading. Now everything that worked at any reading since the last start of the computer stays expected, and a reading that could not be taken excuses nothing.
- **Judgment Within Floors, one picture up to half an hour old decides.** Right, and answered by the same change: one reading cannot excuse a part that worked before. A model is not asked here on purpose, because this check only decides whether the next automatic restart is allowed, and it stays strict when in doubt.
- **Side-Effects Review Gate, "nothing is stored differently".** The record gets one more line. The text on undoing now says so; an older version ignores it.

### Second-pass review

**Reviewer:** No Security Stalls, which did not write the change

Read on 27 December 2026 at head 2ad2805b. Result: PASS for the code. The runs are read separately.

Two earlier heads came before. The first was passed; it looked only at the last reading. The second was refused, and rightly: it counted a reading that could not be taken as "worked". The first reading after every start of the server is of that kind, so the first ordinary start would have undone the repair. Now such a reading changes nothing, and two cases hold that.

Two limits were named and accepted: a restart that is to count waits 35 minutes after the update, and a tunnel lost by one restart counts as missing before at the next one. Both stand above.

### Framework generality

The change is framework-agnostic: the check has no branch on claude-code, codex-cli or gemini-cli.

## Member: A machine without resource figures is not called silent

- **Harm:** the Machines page asks every machine two things: whether it is there, and how much it is using. When only the second answer was missing, the page wrote "Using Not answering" under a machine that was there. A person reads that the machine is gone. The same line also said "Using Not recorded there" and "Using No reading yet". It has been so since November 2026.
- **Smallest change:** one phrase of the server and one small rule on the page: "Using" stands before figures only, anything else begins with "Resource use:".
- **Left out on purpose:** the state of a machine, which is right; the summary above the list; the separate line about restart care; and why a machine sends no figures.

### Summary of the change

summarizeResourceMachines writes "Figures unavailable" for a failed read; "Offline" stays for a machine that is known to be away. usingWords puts "Using" before a line that begins with a figure and "Resource use:" before every other one. The sheet shows the line under its own heading.

### Decision-point inventory

None. Nothing is decided by these words.

### 1. Over-block

Not applicable: nothing is blocked.

### 2. Under-block

The line does not say why the figures are missing. The server does not pass the reason on.

### 3. Level-of-abstraction fit

Simplest sound route: the server words the answer for all readers; the page only adds the two words before it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the dashboard is the same for each.

### 4. Signal and authority

None. The page describes and decides nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model is asked.

### 5. Interactions

Nothing starts, stops or is asked more often.

### 6. External surfaces

One line on the Machines page and one phrase in GET /mobile/resources (`line` of a machine whose reading could not be had). The field `state` keeps its values, so nothing that reads it changes. No route and no setting.

### 6b. Operator-surface quality

The line under a machine now fits the headline: a machine that answers is not called silent. It says what is missing, the figures, and does not guess why. No raw values or ids are added. At 390 pixels nothing runs off the side.

### 6c. Delight the user

Nobody has to wonder whether a computer is gone because one figure is missing.

1. Clear visual hierarchy: the headline says whether the machines answer; the figures stay the quietest line of the card.
2. One obvious next action: none is needed, and nothing looks like an alarm; the detail opens with one tap.
3. Calm spacing and type: the same cards and the same style as before.
4. No internal ids or raw formatting: plain words.
5. Polish matched across surfaces: the page, its sheet and the phone app take the same words from the server.

The pictures show both versions with made-up machines in Chrome on 27 December 2026. They do not show a live dashboard or a physical phone.

The Machines page. Phone

- Before: upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/before-machines-390.png

![Before: The Machines page. Phone](shots/a-machine-without-resource-figures-is-not-called-silent/before-machines-390.png)

- After: upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/after-machines-390.png

![After: The Machines page. Phone](shots/a-machine-without-resource-figures-is-not-called-silent/after-machines-390.png)

The Machines page. Computer

- Before: upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/before-machines-1280.png

![Before: The Machines page. Computer](shots/a-machine-without-resource-figures-is-not-called-silent/before-machines-1280.png)

- After: upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/after-machines-1280.png

![After: The Machines page. Computer](shots/a-machine-without-resource-figures-is-not-called-silent/after-machines-1280.png)

The detail of a machine. Phone

- Before: upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/before-machine-sheet-390.png

![Before: The detail of a machine. Phone](shots/a-machine-without-resource-figures-is-not-called-silent/before-machine-sheet-390.png)

- After: upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/after-machine-sheet-390.png

![After: The detail of a machine. Phone](shots/a-machine-without-resource-figures-is-not-called-silent/after-machine-sheet-390.png)

The detail of a machine. Computer

- Before: upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/before-machine-sheet-1280.png

![Before: The detail of a machine. Computer](shots/a-machine-without-resource-figures-is-not-called-silent/before-machine-sheet-1280.png)

- After: upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/after-machine-sheet-1280.png

![After: The detail of a machine. Computer](shots/a-machine-without-resource-figures-is-not-called-silent/after-machine-sheet-1280.png)

### 7. Multi-machine posture

Each machine reports its own use, as before. A machine with an older version keeps its own page; the line about it is written by the machine that shows the list. Who can see it does not change: the page and the answer of the server are open to the same people as before, and nobody can act through them who could not before.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A missing figure is called a missing figure, and a machine that answers is not called silent. Tried on 27 December 2026 with the real page and the real summary of the server, before and after, with invented machines, and in Chrome at two sizes. No time was measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or question is added.

### Evidence pointers

tests/unit/console-machines.test.ts, tests/unit/mobile-native-capacity-screens.test.ts, tests/integration/mobile-native-capacity-screens.test.ts. Tried on 27 December 2026 with the real page and the real summary of the server, before and after, with invented machines, and in Chrome at two sizes. No time was measured.

### Seen before

- **Searched:** both places that write this line, the page and sheet of the dashboard, the phone app, the specification, every test with these words, and open changes.
- **Found:** the phone app shows the line of the server as it is and reads the state from its own field. So one phrase on the server puts both right.
- **Differs:** another change of the same day made one sentence for a machine that does not answer at all. Here the machine does answer.

### Constitution check

One completed run, 113 standards, two possible points, both answered here. None changed the code; the paper is corrected.

- **Was it proven on the live page?** Not yet, and the paper now says so. The fault was seen on the live page. The repair was tried with the real page and the real summary of the server, with invented machines, and in Chrome at two sizes. One look at the live Machines page follows after the installation. The phone app was not opened: it shows the line of the server as it is, which was read in its code.
- **Who can see it in a team?** The same people as before. The change touches the words of one line; the page, the answer of the server and the rights to them stay as they are.

### Second-pass review

**Reviewer:** No Security Stalls. Not the author.

**Verdict:** PASS on the code, the whole difference read on 27 December 2026. The proof are the runs named in this record.

1. Every line the summary can give was held against the rule for the first figure: figures, "Last read", "No reading yet", "Not recorded there", "Figures unavailable" and "Offline".
2. The sheet of a machine uses the same line. The field for the state, the order of the machines and the headline stay.
3. The longer headline of an older server reads better with the rule too.
4. Two sentences in the documents still said "Not answering"; both are corrected in this change.
5. The routes are covered from end to end by tests/e2e/mobile-native-capacity-screens-alive.test.ts.

**Pictures reviewed (No Security Stalls):** three were opened by the reviewer: after-machines-390.png, after-machines-1280.png and after-machine-sheet-390.png. The other five were opened by the author: before-machines-390.png, before-machines-1280.png, before-machine-sheet-390.png, before-machine-sheet-1280.png and after-machine-sheet-1280.png. Before, the headline says that all three machines are answering while the line under "Laptop" says "Using Not answering"; after, that line says "Resource use: Figures unavailable".

- upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/before-machines-390.png
- upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/before-machines-1280.png
- upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/after-machines-390.png
- upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/after-machines-1280.png
- upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/before-machine-sheet-390.png
- upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/before-machine-sheet-1280.png
- upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/after-machine-sheet-390.png
- upgrades/side-effects/shots/a-machine-without-resource-figures-is-not-called-silent/after-machine-sheet-1280.png

Tier 1. Runtime file: src/server/mobileCapacityRoutes.ts, dashboard/console/machines.js. Test file: tests/unit/console-machines.test.ts, tests/unit/mobile-native-capacity-screens.test.ts, tests/integration/mobile-native-capacity-screens.test.ts.

- **Harm removed.** The Machines page asks every machine two things: whether it is there, and how much it is using. When only the second answer was missing, the page wrote "Using Not answering" under a machine that was there. A person reads that the machine is gone. The same line also said "Using Not recorded there" and "Using No reading yet". It has been so since November 2026.
- **Smallest change.** One phrase of the server and one small rule on the page: "Using" stands before figures only, anything else begins with "Resource use:".
- **Left out on purpose.** The state of a machine, which is right; the summary above the list; the separate line about restart care; and why a machine sends no figures.
- **Over-block and under-block.** A computer that is gone also shows "Resource use: Offline" or "Figures unavailable" under the sentence that it is not answering. That is true and says nothing new.
- **Failure.** If the figures cannot be read, the line says so. No figure is invented and no zero is shown.
- **Does the server wait?** No. The page asks what it asked before.
- **Layer and authority.** None. The page describes and decides nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reports its own use, as before. A machine with an older version keeps its own page; the line about it is written by the machine that shows the list. Who can see it does not change: the page and the answer of the server are open to the same people as before, and nobody can act through them who could not before.
- **External surfaces.** One line on the Machines page and one phrase in GET /mobile/resources (`line` of a machine whose reading could not be had). The field `state` keeps its values, so nothing that reads it changes. No route and no setting.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation

### Seen before

- **Searched:** both places that write this line, the page and sheet of the dashboard, the phone app, the specification, every test with these words, and open changes.
- **Found:** the phone app shows the line of the server as it is and reads the state from its own field. So one phrase on the server puts both right.
- **Differs:** another change of the same day made one sentence for a machine that does not answer at all. Here the machine does answer.

### Constitution check

One completed run, 113 standards, two possible points, both answered here. None changed the code; the paper is corrected.

- **Was it proven on the live page?** Not yet, and the paper now says so. The fault was seen on the live page. The repair was tried with the real page and the real summary of the server, with invented machines, and in Chrome at two sizes. One look at the live Machines page follows after the installation. The phone app was not opened: it shows the line of the server as it is, which was read in its code.
- **Who can see it in a team?** The same people as before. The change touches the words of one line; the page, the answer of the server and the rights to them stay as they are.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the dashboard is the same for each.
