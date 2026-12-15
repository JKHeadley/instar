# Side-Effects Review — the registered session is checked before a topic message goes to it

**Version / slug:** `route-registered-consistency`
**Date:** `2026-12-14`
**Author:** `Echo`
**Second-pass reviewer:** `Identity and security levels (non-author static read)`

**Change class:** correction — corrects: observed: 2026-12-14 a static trace in the security review found that the session registered for a topic received its inbound messages on liveness alone, while only alternate candidates were checked for topic and job kind (a missing check; no misdelivery shown) — surface: inbound topic routing in SessionManager.routeTargetForTopic

## Summary of the change

`routeTargetForTopic` picks where an inbound topic message goes, for both live delivery and the queued drain in server.ts. It returned the registered name whenever that session was alive or its tmux session existed. Only the alternate candidates were checked for the topic stamp and for job and headless kind.

Now the registered name is first checked against its own running record (`registeredSessionMismatch`, read from the cached session records with no tmux probe):

- a record stamped for another topic does not take the message;
- a scheduled job run (triggered by the scheduler) does not take the message.

On a mismatch the registered name is set aside: a live interactive session stamped for this topic gets the message (rebound), or no target is returned and the caller starts a session as it does for a missing one. One warning line names the mismatch.

Kept, on the other side of the line: a record with no topic stamp (a conversation session still starting, and a session the spawn route started for the topic, whose headless record never carries the stamp and may carry a job name), no record at all, a finished record that reused the name, and a record stamped for this topic.

## Decision-point inventory

- Registered-session consistency in routeTargetForTopic: invariant. It compares the record fields the registry write paths set; no competing signals.

## 1. Over-block

A legitimate registered session refused would start a second session for the topic. The two legitimate unstamped kinds (starting conversation sessions and spawn-route sessions) are kept by rule and tested. Every topic binding path in src was read on 14 Dec: conversation spawns, the spawn route, worker hand-offs, swaps and proof spawns; none binds a scheduler-triggered run.

## 2. Under-block

An unstamped session that is not the topic conversation (an ad hoc headless session wrongly registered) still gets the message: its record cannot be told apart from a spawn-route session. A registered name with no record at all is kept, so an absent record cannot prove topic ownership. A record stamped for this topic is trusted.

## 3. Level-of-abstraction fit

The check sits in the one function both delivery paths already call, next to the alternate-candidate rules it mirrors.

## 4. Signal vs authority compliance

Deterministic comparison of stored fields, no inference.

## 4b. Judgment-point check

None.

## 5. Interactions

- The ordinary case still makes one liveness check and no roster scan (existing test kept).
- Swap mid-start and older-session rules are unchanged for a consistent registered name.
- The queued drain and live inbound share the function, so both get the check.
- All HTTP calls unchanged; no registry write is added (the caller re-registers when it starts a session).

## 6. External surfaces

None. One warning log line on a mismatch.

## 7. Multi-machine posture

machine-local-justification: physical-credential-locality — routing reads this machine topic registry and its own session records; the pool router above it is unchanged.

## 8. Rollback cost

Revert the commit; no state written.

## Conclusion

A missing consistency check on the registered path, added with tests on both sides of the unstamped line.

## Seen before


- Searched: main on 14 Dec for routeTargetForTopic, liveSessionForTopic and every topic registration call.
- Found: on main 14 Dec 2026 (3e90b23c), the one-session-per-topic routing that added the alternate checks, and the spawn-route registry read in liveSessionForTopic.
- Differs: those checks covered alternates only; this applies the topic and job checks to the registered name, keeping unstamped sessions.

## Second-pass review (if required)

**Reviewer:** Identity and security levels session (non-author), static CONCUR on version 1, 14 Dec: the running-record check precedes both liveness shortcuts; a mismatched registered name stays out of the rebound search; live and queued callers both use the resolved session; both scheduler spawn paths stamp scheduler provenance; the tests cover wrong-topic routing, no alternative, jobs and legitimate unstamped records. Limit kept visible in section 2: an absent record still cannot prove topic ownership.

## Evidence pointers

- `tests/unit/session-topic-live-guard.test.ts`: a live registered session stamped for another topic is passed over for the live one of this topic; with nothing live it gives no target; one only starting is not kept; a registered scheduled job run gets no message; an unstamped starting session, an unstamped spawn-route session with a job name, a name with no record and a finished record that reused the name keep their messages; the ordinary case still makes one probe and no roster scan.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable (routing in server code).
