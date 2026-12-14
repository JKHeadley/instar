# Advance the Chats clock and wait for signed reads

**Change class:** correction — corrects: observed: Scaling recorded a weighted 42.157 seconds for tests/unit/console-chats-page.test.ts in Studio history — surface: unit test runtime only

## Decision

Every time the tests opened Chats, they waited through ten short pauses. They repeated those pauses after clicks. One check also spent over ten seconds waiting for the message that explains why history is taking a long time to load.

The test waits for observable results such as a message submission, a finished list, a saved message queue becoming available or a message from another tab. It advances the simulated clock for elapsed time such as the ten-second loading notice. It keeps ticking between advances so that the browser storage fixture can still complete a transaction that the test awaits directly. Real signing runs separately. Two retry tests now wait for the second signed read to arrive and check the final count again after the page displays the answer. During browser setup, the test waits for the code field to appear and then for the signed conversation list to render. It still checks the stored key and verifies the signature.

## Side effects

A simulated clock can move ahead of real signing or browser events. Check for the actual result of the action before drawing a conclusion from an empty list of requests. Page disposal still runs before restoring real time.

Over-blocking would appear as a test timeout. Under-blocking would mean checking the result too early. When storage fails or a person declines to send sensitive text, the test watches the Send button disable and then become available again. The click handler restores it when the operation ends. Only then does the test check the draft or the saved messages and confirm that no request went out. The list tests wait for the hierarchy response and repaint before checking that a failed request leaves the list flat.

## Interactions and rollback

The test runner restores real time between cases. No product timer, fixed wait allowance or installed file changes. Revert the change to `tests/unit/console-chats-page.test.ts` to restore the previous timing.

## Test and awareness inventory

All existing cases and assertions remain. No new user capability needs documentation.

## Seen before

Searched: tests/unit/console-chats-page.test.ts, its clock setup, the fixed wait baseline and Scaling's unit wait inventory.
Found: 2026-12-14 the inventory identified 42.157 weighted seconds for this file.
Differs: the inventory measured runtime. This change drives the clock in the test itself.

## Second-pass review

**Reviewer:** Token Pacing concurred on 14 Dec 2026. The checks observe the send result, browser setup, signed reads and completed hierarchy update before testing the fallback view.
