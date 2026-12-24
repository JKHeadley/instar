# Three causes of a second try less

**Change class:** correction — corrects: observed: on 24 December 2026 the look for left-over workers counted a process that was already ending, and a check of main needed a second try; between 22 and 24 December 2026 six jobs on GitHub ended during the package installation while files for a graphics card were fetched; and on 20 and 21 December 2026 two chat tests needed a second try because Chrome did not answer at its start — surface: the single run of a failed test file, the CI workflow on GitHub and two tests with a real browser

These three changes share no file and are tested together. Each removes one reason why a check had to run twice or was red although nothing was wrong.

When a test file fails, the program runs it once alone to find out why, and afterwards looks whether that run left a process behind. Sometimes the list still showed a process that was already ending, and a finished result was thrown away. Now such a process is not counted. A process that really still works is found as before.

When GitHub prepares a check, it installs our packages. One of them also fetched large files for a graphics card that these machines do not have, and six times in three days that download did not finish and ended the job. The package has a switch to leave the download out, and it is on now.

Two chat tests start a real browser. Twice the browser did not answer at its start. They now use the helper that starts it once more, only after exactly this error.

There is nothing to set.

## A process that is ending is not a survivor

When one of our tests fails, the test line runs that one file again by itself to find out why. Afterwards it looks whether the run left a program behind that is still working. If it finds one, it stops it, and the result of the run is thrown away, because it cannot be trusted.

The look uses the list of running programs that the computer keeps. On a Mac that list also names programs that are just ending. They do nothing any more and disappear a moment later. The look counted them as still working.

So a good result was sometimes thrown away, after a wait of five seconds. We measured it on a Mac: in 18 of 800 looks a program that was only just ending was counted. One of our own tests also had to run a second time because of it, on 24 December.

The list can say for each program what state it is in. The look now asks for that too and leaves out programs that are ending or have ended. In the same 800 looks it was wrong 0 times.

A program that is really still working is found and stopped as before. This part belongs to the test line; nothing changes for a person who uses the agent.

## Two chat tests start Chrome once more

Instar has a chat page in the browser. A message that could not be sent yet is kept in the browser, also when the browser is closed and opened again. Two of our tests check exactly that with a real Chrome: they write, close Chrome, open it again and look whether the message is still there.

Now and then the newly opened Chrome does not answer in time. Nothing is wrong with the chat page then; the browser itself did not get going. It happened once on 20 December and once on 21 December. Each time the test was red and the whole file had to run again, and the second run was green.

Our passkey tests know the same trouble. They use a small helper: if Chrome does not answer at the start, it is closed and started once more. A second silence counts as a failure.

The two chat tests now use the same helper. It helps only with this one error at the start. Everything the tests check about the kept message is the same as before, and nothing in the product changes.

## The installation leaves the graphics card files out

Every time a change reaches our main version, GitHub builds it and tests it on its own machines. Each of these jobs begins by installing the packages that Instar needs.

One of these packages can calculate on an ordinary processor or on a graphics card. On Linux its installer fetches extra files for graphics cards from another server. The machines of GitHub have no such card, and none of our tests asks for one. The files are fetched and never used.

Between 22 and 24 December that other server did not answer six times. Each time the installation gave up, and the whole job ended before a single test had run. Two runs of our main version were marked as failed for this reason alone, although nothing was wrong with the program.

The package has a switch to leave these files out. We now set it wherever a job on Linux installs these packages. The part for the ordinary processor comes with the package itself, so the tests have what they need. One small test makes sure the switch stays in place, also for jobs that are added later.

The published program does not change, and neither do our own machines.
