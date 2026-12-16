# End-to-end test setup gets a minute instead of ten seconds (plain-English overview)

**Change class:** correction — corrects: observed: on 16 Dec 2026 two merge checks stopped on a 10 s setup-hook kill in unrelated end-to-end files (#4734: tests/e2e/codex-session-lifecycle-reliability.test.ts at 01:00; #4735: tests/e2e/feedback-triage-lifecycle.test.ts at 01:42), because vitest.e2e.config.ts sets testTimeout 120 s but no hookTimeout, so every e2e beforeAll and afterAll ran under vitest's 10 s default; feedback-triage's beforeAll also waits to its own 30 s deadline, which the 10 s kill made unreachable — surface: vitest.e2e.config.ts test.hookTimeout

Many end-to-end tests first start a whole agent server, and some start a real terminal session. Each test had two minutes, but the setup before it had only the test tool's default ten seconds. On a busy machine that setup sometimes took longer, so two merge checks failed for reasons that had nothing to do with the change being checked. One setup even had its own thirty-second wait with a helpful error message, which it could never reach. Setup now gets sixty seconds. A setup that is truly stuck still fails, just later, and a setup that sets its own shorter limit keeps it.

## Seen before

- **Searched:** the history of the test settings and the two failing tests, and the record of past failures.
- **Found:** none found: no setup limit was ever set for these tests, and the two failures on 16 Dec 2026 are the first of their kind on record.
- **Differs:** one setting for all end-to-end tests instead of patching tests one by one.
