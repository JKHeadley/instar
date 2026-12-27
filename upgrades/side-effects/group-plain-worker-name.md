# Side-Effects Review — Test Workers Stay Off the Mac App List

**Version / slug:** `group-plain-worker-name`
**Change class:** correction — corrects: observed: on 26 December 2026 each worker of a counted run registered as a running app on the Mac that tests every landing, and system services kept up with that list during a run, with about 2.7 processor cores while a browser was open there and about 0.8 after it was closed — surface: the workers of a counted run keep their name to themselves

## What this change holds

Harm. The test runner gives each worker a name. On a Mac in the desktop session, Node then enters the worker in the list of running apps, and each program that watches this list walks through all entries whenever a worker comes or goes. On the test machine that carries every landing this took about 2.7 processor cores during a run on 26 December 2026. Closing a browser there at 16:03 already freed the larger part; about 0.8 of a core is left, and that is what this change can win.
Smallest change. In a counted Local Verify run each worker first loads one small file, which keeps the name inside the worker and no longer hands it to the system. Name, reading and writing stay as they are for the tests.
Left out. Runs started by hand keep their names, because the session watchdog knows a running test by them. The main process of the runner keeps its name too. No change to the program itself.

## Decision points

None in the program. The test setup loads the file only when the run names its progress file, which only Local Verify does.

## Over-block and under-block

None. No test is left out, added to a list or judged differently.

## Failure modes

If anything in the file fails, that is swallowed: the worker goes on and is named as before; a case holds this. If the file were missing, a worker could not start and the run would be red at once; it lies in the same folder as the setup that names it, and a case checks that it is there. A plain value instead of a getter and a setter would look right and do nothing, because Node still hands it on; the case that asks the system for the name of a real worker fails then. A program that a test forks takes over the options of its parent; the file removes itself from them, so only the worker is affected. A test that sets the name of its own child program is not affected, since the child loads nothing. Worker threads never could name the process. The clean-up of left-over workers goes by the folder in the command line, which a named worker hides and a nameless one shows, so it finds them better than before.

## Self-action

None.

## Class-Closure Declaration

`unbounded-self-action`: n/a, only the test setup and test files change and no action is added.

## Signal vs authority

Unchanged. The change adds no check and no permission.

## Multi-machine posture

machine-local BY DESIGN: it acts inside one test worker on the machine that runs it and holds no state. It comes with the source of the tested commit, so every test machine has it with the first run after the landing.

## Team posture

There is no new permission.

## Rollback cost

Revert the change. It sits only in the test setup of the repository; nothing is stored and nothing is installed.

## Seen before

- **Searched:** every place in the program, scripts and tests that reads or sets the name of a process, and the earlier changes to the test setup.
- **Found:** the session watchdog reads the names of the runner and its workers; three earlier changes made each worker lighter (#4843, #5020, #5170).
- **Differs:** those saved work inside the worker. This saves work that other programs of the Mac do because of the worker.

## Constitutional review

One run on 26 December 2026, 113 standards, two questions.

- **No case proves that the Mac's list stays empty (Verify the State, Not Its Symbol).** True. The case asks the system for the name of a real worker, which is what puts it on the list. The list itself was measured by hand on a Mac: one entry without the file, none with it. The three system services are read again in the first counted run after the landing.
- **Can the session watchdog still see a counted run (Side-Effects Review Gate).** Yes. The main process of the runner keeps its name in every run. The watchdog looks at programs inside agent sessions; a counted run is started by the server and stands in none. Runs by hand keep all names.

## Second-pass review

**simplestRobustRoute** Outcome: a counted run no longer keeps the test machine busy with the list of running apps, about 0.8 of a core today and about 2.7 as soon as a browser is open there. Failure prevented: slower tests on the machine that every landing waits for. Simpler routes: closing the browser there was done first and freed the larger part, but the cause stays and the loss returns with the next open program; starting the run outside the desktop session would lose the fast cores. Guard: one case starts two real runs and asks the system for the name of a worker, one case holds that all five test configurations load the file in a counted run and none does otherwise.

**Reviewer:** Ladder Operations, who did not write this change, read every line of all five files on 26 December 2026: passed. It asked for one repair, made before the tests ran: a failure in the small file is swallowed and the worker goes on as before. It checked that the option is added beside what a configuration already has, that pool sizes stay, that every counted lane names its progress file, that runs by hand keep the names, and that nothing which cleans up workers finds them by name.
