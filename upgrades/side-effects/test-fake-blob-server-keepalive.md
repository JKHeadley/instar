# Side-Effects Review — The Fake Blob Server Holds Its Keep-Alive Sockets Open

**Version / slug:** test-fake-blob-server-keepalive
**Date:** 2026-12-19
**Author:** Echo, Small Failures
**Second-pass reviewer:** to be named after the non-author review
**Change class:** capability — ladder: not applicable: no config flag, the fake blob server used by three feedback e2e tests holds keep-alive sockets open like the other fixture servers

## Summary of the change

tests/fixtures/FakeBlobServer.ts:
- The constructor wraps its server in holdFixtureSocketsOpen (tests/helpers/fixtureSockets.ts).
- stop() uses closeFixtureServer instead of a bare close().
- Plus a two-line comment.

Three e2e tests use this fake: feedback-execute-lifecycle, feedback-triage-lifecycle and feedback-factory-drain-lifecycle.

Why: all three have failed and passed on retry in recent full runs on main:
- feedback-triage on 269c9315, 17 Dec.
- feedback-execute on c16aaf9f and fb7fa48e, 19 Dec.
- feedback-factory-drain on c16aaf9f, 19 Dec.

The failures look like this. Two time out waiting for the inbox drain. Factory-drain shows the first pass failing on transport: errors=1, ticks=1, lastError=fetch-failed, drained=0. The tests poll every 60 s and wait 30 s, so one failed first pass cannot recover.

The likely cause is the one fixtureSockets.ts already names for the graph tests: Node's 5 s server idle timer closes a pooled keep-alive socket while a loaded test process writes the next request onto it. The fix uses that existing helper. No assertion, timeout or src file changes.

## Decision-point inventory

None.

## 1. Over-block

None.

## 2. Under-block

If the transport failure has another cause, these tests stay unsteady; the change removes one known cause only.

## 3. Level-of-abstraction fit

The shared fixture, through the existing helper.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

closeFixtureServer drops every socket on stop(). All callers call stop() only in teardown. feedback-inbox-pipeline.test.ts has its own separate FakeBlobServer class, which is not changed.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** tests/helpers/fixtureSockets.ts and its users.
- **Found:** #4659 added the helper for the graph test fixtures, for the same transport error.
- **Differs:** applies it to the blob fixture.
