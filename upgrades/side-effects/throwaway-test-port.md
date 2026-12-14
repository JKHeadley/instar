# Side-effects review for the throwaway agent test port

**Change class:** no-behaviour-change — only the port used by the throwaway agent lifecycle test changes.

## Summary of the change

Each fixture in `tests/e2e/test-agent-leak-guard-lifecycle.test.ts` asks the operating system for an available IPv4 loopback port and writes the assigned number into the temporary agent configuration. The expired agent case checks the same port after the real command exits.

## Decision-point inventory

No production decision changes. The existing expiry, marker, scheduler and lifeline checks keep their current authority.

## 1. Over-block

A host that cannot open a loopback socket will fail the fixture. Another process could acquire the port after setup releases it. The test reports the error rather than retrying on another port and concealing a possible leak.

## 2. Under-block

The final probe fails if the configured port is occupied. As before, this checks the state after exit and cannot detect a transient listener that closed before the probe. The CLI case retains its existing built-file condition. A meaningful screen requires `dist/cli.js` to exist.

## 3. Level-of-abstraction fit

The temporary agent owns the test configuration. Choosing a port there keeps development runs independent without changing how any real server is started.

## 4. Signal vs authority compliance

Under `docs/signal-vs-authority.md`, the test observes the existing startup decision. It introduces no production rule and grants no permission.

## 5. Interactions

The setup listener closes before the child starts. Both startup calls use the same fixture. The original time limits, expiry checks, marker assertion, job refusal, source wiring assertions and cleanup remain.

## 6. External surfaces

Both the allocator and the probe bind only on the local IPv4 loopback interface. No external service, credentials or installed configuration change.

## 7. Multi-machine posture

Each machine chooses its own temporary port. No machine needs to publish or remember that number after the test.

## 8. Rollback cost

Revert the test file and its records. There is no production data to restore.

## Seen before

- **Searched:** the test tree at edb4e3ef for 5677 and similar loopback fixtures.
- **Found:** on 14 Dec 2026 the lifecycle test used 5677 for configuration and its post-exit probe. The graph witness lifecycle test already asks the operating system for a free loopback port.
- **Differs:** the throwaway agent test now configures the assigned port and rebinds that exact number after exit. This addresses a possible collision between overlapping runs. No observed full-run failure is attributed to this port.

## Self-action

No automated action is introduced. Each fixture makes one allocation and only the expired case makes a final probe.

## Second-pass review

**Reviewer:** Throughput, 14 Dec 14:32 PT, CONCUR on helper-authored test.patch 5c8f6891 against edb4e3ef. The fixture records the assigned loopback port and probes that same port after exit. A competing listener still fails the assertion.
