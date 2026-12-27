# A slow test run is not stopped as hung, and test cases that repeat another one go

**Change class:** correction — corrects: observed: between 20 and 27 December 2026 the fixed limit of 60 minutes ended 6 of 61 checks of main, the last three of them slow and not hung; on 26 December 2026 a count found test cases that ran on a copy of the code, repeated another test or waited for real seconds — surface: the time limit of a test lane and our own test files

These two small changes share no file and are tested together.

A slow test run may finish; one that hangs is stopped as before.

Test cases that say the same thing twice are gone.

To undo both, revert the change.

## A slow test run is not stopped as hung

When we test the main version of our program, a clock runs beside it. After sixty minutes the clock stopped the test, no matter what. The idea was to end tests that hang.

But a clock cannot tell a test that hangs from one that is only slow. On our big computer, which also does other work, a full test sometimes needs a little more than an hour. Then it was ended shortly before the end, and all its work was lost. In one week this happened to six of sixty-one tests.

Now the program looks before it stops. While a test runs, it writes down every few seconds which test file has started or finished. If a file has moved in the last ten minutes, the test is slow but alive, and it gets ten more minutes. Then the program looks again. The slowest single file takes 71 seconds, so ten quiet minutes really mean that nothing moves any more. Such a test is stopped as before.

What could go wrong? A test could go on finishing files forever. That is why the last limit stays: after two hours of work the whole run ends, whatever happens. On our fast test machine the new rule never comes into play, because its tests take about nine minutes.

## Repeated tests go, part one

All our changes go through one long test run, one after the other. If two tests go red for the same fault, one is enough, and every change waits a little less.

This change removes test cases that say the same thing twice. One example: two tests of the recovery step only asked whether it ends without an error and prints its headline. Two other tests start the same step and check both already.

A test that was written for a real bug stays, unless another test was shown to turn red for the same bug. A second reader compared every removed case with the one that still covers it, and asked for one check to be added; it is in. The table in the review file shows the cover for each case. Where no other test made the same check, the case stayed, even if it was small.

Nothing changes in the program. If a removed test turns out to be missed, this one commit can be taken back.
