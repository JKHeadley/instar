# Side-Effects Review — Group: a project that is worked on reads "Moving", and the fixer reads releases again

**Version / slug:** `group-moving-projects-and-release-list`

**Change class:** correction — corrects: observed: on 2026-12-27, a project whose session had worked a few minutes before stood on the Work page as quiet since the day before; the feedback fixer called every fault of our own code "could not be compared with main", because its list of release tags was refused, seen on 27 December — surface: such a project reads "Moving" instead of "Quiet since" and the feedback fixer and its status

1. **Harm, one per member:** (1) A project whose session works all day can stand on the Work page as "Quiet since yesterday". It was seen on 27 December 2026. The page went only by messages in the conversation and by the daily check, never by the work itself. (2) The fixer can never find a fault of our own code ready for repair on a server that has a GitHub sign-in. It hands the sign-in to a read of the release tags, the read guard refuses that, and the error is swallowed.
2. **Smallest change:** (1) The page already reads when a conversation last worked, for the line "Last worked on". The same time now also counts for "Moving" or "Quiet since". LIVE: on with the installation. (2) The release tags are read without a sign-in. One call changes. LIVE: on with the installation; the daily limit decides whether a repair starts.
3. **Left out:** (1) A project that reads "Stalled" keeps that word: its done list is open and nothing on it moves, however busy the session is. No new file, timer, route or decision. (2) Fetch and push keep their sign-in. The read guard, the daily limit, the choice of the fault and the review of a repair stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A project whose session works reads "Moving" on the Work page | group-moving-projects-and-release-list.md | upgrades/side-effects/moving-projects-and-release-list.eli16.md |
| The feedback fixer reads the release list without a sign-in | group-moving-projects-and-release-list.md | upgrades/side-effects/moving-projects-and-release-list.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets the Work page show that a session is working on a project, and one lets the feedback fixer read the list of releases again, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the Work page a revert does. For the feedback fixer a revert does.

## Side-effects questions

1. **Over-block:** A session that is busy without getting anywhere reads "Moving" on the Work page; its done list shows whether it gets further. A repository that is not public still gives the feedback fixer no list without a sign-in; its faults stay "could not be compared", as before.
2. **Under-block:** The notes exist only where the session runs and only for engines that write them; without them the row on the Work page goes by messages and checks, as before. If the list cannot be read, the fault waits and the status of the feedback fixer counts it as not compared, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The Work page shows a word; nothing is decided, started or held. The feedback fixer decides as before; the read guard stays as it is. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The notes of a conversation that belongs to another person, or to a shared place, are not read. A paused project stays paused. The feedback fixer starts nothing by itself through this; the daily limit still decides.
6. **External surfaces:** The Work page and the project list of the app, which read the same answer; "Moving" is a word both already show; The status of the feedback fixer, which the agent reads; no screen, no message.
7. **Multi-machine posture:** The Work page is built on the machine that answers and reads the notes that lie there; a conversation served by another computer goes by its messages, as before. Only the machine that owns the feedback work runs the fixer; the list of tags is kept there for one minute, as before.
8. **Rollback cost:** revert the commit, or one member's files. A working project can read "Quiet since" again; nothing is stored. The feedback fixer cannot compare a fault with its release again; nothing is stored in a new form.

## Framework generality

The Work page reads the notes and does not look at which engine a session runs; an engine without notes keeps the old words. The feedback fixer reads tags with git and asks no model for this, so there is no difference between frameworks.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The Work page, joined with main, on 27 December 2026: without the change exactly the three planned cases fail. With it 4404 cases of 268 files pass and 13 are skipped, as on main.
- The feedback fixer, joined with main, on 27 December 2026: without the repair 15 of 17 cases of the test file pass and exactly two fail. With it all 90 cases of the 7 named files pass, none skipped.

## 6b. Operator-surface quality

The Work page shows "Moving" where it said "Quiet since", a word it already has. The feedback fixer has no screen.

## 6c. Delight the user

What was wrong or incomplete is right.

One word differs: "Moving" instead of "Quiet since" under a project that is being worked on. No page is drawn differently.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. For a row that would read quiet, the Work page reads a few small files on this machine when somebody opens it; it starts nothing. The feedback fixer reads the list as often as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The page already read when a conversation last worked, but only for one line; the same reading now also settles the word. The older test of the feedback fixer replaced the guard with a stand-in, so it never saw the refusal.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the Work page; one run for the feedback fixer), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, three possible points, all answered in the record of the change, One completed run on 27 December 2026, one possible point, answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A conversation that works does not read as quiet

- **Harm:** A project whose session works all day can stand on the Work page as "Quiet since yesterday". It was seen on 27 December 2026. The owner reads that nobody works there. The page went only by messages in the conversation and by the daily check, never by the work itself.
- **Smallest change:** The page already reads when a conversation last worked, for the line "Last worked on". The same time now also counts for "Moving" or "Quiet since". The line also takes the goal the session is on now, when that is newer than the last finished stretch.
- **Left out on purpose:** A project that reads "Stalled" keeps that word: its done list is open and nothing on it moves, however busy the session is. No new file, timer, route or decision.

### Summary of the change

`newestWork` takes the newer of two notes the session already keeps: its last finished stretch and its current goal. The goal counts only when the session's own tool results gave it. Its time goes into `movingOrQuiet`, beside the last message; its text goes into the line "Last worked on". In `src/server/routes.ts` the rule that keeps the notes of other people's conversations closed now stands once, in front of both readings.

### Decision-point inventory

One, and it exists already: younger than a day is "Moving". It now sees one more time.

### 1. Over-block

A session that is busy without getting anywhere reads "Moving". That is what the word has always meant here: something happens. Whether the project gets further is shown by its done list, and a project whose list is open and stands still for two days still reads "Stalled since". A finished stretch in which a session only sorted its letters also counts as work; the notes do not tell the two apart.

### 2. Under-block

The notes exist only where the session runs and only for engines that write them. Without them the row goes by messages and checks, as before. The current goal is written now and then, so the work can be some minutes younger than the page says.

### 3. Level-of-abstraction fit

Simplest sound route: the same function already decides between the two words. A second record of who works where would have to be kept in step.

### Framework generality

The page reads the notes; it does not look at which engine a session runs. An engine without notes keeps the old words.

### 4. Signal and authority

Words on a page. Nothing is decided, started or held. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No words are compared and no model is asked.

### 5. Interactions

If the notes cannot be read, the row uses the messages and the checks alone, as before. The order of the rows follows the word, because the word is settled before they are sorted. Projects that are paused, finished, stalled or waiting never come to this place.

### 6. External surfaces

The Work page and the project list of the app, which read the same answer. "Moving" is a word both already show.

### 6b. Operator-surface quality

A word that was wrong falls away, and the sentence under a row without checks now names both things it rests on. Nothing new to press.

### 7. Multi-machine posture

The page is built on the machine that answers and reads the notes that lie there. A conversation served by another computer goes by its messages, as before.

### 8. Rollback cost

Revert the commit. No stored data. LIVE: on with the installation.

### Conclusion

Work counts as something happening. Two new cases in the existing test file. One: the newer of the two notes is shown, and a goal that came from a message is not. Two: a quiet project reads "Moving" when its session worked 23 hours ago; it stays quiet at 25 hours, after an arrived message and when the notes cannot be read; a paused one stays paused. And one existing end to end case now asks the real server with real notes: the owner sees the goal, and for a conversation of another person, of a shared place or without an owner the row says nothing. On the old code exactly these three cases fail.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added.

### Evidence pointers

tests/unit/work-projects-read.test.ts, tests/e2e/project-roster-inventory-alive.test.ts. Two new cases in the existing test file. One: the newer of the two notes is shown, and a goal that came from a message is not. Two: a quiet project reads "Moving" when its session worked 23 hours ago; it stays quiet at 25 hours, after an arrived message and when the notes cannot be read; a paused one stays paused. And one existing end to end case now asks the real server with real notes: the owner sees the goal, and for a conversation of another person, of a shared place or without an owner the row says nothing. On the old code exactly these three cases fail.

### Seen before

- **Searched:** our records, the pull requests and the code of the Work page.
- **Found:** the page already reads when a conversation last worked, but only for the line "Last worked on".
- **Changed:** the same reading now also settles the word. Nothing stands beside it.

### Constitution check

One run, three points. The code stays; the limits are named here.

- **Framework-agnostic (engines without session notes keep the old words):** true, and open. The page asks for notes and not for an engine, so it needs no change when another engine starts to write them. Codex sessions write hardly any today. The owner of the notes builds that part by 9 January 2027; this page then uses them without a change. Until then such a row goes by messages and checks, as before.
- **Always a multi-machine entity (the notes lie on one machine):** the notes hold what was said in a conversation, so they are not copied to other machines for the sake of one word. A conversation that another computer serves keeps today's words; nothing gets worse for it.
- **Verify the state, not its symbol (no notes is not the same as no work):** right. "Quiet since" names the last message or change that was seen, and the opened row of a project without checks says what the word rests on. This change removes the case in which the page had the proof of work in its hand and did not use it.

### Second-pass review

**Reviewer:** Ladder Operations

**Concur: PASS.** One reading by a non-author on 27 December 2026.

- The rule that closes the notes of other people's conversations is as closed as before, now for both readings.
- Paused, finished, stalled and waiting projects return before the word is settled. The line keeps its three hours.
- A goal and its time are always written together, so a letter that only arrived cannot lend its time to a goal from the session's work.

Tier 1. Runtime files: src/server/workProjectsRoutes.ts, src/server/routes.ts. Test files: tests/unit/work-projects-read.test.ts, tests/e2e/project-roster-inventory-alive.test.ts.

- **Harm removed.** A project whose session works all day can stand on the Work page as "Quiet since yesterday". It was seen on 27 December 2026. The owner reads that nobody works there. The page went only by messages in the conversation and by the daily check, never by the work itself.
- **Smallest change.** The page already reads when a conversation last worked, for the line "Last worked on". The same time now also counts for "Moving" or "Quiet since". The line also takes the goal the session is on now, when that is newer than the last finished stretch.
- **Left out on purpose.** A project that reads "Stalled" keeps that word: its done list is open and nothing on it moves, however busy the session is. No new file, timer, route or decision.
- **Over-block.** A session that is busy without getting anywhere reads "Moving". That is what the word has always meant here: something happens. Whether the project gets further is shown by its done list, and a project whose list is open and stands still for two days still reads "Stalled since". A finished stretch in which a session only sorted its letters also counts as work; the notes do not tell the two apart.
- **Under-block.** The notes exist only where the session runs and only for engines that write them. Without them the row goes by messages and checks, as before. The current goal is written now and then, so the work can be some minutes younger than the page says.
- **Failure.** If the notes cannot be read, the row uses the messages and the checks alone, as before.
- **Does the server wait?** No. Nothing is asked. For a row that would read quiet it reads a few small files that lie on this machine; the answer is kept for some seconds, as before.
- **Layer and authority.** Words on a page. Nothing is decided, started or held. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page is built on the machine that answers and reads the notes that lie there. A conversation served by another computer goes by its messages, as before.
- **External surfaces.** The Work page and the project list of the app, which read the same answer. "Moving" is a word both already show.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** our records, the pull requests and the code of the Work page.
- **Found:** the page already reads when a conversation last worked, but only for the line "Last worked on".
- **Changed:** the same reading now also settles the word. Nothing stands beside it.

### Constitution check

One run, three points. The code stays; the limits are named here.

- **Framework-agnostic (engines without session notes keep the old words):** true, and open. The page asks for notes and not for an engine, so it needs no change when another engine starts to write them. Codex sessions write hardly any today. The owner of the notes builds that part by 9 January 2027; this page then uses them without a change. Until then such a row goes by messages and checks, as before.
- **Always a multi-machine entity (the notes lie on one machine):** the notes hold what was said in a conversation, so they are not copied to other machines for the sake of one word. A conversation that another computer serves keeps today's words; nothing gets worse for it.
- **Verify the state, not its symbol (no notes is not the same as no work):** right. "Quiet since" names the last message or change that was seen, and the opened row of a project without checks says what the word rests on. This change removes the case in which the page had the proof of work in its hand and did not use it.

### Framework generality

The page reads the notes; it does not look at which engine a session runs. An engine without notes keeps the old words.

## Member: The feedback fixer can compare a fault with its release again

- **Harm:** the fixer can never find a fault of our own code ready for repair on a server that has a GitHub sign-in. It hands the sign-in to a read of the release tags, the read guard refuses that, and the error is swallowed. The fault then waits for good.
- **Smallest change:** the release tags are read without a sign-in. One call changes. The read guard stays as it is.
- **Left out on purpose:** fetch and push keep their sign-in. The daily limit, the choice of the fault and the review of a repair stay as they are.

### Summary of the change

listReleaseTags no longer passes the GitHub credential arguments and variables to a read that refuses them. It passes only GIT_TERMINAL_PROMPT=0. Tier 1.

### Decision-point inventory

The read guard, SafeGitExecutor.readStream, is unchanged and still refuses a sign-in on a read. The change stops asking for something it does not allow. It gives no new permission.

### 1. Over-block

Less than before: a fault whose file is unchanged is no longer held back by the refused read.

### 2. Under-block

A fault that becomes ready still passes every other check before a repair starts: the daily limit, the open pull requests, the independent review.

### 3. Level-of-abstraction fit

Simplest sound route: the one method that reads the list, below both callers.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The fixer reads tags with git and asks no model for this.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The list is kept for one minute and shared by both callers, as before. Fetch and push use their own calls and keep the sign-in.

### 6. External surfaces

The status of the feedback fixer, which the agent reads. No screen, no message.

### 7. Multi-machine posture

Only the machine that owns the feedback work runs the fixer. The list of tags is kept there for one minute, as before.

### 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

### Conclusion

The comparison works again where the repository is public. Whether a real fault becomes ready is shown by the first watched round after the installation, not by this test. With the installed code, the call without a sign-in listed the tags and compared a file as unchanged. The same call with a sign-in was refused by the read guard.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is stored.

### Evidence pointers

tests/unit/feedback-factory/execute-github-runtime.test.ts. With the installed code, the call without a sign-in listed the tags and compared a file as unchanged. The same call with a sign-in was refused by the read guard.

### Seen before

- **Searched:** every caller of the list of release tags, the read guard and its allowed values, the tests of this file, and open changes on the same lines.
- **Found:** two callers: the comparison of a file with its release, and the question which release first holds a merged repair. Both failed in the same way.
- **Differs:** the older test replaced the guard with a stand-in, so it never saw the refusal.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named one point.

- **The daily limit could hold back an urgent repair.** The limit is older than this change and is not touched by it. It is a setting of the owner of the machine and exists because every repair uses a model and opens a pull request. This change only lets the fixer read the list of releases again. Whether the limit should give way to an urgent fault is a question of its own.
- **Simplest route.** The change removes something: one read no longer gets a sign-in that it may not have. The other way, to let a sign-in through the read guard, would open the guard for every reader and is not needed for a public list.

### Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** PASS on the code

- Read whole, with every caller of the list of release tags.
- Only this one read changes. Fetch and push keep their sign-in, and both users of the list get it.
- The public tags were listed without any prompt. The release commits and their files are present for the comparison that follows.
- A repository that is not public still gives "could not be compared", as before.

Tier 1. Runtime file: src/feedback-factory/execute/executorPorts.ts. Test file: tests/unit/feedback-factory/execute-github-runtime.test.ts.

- **Harm removed.** The fixer can never find a fault of our own code ready for repair on a server that has a GitHub sign-in. It hands the sign-in to a read of the release tags, the read guard refuses that, and the error is swallowed. The fault then waits for good.
- **Smallest change.** The release tags are read without a sign-in. One call changes. The read guard stays as it is.
- **Left out on purpose.** Fetch and push keep their sign-in. The daily limit, the choice of the fault and the review of a repair stay as they are.
- **Over-block and under-block.** A repository that is not public still gives no list without a sign-in. Its faults stay "could not be compared", as before.
- **Failure.** If the list cannot be read, the fault waits and the status counts it as not compared, as before.
- **Does the server wait?** None new. The read keeps its limit of one minute, and git may not stop to ask for a password.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that owns the feedback work runs the fixer. The list of tags is kept there for one minute, as before.
- **External surfaces.** The status of the feedback fixer, which the agent reads. No screen, no message.
- **Rollback.** Revert the commit. Nothing is stored in a new form.
- LIVE: on with the installation; the daily limit decides whether a repair starts.

### Seen before

- **Searched:** every caller of the list of release tags, the read guard and its allowed values, the tests of this file, and open changes on the same lines.
- **Found:** two callers: the comparison of a file with its release, and the question which release first holds a merged repair. Both failed in the same way.
- **Differs:** the older test replaced the guard with a stand-in, so it never saw the refusal.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named one point.

- **The daily limit could hold back an urgent repair.** The limit is older than this change and is not touched by it. It is a setting of the owner of the machine and exists because every repair uses a model and opens a pull request. This change only lets the fixer read the list of releases again. Whether the limit should give way to an urgent fault is a question of its own.
- **Simplest route.** The change removes something: one read no longer gets a sign-in that it may not have. The other way, to let a sign-in through the read guard, would open the guard for every reader and is not needed for a public list.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The fixer reads tags with git and asks no model for this.
