# Side-Effects Review — Every Test Run Stops Fetching A Program It Never Uses

**Version / slug:** `group-install-without-the-tunnel-program`
**Change class:** no-behaviour-change — a test run installs the same packages; one of them no longer loads a program that no test starts

## What this change holds

Harm. Each complete test run loads about 36 MB from outside; 20 MB of it is one program, the tunnel's, which no test uses. In the seven days before 28 December 2026 the test machine installed 690 times. On a phone network each run would cost that much of the data plan. No failed run was ever seen from it.
Smallest change. npm runs install scripts with a shell of our choice; ours is five lines and leaves out the script of this one package.
Left out. No kept copy of the program, no list of versions, nothing to renew. The installed Instar still loads its tunnel program as before.

## Decision points

One. **Does this install script run?** By the name npm itself gives the package: `cloudflared` no, every other one yes.

## Over-block and under-block

Under-reach: a package that loads something else from outside still does; the prebuilt parts of the database, 4.4 MB, stay as they are. Over-reach: a test that really starts the tunnel program would now find none; none of the 221 files that name it does.

## Failure modes

The file is missing in the tested tree: the installation is the old one. The file is not executable: npm says so and the run ends as an error of the installation, not as a red test. npm stops naming the package: the script runs and loads as before.

## Self-action

None added.

## Class-Closure Declaration

`unbounded-self-action`: guard, every install of a test run leaves the one download out (tests/unit/localVerify/orchestrator.test.ts).

## Signal vs authority

No judgement: one fixed name.

## Multi-machine posture

machine-local BY DESIGN: each machine installs for the runs it does itself; the file travels with the tested tree.

## Team posture

There is no new permission.

## Rollback cost

Take the commit back; no stored data depends on it. The kept installation is made anew by itself, because the file is one of its inputs.

## Seen before

- **Searched:** every `npm ci` of a test run, npm's own switches for install scripts, and the tests that name the tunnel program.
- **Found:** the switch to skip install scripts skips all of them, and the database needs its own; the package has no switch to skip the download.
- **Differs:** npm's setting for the shell reaches exactly one script.

## Constitutional review

One run on 28 December 2026, before the test results were in: two findings, each answered.
- **Structure Decides Alone Only on an Exact Match** (a later version of the package could need another step at installation): then that step is left out in test runs only, never for a person who installs Instar. No test starts this program, so nothing in a test run depends on its setup; if a test ever does, it turns red in the first run and names the missing program.
- **Verify the State, Not Its Symbol** (a sample script does not show a real installation): the real one is in the evidence below. A free Mac at GitHub installed with this shell, the tunnel program was not there afterwards, the database part loaded and answered a question, and all 221 test files that name the program ran on that installation.

## Second-pass review

**simplestRobustRoute** Outcome: a test run does not load the tunnel program. Failure prevented: 20 MB a run, 690 times in a week, for nothing. Simpler route: npm's switch that skips every install script; it fails because the database part would then be missing and most tests with it. Guard: the case compares the shell with the ordinary one on a script with quotes, two streams and an exit number.

**Reviewer:** Ladder Operations, who did not write it, read the whole change on 28 December 2026: CODE PASS on ce53fa35. This way is better than the kept copy that was first ordered: nothing to renew and nothing to check. The new file is one of the inputs of the kept installation, so that is made anew when it changes; a tested tree without it installs as before; only `npm ci` gets the shell, no test does. The paper has to say that no failed run was ever seen; the harm is 20 MB a run.
