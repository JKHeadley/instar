# Side-Effects Review — Group: a waiting person hears what happens, no false merge stop shows, files open once

**Version / slug:** `group-true-news-and-shorter-waits`

**Change class:** correction — corrects: observed: the server stood still while it opened the same small files hundreds of times in a row; on 29 December 2026 the check on a working session got an empty answer and took a normal footer line for idleness, so it ended itself without a word while a person waited; right after a change of lead the Needs-you list showed “Automatic merging is stopped” although nobody had stopped it — surface: every answer of the server while quotes are read or the list of jobs is made and the progress lines in a chat while a person waits for an answer and the row about merging in the Needs-you list

1. **Harm, one per member:** (1) The server opened the key of every stored quote and the file of every job again each time, although nothing had changed. In the record of slow calls of one evening and night these two were the largest groups of reads. Each one is short, but hundreds in a row held the whole server while the disk was busy. (2) While a person waits for an answer, the server should look at the session after two, five and ten minutes and say what it is doing. The look asked for the window in a form that gets no answer, and it took a line that always stands at the bottom of the screen for the sign of an idle session. The later looks ended by themselves, and the person heard nothing more, also when the session had really stopped. (3) Right after another machine took the lead, the list of things that need the owner showed “Automatic merging is stopped”. Nobody had stopped it, and the owner could do nothing useful. An entry that vanishes by itself teaches people not to trust the list.
2. **Smallest change:** (1) What was read stays in memory together with number, size and times of its file, and only a changed file is opened again. A withdrawn message gets a small mark of its own, which every part of the program on this computer looks for before it uses a key. LIVE: with the installation. (2) The look asks for the right window, and a session that can be interrupted counts as working. A line comes after two and five minutes, then every five minutes up to thirty, then every half hour, each with what is new since the question. LIVE: with the installation. (3) One condition in the source of this row: no row while the new leader cannot tell yet and took the lead less than ten minutes ago. LIVE: with the installation.
3. **Left out:** (1) When the lists are made and how often, the form of the key files and of the job files, and the round every thirty seconds that carries out withdrawals from other computers. (2) The text of the lines still comes from a model and can be clumsy. A number in a line can be too low, because the writer sees only the end of the output. Unattended runs give their own reports and get no such line. (3) The rule that nothing merges while the state is unknown, the takeover itself and the Development page, which goes on showing the waiting state.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Unchanged key and job files are not opened again | group-true-news-and-shorter-waits.md | upgrades/side-effects/true-news-and-shorter-waits.eli16.md |
| A person who waits is told again what has happened meanwhile | group-true-news-and-shorter-waits.md | upgrades/side-effects/true-news-and-shorter-waits.eli16.md |
| No false entry about a merge stop when another machine takes the lead | group-true-news-and-shorter-waits.md | upgrades/side-effects/true-news-and-shorter-waits.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each makes waiting for the agent shorter or what a person reads about it true, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the files read once a revert does, after the look at the withdrawals. For the progress lines a revert does. For the merge row a revert does.

## Side-effects questions

1. **Over-block:** A file that is rewritten with the same number, size and both times would be taken as unchanged. A person may see more lines than in the last weeks, because the later looks work again. A state that stays unknown is shown up to ten minutes later than before.
2. **Under-block:** A withdrawal that cannot be written to the disk at all is known only to the process that made it, until the next start. A session whose screen cannot be read is reported once and not again until something can be read. Without a readable time of the takeover the row shows at once, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Who may see a quote is decided as before. The progress lines start the existing repair of a stalled session once for each standstill and decide nothing else. Turning merging on again still asks for the PIN of the owner. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The files read once belong to the server; no page reads them. The progress lines go to the chat, the row about merging stands in the Needs-you list; neither reads the other. The merge row is a page rule and sends nothing to a chat.
6. **External surfaces:** An empty file with the ending .revoked for each withdrawn key, on the same computer; Progress lines in the chat while a person waits; One row less in the Needs-you list right after a change of lead.
7. **Multi-machine posture:** Each computer remembers its own files, and a withdrawal from another computer is carried out when it arrives. Only the machine that owns the conversation writes progress lines; after a restart it finds the open question in its own history. Only the leading machine answers with this state; an agent with one machine sees no difference.
8. **Rollback cost:** revert the commit, or one member's files. Before a revert of the files read once, every withdrawn key with a .revoked file must stand in the list revoked.json on each computer; the running version completes that list by itself. Without this look the older version would use a withdrawn key again. After a revert the progress lines stop after the first look again; the kept waits are plain files that nobody reads then. After a revert the merge row shows in the first ten minutes again.

## Framework generality

The files read once are the same for every agent program. The progress lines work for Claude and Codex sessions; Gemini and Pi sessions are read the same way without a case of their own. The merge row does not depend on the program a session runs in.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- All 77 test files that touch these places pass joined with the main line; three cases in one of them were skipped, because they need two programs that this computer does not have, and are owed to the full run. Without the change exactly the ten planned cases fail.
- The 166 named test files pass joined with the main line, 19,325 cases. Without the change exactly 44 of the new cases fail; one of them cannot run without it and is no proof.
- The 156 named test files pass joined with the main line, 19,602 cases. Without the change exactly one new case fails, on its assertion.

## 6b. Operator-surface quality

No page for the files read once. No page for the progress lines. One row is missing from the Needs-you list for at most ten minutes.

## 6c. Delight the user

You hear what happens while you wait, you wait less for the disk, and the list of things that need you holds only what is real.

The pictures come from a real browser with invented content.

The first page of an invented agent one minute after a change of lead, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/merge-stop-row-waits-after-lead-change/before-390.png
- After: upgrades/side-effects/shots/merge-stop-row-waits-after-lead-change/after-390.png

- Before: upgrades/side-effects/shots/merge-stop-row-waits-after-lead-change/before-1280.png
- After: upgrades/side-effects/shots/merge-stop-row-waits-after-lead-change/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added; the marks of the progress lines and the round for withdrawals existed. The files read once add no round; the one every thirty seconds existed. The progress lines go on until the answer, at most one every half hour after the first thirty minutes, and none at night for an older question. The merge row compares one time each time the list is read; no loop.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Unchanged key and job files are not opened again: Earlier landed changes: none near. Words searched: thirty, opened, withdrawal, withdrawn, job, withdrawals, key, mark.
  - A person who waits is told again what has happened meanwhile: 2026-12-28 #5547 "The first line while a person waits says only what was seen of the message"; 2026-12-28 #5544 "The message that an autonomous run has stopped is really heard".
  - No false entry about a merge stop when another machine takes the lead: 2026-12-26 #5369 "A Stop of Merging and Held Changes Move With the Lead"; 2026-12-28 #5573 "A New Leader Asks For Tests By Itself"; 2026-12-24 #5133 "A machine takes over a lapsed lead only with a witness".
- **Differs:** The list of withdrawn keys was there; each withdrawal now has a mark of its own beside it. The marks, the writer and the repair of a stalled session were there; the look behind them failed. The row and the time of the takeover were there; the row now waits for the takeover.

## Constitution check

Checked for each change by 30 December 2026 (one check for the files read once; one check for the progress lines; one check for the merge row), every run completed; every point is answered in the member's record: One completed check for the files read once with seven remarks, all answered in its record, One completed check for the progress lines with three remarks, all answered in its record, One completed check for the merge row with three remarks, all answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/merge-stop-row-waits-after-lead-change/before-390.png, upgrades/side-effects/shots/merge-stop-row-waits-after-lead-change/after-390.png, upgrades/side-effects/shots/merge-stop-row-waits-after-lead-change/before-1280.png, upgrades/side-effects/shots/merge-stop-row-waits-after-lead-change/after-1280.png. Before, the box "Needs you" counts 2 and holds the rows "Start the garden plan?" and "Automatic merging is stopped". Now it counts 1 and holds only the question about the garden plan. The rest of the page is the same.

## Member: Unchanged key and job files are not opened again

### Three questions

1. **Harm removed, and how often:** the server opened the key of every stored quote and the file of every job again each time, although nothing had changed. In the record of slow calls of one evening and night these two were the largest groups of reads: each single one is short, but hundreds in a row held the whole server while the disk was busy.
2. **Smallest change:** what was read stays in memory together with number, size and times of its file. Before each use the server looks at the file; only a changed file is opened again. A withdrawn message gets a small mark of its own. Each part of the program on this computer that uses a key looks for the mark first.
3. **Left out on purpose:** when the lists are made and how often; the form of the key files and of the job files; the round every thirty seconds that carries out withdrawals which come from other computers; the check of a job file after it was read.

### What is known and what is inferred

- The look at the file stays: three looks for a key, one for a job file. On a computer at rest three looks took about half the time of opening the file. How much is won on a busy disk is possible, not proven; it is counted after the installation.
- Two changes of the same file in the same instant, with equal size and the file read between them, would look like one. A replaced file gets a new number and is noticed; a key file is never changed, only destroyed.
- What was read stays in memory until the restart: 32 bytes for each key, and the small text of each job file, also when the file is gone. There is no upper limit, because their number is the number of files.
- Two processes that withdraw at the same moment can write the list over each other. The mark of each key counts all the same, and the round every thirty seconds puts the missing one into the list.
- A withdrawal that so far stands only in the record of another computer is carried out by the round every thirty seconds, as before.
- A record of requests that is there and cannot be read keeps all keys closed until it can be read. Single invalid lines in it are different: they are skipped and counted, as before.
- A list of withdrawn keys that stays broken keeps all keys closed until it is repaired. It is written in one piece, so this is not expected.
- If a withdrawal cannot be written and the program ends before the next try, it rests on the record of requests until the next start has read that. In that time another process that already runs does not know of it.
- A withdrawal that cannot be written is tried again every thirty seconds without an end, by the round that was there before: two small writes for each.

### What changes

- `src/intentAlignment/SealedQuotes.ts`: a key stays in memory with the stamp of its file. A withdrawn key gets an empty file of its own, written first; every other store, a linked folder and another process on the same computer see it at the next look, once it is written. The list of withdrawn keys is still written for older versions. While that list cannot be read, no key is used or accepted, and it is never written over.
- `src/intentAlignment/IntentStore.ts`: a record that is there and cannot be read no longer counts as empty. It is read again at the next use and not rewritten meanwhile.
- `src/intentAlignment/runtime.ts`: before the first key is used after a start, the withdrawn messages of the record are carried out. The regular round repeats every withdrawal that is not in the list yet.
- `src/scheduler/AgentMdJobLoader.ts`: the text of a job file stays in memory with the stamp of the file.
- Tests: nine new cases for the keys and one for the job files.

### 1. Over-block

While the list of withdrawn keys or the record of requests cannot be read, keys are refused that nobody withdrew. The quotes are then not shown for that time. The other way round, a withdrawn text would be readable.

### 2. Under-block

Withdrawals from other computers: see the known limits.

### 3. Level-of-abstraction fit

In the two places that open the files. Their callers change nothing.

### 4. Signal vs authority compliance

No new right and no judgement. See docs/signal-vs-authority.md: a withdrawn key is refused by a fixed rule, as before; only the doubtful case is decided more carefully.

### 4b. Judgment-point check

None. A file either has the same stamp or it is opened again; there is no time limit and no guess.

### 5. Interactions

The exchange of keys between computers uses the same store and refuses the same keys. An older version that runs beside this one reads the list, which is still written.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

The agent no longer opens the same small files again and again, and it looks for a recorded withdrawal before it uses a quote. How much shorter its pauses get is counted after the installation.

### Self-action
unbounded-self-action: none. No timer, message or start is added. A withdrawal that was not written is tried again by the round that already exists.

### Simplest robust route
simplestRobustRoute: Required outcome: an unchanged file is opened once, a changed one at once again, and a key whose withdrawal is recorded on this computer is not used again there. Failure prevented: a server that stands still over small files, and a memory that outlives a withdrawal. Ruled out: a memory with a time limit, because a withdrawn key would stay usable until it ends; a memory that is only emptied by the withdrawal itself, because another store or process would not notice; reading in the background, because every caller waits for the answer. Guard: ten cases, which fail without the change.

### 7. Multi-machine posture
machine-local BY DESIGN: machine-local-justification: physical-credential-locality, because keys lie on the disk of each computer and their folder is never copied by the backup. Withdrawals reach other computers through the record they already share, as before.

### Team posture
Who may see a quote is decided before a key is asked for, by the same rights of each person as before; this change neither asks nor widens them. The memory holds keys and no wording. Who may withdraw: unchanged. A withdrawal counts for everybody who shares the agent, on each computer as soon as that computer has it. Without a right, nothing is shown, as before.

### 8. Rollback cost
Before the revert, check the withdrawals on each computer, while this version still runs. In the folder `intent-alignment-keys`, every file named `<id>.revoked` must have its `<id>` in the list `revoked.json`, and the list must open as a valid list. The log must hold no line "a revoke is not completely written yet" that is newer than the last good write. If an entry is missing, the withdrawal is made again first: the round that runs every thirty seconds does that by itself as long as this version runs; if the entry is still missing after a minute, the disk or the list is at fault and is repaired before anything else. A withdrawal in the record of requests that has neither a mark nor an entry is handled the same way. Without this check the old version would use a withdrawn key again.

Revert the commit. New in the folder `intent-alignment-keys`: an empty file `<id>.revoked` for each withdrawn key. It names no person and no text. The key files and `revoked.json` keep their form. An older version ignores the new files and reads the list.

### Seen before

- **Searched:** the landed changes to the key store, the record of requests and the loader of jobs, for "read once", "cache", "revoke" and "stamp"
- **Nearest record:** the landed change "Judging a new message opens a few earlier rows" (29 December 2026): judging opened one key file for each earlier message; since then it opens only the few it uses
- **Found:** the other readers of keys still open every file each time. The landed change "Unchanged records are read once" keeps project records in memory with size, time and identity of their file; the same stamp is used here, with the change time added, because a quick rewrite can leave the others equal
- **Differs:** a key must not be used again once the withdrawal of its message is recorded. So each withdrawal has a file of its own, and doubt closes the keys.

### Constitution check

Run once (30 December 2026, 113 rules checked): seven remarks. No code was changed for them; the paper says more now.
- Verify the State, Not Its Symbol: the stamp holds the number, size and both times of a file. The one case it cannot tell apart is named as a limit; it cannot bring back a key whose withdrawal is recorded, because that has a mark of its own.
- Bounded Blast Radius: the memory grows with the number of files and ends with the program; named as a limit with its size.
- Cross-Store Coherence Is an Invariant: the mark of each key decides, not the list; the regular round completes the list. Named as a limit.
- Least revelation: a withdrawal that cannot be written at all is known only to the process that made it, until the next start. Before this change nobody knew of it. Named as a limit.
- No Unbounded Loops: the round existed before and does two small writes for each withdrawal that is missing; stopping it would leave a withdrawn text readable.
- Bug-Fix Evidence Bar: the paper no longer says that the pauses are gone; it says what is counted after the installation.
- An Instar Agent Always Serves a Team: the paper now says who decides who sees a quote.

### Second-pass review

**Reviewer:** Identity and Security Levels (non-author), 30 December 2026: CODE PASS on the final head after four refused earlier ones. Read: the key store, the record of requests, the wiring at the start and the tests. Run again by the reader with invented keys: failed writes in independent and linked folders, taking a key in again before a repair, completing the older list, and the first use with a record that cannot be read and then can. The full lists of tests were not run by the reader.

The same reader checked the first package: code unchanged, two sentences of the papers corrected on its word (what the note says about withdrawals, and what a revert needs first).

## Member: A person who waits is told again what has happened meanwhile

- **Harm:** while a person waits for an answer, the server should look at the session after two, five and ten minutes and say what it is doing. The look asked the terminal program for a window in a form that it answers with nothing, and it took a line that always stands at the bottom of the screen for the sign of an idle session. Both were seen on 29 December 2026. The later looks therefore ended by themselves, and the person heard nothing more, also when the session had really stopped.
- **Smallest change:** the look asks for the right window. A session that shows it can be interrupted counts as working, not as idle. While the person waits, a line comes after two and five minutes, then every five minutes up to thirty, then every half hour. Each line says only what is new since the question. The answer ends it.
- **Left out on purpose:** the text of the lines still comes from a model and can be clumsy. A number in a line can be too low, because the writer sees only the end of the output. If a window changes its width in the middle of a wait, its lines are wrapped anew and one older sentence can come as new. Unattended runs give their own reports and get no such line. How often the marks come is fixed in the code. A line that is data instead of a sentence is dropped; two edges stay: a plain sentence with a quoted list in square brackets is dropped too, and an unquoted object in the middle of a sentence still gets through.

### Summary of the change

PresenceProxy keeps one wait for each question of a person, looks at fixed marks and compares only output that came after the question. server.ts gives it the right window, the real list of programs, the owner's hour and the message history. NeverSilentWatcher asks before it speaks, so that one line comes at a mark and not two.

### Decision-point inventory

Whether a session stands still is decided by fixed facts: no new output, no running program and no sign that it can be interrupted. The model words what was seen and may tell the person of a clear blockage, but starts nothing. The finding on fixed facts starts no repair by itself: it asks the existing check to look, once for each standstill, and that check gathers its own evidence before it does anything.

### 1. Over-block

Nobody is stopped. A standing session can be handed to the existing repair a little earlier than before, once for each standstill.

### 2. Under-block

A program that runs without doing anything useful counts as running. It is named as a running program, not as progress.

### 3. Level-of-abstraction fit

Simplest sound route: the one watcher that already speaks while a person waits. A second one would speak twice.

### Framework generality

The watch works for claude-code and codex-cli sessions, and the repaired window form is used in both. gemini-cli and pi-cli sessions are read through the same screen reader; no case of their own was added for them.

### 4. Signal and authority

No new authority. The repair of a stalled session exists and is started by the same rules; it is now started once for each standstill. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The medium model words what is new since the question. It is called at most once at a mark, and a fixed sentence stands in when it fails or answers with something unusable. It may also say that the work is stuck when the new output shows a clear blockage. That is only told to the person. The existing repair check is asked on fixed facts alone, never on the word of the model.

### 5. Interactions

The watcher for conversations without an answer asks first whether a line was just said. Two orders of the two at the same minute are tested with the real parts of both. Unattended runs and automatic notices never start a wait.

### 6. External surfaces

Progress lines in the chat while a person waits. No page and no button changes. Each line begins with its mark, such as "2-minute update" or "10-minute check". **What a line can say, word for word.** Most often one sentence written by the model about what is new since the question; it differs each time. The fixed ones are: "Nothing new since 12:30. The test run is still going." and "Nothing new since 12:30. A program is still running.", from half an hour on, with the time of the last look; the same two without their first sentence when the screen did change; "The work has stalled.", "The work appears to have stalled before an answer was sent." and "The session is idle and has not sent an answer."; "I can't tell whether it's still moving." and "I can’t tell what has changed since your message yet."; in the morning "I still have no answer this morning and can’t verify any new progress." and "The work is stalled this morning." The older fixed lines "is still working", "Output has changed" and "I'll stop checking" are gone. The existing notices about a usage limit, a full conversation, one tool that runs very long and a session that has stopped keep their words. **What is not sent.** The same sentence twice in one wait. A second notice about the same standstill, except once in the morning. Anything between 21:00 and 8:00 once the question is two hours old. Anything while the person has asked for quiet, during an unattended run, from a machine that does not own the conversation, or after the answer. A session that is only slow is not called stalled: while a program runs, no further line comes before the half hour if nothing new is seen, and from then on the line says that it still runs. A session paused by a usage limit gets its existing notice and no line about progress.

### 7. Multi-machine posture

Only the machine that owns the conversation speaks, as before. After a restart it finds the open question again in its own message history.

### 8. Rollback cost

Revert the commit. The kept waits are plain files that the older version ignores.

### Conclusion

A waiting person hears again what is happening, told from what is new since the question, one line at a time. Ten lines of a trial on 30 December 2026 were held against the screen of their minute and read by a second session of the same agent. Six real sessions, three with Claude and three with Codex, got invented questions and real work that only reads files; the lines went into a file and to nobody. In a wait of 18 minutes lines came after 2, 5, 10 and 15 minutes, each with something new, also after the window had scrolled. A standstill was told as one. No line called something done that was not. One line said "three more parts" where it had been five: a number can still be too low, because the writer sees only the end of the output. Each mark cost at most one question to the model. In a further trial the same day, with five more sessions, the model answered once with a scrap of data instead of a sentence, one of 374 recorded answers; such an answer is now dropped, and nine invented answers were tried by hand on the final code: six forms of data gave the fixed line, three good sentences came through. The clock ran ten times faster for the lines after 30 and 60 minutes.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One timer for each waiting person, ended by the answer, by the end of the session or by the next question. There is no fixed number of lines: after thirty minutes one comes at most every half hour, none at night for an older question, a standstill is said once, and the person can silence them.

### Evidence pointers

tests/unit/presence-proxy-recheck-delay.test.ts, tests/e2e/presence-proxy.test.ts, tests/unit/PostUpdateMigrator-honestStandbySection.test.ts, tests/unit/PresenceProxy-standby-honesty.test.ts, tests/unit/paste-stuck-detection.test.ts, tests/unit/presence-proxy-ack-and-baseline.test.ts, tests/unit/presence-proxy-idle.test.ts, tests/unit/presence-proxy-replacement-session.test.ts, tests/unit/providers/adapters/openai-codex/agenticSessionHeadless-env.test.ts, tests/unit/telegram-origin/automation-author.test.ts, tests/unit/usage-limit-notice-regression.test.ts. Ten lines of a trial on 30 December 2026 were held against the screen of their minute and read by a second session of the same agent. Six real sessions, three with Claude and three with Codex, got invented questions and real work that only reads files; the lines went into a file and to nobody. In a wait of 18 minutes lines came after 2, 5, 10 and 15 minutes, each with something new, also after the window had scrolled. A standstill was told as one. No line called something done that was not. One line said "three more parts" where it had been five: a number can still be too low, because the writer sees only the end of the output. Each mark cost at most one question to the model. In a further trial the same day, with five more sessions, the model answered once with a scrap of data instead of a sentence, one of 374 recorded answers; such an answer is now dropped, and nine invented answers were tried by hand on the final code: six forms of data gave the fixed line, three good sentences came through. The clock ran ten times faster for the lines after 30 and 60 minutes.

### Seen before

- **Searched:** every place in the program that asks for a terminal window or types into one, the two other watchers that speak while a person waits, and open pull requests.
- **Found:** seven places in the Codex connection used the same loose form and are repaired here. A second watcher could speak at the same minute.
- **Reused:** the existing test for a mere receipt, the existing writer and the existing repair of a stalled session.
- **Not a repeat:** more than forty cases fail without the change.
- **Honest limit:** one further case cannot run at all without the change, because it calls a new function. It is no proof and is not counted.
- **Found in a trial on 29 December:** the writer often put more than one word on its first line, and its true sentence was then thrown away. Ten of ten repeats did so. The first line is now read by its first word, and the question asks for one word only. The same trial showed a second fault: what is new on the screen was looked for from its first line, so nothing was found once the window had scrolled, and a session that worked for 24 minutes got no line after the second minute. Both screens are now laid over each other where they agree. A third one: a line told an announced step as one that was running. Asked ten times with that one screen the smallest model did so seven times, the medium one, asked twenty times, never; it now writes every line.

### Constitution check

One completed run on 29 December 2026 at 17:00 Pacific, 113 standards, three possible points, all answered. None of them says that the change stops the agent or asks it for anything.

- **Do fixed facts alone decide that a session stands still and start a repair (Structure Decides Alone Only on an Exact Match)?** They decide only what is said and that somebody looks. The existing check is asked once for each standstill, gathers its own evidence and decides itself what to do. That check is not changed here. The record now says so.
- **Are the marks limits without a reason (Judgment Within Floors)?** They are a rhythm for telling, not a judgment about the work. Nothing is stopped or refused at a mark. The rhythm was set by the session that looks after the owner's wishes for this feature.
- **Does the timer go on without an end (No Unbounded Loops)?** The observation is right, and the record had said it too kindly. No fixed number of lines exists. The brakes are: at most one line every half hour, none at night for an older question, a standstill said once, silence when the person asks for it, and the end with the answer, the next question or the end of the session. A program that runs for days beside a forgotten question would still bring lines by day.

### Second-pass review

**Reviewer:** Another session of the same agent, on 29 and 30 December 2026. It wrote none of the change, the cases or this record.

**Verdict:** PASS on the code, read, no test file run by the reader

1. The output of a helper program now arrives after the question and before the two-minute look, so the writer has something new to describe.
2. The check of what the writer is given, the reply and the expected result are unchanged by the last correction.
3. The server hands over the same functions as before, after it has been decided which machine speaks.
4. The other edits of the last correction are comments on existing error branches and waits on a test clock.
5. The last correction reads the first word of the writer's first line. A second line wins, a rest of the first line still passes the output checks, and a sentence that merely begins with "Working on" stays a sentence.
6. New output is what stands below the longest run of equal lines of both screens. The reader ran that part alone with made-up screens: ten new lines after a partial scroll, forty after a full one, none on an unchanged screen. A replaced session passes nothing at its first look.
7. Limit named by the reader: a window that is only wrapped anew can present an older sentence once more.
8. Both marks ask the same model, with the existing time limits, call limits and queue. The two options that nobody set are gone. The question says that it holds only the end of the new output, because the code cuts it to 3,000 characters: in 6 of 20 repeats of two recorded questions the model had counted wrongly what was done since the message. With the new words it was none in 20 repeats of the same two questions, and 1 in 20 of two other ones. A wrong count is rarer now, not impossible.

9. Ten lines of a trial on 30 December 2026, read by a further session that wrote none of the change: PASS. They are true, tell what happened since the message and do not repeat. One count was too low, five parts named as three; nothing undone was called done.
10. The last correction drops an answer that is data and lets a good sentence with a brace through. The reader named two edges that stay: a sentence with a quoted list in square brackets is dropped, and an unquoted object in the middle of a sentence gets through. PASS with both named.

Tier 1. Runtime file: src/monitoring/PresenceProxy.ts, src/commands/server.ts, src/monitoring/neverSilent/NeverSilentWatcher.ts, src/monitoring/neverSilent/neverSilentWiring.ts, five files of the Codex connection, src/core/PostUpdateMigrator.ts, src/scaffold/templates.ts. Test file: tests/unit/presence-proxy-recheck-delay.test.ts, tests/e2e/presence-proxy.test.ts, tests/unit/PostUpdateMigrator-honestStandbySection.test.ts, tests/unit/PresenceProxy-standby-honesty.test.ts, tests/unit/paste-stuck-detection.test.ts, tests/unit/presence-proxy-ack-and-baseline.test.ts, tests/unit/presence-proxy-idle.test.ts, tests/unit/presence-proxy-replacement-session.test.ts, tests/unit/providers/adapters/openai-codex/agenticSessionHeadless-env.test.ts, tests/unit/telegram-origin/automation-author.test.ts, tests/unit/usage-limit-notice-regression.test.ts.

- **Harm removed.** While a person waits for an answer, the server should look at the session after two, five and ten minutes and say what it is doing. The look asked the terminal program for a window in a form that it answers with nothing, and it took a line that always stands at the bottom of the screen for the sign of an idle session. Both were seen on 29 December 2026. The later looks therefore ended by themselves, and the person heard nothing more, also when the session had really stopped.
- **Smallest change.** The look asks for the right window. A session that shows it can be interrupted counts as working, not as idle. While the person waits, a line comes after two and five minutes, then every five minutes up to thirty, then every half hour. Each line says only what is new since the question. The answer ends it.
- **Left out on purpose.** The text of the lines still comes from a model and can be clumsy. A number in a line can be too low, because the writer sees only the end of the output. If a window changes its width in the middle of a wait, its lines are wrapped anew and one older sentence can come as new. Unattended runs give their own reports and get no such line. How often the marks come is fixed in the code. A line that is data instead of a sentence is dropped; two edges stay: a plain sentence with a quoted list in square brackets is dropped too, and an unquoted object in the middle of a sentence still gets through.
- **Over-block and under-block.** Over-block: a person may see more lines than in the last weeks, because the later looks work again. Under-block: a session whose screen cannot be read is reported once and not again until something can be read.
- **Failure.** If the screen, the list of programs or the model gives no answer, the line claims nothing. A message history that cannot be read means that nothing is said about a waiting person after a restart.
- **Does the server wait?** The model is called at most once at a mark. The fixed half-hour lines need none. After a restart the history is read once for all open questions, in pieces, so that answers to people go first.
- **Layer and authority.** No new authority. The repair of a stalled session exists and is started by the same rules; it is now started once for each standstill. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that owns the conversation speaks, as before. After a restart it finds the open question again in its own message history.
- **External surfaces.** Progress lines in the chat while a person waits. No page and no button changes. Each line begins with its mark, such as "2-minute update" or "10-minute check". **What a line can say, word for word.** Most often one sentence written by the model about what is new since the question; it differs each time. The fixed ones are: "Nothing new since 12:30. The test run is still going." and "Nothing new since 12:30. A program is still running.", from half an hour on, with the time of the last look; the same two without their first sentence when the screen did change; "The work has stalled.", "The work appears to have stalled before an answer was sent." and "The session is idle and has not sent an answer."; "I can't tell whether it's still moving." and "I can’t tell what has changed since your message yet."; in the morning "I still have no answer this morning and can’t verify any new progress." and "The work is stalled this morning." The older fixed lines "is still working", "Output has changed" and "I'll stop checking" are gone. The existing notices about a usage limit, a full conversation, one tool that runs very long and a session that has stopped keep their words. **What is not sent.** The same sentence twice in one wait. A second notice about the same standstill, except once in the morning. Anything between 21:00 and 8:00 once the question is two hours old. Anything while the person has asked for quiet, during an unattended run, from a machine that does not own the conversation, or after the answer. A session that is only slow is not called stalled: while a program runs, no further line comes before the half hour if nothing new is seen, and from then on the line says that it still runs. A session paused by a usage limit gets its existing notice and no line about progress.
- **Rollback.** Revert the commit. The kept waits are plain files that the older version ignores.
- LIVE: on with the installation.

### Seen before

- **Searched:** every place in the program that asks for a terminal window or types into one, the two other watchers that speak while a person waits, and open pull requests.
- **Found:** seven places in the Codex connection used the same loose form and are repaired here. A second watcher could speak at the same minute.
- **Reused:** the existing test for a mere receipt, the existing writer and the existing repair of a stalled session.
- **Not a repeat:** more than forty cases fail without the change.
- **Honest limit:** one further case cannot run at all without the change, because it calls a new function. It is no proof and is not counted.
- **Found in a trial on 29 December:** the writer often put more than one word on its first line, and its true sentence was then thrown away. Ten of ten repeats did so. The first line is now read by its first word, and the question asks for one word only. The same trial showed a second fault: what is new on the screen was looked for from its first line, so nothing was found once the window had scrolled, and a session that worked for 24 minutes got no line after the second minute. Both screens are now laid over each other where they agree. A third one: a line told an announced step as one that was running. Asked ten times with that one screen the smallest model did so seven times, the medium one, asked twenty times, never; it now writes every line.

### Constitution check

One completed run on 29 December 2026 at 17:00 Pacific, 113 standards, three possible points, all answered. None of them says that the change stops the agent or asks it for anything.

- **Do fixed facts alone decide that a session stands still and start a repair (Structure Decides Alone Only on an Exact Match)?** They decide only what is said and that somebody looks. The existing check is asked once for each standstill, gathers its own evidence and decides itself what to do. That check is not changed here. The record now says so.
- **Are the marks limits without a reason (Judgment Within Floors)?** They are a rhythm for telling, not a judgment about the work. Nothing is stopped or refused at a mark. The rhythm was set by the session that looks after the owner's wishes for this feature.
- **Does the timer go on without an end (No Unbounded Loops)?** The observation is right, and the record had said it too kindly. No fixed number of lines exists. The brakes are: at most one line every half hour, none at night for an older question, a standstill said once, silence when the person asks for it, and the end with the answer, the next question or the end of the session. A program that runs for days beside a forgotten question would still bring lines by day.

### Framework generality

The watch works for claude-code and codex-cli sessions, and the repaired window form is used in both. gemini-cli and pi-cli sessions are read through the same screen reader; no case of their own was added for them.

## Member: No false entry about a merge stop when another machine takes the lead

- **Harm:** right after another machine took the lead, the list of things that need the owner showed “Automatic merging is stopped”. No stop was set. The new leader was still taking over what the old one had held back, and the owner could do nothing useful. An entry that vanishes by itself teaches people not to trust the list.
- **Smallest change:** one condition in the source of this row: no row while the new leader cannot tell yet and took the lead less than ten minutes ago. No new setting, address, store or service.
- **Left out on purpose:** the rule that nothing merges while the state is unknown, the takeover itself, the Development page, which goes on showing the waiting state, and the notice of the takeover.

### Summary of the change

The merging source in needs-model.js returns no row while gate.reason is lead-state-unknown, no rollback and no emergency pause is set, and gate.lead.takenAt is between zero and ten minutes old. Everything else is as before.

### Decision-point inventory

Whether the row about merging shows. Decision point: invariant (one state, two lists and one time, no judgment). The ten minutes are the time the takeover’s own notice already waits for an unknown state; they hold back a row, never a stop, and nothing merges meanwhile.

### 1. Over-block

A state that really needs the owner after a takeover shows up to ten minutes later. Nothing merges in that time, so nothing is lost but these minutes. The Development page shows the waiting state at once.

### 2. Under-block

The home page compares the time of the takeover with the clock of the browser. If that clock is ahead, the row can still appear early.

### 3. Level-of-abstraction fit

Simplest sound route: the source of this one row, because the page of merging itself should go on showing the waiting state.

### Framework generality

Agents that land their own changes can run on several machines. One of them leads. When the lead moves, the new leader first reads whether merging had been stopped. This does not depend on which program runs a session.

### 4. Signal and authority

None is added and none is taken away. Turning merging back on still asks for the PIN of the owner. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The notice of the takeover comes after ten minutes for an unknown state, as before. It does not cover held changes that could not be carried over; for these the row in the list is the sign, and it comes after ten minutes. The rule for stops that an agent set itself is unchanged.

### 6. External surfaces

The row “Automatic merging is stopped” in the Needs-you list and in the count on the home page.

### 6b. Operator-surface quality

The list holds only what the owner has to do. A state that settles itself within minutes is not on it; one that lasts is. No words, buttons or raw values are added. At 390 pixels nothing runs off the side.

### 6c. Delight the user

Whoever opens the page one minute after a change of lead sees the one question that is really theirs, without an alarm that vanishes by itself.

1. Clear visual hierarchy: the number at the top counts only what is on the list, one line per question.
2. One obvious next action: Open details, next to each question.
3. Calm spacing and type: the same card as before with one row less.
4. No internal ids or raw formatting: plain sentences, as before.
5. Polish matched across surfaces: phone and computer show the same.

The pictures show both versions with made-up data in Chrome on 30 December 2026, one minute after another computer took the lead. Whether the row about merging appears comes from the code of each version; the other question is invented. They do not show a live dashboard or a physical phone.

The opened list one minute after a change of lead. Phone

- Before: upgrades/side-effects/shots/merge-stop-row-waits-after-lead-change/before-390.png

![Before: The opened list one minute after a change of lead. Phone](shots/merge-stop-row-waits-after-lead-change/before-390.png)

- After: upgrades/side-effects/shots/merge-stop-row-waits-after-lead-change/after-390.png

![After: The opened list one minute after a change of lead. Phone](shots/merge-stop-row-waits-after-lead-change/after-390.png)

The opened list one minute after a change of lead. Computer

- Before: upgrades/side-effects/shots/merge-stop-row-waits-after-lead-change/before-1280.png

![Before: The opened list one minute after a change of lead. Computer](shots/merge-stop-row-waits-after-lead-change/before-1280.png)

- After: upgrades/side-effects/shots/merge-stop-row-waits-after-lead-change/after-1280.png

![After: The opened list one minute after a change of lead. Computer](shots/merge-stop-row-waits-after-lead-change/after-1280.png)

### 7. Multi-machine posture

Only the leading machine answers with this state. The time of the takeover is its own and survives a restart. An agent with one machine never has a change of lead and sees no difference.

### 8. Rollback cost

Reverting the commit brings back the row in the first ten minutes. No stored data changes.

### Conclusion

A state that settles itself within minutes is not something the owner has to know. One that lasts is. To be looked at after the installation: the entries of the Needs-you list around the next changes of lead. The row must not appear in the first ten minutes unless a stop is set. Needs You makes this look.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The row comes by itself after ten minutes if the state is still open, so nothing that waits for the owner is lost.

### Evidence pointers

tests/unit/console-needs-first-screen.test.ts, tests/unit/merge-lead-handover.test.ts. To be looked at after the installation: the entries of the Needs-you list around the next changes of lead. The row must not appear in the first ten minutes unless a stop is set. Needs You makes this look.

### Seen before

- **Right after a change of lead** the list stays quiet about merging for up to ten minutes.
- **If the state is still unknown after ten minutes**, the row appears as before, because then only the owner can settle it with the PIN.
- **A stop that was really set, or an emergency pause**, shows at once, also right after a change of lead.
- **If held changes cannot be carried over**, the program tries again after five minutes. The ten minutes count from the change of lead and do not begin again.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 30 December 2026, against 113 standards. The run named three points; all are answered here.

- **The ten minutes are a fixed time, not a judgment.** They hold back a row and nothing else: while the state is unknown nothing merges, with or without the row. The program tries a failed carry-over again after five minutes, so its own repair gets one more try before anyone is asked. That the owner is asked at most ten minutes later is a named limit, accepted for this case by the session that reads what reaches the owner.
- **A passed time does not prove that merging was stopped.** The row does not rest on the time. It rests on the state the leader reports, as before; the time only decides from when that state is shown. What the row says, and that the PIN settles it, is unchanged. The list itself is put together on the server and uses the server’s clock. The home page uses the clock of the browser, which is a named limit; it can only make the row appear earlier or later, never invent a state.
- **The look after the installation needs somebody who keeps it.** It stands in the daily check of the Needs-you list, which already runs every day and records every row shown. The first change of lead after the installation is read there, and a false row becomes a new order the same day.

### Second-pass review

**Reviewer:** echo-instar-dashboard-makeover, not the author
**Verdict:** CODE PASS on 30 December 2026, by reading; read on 5f90551b9736ee2d034f3d00f9d629fbab7ee52b

- The first version hid the row beside an emergency pause and beside a time ahead of the clock. Both are corrected, and both have a case.
- Eleven direct checks of the list’s model on the second version passed, among them the last millisecond before ten minutes and ten minutes exactly.
- The third version differs by four test lines only. The second failed try really happens in it, because six minutes are longer than the five-minute wait, and the time of the takeover stays the same.
- A browser clock that is ahead can still show the row early. This limit is named in the paper.
- The reviewer did not run the test files.
- All four pictures were **opened by the reviewer** on 30 December 2026: `upgrades/side-effects/shots/merge-stop-row-waits-after-lead-change/before-390.png`, `upgrades/side-effects/shots/merge-stop-row-waits-after-lead-change/after-390.png`, `upgrades/side-effects/shots/merge-stop-row-waits-after-lead-change/before-1280.png` and `upgrades/side-effects/shots/merge-stop-row-waits-after-lead-change/after-1280.png`. At both widths only “Automatic merging is stopped” disappears, “Start the garden plan?” stays readable with Open details, and the count goes from 2 to 1.

Tier 1. Runtime file: dashboard/console/needs-model.js. Test file: tests/unit/console-needs-first-screen.test.ts, tests/unit/merge-lead-handover.test.ts.

- **Harm removed.** Right after another machine took the lead, the list of things that need the owner showed “Automatic merging is stopped”. No stop was set. The new leader was still taking over what the old one had held back, and the owner could do nothing useful. An entry that vanishes by itself teaches people not to trust the list.
- **Smallest change.** One condition in the source of this row: no row while the new leader cannot tell yet and took the lead less than ten minutes ago. No new setting, address, store or service.
- **Left out on purpose.** The rule that nothing merges while the state is unknown, the takeover itself, the Development page, which goes on showing the waiting state, and the notice of the takeover.
- **Over-block and under-block.** Over-block and under-block: when the row shows late or not.
- **Failure.** If the time of the takeover is missing, empty, unreadable or ahead of the clock, the row shows at once, as before.
- **Does the server wait?** Nobody waits longer. The change compares one time that is already in the answer the list reads; it adds no reading and no model call.
- **Layer and authority.** None is added and none is taken away. Turning merging back on still asks for the PIN of the owner. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the leading machine answers with this state. The time of the takeover is its own and survives a restart. An agent with one machine never has a change of lead and sees no difference.
- **External surfaces.** The row “Automatic merging is stopped” in the Needs-you list and in the count on the home page.
- **Rollback.** Reverting the commit brings back the row in the first ten minutes. No stored data changes.
- LIVE: on with the installation

### Seen before

- **Right after a change of lead** the list stays quiet about merging for up to ten minutes.
- **If the state is still unknown after ten minutes**, the row appears as before, because then only the owner can settle it with the PIN.
- **A stop that was really set, or an emergency pause**, shows at once, also right after a change of lead.
- **If held changes cannot be carried over**, the program tries again after five minutes. The ten minutes count from the change of lead and do not begin again.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 30 December 2026, against 113 standards. The run named three points; all are answered here.

- **The ten minutes are a fixed time, not a judgment.** They hold back a row and nothing else: while the state is unknown nothing merges, with or without the row. The program tries a failed carry-over again after five minutes, so its own repair gets one more try before anyone is asked. That the owner is asked at most ten minutes later is a named limit, accepted for this case by the session that reads what reaches the owner.
- **A passed time does not prove that merging was stopped.** The row does not rest on the time. It rests on the state the leader reports, as before; the time only decides from when that state is shown. What the row says, and that the PIN settles it, is unchanged. The list itself is put together on the server and uses the server’s clock. The home page uses the clock of the browser, which is a named limit; it can only make the row appear earlier or later, never invent a state.
- **The look after the installation needs somebody who keeps it.** It stands in the daily check of the Needs-you list, which already runs every day and records every row shown. The first change of lead after the installation is read there, and a false row becomes a new order the same day.

### Framework generality

Agents that land their own changes can run on several machines. One of them leads. When the lead moves, the new leader first reads whether merging had been stopped. This does not depend on which program runs a session.
