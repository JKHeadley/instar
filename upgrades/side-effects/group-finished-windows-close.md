# Side-Effects Review — Group: finished browser windows close, and the process list is read once

**Version / slug:** `group-finished-windows-close`

**Change class:** correction — corrects: observed: between 2026-12-19 and 2026-12-25 the browser clean-up tried 321 times to read the tabs of a finished browser and never once could, and it closes nothing by design; the server read the whole list of running programs twice in a row for one look at a session; on 25 December 2026 an agent that was asked which projects there are left out running ones — surface: the clean-up of browsers an agent opened and the reading of the list of running programs and the guide of agents

1. **Harm, one per member:** (1) An agent opens browser windows for its tasks and nothing ever closes them; each one holds about 0.9 GB. The clean-up could never read their tabs: 321 tries between 19 and 25 December 2026, all without a result, and even a good reading closed nothing. (2) To see whether a session is working, the server read the list of all running programs twice in a row and stood still for 0.2 to 0.3 seconds each time, as its own record of blocking calls showed on 25 December 2026. (3) An agent that was asked which projects there are left out running projects: the guide row read two places, and projects are recorded in three. Seen once, in a test on 25 December 2026.
2. **Smallest change:** (1) Four lines in the reading, and one ask to quit at the end of the checks that already exist: once, never by force, only on a development agent, and only for a browser that the agent itself recorded opening. One setting (machineMaintenance.browserCare.dryRun) puts it back to only noting. (2) One function that takes the time column out of a list that was read with it. No setting, no new caller, no longer memory. (3) The same row, in its short and its full form, names all three places and says that a quiet topic is never called paused.
3. **Left out:** (1) Forcing a browser that does not quit, browsers nobody recorded opening, every agent that is not a development agent, and the cap on the number of browsers. (2) The one read that remains still blocks. Making every caller wait without blocking touches all of them and is not part of this. (3) A new route that joins the three places, a check on outgoing messages, and any change to the records.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| On a development agent only, asked once and never forced; elsewhere they are only noted | group-finished-windows-close.md | upgrades/side-effects/finished-windows-close.eli16.md |
| The same rows answer both questions; a failed read is still not remembered | group-finished-windows-close.md | upgrades/side-effects/finished-windows-close.eli16.md |
| One guide row in its short and its full form; no route or record changes | group-finished-windows-close.md | upgrades/side-effects/finished-windows-close.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** machineMaintenance.browserCare.dryRun puts the clean-up of browsers back to only noting; the rest needs a revert.

## Side-effects questions

1. **Over-block:** A window with unsaved input, a growing download, a tab that cannot be read, a sign-in repair or a person at the computer stays open, as before.
2. **Under-block:** A browser that does not quit when it is asked stays open; it is asked once and never forced. The one remaining read still holds the server for its length. A project that stands in none of the three places is still missing in the list, and the row asks for one line that says so. Agents that chose the full layout of the guide keep the older row until it is renewed.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** one member gains one act: on a development agent a finished browser is asked to quit, only if the agent itself recorded opening it, and every reading that is unclear keeps it open. No other member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The round of every 15 minutes and its checks stay as they are; only its last step is new. A list read in the background now also answers the question about processor time; a failed read is not remembered, as before. The three places can disagree about the state of a project; the agent shows what is recorded.
6. **External surfaces:** On a development agent a finished browser window quits; the answers of the close script and the guide say what really happens; Nothing outside the server changes; A list of projects holds those of all three places.
7. **Multi-machine posture:** machine-local by design: each machine looks after the browsers in its own list and reads its own programs.
8. **Rollback cost:** revert the commit, or one member's files. The guide and the browser scripts on existing agents are brought up to date by the updater. No stored data changes.

## Framework generality

No difference: the clean-up of browsers and the reading of the process list are the same for an agent on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added. The round of every 15 minutes gets one last step: a finished browser of its own list is asked to quit, once and never by force, only on a development agent; one setting puts it back to only noting.

## Tests

- The browser clean-up: the old code fails exactly the four planned cases, and the other 359 of that run pass; with the change, on this base, 2,012 of 2,012 cases of 94 files pass (1,681 unit, 247 integration, 84 end to end), none skipped.
- The list of programs: the old code fails exactly the four planned cases of 28; with the change 484 of 484 cases of 22 files pass (449 unit, 28 integration, 7 end to end), none skipped.
- The project list: on the old code exactly the one planned case fails; with the change, joined with main, 1,225 of 1,225 cases of 49 files pass (1,166 unit, 45 integration, 14 end to end), none skipped.

## 6b. Operator-surface quality

No new button; the scripts for browsers say what really happens.

## 6c. Delight the user

A finished browser window does not stay in the way.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure guard, for the one ask to quit. No new loop, timer or retry. Each browser is asked once; whether it was asked stands in the same list the round reads, and tests/unit/machine-maintenance-browser-care.test.ts holds that it is never asked again.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: one for the browser clean-up, two possible findings that are answered in its record, one for the process list, 112 standards, one possible point that is answered in its record, one for the project list, 112 standards, two possible points that are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Browsers an agent opened are read and, when finished, asked to quit

- **Harm removed.** An agent opens normal Chrome windows for its tasks, and nothing ever closes them. Each one holds about 0.9 GB. The clean-up runs every 15 minutes and was built to say which ones are finished, but it could never read their tabs: 321 tries between 19 and 25 December 2026, all "unreadable". So the seven days of noting that the design wanted before any closing gave no usable row; the Chief of Staff session said yes without them, and the first day of closing is read row by row instead. Two mistakes in the reading: it asked Chrome for a kind of object called ctab, and Chrome calls it CrTb; and Chrome says "there is no such tab" inside its answer, where nobody looked, so one check asked ten thousand times and took 150 seconds. And even a good reading closed nothing.
- **Smallest change.** Four lines in the reading, and one ask to quit at the end of the checks that already exist. It is asked once and never forced, only on a development agent, and only for a browser the agent itself recorded opening. One setting, `machineMaintenance.browserCare.dryRun: true`, puts it back to only noting.
- **Left out on purpose.** Forcing a browser that does not quit; browsers nobody recorded opening; every other agent, where the clean-up goes on noting only, because the design record keeps acting parts there until its live proofs have passed; and the cap on the number of browsers.

### Over-block and under-block

A finished browser stays open while somebody uses the computer, or when one of its tabs cannot be read, for example a page with a frame in focus. That costs memory and loses nothing. The other way round: if two sessions share one profile and one of them says it is finished, the browser is asked to quit although the other still reads in it, unless that one used it after the word. No typed text is lost, but its page is gone. A page can keep something it never shows as typed input, for example text inside a frame that is not in focus (a frame in focus counts as unreadable and keeps the browser open), or a drawing. The check cannot see that, and Chrome is then asked to quit. The profile, its sign-ins and its cookies stay on disk, and the browser can be opened again.

### Failure modes

If Chrome does not quit, it stays open, is not asked again before the server restarts, and is reported as "asked-did-not-quit". If the process list cannot be read, nothing is asked. If a browser was used again after it was called finished, it no longer counts as finished. Between the last look and the ask lies one short moment in which somebody could start to use the browser; the idle check of five minutes makes that unlikely, not impossible.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, a browser is asked to quit once, never by force, and only one the agent recorded opening, held by tests in tests/unit/machine-maintenance-browser-care.test.ts.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

Every machine looks after its own browsers. The browser scripts are written again on every machine by its own update, so each has the repaired one after it. The closing starts with the server after the update.

### Team posture

There is no new permission.

### Rollback cost

Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** the design record of machine care, the browser scripts, the closing of browsers in earlier changes and open changes that touch them.
- **Found:** the design record plans exactly this closing after a time of noting only; the checks, the list of browsers and the noting were built and landed.
- **Differs:** those changes built the round and left it without hands. This one repairs its eyes and adds the one ask.

### Constitutional review

One run on this record on 25 December 2026, completed, two possible findings.

- **Signal vs. Authority.** Not followed, for this reason: the idle time and the reading of the tabs can only keep a browser open; neither of them ever starts a closing. What makes a browser eligible is a fact the agent wrote down itself: it reported the task finished, the lifetime it declared is over, or its own session is gone. The mechanism is also not an irreversible one: Chrome quits in its ordinary way, the profile with its sign-ins stays on disk, and the page can be opened again. What can be lost is something typed into a frame that is not in focus, in a browser its owner called finished. That is named above, and it is one reason why this stays on development agents until the live proofs have passed.
- **Judgment Within Floors.** Not followed: the five minutes and the round of fifteen minutes are not new; they are the numbers of the approved design record and unchanged here. Asking once is a floor in the safe direction. An unreadable tab keeps the browser open only until the next round, which reads it again, and a browser that is used again is no longer finished; so neither counterexample leads to a closing.

### Second-pass review

**Reviewer:** Ladder Operations, which did not write the change (note 1628bf46)

**Verdict:** Operations, code read 25 December, PASS, confirmed at 16:04 for the final code 9b32c5d1 on the new base (note 76d31787). By reading.

**simplestRobustRoute:** one ask at the end of the round and the checks that already exist; no second program and no new state on disk.

1. Holds: a browser used again after it was called finished stays open. Right before the ask the process, its start time and the list are read once more, and a browser nobody recorded opening is never asked.
2. Holds: every unreadable answer keeps the browser, and the one signal is pinned by its exact text in a test.
3. Brought in line after the reading: the design record and its overview still promised seven days of noting first, and the list of state files still said "watch-only".
4. Owed after the install: the first day's rows of the log are read once, to see whether anything in use was asked.
5. Added after the reading, no behaviour in it: one comment in the server file that names why a refused ask returns "no", and three helper scripts declared again as making no blocking decision, because their contents changed. The change was also moved to a newer base. Later on 25 December it was moved once more, to base 660ecaef, without a conflict and with every changed line the same.

### Framework generality

The change is framework-agnostic: it is about Chrome processes on a Mac and has no branch on claude-code, codex-cli or gemini-cli.

## Member: The server reads the list of programs once instead of twice

Tier 1. Files: src/core/SessionManager.ts, tests/unit/session-manager-hotpath-helpers-async.test.ts, tests/unit/ps-table-max-buffer.test.ts, upgrades/next/one-process-list.md (release note).

- **Harm removed.** The server stood still for 0.2 to 0.3 seconds for a second read of a list it had just read. While main's own check ran, this was its second largest source of blocking.
- **Smallest change.** One function removes the time column from a table that was read with it. No setting, no new caller, no longer memory.
- **Left out on purpose.** Making the probes themselves wait without blocking. That touches every caller; this does not.

### Review

- **Over-block.** Nothing is blocked or refused.
- **Under-block.** The one remaining read still blocks. The pane question to tmux before it stays too.
- **Rows without a time.** The column is only removed where the third field looks like a time (minutes and seconds, with hours, days or fractions where present). A row without one passes unchanged. A time inside a command is never touched, because only the third field is looked at. The heading keeps its extra word; every reader skips the heading.
- **Failure.** A failed read is not remembered, and each probe keeps its own answer, as before.
- **Age of the answer.** The two questions now look at the same moment. Before, they looked at two moments up to two seconds apart. The processor time can come from a list up to two seconds old, as it could before within one pass; it is compared over minutes.
- **The read of names only** (`pid,ppid,comm`) is separate and unchanged, because it must never hold command arguments.
- **The test for the output buffer.** It finds reads of the whole list by the word `command` in the source. The columns now come from a constant, so it would have gone blind. It now also knows a constant or a variable, and it checks that both reads of the session manager are among those it looked at. The blocking one was not seen before.
- **Layer and authority.** See docs/signal-vs-authority.md. No decision changes; the probes only report.
- **Interactions.** A list read in the background now also answers the question about processor time, so that question often needs no blocking read at all.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: each machine reads its own programs.
- **Migration.** None.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** the history of the shared process table and its tests.
- **Found:** two earlier changes, one that remembers a read for two seconds and one that hands the background read to the blocking probes.
- **Differs:** both kept one list per set of columns, and a test held that in place. That test is replaced here, because it described the double read itself.

### Constitution check

One run on the full text, 112 standards, one finding.

- **Scrape/Parser Fixture Realness.** The rows in the tests were written by hand. Right, and changed: one test now reads the real process list of the machine it runs on, checks every row, and compares the row of its own process with what `ps` prints without the time. The hand-written rows stay for the forms with hours and days, which a short run cannot produce.

### Framework generality

The list of running programs is read the same way for every engine; nothing in this change asks which engine a session runs.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: A project list is taken from all three places that hold projects

### Summary of the change

Harm. An agent that was asked which projects there are left out running projects. The guide row reads two places, and projects are recorded in three. Seen once, in a test on December 25.
Smallest change. The same row, in its short and its full form, names all three places and says that a quiet topic is never called paused.
Left out. A new route that joins the three places, a check on outgoing messages, and any change to the records.

### Decision-point inventory

No decision in the program. The guide names one more source and says what the agent must not conclude from silence.

### 1. Over-block

Nothing is blocked.

### 1b. Simplest robust route

Name the third place in the row that already answers this question. Keep.
A new route that joins the three places. Cut: the agent can read three routes, and a new route would be a fourth place to keep right.
Copy every project into one place. Cut: the places serve different pages, and copies drift apart.
A check on outgoing lists. Cut: seen once, and the agent did not know the source.

### 2. Under-block

A project that stands in none of the three places is still missing. The row therefore asks for one line that says so. The three places can disagree about the state of a project; the row does not say which one wins, and the agent shows what is recorded.

### 3. Level-of-abstraction fit

The lookup table exists to name the right source for a question. This is such a question.

### Framework generality

The guide is the same for every framework. An agent without Telegram uses the names of its conversations.

### 4. Signal and authority

No authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new judgment by a model.

### 5. Interactions

The three routes exist and are read only. The short row stays under the limit of 400 characters for one row, and tests/unit/claude-md-core-headroom.test.ts holds the limits.

### 6. External surfaces

What the owner reads after asking for the projects. The access of other people does not change.

### 7. Multi-machine posture

The names still come from all machines of the agent (scope=pool). The three routes answer from the machine that is asked, as before this change.

### 8. Rollback cost

Revert the commit. The next update writes the older row again. No stored data.

### Installed agents

The update writes the core guide and the reference files anew from the template, so no step of its own is needed; tests/unit/migrate-initiative-registry-row.test.ts holds this for the same row. Agents that chose the layout "full" keep the older row until their guide is renewed.

### Conclusion

Tier 1. One row in two forms, reversible with one revert.

### Class-Closure Declaration

No self-triggered action and no agent-authored artifact that the program runs. The new case holds the three places in both forms.

### Evidence pointers

tests/unit/initiative-discoverability.test.ts: both forms name the three places, and the full one forbids calling a quiet topic paused.
On the old code exactly this case fails.
A new session that was given only this row and the routes named projects from all three places and said that others may have no recorded state.

### Seen before

- **Searched:** the lookup table, the migrator, their tests, open and recent changes on the guide.
- **Found:** the change of December 25 that gave the list the names of the Telegram topics, on the same row.
- **Differs:** that change settled the names. This one settles which projects are in the list.

### Constitution check

The change serves the standard Registry First: the guide must name every source that is needed for the answer.
One run on this record on December 25, completed, 112 rules, two possible violations.

- **Judgment within floors.** The first wording of the short row could be read as leaving out a project without a topic. Corrected: only the third place is narrowed to rows with a topic, because it also holds single pieces of work. The full row lists a project without a topic as having none.
- **Migration parity.** Agents that chose the layout "full" keep the older row. That layout is a choice of the owner against the rewriting of the guide.

### Second-pass review

**Reviewer:** Ladder Operations (echo-ladder-operations), who did not write the change

**Verdict:** PASS on the code, by reading (75ed6c3e). Ladder Operations, a session that did not write the change, read the code at e59465ff. The three routes answered on a live server. No type check or test by the reviewer.
