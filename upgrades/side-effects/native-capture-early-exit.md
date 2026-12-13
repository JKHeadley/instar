# Side-Effects Review — the native capture reader keeps its output when it exits first

**Version / slug:** `native-capture-early-exit`

**Change class:** correction — corrects: observed: the native capture receiver test failed its first pass on the Studio main check of 82943301 (12 Dec 2026) with "The downloaded archive is empty"; the reader's output is dropped when the reader exits before anything reads it — surface: the native capture read path

## Summary of the change

- `src/import/nativeCaptureSource.ts`, `read`: right after the spawn, the reader's stdout is piped into a `PassThrough`, and the generator iterates that instead of `child.stdout`. Before, the generator touched stdout only on the caller's first pull; if the reader exited first, Node's exit-time `flushStdio` called `resume()` on the untouched stdout with no listener, and its bytes were dropped. The read then ended with exit 0 and 0 bytes, and the archive stage refused it as empty. One more line forwards a stdout error to the `PassThrough`, because `pipe()` does not forward errors: without it a stdout read error would leave the read hanging instead of throwing as before.
- `tests/unit/native-capture-source-early-exit.test.ts` (macOS only, like the receiver test): wraps `spawn` through `vi.mock('node:child_process')` to capture the reader child, waits on its real `close` event before the first pull (no timer), then expects all 10 bytes.

Harm prevented: a whole history capture read back as empty, failing the import, whenever the reader finished before the caller reached its first read (seen under a loaded test run; a slow caller in real use hits the same path).

## Decision points
- **Production fix, not a test fix:** the race is in the read path itself.
- **Behaviour otherwise unchanged:** same chunks, same short-read diagnostic, same `capture-file-unavailable` on a failed exit, same kill in `finally`.
- **Backpressure:** the `PassThrough` buffers to its high-water mark, then pauses stdout as before; memory is not unbounded.
- **Test reasoning (not run, per the brief):** on main, `close` fires only after `flushStdio` has resumed and drained stdout into nothing, so the pull yields 0 bytes and the `toBe(10)` fails; with the fix the bytes sit in the `PassThrough` and the pull yields 10. Both sides are reasoned from Node 22's `child_process` source, not run.

- **An error before the first pull is held, not raised (non-author HOLD on db57f07c):** forwarding a stdout error with out.destroy(error) emitted it on the buffer before the generator had attached any listener, and on Node 22 that ends the process. The buffer now gets an error listener at creation, so the error is stored on the stream and the iterator rethrows it on the first pull. A second test forces a stdout error before the first pull and expects the consumer to reject with that same error.

## Self-action
unbounded-self-action: closed. A stream wiring change on one read path.

## Signal vs authority
No change: nothing here decides or blocks.

## Multi-machine posture
Local to the machine reading the capture.

## Rollback cost
Revert the commit.

## Seen before

Searched: native-capture | archive is empty | flushStdio | capture-file-unavailable (src/import, tests/unit, upgrades/side-effects, this week's cars)
Found: native-capture-cause (#4659, 12 Dec 2026) added the read-ended-short log line for this same failure and did not change the race.
Differs: this one removes the cause the earlier change could only log.

## Second-pass review

**Reviewer:** Identity and Security Levels, an independent session that wrote none of this change, 12 Dec 2026: HOLD on db57f07c (a stdout error before the first pull was emitted with no listener and could end the process; reproduced on Node 22.23.5), then CONCUR on 5c36b876 after the error listener at creation and the regression test. It ran the revised source directly against real python readers with a disposable fixture: all ten bytes delivered after the reader closed, a forced stdout error before the first pull rejected with the same error object after a full turn, and an immediate abort rejected with the child closed. Targeted probes, not a Vitest run; Turns screens.
