# Advance the Development page clock in tests

**Change class:** correction — corrects: observed: Scaling recorded a weighted 11.849 seconds for tests/unit/console-development.test.ts in Studio history — surface: unit test runtime only

## Decision

Opening the Development page used to cost half a second in each test, even when all the data was ready. One case also spent more than a second waiting for the page to refresh after an approval. Those waits added up across repeated page visits.

Only the tests that open the page in a simulated browser use the new clock. They wait for the console to finish loading its modules, then advance the clock asynchronously by the same total time each loop used to consume. The clock returns to normal after each test.

## Side effects

If a new page action depends on external input, a clock advance alone cannot finish it. The page assertions should then fail. Wait for the specific input before advancing time.

Over-blocking would appear as a test timeout. Under-blocking would mean checking the result too early. The tests still open the confirmation form, submit a code and check the single outgoing request. They still check that the field disappears, that the approval is visible and that the refreshed page shows the right information. All requests stay inside the fixture.

## Interactions and rollback

The test runner restores real time between cases. No product timer, fixed wait allowance or installed file changes. Revert the change to `tests/unit/console-development.test.ts` to restore the previous timing.

## Test and awareness inventory

All existing cases and assertions remain. No new user capability needs documentation.

## Seen before

Searched: tests/unit/console-development.test.ts, its clock setup, the fixed wait baseline and Scaling's unit wait inventory.
Found: 2026-12-14 the inventory identified 11.849 weighted seconds for this file.
Differs: the inventory measured runtime. This change drives the clock in the test itself.

## Second-pass review

**Reviewer:** Token Pacing concurred on 14 Dec 2026. The simulated browser suite retains every delay budget and assertion. Module loading finishes before the initial advance.
