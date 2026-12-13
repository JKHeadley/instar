<!-- bump: patch -->
## What Changed
Three integration test files that failed only on a busy test machine now stretch their waits with the shared test-load setting (`INSTAR_TEST_LOAD_SCALE`, default 3) that the rest of the suite already uses: `tests/integration/timed-sync-log.test.ts` waits through the shared `waitFor` helper instead of a fixed 5 second loop, `tests/integration/passkey-browser-fixture.test.ts` gives each Chrome DevTools command and the case itself scaled time, and `tests/integration/telegram-origin-test-groups.test.ts` scales its fixture lease and pause together, keeping the pause at twice the lease so the case still proves the worker renews its claim.

## Why
On 10 December 2026 these files failed on the busy shared test machine and passed alone; together with one other file they turned the main line red, which holds every merge.

## What Stays the Same
No product code or product timing changes. Every assertion stays: the waiting-ceiling case still requires one pending slot and the same log rows, the passkey case still requires the origin refusal, and the lease case still requires renewal (it now also checks that the simulated renewal error was exercised). With the setting at 1 the tests behave as before.

## What to Tell Your User
Nothing needs telling. This is an internal test-reliability fix.

## Summary of New Capabilities
No new capability.

## Evidence
Failure text from main run 11663270 (adc2966c, 10 December 2026): a waitUntil returned false after 5.5 s, cdp-timeout on Target.setAutoAttach after 40.9 s, and 409 for 200 in the lease case; each file passed alone. Drafted by a reading-only helper; not run by the author, the coordinator owns the test slots.
