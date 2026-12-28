- **Harm:** A server could end when another machine did not answer.
- **Smallest change:** Keep the existing error listeners attached through connection close in the three SSH clients.
- **Left out on purpose:** The change preserves the deadlines, trust checks, key handling, pairing and retry policy.

# Side-Effects Review — Group: keep the server running after an SSH handshake times out

**Version / slug:** `group-handle-ssh-connection-loss`

**Change class:** correction — corrects: observed: on 27 December 2026 connection loss after a handshake timeout stopped a running server — surface: SSH verification and recovery

## Summary of the change

Retain the listener for the lifetime of each SSH client.

## Composition

The single member is upgrades/side-effects/handle-ssh-connection-loss.md, with its plain record upgrades/side-effects/handle-ssh-connection-loss.eli16.md and its release fragment upgrades/next/handle-ssh-connection-loss.md.

## Decision-point inventory

Each child observes both errors without consuming them and returns the first failure.

## 1. Over-block

No successful connection path changes.

## 2. Under-block

The host key and response checks remain in place.

## 3. Level-of-abstraction fit

Simplest sound route: A library error is a transport signal. It requires no interpretation of user intent.

## Framework generality

The connection handling is shared across model providers.

## 4. Signal and authority

No peer gains access. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The library already forwards socket errors to the client. The verifiers and recovery caller keep their first result.

## 6. External surfaces

The interrupted connection fails while the server stays available.

## 7. Multi-machine posture

The error belongs to the process opening the connection. Each machine needs the update.

## 8. Rollback cost

Revert the three listener changes and their regression tests together.

## Conclusion

The local reproduction checks process survival through close. The seven-day observation still follows installation. Watch for server exits caused by connection loss after a handshake timeout during the first seven days after installation. The target is zero.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. All three outgoing clients keep their error handlers. No global exception handler is added to the server.

## Evidence pointers

tests/integration/ssh-handshake-timeout.test.ts and tests/fixtures/ssh-handshake-timeout.ts. Watch for server exits caused by connection loss after a handshake timeout during the first seven days after installation. The target is zero.

## Seen before

- **Searched:** All imports of ssh2 and the socket error forwarding path.
- **Who calls it:** The two SSH verifiers and the recovery client open connections. The endpoint already retains its listener. The key helpers only use utilities.

## Constitution check

The service checked 113 standards in one run and asked how the listener lifetime is bounded.

**simplestRobustRoute** — Attach one error listener to each client before connecting. Keep it through socket close, when the library can still emit the second error. The first failure settles the existing promise. Subsequent errors cannot change its result. Each attempt creates a separate client and the handler dies with that client. The existing handshake and operation deadlines still bound the attempt. A process-wide exception handler would also catch unrelated failures and is unnecessary.

## Second-pass review

**Reviewer:** Ladder Operations
**Verdict:** PASS on the code

The reviewer compared all three clients with main. Each settles once. The original timeout or key refusal still reaches the caller. The tests isolate each real client in its own process with a silent local peer.
