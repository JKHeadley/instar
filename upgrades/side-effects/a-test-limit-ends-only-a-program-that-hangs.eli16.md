# A test's limit for its own program ends only a program that hangs

Many tests start a small program and wait for its answer. So that a test does not wait forever, it has a limit: if no answer comes in time, the program is ended and the test fails.

The trouble is the word "in time". On a quiet computer such a program answers in a fraction of a second. On a computer that is busy with many other things, the same program can need more than half a minute, although nothing is wrong with it. On 1 January 2027 a full test run failed for this reason in two places. Both limits had been made longer a week before.

A longer fixed time only moves the problem. So the limit has another task now. It no longer says how quick the program should be. It only ends a program that hangs, and it uses most of the time the test has anyway.

In the second place the tested program has a deadline of its own, at most five seconds in a test. A busy computer can use up those seconds before the test has done its second step. Then the attempt says nothing about the program. The test now begins again with new programs, at most three times, and prints each new attempt. If the program refuses for any other reason, the test fails at once as before.

Nothing changes in Instar itself.