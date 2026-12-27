# A red test run names its file, and the pairing test keeps no old line

**Change class:** correction — corrects: observed: on 27 December 2026 a full test run was red and its result said only "lane-exit-nonzero:unit:1" with an empty list of failures, although the runner knew the file and the error; on 27 December 2026 a complete test run on another machine turned red in the pairing test alone, although pairing works — surface: the result of a red test run and one test of the pairing between two agents

These two small changes share no file and are tested together.

A red test run without a failed test now names the file and the error.

A test of the pairing between two agents no longer fails because a busy machine closed a kept line.

To undo both, revert the change.

## A red run without a failed case names the file

Before a change is accepted, thousands of tests run. When one of them fails, the result says which one and why. Then somebody can look at it at once.

There is a second way to be red. All tests pass, but somewhere between them the program reports an error that belongs to no test, for example because a page went on working after its test was over. That must count as red, because something is wrong.

In that case the result was not helpful. It said only that the program had ended with an error, and the list of failures was empty. The test program did know the file and the exact words. It had even written them down, in a small file beside the result. Nobody took them over.

On 27 December 2026 this happened. Every test had passed and the run was red. To find out why, the file had to be read by hand on the machine that ran the tests.

Now the result takes these lines over. It says in which file the error came and what it said. The first line of the result stays as it was, and a run that is green stays green. The list of failed tests stays empty, because no test failed.

If the small file is missing, the result says the same as before.

For you nothing changes. The agent finds the cause of such a red run sooner.

## The pairing test opens a new connection for every question

Two agents can be paired, so that they trust each other. A test plays this through with two real servers and asks them questions, one after the other.

To save time, a program usually keeps the line open after a question and uses it again for the next one. The server, on its side, hangs up when nobody has spoken for some seconds. Normally that is no problem. But on a very busy computer it can happen that the server hangs up at the very moment when the next question is on its way. Then the question is lost, and the test reports a failure, although pairing works.

This happened in a complete test run on another machine. We then ran this one test 120 times, thirty at a time, to make the computer busy. It failed in 47 runs, and every failure had this one cause.

Now the test opens a new line for every question. We ran it 120 times again in the same way, and it never failed.

The checks themselves are the same as before. Nothing in the program changes, so nobody will notice anything.

We also looked whether other tests have the same trouble. In our records of the past weeks this cause is shown for this one test only. If it turns up in a second one, the repair belongs in one place for all tests.
