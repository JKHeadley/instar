# Three changes to the test line: a setting for untested landings, a check for a red main at GitHub, and a run of main when nothing else tests two landings together

**Change class:** correction — corrects: observed: on 25 December 2026 at 15:56 a finished green test run was refused only because one earlier landing had not been tested together with main yet, and the number was a constant that needed an installation to change; from 21 to 23 December 2026 every finished GitHub test run of main was red, 67 times in a row, and the test line neither checked the named files nor told anybody; on 26 December 2026 a change landed beside another one, and thirteen hours later no green run of main had followed — surface: the merge hand-off of Local Verify with main-health.json and the test line of main (Local Verify) and the test line of main (Local Verify)

These three changes to the test line belong together and are tested together.

When two changes have nothing to do with each other, the second may go live although nobody has tested the two together yet. How many may wait for that test is now a setting, still one unless it is changed and five at most, and a file lists them. Two changes that both add to the same collecting file are always tested again.

GitHub tests main once more, with other versions and on another system. When that test fails, the failed test files now run on our own machine at once. If they fail here too, the line stops as it always did. If they pass here, nothing stops, and the session that looks after the tests gets one message with their names.

A finished change may land although another one landed meanwhile, when they share no file, and the next complete test checks both together. When nothing was waiting, that could take until the daily check of main. Now main is tested by itself after ten minutes, once.

To undo all three, revert the change.

## How many untested landings may stand on main is a setting, and everybody can read which ones they are

Before a change goes live it is tested on top of the newest version. While that runs, another change may go live. If the two have nothing in common, the finished test still counts, and the change goes live as well. The two are then together for the first time, and nobody has tested them together. The next complete test does that.

Until now only one such change could be waiting for its first test together. That was a fixed number in the code. When a second one was ready, its finished test was thrown away and began again.

Now the number is a setting. It is still one, so nothing is different on the day this is installed. It can be raised to five at most, and set back to one at once.

More waiting changes also mean that others have to know about them. A program that installs new versions should not install something that nobody has tested. So the list of the waiting changes can now be read. If the list is damaged, it says "unknown" and does not look empty.

The list also has to be right. Until now a change left it only when another change came along. One that was refused, or closed, could stay for ever. Now it leaves as soon as it has been tested, was closed, or did not go live after all.

One rule becomes stricter. Two changes that both add to the same collecting place, such as the update program or a list over the whole code, are tested again.

To undo the change, revert it.

## When main is red at GitHub, the files it names are tested here at once

Every change to main is tested in two places: on our own machine, and once more by GitHub. GitHub uses other versions of the program that runs the tests, and another system. So it sometimes finds a fault that our machine cannot see. And sometimes a test fails there only because GitHub is different.

For three days in December 2026 every finished test at GitHub failed. Nobody was told, because our test line did not look there.

Stopping everything whenever GitHub is red would be the wrong answer. In those three days all work would have stood still, although the same tests passed on our machine.

So the test line now asks a second question. Every five minutes it reads how the newest finished test at GitHub ended. If it failed, it takes the names of the failed test files and runs exactly those files on the newest version here, behind whatever is already running.

If they fail here too, main is really broken. Then everything goes on as it always has: a full check, a hold, and a message. If they pass here, nothing is held. The session that looks after the test line gets one message with the names of the files, so that somebody can repair what only GitHub sees.

If there is no clear answer, the message says that. No answer is never treated as good news.

To undo the change, revert it.

## Main is run once when nothing else would test two landings together

Every change is tested together with main before it lands. Sometimes another change lands while that test is running. If the two changes share no file, the finished test still counts, and the change lands. That saves a whole test.

But it leaves one question open. Each of the two changes was tested, and nobody has tested both together. The next complete test answers that question, because it runs on a main that holds them both.

As long as many changes are waiting, the next test starts within minutes. On a quiet day nothing is waiting. Then the question stays open until main has its daily check. That can be many hours, and a fault between the two changes would sit on main all that time.

So main now asks for its own test. Ten minutes after such a landing the test line looks around. If a complete test that began after the landing is running, it waits for that one. If a change is waiting for its turn, it gives it ten more minutes. If there is nothing, main is tested once. The test goes to the machine that tests the changes. If that machine does not answer for twenty minutes, the leading machine does it.

There was also a fault in the list of open questions. A green test of main did not cross the question off, although the description said it would. Now it does.

To undo the change, revert it.
