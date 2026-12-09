<!-- bump: patch -->
## What Changed
The shared test setup (tests/vitest-setup.ts) now removes every GIT_* environment variable before tests run, instead of five named ones. The full-suite pre-push path (npm run test:push) and the e2e scope runner do not go through the smoke runner, so they relied on that five-name list; any other variable a git hook exports (GIT_PREFIX, GIT_CONFIG_PARAMETERS, GIT_ALTERNATE_OBJECT_DIRECTORIES and the rest) still reached tests that run git in a temporary repository. The test git identity is set afterwards as before. Development tooling only; no agent behaviour changes.

## What to Tell Your User
Nothing changes for you. This closes one more way a test could act on the repository being pushed.

## Summary of New Capabilities
No new capability.

## Evidence
Follows #4471, which strips GIT_* in the smoke runner only. tests/unit/vitest-setup-git-env-strip.test.ts gains a case asserting that no GIT_* variable other than the test identity is present at test time.
