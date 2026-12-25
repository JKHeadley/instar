# The deadline boundary of the opening read runs on a made clock

Before the agent brings a finished change into the main version, a small program asks GitHub about it. If GitHub does not answer, the program waits 5 seconds and asks again, and after that once more after 10 seconds. But it never starts a wait that would run past its deadline.

A test checks that rule: with a deadline of 8 seconds the first wait fits and the second does not, so there must be two questions. It did that with the real program and real seconds. Of the 8 seconds 5 belong to the wait, so only 3 were left for starting the program and asking the first time.

On a very busy test machine that took a little longer than 3 seconds. The program then did the right thing and did not wait. The test had expected two questions, found one and failed. A change that had nothing to do with it lost its whole test run.

Now the test gives the rule a made clock. The clock moves only when the test says so, so it does not matter how busy the machine is. The two other cases in the file still start the real program.

The new test was tried on three broken versions of the program, and it noticed each of them.
