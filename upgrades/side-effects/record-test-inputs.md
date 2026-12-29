# A test run can write down which files each test file reads: side effects

**Change class:** no-behaviour-change — a tool for our own test runs that has to be asked for; without the variable and without the setting nothing of it is loaded and every test runs as before.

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

## Framework generality

It touches only the test runner of this repository. No framework of an agent is involved.
