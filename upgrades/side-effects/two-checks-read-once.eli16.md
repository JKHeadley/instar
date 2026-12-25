# Two checks before the tests read and count once

**Change class:** correction — corrects: observed: in each of the eight full runs of 24 December 2026 (#5125 to #5132) two checks before the tests took 10.6 to 11.8 and about 9 seconds, because they asked for or counted the same thing again and again — surface: the same two checks give the same result in less time

These two small changes share no file and are tested together.

Before the tests of a change start, the computer runs a list of short checks. While some of them work, everything else waits. Two of them were slow for the same kind of reason: they did the same work again and again.

The first looks after our written rules that still have a date to be built. It reads several hundred files of the main version. For every single file it started a helper program, read the file and closed the helper again. That is like walking to the library for every page. Now it fetches all program files in one trip and looks things up in its own copy. If the one trip goes wrong, it does it the old way, slower but not less careful.

The second looks for a mistake in how long text is typed into a terminal window. To name the line, it counted all lines from the top of the file again for every opening bracket. Now it counts along while it reads.

In each of the last eight big test runs the two took about eleven and about nine seconds. The answers of both stay the same; old and new were compared at every place and no difference was found. How much time the test machine really saves will be measured with ten runs before and after.

## The check of the deadlines reads main in one go

Before the tests of a change start, the computer runs a list of short checks. One of them looks after our written rules. For some rules nobody has built a guard yet, and each of these has a date. The check makes sure that no date has passed.

To do this it reads several hundred files as they stand in the main version of the program. Until now it started a separate helper program for every single file, read it, and closed the helper again. For some words it even started a helper that searched through all files, over and over. That made more than five hundred starts. It is like walking to the library for every single page.

While this check works, all others wait. In the last eight big test runs that took about eleven seconds each time, more than a hundred times a day.

Now the check fetches all program files in one trip and then looks things up in its own copy. The answer stays the same: we compared the old and the new result, and only the time of day in it was different. We also compared every one of the 3,788 files and 65 search words with the old way.

If the one trip goes wrong, the check does it the old way. It becomes slower then, but not less careful. While it works it needs about 70 megabytes more memory, for a few seconds.

## The check for terminals counts each line once

Before the tests of a change start, the computer runs a list of short checks. One of them looks for a certain mistake: a program part that types long text into a terminal window in a way that can break. When it finds one, it names the file and the line.

To know the line, the check counted. For every opening bracket in a file it went back to the top and counted all lines again. A big file has thousands of brackets and tens of thousands of lines. So it counted the same lines thousands of times, like somebody who starts at page one again for each new page number.

In the last eight big test runs this took about nine seconds each time. The other checks beside it were done earlier, and the next step had to wait.

Now the check counts along while it reads. Each line is counted once. The answer is the same: we compared the old and the new way in all 3,447 program files, at 75,095 places, and found no difference.

Nothing changes in what the check allows or refuses. There is a new test that makes sure the line numbers stay right, also when several brackets stand on one line or one of them spans many lines.
