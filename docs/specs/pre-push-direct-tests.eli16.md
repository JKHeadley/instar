# Tests for how the pre-push check picks and retries tests

Before a change is pushed, a local hook runs a small set of tests. It picks them one of two ways. If the change touches a shared part of the test system, or only touches tests, it runs just the test files that changed. If it changes other product code, it asks the test tool which tests are related to the change. If a run fails, it runs only the failed files one more time.

Until now no test checked those choices from start to finish with the exact commands. The new tests run the real hook inside a throwaway folder, with fake versions of git and of the test tool. The fake test tool writes down every command it receives, so each test can check the exact command, how many times it ran and whether the hook passed or failed.

They check six things: a shared change runs exactly the changed tests that still exist and leaves end-to-end tests to the full shared run; a tests-only change does the same; a change with nothing local to run starts no tests; a product change asks for related tests once and runs exactly those; a failed run is retried once on just the failed file, and the hook passes or fails with that retry; and a failure that names no failed file stays a failure with no retry.

Nothing in the hook itself changes. An older plan for this hook (change #3957) had more rules, such as always adding certain wiring tests and checking each file's test count after a run. Those rules were never built in today's hook, so they are listed as still owed rather than tested.
