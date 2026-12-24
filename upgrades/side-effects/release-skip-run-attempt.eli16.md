# One test that was red only on GitHub

One of our tests runs a small piece of the release script and checks the file name it makes. The script puts GitHub's attempt number at the end of that name. The test passed on the settings of the computer it ran on. Our own machines have no attempt number, so the name ended in nothing. GitHub's machines always have one, so there the name ended in 1 and the test failed every time.

Nothing was broken in the release itself. But GitHub's check of our main line was never green, and a new, real fault could hide behind this one.

Now the test sets the attempt number itself, to 3, and expects the name to end in 3. It gets the same answer on every machine. It also proves more than before: the number must really arrive in the name.

**Change class:** correction — corrects: observed: on 23 December 2026 tests/unit/release-skip-superseded.test.ts line 157 was red in all 19 finished GitHub checks of main counted that day — surface: one unit test

## Seen before

- **Searched:** the history of this test file and the open changes that touch it.
- **Found:** two open proposals of 21 and 22 December 2026 by Dawn, #4891 and #4955, with the same repair; neither has landed. This change takes over the second one.
