# Side-Effects Review — Group: a Windows computer answers during its start, and two repairs of the tests

**Version / slug:** `group-answers-during-the-start-and-calmer-tests`

**Change class:** correction — corrects: observed: on a Windows computer with remote desktop switched on, the server answered nothing for a long moment after every start of 30 December 2026; on 30 December 2026 a whole test run turned red, partly because one case of this file reached its limit of 90 seconds; every test file runs for every change, also when nothing it reads has changed — surface: the start of the server on a Windows computer with remote desktop and one test file of the project and the test runs of the project

1. **Harm, one per member:** (1) On such a computer the server installs a small desktop helper at every start. It waited for the installer with everything else stopped, so messages, health checks and timers waited too. The silence also looked to the server like a sleep of the computer, and it renewed its outside connection for nothing. (2) The test plays through 25 situations of a server that is down and starts a script more than a hundred times. When programs started slowly, one situation reached its time limit, and a whole test run counted as failed. Alone the same case takes about two seconds. (3) Whether a test can ever be spared can only be judged when it is known what it really reads. Reading the code of the tests is not enough: tried on 26 December 2026, that way missed a real fault.
2. **Smallest change:** (1) One call takes the waiting form that the same file already uses elsewhere. The order, the time limit and the handling of errors stay. LIVE: with the installation, on a Windows computer with remote desktop switched on. (2) The cases get a limit that ends only a real hang, and ten of them need fewer starts, because they lay down the marks of the first two looks. LIVE: with the landing, for the tests only. (3) On request, or in the hours that a setting names, each test worker writes down what its test file opened, looked for, listed and started. A script compares two such records with a change. LIVE: switched off after the installation; the setting is empty.
3. **Left out:** (1) The installer itself, its lock, its time limit, and the rule that a failed installation leaves remote desktop off. A second, shorter call to Windows later in the start still blocks. (2) The script itself. The repeat of a whole file in a test run is cut after sixty seconds; that is a change of its own. (3) No test is left out, no result is kept and none is judged in another way.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A Windows computer answers while its desktop helper installs | group-answers-during-the-start-and-calmer-tests.md | upgrades/side-effects/answers-during-the-start-and-calmer-tests.eli16.md |
| The test of the outage notice allows for slow program starts | group-answers-during-the-start-and-calmer-tests.md | upgrades/side-effects/answers-during-the-start-and-calmer-tests.eli16.md |
| A test run can write down which files each test file reads | group-answers-during-the-start-and-calmer-tests.md | upgrades/side-effects/answers-during-the-start-and-calmer-tests.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each is a small change of its own, and no file is shared, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the desktop helper a revert does. For the outage test a revert does. For the record the setting stays empty; a revert takes it out.

## Side-effects questions

1. **Over-block:** Nothing is refused. A real hang in this file shows after ten minutes instead of one or two. None: nothing is held back.
2. **Under-block:** If the server is stopped while the installer works, the installer goes on, its lock refuses a second one, and remote desktop stays off until the start after that. A further mark that the script may write one day in its first two looks would not be noticed by the comparison of the marks. What a test takes from the clock, the network or the environment is not in the record.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The desktop helper gets no new right. The outage test decides nothing outside a test run. The record decides nothing and changes no result. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The start still waits for the installer; only what already runs no longer waits with it. The other cases of this file change the age of the same marks and run all looks as before. A counted run already loads one small file before each worker; both are now loaded from one list.
6. **External surfaces:** Messages and pages are answered during that moment; None; test code only; A file in a folder that the run names; no page and no message.
7. **Multi-machine posture:** The desktop helper concerns only a Windows computer with remote desktop switched on; the other computers of the agent reach it sooner after a restart. The outage test runs only on a Mac, as before. The record is written on the computer that tests, by its own clock, and is sent nowhere.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the server is silent again while the helper installs; nothing is stored. After a revert the outage test has its short limits again. After a revert the recorder is gone; nothing in the product reads its lines.

## Framework generality

The start of the server is the same for every agent program. The outage test knows no agent program. The record touches only the test runner of the project.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the one new case fails. With it all 18659 cases of the 115 named files pass, none skipped. By hand on a real Windows computer a timer beside the installer was silent for 21.1 seconds in the old form and for 0.1 in the new one. The whole start with this change can only be seen after the installation.
- The test file passes on a Mac, 25 cases, and runs only there. Slow starts cannot be made on purpose in a small test, so no case fails by plan without the change, and it is not proven that the test holds in every slow run.
- Without the change exactly three planned cases fail. With it all 10758 cases of the 420 named files pass; six more are switched off on the main line already. The comparison with and without the recorder on 61 files on Linux and 34 on a Mac changed no result. It has not run in a whole counted run yet.

## 6b. Operator-surface quality

No page for the desktop helper changes. No page for the outage test. No page for the record of the tests.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The desktop helper brings no new timer and no retry; its time limit stays. The outage test gets no second try. The record brings no timer; it is written at the end of each test file.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A Windows computer answers while its desktop helper installs: 2026-10-31 #2483 "Windows desktop boot diagnosis".
  - The test of the outage notice allows for slow program starts: 2026-12-25 #5191 "The test of the browser script no longer fails when a program starts slowly"; 2026-12-24 #5067 "The held-lock case allows a slow start and asks for a real refusal"; 2026-12-26 #5387 "The test of the outage notice no longer waits real seconds".
  - A test run can write down which files each test file reads: Earlier landed changes: none near. Words searched: recorder, down, tha, worker, loaded, missed, judged, variables.
- **Differs:** The waiting form of a program call was in the file already; the installer is now called that way too. Four test files got a limit that ends only a hang before; here the number of starts is smaller as well. A file was already loaded before each worker; the recorder takes the same way.

## Constitution check

Checked for each change by 30 December 2026 (one check for the desktop helper; one check for the outage test; one check for the record of the tests), every run completed; every point is answered in the member's record: One completed check for the desktop helper with two points, both answered in its record, One completed check for the outage test with two remarks, both answered in its record, One completed check for the record of the tests with three points, all answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A Windows computer answers while its desktop helper installs

- **Harm:** On a Windows computer with remote desktop switched on, the server installs a small desktop helper at every start. It called that installer in the blocking form: until the installer was done, the whole server stood still. Messages, health checks and timers waited. On 30 December 2026 this was seen after every start of that day. The silence also looked to the server like a sleep of the computer, so it renewed its outside connection for nothing.
- **Smallest change:** one call takes the waiting form that the same file already uses elsewhere. Order, time limit and error handling stay.
- **Left out on purpose:** the installer itself, its lock, its time limit, the order of the start, and the rule that a failed installation leaves remote desktop off.

### Summary of the change

server.ts calls the installer of the desktop helper in the waiting form instead of the blocking form.

### Decision-point inventory

None is added.

### 1. Over-block

None is added. One block that stopped the whole server is gone.

### 2. Under-block

If the server is stopped while the installer works, the installer can live on. When the next server starts in that moment, the lock of the installer refuses the second one, and remote desktop stays off until the start after that. Nothing is damaged. Before, a stop had to wait until the installer was done.

### 3. Level-of-abstraction fit

Simplest sound route: the change stands at the one call that stopped everything. A separate background start would change the order and would need new states; an installer that leaves out unneeded work would be a larger change of another file.

### Framework generality

The start of the server is the same for every program a conversation runs in.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model is asked.

### 5. Interactions

What already runs at this point gets its turn earlier. The start has waited in the same way at many other places before, one of them directly in front of this call, so nothing meets a state that is new. Everything that reads the state of remote desktop is made later.

### 6. External surfaces

None. No text, no button, no route and no setting is new or changed.

### 7. Multi-machine posture

It concerns only a Windows computer on which remote desktop is switched on. Other computers of the same agent reach it sooner after a restart. Nothing new is sent between them, and older versions work with it.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The server of a Windows computer keeps answering while its desktop helper is installed. To be counted after the installation (ACT-2799): how long the server is silent after its first ordinary start with this version, compared with the starts before. No start is made only for the count.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is opened that would have to be closed. The call ends by itself or by its time limit.

### Evidence pointers

tests/unit/wsl-interop-socket.test.ts. To be counted after the installation (ACT-2799): how long the server is silent after its first ordinary start with this version, compared with the starts before. No start is made only for the count.

### Seen before

- **Searched:** the start of the server, the installer, the reader of its errors, and everything that reads the state of remote desktop.
- **Found:** #3479 brought the rule that a failed installation leaves remote desktop off and says why. That rule is kept.
- **Used again:** the waiting form of a program call that the same file already has.
- **Differs:** the server goes on answering while the installer works.
- **Honest limit:** a second, shorter call to Windows later in the start still blocks. It is not part of this change; ACT-2799 counts it together with the start after the installation, due 8 January 2027.

### Constitution check

One completed run on the final record on 30 December 2026 at 16:31 Pacific, 113 standards, 2 possible points, answered here:

- **The case reads the source (Verify the State, Not Its Symbol):** true, and said in the record. This part of the start runs only on Windows, and the machines that test do not. The state itself was looked at by hand: the real installer on a real Windows computer, called in both forms. In the blocking form a timer beside it was silent for 21.1 seconds, in the waiting form for 0.1.
- **The original failure is not shown as gone (Bug-Fix Evidence Bar):** also true. What is shown is the cause and that the waiting form removes it. The whole start of a server with this change can only be seen once it is installed on such a computer. ACT-2799 holds that look, due 8 January 2027; until then nobody says that it is solved.

### Second-pass review

**Reviewer:** Claude Builder Three, a session that did not write the change, on 30 December 2026.

**Verdict:** PASS on the code

1. Nothing runs earlier than before. The call is awaited, so everything behind it keeps its place. Everything that reads the state of remote desktop is made later.
2. What already runs gets its turn while the installer works: the early health answer, messages, the job scheduler and timers. They meet no new state, because the same start already waits at many other places, one of them directly in front of this call.
3. Errors reach the reader of the installer's messages as before. A small trial with a program stopped by the time limit gave the same end and the same text in both forms; the new form kept its timer running.
4. The time limit holds as before.
5. The case reads the source text. That fits here, because this part runs only on Windows. It is red on the old form.
6. Known and accepted: a server stopped while the installer works can leave the installer running. If the next server starts in that moment, remote desktop stays off until the start after that. Nothing is damaged.
7. The reader ran no tests. The test runs are listed apart. Machine Stewardship wrote the change, these papers and the package; another session, Small Failures, reads the package.

Tier 1. Runtime file: src/commands/server.ts. Test file: tests/unit/wsl-interop-socket.test.ts.

- **Harm removed.** On a Windows computer with remote desktop switched on, the server installs a small desktop helper at every start. It called that installer in the blocking form: until the installer was done, the whole server stood still. Messages, health checks and timers waited. On 30 December 2026 this was seen after every start of that day. The silence also looked to the server like a sleep of the computer, so it renewed its outside connection for nothing.
- **Smallest change.** One call takes the waiting form that the same file already uses elsewhere. Order, time limit and error handling stay.
- **Left out on purpose.** The installer itself, its lock, its time limit, the order of the start, and the rule that a failed installation leaves remote desktop off.
- **Over-block and under-block.** Nothing is refused.
- **Failure.** If the installer fails or takes too long, remote desktop stays off, the reason is noted, and the start goes on. That is as before. The time limit is not changed here: it is about six times what the real installer needed in the measurement, and it is what keeps a hanging installer from holding the start for ever.
- **Does the server wait?** The start still waits for the installer, with the same time limit. Only what already runs no longer waits with it.
- **Layer and authority.** No new authority. See docs/signal-vs-authority.md.
- **Multi-machine posture.** It concerns only a Windows computer on which remote desktop is switched on. Other computers of the same agent reach it sooner after a restart. Nothing new is sent between them, and older versions work with it.
- **External surfaces.** None. No text, no button, no route and no setting is new or changed.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation

### Seen before

- **Searched:** the start of the server, the installer, the reader of its errors, and everything that reads the state of remote desktop.
- **Found:** #3479 brought the rule that a failed installation leaves remote desktop off and says why. That rule is kept.
- **Used again:** the waiting form of a program call that the same file already has.
- **Differs:** the server goes on answering while the installer works.
- **Honest limit:** a second, shorter call to Windows later in the start still blocks. It is not part of this change; ACT-2799 counts it together with the start after the installation, due 8 January 2027.

### Constitution check

One completed run on the final record on 30 December 2026 at 16:31 Pacific, 113 standards, 2 possible points, answered here:

- **The case reads the source (Verify the State, Not Its Symbol):** true, and said in the record. This part of the start runs only on Windows, and the machines that test do not. The state itself was looked at by hand: the real installer on a real Windows computer, called in both forms. In the blocking form a timer beside it was silent for 21.1 seconds, in the waiting form for 0.1.
- **The original failure is not shown as gone (Bug-Fix Evidence Bar):** also true. What is shown is the cause and that the waiting form removes it. The whole start of a server with this change can only be seen once it is installed on such a computer. ACT-2799 holds that look, due 8 January 2027; until then nobody says that it is solved.

### Framework generality

The start of the server is the same for every program a conversation runs in.

## Member: The test of the outage notice allows for slow program starts

### Three questions

1. **Harm removed, and how often:** on 30 December 2026 a whole test run turned red at 12:49, partly by this file. Every case in it was slow, and one reached its limit of 90 seconds. Alone the same case takes about two seconds.
2. **Smallest change:** one test file. Its cases get a limit that ends only a real hang. Ten cases that are about what follows the notice no longer run the first two looks of the watchdog; they lay down the marks of those looks.
3. **Left out on purpose:** the repeat of a whole file in a test run is cut after sixty seconds; that is a change of its own. The watchdog script stays as it is.

### What is known and what is inferred

- Why programs started slowly at that time is not measured. This change lets the test wait; it does not make the starts faster.
- A real hang in this file shows after ten minutes instead of one or two.
- The laid marks are compared with the real ones in one case. A further mark that the script may write in its first two looks one day would not be noticed by that comparison.
- This file runs only on a Mac, as before; on Linux its cases are skipped.

### What changes

- **A limit only for a hang:** every case may take ten minutes. On a Mac with free time the longest takes under four seconds, and in the slow run it took 90; a case that needs ten minutes hangs. This limit, not the smaller number of starts, is what allows for slow starts.
- **Fewer starts:** where a case begins with a server that is down and already reported, the marks of the first two looks are laid down and only the third look runs. A mark left over from an earlier outage ends the case red.
- **The marks are checked:** the case about a whole outage still runs every look and compares the laid marks with the real ones.

### 1. Over-block

None.

### 2. Under-block

None known beyond the limits above. No case is gone. The recovery that must remove its marks is still checked: a mark left behind ends the case.

### 3. Level-of-abstraction fit

In the one test file.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

Other cases of this file change the age of the same marks. They run all looks as before.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: The change rests on the standard Zero-Failure: a test that fails without a fault in the product is repaired, not repeated. Required outcome: the test of the outage notice gives the same result on a busy computer as on a quiet one. Failure prevented: a whole run is repeated because programs started slowly. Guard: no case has a limit near its running time any more. Slow starts of all programs were not made on purpose, so no red case is claimed, and it is not proven that the test holds in any slow run.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** earlier repairs of tests that start programs, by the name of this file and by meaning over landed changes and orders
- **Nearest record:** the landed change of 24 December 2026 that lets four test files wait longer for the program they start
- **Found:** a limit there ends only a hang; the same is done here
- **Differs:** this file starts the whole script again and again, so the number of starts is made smaller as well.

### Constitution check

Run once, 113 standards checked, two remarks. No code was changed after it; three sentences in the paper are more careful.
- Verify the State, Not Its Symbol, ten minutes as a sign of a hang: kept. The limit decides about no person and no product; it only ends a test that would otherwise wait for ever. The measure is the slow run itself: the slowest case took 90.1 seconds there and under four on a quiet Mac, so ten minutes is more than six times the slowest seen. A slow case that still advances past ten minutes would be ended too; that has not been seen.
- Bug-Fix Evidence Bar, no reproduction under controlled conditions: right. The failure was seen in one full run and read in its report. It was not made again on purpose, and the repaired file has run green on a Mac at ordinary load only. The paper said that the test no longer fails for this reason; it now says that it allows for slow starts.

### Second-pass review

**Reviewer:** Echo Bugs (non-author) read the test against the watchdog script, without running it. It found one fault: marks laid over old ones would have hidden a recovery that does not remove them, so the case about a second outage would no longer have proved its name. That is repaired: a mark left over ends the case. CODE PASS (30 December 2026) for the change with exactly that repair. The long limit hides no fault, because no case says anything about speed.

## Member: A test run can write down which files each test file reads

- **Harm:** Every test file runs for every change, also when nothing it reads has changed. A full run takes about ten minutes (26 December 2026). Whether a result may ever be kept can only be judged when it is known what a test file really reads. Reading the code of the tests is not enough: tried on 26 December 2026, that way missed a real fault.
- **Smallest change:** On request, or in the hours that a setting names, each test worker writes down what its test file opened, looked for, listed and started, one line for each test file. A script compares two such records with a change and says which files would have been left out, and why the others would not.
- **Left out on purpose:** Nothing is left out, no result is kept and none is judged in another way. Without the variable INSTAR_TEST_INPUTS the recorder is not loaded at all. The setting is empty after the installation, so no run records by itself.

### Summary of the change

On request a test run writes down what each test file read. It records only; no test is left out.

### Decision-point inventory

The recorder decides nothing. The comparing script only prints which files would have been left out; nothing reads its answer.

### 1. Over-block

None: nothing is held back.

### 2. Under-block

What a test takes from the clock, the network, the machine or the environment is not in the record. The head of the recorder says so.

### 3. Level-of-abstraction fit

Simplest sound route: It stands before the test runner in each worker, because code that keeps its own copy of a file function would otherwise be missed.

### Framework generality

It touches only the test runner of this repository. No framework of an agent is involved.

### 4. Signal and authority

No authority: it writes a file and changes no result. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A counted run already loads one small file before each worker; both are now loaded from one list. A Node program that a test starts is recorded too and does not see the variables.

### 6. External surfaces

No page and no message is changed. The record is a file in a folder that the run names.

### 7. Multi-machine posture

Each test run writes on the machine it runs on. Nothing is sent to another machine. The hours of the setting go by the clock of the machine that runs the tests.

### 8. Rollback cost

Reverting takes the recorder out; nothing in the product stores or reads its lines.

### Conclusion

Wide in what it watches, small in what it can do. To be looked at after the landing: the first full runs with the record switched on. No result may differ from a run without it, and if a run takes more than 3 percent longer somebody looks at the cost again.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Asked for: one line for each test file. Not asked for: not loaded. Whoever sets the hours also names where the records are cleared; the recorder clears nothing.

### Evidence pointers

tests/unit/test-setup-record-inputs.test.ts, tests/unit/localVerify/LocalVerifyService.test.ts, tests/setup/record-inputs.cjs, tests/setup/test-runner-bound.config-eval.ts, tests/vitest-setup.ts. To be looked at after the landing: the first full runs with the record switched on. No result may differ from a run without it, and if a run takes more than 3 percent longer somebody looks at the cost again.

### Seen before

- **Searched:** the setup of the test runner, the file that is loaded before each worker, the way a variable reaches a counted run, and the runner's own list of loaded modules.
- **Reused:** the place where a file is already loaded before each worker, and the runner's own module list.
- **Found:** a counted run drops every variable that is not on a short list, so a variable of the server would never reach the tests. The run therefore gets it from the setting, at the place where its own input is put together.
- **The setting:** `monitoring.localVerify.recordInputs` with a folder and two hours. It is read when a run begins, where the input of a run is put together, so it needs no new start of the server.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **Self-hosting.** Kept. This is part of the tests of this repository, not a tool an agent or a user is given. It stands beside the other files that prepare a test run. If the notes prove good enough to skip a test later, that step is a change of its own and answers the question again.
- **Judgment within floors.** Right, and made clear: 3 percent is the figure at which somebody looks again, not a limit in the program. Nothing stops a run for it, and a dearer run that shows something worth knowing may be kept by decision.
- **No deferrals.** The comparison with and without the recorder was made before the landing, on 61 files on Linux and 34 on a Mac, and changed no result. What remains needs a counted full run, which exists only after the landing. It is recorded as a task with a date and an owner outside this change, and until it is done no run records by itself.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole code and then the last difference on 27 December 2026.

**Verdict:** CODE PASS on 27 December 2026 on head 109565734fbd3e6e21c16bb14c70997a1a72f4a8, carried on 30 December 2026 to head f0f3a652d6946c8efe02833810b926ca03368001. The code was read on 2fcf32e0; since then only one line of a test was changed.

1. The reader asked that nothing stays behind in the temp folder. The working file now lies in the output folder of the run.
2. The reader sees two narrow ways in which the recorder could change a result: a test whose false program is itself called “node” sees two more variables, and a test that starts Node with file permissions cannot read the recorder. A comparison of 61 test files with and without the recorder changed no result.
3. The head without the change holds only the new test file. It cannot be loaded there, because the recorder and the script do not exist. The reader accepted that as the planned red.
4. The setting with the hours came later on the same day. The reader read that difference too: it is read at the start of each run, an unusable setting records nothing, and the run's other variables stay as they were.
5. The change was later moved onto the newest release. A program compared all added and removed lines file by file: all the same. The reviewer did not read it a second time.

Tier 1. Runtime file: src/localVerify/LocalVerifyService.ts, src/localVerify/localVerifyWiring.ts, scripts/compare-test-inputs.mjs. Test file: tests/unit/test-setup-record-inputs.test.ts, tests/unit/localVerify/LocalVerifyService.test.ts, tests/setup/record-inputs.cjs, tests/setup/test-runner-bound.config-eval.ts, tests/vitest-setup.ts.

- **Harm removed.** Every test file runs for every change, also when nothing it reads has changed. A full run takes about ten minutes (26 December 2026). Whether a result may ever be kept can only be judged when it is known what a test file really reads. Reading the code of the tests is not enough: tried on 26 December 2026, that way missed a real fault.
- **Smallest change.** On request, or in the hours that a setting names, each test worker writes down what its test file opened, looked for, listed and started, one line for each test file. A script compares two such records with a change and says which files would have been left out, and why the others would not.
- **Left out on purpose.** Nothing is left out, no result is kept and none is judged in another way. Without the variable INSTAR_TEST_INPUTS the recorder is not loaded at all. The setting is empty after the installation, so no run records by itself.
- **Over-block and under-block.** A test file that starts another program, a thread or an unknown add-on is marked “always run”, although its result might not depend on it. That is on purpose.
- **Failure.** A fault in the recorder leaves out the line or marks it, and the test goes on. A file without a line counts as one that must always run.
- **Does the server wait?** No.
- **Layer and authority.** No authority: it writes a file and changes no result. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each test run writes on the machine it runs on. Nothing is sent to another machine. The hours of the setting go by the clock of the machine that runs the tests.
- **External surfaces.** No page and no message is changed. The record is a file in a folder that the run names.
- **Rollback.** Reverting takes the recorder out; nothing in the product stores or reads its lines.
- LIVE: on with the installation

### Seen before

- **Searched:** the setup of the test runner, the file that is loaded before each worker, the way a variable reaches a counted run, and the runner's own list of loaded modules.
- **Reused:** the place where a file is already loaded before each worker, and the runner's own module list.
- **Found:** a counted run drops every variable that is not on a short list, so a variable of the server would never reach the tests. The run therefore gets it from the setting, at the place where its own input is put together.
- **The setting:** `monitoring.localVerify.recordInputs` with a folder and two hours. It is read when a run begins, where the input of a run is put together, so it needs no new start of the server.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **Self-hosting.** Kept. This is part of the tests of this repository, not a tool an agent or a user is given. It stands beside the other files that prepare a test run. If the notes prove good enough to skip a test later, that step is a change of its own and answers the question again.
- **Judgment within floors.** Right, and made clear: 3 percent is the figure at which somebody looks again, not a limit in the program. Nothing stops a run for it, and a dearer run that shows something worth knowing may be kept by decision.
- **No deferrals.** The comparison with and without the recorder was made before the landing, on 61 files on Linux and 34 on a Mac, and changed no result. What remains needs a counted full run, which exists only after the landing. It is recorded as a task with a date and an owner outside this change, and until it is done no run records by itself.

### Framework generality

It touches only the test runner of this repository. No framework of an agent is involved.
