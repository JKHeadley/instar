# The push check of a dashboard change is quick again

**Change class:** correction — corrects: observed: on 25 December 2026 two pushes of dashboard changes spent 169 and 153 seconds listing tests over the whole suite — surface: the push check of a dashboard change names its candidate tests or says too broad within seconds

Before a change to Instar leaves the machine, a check runs the tests that belong to it. To know which ones belong, it has to list them. That can be done in two ways. The quick way reads the import lines of our files as plain text and follows them from file to file. The slow way asks the test program to work through every test we have.

The quick way only looked in three folders and left out the dashboard. So whoever changed a dashboard page got the slow way: two and a half minutes of listing, and nothing else could be sent from that place meanwhile.

Now the quick way reads the dashboard folder too. Some dashboard pages load a part by its web address instead of its place on disk; the quick way understands that form as well.

The answer stays the same, it only comes sooner. In one real push the quick way names exactly the 28 test files that ran. In another, both ways say that the change touches too many tests for this check, and that the full run decides. The full run before a landing is not changed.

## Seen before

- **Searched:** the history of main and the pull requests for the scan of the push check
- **Found:** the quick way was added earlier in December 2026 for src, tests and scripts, on purpose with the slow way for everything else
- **Differs:** this change adds the dashboard folder to it and adds no check
