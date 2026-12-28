# Keep the server running after an SSH handshake times out: side effects

**Change class:** correction — corrects: observed: on 27 December 2026 connection loss after a handshake timeout stopped a running server — surface: SSH verification and recovery

Tier 1. Runtime file: src/core/MutualSshVerifier.ts, src/core/StandingSshVerifier.ts and src/recovery/RecoveryClient.ts. Test file: tests/integration/ssh-handshake-timeout.test.ts and tests/fixtures/ssh-handshake-timeout.ts.

- **Harm removed.** A server could end when another machine did not answer.
- **Smallest change.** Keep the existing error listeners attached through connection close in the three SSH clients.
- **Left out on purpose.** The change preserves the deadlines, trust checks, key handling, pairing and retry policy.
- **Over-block and under-block.** A timeout must still reach the caller.
- **Failure.** A failed handshake must never count as a successful connection.
- **Does the server wait?** Production deadlines are unchanged. The isolated test shortens the handshake timeout.
- **Layer and authority.** No peer gains access. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The error belongs to the process opening the connection. Each machine needs the update.
- **External surfaces.** The interrupted connection fails while the server stays available.
- **Rollback.** Revert the three listener changes and their regression tests together.
- LIVE: with the next installation

## Seen before

- **Searched:** All imports of ssh2 and the socket error forwarding path.
- **Who calls it:** The two SSH verifiers and the recovery client open connections. The endpoint already retains its listener. The key helpers only use utilities.

## Constitution check

The service checked 113 standards in one run and asked how the listener lifetime is bounded.

**simplestRobustRoute** — Attach one error listener to each client before connecting. Keep it through socket close, when the library can still emit the second error. The first failure settles the existing promise. Subsequent errors cannot change its result. Each attempt creates a separate client and the handler dies with that client. The existing handshake and operation deadlines still bound the attempt. A process-wide exception handler would also catch unrelated failures and is unnecessary.

## Framework generality

The connection handling is shared across model providers.
