- **Harm:** A working script could be stopped because one reading of its terminal made it look stuck.
- **Smallest change:** When the watchdog thinks a command is stuck, it waits ten minutes and checks the same process again with fresh terminal output before interrupting it.
- **Left out on purpose:** The existing time limit still applies when the model cannot give an answer. The protections for pipelines, active work and declared long runs stay in place.

# Side-Effects Review — Group: check a quiet command twice before stopping it

**Version / slug:** `group-watchdog-second-look`

**Change class:** correction — corrects: observed: On 29 December 2026 the watchdog interrupted a working packaging script while it waited for its turn. — surface: The session watchdog checks the same process twice before acting on a model judgment.

## Summary of the change

When the watchdog thinks a command is stuck, it waits ten minutes and checks the same process again with fresh terminal output before interrupting it. The watchdog uses its next regular poll once ten minutes have passed. It starts no new timer and the server keeps answering requests. A second model call can take time in that poll.

## Composition

The single member is upgrades/side-effects/watchdog-second-look.md, with its plain record upgrades/side-effects/watchdog-second-look.eli16.md and its release fragment upgrades/next/watchdog-second-look.md.

## Decision-point inventory

The watchdog uses the existing model and the existing authority to interrupt one process. The first model verdict alone no longer permits an interruption. If the second check gets no answer, the existing fallback applies. The normal time limit can still end the command. A reader waiting for input keeps its existing protection.

## 1. Over-block

The model can still misread a quiet command twice. The live pipe and process identity checks still apply.

## 2. Under-block

A genuinely stuck command waits longer. Other commands in the same session can still be checked during the wait.

## 3. Level-of-abstraction fit

Simplest sound route: remember the process number and start time in the existing poll and reuse the same judge. Read the terminal again before the second judgment.

## Framework generality

The check uses process identity and terminal output across session frameworks.

## 4. Signal and authority

The watchdog uses the existing model and the existing authority to interrupt one process. The first model verdict alone no longer permits an interruption. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The existing model reviews the current terminal output at most twice for a suspected stall.

## 5. Interactions

The existing time limit still applies when the model cannot give an answer. The protections for pipelines, active work and declared long runs stay in place.

## 6. External surfaces

The existing interruption notice is unchanged. There is no notice for the first reading.

## 7. Multi-machine posture

Each machine remembers its own first readings in memory. A restart clears them. No new file or network service is involved.

## 8. Rollback cost

Revert the watchdog change and restart the server. There is no saved state to convert.

## Conclusion

A real stall can last at least ten minutes longer. Two wrong readings can still stop useful work. Tests use invented commands and controlled time to check the first reading, the ten-minute boundary, a changed verdict and a reused process number.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing time limit still applies when the model cannot give an answer. The protections for pipelines, active work and declared long runs stay in place.

## Evidence pointers

tests/e2e/session-watchdog-continuation-lifecycle.test.ts, tests/e2e/watchdog-test-runner-progress-alive.test.ts, tests/integration/session-watchdog-safe-wait.test.ts, tests/unit/SessionWatchdog-pipeline.test.ts, tests/unit/session-watchdog-poll-loop-wiring.test.ts, tests/unit/watchdog-shared-poll-reading.test.ts. Tests use invented commands and controlled time to check the first reading, the ten-minute boundary, a changed verdict and a reused process number.

## Seen before

A working packaging script was interrupted while it was waiting for a turn on a busy computer.

## Constitution check

The review checked 113 standards once on 29 December 2026. Constitutional Alignment reviewed both findings.

1. Kept the ten-minute interval. On 29 December the watchdog interrupted a packaging script while it waited for a turn on a busy computer. A fresh reading of a quiet terminal gives a working command time to finish. Ten minutes is a choice. We have no measurement that establishes it as the best interval. A real stall can take at least that long extra to resolve. The existing time limit still applies without a model verdict.
2. Kept the limit of two model readings. The packaging interruption on 29 December showed how a single mistaken reading could discard useful work. One more reading limits the additional cost to one model call. Two mistaken readings can still stop a working command. If a live pipe delays the interruption, the second reading may be old by the time the pipe closes. The pipe and process identity checks still run before a signal. We will compare the frequency and accuracy of interruptions before and after installation.

## Second-pass review

**Reviewer:** Instar Benchmark read the complete change and the surrounding polling logic on 29 December 2026.

**Verdict:** PASS on dd61ca33. The first judgment still checks for a live pipe. A sibling remains eligible while the first command waits. The second reading uses fresh terminal output. A deferred pipe does not trigger a third model call. A changed process start invalidates the earlier reading and the final signal check also compares the start.

An unreadable process table can lose the first reading. The watchdog then waits longer. A clock correction on Linux can also change the reported start and delay an interruption. A server restart discards the in-memory readings. The tests simulate the model and the signal. They cannot show how often the second judgment will be correct on working scripts.

The eight failures on the version with tests alone matched the planned names. All six changed test files passed on the Mini three times, with 94 cases each time. All 353 cases in the 20-file list passed on the Mini with the change joined to the main branch. No cases were skipped. The full release still needs its combined checks.
The whole program passed its type check on 29 December at 19:36 Pacific with dd61ca33 joined to 1fe3b7f5 in tray-1229193559.
The separate Linux run is still outstanding at packaging.
