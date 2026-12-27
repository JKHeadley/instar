# Side-Effects Review — Group: one absence is said one way, and the guide quotes no old question

**Version / slug:** `group-one-absence-and-a-right-guide`

**Change class:** correction — corrects: observed: on 26 December 2026, with the real page code and invented machines, the Machines page called a machine that had been silent for three hours one it could not see clearly; the guide every agent reads quotes the notice about a quiet session with a question at its end that the notice no longer asks — surface: the Machines page and the list of machines under the old sessions list and the guide for agents

1. **Harm, one per member:** (1) When a machine does not answer, a person wants to know for how long and whether anything is being done. Most pages say so in one shared sentence. The Machines page and the old sessions list showed a technical state and the time of the last evidence instead, and the Machines page did not know the word with which the server says that a machine does not answer. Reproduced on 26 December 2026 with the real page code; how often somebody was misled was not counted. (2) The guide told every agent that the notice about a quiet session ends with the question whether it should check. The notice asks nothing any more. An agent that explains the notice to a person would say something untrue. Found by reading the guide beside the notice; whether an agent has already said it was not searched for.
2. **Smallest change:** (1) Both pages use the sentence the other pages already use. One line in the route gives the sessions answer the facts for that sentence also for a machine that is known to be away. (2) One sentence is replaced in the two places that write it, and an installed guide that holds exactly the old sentence is corrected at the next update.
3. **Left out:** (1) The phone app, which has its own list, and the words for a machine that was not checked recently. (2) The notice, its watcher, limits and settings. A sentence that somebody has edited stays word for word.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A machine that struggles, or was not checked recently, keeps its own words | group-one-absence-and-a-right-guide.md | upgrades/side-effects/one-absence-and-a-right-guide.eli16.md |
| The notice itself and the watcher stay as they are | group-one-absence-and-a-right-guide.md | upgrades/side-effects/one-absence-and-a-right-guide.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects words that were wrong or missing, and they are independent. One test run serves them. Each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A machine that has just gone silent is shown as before until the server itself notices it.
3. **Level of abstraction:** each change stands in the one place that decides the matter.
4. **Signal vs authority:** no authority changes. The pages describe what the server says, and the guide is a text; neither decides anything. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The sentence names a reconnecting only when the server reports one that runs. Other changes add lines to the same two files; this one touches a line of its own.
6. **External surfaces:** The pooled sessions answer carries its existing field "reach" also for a machine that is known to be away; One sentence in the guide for agents.
7. **Multi-machine posture:** each machine tells what it knows itself about the others, as before; with one machine nothing changes on the pages. Each agent home corrects its own guide at its own update.
8. **Rollback cost:** revert the commit, or one member's files. No data is converted. A guide that was corrected stays corrected and is true either way.

## Framework generality

The pages are the same for claude-code, codex-cli and gemini-cli. The sentence belongs to the guide for claude-code; it is not among those copied for codex-cli and gemini-cli, before and after.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The absence: without the repair 97 of 116 cases of the five test files pass and exactly nineteen fail; with it, joined with main, all 2860 cases of the 161 named files pass (1562 unit, 1075 integration, 223 end to end), and six more are switched off in main itself.
- The guide: without the repair 9 of 10 cases of the test file pass and exactly one fails; with it, joined with main, all 3371 cases of the 343 named files pass (3111 unit, 156 integration, 104 end to end), none skipped.

## 6b. Operator-surface quality

No new button. Two pages show the sentence the others already use. The person sees at once which machine does not answer, for how long, and whether the agent is reconnecting by itself. No raw value or id is added; the word "unreachable" at the edge of the card was there before. At 390 pixels nothing that is added runs off the side.

## 6c. Delight the user

The first question about a silent computer is answered in the headline and the line below it.

The pictures show made-up machines in Chrome on 26 December 2026, no live dashboard and no physical phone. The machine "Attic" was not checked recently and is meant to look as before.

The Machines page. Phone:

Before: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-machines-390.png
After: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-machines-390.png

The Machines page. Computer:

Before: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-machines-1280.png
After: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-machines-1280.png

The detail of a machine. Phone:

Before: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-machine-sheet-390.png
After: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-machine-sheet-390.png

The detail of a machine. Computer:

Before: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-machine-sheet-1280.png
After: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-machine-sheet-1280.png

The old sessions list. Phone:

Before: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-old-list-390.png
After: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-old-list-390.png

The old sessions list. Computer:

Before: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-old-list-1280.png
After: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-old-list-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The sentence about a machine names a reconnecting that runs already and starts none.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each change stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 December 2026 (one run each), every run completed; every point is answered in the member's record: three possible points for the absence, all answered in the text, one possible point for the guide, answered in the text.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the pages), each one opened:** upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-machines-390.png, upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-machines-390.png, upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-machines-1280.png, upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-machines-1280.png, upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-machine-sheet-390.png, upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-machine-sheet-390.png, upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-machine-sheet-1280.png, upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-machine-sheet-1280.png, upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-old-list-390.png, upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-old-list-390.png, upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-old-list-1280.png, upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-old-list-1280.png. Before: the headline speaks of two machines that cannot be seen clearly, and the lines give a time only. After: the headline names the silent machine, and card, detail and old list say for how long and that it is reconnecting. The machine that was not checked recently reads the same in both. In the old list at 390 pixels the menu button covers the connection badge, before and after.

## Member: A machine that does not answer is described the same way on every page

- **Harm:** when a machine does not answer, a person wants to know for how long and whether anything is being done. Most pages say so in one shared sentence. Two did not: the Machines page and the old sessions list showed a technical state and the time of the last evidence. The Machines page also did not know the word with which the server says that a machine does not answer, so it counted a silent machine as one it could not see clearly. Reproduced on 26 December 2026 with the real page code; how often somebody was misled was not counted.
- **Smallest change:** both pages use the sentence that the other pages already use, and their own words for such a machine go. That sentence now also knows a refusal that arrives as a bare status. The Machines page learns the word of the server. The sessions answer carries the facts for that sentence also for a machine that is known to be away and is therefore not asked.
- **Left out on purpose:** the phone app, which has its own list; and the words for a machine that was not checked recently or about which nothing is known. They stay as they are, because they must not read as "not answering".

### Summary of the change

unreachableClause was already the shared sentence. absentRowClause applies it to a machine row of the sessions answer, and only when the server says unreachable or offline, does not call the machine struggling, and sends facts. The Machines page maps the state "unreachable", except for its form "struggling", to not answering. Tier 1.

### Decision-point inventory

One: which machines are described as not answering. The server decides it with its state; quiet and unchecked machines are left out on purpose.

### 1. Over-block

Not applicable: nothing is blocked. A machine that answers only now and then is still called struggling.

### 2. Under-block

A machine that has just gone silent is shown as before until the server itself notices it.

### 3. Level-of-abstraction fit

Simplest sound route: the one shared sentence, called by the two pages that had words of their own.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the dashboard is the same for each.

### 4. Signal and authority

None. The pages describe what the server says and decide nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The sentence names a reconnecting only when the server reports one that runs. Nothing starts, stops or speeds up a repair.

### 6. External surfaces

Two dashboard pages show a different sentence for a machine that does not answer. GET /sessions?scope=pool carries the existing field "reach" also for a machine that is known to be away. Before, only one that was asked in vain had it. No route, setting or text for other states changes.

### 6b. Operator-surface quality

The person sees at once which machine does not answer, for how long, and whether the agent is reconnecting by itself. No raw values or ids are added; the word "unreachable" at the edge of the card was there before. A machine that was not checked recently keeps its own words. At 390 pixels nothing runs off the side.

### 6c. Delight the user

The first question about a silent machine is answered in the headline and the line below it.

1. Clear visual hierarchy: the headline names the machine, the line below says for how long and what is being done.
2. One obvious next action: usually none, and the page says why; the detail opens with one tap.
3. Calm spacing and type: the same cards and the same style as before.
4. No internal ids or raw formatting: plain sentences.
5. Polish matched across surfaces: both pages, phone and computer, use the same sentence as the rest of the dashboard.

The pictures show both versions with made-up machines in Chrome on 26 December 2026. They do not show a live dashboard or a physical phone. In the old sessions list the second machine, "Attic", was not checked recently and is meant to look as before.

The Machines page. Phone

- Before: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-machines-390.png

![Before: The Machines page. Phone](shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-machines-390.png)

- After: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-machines-390.png

![After: The Machines page. Phone](shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-machines-390.png)

The Machines page. Computer

- Before: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-machines-1280.png

![Before: The Machines page. Computer](shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-machines-1280.png)

- After: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-machines-1280.png

![After: The Machines page. Computer](shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-machines-1280.png)

The detail of a machine. Phone

- Before: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-machine-sheet-390.png

![Before: The detail of a machine. Phone](shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-machine-sheet-390.png)

- After: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-machine-sheet-390.png

![After: The detail of a machine. Phone](shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-machine-sheet-390.png)

The detail of a machine. Computer

- Before: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-machine-sheet-1280.png

![Before: The detail of a machine. Computer](shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-machine-sheet-1280.png)

- After: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-machine-sheet-1280.png

![After: The detail of a machine. Computer](shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-machine-sheet-1280.png)

The old sessions list. Phone

- Before: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-old-list-390.png

![Before: The old sessions list. Phone](shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-old-list-390.png)

- After: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-old-list-390.png

![After: The old sessions list. Phone](shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-old-list-390.png)

The old sessions list. Computer

- Before: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-old-list-1280.png

![Before: The old sessions list. Computer](shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/before-old-list-1280.png)

- After: upgrades/side-effects/shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-old-list-1280.png

![After: The old sessions list. Computer](shots/a-machine-that-does-not-answer-is-described-the-same-way-everywhere/after-old-list-1280.png)

### 7. Multi-machine posture

Each machine tells what it knows itself about the others, as before. With one machine nothing changes.

### 8. Rollback cost

Revert the commit. Nothing stored changes its form.

### Conclusion

One absence is said in one way on every page of the dashboard. Tried on 26 December 2026 with the real pages in Chrome and three invented machines, one of them silent for three hours. No time was measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or question is added.

### Evidence pointers

tests/unit/console-machines.test.ts, tests/unit/console-unreachable-model.test.ts, tests/unit/console-sessions.test.ts, tests/unit/dashboard-machineEmptyState.test.ts, tests/integration/sessions-pool-scope.test.ts. Tried on 26 December 2026 with the real pages in Chrome and three invented machines, one of them silent for three hours. No time was measured.

### Seen before

- **Searched:** every place in the dashboard that says something about a machine that does not answer, the words the server uses for its state, the tests of both pages, what has landed on these files, and open changes.
- **Found:** the shared sentence was built in November and is used in eight places. These two were left out. The map of states on the Machines page was older than the words the server sends today, and its tests used only states the server no longer sends.
- **Differs:** nothing new is measured or stored. The sentence, the facts and the reconnecting it names exist already.

### Constitution check

One completed run, 113 standards, three possible points, all answered here. None changed the code.

- **Was it seen on a live dashboard?** No, and the record says so beside the pictures: real pages in Chrome with invented machines. The conclusion is about the sentence the pages show for a given answer of the server, which is what the cases and pictures cover. The first look at a live page follows after the installation.
- **Who may see these facts about a machine?** The same people as before. The answer GET /sessions?scope=pool names each machine with its state and the time it was last seen already, and carries the field "reach" today for a machine that was asked in vain. This change fills the same field for a machine that is known to be away. No reader is added and no rule about readers is touched.
- **Is a sentence under the headline too much for a first look?** The headline names the machine and the colour of the card shows its state, both as before. The line under it was there before too, with a technical state and the time of the last evidence. It is replaced, not added.

### Second-pass review

**Reviewer:** No Security Stalls, which did not build the change and read the code. Machine Stewardship read whether the sentence is the right one and looked at pictures.

**Verdict:** PASS on the code, on 26 December 2026, by reading and by running the changed module with invented machines. The proof are the runs named in this record, not this reading.

1. Both pages use the one shared sentence. Their own words for a machine that does not answer are gone.
2. A struggling machine keeps its own words in both places. The first version called it "not answering" in the old list and "struggling" on the Machines page. Corrected, with a case.
3. A session list refused with a bare status is called a refusal. The first version called such a machine busy, which would never have come true. Corrected once for all pages, with a case for each status.
4. A machine known only from a relayed note keeps the time of that note behind the sentence. The first version lost it. Corrected, with a case on each side.
5. The one line in the route adds a field that exists already, also for a machine that is known to be away. It is read once per request, and nothing new leaves the machine.
6. A machine that was not checked recently, and one about which nothing is known, are never described as not answering.

**Pictures reviewed (No Security Stalls):** all twelve were opened by the reviewer: before-machines-390.png, before-machines-1280.png, after-machines-390.png, after-machines-1280.png, before-machine-sheet-390.png, before-machine-sheet-1280.png, after-machine-sheet-390.png, after-machine-sheet-1280.png, before-old-list-390.png, before-old-list-1280.png, after-old-list-390.png and after-old-list-1280.png. Each matches its name: "before" shows the old words, "after" the new sentence whole. Nothing that this change writes is cut off. In both pictures of the old list at 390 pixels the page's own menu button covers the connection badge; that is the same before and after. The pictures were made before the last text correction; they show a machine reached directly and one not checked recently, and that correction changes neither.

After the runs, 27 December 2026: six cases of the test list are skipped on main itself, before this change. Five need the live screen of a Mac and have nothing to do with it. One measures in a real browser whether the old dashboard page scrolls sideways. This change edits that page, so the same measurement was made by hand in Chrome, before and after the change: at 1280, 768 and 390 pixels the page is not wider than the window.

Tier 1. Runtime file: dashboard/console/unreachable-model.js, dashboard/console/machines-model.js, dashboard/console/machines.js, dashboard/console/sessions-model.js, dashboard/index.html, src/server/routes.ts. Test file: tests/unit/console-machines.test.ts, tests/unit/console-unreachable-model.test.ts, tests/unit/console-sessions.test.ts, tests/unit/dashboard-machineEmptyState.test.ts, tests/integration/sessions-pool-scope.test.ts.

- **Harm removed.** When a machine does not answer, a person wants to know for how long and whether anything is being done. Most pages say so in one shared sentence. Two did not: the Machines page and the old sessions list showed a technical state and the time of the last evidence. The Machines page also did not know the word with which the server says that a machine does not answer, so it counted a silent machine as one it could not see clearly. Reproduced on 26 December 2026 with the real page code; how often somebody was misled was not counted.
- **Smallest change.** Both pages use the sentence that the other pages already use, and their own words for such a machine go. That sentence now also knows a refusal that arrives as a bare status. The Machines page learns the word of the server. The sessions answer carries the facts for that sentence also for a machine that is known to be away and is therefore not asked.
- **Left out on purpose.** The phone app, which has its own list; and the words for a machine that was not checked recently or about which nothing is known. They stay as they are, because they must not read as "not answering".
- **Over-block and under-block.** If the browser cannot load the file with the shared sentence, the old sessions list shows the line it shows today.
- **Failure.** If a fact is missing, the sentence says that it is not known. No length of time is invented.
- **Does the server wait?** No. The facts come with the answers both pages already ask for.
- **Layer and authority.** None. The pages describe what the server says and decide nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine tells what it knows itself about the others, as before. With one machine nothing changes.
- **External surfaces.** Two dashboard pages show a different sentence for a machine that does not answer. GET /sessions?scope=pool carries the existing field "reach" also for a machine that is known to be away. Before, only one that was asked in vain had it. No route, setting or text for other states changes.
- **Rollback.** Revert the commit. Nothing stored changes its form.
- LIVE: on with the installation

### Seen before

- **Searched:** every place in the dashboard that says something about a machine that does not answer, the words the server uses for its state, the tests of both pages, what has landed on these files, and open changes.
- **Found:** the shared sentence was built in November and is used in eight places. These two were left out. The map of states on the Machines page was older than the words the server sends today, and its tests used only states the server no longer sends.
- **Differs:** nothing new is measured or stored. The sentence, the facts and the reconnecting it names exist already.

### Constitution check

One completed run, 113 standards, three possible points, all answered here. None changed the code.

- **Was it seen on a live dashboard?** No, and the record says so beside the pictures: real pages in Chrome with invented machines. The conclusion is about the sentence the pages show for a given answer of the server, which is what the cases and pictures cover. The first look at a live page follows after the installation.
- **Who may see these facts about a machine?** The same people as before. The answer GET /sessions?scope=pool names each machine with its state and the time it was last seen already, and carries the field "reach" today for a machine that was asked in vain. This change fills the same field for a machine that is known to be away. No reader is added and no rule about readers is touched.
- **Is a sentence under the headline too much for a first look?** The headline names the machine and the colour of the card shows its state, both as before. The line under it was there before too, with a technical state and the time of the last evidence. It is replaced, not added.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the dashboard is the same for each.

## Member: The guide for agents describes the notice about a quiet session as it is

- **Harm:** the guide told every agent that the notice about a quiet session ends with the question whether it should check. The notice asks nothing any more. An agent that explains the notice to a person would say something untrue, and it reads the retired question as an example of how to write. Found by reading the guide beside the notice. Whether an agent has already said it was not searched for.
- **Smallest change:** the sentence is replaced in both places by one that says what the notice does. An installed agent whose guide holds exactly the old sentence gets it corrected at the next update.
- **Left out on purpose:** the notice itself, the watcher, its limits and settings, and the rest of the section. A sentence that somebody has edited stays word for word.

### Summary of the change

One sentence in two files and one exact replacement for installed agents. Tier 1.

### Decision-point inventory

One: whether an installed guide holds exactly the old sentence.

### 1. Over-block

Nothing is blocked.

### 2. Under-block

Nothing is blocked. An edited sentence with the old question stays.

### 3. Level-of-abstraction fit

Simplest sound route: the two places that write this section.

### Framework generality

No difference in what the text says. The section is part of the guide for claude-code; it is not among those copied for codex-cli and gemini-cli, before and after.

### 4. Signal and authority

None. It is a text. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Other changes add lines to the same two files; this one touches a line of its own.

### 6. External surfaces

One sentence in the guide for agents.

### 7. Multi-machine posture

None. Each agent home updates its own guide.

### 8. Rollback cost

Revert the commit.

### Conclusion

The guide says what the notice does. Nothing was measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None added: no new timer, no loop, no new stored state.

### Evidence pointers

tests/unit/PostUpdateMigrator-honestProgressMessaging.test.ts. Nothing was measured.

### Seen before

- **Searched:** the source and the documents for every retired question, the notices of the watcher, what has landed, and open changes to the same two files.
- **Found:** the same sentence twice, and nowhere else.
- **Differs:** nothing prior differs.

### Constitution check

One completed run, 113 standards, one possible point, answered here; the code stays.

- **Is it shown by a run that an installed agent gets the right sentence?** Yes, by the runs named in this record, not by reading. The cases take an installed guide with the exact old sentence, run the real update step on it and compare the file: the sentence is corrected once, a second run changes nothing, and a sentence that somebody edited stays word for word. Without the change exactly the named cases fail. The same was tried by hand on a made-up installed agent before the runs.

### Second-pass review

**Reviewer:** No Security Stalls for the code and One Decision Card for the sentence. Neither built the change.

**Verdict:** PASS on the code and YES on the sentence, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The sentence is the same in both files and in the replacement.
2. Only the exact old sentence is changed, and a second run changes nothing.
3. All three wordings of the notice were read: none asks anything.

After the red run, 27 December 2026: one case fails without the change, not two as planned. The other case cannot fail there. It was shown to guard the correction for installed agents by taking only the correction out. The reviewer read that trial and accepted one planned red case.

Tier 1. Runtime file: src/scaffold/templates.ts, src/core/PostUpdateMigrator.ts. Test file: tests/unit/PostUpdateMigrator-honestProgressMessaging.test.ts.

- **Harm removed.** The guide told every agent that the notice about a quiet session ends with the question whether it should check. The notice asks nothing any more. An agent that explains the notice to a person would say something untrue, and it reads the retired question as an example of how to write. Found by reading the guide beside the notice. Whether an agent has already said it was not searched for.
- **Smallest change.** The sentence is replaced in both places by one that says what the notice does. An installed agent whose guide holds exactly the old sentence gets it corrected at the next update.
- **Left out on purpose.** The notice itself, the watcher, its limits and settings, and the rest of the section. A sentence that somebody has edited stays word for word.
- **Over-block and under-block.** None: only the exact old sentence is replaced.
- **Failure.** If the old sentence was edited, it stays, and the agent keeps its own words.
- **Does the server wait?** No.
- **Layer and authority.** None. It is a text. See docs/signal-vs-authority.md.
- **Multi-machine posture.** None. Each agent home updates its own guide.
- **External surfaces.** One sentence in the guide for agents.
- **Rollback.** Revert the commit.
- LIVE: on with the installation

### Seen before

- **Searched:** the source and the documents for every retired question, the notices of the watcher, what has landed, and open changes to the same two files.
- **Found:** the same sentence twice, and nowhere else.
- **Differs:** nothing prior differs.

### Constitution check

One completed run, 113 standards, one possible point, answered here; the code stays.

- **Is it shown by a run that an installed agent gets the right sentence?** Yes, by the runs named in this record, not by reading. The cases take an installed guide with the exact old sentence, run the real update step on it and compare the file: the sentence is corrected once, a second run changes nothing, and a sentence that somebody edited stays word for word. Without the change exactly the named cases fail. The same was tried by hand on a made-up installed agent before the runs.

### Framework generality

No difference in what the text says. The section is part of the guide for claude-code; it is not among those copied for codex-cli and gemini-cli, before and after.
