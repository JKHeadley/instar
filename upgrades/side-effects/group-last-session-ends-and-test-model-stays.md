# Side-Effects Review — Group: the end of an only session is seen, and the hourly test keeps its model

**Version / slug:** `group-last-session-ends-and-test-model-stays`

**Change class:** correction — corrects: observed: on 28 December 2026 the only session of a trial agent had ended and still stood as running in the session list 45 seconds later, and the hourly test run of main on 28 December 2026 was red without a failed test, because the host of the test model refused the download four times — surface: the session list, and the test runs of main at GitHub

1. **Harm, one per member:** (1) When the only session of an agent ends, the program goes on counting it as running, and its place stays taken. Seen once, on 28 December 2026, in a trial with an agent that had a single session; a new agent starts out like that. (2) One part of the hourly test of main was red although no test had failed: the host of a small language model that some tests need refused the download. The same host refused a download on 22 and on 23 December 2026 too.
2. **Smallest change:** (1) The answer of tmux when it is up without any session now counts as: this session is gone. One function holds the list of such answers for the four places that ask. LIVE: on with the installation. (2) One step in each test job keeps the four model files in the store that GitHub offers for this, and the host is asked only when the store is empty. Runs on borrowed machines read from the store and save nothing in it.
3. **Left out:** (1) What happens after the answer stays as it is, and there is no new timer. The supervisor at the start knows the sentence already and keeps its own stricter reading. (2) No copy of the model in a release of our own, and the host is not asked more often or for longer.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| An agent now notices when its only session has ended | group-last-session-ends-and-test-model-stays.md | upgrades/side-effects/last-session-ends-and-test-model-stays.eli16.md |
| The test runs of main keep their small language model instead of fetching it every time | group-last-session-ends-and-test-model-stays.md | upgrades/side-effects/last-session-ends-and-test-model-stays.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets an agent see that its only session has ended, and one keeps the test model of the hourly test between its runs, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the end of the only session a revert does. For the kept test model a revert does.

## Side-effects questions

1. **Over-block:** A socket that a cleaner removed from a living server is read as no server, as before, and a stop now records the session as ended then. None: only the way to the model files changes, and their checksums are compared before every use, as before.
2. **Under-block:** Every other unclear answer still keeps the session as running. When the store is empty and the host refuses, a run is red as before. The new cases prove the wiring; the use of the store is read in the second hourly run after the landing.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** None is added. None is added; borrowed machines can only read the store. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The session check, a stop, the removal of an agent and the watch over long conversations read the answers from one function. The store is filled by the runs of main and read by the others.
6. **External surfaces:** The session list, and the place that an ended session gives back; Four model files in the store of GitHub, which removes them about a week after their last reader.
7. **Multi-machine posture:** Each computer asks its own tmux. Runs at GitHub only; no computer of an agent takes part.
8. **Rollback cost:** revert the commit, or one member's files. The only session of an agent can count as running again after its end; nothing is stored. Every part fetches the model anew; the copy in the store stays unused until GitHub removes it.

## Framework generality

The sessions of every engine run in tmux and are asked in the same way. Test runs only; no engine is concerned.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The end of the only session, joined with main, on 28 December 2026: exactly the five planned cases fail without the repair. With it all 4269 cases of 263 files pass on Linux and all 1368 cases of 64 files on a Mac; three cases that need a speech program are skipped.
- The kept test model, joined with main, on 28 December 2026: exactly the three planned cases fail without the change, one for each workflow file. With it all 251 cases of 16 files pass.

## 6b. Operator-surface quality

The list has the same form; an ended session leaves it. No page changes for this part.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing repeats; the check runs as often as before. Nothing repeats; the store is read once in each job.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The other answers of tmux were known; this one was not. The model was fetched in every job; nothing kept it between them.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the end of the only session; one run for the kept test model), every run completed; every point is answered in the member's record: One completed run for the end of the only session on 28 December 2026 with four points, all are answered in its record, One completed run for the kept test model on 28 December 2026 with three points, all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The end of the only session of an agent is seen

### Three questions

1. **Harm removed, and how often:** when the only session of an agent ends, the program goes on counting it as running, and its place stays taken. Seen once, on 28 December 2026 in a trial with an agent that had a single session; a new agent starts out like that. The same gap made the removal of such an agent stop half way in a test.
2. **Smallest change:** tmux, the program that holds the sessions, answers "no current target" when it is up without any session. That answer now counts as "this session is gone". One function holds the list of such answers for the four places that ask.
3. **Left out on purpose:** a change to what happens after the answer, and a new timer. The start-up supervisor already knows the sentence and keeps its own stricter reading. The hard stop of a one-off run (`hardKill.ts`) does not know it and is not changed: the run it stops has just been listed. `safeErrorDetail.ts` names the same answers for the text of a log line only, and stays as it is.

### What is known and what is inferred

- Known: the words count only when they are tmux's whole answer. A future tmux that words it differently would again read as "not known", which keeps the session as before.
- Known: a missing socket counts as "no server", as it already did for the session check. If a cleaner removed the socket of a living server, nobody could reach its sessions through tmux any more, and the check would have closed the session at its next look anyway.
- Known: a socket that refuses a connection still proves nothing to the session list. The context watcher goes on reading it as gone, as before.

### What changes

- `src/core/tmuxCleanServer.ts`: `tmuxSaysSessionGone`, the one list of answers that mean "gone".
- `src/core/SessionManager.ts`: the session check and the stop of a session ask it. The stop now also knows "error connecting to ... (No such file or directory)", as the check did.
- `src/commands/nuke.ts` and `src/monitoring/contextBudgetSentinelBoot.ts`: one line each, the same question.
- Four existing test files: the new answer, the same words inside another answer, and a server that cannot be reached.

### 1. Over-block

None known. With at least one session on the server tmux names the missing one ("can't find session"), tried on a private tmux; "no current target" came only without any session.

### 2. Under-block

Every other unclear answer stays "not known", on purpose: a session is never ended on a guess.

### 3. Level-of-abstraction fit

In the one place that reads tmux's answers, next to the code that keeps the tmux server up without a session. That setting is what makes this answer possible.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None. It is a fixed list of tmux's own sentences.

### 5. Interactions

The server keeps tmux running without sessions on purpose (`exit-empty off`), and that stays. A session read as gone goes the usual way: it is closed in the list and its place is free.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

A finished conversation shows as finished also when it was the only one.

### Self-action
none new: a finished session is closed as every other finished session is.

### Simplest robust route
simplestRobustRoute: Required outcome: a finished session leaves the list. Failure prevented: a session that has ended keeps its place for good. Guard: without the change the new cases in all four test files fail; the cases for "permission denied" and "connection refused" hold the other side.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine asks its own tmux. Reason: machine-local, since a session lives on one machine.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every place in the source that reads "can't find session", and the start-up supervisor
- **Found:** the supervisor has known the sentence since an earlier repair; the session list, the stop, the removal and the context watcher did not
- **Differs:** the earlier repair was made for the server's own session only

### Constitution check

The constitution check has run once, on 28 December 2026 at 14:05, on this paper: 113 rules, four remarks. That draft carried the check text of another change in this section by mistake; one remark was about that, and it is corrected here.
- A missing socket is read as "no server", though a cleaner could remove the socket of a living server. Kept: the session check has read it so before, and the stop now agrees with it. It stands under what is known.
- The older sentences ("can't find session", "session not found") count anywhere in the answer. Kept as they were, since only tmux's own error text is read; the new sentence counts only as the whole answer.
- The sentences in the tests should come from the real program. They do: they are copied from the answers of tmux 3.8. The paper now says so.

### Second-pass review

**Reviewer:** Claude Builder Three (non-author) read the whole difference and the callers on main at 0cc62bd4bd5b484edf8b18a2cd56640db3c6bba2: CODE PASS, on the condition of green tests and types on exactly this head. The new sentence counts only as the whole answer, and nothing has to go. One corner was to be named: a stop now records the session as ended when the socket of a living server was removed. It stands under what is known. The verdict was given on the head before and confirmed for this one, in which one variable has another name.
 It was confirmed again for the head that is sealed, in which one import line has another place.

## Member: The hourly test of main keeps its test model

### Three questions

1. **Harm removed, and how often:** on 28 December 2026 one part of the hourly test of main was red although no test failed. The host of a small language model that some tests need refused the download four times, so that part started no test. The same host refused a download on 22 and on 23 December.
2. **Smallest change:** one step in each test job of main and of the daily run on the newer Node keeps the four model files in the store that GitHub offers for this. The host is asked only when the store is empty. The runs on borrowed machines read from the store and save nothing in it.
3. **Left out on purpose:** a copy of the model in one of our own releases, and asking the host more often or for longer. Both would be a second way beside the store.

### What is known and what is inferred

- Known: after a revert the four files stay in the store of the code host, unused, until the host removes them after about a week without a reader. Nothing has to be cleaned up by hand.
- Known: when the store is empty, for example after a week without a run or after a change of the model, the next run fetches from the host as before, and a refusal then still makes it red.
- Known: the name in the store is made from the whole file that prepares the model. Another change of that file also costs one fresh fetch.
- Known: that a store which cannot be reached lets the job go on is the documented behaviour of the step. It was not tried here.
- Known: a red part without a failed test is still reported as red. Correcting that sentence is a separate order with a person in charge and a date, 30 December 2026.
- Known: the new cases prove only that the step stands where it must and names the right files. That the store is really used is read once in practice: the first hourly run after the landing fills it, and the second may show no fetch in any part.
- The quick checks of a pull request and the check of its user text name single test files that do not need the model. They fetch nothing and are unchanged.

### What changes

- `.github/workflows/main-tests.yml`: the unit, integration and end-to-end jobs take the model from the store and save it there after a successful job.
- `.github/workflows/newer-node-daily.yml`: the same for its one job.
- `.github/workflows/outside-tests.yml`: reads the store only.
- `tests/unit/ci-workflow-timeouts.test.ts`: one case for each of the three files.

### 1. Over-block

None. No test is left out and none starts without the complete model.

### 2. Under-block

An empty store together with a refusal by the host still ends a part before its first test.

### 3. Level-of-abstraction fit

In the workflow files, before the tests start. The program that prepares the model is unchanged: it looks for complete files first, and only then asks the host.

### 4. Signal vs authority compliance

No permission of a workflow changes. What protects main is the checksum of every file, which its own code compares before a test uses it. That the runs on borrowed machines only read is a habit of order, no wall.

### 4b. Judgment-point check

None.

### 5. Interactions

The step runs before the program that prepares the model. That program finds complete files and asks nobody. The store of the package manager is a different one and stays as it is.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: a run of main is red only when a test fails or a job breaks. Longer asking is out: the host may refuse for longer than any wait. Failure prevented: a red main without a failed test. Guard: the case compares the whole step and its place before the tests.

### 7. Multi-machine posture
machine-local BY DESIGN: The store belongs to the code host and serves only its own runs. No agent stores or shares anything. Reason: it exists for test runs alone.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. The four model files, once, in the store of the code host. After a revert that copy stays there unused until the host removes it after about a week without a reader. No agent stores anything.

### Seen before

- **Searched:** all workflow files for a kept model, the program that prepares the model, and earlier repairs of the same refusal
- **Found:** no workflow keeps the model; the earlier repair asks up to three more times within 65 seconds
- **Differs:** asking again helps against a short refusal. This one lasted longer.

### Constitution check

One run on 28 December 2026 checked this text against every rule and had three remarks. The new cases prove the wiring, not the use of the store: the paper now says so and names the reading after the landing. The way back did not name the copy that stays in the store: it does now. The sentence about a red part without a failed test was only announced: it is a separate order with a date.

### Second-pass review

**Reviewer:** CODE PASS Scaling the Test Line 350a65fb (28 December, 16:12) on 0a5b3bc2f65d081d82761b7e8ef802e75cd10a80, red b9cca690, whole difference read.
