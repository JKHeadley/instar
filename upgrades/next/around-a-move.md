# A message sent around a move is not lost

## What Changed

Before: a message that came while the new session was starting was refused after it had been accepted, and a move went through although the waiting messages had stayed behind. After: the message waits and is typed once after the first one, and the move answers "try again" and changes nothing.

## What to Tell Your User

If you write to me just while our conversation moves to another of your machines, the message is not lost: it waits until I am ready there.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Two test moves of a Codex conversation on 2026-12-25 lost six messages. Five reached the new machine while its session was still starting: the sender was told "accepted", then the message was refused and nobody typed it later. One was waiting on the old machine when a move was tried a second time within seconds: the new machine refused the waiting messages, the conversation moved all the same, and the message stayed behind. Both can only happen where the Codex delivery reader is switched on, which today is no machine in daily use. With the reader off, 12 of 12 messages sent right after a move were typed. Changed test files: tests/unit/moved-message-not-blocking.test.ts and tests/integration/pool-placement-transfer-routes.test.ts. Planned failures on the code before this change: exactly 4 (three unit cases, one route case). On that code exactly these 4 of 47 cases failed (unit 6 of 9 passed, integration 37 of 38). With the change, joined with main of 2026-12-25 (release 1.3.2603), all pass: 439 unit, 131 integration and 11 end-to-end cases, among them the silent-fallback ratchet 11 of 11, the fixed-wait ratchet 5 of 5 and the older test for sessions that never started 14 of 14. Lint and types: 58 of 58 steps. The unit tests use the real message store and session manager with a stand-in for the terminal. The route test uses the real route with a stand-in for the other machine. They do not start Codex and do not move a conversation between two real machines.
