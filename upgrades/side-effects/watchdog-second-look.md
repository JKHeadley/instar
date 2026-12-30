# Check a quiet command twice before stopping it: side effects

**Change class:** correction — corrects: observed: On 29 December 2026 the watchdog interrupted a working packaging script while it waited for its turn. — surface: The session watchdog checks the same process twice before acting on a model judgment.

Tier 1. Runtime file: src/monitoring/SessionWatchdog.ts. Test file: tests/e2e/session-watchdog-continuation-lifecycle.test.ts, tests/e2e/watchdog-test-runner-progress-alive.test.ts, tests/integration/session-watchdog-safe-wait.test.ts, tests/unit/SessionWatchdog-pipeline.test.ts, tests/unit/session-watchdog-poll-loop-wiring.test.ts, tests/unit/watchdog-shared-poll-reading.test.ts.

- **Harm removed.** A working script could be stopped because one reading of its terminal made it look stuck.
- **Smallest change.** When the watchdog thinks a command is stuck, it waits ten minutes and checks the same process again with fresh terminal output before interrupting it.
- **Left out on purpose.** The existing time limit still applies when the model cannot give an answer. The protections for pipelines, active work and declared long runs stay in place.
- **Over-block and under-block.** A real stall can last at least ten minutes longer. Two wrong readings can still stop useful work.
- **Failure.** If the second check gets no answer, the existing fallback applies. The normal time limit can still end the command. A reader waiting for input keeps its existing protection.
- **Does the server wait?** The watchdog uses its next regular poll once ten minutes have passed. It starts no new timer and the server keeps answering requests. A second model call can take time in that poll.
- **Layer and authority.** The watchdog uses the existing model and the existing authority to interrupt one process. The first model verdict alone no longer permits an interruption. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine remembers its own first readings in memory. A restart clears them. No new file or network service is involved.
- **External surfaces.** The existing interruption notice is unchanged. There is no notice for the first reading.
- **Rollback.** Revert the watchdog change and restart the server. There is no saved state to convert.
- LIVE: on with the installation

## Seen before

A working packaging script was interrupted while it was waiting for a turn on a busy computer.

## Constitution check

The review checked 113 standards once on 29 December 2026. Constitutional Alignment reviewed both findings.

1. Kept the ten-minute interval. On 29 December the watchdog interrupted a packaging script while it waited for a turn on a busy computer. A fresh reading of a quiet terminal gives a working command time to finish. Ten minutes is a choice. We have no measurement that establishes it as the best interval. A real stall can take at least that long extra to resolve. The existing time limit still applies without a model verdict.
2. Kept the limit of two model readings. The packaging interruption on 29 December showed how a single mistaken reading could discard useful work. One more reading limits the additional cost to one model call. Two mistaken readings can still stop a working command. If a live pipe delays the interruption, the second reading may be old by the time the pipe closes. The pipe and process identity checks still run before a signal. We will compare the frequency and accuracy of interruptions before and after installation.

## Framework generality

The check uses process identity and terminal output across session frameworks.
