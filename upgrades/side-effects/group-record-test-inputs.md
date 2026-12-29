- **Harm:** Every test file runs for every change, also when nothing it reads has changed. A full run takes about ten minutes (26 December 2026). Whether a result may ever be kept can only be judged when it is known what a test file really reads. Reading the code of the tests is not enough: tried on 26 December 2026, that way missed a real fault.
- **Smallest change:** On request, or in the hours that a setting names, each test worker writes down what its test file opened, looked for, listed and started, one line for each test file. A script compares two such records with a change and says which files would have been left out, and why the others would not.
- **Left out on purpose:** Nothing is left out, no result is kept and none is judged in another way. Without the variable INSTAR_TEST_INPUTS the recorder is not loaded at all. The setting is empty after the installation, so no run records by itself.

# Side-Effects Review — Group: a test run can write down which files each test file reads

**Version / slug:** `group-record-test-inputs`

**Change class:** no-behaviour-change — a tool for our own test runs that has to be asked for; without the variable and without the setting nothing of it is loaded and every test runs as before.

## Summary of the change

On request a test run writes down what each test file read. It records only; no test is left out.

## Composition

The single member is upgrades/side-effects/record-test-inputs.md, with its plain record upgrades/side-effects/record-test-inputs.eli16.md and its release fragment upgrades/next/record-test-inputs.md.

## Decision-point inventory

The recorder decides nothing. The comparing script only prints which files would have been left out; nothing reads its answer.

## 1. Over-block

None: nothing is held back.

## 2. Under-block

What a test takes from the clock, the network, the machine or the environment is not in the record. The head of the recorder says so.

## 3. Level-of-abstraction fit

Simplest sound route: It stands before the test runner in each worker, because code that keeps its own copy of a file function would otherwise be missed.

## Framework generality

It touches only the test runner of this repository. No framework of an agent is involved.

## 4. Signal and authority

No authority: it writes a file and changes no result. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

A counted run already loads one small file before each worker; both are now loaded from one list. A Node program that a test starts is recorded too and does not see the variables.

## 6. External surfaces

No page and no message is changed. The record is a file in a folder that the run names.

## 7. Multi-machine posture

Each test run writes on the machine it runs on. Nothing is sent to another machine. The hours of the setting go by the clock of the machine that runs the tests.

## 8. Rollback cost

Reverting takes the recorder out; nothing in the product stores or reads its lines.

## Conclusion

Wide in what it watches, small in what it can do. To be looked at after the landing: the first full runs with the record switched on. No result may differ from a run without it, and if a run takes more than 3 percent longer somebody looks at the cost again.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Asked for: one line for each test file. Not asked for: not loaded. Whoever sets the hours also names where the records are cleared; the recorder clears nothing.

## Evidence pointers

tests/unit/test-setup-record-inputs.test.ts, tests/unit/localVerify/LocalVerifyService.test.ts, tests/setup/record-inputs.cjs, tests/setup/test-runner-bound.config-eval.ts, tests/vitest-setup.ts. To be looked at after the landing: the first full runs with the record switched on. No result may differ from a run without it, and if a run takes more than 3 percent longer somebody looks at the cost again.

## Seen before

- **Searched:** the setup of the test runner, the file that is loaded before each worker, the way a variable reaches a counted run, and the runner's own list of loaded modules.
- **Reused:** the place where a file is already loaded before each worker, and the runner's own module list.
- **Found:** a counted run drops every variable that is not on a short list, so a variable of the server would never reach the tests. The run therefore gets it from the setting, at the place where its own input is put together.
- **The setting:** `monitoring.localVerify.recordInputs` with a folder and two hours. It is read when a run begins, where the input of a run is put together, so it needs no new start of the server.

## Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **Self-hosting.** Kept. This is part of the tests of this repository, not a tool an agent or a user is given. It stands beside the other files that prepare a test run. If the notes prove good enough to skip a test later, that step is a change of its own and answers the question again.
- **Judgment within floors.** Right, and made clear: 3 percent is the figure at which somebody looks again, not a limit in the program. Nothing stops a run for it, and a dearer run that shows something worth knowing may be kept by decision.
- **No deferrals.** The comparison with and without the recorder was made before the landing, on 61 files on Linux and 34 on a Mac, and changed no result. What remains needs a counted full run, which exists only after the landing. It is recorded as a task with a date and an owner outside this change, and until it is done no run records by itself.

## Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole code and then the last difference on 27 December 2026.

**Verdict:** CODE PASS on 27 December 2026 on head 109565734fbd3e6e21c16bb14c70997a1a72f4a8. The code was read on 2fcf32e0; since then only one line of a test was changed.

1. The reader asked that nothing stays behind in the temp folder. The working file now lies in the output folder of the run.
2. The reader sees two narrow ways in which the recorder could change a result: a test whose false program is itself called “node” sees two more variables, and a test that starts Node with file permissions cannot read the recorder. A comparison of 61 test files with and without the recorder changed no result.
3. The head without the change holds only the new test file. It cannot be loaded there, because the recorder and the script do not exist. The reader accepted that as the planned red.
4. The setting with the hours came later on the same day. The reader read that difference too: it is read at the start of each run, an unusable setting records nothing, and the run's other variables stay as they were.
