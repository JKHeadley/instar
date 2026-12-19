# Side-Effects Review — Negotiation Round Delivery Group

**Version / slug:** group-negotiation-round-delivery-test
**Change class:** no-behaviour-change — only the local test decides when to deliver messages. The negotiation protocol is unchanged.

## What this composition holds

One change to tests/unit/conflict-negotiator.test.ts. Its review is in negotiation-round-delivery-test.md.

## Decision points

The test checks the session, direction, round and reply listener before delivering a proposal once. It returns only the reply linked to that request and session. The real message buses, responses and deadlines remain in use. The first round also waits for the clock to advance past the session start so the elapsed time check still applies.

## Self-action

unbounded-self-action: none. The test adds no recurring work.

## Signal vs authority

The production decision is unchanged.

## Multi-machine posture

All changes are local to the test fixture.

## Rollback cost

Revert the member and its records together.

## Seen before

- **Searched:** The history of tests/unit/conflict-negotiator.test.ts for earlier changes to these waits.
- **Found:** 2026-11-18 was the earliest available revision of this test in the local history. No earlier matching change was visible.
- **Differs:** The fixture now delivers the current round once while retaining the original agreement, rejection, escalation and timeout assertions.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The independent source review passed for this test file.
