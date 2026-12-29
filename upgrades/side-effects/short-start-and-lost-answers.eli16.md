# A start waits ten seconds for GitHub, and lost answers delay nothing

**Change class:** correction — corrects: observed: on 22, 23 and 28 December 2026 the run of the main branch at GitHub ended before its first test because the host of the test model refused the download, and it was reported as a red main; and on 28 December 2026 the server stood still for 128 seconds an hour while the full check of main ran beside it, and for 41 seconds an hour without it; and on 29 December 2026 a start took three and a half minutes because GitHub gave no list; and a missed reply from a running check could delay its finished result by a minute; five of 402 results came more than fifteen seconds late. S2203 changes no behaviour, only the order of steps — surface: the notice about the state of main, pages and messages on the machine that also runs the test line, when GitHub does not answer, a restart of the agent no longer takes minutes, the asking for the result of a check on another computer, and the order of the first steps in a full test run

These five small changes are tested together.

Before our tests may start, the program is built and about sixty small checks look for broken house rules. These came one after the other. Most checks do not need the finished program, so now they work while it is being built. Every check still runs, and a new one can never quietly run too early.

When the outside host refused a small model file, no test ran, and the report still said the main branch was red. Now it says "not tested: test model download refused". That is not a pass: whatever waits for a proof goes on waiting. Any other error still makes the report red.

After changes land, all tests run once more on the result. By day that long check made the apps stand still, because it ran on the same computer. Now the hourly run at GitHub counts by day. Without an answer for two hours our computer runs the check itself, and nothing that is unknown ever counts as green.

When the program starts, it asks GitHub which changes are still open. One night no answer came, and it asked about 499 changes one by one while nobody could reach it. Now it waits at most ten seconds for GitHub and then goes on, and only the testing of changes waits longer.

When another computer runs a check for your agent and one answer gets lost, your agent now asks again after about five seconds instead of a minute. The extra question only reads the result and never starts a second run.

To undo all five, revert the change.

## The rule checks run beside the build

Before our tests may start, two things have to happen. The program is put together from its source, and about sixty small checks look for broken house rules in that source. Until now these came one after the other, like a cook who only begins to lay the table when the last pot has left the stove.

Most of the checks do not need the finished program at all. They read the source, and the source is there from the beginning. So they can work while the program is being put together. The computer has enough hands for both.

Two things had to be looked at with care. The very first step of the build writes a file that some checks read, so it still runs alone, before everything else. And one check reads a file that a later build step makes, so that one waits until the build is done.

This was worked out for exactly today's list of steps and checks. The program knows a fingerprint of both lists. If somebody adds a step or a check, the fingerprint no longer fits and everything runs one after the other as before, until the new list has been read. So a new check can never quietly run too early.

If both the build and a check fail, the build is named first, because a broken build is usually the reason for the rest.

## A refused model download is reported as not tested

Once an hour GitHub runs all our tests on the newest state of the code. Some of these tests need a small language model, files of about 90 megabytes, which is fetched from an outside host before the first test begins.

Sometimes that host refuses because too many people ask at once. Then no test runs at all. Until now the report still said that the main branch was red, as if a test had failed. Somebody then looked for a broken test, and there was none.

Now the report says what happened: not tested, the test model could not be downloaded. It also says that this is no proof that everything is fine. Anything that waits for a proof goes on waiting for the next run.

The rule is narrow on purpose. It applies only when the host refused the file, in exactly the words our own step writes, and when nothing else went wrong in that part of the run. If there is any other error, the report says red, as before. No test is left out and nothing is let through that was held before.

## By day the full check of main is left to GitHub

The program has a very large set of tests. After changes land, the whole set runs once more on the finished result. That check takes more than half an hour and keeps a computer busy.

Until now it ran on the same computer that serves the apps. While it ran, the apps stood still about three times as long as otherwise. At night nobody minds. By day somebody is waiting.

GitHub runs the same set about once an hour anyway. So between seven in the morning and eleven at night we wait for its answer. If it is green, that counts. If it is red and names test files, we first ask those few files here, because sometimes a test fails only there. That takes about a minute. If they fail here too, the full check runs here at once.

Some things must not happen. Silence is never green: without an answer for two hours our computer runs the check itself. An answer about an older state does not count. A test that could not even start does not count either. And when the result is known to be broken, nothing new goes in until a later run is green, as before.

A few tests only work on a Mac, and GitHub leaves them out. Every single change still runs them on one of our Macs before it lands. The combination of two changes is seen by them at night.

## A start waits ten seconds for GitHub, not minutes

Imagine a shop whose owner phones a supplier every morning before opening the door. Most days the supplier picks up at once and nobody notices. One night the line was dead. So the owner went through a list of 499 old orders and phoned about every single one, while customers stood outside for three and a half minutes.

Our server did just that. When it starts, it wants to know which changes to the program are still open at GitHub, because it tests them. It asks for one list. That night the list did not come, and it fell back to asking about each change by itself. Until it was done, nobody could reach it: no message was answered and no page opened.

Now the owner waits ten seconds and then opens the door. The phone call goes on in the back room. Customers are served as always. Only the back room, where changes are tested, stands still until the supplier has answered. It starts nothing, stops nothing and approves nothing on the strength of an old list. It asks again every thirty seconds, always for the whole list and never one by one.

If the supplier stays silent for ten minutes, the agent that looks after the test line is told once. And every failed call is now written down with its reason, so that next time we can read why it failed and need not guess.

For most people who use Instar nothing changes, since only computers that test Instar's own changes do this at a start. On those, a restart no longer takes minutes when GitHub has a bad night: it takes at most ten seconds longer than usual.

## A finished check is picked up after a missed reply

When a machine says a check is running and the next reply is missing or comes from the wrong slot, the coordinator asks once more after about five seconds. A finished result goes through the usual verification. The extra request never starts another run.

If the extra request also misses, it adds no failure, extends no period of silence and cannot end the attempt. The next regular request is due a minute after the first missed request. If a regular reply says the attempt is unknown after the two-minute grace period, the coordinator retires it in the same round.

The retry applies only to a running check within its time limit. It skips changes on hold, waiting checks, paired checks, stacked checks and trial checks, and machines whose repeated failures have paused requests. Each missed reply leaves a log entry with the attempt identifier, elapsed milliseconds, failure category and whether this was the extra request. It includes no machine name or address.

To undo the change, revert it.
