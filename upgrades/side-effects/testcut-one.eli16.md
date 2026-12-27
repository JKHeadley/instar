# Repeated Tests Go, Part One

All our changes go through one long test run, one after the other. If two tests go red for the same fault, one is enough, and every change waits a little less.

This change removes test cases that say the same thing twice. One example: two tests of the recovery step only asked whether it ends without an error and prints its headline. Two other tests start the same step and check both already.

A test that was written for a real bug stays, unless another test was shown to turn red for the same bug. A second reader compared every removed case with the one that still covers it, and asked for one check to be added; it is in. The table in the review file shows the cover for each case. Where no other test made the same check, the case stayed, even if it was small.

Nothing changes in the program. If a removed test turns out to be missed, this one commit can be taken back.
