# Six timing tests stop failing on a busy machine (plain-English overview)

**Change class:** correction — corrects: observed: on 15 Dec 2026 a group rerun failed only on a wall-clock bound equal to the limit it measured (expected 5020 to be less than 5000); a read-only sweep of the suite found 168 elapsed-time assertions, of which the six riskiest groups (14 assertions) bound real work a few hundred ms above its limit or with no limit at all — surface: tests/integration/telegram-origin-outcome-owner.test.ts, tests/e2e/telegram-origin-owner-read-alive.test.ts, tests/unit/server-graceful-stop.test.ts, tests/unit/desktop-mesh-broker.test.ts, tests/helpers/dangerousCommandGuardAnchorCases.ts, tests/e2e/claim-intercept-lifecycle.test.ts

Some tests check that a piece of work finishes in time. Six of them allowed only a hair more than the work's own time limit, or picked a number with no limit behind it, so a busy test machine could fail them with nothing wrong, and each false failure costs a 40-minute rerun. Each now allows the work's real limit plus one shared extra second and a half, and says so in its name. The tests still check everything else they checked before.

## Seen before

- **Searched:** every timing check in the test suite (168).
- **Found:** 15 Dec 2026: one with the exact failing shape, already fixed, and these six risky groups.
- **Differs:** one shared margin for the riskiest rows instead of widening one test at a time.
