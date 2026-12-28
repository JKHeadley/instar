# Tests Do Not Sit And Wait

Some of our tests sat and waited. To prove that something stops after thirty seconds, they waited thirty real seconds. To see that a finished job is noticed, they waited until the program had passed its first quarter of a minute.

Now the test moves the clock forward itself, or gives the program a shorter limit where the program already allows that. The rule that is checked stays the same.

One example. A message that nobody collects runs out after five seconds. The old test waited six seconds, and then sent the notice itself. The new test sets the clock six seconds ahead and lets the real part of the program send the notice, and it checks what arrives.

A few cases are gone, because another test checks the same. The table in the review file names it for each of them.

All our changes go through one long test run, one after the other. So each second saved here is saved for every change.

Tests that were written for a real bug keep every check they had. A second reader looked at every file. It found one case that could have passed without checking anything; that is repaired: the test now waits until the program has really tried again after the clock was moved.

Nothing changes in the program. If one of these tests becomes unreliable, this one commit can be taken back.
