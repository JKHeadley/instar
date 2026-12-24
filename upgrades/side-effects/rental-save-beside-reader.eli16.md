# Saving test results while someone is looking

Change class: correction — corrects: observed: one paired verification of 6,863 green test files lost its answer because a reader held the results file — surface: local verification of ordered changes

Two computers can share the tests for a pair of changes. When both are done, one of them saves the results in a small database file. On 23 December every test had passed, but another program was reading that file at the same moment. The save waited five seconds and gave up, and the finished results were thrown away.

The file now uses a mode in which reading and saving do not get in each other's way. New results go into a second file beside the first, so a reader can keep looking at the old state while the save goes through.

Results with a missing file are still refused, and a failed test still makes the run fail.
