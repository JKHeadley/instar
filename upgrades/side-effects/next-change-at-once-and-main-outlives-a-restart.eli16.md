# Two corrections of the test line: the next change starts right behind a landing, and a run of main outlives a restart

**Change class:** correction — corrects: observed: on 26 December 2026 the change-over from one full test run to the next took 54 minutes of the day; in one of sixteen landings the next change waited about 20 seconds longer because the testing machine still read as overloaded by the run that had just ended; read in the code on 27 December 2026: a restart of the leading server gives up and cancels a run of main on another machine, although the design of these runs says that a restart goes on asking for the same attempt — surface: the test line of main (Local Verify) and its runs of main on another machine

These two corrections of the test line belong together and are tested together.

When a complete test run ended, the testing machine was sometimes passed over for about twenty seconds, because its load report still showed that run. Now the machine is asked directly, and the next change can start at once.

Main can be tested on a second machine. When the server of the first machine restarted meanwhile, that test was cancelled. Now it goes on, and its result is taken in after the restart, with all the same checks.

To undo both, revert the change.

## The next change starts right behind a landing

Every change is tested completely before it lands. When one test ends, the change lands and the next test begins. The time between the two is lost: the testing machine stands still.

This change removes two small pieces of that time.

The first piece is a misunderstanding. Before a machine gets a test, the line looks at a report of how busy it is. The report can be a minute old. Right after a test it still shows that test. So the line reads "overloaded" and passes over the machine that has just become free. About twenty seconds later it looks again. Now it remembers when its own test ended there. If the report shows nothing but a busy processor, and our own test ended less than ninety seconds ago, that is most likely our own test seen late. It is not proof. So the machine is then asked directly whether it is free, as always, and its answer decides.

If the report shows anything else, such as short memory or a slow server, the machine is still passed over. And whenever nothing starts right behind a landing, the log now says why. Before, it said nothing.

The second piece is a calculation. Sometimes a release lands while a test is running. A release only changes version numbers, and a short calculation proves that. It took three seconds after each such test. All it needs is known minutes earlier, so it is now made during the test. If anything is different at the end, it is made again as before.

Nothing about the test itself is shorter.

To undo the change, revert it.

## A run of main on another machine goes on when the leading server restarts

Every change is tested completely before it lands. From time to time main itself is tested as well, often on a second machine, so that the first one can go on with other work.

The first machine is in charge. It asks the second one for the result. Now and then the server of the first machine restarts, for example to install a new version. The second machine keeps working during that time.

For the test of a change this was solved a while ago. After the restart the first machine looks at its notes. If it was in charge without a break, and the change is still the same, it goes on asking and takes the result.

For the test of main one line said: give it up. So a test that was almost finished was cancelled and had to start again. The notes for it were there all the time; they were just not used. The description of these tests even says that they go on after a restart.

Now that line is gone. The test of main is kept under the same conditions as the test of a change. All checks of its result stay as they were. If main has moved on meanwhile, the result only counts for the version that was tested.

One case remains: if the new version changes the test program itself, the old result cannot count, and main is tested again.

To undo the change, revert it.
