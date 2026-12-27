# Side-Effects Review — Group: the Inbox counts older chats and headings explain themselves

**Version / slug:** `group-inbox-numbers-and-two-headings`

**Change class:** correction — corrects: observed: on 27 December 2026 the Inbox view was read in the code and shown in a browser with invented projects: a project whose conversation was not among the loaded ones was missing from "Working" and "Waiting"; on 27 December 2026 the headings Work and Capacity stood on the Agent page without a word on what they hold — surface: the Inbox view of the Chats page and the Agent page of the dashboard

1. **Harm, one per member:** (1) The Inbox view counted only conversations the page had already loaded, the newest ones. A project that had been waiting for some time was not in the number, so "Waiting" looked shorter than it was. (2) A person looks for the cost of thinking or for a promise and has to open tiles one after the other, because "Work" and "Capacity" do not say what they hold. Seen on the page on 27 December 2026.
2. **Smallest change:** (1) "Working" and "Waiting" also take the projects from the project list that the page has already read, each once. LIVE: on with the installation. (2) One line in the page shows a sentence the page already has, and one line sets its distance. LIVE: on with the installation.
3. **Left out:** (1) "Recent" still shows only loaded conversations; the start view, the way to sort and the "Needs you" list stay. No new request goes to the server. (2) The other sections of the Agent page stay without a sentence, because their headings say enough.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Working and Waiting count project conversations that are not loaded yet | group-inbox-numbers-and-two-headings.md | upgrades/side-effects/inbox-numbers-and-two-headings.eli16.md |
| Two headings carry one sentence each | group-inbox-numbers-and-two-headings.md | upgrades/side-effects/inbox-numbers-and-two-headings.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one counts older project conversations in the Inbox and one explains two headings of the Agent page, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the Inbox a revert does. For the sentences a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A project without a conversation of its own, or one that shares it with another project, is not counted; the Work page shows all projects.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The Inbox decides nothing. A sentence on a page gives no right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. With an incomplete project list the Inbox shows no totals for "Working" and "Waiting", as before. The two sentences are the questions that the pages of these sections show themselves; whoever changes one changes both places.
6. **External surfaces:** The numbers of "Working" and "Waiting" can be higher, and rows can say "Open to see messages"; Two headings of the Agent page have a sentence under them.
7. **Multi-machine posture:** The project list covers all machines the server can read; if it is incomplete, the page says so and shows no totals. The Agent page is the same on every machine that serves the dashboard.
8. **Rollback cost:** revert the commit, or one member's files. The Inbox counts only loaded conversations again; no stored data changes. The two sentences go.

## Framework generality

The Inbox speaks with the server and not with a framework; it is the same for claude-code, codex-cli, gemini-cli or another framework. The Agent page is the same whatever framework the agent runs on.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The Inbox: joined with main, all 1202 cases of the 36 named files pass, none skipped. Without the change exactly the three planned cases fail.
- The Agent page: joined with main, all 19155 cases of the 171 named files pass; three more are switched off in main itself. Without the change exactly the one planned case fails.

## 6b. Operator-surface quality

The Inbox shows more rows and higher numbers. Agent proposes, operator approves: the view counts and shows, and it opens, answers and closes nothing. The Agent page explains two headings with one short question each; every tile stays where it was.

## 6c. Delight the user

The numbers of the Inbox can be trusted. Two headings say what is behind them.

The pictures come from a real browser with invented content.

The Inbox view. Phone:

Before: upgrades/side-effects/shots/inbox-counts-older-project-chats/before-390.png
After: upgrades/side-effects/shots/inbox-counts-older-project-chats/after-390.png

The Inbox view. Computer:

Before: upgrades/side-effects/shots/inbox-counts-older-project-chats/before-1280.png
After: upgrades/side-effects/shots/inbox-counts-older-project-chats/after-1280.png

The Agent page. Phone:

Before: upgrades/side-effects/shots/work-capacity-explained/before-agent-390.png
After: upgrades/side-effects/shots/work-capacity-explained/after-agent-390.png

The Agent page. Computer:

Before: upgrades/side-effects/shots/work-capacity-explained/before-agent-1280.png
After: upgrades/side-effects/shots/work-capacity-explained/after-agent-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The Inbox starts nothing. The sentences start nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The page already held the whole project list; the Inbox did not use it. The two sentences existed on the pages of the sections, but not on the Agent page.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the Inbox; one run for the Agent page), every run completed; every point is answered in the member's record: two possible points for the Inbox, both answered in the record, two points for the Agent page, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/inbox-counts-older-project-chats/before-390.png, upgrades/side-effects/shots/inbox-counts-older-project-chats/after-390.png, upgrades/side-effects/shots/inbox-counts-older-project-chats/before-1280.png, upgrades/side-effects/shots/inbox-counts-older-project-chats/after-1280.png, upgrades/side-effects/shots/work-capacity-explained/before-agent-390.png, upgrades/side-effects/shots/work-capacity-explained/after-agent-390.png, upgrades/side-effects/shots/work-capacity-explained/before-agent-1280.png, upgrades/side-effects/shots/work-capacity-explained/after-agent-1280.png. Inbox before: "Working" 1 and "Waiting" 1. After: "Working" 2 and "Waiting" 4, and the added rows say "Open to see messages" without a time. Nothing is cut off or overlaps at either width. Agent page before: the headings "Work" and "Capacity" stand alone. After: one small sentence stands under each of the two. Nothing is cut off or overlaps at either width.

## Member: The Inbox also counts older project conversations

- **Harm:** the Inbox view counted only conversations the page had already loaded, the newest ones. A project that had been waiting for some time was not in the number, so "Waiting" looked shorter than it was.
- **Smallest change:** "Working" and "Waiting" now also take the projects from the project list that the page has already read, each once.
- **Left out on purpose:** "Recent" still shows only loaded conversations. The start view, the way to sort and the "Needs you" list stay as they are. No new request goes to the server.

### Summary of the change

chats-model.js adds the project rows without loaded details to the two groups, each conversation once, and puts rows without a time behind the others. chats.js hands over the tree of projects it has already built and lets a pinned conversation take part.

### Decision-point inventory

One, by fixed rules: is this project working or waiting? The state comes from the server. No text is interpreted and no model is asked.

### 1. Over-block

None. Nothing is held or refused.

### 2. Under-block

If two projects name the same conversation, or a project names none, it is left out of the numbers instead of being guessed.

### 3. Level-of-abstraction fit

Simplest sound route: the page that already holds both lists.

### Framework generality

The page speaks with the server, not with a framework. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

None. It counts and shows; it opens, answers and closes nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The names follow the same rules as in the Projects view. The conversation of the Chief of Staff stays outside the groups. When a conversation is loaded later, its row is filled and not shown a second time.

### 6. External surfaces

The Inbox view of the Chats page: the numbers of "Working" and "Waiting", and rows that say "Open to see messages".

### 6b. Operator-surface quality

The two numbers stand at the top of the view, and a tap on one opens its rows. A row that is not loaded says what to do: "Open to see messages". It claims no time and no number of new messages. No id and no command is shown, and nothing runs off the side at 390 or 1280 pixels.

### 6c. Delight the user

A project that has been waiting for a long time can no longer slip out of sight.

1. Clear visual hierarchy: the groups with their numbers first, then the rows.
2. One obvious next action: tap a row to read it.
3. Calm spacing and type: the new rows look like the others, only without time and number.
4. No internal ids or raw formatting: names and plain words only.
5. Polish matched across surfaces: phone and computer show the same groups and rows.

The pictures come from the real page in a real browser, against a small server with invented projects.

- Before: upgrades/side-effects/shots/inbox-counts-older-project-chats/before-390.png

![Before. Phone](shots/inbox-counts-older-project-chats/before-390.png)

- Before: upgrades/side-effects/shots/inbox-counts-older-project-chats/before-1280.png

![Before. Computer](shots/inbox-counts-older-project-chats/before-1280.png)

- After: upgrades/side-effects/shots/inbox-counts-older-project-chats/after-390.png

![After. Phone](shots/inbox-counts-older-project-chats/after-390.png)

- After: upgrades/side-effects/shots/inbox-counts-older-project-chats/after-1280.png

![After. Computer](shots/inbox-counts-older-project-chats/after-1280.png)

### 7. Multi-machine posture

The project list covers all machines the server can read. If it is incomplete, the page shows no totals and says so, as before.

### 8. Rollback cost

Revert the commit. No stored data changes.

### Conclusion

The Inbox no longer forgets project conversations only because they are old. Nothing was measured on a live agent. The difference was shown with invented projects.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, no timer and no further request.

### Evidence pointers

tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts. Nothing was measured on a live agent. The difference was shown with invented projects.

### Seen before

- **Searched:** the Inbox view, the project list of the page, the rules for names of conversations, and earlier changes.
- **Found:** the page already holds the whole project list with the state of each project, and already draws rows for projects without loaded details in another view.
- **Not a repeat:** main leaves these projects out; three new cases show it.
- **Honest limit:** shown in a real browser with invented projects, not on a live agent yet.

### Constitution check

One completed run, 113 standards, two possible points, answered here; the code stays, the texts were changed.

- **"Every project" was too wide.** Right. The Inbox is a list of conversations. A project without a conversation, or two projects that name the same one, are not in its numbers; a case checks that. The first version of these texts said "every working and waiting project". They now say which ones are counted and that the project list of the Work page shows all.
- **Not shown on a live agent yet.** Right, and the record says so. Before and after were seen on the real page in a real browser with invented projects. After the installation the numbers of the Inbox are compared once with the project list of our own agent, by counts only. Until then this is not proved live.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole difference on 27 December 2026.

**Verdict:** PASS on the code

1. No conversation stands twice. All rows go through one table, and a loaded conversation always wins over the row made from the project list, so its text, time and number come back as soon as it is loaded. A project named twice is left out.
2. An incomplete project list gives no number for Working or Waiting. The page says so and shows loaded conversations under Recent, as before. A conversation that is not loaded never lands under Recent.
3. Such a row gets no invented time and no number of new messages. It says "Open to see messages" and comes after the rows with a time, by title. A search by source counts here too. Sorted by name, the rows without a time still come last; that is known and fine.
4. Pinned conversations lead inside their group and keep their mark. Pinned ones without project activity lead Recent, as before. The reader ran no tests.

**Pictures reviewed (Dashboard Makeover, which did not write the change):** before-390.png, after-390.png, before-1280.png and after-1280.png, opened by the reviewer of the pictures on 27 December 2026: PASS. Both widths show Working 2 and Waiting 4, then the loaded preview, followed by "Open to see messages" without invented times or badges. One note without a hold: rows without a time are sorted by the whole title, a small picture in front of the name included. The projects in them are invented.

Tier 1. Runtime file: dashboard/console/chats.js, dashboard/console/chats-model.js. Test file: tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts.

- **Harm removed.** The Inbox view counted only conversations the page had already loaded, the newest ones. A project that had been waiting for some time was not in the number, so "Waiting" looked shorter than it was.
- **Smallest change.** "Working" and "Waiting" now also take the projects from the project list that the page has already read, each once.
- **Left out on purpose.** "Recent" still shows only loaded conversations. The start view, the way to sort and the "Needs you" list stay as they are. No new request goes to the server.
- **Over-block and under-block.** Over-block: none. Under-block: a project whose conversation is not clear is not counted.
- **Failure.** With an incomplete project list the page says "Project updates are incomplete" and shows no totals for "Working" and "Waiting", as before.
- **Does the server wait?** No.
- **Layer and authority.** None. It counts and shows; it opens, answers and closes nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The project list covers all machines the server can read. If it is incomplete, the page shows no totals and says so, as before.
- **External surfaces.** The Inbox view of the Chats page: the numbers of "Working" and "Waiting", and rows that say "Open to see messages".
- **Rollback.** Revert the commit. No stored data changes.
- LIVE: on with the installation.

### Seen before

- **Searched:** the Inbox view, the project list of the page, the rules for names of conversations, and earlier changes.
- **Found:** the page already holds the whole project list with the state of each project, and already draws rows for projects without loaded details in another view.
- **Not a repeat:** main leaves these projects out; three new cases show it.
- **Honest limit:** shown in a real browser with invented projects, not on a live agent yet.

### Constitution check

One completed run, 113 standards, two possible points, answered here; the code stays, the texts were changed.

- **"Every project" was too wide.** Right. The Inbox is a list of conversations. A project without a conversation, or two projects that name the same one, are not in its numbers; a case checks that. The first version of these texts said "every working and waiting project". They now say which ones are counted and that the project list of the Work page shows all.
- **Not shown on a live agent yet.** Right, and the record says so. Before and after were seen on the real page in a real browser with invented projects. After the installation the numbers of the Inbox are compared once with the project list of our own agent, by counts only. Until then this is not proved live.

### Framework generality

The page speaks with the server, not with a framework. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.

## Member: The Agent page says what Work and Capacity are about

- **Harm:** a person looks for the cost of thinking or for a promise and has to open tiles one after the other, because “Work” and “Capacity” do not say what they hold. Seen on the page on 27 December 2026.
- **Smallest change:** one line in the page that shows a sentence the page already has, and one line for its distance. No new text, setting or read.
- **Left out on purpose:** the other sections stay without a sentence, because their headings say enough.

### Summary of the change

console.js puts the question of the section under its heading, console.css sets its distance, on the Agent page, for Work and Capacity only.

### Decision-point inventory

Which sections are explained: the two whose word does not say what is inside.

### 1. Over-block

None. Nothing is hidden or refused.

### 2. Under-block

Other headings stay without a sentence. If one of them turns out to be unclear, it can use its own question in the same way.

### 3. Level-of-abstraction fit

Simplest sound route: in the function that builds a section of the Agent page.

### Framework generality

The Agent page has sections with one word as heading. For two of them the word alone does not say what is inside.

### 4. Signal and authority

None. It is a sentence on a page. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The pages of the two sections already show the same sentence as their own title; they do not change.

### 6. External surfaces

The Agent page of the dashboard, in a wide and in a narrow window.

### 6b. Operator-surface quality

The Agent page is a list of doors. The change adds one plain sentence to two of them. No number of a record and no name of a setting is on it. Agent proposes, operator approves: nothing is approved here.

### 6c. Delight the user

The person finds the right door at the first look. The pictures come from a real browser with invented data.

1. Clear visual hierarchy: the heading leads, the sentence is smaller and quieter, the tiles follow.
2. One obvious next action: open a tile.
3. Calm spacing and type: the size and colour are ones the page already uses, and the sentence stands close to its heading, not to the tiles.
4. No internal ids or raw formatting: two plain questions.
5. In a narrow window both sentences fit in one line.

The two sections on the Agent page

- Before: upgrades/side-effects/shots/work-capacity-explained/before-agent-1280.png

![Before: The two sections on the Agent page](shots/work-capacity-explained/before-agent-1280.png)

- After: upgrades/side-effects/shots/work-capacity-explained/after-agent-1280.png

![After: The two sections on the Agent page](shots/work-capacity-explained/after-agent-1280.png)

The same in a narrow window

- Before: upgrades/side-effects/shots/work-capacity-explained/before-agent-390.png

![Before: The same in a narrow window](shots/work-capacity-explained/before-agent-390.png)

- After: upgrades/side-effects/shots/work-capacity-explained/after-agent-390.png

![After: The same in a narrow window](shots/work-capacity-explained/after-agent-390.png)

### 7. Multi-machine posture

The page is the same on every machine that serves the dashboard.

### 8. Rollback cost

Reverting the commit removes the two sentences. No stored data is touched.

### Conclusion

The page says what the two sections hold before one of them is opened. The Agent page is opened once after the installation and both sentences are read there.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No text of its own was added, so none can get out of step.

### Evidence pointers

tests/unit/console-lifecycle.test.ts. The Agent page is opened once after the installation and both sentences are read there.

### Seen before

- **Work** has the sentence “What is being done, and what was promised?” under its heading.
- **Capacity** has “What do I run on, and what does it cost?” under its heading.
- **One source:** the sentences are the questions these two sections show on their own pages. Whoever changes one changes both places.
- **Everything else** on the page stays: tiles, order, links and the other headings.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named two points; each is answered here.

- **At a Glance, detail behind a tap.** The two lines are no detail text. Each is one short question that says what a door leads to, smaller and quieter than the heading, and it fits in one line on a narrow window. The tiles stay the first thing to act on. Hiding the question behind a tap would bring back the harm: the person would have to open something to learn what it is.
- **Verify the State, Not Its Symbol.** Right, and the conclusion was changed for it. It now says only what the case and the pictures show: the page says what the two sections hold before one of them is opened. Whether people choose better is not claimed.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 27 December 2026, read on e8571097863949b651d6e4ecff677896976437c1 and carried on the same day to e8582c9aa91ecff2765c53b35121f796211ae0bf, which adds one line for the distance

- The sentences are the ones the two sections already show as their question on their own pages, so no second text has to be kept true.
- The first pictures showed the sentence close to the tiles and far from its heading. One line of style now puts it close to the heading and leaves the old distance to the tiles.
- **Pictures reviewed (echo-instar-dashboard-makeover):** before-agent-1280.png, before-agent-390.png, after-agent-1280.png, after-agent-390.png; opened by the reviewer, echo-instar-dashboard-makeover, not the author.

Tier 1. Runtime file: dashboard/console/console.js, dashboard/console/console.css. Test file: tests/unit/console-lifecycle.test.ts.

- **Harm removed.** A person looks for the cost of thinking or for a promise and has to open tiles one after the other, because “Work” and “Capacity” do not say what they hold. Seen on the page on 27 December 2026.
- **Smallest change.** One line in the page that shows a sentence the page already has, and one line for its distance. No new text, setting or read.
- **Left out on purpose.** The other sections stay without a sentence, because their headings say enough.
- **Over-block and under-block.** Over-block and under-block: which headings get a sentence.
- **Failure.** The sentence comes with the page itself. If it were missing, the heading would stand alone as before.
- **Does the server wait?** Nobody waits.
- **Layer and authority.** None. It is a sentence on a page. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page is the same on every machine that serves the dashboard.
- **External surfaces.** The Agent page of the dashboard, in a wide and in a narrow window.
- **Rollback.** Reverting the commit removes the two sentences. No stored data is touched.
- LIVE: on with the installation

### Seen before

- **Work** has the sentence “What is being done, and what was promised?” under its heading.
- **Capacity** has “What do I run on, and what does it cost?” under its heading.
- **One source:** the sentences are the questions these two sections show on their own pages. Whoever changes one changes both places.
- **Everything else** on the page stays: tiles, order, links and the other headings.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named two points; each is answered here.

- **At a Glance, detail behind a tap.** The two lines are no detail text. Each is one short question that says what a door leads to, smaller and quieter than the heading, and it fits in one line on a narrow window. The tiles stay the first thing to act on. Hiding the question behind a tap would bring back the harm: the person would have to open something to learn what it is.
- **Verify the State, Not Its Symbol.** Right, and the conclusion was changed for it. It now says only what the case and the pictures show: the page says what the two sections hold before one of them is opened. Whether people choose better is not claimed.

### Framework generality

The Agent page has sections with one word as heading. For two of them the word alone does not say what is inside.
