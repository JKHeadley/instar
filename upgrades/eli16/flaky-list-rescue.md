# Reviewed flaky list for Local Verify: explained simply

## What this is

When a pull request is checked, one failing test file can fail the whole run. Local Verify can run a failed file again on its own, but only if the file has nothing to do with the change. If the file does reach the changed code, it gets a second chance only when the same test has already been seen failing and then passing alone on a main-branch check. That evidence takes days to build up, and a test that flakes rarely never gets it.

## What changes

1. **A reviewed list of known flaky tests.** A new file, `tests/flaky-list.json`, can name a flaky test: its file, its full name, the first line of its error, an owner, the date it was added, an end date no more than 14 days later, and the source files the test exercises.
2. **The list counts as evidence, carefully.** A failed file that reaches the change gets the three solo runs only when every failed test in it matches an entry by name and by error line. The entry must be owned and not expired, and the pull request must not edit any of its source files. A single failure that is not on the list means no second chance, as before. A failure in a test's setup or teardown (a "hook") is never rescued, because it does not say which test or what went wrong.
3. **A pull request cannot add itself to the list.** The list is read from main as it was before the change, never from the pull request. For a stack of changes it is read from main, not from a lower change in the stack.
4. **The three solo runs got stricter, for every rescue.** Each run must now also run the same set of tests as the original run, with the same to-do count, and must not be stopped by a signal. Before, a run that quietly ran a different set of tests could count.
5. **Rescues are visible, and so are missed ones.** A rescue is written on the pull request's check record with the entry's owner and dates. A file that qualified but was not re-run (out of time, budget spent, another failure) is logged as `flaky-rescue-not-attempted` and counted.

## What does not change

- A failed file that the pull request edits is still never re-run.
- The list starts empty. The first entry comes in its own change with its owner and one review.
- Nothing writes the list automatically.
- Main-branch checks are not affected.
