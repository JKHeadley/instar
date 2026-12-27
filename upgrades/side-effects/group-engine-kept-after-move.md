# Side-Effects Review — Group: a moved conversation keeps its engine, and one test no longer waits 70 seconds

**Version / slug:** `group-engine-kept-after-move`

**Change class:** correction — corrects: observed: on 27 December 2026 a Codex conversation that was moved to another machine in the middle of a step started there as Claude; in four runs on 27 December 2026 one of our own test files took 71 to 72 seconds, 70 of them waiting for a made-up program that never answered — surface: a conversation that moves to another machine goes on with the engine and model it was set to and the time of one test file

1. **Harm, one per member:** (1) On 27 December 2026 a Codex conversation was moved to another machine in the middle of a step. There it started as Claude and stood for about two minutes with the wrong engine, until it was closed by hand. The setting is kept only on the machine where it was made; the restart of an interrupted conversation never asked for it, and the other ways asked but did not wait for the answer. (2) One test file took 71 to 72 seconds in each of four runs on 27 December 2026, and 70.2 of them went into a single case. Its made-up program does not answer when the session manager asks for its version and its help text, so both questions run into their time limits. Every complete run pays this.
2. **Smallest change:** (1) Three short pieces around the request that already exists: the restart after an interrupted move asks too, a session start waits up to five seconds and only while an answer is outstanding, and each machine asks the others every ten minutes for the settings of the conversations they own. LIVE: on with the installation. (2) One line in the made-up program: asked for version or help, it ends at once with an error. The session manager gets the same result as before, "not known", only without the wait.
3. **Left out:** (1) If no answer comes and no copy is there, the session starts with the default engine, as today, so that a person still gets an answer; it now says so. (2) No case and no check is removed, and the time limits of the two questions stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The new machine has the engine setting before it starts the session, from the old machine or from its own copy | group-engine-kept-after-move.md | upgrades/side-effects/engine-kept-after-move.eli16.md |
| One of our own tests takes 1.5 seconds instead of 72 | group-engine-kept-after-move.md | upgrades/side-effects/engine-kept-after-move.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one makes a moved conversation go on with its own engine, and one takes a wait of 70 seconds out of one of our own tests, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the engine setting a revert does. For the test a revert does.

## Side-effects questions

1. **Over-block:** A start right after a move can take up to five seconds longer, once, when the previous machine does not answer; no other start waits.
2. **Under-block:** A setting made in the last ten minutes before a machine fails may be missing in the copy, and a conversation for which no owner is recorded is not copied.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The part that fetches a setting after a move also makes the copy, with the same check of every field on arrival; it gets no new power. The test decides nothing in the program. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The newer setting wins by its date. A copy never touches a conversation that this machine owns or one whose setting is just being fetched, sends no notice and restarts no session.
6. **External surfaces:** One more line in the first message of a session, only when its setting is missing, and one request every ten minutes between the agent's own machines, of a kind that exists already.
7. **Multi-machine posture:** Each machine keeps a copy of the settings of conversations that others own; a machine without this change answers the same request, so old and new versions work together. With one machine nothing is asked and nothing waits. The changed test runs on one machine.
8. **Rollback cost:** revert the commit, or one member's files. A moved conversation may again start with the default engine; copies that were made stay valid settings. The test waits 70 seconds again.

## Framework generality

The engine setting is carried in the same way for claude-code, codex-cli, gemini-cli and any other engine; the start waits at the one place where the engine is decided. The test keeps its cases for claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added; one request joins a timer that already runs every ten minutes.

## Tests

- The engine setting: joined with main, the changed test files and the older tests around them pass 141 of 141, the ratchets with silent fallbacks and fixed waits 77 of 77, and 139 test files that read the changed code 2179 of 2182; the 3 others did not run, they need a speech program that is not installed on that machine. Without the change exactly the five new cases fail. The cases use a stand-in for the other machine; no conversation was moved between two real machines.
- The made-up program: joined with main, all 7 cases of the one changed file pass in 1.5 seconds; with the repair that this test guards taken out again, exactly its three cases fail, one for each program.

## 6b. Operator-surface quality

No page changes with the engine setting. No page changes with the test.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new timer or retry; one request joins a timer that exists. For the engine setting one request joins a timer that already runs every ten minutes, to the fixed list of the machines of the agent, and the wait ends after five seconds. The changed test starts nothing new.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The request to the previous owner and its check on arrival exist; they asked too late and only the previous owner. The test file is new since 27 December 2026, and no other one loses time in this way.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the engine setting; one run for the made-up program), every run completed; every point is answered in the member's record: three possible points for the engine setting, all answered in the record, no possible point for the made-up program.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A moved conversation keeps its engine

- **Harm:** on 2026-12-27 a Codex conversation was moved to another machine in the middle of a step. There it started as Claude and stood for about two minutes with the wrong engine, until it was closed by hand. The engine setting is kept only on the machine where it was made. The restart of an interrupted conversation never asked for it, and the other ways asked but did not wait for the answer. The same day the standby machine knew the setting of only one Codex conversation of the main machine. If the main machine had failed, all the others would have come up there as Claude.
- **Smallest change:** three short pieces around the request that already exists. The restart of an interrupted conversation asks the previous machine for the setting, like the three other ways. A session start waits up to five seconds, only while such an answer is outstanding. And every ten minutes, and when a machine comes back, each machine asks the others for the settings of conversations they own, so that it knows them when they are down. No new store, no new kind of request and no setting. No existing setting removes the harm.
- **Left out on purpose:** nothing of the fault. If no answer comes and no copy is there, the session starts with the default engine, as today, so that a person still gets an answer; it now says so in the log and in the session's own first message, and the right engine applies at the next start.

### Summary of the change

A conversation set to Codex could start as Claude after a move to another machine, and always did when the old machine was down. The new machine now fetches the setting before it starts the session, and each machine keeps a copy of the settings of conversations that the others own. Tier 1, two runtime files.

### Decision-point inventory

`how long a start waits for the setting` — judgment-candidate, exempt: a start that waits without end leaves a person without an answer, and one that does not wait starts the wrong engine; in the records of two machines 113 of 115 answers to this request came within five seconds, half of them on the standby machine within a tenth of a second; it can be changed by one number.
`which setting is kept` — invariant; basis: enumerable-domain; evidence: every setting carries the date it was made, so of two the newer one is known; a conversation owned here is left alone.
`start without a setting` — invariant; basis: irreversible-consequence; evidence: a message to a conversation that is never started is never answered.

### What happens in both cases

Before: a Codex conversation interrupted by a move started as Claude on the new machine, and with the old machine down every moved Codex conversation did. After: the new machine has the setting before it starts the session, from the old machine or from its own copy. Without either it starts with the default engine and says so.

### 1. Over-block

A start right after a move can take up to five seconds longer, once, when the previous machine does not answer. The request is then in its waiting time, so further starts do not wait again. No other start waits.

### 2. Under-block

A setting made in the last ten minutes before a machine fails may be missing in the copy. A conversation for which no owner is recorded is not copied.

### 3. Level-of-abstraction fit

The part that already fetches a setting after a move also makes the copy, with the same request and the same check of every field on arrival. The start waits at the single place where the engine is decided.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The newer setting wins by its date, and equal dates change nothing. A copy never touches a conversation that this machine owns, or one whose setting is just being fetched. A copy sends no notice and restarts no session. A machine without this change answers the same request, so old and new versions work together.

### 6. External surfaces

One more line in the first message of a session, only when its setting is missing. One request every ten minutes between the agent's own machines, of a kind that exists already.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; a moved conversation keeps its engine

### 7. Multi-machine posture

This is about several machines. Each keeps a copy of the settings of conversations that others own. With one machine nothing is asked and nothing waits.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, three possible violations.

- **Judgment Within Floors** (the five seconds). The limit now rests on a measurement: in the records of two machines 113 of 115 answers to this request came within five seconds, the slowest after 26. A longer wait would hold back every message to a conversation whose old machine is down. After the limit the session starts and says that its setting is missing. No change to the code.
- **Cross-Machine Coherence** (ten minutes, conversations without an owner). Right as a limit, and named above. Today there is no copy at all; with this change at most the last ten minutes are open. Sending every change at once would need a new kind of message between machines. No change was made.
- **Verify the State, Not Its Symbol** (the newer date wins). It is the rule this part already uses when a setting arrives after a move. Dates in the future are refused. A conversation owned here is never changed by a copy, so a wrong clock elsewhere cannot change the engine of a conversation that is running here. No change was made.

### Conclusion

A moved conversation goes on with its own engine, also when the machine it came from is down. The proof on two real machines is the next test move after the installation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds one request to a timer that already runs every ten minutes, to a fixed list of the agent's own machines, and a wait that ends after five seconds. No registered class names this fault.

### Evidence pointers

tests/unit/TopicProfileTransferCarrier.test.ts and tests/e2e/interrupted-move-resume-alive.test.ts.

### Seen before

- **Searched:** the part that carries a setting after a move, the shared records for pins, owners and sessions, and the open pull requests.
- **Found:** the request to the previous owner and its check on arrival. None of the shared records names the engine.
- **Differs:** that part asked too late and only the previous owner. This change uses the same request earlier, and beforehand.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading, no run of its own (2026-12-27). Both runtime files were read whole, with the settings store and the undo behind them. A copy cannot overwrite a newer or an own setting, and a cleared setting is carried as cleared. A start is held at most five seconds, only while a request for that conversation is outstanding, and an error inside does not stop it. The copy restarts no session and posts nothing. Noted, holds nothing: while a request stays open, up to seven days, every start without a local setting carries the added sentence; it is true each time.

Tier 1. Two runtime files, src/core/TopicProfileTransferCarrier.ts and src/commands/server.ts. Test files: tests/unit/TopicProfileTransferCarrier.test.ts and tests/e2e/interrupted-move-resume-alive.test.ts.

- **Harm removed.** On 2026-12-27 a Codex conversation was moved to another machine in the middle of a step. There it started as Claude and stood for about two minutes with the wrong engine, until it was closed by hand. The engine setting is kept only on the machine where it was made. The restart of an interrupted conversation never asked for it, and the other ways asked but did not wait for the answer. The same day the standby machine knew the setting of only one Codex conversation of the main machine. If the main machine had failed, all the others would have come up there as Claude.
- **Smallest change.** Three short pieces around the request that already exists. The restart of an interrupted conversation asks the previous machine for the setting, like the three other ways. A session start waits up to five seconds, only while such an answer is outstanding. And every ten minutes, and when a machine comes back, each machine asks the others for the settings of conversations they own, so that it knows them when they are down. No new store, no new kind of request and no setting. No existing setting removes the harm.
- **Left out on purpose.** Nothing of the fault. If no answer comes and no copy is there, the session starts with the default engine, as today, so that a person still gets an answer; it now says so in the log and in the session's own first message, and the right engine applies at the next start.
- **In both cases.** Before: a Codex conversation interrupted by a move started as Claude on the new machine, and with the old machine down every moved Codex conversation did. After: the new machine has the setting before it starts the session, from the old machine or from its own copy. Without either it starts with the default engine and says so.
- **Over-block.** A start right after a move can take up to five seconds longer, once, when the previous machine does not answer. The request is then in its waiting time, so further starts do not wait again. No other start waits.
- **Under-block.** A setting made in the last ten minutes before a machine fails may be missing in the copy. A conversation for which no owner is recorded is not copied.
- **Layer and authority.** The part that already fetches a setting after a move also makes the copy, with the same request and the same check of every field on arrival. The start waits at the single place where the engine is decided. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The newer setting wins by its date, and equal dates change nothing. A copy never touches a conversation that this machine owns, or one whose setting is just being fetched. A copy sends no notice and restarts no session. A machine without this change answers the same request, so old and new versions work together.
- **Multi-machine posture.** This is about several machines. Each keeps a copy of the settings of conversations that others own. With one machine nothing is asked and nothing waits.
- **External surfaces.** One more line in the first message of a session, only when its setting is missing. One request every ten minutes between the agent's own machines, of a kind that exists already.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, three possible violations.

- **Judgment Within Floors** (the five seconds). The limit now rests on a measurement: in the records of two machines 113 of 115 answers to this request came within five seconds, the slowest after 26. A longer wait would hold back every message to a conversation whose old machine is down. After the limit the session starts and says that its setting is missing. No change to the code.
- **Cross-Machine Coherence** (ten minutes, conversations without an owner). Right as a limit, and named above. Today there is no copy at all; with this change at most the last ten minutes are open. Sending every change at once would need a new kind of message between machines. No change was made.
- **Verify the State, Not Its Symbol** (the newer date wins). It is the rule this part already uses when a setting arrives after a move. Dates in the future are refused. A conversation owned here is never changed by a copy, so a wrong clock elsewhere cannot change the engine of a conversation that is running here. No change was made.

### Seen before

- **Searched:** the part that carries a setting after a move, the shared records for pins, owners and sessions, and the open pull requests.
- **Found:** the request to the previous owner and its check on arrival. None of the shared records names the engine.
- **Differs:** that part asked too late and only the previous owner. This change uses the same request earlier, and beforehand.

## Member: A made-up program in one test answers at once instead of after 70 seconds

- **Harm:** one test file took 71 to 72 seconds in each of four runs on 27 December 2026, and 70.2 of them went into a single case. Its made-up program does not answer when the session manager asks for its version and its help text, so both questions run into their time limits. Every complete run pays this.
- **Smallest change:** one line in the made-up program: asked for version or help, it ends at once with an error. The session manager gets the same result as before, "not known", only without the wait.
- **Left out on purpose:** no case and no check is removed. The time limits of the two questions stay as they are.

### Summary of the change

The made-up program of one test ends with an error when it is started with --version or --help.

### Decision-point inventory

None. Tests decide nothing in the running program.

### 1. Over-block

None.

### 2. Under-block

None. The cases check the same things as before.

### 3. Level-of-abstraction fit

Simplest sound route: the made-up program itself, the only place that left the questions open.

### Framework generality

The case that waited starts the made-up program as codex-cli. The cases for claude-code and gemini-cli were never slow.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

None with other tests; the made-up program belongs to this file alone.

### 6. External surfaces

None.

### 7. Multi-machine posture

A test runs on one machine. Nothing is shared.

### 8. Rollback cost

Revert the commit.

### Conclusion

Every complete run needs 70 seconds less in one of its places, and the test guards the same thing. On the small Mac the file took 71.4 to 72.0 seconds in four runs before, 70.2 of them in one case. With the change it takes 1.5 seconds, and its slowest case half a second. All seven cases pass.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing grows. The search over the other test files found no second case.

### Evidence pointers

tests/integration/screen-words-do-not-end-a-session.test.ts. On the small Mac the file took 71.4 to 72.0 seconds in four runs before, 70.2 of them in one case. With the change it takes 1.5 seconds, and its slowest case half a second. All seven cases pass.

### Seen before

- **Searched:** the test files that use a made-up program, and the measured seconds of their cases in the reports of the last days.
- **Found:** no other one loses time in this way.
- **Not a repeat:** the test file is new since 27 December 2026.
- **Honest limit:** the seconds were measured on the small Mac.

### Constitution check

One completed run, 113 standards, no possible point.

### Second-pass review

**Reviewer:** Ladder Operations, a session that wrote neither the line nor this record, read the change and compared the two runs on 27 December 2026.

**Verdict:** PASS

1. One line of one test changes, no program file.
2. The three planned cases still fail when the repair they guard is taken out, each because the session counts as completed instead of running.

Tier 1. Runtime file: none; only tests/integration/screen-words-do-not-end-a-session.test.ts. Test file: tests/integration/screen-words-do-not-end-a-session.test.ts.

- **Harm removed.** One test file took 71 to 72 seconds in each of four runs on 27 December 2026, and 70.2 of them went into a single case. Its made-up program does not answer when the session manager asks for its version and its help text, so both questions run into their time limits. Every complete run pays this.
- **Smallest change.** One line in the made-up program: asked for version or help, it ends at once with an error. The session manager gets the same result as before, "not known", only without the wait.
- **Left out on purpose.** No case and no check is removed. The time limits of the two questions stay as they are.
- **Over-block and under-block.** Over-block and under-block: none, nothing in the program changes.
- **Failure.** If the manager one day treated an error differently from a missing answer, the case would show it, because it starts the session in the usual way.
- **Does the server wait?** One wait of 70 seconds goes. No new one is added.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A test runs on one machine. Nothing is shared.
- **External surfaces.** None.
- **Rollback.** Revert the commit.
- LIVE: on with the installation; it only concerns the tests.

### Seen before

- **Searched:** the test files that use a made-up program, and the measured seconds of their cases in the reports of the last days.
- **Found:** no other one loses time in this way.
- **Not a repeat:** the test file is new since 27 December 2026.
- **Honest limit:** the seconds were measured on the small Mac.

### Constitution check

One completed run, 113 standards, no possible point.

### Framework generality

The case that waited starts the made-up program as codex-cli. The cases for claude-code and gemini-cli were never slow.
