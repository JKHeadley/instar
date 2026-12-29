# Side-Effects Review — Group: four background checks ask the right thing or do less work

**Version / slug:** `group-four-checks-right-or-lighter`

**Change class:** correction — corrects: observed: in December 2026 no graded practice run had a single passage of the conversation in its quiz, and more than half of the runs ended before any answer; and on 29 December 2026 the search for Node made Homebrew download its package index, 4.6 MB in three seconds, on a computer where it had never installed Node; and in December 2026 a program that only takes pictures of an invented page was refused as a purchase, because the page loads two files of its own; and several monitors started a separate program to read each session, even when the sessions were idle — surface: the share of lost answers of the practice runs, on the context page of the dashboard and in the answer of its route, and people setting up an agent on a computer with Homebrew, and the check that reads a browser command before an agent runs it, and session monitoring

1. **Harm, one per member:** (1) Before an agent may shorten its own long conversation, it practices and is quizzed on what it still knows. The quiz never saw the conversation, so its result could look good although nobody had asked about what would be lost. (2) While looking for Node, setup asked Homebrew where it lies. Where Homebrew had never installed Node, this started a download of its package index and delayed the setup. (3) A program that only took pictures of an invented page was refused as if it spent money. The change that needed the pictures could not be shown to its reader. (4) Several monitors each started a program of their own to read the screen of every session, also when nothing happened there. That is needless work for the computer.
2. **Smallest change:** (1) The passages come from the transcript, from the last shortening up to the beginning of the practice. Up to five more passages get questions from a writer that does not see the note of the session. LIVE: on with the installation, only where practice runs are switched on. (2) Setup looks at the link that Homebrew keeps for Node, in the configured place first and then in the three usual ones. LIVE: on with the installation. (3) The page may load exactly two named files of its own, and only when the program visibly answers every request of that page itself. The record names the condition that was missing. LIVE: on with the installation. (4) Seven routine checks can use one grouped reading. Before anything is typed, stopped or restarted, the session is read directly. LIVE: on with the installation.
3. **Left out:** (1) The summary of an earlier shortening is not asked about. Questions about small details can count as lost although the agent could look them up. (2) If Homebrew is in a place of its own and HOMEBREW_PREFIX is not set, setup finds its Node only through PATH. (3) Every other file name stays refused. Real addresses, payment sites, saved sign-ins and running browsers are refused as before. (4) There is no lasting connection. On a busy computer a slow pass can still need more single readings.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The quiz after a practice shortening asks about the conversation itself | group-four-checks-right-or-lighter.md | upgrades/side-effects/four-checks-right-or-lighter.eli16.md |
| Setup finds Node without starting Homebrew | group-four-checks-right-or-lighter.md | upgrades/side-effects/four-checks-right-or-lighter.eli16.md |
| Pictures of an invented page are not taken for a purchase | group-four-checks-right-or-lighter.md | upgrades/side-effects/four-checks-right-or-lighter.eli16.md |
| Routine screen checks are shared across running sessions | group-four-checks-right-or-lighter.md | upgrades/side-effects/four-checks-right-or-lighter.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each makes a check in the background ask the right thing, or do the same with less work, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the practice quiz a revert does. For the setup a revert does. For the pictures a revert does. For the shared readings a revert does.

## Side-effects questions

1. **Over-block:** A run with more than 40 points to cover is not graded and says so. None: the checks that decide whether a Node can be used are the same. A harmless program that is written differently is still refused, on purpose. A slow pass may leave later sessions without a fresh reading; they are then read one by one.
2. **Under-block:** A passage about which the writer finds nothing to ask gets no question; the record counts such passages. A Homebrew in a place of its own without that setting is not searched. The check reads the visible text only and does not prove that a program is cut off from the network. The rule to ask the owner before spending stays. The trial says nothing certain about a computer under steady load.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No permission changes; the runner reads the transcript of the session it already reads. None. The owner decides about money, as before. The checks right before typing, stopping, ending or restarting a session remain direct. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The limits of ten practice runs a day and 30 minutes for one run stay. More questions make a run longer. The other ways of finding Node are unchanged. The checks for the presence of a person, for browser profiles and for payment sites are unchanged. A missing or old reading never counts as an ended session and never allows a restart.
6. **External surfaces:** The context page and its route show the share of losses on questions written without the note; Setup makes no network request to find Node; None for a person; one more word in the local record beside a refusal; None for a person; the server starts fewer programs.
7. **Multi-machine posture:** A practice run reads the transcript on the computer where the session runs, and its record stays there. Each computer looks at its own places. Each computer reads its own commands and writes its own record. Each server reads only its own sessions; the readings are never copied.
8. **Rollback cost:** revert the commit, or one member's files. Rows written meanwhile stay readable for the older code. No stored data. The next update writes the installed check again in its old form. No stored state.

## Framework generality

Practice runs exist only for sessions of Claude Code, as before. The search for Node is the same for every engine. One generated check, used wherever it was used before. The monitors read the same screen text for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The practice quiz: without the repair but with the new tests, joined with main, on a Linux machine and the Mac mini on 29 December 2026: 118 of 139 cases of the six test files pass and exactly 21 fail. With the repair, joined with main, on the MacBook Pro on 29 December 2026: all 291 cases of the 20 named files pass (271 unit, 11 integration, 9 end to end), none skipped.
- The setup: without the repair but with the new test, joined with main, on the Mac mini on 29 December 2026: 11 of 12 cases of the test file pass and exactly one fails. With the repair, joined with main, on the Mac mini and the MacBook Pro on 29 December 2026: all 887 cases of the 65 named files pass (798 unit, 41 integration, 48 end to end), 1 more is switched off in main itself, before this change: a real gemini-cli one-shot can produce bounded setup narrative.
- The pictures: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 98 of 154 cases of the two test files pass and exactly 56 fail. With the repair, joined with main, on the Mac mini and the MacBook Pro on 29 December 2026: all 1139 cases of the 101 named files pass (417 unit, 299 integration, 423 end to end), 2 more are switched off in main itself, before this change: both open a real Chrome window and run only when somebody asks for that by hand.
- The shared readings: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 142 of 150 cases of the seven test files pass and exactly eight fail. With the repair, joined with main, on the Mac mini and the MacBook Pro on 29 December 2026, taken over two runs: all 1978 cases of the 116 named files pass (1722 unit, 156 integration, 100 end to end), none skipped. In a trial with 58 sleeping sessions the server started that program roughly six to seven times a second instead of about 22 times.

## 6b. Operator-surface quality

The context page of the dashboard: the number of runs that count, the share below it and one more line for questions written without the note. No page changes for the setup. No page changes for the pictures. No page changes for the shared readings.

## 6c. Delight the user

The context page says how many practice runs count, and shows the harder half of the result on its own line.

The pictures come from a real browser with invented content.

The practice runs on the context page, 390 points wide:

- Before: upgrades/side-effects/shots/practice-quiz-reads-the-conversation/before-390.png
- After: upgrades/side-effects/shots/practice-quiz-reads-the-conversation/after-390.png

The same page, 1280 points wide:

- Before: upgrades/side-effects/shots/practice-quiz-reads-the-conversation/before-1280.png
- After: upgrades/side-effects/shots/practice-quiz-reads-the-conversation/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The quiz asks once more for missing questions, as before, and now keeps the first ones. None. None: the check runs once for each command. A pass has a fixed set of sessions, and a shared reading ends after one second.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The quiz existed; only the source of its passages is a different one. The search existed; only its way of asking is a different one. The exception for invented pages existed; one case is added to it. The checks existed; only their reading is shared.

## Constitution check

Checked for each change by 29 December 2026 (one check for the practice quiz; one check for the setup; one check for the pictures; one check for the shared readings), every run completed; every point is answered in the member's record: One completed check for the practice quiz against 113 standards with eight possible points, all answered in its record, One completed check for the setup against 113 standards with two questions, both answered in its record, One completed check for the pictures against 113 standards with five possible points, all answered in its record, One completed check for the shared readings against 113 standards with one question, answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/practice-quiz-reads-the-conversation/before-390.png, upgrades/side-effects/shots/practice-quiz-reads-the-conversation/after-390.png, upgrades/side-effects/shots/practice-quiz-reads-the-conversation/before-1280.png, upgrades/side-effects/shots/practice-quiz-reads-the-conversation/after-1280.png. Before, the page counted all graded runs. Now it says how many count and that earlier ones do not, and a line of its own shows the loss on questions written without the note.

## Member: The quiz after a practice shortening asks about the conversation itself

- **Harm:** the share of lost answers decides whether shortening a conversation is safe enough. The quiz should ask about what would be taken away. It never saw it: finished stretches were looked up in the archive by message numbers, and the archive is written only at a real shortening and mostly holds no such numbers. The quiz could ask only what the summary repeats anyway, so the share could say that nothing is lost although nobody had asked. Other runs ended without a result, because the second request for missing questions threw the first questions away.
- **Smallest change:** the passages now come from the transcript of the conversation: what stands after the last shortening and before the practice began. They are matched to the finished stretches by time. Up to five more passages get questions of their own, written by a call that does not see the note of the session, and their share of losses is shown apart. A second request adds to the first questions. A run without any passage is recorded as not measured and never graded.
- **Left out on purpose:** the archive as a second source: what is only there left the conversation at an earlier shortening, so this one cannot lose it. Also left out: a share for each stretch, because matching by time is good enough to find passages and not good enough to compare stretches. Also left out: questions about the summary of an earlier shortening that still stands in the conversation; the quiz does not see it.

### Summary of the change

Tier 1. readLivePassages streams the transcript, resets at each compact boundary, stops at the entry before the handoff request, drops lock windows and sidechains, scrubs each entry and yields every half million characters. passagesByStretch maps by time. generateProbeQuestions asks twice, once with the notes and once for the independent sample alone, merges a re-ask and has a hard ceiling of 40. GRADER_VERSION is 3; the exit counts only counted folds.

### Decision-point inventory

The model writes the questions, as before. Which passages it sees, how many questions are needed and whether a run counts is decided by fixed rules.

### 1. Over-block

Nothing is blocked. A run with more than 40 points to cover is not graded and says so.

### 2. Under-block

A passage about which the writer finds nothing to ask gets no question; the record counts such passages. If an earlier practice run lost its end mark and its beginning has left the conversation, lines of its note can still be read. The summary of an earlier shortening is not asked about. A key without a known shape that is not in the store of the agent is not recognised by the filter.

### 3. Level-of-abstraction fit

Simplest sound route: the reader is the one place that decides what belongs to the live conversation; the question writer sees only what it returns.

### Framework generality

claude-code only, as before: practice runs exist only for sessions of that engine.

### 4. Signal and authority

No permission changes. The runner reads the transcript of the session it already reads for its size and its note. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The capable model writes the questions instead of the fast one. It decides nothing about a live conversation: practice runs only measure.

### 5. Interactions

The day limit of ten practice runs and the 30-minute limit of a run stay. More questions make a run longer; a run that takes too long ends as aborted. The updater of the short summaries uses the same rule for practice notes, now from one function, with the same result.

### 6. External surfaces

One changed and one new sentence on the context page of the dashboard. The summary route has one more field, the answers to questions written without the note with their share of losses.

### 6b. Operator-surface quality

Two lines on the context page change. The first says how many practice runs count and that earlier ones do not. A new line gives the share of losses on questions written without sight of the note of the session. Nothing can be tapped there and nothing is decided there. Agent proposes, operator approves: this change asks for no approval and touches none.

### 6c. Delight the user

The reader sees at once how many runs stand behind the share, what became of the others, and the harder half of the result on its own line.

1. Clear visual hierarchy: the number of runs first, the share below it, then the share on questions written without the note.
2. One obvious next action: there is none to take, and the last line of the block says that nothing in a live conversation is shrunk.
3. Calm spacing and type: the same list and the same dots, one line more.
4. No internal ids or raw formatting: no name of a model and no version number is shown.
5. On a phone the lines wrap inside the card and nothing runs over the edge.

The pictures show invented numbers.

The practice runs on the context page. Phone

- Before: upgrades/side-effects/shots/practice-quiz-reads-the-conversation/before-390.png

![Before: The practice runs on the context page. Phone](shots/practice-quiz-reads-the-conversation/before-390.png)

- After: upgrades/side-effects/shots/practice-quiz-reads-the-conversation/after-390.png

![After: The practice runs on the context page. Phone](shots/practice-quiz-reads-the-conversation/after-390.png)

The practice runs on the context page. Computer

- Before: upgrades/side-effects/shots/practice-quiz-reads-the-conversation/before-1280.png

![Before: The practice runs on the context page. Computer](shots/practice-quiz-reads-the-conversation/before-1280.png)

- After: upgrades/side-effects/shots/practice-quiz-reads-the-conversation/after-1280.png

![After: The practice runs on the context page. Computer](shots/practice-quiz-reads-the-conversation/after-1280.png)

### 7. Multi-machine posture

Machine-local by design: a practice run reads the transcript on the machine where the session runs, and its record stays there.

### 8. Rollback cost

Revert the commit. No migration. Rows written meanwhile stay readable for the older code.

### Conclusion

The quiz can now find a loss it could not see before. Whether it does so rightly on real conversations is read by somebody else before any run counts. Tried with the real models on three invented conversations with 5, 14 and 26 points to cover: every point got a question. A small model did as well in number but put part of the answer into many questions, so the capable one writes them. An invented transcript of 106 MB was read in 0.13 seconds, and the server was never held for more than 3 milliseconds. After the installation somebody other than the author reads the first real questions and grades before any run counts toward the limit.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or timer. At most ten runs a day with two to four calls for the questions; a passage the writer leaves out is not asked for again. A passage is held in memory only while the run lasts.

### Evidence pointers

tests/unit/fold-passages.test.ts, tests/unit/fold-probe.test.ts, tests/unit/fold-shadow-runner.test.ts, tests/unit/fold-runner-prereqs.test.ts, tests/unit/console-context.test.ts, tests/integration/fold-shadow-route.test.ts, tests/e2e/context-budget-fold-shadow-alive.test.ts. Tried with the real models on three invented conversations with 5, 14 and 26 points to cover: every point got a question. A small model did as well in number but put part of the answer into many questions, so the capable one writes them. An invented transcript of 106 MB was read in 0.13 seconds, and the server was never held for more than 3 milliseconds. After the installation somebody other than the author reads the first real questions and grades before any run counts toward the limit.

### Seen before

- **Searched:** the practice runner, the question writer, the archive and its index, the reader that builds summaries from a transcript, the updater of the short summaries and the record of the practice runs.
- **Found:** the parser of transcript lines, the filter for secrets and the rule that skips earlier practice notes exist; all three are used here. The rule is moved into a function that both places call.
- **Not used:** the reader that builds summaries. It keeps the oldest entries when there are too many and cuts at the other end.
- **Removed:** the lookup in the archive for practice runs.

### Constitution check

One completed run on the text of this record, 113 standards, eight possible points. None changes the code; one is made plainer here.

1. **At most five separate passages (Judgment Within Floors).** The five are a sample, not a list of what matters. Every point the note names is asked about in addition, without that limit. A sample that grows with the length of a conversation would make shares of different runs hard to compare. A missed passage in one run can be drawn in another.
2. **Forty questions at the most.** Above that a run is not graded and says so, with the number of points; it never counts as a good result. The count of such runs is in the record. If it is not small, the limit is wrong and is changed.
3. **Ten practice runs a day and 30 minutes for one.** Both stood before and are not touched. They bound the use of the subscription and the time a copy of a session may run.
4. **No second request for a passage left out.** Tried by the code reader: pressing the writer for a passage it left out yields a question about nothing, and its wrong answer counts as a loss. The omission is counted in the record. When no question came at all, it is asked once more.
5. **The summary of an earlier shortening is not asked about (Verify the State, Not Its Symbol).** Right as a limit, and named above. A favourable share therefore says nothing about what stood only in that summary. The share is one of several conditions and never the only one; before any conversation is shortened for real, somebody reads real cases, and this limit is part of what they are told.
6. **One engine only.** As before; practice runs start from an event only that engine has. Nothing is taken from other engines.
7. **The lines on the page cannot be tapped.** As before for the whole block. The words behind a grade quote a private conversation and are kept in one file on the machine, by decision; a tap would have to open them.

### Second-pass review

**Reviewer:** Claude Builder Three, independent of the author.

**Verdict:** PASS on the code of the whole change, on 5d539ae4 (red e1b8e544). The change was then moved to a newer base, and one test was repaired: 27cf7df2 (red eb6b4648). The reader ran the pick of passages on both versions and passed the code again: only tests/unit/fold-probe.test.ts differs. A case there demanded a fixed distance between the picked passages; it now measures the distance against the passages that may be asked about at all. No source line changed. The reader asked for one thing, and it is in: the new sentence on the page said more than the program knows; it now says that the questions were written without sight of the note. The reader also suggested not to press the writer about a passage it left out on purpose, because that yields a question about nothing; this is in too, with a case.

Before that, the design was reviewed by Opus 5.6: build with changes. All required changes are in. Among them: a stretch that already left the conversation needs no question, a second request adds to the first answer, the separate questions come from a call of their own, and a run without a passage is never graded.

The pictures, in the reader's words: "I opened all four pictures of the page Context, before-390.png, after-390.png, before-1280.png and after-1280.png: the new sentences can be read whole at both widths, nothing is cut off and nothing overlaps."

Tier 1. Runtime file: src/monitoring/foldPassages.ts, src/monitoring/foldProbe.ts, src/monitoring/foldShadowRunner.ts, src/monitoring/foldShadowRunnerBoot.ts, src/monitoring/foldWiringHelpers.ts, src/monitoring/foldShadowLog.ts, src/monitoring/foldGrade.ts, src/monitoring/contextLayers/layerTicker.ts, dashboard/console/context-model.js. Test file: tests/unit/fold-passages.test.ts, tests/unit/fold-probe.test.ts, tests/unit/fold-shadow-runner.test.ts, tests/unit/fold-runner-prereqs.test.ts, tests/unit/console-context.test.ts, tests/integration/fold-shadow-route.test.ts, tests/e2e/context-budget-fold-shadow-alive.test.ts.

- **Harm removed.** The share of lost answers decides whether shortening a conversation is safe enough. The quiz should ask about what would be taken away. It never saw it: finished stretches were looked up in the archive by message numbers, and the archive is written only at a real shortening and mostly holds no such numbers. The quiz could ask only what the summary repeats anyway, so the share could say that nothing is lost although nobody had asked. Other runs ended without a result, because the second request for missing questions threw the first questions away.
- **Smallest change.** The passages now come from the transcript of the conversation: what stands after the last shortening and before the practice began. They are matched to the finished stretches by time. Up to five more passages get questions of their own, written by a call that does not see the note of the session, and their share of losses is shown apart. A second request adds to the first questions. A run without any passage is recorded as not measured and never graded.
- **Left out on purpose.** The archive as a second source: what is only there left the conversation at an earlier shortening, so this one cannot lose it. Also left out: a share for each stretch, because matching by time is good enough to find passages and not good enough to compare stretches. Also left out: questions about the summary of an earlier shortening that still stands in the conversation; the quiz does not see it.
- **Over-block and under-block.** A question about a small detail may be marked as lost although the agent could have looked it up again. The share is an upper limit there, and the kind of each question is kept so that details can be read apart.
- **Failure.** If the transcript cannot be read, is far too large or does not hold the place where the practice began, the run ends as not measured. If the filter fails on a passage, that passage is left out and counted.
- **Does the server wait?** No. The live session is released before anything is read, as before.
- **Layer and authority.** No permission changes. The runner reads the transcript of the session it already reads for its size and its note. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local by design: a practice run reads the transcript on the machine where the session runs, and its record stays there.
- **External surfaces.** One changed and one new sentence on the context page of the dashboard. The summary route has one more field, the answers to questions written without the note with their share of losses.
- **Rollback.** Revert the commit. No migration. Rows written meanwhile stay readable for the older code.
- LIVE: on with the installation, only where practice runs are switched on

### Seen before

- **Searched:** the practice runner, the question writer, the archive and its index, the reader that builds summaries from a transcript, the updater of the short summaries and the record of the practice runs.
- **Found:** the parser of transcript lines, the filter for secrets and the rule that skips earlier practice notes exist; all three are used here. The rule is moved into a function that both places call.
- **Not used:** the reader that builds summaries. It keeps the oldest entries when there are too many and cuts at the other end.
- **Removed:** the lookup in the archive for practice runs.

### Constitution check

One completed run on the text of this record, 113 standards, eight possible points. None changes the code; one is made plainer here.

1. **At most five separate passages (Judgment Within Floors).** The five are a sample, not a list of what matters. Every point the note names is asked about in addition, without that limit. A sample that grows with the length of a conversation would make shares of different runs hard to compare. A missed passage in one run can be drawn in another.
2. **Forty questions at the most.** Above that a run is not graded and says so, with the number of points; it never counts as a good result. The count of such runs is in the record. If it is not small, the limit is wrong and is changed.
3. **Ten practice runs a day and 30 minutes for one.** Both stood before and are not touched. They bound the use of the subscription and the time a copy of a session may run.
4. **No second request for a passage left out.** Tried by the code reader: pressing the writer for a passage it left out yields a question about nothing, and its wrong answer counts as a loss. The omission is counted in the record. When no question came at all, it is asked once more.
5. **The summary of an earlier shortening is not asked about (Verify the State, Not Its Symbol).** Right as a limit, and named above. A favourable share therefore says nothing about what stood only in that summary. The share is one of several conditions and never the only one; before any conversation is shortened for real, somebody reads real cases, and this limit is part of what they are told.
6. **One engine only.** As before; practice runs start from an event only that engine has. Nothing is taken from other engines.
7. **The lines on the page cannot be tapped.** As before for the whole block. The words behind a grade quote a private conversation and are kept in one file on the machine, by decision; a tap would have to open them.

### Framework generality

claude-code only, as before: practice runs exist only for sessions of that engine.

## Member: Setup finds Node without starting Homebrew

- **Harm:** Looking for Node could cause Homebrew to download its package index even when it had never installed Node.
- **Smallest change:** Check the Node link under the configured Homebrew prefix and the three standard installation directories.
- **Left out on purpose:** If Homebrew is in a custom location and HOMEBREW_PREFIX is unset, setup no longer asks Homebrew where it lives. Node can still be found through PATH when its bin directory is there.

### Summary of the change

Check the Node link under the configured Homebrew prefix and the three standard installation directories.

### Decision-point inventory

Check the Node link under the configured Homebrew prefix and the three standard installation directories.

### 1. Over-block

The existing compatibility checks still choose which Node binary the agent can use.

### 2. Under-block

If Homebrew is in a custom location and HOMEBREW_PREFIX is unset, setup no longer asks Homebrew where it lives. Node can still be found through PATH when its bin directory is there.

### 3. Level-of-abstraction fit

Simplest sound route: The existing compatibility checks still choose which Node binary the agent can use.

### Framework generality

Setup finds Node without starting Homebrew.

### 4. Signal and authority

The existing compatibility checks still choose which Node binary the agent can use. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The test puts a fake brew first on PATH and uses a custom prefix with a space in its name. It checks that brew never starts and that the saved candidate list includes the Node link.

### 6. External surfaces

People setting up an agent on a computer with Homebrew.

### 7. Multi-machine posture

Each computer checks its own installation paths. It never sends these paths to a peer.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Check the Node link under the configured Homebrew prefix and the three standard installation directories. One observed lookup took three seconds and downloaded 4.6 MB. A full run triggered five downloads. The next full run after installation will be checked for those requests.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One observed lookup took three seconds and downloaded 4.6 MB. A full run triggered five downloads. The next full run after installation will be checked for those requests.

### Evidence pointers

tests/unit/agent-robustness.test.ts. One observed lookup took three seconds and downloaded 4.6 MB. A full run triggered five downloads. The next full run after installation will be checked for those requests.

### Seen before

- **Searched:** src/commands/setup.ts
- **Who calls it:** People setting up an agent on a computer with Homebrew.
- **Reused:** Check the Node link under the configured Homebrew prefix and the three standard installation directories.
- **Not used:** If Homebrew is in a custom location and HOMEBREW_PREFIX is unset, setup no longer asks Homebrew where it lives. Node can still be found through PATH when its bin directory is there.

### Constitution check

The review checked 113 standards and raised two questions.

- Judgment Within Floors. Setup checks the configured absolute prefix before the standard locations and still checks every directory on PATH. A custom installation outside those locations with neither setting may go undiscovered. Searching arbitrary directories would add work and could select an unrelated installation. The setup guide in this change names the custom prefix setting. Existing compatibility checks still apply.
- No Deferrals. The automated case checks the download trigger directly. It records whether setup invokes the fake Homebrew command and checks the candidate file. Machine Stewardship owns the follow-up under S2371 on the first full run after landing. It will compare the number of package index downloads caused by this lookup with the five seen before the change. The expected count is zero.

### Second-pass review

**Reviewer:** Claude Builder Three
**Verdict:** PASS on the code.

The reviewer checked the discovery order, native module compatibility checks, test isolation and custom installation limit.

Tier 1. Runtime file: src/commands/setup.ts. Test file: tests/unit/agent-robustness.test.ts.

- **Harm removed.** Looking for Node could cause Homebrew to download its package index even when it had never installed Node.
- **Smallest change.** Check the Node link under the configured Homebrew prefix and the three standard installation directories.
- **Left out on purpose.** If Homebrew is in a custom location and HOMEBREW_PREFIX is unset, setup no longer asks Homebrew where it lives. Node can still be found through PATH when its bin directory is there.
- **Over-block and under-block.** The existing compatibility checks still choose which Node binary the agent can use. If Homebrew is in a custom location and HOMEBREW_PREFIX is unset, setup no longer asks Homebrew where it lives. Node can still be found through PATH when its bin directory is there.
- **Failure.** When the link is absent, setup continues with the available candidates. A relative prefix is ignored.
- **Does the server wait?** The change introduces no new network request or timer.
- **Layer and authority.** The existing compatibility checks still choose which Node binary the agent can use. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer checks its own installation paths. It never sends these paths to a peer.
- **External surfaces.** People setting up an agent on a computer with Homebrew.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

### Seen before

- **Searched:** src/commands/setup.ts
- **Who calls it:** People setting up an agent on a computer with Homebrew.
- **Reused:** Check the Node link under the configured Homebrew prefix and the three standard installation directories.
- **Not used:** If Homebrew is in a custom location and HOMEBREW_PREFIX is unset, setup no longer asks Homebrew where it lives. Node can still be found through PATH when its bin directory is there.

### Constitution check

The review checked 113 standards and raised two questions.

- Judgment Within Floors. Setup checks the configured absolute prefix before the standard locations and still checks every directory on PATH. A custom installation outside those locations with neither setting may go undiscovered. Searching arbitrary directories would add work and could select an unrelated installation. The setup guide in this change names the custom prefix setting. Existing compatibility checks still apply.
- No Deferrals. The automated case checks the download trigger directly. It records whether setup invokes the fake Homebrew command and checks the candidate file. Machine Stewardship owns the follow-up under S2371 on the first full run after landing. It will compare the number of package index downloads caused by this lookup with the five seen before the change. The expected count is zero.

### Framework generality

Setup finds Node without starting Homebrew.

## Member: Pictures of an invented page are not taken for a purchase

- **Harm:** a program that takes pictures of an invented page was refused as if it spent money, because the page loads two of its own files. Seen in December 2026. The change that needed the pictures could not be shown to its reader.
- **Smallest change:** the page may load exactly two named files of its own, and only when the visible text of the program shows that every request of that page gets an answer from the program itself. The record now names the condition that said no, with one fixed word.
- **Left out on purpose:** every other file name, a list that agents could extend, and any proof that the program is cut off from the network. Real addresses, payment sites, saved sign-ins and running browsers are refused as before.

### Summary of the change

In the generated check, a load of the page's own file no longer refuses by itself. It is allowed for the two reviewed names, inside the page only, when each page the program makes gets a handler for every request before it is used and the text shows no way onward. One computed way of loading the picture library is known by its exact shape. Each refusal for spending now carries a fixed word for the condition that was missing.

### Decision-point inventory

Whether a program that names a purchase may run because it only shows invented pages. The two file names, the handler for every request, its place before the first use, and the absence of a way onward are each asked for. Whatever is unclear stays refused.

### 1. Over-block

Still strict: a third file name, a condition around the handler, or the plain words "continue" or "fallback" anywhere in the text refuse, even if they are harmless. The fixed word in the record says which condition it was.

### 2. Under-block

Routing on a page does not prove that the program is cut off from the network. The check reads only the visible text: code that the page loads, windows it opens, service workers and sockets can go past a page handler. The words for these are refused when they stand in the text, but the content of the page's own files is not read. The check is a backstop for a cooperative agent, not a wall against a hostile one. The rule to ask the owner before spending stays.

### 3. Level-of-abstraction fit

Simplest sound route: the exception for invented pages already stands in this one check, so its missing case is added there and nowhere else.

### Framework generality

No new difference between frameworks. The check is one generated program, and it is used wherever it was used before.

### 4. Signal and authority

The authority stays where it was: the owner decides about money. The check only leaves alone a program that visibly shows invented pages. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The checks for a person's presence, for registered browser profiles and for payment sites are unchanged. All address rules of the exception still run after the new condition.

### 6. External surfaces

None for a person. The agent reads the same two sentences as before when it is refused. The local record gets one more field, only beside a refusal for spending.

### 7. Multi-machine posture

Each machine reads its own commands and writes its own record. Nothing is sent between machines. An older version refuses such a program as before.

### 8. Rollback cost

Revert the commit. After the next update the installed check is written again in its old form. Records already written do no harm.

### Conclusion

One harmless shape of program is recognized, everything unclear stays refused, and the record says why. To be looked at after the installation: whether the harmless picture program passes, and which fixed words stand beside new refusals in the record.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The check runs once for each command, starts nothing and repeats nothing.

### Evidence pointers

tests/unit/signin-profile-guard.test.ts, tests/unit/browser-lane.test.ts. To be looked at after the installation: whether the harmless picture program passes, and which fixed words stand beside new refusals in the record.

### Seen before

- **Searched:** the existing exception for invented pages, its conditions and its test cases.
- **Found:** the exception refused every page that loads a file of its own, whatever else the program shows, and the record did not say which condition had refused.
- **Reused:** the same exception, the same record and the same test file. The new condition stands in front of the old ones, which all still run.
- **Who reaches it:** the installed check runs before every shell command of an agent and reads those that start a browser.

### Constitution check

One completed run on 29 December 2026, 113 standards, five possible points, all answered.

- **Are two fixed file names and one exact way of loading too narrow?** They are narrow on purpose. The check guards the owner's money, and a third file has not been read by anybody. A new name needs a reading, not a wider rule. The cost is that a harmless program can be refused, and the record now says why.
- **Do the plain words "continue" and "fallback" refuse harmless programs?** Yes, that can happen. Before this change every program that loads a file of its own was refused, so no program loses anything. A refusal costs one rewritten line; a wrong permission could cost money.
- **Does visible text prove that the program is harmless?** No. Routing on a page does not prove that the program is cut off from the network. The record says so under "Under-block". The check is a backstop; the rule to ask the owner before spending stays the real protection.
- **Is the check after the installation left open?** No task is left without an owner. The session that read this change looks at the local record for seven days after the installation. The behavior itself is tested before the change lands.
- **Was the last form read?** Yes. The two added shapes were read as a difference by the same reader before the pass, and the pass names the final form.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. A first, larger form was not passed: no hole was found in it, but it was too much code for one exception. This is the smaller form. The project that owns sign-in and access agreed to it.
2. After the reading of the smaller form two shapes were added, both narrow: a page may put its own function in the place of fetch, and the picture library may be loaded by one exact computed name.
3. The reader asked that the paper says plainly: routing on a page does not prove that the program is cut off from the network. It stands under "Under-block".
4. This is a reading of the program text. The refused program was not run. The test runs are listed apart.
5. After the pass one more test file was changed: the list test of the browser lane now names the guard's own test file as an exception, with one short case for it. The program text and the guard's own test stayed letter for letter the same. The reader read this difference and carried the pass over.

Tier 1. Runtime file: src/core/SigninProfileGuard.ts. Test file: tests/unit/signin-profile-guard.test.ts, tests/unit/browser-lane.test.ts.

- **Harm removed.** A program that takes pictures of an invented page was refused as if it spent money, because the page loads two of its own files. Seen in December 2026. The change that needed the pictures could not be shown to its reader.
- **Smallest change.** The page may load exactly two named files of its own, and only when the visible text of the program shows that every request of that page gets an answer from the program itself. The record now names the condition that said no, with one fixed word.
- **Left out on purpose.** Every other file name, a list that agents could extend, and any proof that the program is cut off from the network. Real addresses, payment sites, saved sign-ins and running browsers are refused as before.
- **Over-block and under-block.** A harmless program that is written differently is still refused, on purpose. Routing on a page does not prove that the program is cut off from the network.
- **Failure.** If the new condition cannot read a text, the answer is a refusal, with the word "unclear-text".
- **Does the server wait?** No. The check reads a text that is already there, once, before the command starts.
- **Layer and authority.** The authority stays where it was: the owner decides about money. The check only leaves alone a program that visibly shows invented pages. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads its own commands and writes its own record. Nothing is sent between machines. An older version refuses such a program as before.
- **External surfaces.** None for a person. The agent reads the same two sentences as before when it is refused. The local record gets one more field, only beside a refusal for spending.
- **Rollback.** Revert the commit. After the next update the installed check is written again in its old form. Records already written do no harm.
- LIVE: on with the installation

### Seen before

- **Searched:** the existing exception for invented pages, its conditions and its test cases.
- **Found:** the exception refused every page that loads a file of its own, whatever else the program shows, and the record did not say which condition had refused.
- **Reused:** the same exception, the same record and the same test file. The new condition stands in front of the old ones, which all still run.
- **Who reaches it:** the installed check runs before every shell command of an agent and reads those that start a browser.

### Constitution check

One completed run on 29 December 2026, 113 standards, five possible points, all answered.

- **Are two fixed file names and one exact way of loading too narrow?** They are narrow on purpose. The check guards the owner's money, and a third file has not been read by anybody. A new name needs a reading, not a wider rule. The cost is that a harmless program can be refused, and the record now says why.
- **Do the plain words "continue" and "fallback" refuse harmless programs?** Yes, that can happen. Before this change every program that loads a file of its own was refused, so no program loses anything. A refusal costs one rewritten line; a wrong permission could cost money.
- **Does visible text prove that the program is harmless?** No. Routing on a page does not prove that the program is cut off from the network. The record says so under "Under-block". The check is a backstop; the rule to ask the owner before spending stays the real protection.
- **Is the check after the installation left open?** No task is left without an owner. The session that read this change looks at the local record for seven days after the installation. The behavior itself is tested before the change lands.
- **Was the last form read?** Yes. The two added shapes were read as a difference by the same reader before the pass, and the pass names the final form.

### Framework generality

No new difference between frameworks. The check is one generated program, and it is used wherever it was used before.

## Member: Routine screen checks are shared across running sessions

- **Harm:** Several monitors started a separate program to read each session, even when the sessions were idle.
- **Smallest change:** Seven routine checks can use one grouped read. A possible intervention still needs direct confirmation.
- **Left out on purpose:** There is no persistent connection. A busy server or a slow reader can still need more individual checks.

### Summary of the change

Seven routine checks can use one grouped read. A possible intervention still needs direct confirmation.

### Decision-point inventory

- Checks immediately before typing, stopping, ending or restarting a session remain direct.
- A missing screen remains unknown. A stale warning cannot authorize a restart.

### 1. Over-block

A slow pass may leave later sessions without a fresh sample. They fall back to individual reads.

### 2. Under-block

A missing screen remains unknown. A stale warning cannot authorize a restart.

### 3. Level-of-abstraction fit

Simplest sound route: Seven routine checks can use one grouped read. A possible intervention still needs direct confirmation.

### Framework generality

Monitors use the same screen text regardless of the model that runs the session.

### 4. Signal and authority

Checks immediately before typing, stopping, ending or restarting a session remain direct. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Each server reads only its own panes. The samples are short lived and are never replicated.

### 6. External surfaces

The server supplies "observeScreens" to the existing monitors. No new prompt or notification appears.

### 7. Multi-machine posture

Each server reads only its own panes. The samples are short lived and are never replicated.

### 8. Rollback cost

Revert the change to restore the individual reads. There is no stored state to migrate.

### Conclusion

There is no persistent connection. A busy server or a slow reader can still need more individual checks. In two ten-minute comparisons of the grouped reader before the final direct-read timing adjustment with 58 simulated sleeping sessions on Linux, the server started tmux about 22 times per second before this change and roughly 6 to 7 times per second after it. The new rates differed by more than ten percent. The trial does not give a precise rate for a working server.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No retry loop is added. Each pass uses a finite set of sessions and expires shared screens after one second. A missing sample takes the existing direct path. Slow passes can still cause repeated launches across ticks. The idle trial does not establish a bound on total starts under sustained load.

### Evidence pointers

tests/unit/session-manager-tmux-async-wrapper.test.ts, tests/integration/tmux-resilience-slow-stub.test.ts and tests/e2e/monitoring-observation-pass.test.ts. In two ten-minute comparisons of the grouped reader before the final direct-read timing adjustment with 58 simulated sleeping sessions on Linux, the server started tmux about 22 times per second before this change and roughly 6 to 7 times per second after it. The new rates differed by more than ten percent. The trial does not give a precise rate for a working server.

### Seen before

In two ten-minute comparisons of the grouped reader before the final direct-read timing adjustment with 58 simulated sleeping sessions on Linux, the server started tmux about 22 times per second before this change and roughly 6 to 7 times per second after it.

### Constitution check

On 29 December 2026 at 07:16 Pacific, one completed run checked 113 standards and raised one question about repeated launches on a slow system. Each pass groups distinct session names and keeps a sample for less than one second. A missing sample uses the existing direct path without scheduling a new pass. Slow reads can still require individual calls on later ticks. The trial measures sleeping sessions only. The effect under sustained load remains to be measured after installation.

### Second-pass review

**Reviewer:** Claude Builder Three

**Verdict:** PASS on the code.

The reviewer checked the seven readers and tried a stale warning deep in the screen. A warning visible only in the sample no longer triggers a restart. A current warning still produces the signal. The reader confirmed that all changed lines remained identical after the move. Test results and the live measurement are separate.

The first broad run caught a delayed direct read in the socket monitor when no shared reader was configured. The final revision waits only when the shared reader exists. Claude Builder Three verified the change and the unchanged tests in review 8de44d2d. The measurement used the configured reader, whose behavior is unchanged.

Claude Builder Three compared the revisions against their respective parents and passed both heads. The socket monitor already warns when the shared read fails. The added comment explains why the next tick retries.

Claude Builder Three confirmed the final pair. The two comparisons with 58 simulated sessions measured routine monitoring on Linux. The observed rates varied by more than ten percent between rounds. The live measurement after installation remains separate.

The Mini ran the seven changed files in three separate checks of the permission prompt. All 150 cases in those files passed each time. All four permission prompt cases passed on each run. The first run also passed the framework name check. These results cover the shared screen change on its own.

Tier 1. Runtime file: src/commands/server.ts, src/core/SessionManager.ts, src/core/StuckInputSentinel.ts, src/monitoring/SessionWatchdog.ts, src/monitoring/ContextWedgeSentinel.ts, src/monitoring/SocketDisconnectSentinel.ts and src/monitoring/sentinelWiring.ts. Test file: tests/unit/session-manager-tmux-async-wrapper.test.ts, tests/integration/tmux-resilience-slow-stub.test.ts and tests/e2e/monitoring-observation-pass.test.ts.

- **Harm removed.** Several monitors started a separate program to read each session, even when the sessions were idle.
- **Smallest change.** Seven routine checks can use one grouped read. A possible intervention still needs direct confirmation.
- **Left out on purpose.** There is no persistent connection. A busy server or a slow reader can still need more individual checks.
- **Over-block and under-block.** A slow pass may leave later sessions without a fresh sample. They fall back to individual reads.
- **Failure.** A missing screen remains unknown. A stale warning cannot authorize a restart.
- **Does the server wait?** The grouped read is asynchronous. A missing or expired sample can still require a separate call.
- **Layer and authority.** Checks immediately before typing, stopping, ending or restarting a session remain direct. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each server reads only its own panes. The samples are short lived and are never replicated.
- **External surfaces.** The server supplies "observeScreens" to the existing monitors. No new prompt or notification appears.
- **Rollback.** Revert the change to restore the individual reads. There is no stored state to migrate.
- LIVE: Compare starts per second before and after installation under similar load. Check especially the last sessions in each pass for extra reads.

### Seen before

In two ten-minute comparisons of the grouped reader before the final direct-read timing adjustment with 58 simulated sleeping sessions on Linux, the server started tmux about 22 times per second before this change and roughly 6 to 7 times per second after it.

### Constitution check

On 29 December 2026 at 07:16 Pacific, one completed run checked 113 standards and raised one question about repeated launches on a slow system. Each pass groups distinct session names and keeps a sample for less than one second. A missing sample uses the existing direct path without scheduling a new pass. Slow reads can still require individual calls on later ticks. The trial measures sleeping sessions only. The effect under sustained load remains to be measured after installation.

### Framework generality

Monitors use the same screen text regardless of the model that runs the session.
