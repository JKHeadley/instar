# Pre-push smoke discovery timing

Before a change is pushed, a local hook picks a small set of tests to run. Picking them can be slow, and until now nothing said how slow. The hook now prints one line saying which way it picked the tests (direct or related), how that ended (nothing changed, too broad so left to CI, no tests found, picking failed, or tests picked), how many milliseconds the picking took, and how many changed files, test files and test cases it saw.

If a number is not known, the line says `unavailable` instead of pretending it was zero. The clock stops before any test starts, so test time never inflates the picking time. The line holds no file names, error text, settings or commands, and it is not saved anywhere.

Nothing else changes: the same tests are picked, the same limits apply, the same messages print and the hook passes or fails exactly as before. The line is printed at most once per run.
