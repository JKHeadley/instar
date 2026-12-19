# Negotiation Round Delivery

**Change class:** no-behaviour-change — only the local test decides when to deliver messages. The negotiation protocol is unchanged.

## What this is

The negotiation tests now wait for the correct proposal and reply in each round instead of pausing for a fixed time.

## What changes

The fixture paused twice per round and could deliver old messages again because both participants retain earlier messages in the same outbox. The test checks the session, direction, round and reply listener before delivering a proposal once. It returns only the reply linked to that request and session.

## Why it matters

The real message buses, responses and deadlines remain in use. The first round also waits for the clock to advance past the session start so the elapsed time check still applies.

## How to undo it

Revert the test change to restore the original waits.

## Seen before

- **Searched:** The history of tests/unit/conflict-negotiator.test.ts for earlier changes to these waits.
- **Found:** 2026-11-18 was the earliest available revision of this test in the local history. No earlier matching change was visible.
- **Differs:** The fixture now delivers the current round once while retaining the original agreement, rejection, escalation and timeout assertions.

## What to decide

No user action is needed.
