# Tests read code to the end of the block, not a fixed number of letters (ELI16)

Some tests check that the program is wired correctly by finding a spot in the code and reading the next 1,500 characters to see that the right lines are there. If someone adds a few lines near the top of that piece, the line the test looks for slides past the 1,500th character and the test fails, even though nothing is wrong. That happened twice this morning and wasted about an hour and a half of test-machine time.

The new helper reads from the spot to the closing brace of that piece of code, however long it is. The test that failed now uses it. About 200 other places in the tests still use fixed lengths; switching them is the next step.
