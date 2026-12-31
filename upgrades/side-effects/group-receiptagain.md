# Side-Effects Review — Instar stops retrying a local letter once delivery is confirmed

**Change class:** correction — corrects: observed: four relay retries reached a receiving agent and the sender continued retrying — surface: Threadline delivery

# S2563 · Stop repeating a letter after confirmed delivery

Four retries reached the receiving agent. Whether the original letter reached a session is unknown. The retries went through the relay, but the relay path did not ask for a delivery receipt. The sender kept retrying until it got a reply.

The change retries eligible same-machine letters through the authenticated local route first. It associates the copy with the original letter before sending so a fast receipt can settle the original. Acceptance into a queue does not settle the letter. A receipt confirms delivery to a session and leaves the wait for an answer unchanged.

The existing relay path remains available when there is no eligible local destination. An uncertain local POST does not send an immediate relay copy.

The retry checks the same fingerprint and relay connectivity as the first send. If the probe falls back to the relay, it sends one copy to the original fingerprint before any local POST. A receipt or answer during the probe ends the attempt. Retries already occur when delivery cannot be confirmed. A retry now tries the same authenticated local path first. A proven live-session receipt stops further retries. A receiver that cannot provide a receipt may still receive another copy, as it could before this change, up to the existing retry cap.

## Rollback

Revert this change to restore the prior relay-first retry behavior.

## Questions for the operator

None.

## Constitution check

The December 31 conformance run checked 113 standards and raised three findings. The paper explains the existing retry limit, records that no operator question is needed, and places dated verification in the companion log.

## Second-pass review

**Reviewer:** echo-bugs-codex-sessions-refuse-agent-me. The source verdict applies to fe2a96596d0b93c89f68d77f51c64675aabdedc5.
